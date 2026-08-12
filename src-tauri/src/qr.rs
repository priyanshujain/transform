use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use image::{GrayImage, ImageEncoder, Luma};
use qrcode::{Color, EcLevel, QrCode};
use serde::Serialize;

const QUIET: usize = 4;

#[derive(Serialize)]
pub struct QrPreview {
    /// base64 PNG data URL.
    pub url: String,
    /// QR side length in modules (before the quiet zone).
    pub modules: u32,
}

fn level_of(ec: &str) -> EcLevel {
    match ec {
        "L" => EcLevel::L,
        "Q" => EcLevel::Q,
        "H" => EcLevel::H,
        _ => EcLevel::M,
    }
}

/// Render `data` into a grayscale QR image. `scale` is the side length of one
/// module in pixels; a four-module quiet zone is added on every side.
fn render(data: &str, ec: &str, scale: u32) -> Result<GrayImage, String> {
    if data.is_empty() {
        return Err("nothing to encode".into());
    }
    let code = QrCode::with_error_correction_level(data.as_bytes(), level_of(ec))
        .map_err(|e| e.to_string())?;
    let modules = code.to_colors();
    let w = code.width();
    let scale = scale.max(1) as usize;
    let dim = (w + QUIET * 2) * scale;

    let mut img = GrayImage::from_pixel(dim as u32, dim as u32, Luma([255]));
    for y in 0..w {
        for x in 0..w {
            if modules[y * w + x] != Color::Dark {
                continue;
            }
            for dy in 0..scale {
                for dx in 0..scale {
                    let px = ((QUIET + x) * scale + dx) as u32;
                    let py = ((QUIET + y) * scale + dy) as u32;
                    img.put_pixel(px, py, Luma([0]));
                }
            }
        }
    }
    Ok(img)
}

fn encode_png(img: &GrayImage) -> Result<Vec<u8>, String> {
    let mut buf = Vec::new();
    image::codecs::png::PngEncoder::new(&mut buf)
        .write_image(img.as_raw(), img.width(), img.height(), image::ExtendedColorType::L8)
        .map_err(|e| e.to_string())?;
    Ok(buf)
}

/// Render a QR PNG straight to `out`.
#[tauri::command]
pub fn generate_qr(data: String, ec: String, scale: u32, out: String) -> Result<String, String> {
    let img = render(&data, &ec, scale)?;
    std::fs::write(&out, encode_png(&img)?).map_err(|e| e.to_string())?;
    Ok(out)
}

/// Render a QR PNG as a base64 data URL for live preview.
#[tauri::command]
pub fn qr_preview(data: String, ec: String, scale: u32) -> Result<QrPreview, String> {
    let img = render(&data, &ec, scale)?;
    let modules = (img.width() / scale.max(1)) - (QUIET as u32) * 2;
    let bytes = encode_png(&img)?;
    Ok(QrPreview {
        url: format!("data:image/png;base64,{}", STANDARD.encode(&bytes)),
        modules,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_a_square_png() {
        let out = std::env::temp_dir()
            .join(format!("transform-test-qr-{}.png", std::process::id()))
            .to_string_lossy()
            .into_owned();
        let path = generate_qr("https://transform.app".into(), "M".into(), 8, out.clone()).unwrap();
        let img = image::open(&path).unwrap();
        assert!(img.width() > 0);
        assert_eq!(img.width(), img.height());
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn preview_reports_module_count() {
        let p = qr_preview("hello".into(), "H".into(), 4).unwrap();
        assert!(p.modules >= 21);
        assert!(p.url.starts_with("data:image/png;base64,"));
    }
}
