use std::sync::{Arc, Mutex};
use std::time::Instant;
use base64::prelude::*;
use reqwest::redirect;
use crate::models::{AuthSpec, BodySpec, ExecuteResponse, MultipartValue, RedirectHop, RequestSpec};
use crate::state::AppState;

#[tauri::command]
pub async fn execute_request(
    spec: RequestSpec,
    _state: tauri::State<'_, AppState>,
) -> Result<ExecuteResponse, String> {
    // Capture redirect chain via shared Arc — closure captures a clone of the Arc.
    let chain_data: Arc<Mutex<Vec<(String, u16)>>> = Arc::new(Mutex::new(Vec::new()));
    let chain_for_policy = Arc::clone(&chain_data);

    // Always build a per-request client to support the custom redirect policy.
    // Per D-18: TLS insecure uses danger_accept_invalid_certs; secure path is standard.
    let client = reqwest::Client::builder()
        .use_rustls_tls()
        .danger_accept_invalid_certs(spec.allow_insecure_tls)
        .redirect(redirect::Policy::custom(move |attempt| {
            if attempt.previous().len() > 9 {
                return attempt.error("too many redirects (max 10)");
            }
            let mut chain = chain_for_policy.lock().unwrap();
            chain.push((attempt.url().to_string(), attempt.status().as_u16()));
            attempt.follow()
        }))
        .build()
        .map_err(|e| e.to_string())?;

    // Auto-prepend https:// if scheme is missing (Phase 1 behaviour — keep verbatim).
    let url_str = if spec.url.starts_with("http://") || spec.url.starts_with("https://") {
        spec.url.clone()
    } else {
        format!("https://{}", spec.url)
    };

    // Parse URL and append query params (D-07: skip empty keys).
    let mut url = reqwest::Url::parse(&url_str).map_err(|e| e.to_string())?;
    {
        let mut pairs = url.query_pairs_mut();
        for (k, v) in &spec.query_params {
            if !k.is_empty() {
                pairs.append_pair(k, v);
            }
        }
    }

    let method = reqwest::Method::from_bytes(spec.method.as_bytes())
        .map_err(|e| e.to_string())?;

    let mut req_builder = client.request(method.clone(), url);

    // Add user-supplied headers first (D-16: user header wins over auth-injected).
    for (name, value) in &spec.headers {
        req_builder = req_builder.header(name.as_str(), value.as_str());
    }

    // Inject auth headers after user headers (so same-name user header takes precedence).
    match &spec.auth {
        AuthSpec::None => {}
        AuthSpec::Bearer { token } => {
            req_builder = req_builder.header("Authorization", format!("Bearer {}", token));
        }
        AuthSpec::Basic { username, password } => {
            let creds = BASE64_STANDARD.encode(format!("{}:{}", username, password));
            req_builder = req_builder.header("Authorization", format!("Basic {}", creds));
        }
        AuthSpec::ApiKey { header, value } => {
            req_builder = req_builder.header(header.as_str(), value.as_str());
        }
    }

    // Attach body.
    req_builder = match spec.body {
        BodySpec::None => req_builder,
        BodySpec::Json { text } => req_builder
            .header("Content-Type", "application/json")
            .body(text),
        BodySpec::Raw { content_type, text } => {
            if let Some(ct) = content_type {
                req_builder = req_builder.header("Content-Type", ct);
            }
            req_builder.body(text)
        }
        BodySpec::UrlEncoded { fields } => {
            let pairs: Vec<(&str, &str)> = fields
                .iter()
                .map(|(k, v)| (k.as_str(), v.as_str()))
                .collect();
            req_builder.form(&pairs)
        }
        BodySpec::Multipart { fields } => {
            let mut form = reqwest::multipart::Form::new();
            for field in fields {
                match field.value {
                    MultipartValue::Text { text } => {
                        form = form.text(field.name, text);
                    }
                    MultipartValue::File { path } => {
                        // Rust owns all I/O (CLAUDE.md). File path string arrives from JS.
                        let bytes = tokio::fs::read(&path)
                            .await
                            .map_err(|e| format!("file '{}': {}", path, e))?;
                        let filename = std::path::Path::new(&path)
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("file")
                            .to_string();
                        let part = reqwest::multipart::Part::bytes(bytes).file_name(filename);
                        form = form.part(field.name, part);
                    }
                }
            }
            req_builder.multipart(form)
        }
    };

    // Execute and measure latency.
    let start = Instant::now();
    let response = req_builder.send().await.map_err(|e| {
        let mut msg = e.to_string();
        let mut src = std::error::Error::source(&e);
        while let Some(s) = src {
            msg.push_str(": ");
            msg.push_str(&s.to_string());
            src = s.source();
        }
        msg
    })?;
    let latency_ms = start.elapsed().as_millis() as u64;

    let status = response.status().as_u16();
    let headers: Vec<(String, String)> = response
        .headers()
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_str().unwrap_or("").to_string()))
        .collect();
    let body = response.text().await.map_err(|e| e.to_string())?;

    // Assemble redirect chain and detect method demotion.
    let raw_chain = chain_data.lock().unwrap().clone();
    let redirects = build_redirect_hops(&spec.method, &raw_chain);
    let method_demoted = compute_method_demoted(&spec.method, &raw_chain);

    Ok(ExecuteResponse {
        status,
        headers,
        body,
        latency_ms,
        redirects,
        method_demoted,
    })
}

/// Build RedirectHop list from raw (url, triggering_status) chain.
/// Method is inferred: 301/302/303 demote non-GET to GET; 307/308 preserve.
fn build_redirect_hops(original_method: &str, chain: &[(String, u16)]) -> Vec<RedirectHop> {
    let mut current_method = original_method.to_string();
    chain
        .iter()
        .map(|(url, status)| {
            let hop_method = current_method.clone();
            if matches!(status, 301 | 302 | 303) && current_method != "GET" {
                current_method = "GET".to_string();
            }
            RedirectHop {
                url: url.clone(),
                status: *status,
                method: hop_method,
            }
        })
        .collect()
}

/// Returns true if the original non-GET/HEAD request was demoted to GET by a redirect.
fn compute_method_demoted(original_method: &str, chain: &[(String, u16)]) -> bool {
    if original_method == "GET" || original_method == "HEAD" {
        return false;
    }
    chain.iter().any(|(_, status)| matches!(status, 301 | 302 | 303))
}
