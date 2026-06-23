# Juno — Claude Instructions

Juno is a keyboard-first local desktop HTTP client (Postman/Bruno alternative).
Tauri 2 + SolidJS + Tailwind v4 + reqwest. Local-only — no cloud, no accounts, no collections.

**Core value:** Time-from-app-open to request-sent is near zero. Grade every design decision against that.

## Project artifacts

Project planning lives in `.planning/` (gitignored locally via `.git/info/exclude`):

- `.planning/PROJECT.md` — vision, scope, constraints, key decisions
- `.planning/REQUIREMENTS.md` — 48 v1 requirements with REQ-IDs
- `.planning/ROADMAP.md` — 4 phases, requirement → phase mapping
- `.planning/STATE.md` — current position and accumulated decisions
- `.planning/research/SUMMARY.md` — locked stack, architecture, and pitfalls digest
- `.planning/config.json` — workflow preferences (YOLO, coarse granularity, balanced models)

## Locked stack (do not re-litigate)

- Tauri 2.10.3 (Rust backend + web UI)
- SolidJS 1.9.12 (NOT 2.0-beta), Vite 6, Tailwind v4.2.4, TypeScript 5.x
- reqwest 0.13.2 with features: json, multipart, stream, gzip, deflate, brotli, http2, rustls-tls, charset
- CodeMirror 6 (response viewer — NOT Monaco)
- tinykeys 3.0 (keybindings — all via JS keydown, never OS global shortcuts)
- tauri-plugin-fs 2.x, tauri-plugin-store 2.4.2
- All app data in `~/.juno/` (`history/` for auto 100-cap rolling, `saved/` for manual saves)

Banned: tauri-plugin-http, tauri-plugin-dialog, Monaco, React/Svelte/Vue, SQLite, component libraries.

## Structural rules that apply across all phases

- **Rust owns all I/O** — web layer never touches `~/.juno/` directly, never fires HTTP via `fetch`.
- **Headers are `Vec<(String, String)>`** throughout IPC — never `HashMap` (headers are ordered, allow duplicates).
- **Atomic writes only** — write-to-temp + `NamedTempFile::persist()` on Windows, `rename()` on Unix. No direct `fs::write`.
- **Single serialized writer** via bounded Tokio channel. No per-request `tokio::spawn` for disk writes.
- **All shortcuts via JS `keydown`** (tinykeys). Guard every handler with `if (e.isComposing || e.keyCode === 229) return;` (IME safety).
- **Response body size gate** — raw text by default above 100 KB; explicit "Pretty Print" action; JSON.parse in Web Worker; CodeMirror virtual rendering.
- **Never a file dialog** — anywhere, for any reason.

## GSD workflow (how work gets done here)

- Mode: YOLO — auto-approve gates.
- Granularity: coarse (4 phases, 1–3 plans each).
- Planning agents active: Researcher, Plan Checker, Verifier.

Typical loop for each phase:
1. `/gsd-plan-phase N` → creates PLAN.md for phase N
2. `/gsd-execute-phase N` → executes the plan atomically with commits
3. `/gsd-verify-work N` → verifies goal achieved

To start: `/gsd-plan-phase 1` (Foundation).

## Commits

- `.planning/` is gitignored locally; GSD artifacts do not land in commits.
- Source code commits should be atomic per task and follow standard Conventional Commits.
- Never add `Claude` or `Co-Authored-By: Claude` footers unless explicitly requested.
