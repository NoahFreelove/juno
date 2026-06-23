use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::State;
use crate::models::{AppInfo, Config};
use crate::state::{AppState, WriteOp};

/// Returns the path to ~/.juno/config.json
pub(crate) fn config_path() -> PathBuf {
    dirs::home_dir()
        .expect("Cannot resolve home directory")
        .join(".juno")
        .join("config.json")
}

/// Atomically write `value` as pretty-printed JSON to `path`.
/// Uses NamedTempFile::persist() which calls rename(2) on Unix
/// and MoveFileExW with MOVEFILE_REPLACE_EXISTING on Windows.
/// Temp file is created in the same directory as target to ensure
/// they are on the same filesystem (required for atomic rename).
#[allow(dead_code)]
pub fn atomic_write_json<T: serde::Serialize>(
    path: &Path,
    value: &T,
) -> std::io::Result<()> {
    let json = serde_json::to_string_pretty(value)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;

    let dir = path.parent().ok_or_else(|| {
        std::io::Error::new(std::io::ErrorKind::NotFound, "path has no parent directory")
    })?;

    // Create temp file in SAME directory as target (same filesystem guaranteed)
    let mut temp = tempfile::NamedTempFile::new_in(dir)?;
    temp.write_all(json.as_bytes())?;
    temp.flush()?;

    // persist() is atomic on Windows (MoveFileExW with MOVEFILE_REPLACE_EXISTING)
    // and on POSIX (rename(2)).
    temp.persist(path).map_err(|e| e.error)?;

    Ok(())
}

/// Windows-safe version with 3-attempt retry for antivirus EPERM on rename.
/// This is the canonical write primitive — the writer task in lib.rs calls this.
pub(crate) fn atomic_write_json_with_retry<T: serde::Serialize>(
    path: &Path,
    value: &T,
) -> std::io::Result<()> {
    let json = serde_json::to_string_pretty(value)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;

    let dir = path.parent().ok_or_else(|| {
        std::io::Error::new(std::io::ErrorKind::NotFound, "no parent dir")
    })?;

    for attempt in 0..3u32 {
        let mut temp = tempfile::NamedTempFile::new_in(dir)?;
        temp.write_all(json.as_bytes())?;
        temp.flush()?;
        match temp.persist(path) {
            Ok(_) => return Ok(()),
            Err(e) if attempt < 2 => {
                // Brief wait for antivirus to release handle (Windows EPERM)
                std::thread::sleep(std::time::Duration::from_millis(50));
                let _ = e.file; // temp file is dropped and cleaned up
            }
            Err(e) => return Err(e.error),
        }
    }
    unreachable!()
}

/// Load config from ~/.juno/config.json; returns default if file does not exist.
#[tauri::command]
pub async fn load_config() -> Result<Config, String> {
    let path = config_path();
    if !path.exists() {
        return Ok(Config::default());
    }
    let contents = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&contents).map_err(|e| e.to_string())
}

/// Send a WriteOp::Config through the serialized writer channel.
/// Does NOT call atomic_write_json directly — the writer task in lib.rs is the sole caller.
#[tauri::command]
pub async fn save_config(state: State<'_, AppState>, config: Config) -> Result<(), String> {
    state
        .writer_tx
        .send(WriteOp::Config(config))
        .await
        .map_err(|e| format!("write channel closed: {e}"))
}

/// Idempotent: creates ~/.juno/, ~/.juno/history/, and ~/.juno/saved/ if missing.
#[tauri::command]
pub async fn ensure_data_dir() -> Result<(), String> {
    let home = dirs::home_dir()
        .ok_or_else(|| "Cannot resolve home directory".to_string())?;
    let base = home.join(".juno");

    std::fs::create_dir_all(base.join("history")).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(base.join("saved")).map_err(|e| e.to_string())?;

    Ok(())
}

/// Returns app metadata. Used as smoke-test command to verify capabilities work in release build.
#[tauri::command]
pub fn app_info(app: tauri::AppHandle) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        os: std::env::consts::OS.to_string(),
        tauri_version: tauri::VERSION.to_string(),
    }
}
