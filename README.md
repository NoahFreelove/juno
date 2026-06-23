# Juno

Because Postman has too much bloat - and because Bruno was pissing me off.

No features, nothing fancy, no collections, just send your damn curl requests.

## Building on Linux

Tauri 2 needs the WebKitGTK system libraries. On Debian/Ubuntu:

```bash
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

You also need the Rust toolchain (≥1.85, edition 2024) and [Bun](https://bun.sh). Then:

```bash
bun install
bun run build:tauri
```
