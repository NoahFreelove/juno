// TypeScript mirrors of Rust types from src-tauri/src/models.rs
// Headers and key-value pairs MUST use tuple arrays — never Record<string, string>.
// This mirrors Rust's Vec<(String, String)> which preserves order and allows duplicates.

// ── Response types ────────────────────────────────────────────────────────────

export interface RedirectHop {
  url: string;
  status: number;
  method: string;
}

export interface ExecuteResponse {
  status: number;
  headers: [string, string][];
  body: string;
  latency_ms: number;
  redirects: RedirectHop[];
  method_demoted: boolean;
}

// ── Request types ─────────────────────────────────────────────────────────────
// Tagged unions: type discriminant matches Rust #[serde(tag = "type", rename_all = "snake_case")]

export type MultipartField = {
  name: string;
  value: { type: 'text'; text: string } | { type: 'file'; path: string };
};

export type BodySpec =
  | { type: 'none' }
  | { type: 'json'; text: string }
  | { type: 'raw'; content_type?: string; text: string }
  | { type: 'url_encoded'; fields: [string, string][] }
  | { type: 'multipart'; fields: MultipartField[] };

export type AuthSpec =
  | { type: 'none' }
  | { type: 'bearer'; token: string }
  | { type: 'basic'; username: string; password: string }
  | { type: 'api_key'; header: string; value: string };

export interface RequestSpec {
  url: string;
  method: string;
  query_params: [string, string][];
  headers: [string, string][];
  body: BodySpec;
  auth: AuthSpec;
  allow_insecure_tls: boolean;
}

// ── Config / App types (Phase 1 — unchanged) ─────────────────────────────────

export interface Config {
  first_run_complete: boolean;
  theme_preference: 'system' | 'dark' | 'light';
}

export interface AppInfo {
  version: string;
  os: string;
  tauri_version: string;
}

// ── Phase 3 mirrors of Rust types from src-tauri/src/models.rs ────────────────
// camelCase keys match the #[serde(rename_all = "camelCase")] attribute on the Rust side.

export interface ResponseSummary {
  status: number;
  latencyMs: number;
  bodySizeBytes: number;
  contentType: string | null;
  redirectCount: number;
  methodDemoted: boolean;
  errorMessage: string | null;
}

export interface HistoryEntry {
  id: string;
  createdAt: number;
  request: RequestSpec;
  response: ResponseSummary;
}

export interface SavedRequest {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  request: RequestSpec;
}
