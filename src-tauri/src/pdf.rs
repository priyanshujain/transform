use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use lopdf::{dictionary, Document, Object, ObjectId, Stream};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Serialize)]
pub struct PdfResult {
    pub path: String,
    pub pages: u32,
}

const A4_SHORT: f64 = 595.28;
const A4_LONG: f64 = 841.89;

/// Add an RGB8 image as a new page, placed at (tx, ty) scaled to (sw, sh) points
/// on a page of the given size. Returns the page object id.
fn image_page(
    doc: &mut Document,
    pages_id: ObjectId,
    rgb: Vec<u8>,
    w: u32,
    h: u32,
    page_w: f64,
    page_h: f64,
    sw: f64,
    sh: f64,
    tx: f64,
    ty: f64,
) -> ObjectId {
    let image_id = doc.add_object(Object::Stream(Stream::new(
        dictionary! {
            "Type" => "XObject",
            "Subtype" => "Image",
            "Width" => Object::Integer(w as i64),
            "Height" => Object::Integer(h as i64),
            "ColorSpace" => "DeviceRGB",
            "BitsPerComponent" => Object::Integer(8),
        },
        rgb,
    )));

    let content = format!("q\n{:.3} 0 0 {:.3} {:.3} {:.3} cm\n/Im0 Do\nQ\n", sw, sh, tx, ty);
    let content_id =
        doc.add_object(Object::Stream(Stream::new(dictionary! {}, content.into_bytes())));

    doc.add_object(dictionary! {
        "Type" => "Page",
        "Parent" => pages_id,
        "MediaBox" => vec![
            Object::Real(0.0),
            Object::Real(0.0),
            Object::Real(page_w as f32),
            Object::Real(page_h as f32),
        ],
        "Contents" => Object::Reference(content_id),
        "Resources" => dictionary! {
            "XObject" => dictionary! { "Im0" => Object::Reference(image_id) },
        },
    })
}

/// Finalize a page tree into a saved PDF. `kids` are page references parented to `pages_id`.
fn save_pages(doc: &mut Document, pages_id: ObjectId, kids: Vec<Object>, out: &str) -> Result<u32, String> {
    let count = kids.len() as i64;
    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => Object::Array(kids),
            "Count" => Object::Integer(count),
        }),
    );
    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => Object::Reference(pages_id),
    });
    doc.trailer.set("Root", Object::Reference(catalog_id));
    doc.compress();
    doc.save(out).map_err(|e| e.to_string())?;
    Ok(count as u32)
}

/// Decode an image to packed RGB8, compositing any alpha over white.
fn flatten_to_rgb(img: &image::DynamicImage) -> Vec<u8> {
    if img.color().has_alpha() {
        let rgba = img.to_rgba8();
        let mut out = Vec::with_capacity((rgba.width() * rgba.height() * 3) as usize);
        for p in rgba.pixels() {
            let [r, g, b, a] = p.0;
            let a = a as u32;
            let over = |c: u8| (((c as u32) * a + 255 * (255 - a)) / 255) as u8;
            out.push(over(r));
            out.push(over(g));
            out.push(over(b));
        }
        out
    } else {
        img.to_rgb8().into_raw()
    }
}

/// Build a one-page-per-image PDF. Each page is A4 (orientation following the
/// image), with the image scaled to fit and centered.
#[tauri::command]
pub fn images_to_pdf(paths: Vec<String>, out: String) -> Result<PdfResult, String> {
    if paths.is_empty() {
        return Err("no images to add".into());
    }

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let mut kids: Vec<Object> = Vec::new();

    for path in &paths {
        let img = image::open(path).map_err(|e| format!("{}: {}", path, e))?;
        let w = img.width().max(1);
        let h = img.height().max(1);
        let rgb = flatten_to_rgb(&img);

        let (page_w, page_h) = if w >= h {
            (A4_LONG, A4_SHORT)
        } else {
            (A4_SHORT, A4_LONG)
        };
        let scale = (page_w / w as f64).min(page_h / h as f64);
        let sw = w as f64 * scale;
        let sh = h as f64 * scale;
        let tx = (page_w - sw) / 2.0;
        let ty = (page_h - sh) / 2.0;

        let page_id = image_page(&mut doc, pages_id, rgb, w, h, page_w, page_h, sw, sh, tx, ty);
        kids.push(Object::Reference(page_id));
    }

    let pages = save_pages(&mut doc, pages_id, kids, &out)?;
    Ok(PdfResult { path: out, pages })
}

// ---------------------------------------------------------------------------
// Text to PDF
// ---------------------------------------------------------------------------

const TXT_MARGIN: f64 = 54.0;
const TXT_SIZE: f64 = 11.0;
const TXT_LEADING: f64 = 15.0;
// Courier is monospaced: every glyph is 600/1000 em wide.
const COURIER_ADVANCE: f64 = 0.6;

fn wrap_line(line: &str, max: usize) -> Vec<String> {
    let line = line.replace('\t', "    ");
    if line.trim().is_empty() {
        return vec![String::new()];
    }
    let mut out: Vec<String> = Vec::new();
    let mut cur = String::new();
    for word in line.split(' ') {
        if word.chars().count() > max {
            if !cur.is_empty() {
                out.push(std::mem::take(&mut cur));
            }
            let mut chunk = String::new();
            for ch in word.chars() {
                if chunk.chars().count() == max {
                    out.push(std::mem::take(&mut chunk));
                }
                chunk.push(ch);
            }
            cur = chunk;
            continue;
        }
        let joined = if cur.is_empty() { 0 } else { 1 };
        if cur.chars().count() + joined + word.chars().count() > max {
            out.push(std::mem::take(&mut cur));
            cur = word.to_string();
        } else {
            if !cur.is_empty() {
                cur.push(' ');
            }
            cur.push_str(word);
        }
    }
    out.push(cur);
    out
}

fn text_content(lines: &[String]) -> Vec<u8> {
    let y0 = A4_LONG - TXT_MARGIN - TXT_SIZE;
    let mut c: Vec<u8> = Vec::new();
    c.extend_from_slice(
        format!(
            "BT\n/F1 {} Tf\n{} TL\n{:.2} {:.2} Td\n",
            TXT_SIZE, TXT_LEADING, TXT_MARGIN, y0
        )
        .as_bytes(),
    );
    for line in lines {
        c.push(b'(');
        for ch in line.chars() {
            match ch {
                '\\' => c.extend_from_slice(b"\\\\"),
                '(' => c.extend_from_slice(b"\\("),
                ')' => c.extend_from_slice(b"\\)"),
                _ => {
                    let u = ch as u32;
                    c.push(if u <= 255 { u as u8 } else { b'?' });
                }
            }
        }
        c.extend_from_slice(b") Tj\nT*\n");
    }
    c.extend_from_slice(b"ET\n");
    c
}

/// Render plain text into a paginated PDF using the built-in Courier font.
#[tauri::command]
pub fn text_to_pdf(text: String, out: String) -> Result<PdfResult, String> {
    let usable_w = A4_SHORT - TXT_MARGIN * 2.0;
    let usable_h = A4_LONG - TXT_MARGIN * 2.0;
    let cols = ((usable_w / (TXT_SIZE * COURIER_ADVANCE)).floor() as usize).max(1);
    let rows = ((usable_h / TXT_LEADING).floor() as usize).max(1);

    let mut wrapped: Vec<String> = Vec::new();
    for line in text.split('\n') {
        wrapped.extend(wrap_line(line, cols));
    }
    if wrapped.is_empty() {
        wrapped.push(String::new());
    }

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let font_id = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Courier",
    });
    let mut kids: Vec<Object> = Vec::new();

    for chunk in wrapped.chunks(rows) {
        let content_id = doc.add_object(Object::Stream(Stream::new(
            dictionary! {},
            text_content(chunk),
        )));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![
                Object::Real(0.0),
                Object::Real(0.0),
                Object::Real(A4_SHORT as f32),
                Object::Real(A4_LONG as f32),
            ],
            "Contents" => Object::Reference(content_id),
            "Resources" => dictionary! {
                "Font" => dictionary! { "F1" => Object::Reference(font_id) },
            },
        });
        kids.push(Object::Reference(page_id));
    }

    let pages = save_pages(&mut doc, pages_id, kids, &out)?;
    Ok(PdfResult { path: out, pages })
}

// ---------------------------------------------------------------------------
// Flatten to PDF (redaction)
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct FlatPage {
    /// base64 PNG (no data-URL prefix) of the rendered, redacted page.
    pub png: String,
    /// Page size in PDF points.
    pub width: f64,
    pub height: f64,
}

/// Rebuild a PDF from already-rendered page images. Because every page becomes a
/// raster image, any text covered by a redaction box is permanently gone.
#[tauri::command]
pub fn flatten_to_pdf(pages: Vec<FlatPage>, out: String) -> Result<PdfResult, String> {
    if pages.is_empty() {
        return Err("no pages to write".into());
    }

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let mut kids: Vec<Object> = Vec::new();

    for page in &pages {
        let bytes = STANDARD.decode(page.png.as_bytes()).map_err(|e| e.to_string())?;
        let img = image::load_from_memory(&bytes).map_err(|e| e.to_string())?;
        let w = img.width().max(1);
        let h = img.height().max(1);
        let rgb = flatten_to_rgb(&img);
        let page_id = image_page(
            &mut doc, pages_id, rgb, w, h, page.width, page.height, page.width, page.height, 0.0,
            0.0,
        );
        kids.push(Object::Reference(page_id));
    }

    let pages_n = save_pages(&mut doc, pages_id, kids, &out)?;
    Ok(PdfResult { path: out, pages: pages_n })
}

fn name(s: &str) -> Vec<u8> {
    s.as_bytes().to_vec()
}

fn type_of(obj: &Object) -> Option<Vec<u8>> {
    obj.as_dict()
        .ok()?
        .get(b"Type")
        .ok()?
        .as_name()
        .ok()
        .map(|n| n.to_vec())
}

/// Merge several PDFs (in the given order) into one file, rebuilding a single page tree.
#[tauri::command]
pub fn combine_pdfs(paths: Vec<String>, out: String) -> Result<PdfResult, String> {
    if paths.is_empty() {
        return Err("no PDFs to combine".into());
    }

    let mut max_id = 1u32;
    let mut page_ids: Vec<ObjectId> = Vec::new();
    let mut objects: BTreeMap<ObjectId, Object> = BTreeMap::new();

    for path in &paths {
        let mut doc = Document::load(path).map_err(|e| format!("{}: {}", path, e))?;
        doc.renumber_objects_with(max_id);
        max_id = doc.max_id + 1;

        let mut pages: Vec<(u32, ObjectId)> = doc.get_pages().into_iter().collect();
        pages.sort_by_key(|(n, _)| *n);
        for (_, oid) in pages {
            page_ids.push(oid);
        }
        for (id, obj) in doc.objects {
            objects.insert(id, obj);
        }
    }

    let mut document = Document::with_version("1.5");

    let mut catalog_id: Option<ObjectId> = None;
    let mut pages_id: Option<ObjectId> = None;
    for (id, obj) in &objects {
        match type_of(obj).as_deref() {
            Some(b"Catalog") => {
                if catalog_id.is_none() {
                    catalog_id = Some(*id);
                }
            }
            Some(b"Pages") => {
                if pages_id.is_none() {
                    pages_id = Some(*id);
                }
            }
            Some(b"Page") | Some(b"Outlines") | Some(b"Outline") => {}
            _ => {
                document.objects.insert(*id, obj.clone());
            }
        }
    }

    let pages_id = pages_id.ok_or("input PDF has no page tree")?;
    let catalog_id = catalog_id.ok_or("input PDF has no catalog")?;

    for oid in &page_ids {
        if let Some(dict) = objects.get(oid).and_then(|o| o.as_dict().ok()) {
            let mut dict = dict.clone();
            dict.set(name("Parent"), Object::Reference(pages_id));
            document.objects.insert(*oid, Object::Dictionary(dict));
        }
    }

    let mut pages_dict = objects
        .get(&pages_id)
        .and_then(|o| o.as_dict().ok())
        .cloned()
        .unwrap_or_else(lopdf::Dictionary::new);
    pages_dict.set(name("Count"), Object::Integer(page_ids.len() as i64));
    pages_dict.set(
        name("Kids"),
        Object::Array(page_ids.iter().map(|id| Object::Reference(*id)).collect()),
    );
    pages_dict.remove(b"Parent");
    document.objects.insert(pages_id, Object::Dictionary(pages_dict));

    let mut catalog_dict = objects
        .get(&catalog_id)
        .and_then(|o| o.as_dict().ok())
        .cloned()
        .unwrap_or_else(lopdf::Dictionary::new);
    catalog_dict.set(name("Pages"), Object::Reference(pages_id));
    catalog_dict.remove(b"Outlines");
    document
        .objects
        .insert(catalog_id, Object::Dictionary(catalog_dict));

    document.trailer.set(name("Root"), Object::Reference(catalog_id));
    document.max_id = max_id;
    document.renumber_objects();
    document.compress();
    document.save(&out).map_err(|e| e.to_string())?;

    Ok(PdfResult {
        path: out,
        pages: page_ids.len() as u32,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::dictionary;

    fn tmp(name: &str) -> String {
        std::env::temp_dir()
            .join(format!("transform-test-{}-{}", std::process::id(), name))
            .to_string_lossy()
            .into_owned()
    }

    fn make_pdf(path: &str, pages: usize) {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let mut kids = Vec::new();
        for _ in 0..pages {
            let page_id = doc.add_object(dictionary! {
                "Type" => "Page",
                "Parent" => pages_id,
                "MediaBox" => vec![
                    Object::Integer(0),
                    Object::Integer(0),
                    Object::Integer(612),
                    Object::Integer(792),
                ],
            });
            kids.push(Object::Reference(page_id));
        }
        let count = kids.len() as i64;
        let pages_dict = dictionary! {
            "Type" => "Pages",
            "Kids" => Object::Array(kids),
            "Count" => Object::Integer(count),
        };
        doc.objects.insert(pages_id, Object::Dictionary(pages_dict));
        let catalog_id = doc.add_object(dictionary! {
            "Type" => "Catalog",
            "Pages" => Object::Reference(pages_id),
        });
        doc.trailer.set("Root", Object::Reference(catalog_id));
        doc.save(path).unwrap();
    }

    fn make_png(path: &str, w: u32, h: u32) {
        image::RgbImage::from_pixel(w, h, image::Rgb([120, 200, 90]))
            .save(path)
            .unwrap();
    }

    #[test]
    fn images_to_pdf_one_page_per_image() {
        let a = tmp("a.png");
        let b = tmp("b.png");
        let out = tmp("images.pdf");
        make_png(&a, 4, 2);
        make_png(&b, 2, 5);

        let r = images_to_pdf(vec![a.clone(), b.clone()], out.clone()).unwrap();
        assert_eq!(r.pages, 2);

        let doc = Document::load(&out).unwrap();
        assert_eq!(doc.get_pages().len(), 2);

        for p in [&a, &b, &out] {
            let _ = std::fs::remove_file(p);
        }
    }

    #[test]
    fn text_to_pdf_paginates_long_text() {
        let out = tmp("text.pdf");
        let text = (0..200).map(|i| format!("line number {i}")).collect::<Vec<_>>().join("\n");
        let r = text_to_pdf(text, out.clone()).unwrap();
        assert!(r.pages >= 2, "expected multiple pages, got {}", r.pages);
        let doc = Document::load(&out).unwrap();
        assert_eq!(doc.get_pages().len() as u32, r.pages);
        let _ = std::fs::remove_file(&out);
    }

    #[test]
    fn flatten_rebuilds_from_page_images() {
        let png = tmp("flat.png");
        make_png(&png, 30, 40);
        let bytes = std::fs::read(&png).unwrap();
        let b64 = super::STANDARD.encode(&bytes);
        let out = tmp("flat.pdf");

        let r = flatten_to_pdf(
            vec![FlatPage { png: b64, width: 200.0, height: 300.0 }],
            out.clone(),
        )
        .unwrap();
        assert_eq!(r.pages, 1);
        assert_eq!(Document::load(&out).unwrap().get_pages().len(), 1);

        for p in [&png, &out] {
            let _ = std::fs::remove_file(p);
        }
    }

    #[test]
    fn combine_preserves_page_count() {
        let a = tmp("a.pdf");
        let b = tmp("b.pdf");
        let out = tmp("merged.pdf");
        make_pdf(&a, 2);
        make_pdf(&b, 3);

        let r = combine_pdfs(vec![a.clone(), b.clone()], out.clone()).unwrap();
        assert_eq!(r.pages, 5);

        let merged = Document::load(&out).unwrap();
        assert_eq!(merged.get_pages().len(), 5);

        for p in [&a, &b, &out] {
            let _ = std::fs::remove_file(p);
        }
    }
}
