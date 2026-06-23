mod commands;
mod models;
mod state;

use state::{AppState, WriteOp};
use tauri::{Manager, Emitter};
use tokio::sync::mpsc;

pub fn run() {
    // Bounded write channel (capacity 32 — backpressure for infrequent config writes)
    let (writer_tx, writer_rx) = mpsc::channel::<WriteOp>(32);

    let app_state = AppState {
        http_client: reqwest::Client::builder()
            .use_rustls_tls()
            .build()
            .expect("reqwest client"),
        writer_tx,
    };

    tauri::Builder::default()
        .manage(app_state)
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            commands::http::execute_request,
            commands::config::load_config,
            commands::config::save_config,
            commands::config::ensure_data_dir,
            commands::config::app_info,
            commands::app::quit_app,
            // Phase 3 persistence:
            commands::persistence::load_history,
            commands::persistence::load_saved,
            commands::persistence::save_request,
            commands::persistence::delete_saved,
            commands::persistence::record_history,
        ])
        .setup(move |app| {
            // Spawn the single writer task — the ONLY location that ever calls atomic_write_json.
            // IPC commands send WriteOp variants here and return immediately (single-writer-channel rule).
            // Spawned INSIDE setup so Tauri's async runtime is active (plain tauri::async_runtime::spawn
            // before .build() panics with "no reactor running").
            //
            // Pitfall 1: clone AppHandle into the writer-task spawn so it can emit events.
            // AppHandle is Clone (Arc-backed); cheap.
            let app_handle = app.handle().clone();
            let mut writer_rx = writer_rx;
            tauri::async_runtime::spawn(async move {
                while let Some(op) = writer_rx.recv().await {
                    match op {
                        WriteOp::Config(config) => {
                            if let Err(e) = commands::config::atomic_write_json_with_retry(
                                &commands::config::config_path(),
                                &config,
                            ) {
                                eprintln!("writer task: config write failed: {e}");
                            }
                        }
                        WriteOp::History(entry) => {
                            let dir = commands::persistence::history_dir();
                            let path = dir.join(commands::persistence::history_filename(&entry));
                            if let Err(e) = commands::config::atomic_write_json_with_retry(&path, &entry) {
                                eprintln!("writer task: history write failed: {e}");
                            } else {
                                // D-26: prune AFTER successful write (best-effort; non-fatal).
                                if let Err(e) = commands::persistence::prune_history(&dir) {
                                    eprintln!("writer task: history prune failed: {e}");
                                }
                                // D-27: emit AFTER prune attempt regardless of prune result.
                                let _ = app_handle.emit("history-updated", ());
                            }
                        }
                        WriteOp::Saved(req) => {
                            let path = commands::persistence::saved_dir().join(format!("{}.json", req.id));
                            if let Err(e) = commands::config::atomic_write_json_with_retry(&path, &req) {
                                eprintln!("writer task: saved write failed: {e}");
                            } else {
                                let _ = app_handle.emit("saved-updated", ());
                            }
                        }
                        WriteOp::DeleteSaved(id) => {
                            let path = commands::persistence::saved_dir().join(format!("{}.json", id));
                            match std::fs::remove_file(&path) {
                                Ok(_) => {
                                    let _ = app_handle.emit("saved-updated", ());
                                }
                                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                                    // Idempotent: missing file is success.
                                    let _ = app_handle.emit("saved-updated", ());
                                }
                                Err(e) => {
                                    eprintln!("writer task: saved delete failed: {e}");
                                }
                            }
                        }
                    }
                }
            });

            // Landmine 5: dirs must exist before any write
            let home = dirs::home_dir().expect("home dir");
            std::fs::create_dir_all(home.join(".juno/history"))?;
            std::fs::create_dir_all(home.join(".juno/saved"))?;
            // Q6 Layer 1: webview focus fix (Tauri #5464)
            if let Some(window) = app.get_webview_window("main") {
                window.set_focus().ok();
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("build")
        // Q7 Layer 3: prevent_exit is the Rust-side backstop for Cmd+W (Tauri #12888)
        .run(|_app, event| match event {
            tauri::RunEvent::ExitRequested { api, .. } => {
                api.prevent_exit();
            }
            _ => {}
        });
}
