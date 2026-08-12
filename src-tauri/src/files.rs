use base64::Engine;
use base64::engine::general_purpose::STANDARD;

/// Read an arbitrary file and return its bytes as base64. Used to hand PDF bytes to
/// pdf.js in the webview without relying on the asset protocol.
#[tauri::command]
pub fn read_file_bytes(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    Ok(STANDARD.encode(&bytes))
}

/// Decode base64 (e.g. a canvas data URL payload) and write the bytes to `out`.
#[tauri::command]
pub fn write_base64(data: String, out: String) -> Result<String, String> {
    let bytes = STANDARD.decode(data.as_bytes()).map_err(|e| e.to_string())?;
    std::fs::write(&out, &bytes).map_err(|e| e.to_string())?;
    Ok(out)
}

/// Write UTF-8 text to `out`.
#[tauri::command]
pub fn write_text_file(text: String, out: String) -> Result<String, String> {
    std::fs::write(&out, text.as_bytes()).map_err(|e| e.to_string())?;
    Ok(out)
}
