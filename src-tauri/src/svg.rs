use std::path::Path;

/// Read an SVG's intrinsic pixel size without rasterizing it.
pub fn size(src: &Path) -> Result<(u32, u32), String> {
    let data = std::fs::read(src).map_err(|e| e.to_string())?;
    let tree =
        usvg::Tree::from_data(&data, &usvg::Options::default()).map_err(|e| e.to_string())?;
    let s = tree.size();
    Ok((s.width().round().max(1.0) as u32, s.height().round().max(1.0) as u32))
}

/// Rasterize an SVG into a `DynamicImage`.
///
/// When the artwork is small (e.g. a 24×24 icon viewBox), it is scaled up so the longest
/// side is at least `MIN_LONGEST` pixels, giving crisp raster output. Larger artwork keeps
/// its natural pixel size.
pub fn rasterize_svg(src: &Path) -> Result<image::DynamicImage, String> {
    const MIN_LONGEST: f32 = 1024.0;

    let data = std::fs::read(src).map_err(|e| e.to_string())?;
    let tree =
        usvg::Tree::from_data(&data, &usvg::Options::default()).map_err(|e| e.to_string())?;

    let size = tree.size();
    let (w, h) = (size.width(), size.height());
    if w <= 0.0 || h <= 0.0 {
        return Err("SVG has no intrinsic size".into());
    }

    let longest = w.max(h);
    let scale = if longest < MIN_LONGEST { MIN_LONGEST / longest } else { 1.0 };

    let pw = (w * scale).round().max(1.0) as u32;
    let ph = (h * scale).round().max(1.0) as u32;

    let mut pixmap =
        resvg::tiny_skia::Pixmap::new(pw, ph).ok_or("could not allocate pixmap for SVG")?;
    let transform = resvg::tiny_skia::Transform::from_scale(scale, scale);
    resvg::render(&tree, transform, &mut pixmap.as_mut());

    let mut out = image::RgbaImage::new(pw, ph);
    for (i, px) in pixmap.pixels().iter().enumerate() {
        let c = px.demultiply();
        let x = (i as u32) % pw;
        let y = (i as u32) / pw;
        out.put_pixel(x, y, image::Rgba([c.red(), c.green(), c.blue(), c.alpha()]));
    }
    Ok(image::DynamicImage::ImageRgba8(out))
}
