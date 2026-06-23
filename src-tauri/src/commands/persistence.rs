//! Phase 3 persistence IPC commands. All 5 commands flow through the
//! existing single writer task in lib.rs (CLAUDE.md single-writer rule).
//! Direct calls to the atomic-write primitive are FORBIDDEN here — the writer
//! task in lib.rs is the SOLE caller. IPC commands must `send`/`try_send` only.

use std::fs;
use std::path::PathBuf;
use tauri::State;
use time::OffsetDateTime;
use time::format_description::FormatItem;
use time::macros::format_description;
use uuid::Uuid;

use crate::models::{HistoryEntry, SavedRequest};
use crate::state::{AppState, WriteOp};

/// ~/.juno/history/
pub(crate) fn history_dir() -> PathBuf {
    dirs::home_dir()
        .expect("Cannot resolve home directory")
        .join(".juno")
        .join("history")
}

/// ~/.juno/saved/
pub(crate) fn saved_dir() -> PathBuf {
    dirs::home_dir()
        .expect("Cannot resolve home directory")
        .join(".juno")
        .join("saved")
}

/// Filename-safe ISO-8601 (Windows forbids `:` in filenames).
/// Output: "2026-04-25T16-32-01-247Z" — fixed-width 24 chars, lex-sortable.
const ISO_FILENAME_FMT: &[FormatItem] = format_description!(
    "[year]-[month]-[day]T[hour]-[minute]-[second]-[subsecond digits:3]Z"
);

pub(crate) fn iso_filename_safe(unix_ms: u64) -> String {
    let dt = OffsetDateTime::from_unix_timestamp_nanos((unix_ms as i128) * 1_000_000)
        .expect("valid unix ms");
    dt.format(ISO_FILENAME_FMT).expect("format ok")
}

/// 6-char random suffix derived from a UUIDv4. Used to disambiguate same-millisecond writes.
#[allow(dead_code)]
pub(crate) fn short_random_id() -> String {
    Uuid::new_v4().simple().to_string()[..6].to_string()
}

/// Build the on-disk filename for a HistoryEntry: "{iso}_{short}.json".
/// PURE function — no I/O, no side effects. Called by the writer task.
pub(crate) fn history_filename(entry: &HistoryEntry) -> String {
    format!("{}_{}.json", iso_filename_safe(entry.created_at), entry.id)
}

/// Prune ~/.juno/history/ to at most 100 entries.
/// Lex-sort ascending — works because ISO-8601 prefix is fixed-width (D-26).
/// Best-effort: errors are logged via eprintln! and ignored (non-fatal per D-26).
pub(crate) fn prune_history(dir: &std::path::Path) -> std::io::Result<()> {
    let mut entries: Vec<PathBuf> = fs::read_dir(dir)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "json"))
        .collect();
    if entries.len() <= 100 {
        return Ok(());
    }
    entries.sort();
    let to_remove = entries.len() - 100;
    for path in entries.iter().take(to_remove) {
        let _ = fs::remove_file(path); // best-effort
    }
    Ok(())
}

// ── IPC commands ────────────────────────────────────────────────────────────

/// Load all history entries. Sorted descending by createdAt (newest first per D-25).
/// Parse failures are silently dropped (HIST-04).
#[tauri::command]
pub async fn load_history() -> Result<Vec<HistoryEntry>, String> {
    let dir = history_dir();
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut entries: Vec<HistoryEntry> = Vec::new();
    for de in fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let path = match de {
            Ok(d) => d.path(),
            Err(_) => continue, // dir-iter error: skip silently
        };
        if path.extension().is_some_and(|x| x == "json") {
            if let Ok(contents) = fs::read_to_string(&path) {
                if let Ok(entry) = serde_json::from_str::<HistoryEntry>(&contents) {
                    entries.push(entry);
                }
                // Parse failure: silent discard (HIST-04). No log — by design.
            }
        }
    }
    entries.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(entries)
}

/// Load all saved requests. Sorted ascending by name (per D-25).
/// Parse failures are silently dropped (same policy as load_history).
#[tauri::command]
pub async fn load_saved() -> Result<Vec<SavedRequest>, String> {
    let dir = saved_dir();
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut entries: Vec<SavedRequest> = Vec::new();
    for de in fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let path = match de {
            Ok(d) => d.path(),
            Err(_) => continue,
        };
        if path.extension().is_some_and(|x| x == "json") {
            if let Ok(contents) = fs::read_to_string(&path) {
                if let Ok(entry) = serde_json::from_str::<SavedRequest>(&contents) {
                    entries.push(entry);
                }
            }
        }
    }
    entries.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(entries)
}

/// Save a request (insert OR overwrite based on UUID — D-12).
/// T-03-01 mitigation: validate `id` is a real UUID v4 before sending the WriteOp,
/// preventing path traversal via `../../etc/evil` style ids.
/// Sends through the writer channel; returns immediately.
#[tauri::command]
pub async fn save_request(state: State<'_, AppState>, request: SavedRequest) -> Result<(), String> {
    Uuid::parse_str(&request.id).map_err(|_| "invalid uuid".to_string())?;
    state
        .writer_tx
        .send(WriteOp::Saved(request))
        .await
        .map_err(|e| format!("write channel closed: {e}"))
}

/// Delete a saved request by UUID. Silent on NotFound (idempotent).
/// T-03-01 mitigation: validate `id` is a real UUID v4 before sending the WriteOp.
#[tauri::command]
pub async fn delete_saved(state: State<'_, AppState>, id: String) -> Result<(), String> {
    Uuid::parse_str(&id).map_err(|_| "invalid uuid".to_string())?;
    state
        .writer_tx
        .send(WriteOp::DeleteSaved(id))
        .await
        .map_err(|e| format!("write channel closed: {e}"))
}

/// Record a history entry. Uses try_send (history is best-effort, drop on burst per Pitfall 2).
/// Logs dropped writes via eprintln! so they're visible in the dev console.
/// T-03-02 mitigation: reject ids that are not 6 ASCII hex chars (path traversal guard).
#[tauri::command]
pub async fn record_history(state: State<'_, AppState>, entry: HistoryEntry) -> Result<(), String> {
    use tokio::sync::mpsc::error::TrySendError;
    if entry.id.len() != 6 || !entry.id.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("invalid history id (must be 6 ascii hex chars)".into());
    }
    match state.writer_tx.try_send(WriteOp::History(entry)) {
        Ok(_) => Ok(()),
        Err(TrySendError::Full(_)) => {
            eprintln!("history write dropped: writer channel full");
            Ok(()) // best-effort — still success from JS perspective
        }
        Err(TrySendError::Closed(_)) => Err("write channel closed".into()),
    }
}
