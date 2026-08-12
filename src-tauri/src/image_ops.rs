use crate::heic;
use crate::svg;
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use image::imageops::FilterType;
use image::DynamicImage;
use serde::Serialize;
use std::path::Path;

// ---------------------------------------------------------------------------
// Loading & encoding
// ---------------------------------------------------------------------------

fn extension(path: &str) -> String {
    Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
}

/// Load any supported source into a `DynamicImage`, transparently decoding HEIC (via the
/// macOS `sips` path) and rasterizing SVG (via resvg).
fn load_image(path: &str) -> Result<DynamicImage, String> {
    match extension(path).as_str() {
        "heic" | "heif" => heic::decode_heic(Path::new(path)),
        "svg" | "svgz" => svg::rasterize_svg(Path::new(path)),
        _ => image::open(path).map_err(|e| e.to_string()),
    }
}

#[derive(Clone, Copy)]
enum OutFormat {
    Jpeg,
    Png,
    Webp,
    Tiff,
    Bmp,
    Gif,
}

fn parse_format(s: &str) -> OutFormat {
    match s.to_lowercase().as_str() {
        "png" => OutFormat::Png,
        "webp" => OutFormat::Webp,
        "tiff" | "tif" => OutFormat::Tiff,
        "bmp" => OutFormat::Bmp,
        "gif" => OutFormat::Gif,
        _ => OutFormat::Jpeg,
    }
}

fn encode_via(img: &DynamicImage, format: image::ImageFormat) -> Result<Vec<u8>, String> {
    let mut buf = std::io::Cursor::new(Vec::new());
    img.write_to(&mut buf, format).map_err(|e| e.to_string())?;
    Ok(buf.into_inner())
}

fn encode_jpeg(img: &DynamicImage, quality: u8) -> Result<Vec<u8>, String> {
    let rgb = img.to_rgb8();
    let mut buf = Vec::new();
    let mut enc = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buf, quality);
    enc.encode(
        rgb.as_raw(),
        rgb.width(),
        rgb.height(),
        image::ExtendedColorType::Rgb8,
    )
    .map_err(|e| e.to_string())?;
    Ok(buf)
}

fn encode_png(img: &DynamicImage) -> Result<Vec<u8>, String> {
    use image::ImageEncoder;
    let rgba = img.to_rgba8();
    let mut buf = Vec::new();
    image::codecs::png::PngEncoder::new(&mut buf)
        .write_image(
            rgba.as_raw(),
            rgba.width(),
            rgba.height(),
            image::ExtendedColorType::Rgba8,
        )
        .map_err(|e| e.to_string())?;
    Ok(buf)
}

fn encode_png_optimized(img: &DynamicImage) -> Result<Vec<u8>, String> {
    let raw = encode_png(img)?;
    let opts = oxipng::Options::from_preset(2);
    match oxipng::optimize_from_memory(&raw, &opts) {
        Ok(optimized) => Ok(optimized),
        Err(_) => Ok(raw),
    }
}

fn encode(img: &DynamicImage, format: OutFormat, quality: u8) -> Result<Vec<u8>, String> {
    match format {
        OutFormat::Jpeg => encode_jpeg(img, quality),
        OutFormat::Png => encode_png_optimized(img),
        OutFormat::Webp => encode_via(img, image::ImageFormat::WebP),
        OutFormat::Tiff => encode_via(img, image::ImageFormat::Tiff),
        OutFormat::Bmp => encode_via(img, image::ImageFormat::Bmp),
        OutFormat::Gif => encode_via(img, image::ImageFormat::Gif),
    }
}

// ---------------------------------------------------------------------------
// Result types
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct ImageInfo {
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub bytes: u64,
}

#[derive(Serialize)]
pub struct ProcessResult {
    pub path: String,
    pub width: u32,
    pub height: u32,
    pub bytes: u64,
}

#[derive(Serialize)]
pub struct CompressResult {
    pub path: String,
    pub width: u32,
    pub height: u32,
    pub bytes: u64,
    pub quality: u8,
    pub under_target: bool,
}

fn finish(img: &DynamicImage, format: OutFormat, quality: u8, out: &str) -> Result<ProcessResult, String> {
    let bytes = encode(img, format, quality)?;
    std::fs::write(out, &bytes).map_err(|e| e.to_string())?;
    Ok(ProcessResult {
        path: out.to_string(),
        width: img.width(),
        height: img.height(),
        bytes: bytes.len() as u64,
    })
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

/// Read pixel dimensions cheaply: HEIC/SVG from metadata, raster from the file header.
fn quick_dimensions(path: &str, ext: &str) -> Result<(u32, u32), String> {
    match ext {
        "heic" | "heif" => {
            #[cfg(target_os = "macos")]
            {
                if let Ok(dims) = heic::dimensions(Path::new(path)) {
                    return Ok(dims);
                }
            }
            let img = load_image(path)?;
            Ok((img.width(), img.height()))
        }
        "svg" | "svgz" => svg::size(Path::new(path)),
        _ => image::image_dimensions(path).map_err(|e| e.to_string()),
    }
}

fn thumbnail_png(path: &str, max_dim: u32) -> Result<Vec<u8>, String> {
    let img = load_image(path)?;
    let preview = if img.width() > max_dim || img.height() > max_dim {
        img.thumbnail(max_dim, max_dim)
    } else {
        img
    };
    encode_png(&preview)
}

/// Build a small PNG preview data URL. On macOS, raster sources (HEIC/JPEG/PNG) go through
/// one fast native `sips -Z` decode+resize pass instead of decoding the full image, which
/// keeps thumbnails tiny and fast even for large photos.
fn quick_preview(path: &str, ext: &str, max_dim: u32) -> Result<String, String> {
    let bytes = match ext {
        "svg" | "svgz" => thumbnail_png(path, max_dim)?,
        _ => {
            #[cfg(target_os = "macos")]
            {
                heic::preview_png(Path::new(path), max_dim)
                    .or_else(|_| thumbnail_png(path, max_dim))?
            }
            #[cfg(not(target_os = "macos"))]
            {
                thumbnail_png(path, max_dim)?
            }
        }
    };
    Ok(format!("data:image/png;base64,{}", STANDARD.encode(&bytes)))
}

#[tauri::command]
pub fn image_info(path: String) -> Result<ImageInfo, String> {
    let bytes = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
    let ext = extension(&path);
    let (width, height) = quick_dimensions(&path, &ext)?;
    Ok(ImageInfo {
        width,
        height,
        format: ext,
        bytes,
    })
}

/// Return a small PNG preview as a base64 data URL. Used for HEIC (which webviews can't
/// render) and as a generic thumbnail source.
#[tauri::command]
pub fn make_preview(path: String, max_dim: u32) -> Result<String, String> {
    let ext = extension(&path);
    quick_preview(&path, &ext, max_dim)
}

#[derive(Serialize)]
pub struct Prepared {
    pub width: u32,
    pub height: u32,
    pub bytes: u64,
    pub format: String,
    /// A base64 PNG data URL for sources the webview can't render directly (HEIC). For
    /// JPEG/PNG/SVG this is null and the frontend uses the asset protocol instead.
    pub preview: Option<String>,
}

/// One round-trip that gathers everything the UI needs to show a dropped file: dimensions,
/// size, and (for HEIC only) a small preview. Avoids decoding HEIC twice on add.
#[tauri::command]
pub fn prepare_image(path: String, max_dim: u32) -> Result<Prepared, String> {
    let bytes = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
    let ext = extension(&path);
    let (width, height) = quick_dimensions(&path, &ext)?;
    // SVG renders cheaply in the webview via the asset protocol; everything else gets a
    // small rasterized thumbnail so the UI never loads a full-resolution photo.
    let preview = match ext.as_str() {
        "svg" | "svgz" => None,
        _ => Some(quick_preview(&path, &ext, max_dim)?),
    };
    Ok(Prepared {
        width,
        height,
        bytes,
        format: ext,
        preview,
    })
}

#[tauri::command]
pub fn convert_image(path: String, format: String, out: String) -> Result<ProcessResult, String> {
    let fmt = parse_format(&format);

    // Fast path: HEIC -> JPEG/PNG is a one-shot native sips conversion, no image-crate
    // decode/re-encode round-trip.
    #[cfg(target_os = "macos")]
    if matches!(extension(&path).as_str(), "heic" | "heif") {
        if let Ok(result) = convert_with_sips(&path, fmt, &out) {
            return Ok(result);
        }
    }

    let img = load_image(&path)?;
    finish(&img, fmt, 92, &out)
}

#[cfg(target_os = "macos")]
fn convert_with_sips(path: &str, fmt: OutFormat, out: &str) -> Result<ProcessResult, String> {
    let sips_fmt = match fmt {
        OutFormat::Png => "png",
        OutFormat::Jpeg => "jpeg",
        _ => return Err("sips handles only png/jpeg".into()),
    };
    let output = std::process::Command::new("sips")
        .args(["-s", "format", sips_fmt])
        .arg(path)
        .arg("--out")
        .arg(out)
        .output()
        .map_err(|e| format!("could not run sips: {e}"))?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let (width, height) = image::image_dimensions(out).map_err(|e| e.to_string())?;
    let bytes = std::fs::metadata(out).map(|m| m.len()).unwrap_or(0);
    Ok(ProcessResult {
        path: out.to_string(),
        width,
        height,
        bytes,
    })
}

#[tauri::command]
pub fn grayscale_image(path: String, format: String, out: String) -> Result<ProcessResult, String> {
    let img = load_image(&path)?.grayscale();
    finish(&img, parse_format(&format), 92, &out)
}

#[tauri::command]
pub fn resize_image(
    path: String,
    width: Option<u32>,
    height: Option<u32>,
    keep_aspect: bool,
    format: String,
    quality: u8,
    out: String,
) -> Result<ProcessResult, String> {
    let img = load_image(&path)?;
    let (ow, oh) = (img.width(), img.height());
    if ow == 0 || oh == 0 {
        return Err("source image has zero size".into());
    }
    let resized = match (width, height) {
        (Some(w), Some(h)) => {
            if keep_aspect {
                img.resize(w.max(1), h.max(1), FilterType::Lanczos3)
            } else {
                img.resize_exact(w.max(1), h.max(1), FilterType::Lanczos3)
            }
        }
        (Some(w), None) => {
            let w = w.max(1);
            let h = ((w as f32) * (oh as f32) / (ow as f32)).round().max(1.0) as u32;
            img.resize_exact(w, h, FilterType::Lanczos3)
        }
        (None, Some(h)) => {
            let h = h.max(1);
            let w = ((h as f32) * (ow as f32) / (oh as f32)).round().max(1.0) as u32;
            img.resize_exact(w, h, FilterType::Lanczos3)
        }
        (None, None) => img,
    };
    finish(&resized, parse_format(&format), quality, &out)
}

#[tauri::command]
pub fn crop_image(
    path: String,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
    out_width: Option<u32>,
    out_height: Option<u32>,
    dpi: Option<u32>,
    format: String,
    quality: u8,
    out: String,
) -> Result<ProcessResult, String> {
    let img = load_image(&path)?;
    let (iw, ih) = (img.width(), img.height());
    let cw = width.min(iw.saturating_sub(x)).max(1);
    let ch = height.min(ih.saturating_sub(y)).max(1);
    let cropped = img.crop_imm(x, y, cw, ch);

    let final_img = match (out_width, out_height) {
        (Some(ow), Some(oh)) => cropped.resize_exact(ow.max(1), oh.max(1), FilterType::Lanczos3),
        _ => cropped,
    };

    let fmt = parse_format(&format);
    let result = finish(&final_img, fmt, quality, &out)?;
    if let Some(dpi) = dpi {
        set_dpi(Path::new(&out), dpi);
    }
    Ok(result)
}

/// Compress an image to fit under a target byte size.
///
/// JPEG path: binary-search the quality factor at full resolution; if even the lowest
/// quality overshoots, progressively downscale and retry. PNG path: optimize with oxipng,
/// downscaling when the target still can't be met.
#[tauri::command]
pub fn compress_to_size(
    path: String,
    target_bytes: u64,
    format: String,
    out: String,
) -> Result<CompressResult, String> {
    let original = load_image(&path)?;
    let (ow, oh) = (original.width(), original.height());
    if ow == 0 || oh == 0 {
        return Err("source image has zero size".into());
    }
    let fmt = parse_format(&format);
    let mut factor = 1.0f32;

    loop {
        let img = if factor >= 0.999 {
            original.clone()
        } else {
            let nw = ((ow as f32 * factor).round() as u32).max(1);
            let nh = ((oh as f32 * factor).round() as u32).max(1);
            original.resize(nw, nh, FilterType::Lanczos3)
        };

        let (bytes, quality) = match fmt {
            OutFormat::Jpeg => jpeg_under_size(&img, target_bytes),
            OutFormat::Png => (encode_png_optimized(&img)?, 100),
            _ => (encode(&img, fmt, 90)?, 100),
        };

        let under = bytes.len() as u64 <= target_bytes;
        let too_small = img.width() <= 200 || img.height() <= 200;
        if under || too_small {
            std::fs::write(&out, &bytes).map_err(|e| e.to_string())?;
            return Ok(CompressResult {
                path: out,
                width: img.width(),
                height: img.height(),
                bytes: bytes.len() as u64,
                quality,
                under_target: under,
            });
        }
        factor *= 0.85;
    }
}

/// Binary-search the highest JPEG quality whose encoded size fits under `target`.
fn jpeg_under_size(img: &DynamicImage, target: u64) -> (Vec<u8>, u8) {
    let mut lo = 5u8;
    let mut hi = 95u8;
    let mut best: Option<(Vec<u8>, u8)> = None;

    while lo <= hi {
        let mid = (lo + hi) / 2;
        let buf = encode_jpeg(img, mid).unwrap_or_default();
        if buf.len() as u64 <= target {
            best = Some((buf, mid));
            lo = mid + 1;
        } else if mid <= lo {
            break;
        } else {
            hi = mid - 1;
        }
    }

    best.unwrap_or_else(|| {
        let buf = encode_jpeg(img, 5).unwrap_or_default();
        (buf, 5)
    })
}

/// Write 300-DPI-style resolution metadata. On macOS `sips` guarantees the density that
/// Finder/Preview and `sips -g dpiWidth` read; EXIF tags are written too for portability.
fn set_dpi(path: &Path, dpi: u32) {
    write_exif_dpi(path, dpi);

    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("sips")
            .args(["-s", "dpiWidth", &dpi.to_string(), "-s", "dpiHeight", &dpi.to_string()])
            .arg(path)
            .output();
    }
}

fn write_exif_dpi(path: &Path, dpi: u32) {
    use little_exif::exif_tag::ExifTag;
    use little_exif::metadata::Metadata;
    use little_exif::rational::uR64;

    let mut metadata = Metadata::new();
    metadata.set_tag(ExifTag::XResolution(vec![uR64 {
        nominator: dpi,
        denominator: 1,
    }]));
    metadata.set_tag(ExifTag::YResolution(vec![uR64 {
        nominator: dpi,
        denominator: 1,
    }]));
    metadata.set_tag(ExifTag::ResolutionUnit(vec![2]));
    let _ = metadata.write_to_file(path);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> String {
        std::env::temp_dir()
            .join(format!("transform-test-{}-{}", std::process::id(), name))
            .to_string_lossy()
            .into_owned()
    }

    fn cleanup(paths: &[&str]) {
        for p in paths {
            let _ = std::fs::remove_file(p);
        }
    }

    fn make_noisy_jpeg(path: &str, w: u32, h: u32) {
        let mut img = image::RgbImage::new(w, h);
        for (x, y, p) in img.enumerate_pixels_mut() {
            let v = ((x.wrapping_mul(2654435761) ^ y.wrapping_mul(40503)) & 0xff) as u8;
            *p = image::Rgb([v, v.wrapping_add(x as u8), v.wrapping_add(y as u8)]);
        }
        image::DynamicImage::ImageRgb8(img).save(path).unwrap();
    }

    #[test]
    fn compress_hits_target_size() {
        let src = tmp("big.jpg");
        make_noisy_jpeg(&src, 2400, 1800);
        let out = tmp("small.jpg");
        let r = compress_to_size(src.clone(), 200 * 1024, "jpeg".into(), out.clone()).unwrap();
        assert!(r.bytes <= 200 * 1024, "expected <=200KB, got {} bytes", r.bytes);
        assert!(r.under_target);
        cleanup(&[&src, &out]);
    }

    #[test]
    fn convert_png_to_jpeg() {
        let src = tmp("conv.png");
        image::DynamicImage::ImageRgb8(image::RgbImage::new(64, 48)).save(&src).unwrap();
        let out = tmp("conv.jpg");
        let r = convert_image(src.clone(), "jpeg".into(), out.clone()).unwrap();
        assert_eq!((r.width, r.height), (64, 48));
        let bytes = std::fs::read(&out).unwrap();
        assert_eq!(&bytes[0..2], &[0xFF, 0xD8], "output is not a JPEG");
        cleanup(&[&src, &out]);
    }

    #[test]
    fn convert_to_extended_formats() {
        let src = tmp("ext.png");
        image::DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(40, 30, image::Rgba([90, 160, 220, 255])))
            .save(&src)
            .unwrap();
        for ext in ["webp", "bmp", "tiff", "gif"] {
            let out = tmp(&format!("ext-out.{ext}"));
            convert_image(src.clone(), ext.into(), out.clone()).unwrap();
            let decoded = image::open(&out).unwrap();
            assert_eq!((decoded.width(), decoded.height()), (40, 30), "{ext} dims");
            cleanup(&[&out]);
        }
        cleanup(&[&src]);
    }

    #[test]
    fn grayscale_produces_gray_pixels() {
        let src = tmp("gray.png");
        let mut img = image::RgbImage::new(32, 32);
        for (_, _, p) in img.enumerate_pixels_mut() {
            *p = image::Rgb([200, 40, 10]);
        }
        image::DynamicImage::ImageRgb8(img).save(&src).unwrap();
        let out = tmp("gray_bw.png");
        grayscale_image(src.clone(), "png".into(), out.clone()).unwrap();
        let res = image::open(&out).unwrap().to_rgb8();
        let p = res.get_pixel(5, 5);
        assert_eq!(p[0], p[1]);
        assert_eq!(p[1], p[2]);
        cleanup(&[&src, &out]);
    }

    #[test]
    fn svg_rasterizes_to_png() {
        let src = tmp("vec.svg");
        std::fs::write(
            &src,
            r##"<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#ff7843"/><circle cx="60" cy="40" r="24" fill="#fff"/></svg>"##,
        )
        .unwrap();
        let out = tmp("vec.png");
        let r = convert_image(src.clone(), "png".into(), out.clone()).unwrap();
        assert!(r.width >= 120 && r.height >= 80, "got {}x{}", r.width, r.height);
        let bytes = std::fs::read(&out).unwrap();
        assert_eq!(&bytes[0..4], &[0x89, 0x50, 0x4E, 0x47], "output is not a PNG");
        cleanup(&[&src, &out]);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn heic_decodes_via_sips() {
        let png = tmp("heicsrc.png");
        let mut img = image::RgbImage::new(240, 160);
        for (x, _, p) in img.enumerate_pixels_mut() {
            *p = image::Rgb([(x % 256) as u8, 120, 80]);
        }
        image::DynamicImage::ImageRgb8(img).save(&png).unwrap();

        let heic = tmp("img.heic");
        let enc = std::process::Command::new("sips")
            .args(["-s", "format", "heic"])
            .arg(&png)
            .arg("--out")
            .arg(&heic)
            .output()
            .unwrap();
        assert!(enc.status.success(), "sips could not create test HEIC");

        let out = tmp("fromheic.jpg");
        let r = convert_image(heic.clone(), "jpeg".into(), out.clone()).unwrap();
        assert_eq!((r.width, r.height), (240, 160));
        cleanup(&[&png, &heic, &out]);
    }

    #[test]
    fn crop_sets_exact_dimensions_and_dpi() {
        let src = tmp("crop.png");
        image::DynamicImage::ImageRgb8(image::RgbImage::new(1000, 800)).save(&src).unwrap();
        let out = tmp("crop_id.jpg");
        let r = crop_image(
            src.clone(),
            100,
            100,
            600,
            600,
            Some(600),
            Some(600),
            Some(300),
            "jpeg".into(),
            92,
            out.clone(),
        )
        .unwrap();
        assert_eq!((r.width, r.height), (600, 600));

        #[cfg(target_os = "macos")]
        {
            let dpi = std::process::Command::new("sips")
                .args(["-g", "dpiWidth"])
                .arg(&out)
                .output()
                .unwrap();
            let s = String::from_utf8_lossy(&dpi.stdout);
            assert!(s.contains("300"), "expected 300 DPI, sips reported: {}", s.trim());
        }
        cleanup(&[&src, &out]);
    }
}
