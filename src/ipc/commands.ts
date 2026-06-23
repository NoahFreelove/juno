// Typed invoke() wrappers for all 5 Juno IPC commands.
// JS never fetches HTTP or writes files directly — all I/O goes through Rust. (CLAUDE.md)
import { invoke } from '@tauri-apps/api/core';
import type { ExecuteResponse, RequestSpec, Config, AppInfo, HistoryEntry, SavedRequest } from '../types';

/**
 * Fire an HTTP request via the Rust reqwest backend.
 * JS passes raw fields (no auth encoding, no header injection) — Rust owns all request assembly.
 * The invoke argument key MUST be `spec` — Tauri 2 maps Rust parameter names to JS keys.
 */
export async function executeRequest(spec: RequestSpec): Promise<ExecuteResponse> {
  return invoke<ExecuteResponse>('execute_request', { spec });
}

/**
 * Load ~/.juno/config.json. Returns Config::default() if file does not exist.
 */
export async function loadConfig(): Promise<Config> {
  return invoke<Config>('load_config');
}

/**
 * Persist config to ~/.juno/config.json via the serialized writer channel.
 * The Rust writer task is the sole caller of atomic_write_json. (CLAUDE.md)
 */
export async function saveConfig(config: Config): Promise<void> {
  return invoke<void>('save_config', { config });
}

/**
 * Idempotent: creates ~/.juno/, ~/.juno/history/, ~/.juno/saved/ if missing.
 * Called at app startup (SHELL-03).
 */
export async function ensureDataDir(): Promise<void> {
  return invoke<void>('ensure_data_dir');
}

/**
 * Returns app metadata (version, os, tauri_version).
 * Used as smoke-test command to verify capabilities in tauri build --debug binary.
 */
export async function appInfo(): Promise<AppInfo> {
  return invoke<AppInfo>('app_info');
}

/**
 * Quit the application. Calls std::process::exit(0) on the Rust side,
 * bypassing RunEvent::ExitRequested / prevent_exit entirely.
 * Use this for Cmd+Q — window.destroy() does NOT bypass prevent_exit in Tauri 2.
 */
export function quitApp(): Promise<void> {
  return invoke<void>('quit_app');
}

// ── Phase 3 persistence wrappers ─────────────────────────────────────────────

/**
 * Load all history entries from ~/.juno/history/.
 * Sorted descending by createdAt (newest first). Parse failures silently dropped (HIST-04).
 */
export async function loadHistory(): Promise<HistoryEntry[]> {
  return invoke<HistoryEntry[]>('load_history');
}

/**
 * Load all saved requests from ~/.juno/saved/.
 * Sorted ascending by name. Parse failures silently dropped.
 */
export async function loadSaved(): Promise<SavedRequest[]> {
  return invoke<SavedRequest[]>('load_saved');
}

/**
 * Save a request (insert OR overwrite based on UUID — D-12).
 * Goes through the writer channel; emits 'saved-updated' on success.
 */
export async function saveRequest(request: SavedRequest): Promise<void> {
  return invoke<void>('save_request', { request });
}

/**
 * Delete a saved request by UUID. Idempotent on NotFound.
 * Emits 'saved-updated' on success.
 */
export async function deleteSaved(id: string): Promise<void> {
  return invoke<void>('delete_saved', { id });
}

/**
 * Record a history entry. Best-effort: drops on writer-channel-full burst (Pitfall 2).
 * Emits 'history-updated' on success. Called from JS after executeRequest resolves.
 */
export async function recordHistory(entry: HistoryEntry): Promise<void> {
  return invoke<void>('record_history', { entry });
}
