/// quit_app — called by the frontend Cmd+Q handler.
/// std::process::exit(0) bypasses the Tauri event loop entirely, so
/// RunEvent::ExitRequested / prevent_exit() never fires. This is correct
/// for Juno because all persistence is atomic (NamedTempFile::persist) and
/// the writer task drains are best-effort — there is no explicit flush needed.
#[tauri::command]
pub fn quit_app() {
    std::process::exit(0);
}
