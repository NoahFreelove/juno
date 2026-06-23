use tokio::sync::mpsc;
use crate::models::{Config, HistoryEntry, SavedRequest};

/// Variants dispatched to the single writer task.
/// The writer task is the SOLE caller of atomic_write_json — no command handler
/// ever calls atomic_write_json directly (single-writer-channel rule, CLAUDE.md).
pub enum WriteOp {
    Config(Config),
    History(HistoryEntry),    // Phase 3 — write to ~/.juno/history/{iso}_{6}.json + prune + emit history-updated
    Saved(SavedRequest),      // Phase 3 — write to ~/.juno/saved/{uuid}.json + emit saved-updated
    DeleteSaved(String),      // Phase 3 — delete ~/.juno/saved/{uuid}.json (idempotent on NotFound) + emit saved-updated
}

pub struct AppState {
    pub http_client: reqwest::Client,
    /// Bounded sender — IPC commands send WriteOp variants here and return immediately.
    pub writer_tx: mpsc::Sender<WriteOp>,
}
