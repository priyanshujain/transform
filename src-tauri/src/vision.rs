use crate::image_ops::ProcessResult;

/// Remove an image's background using Apple Vision, writing a transparent PNG cutout.
/// `background` is "transparent" (default), "white", or "black" for a solid backdrop.
#[tauri::command]
pub fn remove_background(path: String, out: String, background: String) -> Result<ProcessResult, String> {
    #[cfg(target_os = "macos")]
    {
        macos::remove_background(&path, &out, &background)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (path, out, background);
        Err("Background removal is only available on macOS.".into())
    }
}

/// Recognize text in an image using Apple Vision, returning the recognized lines.
#[tauri::command]
pub fn recognize_text(path: String) -> Result<String, String> {
    #[cfg(target_os = "macos")]
    {
        macos::recognize_text(&path)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = path;
        Err("Image to text is only available on macOS.".into())
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use crate::image_ops::ProcessResult;
    use objc2::rc::{autoreleasepool, Retained};
    use objc2::runtime::AnyObject;
    use objc2::AnyThread;
    use objc2_core_graphics::CGColorSpace;
    use objc2_core_image::{kCIFormatRGBA8, CIColor, CIContext, CIImage, CIImageRepresentationOption};
    use objc2_foundation::{NSArray, NSDictionary, NSError, NSString, NSURL};
    use objc2_vision::{
        VNGenerateForegroundInstanceMaskRequest, VNImageOption, VNImageRequestHandler,
        VNRecognizeTextRequest, VNRequest, VNRequestTextRecognitionLevel,
    };

    fn ns_error(err: &NSError) -> String {
        err.localizedDescription().to_string()
    }

    fn make_handler(path: &str) -> Retained<VNImageRequestHandler> {
        let url = NSURL::fileURLWithPath(&NSString::from_str(path));
        let options: Retained<NSDictionary<VNImageOption, AnyObject>> = NSDictionary::new();
        unsafe { VNImageRequestHandler::initWithURL_options(VNImageRequestHandler::alloc(), &url, &options) }
    }

    fn perform(handler: &VNImageRequestHandler, request: &VNRequest) -> Result<(), String> {
        let requests = NSArray::from_slice(&[request]);
        handler.performRequests_error(&requests).map_err(|e| ns_error(&e))
    }

    pub fn recognize_text(path: &str) -> Result<String, String> {
        autoreleasepool(|_| {
            let handler = make_handler(path);
            let request = VNRecognizeTextRequest::new();
            request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
            request.setUsesLanguageCorrection(true);
            request.setAutomaticallyDetectsLanguage(true);

            perform(&handler, request.as_ref())?;

            let mut text = String::new();
            if let Some(results) = request.results() {
                for observation in results.iter() {
                    if let Some(candidate) = observation.topCandidates(1).firstObject() {
                        if !text.is_empty() {
                            text.push('\n');
                        }
                        text.push_str(&candidate.string().to_string());
                    }
                }
            }
            Ok(text)
        })
    }

    pub fn remove_background(path: &str, out: &str, background: &str) -> Result<ProcessResult, String> {
        autoreleasepool(|_| {
            let handler = make_handler(path);
            let request = unsafe { VNGenerateForegroundInstanceMaskRequest::new() };

            perform(&handler, request.as_ref())?;

            let observation = unsafe { request.results() }
                .and_then(|r| r.firstObject())
                .ok_or("No foreground subject was detected in this image.")?;
            let instances = unsafe { observation.allInstances() };
            let pixel_buffer = unsafe {
                observation.generateMaskedImageOfInstances_fromRequestHandler_croppedToInstancesExtent_error(
                    &instances, &handler, false,
                )
            }
            .map_err(|e| ns_error(&e))?;

            let cutout = unsafe { CIImage::imageWithCVPixelBuffer(&pixel_buffer) };
            let image = match background {
                "white" => composite_over(&cutout, 1.0),
                "black" => composite_over(&cutout, 0.0),
                _ => cutout,
            };
            let (width, height) = write_png(&image, out)?;

            let bytes = std::fs::metadata(out).map(|m| m.len()).unwrap_or(0);
            Ok(ProcessResult {
                path: out.to_string(),
                width,
                height,
                bytes,
            })
        })
    }

    /// Composite the cutout over a solid gray backdrop (level 0.0 = black, 1.0 = white),
    /// cropped to the cutout's own extent so the result stays finite for PNG encoding.
    fn composite_over(cutout: &CIImage, level: f64) -> Retained<CIImage> {
        let extent = unsafe { cutout.extent() };
        let color = unsafe { CIColor::colorWithRed_green_blue(level, level, level) };
        let backdrop = unsafe { CIImage::imageWithColor(&color).imageByCroppingToRect(extent) };
        unsafe { cutout.imageByCompositingOverImage(&backdrop) }
    }

    fn write_png(image: &CIImage, out: &str) -> Result<(u32, u32), String> {
        let extent = unsafe { image.extent() };
        let context = unsafe { CIContext::context() };
        let url = NSURL::fileURLWithPath(&NSString::from_str(out));
        let color_space = CGColorSpace::new_device_rgb().ok_or("Could not create an RGB color space.")?;
        let options: Retained<NSDictionary<CIImageRepresentationOption, AnyObject>> = NSDictionary::new();

        unsafe {
            context.writePNGRepresentationOfImage_toURL_format_colorSpace_options_error(
                image,
                &url,
                kCIFormatRGBA8,
                &color_space,
                &options,
            )
        }
        .map_err(|e| ns_error(&e))?;

        let width = extent.size.width.round().max(0.0) as u32;
        let height = extent.size.height.round().max(0.0) as u32;
        Ok((width, height))
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;
    use std::path::Path;

    fn fixture(name: &str) -> String {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures")
            .join(name)
            .to_string_lossy()
            .into_owned()
    }

    fn tmp(name: &str) -> String {
        std::env::temp_dir()
            .join(format!("transform-vision-{}-{}", std::process::id(), name))
            .to_string_lossy()
            .into_owned()
    }

    #[test]
    fn ocr_reads_known_text() {
        let text = recognize_text(fixture("ocr-sample.png")).unwrap();
        assert!(text.contains("Transform"), "OCR output missing expected text: {text:?}");
    }

    #[test]
    fn remove_background_writes_transparent_png() {
        let out = tmp("cutout.png");
        let result = remove_background(fixture("subject.png"), out.clone(), "transparent".into()).unwrap();
        assert!(result.width > 0 && result.height > 0);

        let img = image::open(&out).expect("output is not a readable image");
        let rgba = img.to_rgba8();
        assert!(
            rgba.pixels().any(|p| p[3] == 0),
            "expected the removed background to leave transparent pixels"
        );
        let _ = std::fs::remove_file(&out);
    }

    #[test]
    fn heic_input_decodes_natively() {
        let text = recognize_text(fixture("ocr-sample.heic")).unwrap();
        assert!(text.contains("Transform"), "HEIC OCR output missing text: {text:?}");

        let out = tmp("heic-cutout.png");
        remove_background(fixture("subject.heic"), out.clone(), "transparent".into()).unwrap();
        let rgba = image::open(&out).unwrap().to_rgba8();
        assert!(rgba.pixels().any(|p| p[3] == 0), "expected transparent pixels from HEIC cutout");
        let _ = std::fs::remove_file(&out);
    }

    #[test]
    fn remove_background_white_is_opaque() {
        let out = tmp("cutout-white.png");
        remove_background(fixture("subject.png"), out.clone(), "white".into()).unwrap();
        let img = image::open(&out).unwrap().to_rgba8();
        assert!(img.pixels().all(|p| p[3] == 255), "white background should be fully opaque");
        let corner = img.get_pixel(2, 2);
        assert!(corner[0] > 240 && corner[1] > 240 && corner[2] > 240, "corner should be white, got {corner:?}");
        let _ = std::fs::remove_file(&out);
    }
}
