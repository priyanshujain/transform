use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};

static COUNTER: AtomicU64 = AtomicU64::new(0);

fn temp_png_path() -> std::path::PathBuf {
    let n = COUNTER.fetch_add(1, Ordering::Relaxed);
    std::env::temp_dir().join(format!("transform-heic-{}-{}.png", std::process::id(), n))
}

fn sips_value(stdout: &str, key: &str) -> Option<u32> {
    stdout.lines().find_map(|line| {
        let line = line.trim();
        line.strip_prefix(key)
            .and_then(|rest| rest.trim_start_matches(':').trim().parse::<u32>().ok())
    })
}

/// Read HEIC pixel dimensions from metadata via `sips -g` (no full decode, fast).
#[cfg(target_os = "macos")]
pub fn dimensions(src: &Path) -> Result<(u32, u32), String> {
    let output = std::process::Command::new("sips")
        .args(["-g", "pixelWidth", "-g", "pixelHeight"])
        .arg(src)
        .output()
        .map_err(|e| format!("could not run sips: {e}"))?;
    let text = String::from_utf8_lossy(&output.stdout);
    let w = sips_value(&text, "pixelWidth").ok_or("sips did not report pixelWidth")?;
    let h = sips_value(&text, "pixelHeight").ok_or("sips did not report pixelHeight")?;
    Ok((w, h))
}

/// Produce a small PNG preview by decoding and resizing in one `sips -Z` pass. Much faster
/// than decoding the full image and downscaling separately.
#[cfg(target_os = "macos")]
pub fn preview_png(src: &Path, max_dim: u32) -> Result<Vec<u8>, String> {
    let tmp = temp_png_path();
    let output = std::process::Command::new("sips")
        .args(["-Z", &max_dim.to_string(), "-s", "format", "png"])
        .arg(src)
        .arg("--out")
        .arg(&tmp)
        .output()
        .map_err(|e| format!("could not run sips: {e}"))?;
    if !output.status.success() {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!(
            "sips could not preview HEIC: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    let bytes = std::fs::read(&tmp).map_err(|e| e.to_string());
    let _ = std::fs::remove_file(&tmp);
    bytes
}

/// Decode a HEIC/HEIF file into a `DynamicImage`.
///
/// v1 uses the macOS-native `sips` tool (zero extra dependencies). The whole HEIC path
/// is funnelled through this one function so a cross-platform decoder (libheif /
/// objc2-image-io) can replace it later without touching the rest of the pipeline.
pub fn decode_heic(src: &Path) -> Result<image::DynamicImage, String> {
    #[cfg(target_os = "macos")]
    {
        let tmp = temp_png_path();
        let output = std::process::Command::new("sips")
            .args(["-s", "format", "png"])
            .arg(src)
            .arg("--out")
            .arg(&tmp)
            .output()
            .map_err(|e| format!("could not run sips to decode HEIC: {e}"))?;
        if !output.status.success() {
            let _ = std::fs::remove_file(&tmp);
            return Err(format!(
                "sips could not decode HEIC: {}",
                String::from_utf8_lossy(&output.stderr).trim()
            ));
        }
        let img = image::open(&tmp).map_err(|e| e.to_string());
        let _ = std::fs::remove_file(&tmp);
        img
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = src;
        Err("HEIC decoding is only available on macOS in this version.".into())
    }
}
