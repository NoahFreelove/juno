use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Config {
    pub first_run_complete: bool,
    pub theme_preference: String, // "system" | "dark" | "light"
}

impl Default for Config {
    fn default() -> Self {
        Config {
            first_run_complete: false,
            theme_preference: "system".to_string(),
        }
    }
}

#[derive(Debug, Serialize)]
pub struct AppInfo {
    pub version: String,
    pub os: String,
    pub tauri_version: String,
}

// ── Phase 2 types ────────────────────────────────────────────────────────────

/// Incoming request specification from the JS side.
/// Phase 3 added Serialize + Clone so the same shape can be persisted to disk
/// (HistoryEntry.request and SavedRequest.request both reuse this type).
#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct RequestSpec {
    pub url: String,
    pub method: String,
    pub query_params: Vec<(String, String)>,  // ordered, duplicates allowed
    pub headers: Vec<(String, String)>,        // ordered, duplicates allowed
    pub body: BodySpec,
    pub auth: AuthSpec,
    pub allow_insecure_tls: bool,
}

/// Tagged union — JS sends { "type": "json", "text": "..." }
#[derive(Debug, Deserialize, Serialize, Clone)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum BodySpec {
    None,
    Json { text: String },
    Raw { content_type: Option<String>, text: String },
    UrlEncoded { fields: Vec<(String, String)> },
    Multipart { fields: Vec<MultipartField> },
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct MultipartField {
    pub name: String,
    pub value: MultipartValue,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum MultipartValue {
    Text { text: String },
    File { path: String },
}

#[derive(Debug, Deserialize, Serialize, Clone)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AuthSpec {
    None,
    Bearer { token: String },
    Basic { username: String, password: String },
    ApiKey { header: String, value: String },
}

/// One hop in a redirect chain.
#[derive(Debug, Serialize)]
pub struct RedirectHop {
    pub url: String,
    pub status: u16,
    pub method: String,
}

/// Full response returned to JS. Serialize only.
#[derive(Debug, Serialize)]
pub struct ExecuteResponse {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: String,
    pub latency_ms: u64,
    pub redirects: Vec<RedirectHop>,
    pub method_demoted: bool,
}

// ── Phase 3 types ────────────────────────────────────────────────────────────

/// Response summary persisted in HistoryEntry. Body itself is NOT stored (D-14).
/// camelCase JSON shape mirrors disk format from CONTEXT.md D-14.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ResponseSummary {
    pub status: u16,
    pub latency_ms: u64,
    pub body_size_bytes: u64,
    pub content_type: Option<String>,
    pub redirect_count: u32,
    pub method_demoted: bool,
    pub error_message: Option<String>,
}

/// One history entry on disk. Filename: {iso8601-safe}_{6-char-random}.json (D-14).
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: String,           // 6-char random, also embedded in filename
    pub created_at: u64,      // unix ms
    pub request: RequestSpec, // reuses existing Phase 2 type now that it derives Serialize
    pub response: ResponseSummary,
}

/// One saved request on disk. Filename: {uuid-v4}.json (D-15).
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SavedRequest {
    pub id: String,           // UUID v4 string, matches filename stem
    pub name: String,         // user-editable; auto-named on first save (D-15)
    pub created_at: u64,
    pub updated_at: u64,
    pub request: RequestSpec,
}
