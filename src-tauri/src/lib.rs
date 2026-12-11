mod files;
mod heic;
mod image_ops;
mod packaging;
mod pdf;
mod qr;
mod sheets;
mod svg;
mod vision;

#[cfg(desktop)]
use tauri::menu::{Menu, MenuItemBuilder, MenuItemKind, PredefinedMenuItem, SubmenuBuilder};
#[cfg(desktop)]
use tauri::{Emitter, Runtime};

#[cfg(desktop)]
fn build_menu<R: Runtime>(handle: &tauri::AppHandle<R>) -> tauri::Result<Menu<R>> {
    let menu = Menu::default(handle)?;
    let check_updates =
        MenuItemBuilder::with_id("check-updates", "Check for Updates…").build(handle)?;

    let file_submenu = menu.items()?.into_iter().find_map(|item| match item {
        MenuItemKind::Submenu(submenu) if submenu.text().map(|t| t == "File").unwrap_or(false) => {
            Some(submenu)
        }
        _ => None,
    });

    match file_submenu {
        Some(submenu) => {
            submenu.prepend_items(&[
                &check_updates,
                &PredefinedMenuItem::separator(handle)?,
            ])?;
        }
        None => {
            let submenu = SubmenuBuilder::new(handle, "File")
                .item(&check_updates)
                .build()?;
            menu.insert(&submenu, 1)?;
        }
    }
    Ok(menu)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();

    #[cfg_attr(mobile, allow(unused_mut))]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init());

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_process::init());
        if context.config().plugins.0.contains_key("updater") {
            builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
        }
    }

    #[cfg(desktop)]
    {
        builder = builder
            .menu(|handle| build_menu(handle))
            .on_menu_event(|app, event| {
                if event.id().0.as_str() == "check-updates" {
                    app.emit("menu-action", "check-updates").ok();
                }
            });
    }

    builder
        .invoke_handler(tauri::generate_handler![
            packaging::packaged_by,
            image_ops::image_info,
            image_ops::make_preview,
            image_ops::prepare_image,
            image_ops::convert_image,
            image_ops::grayscale_image,
            image_ops::resize_image,
            image_ops::crop_image,
            image_ops::compress_to_size,
            pdf::combine_pdfs,
            pdf::images_to_pdf,
            pdf::text_to_pdf,
            pdf::flatten_to_pdf,
            qr::generate_qr,
            qr::qr_preview,
            sheets::merge_sheets,
            sheets::convert_sheet,
            files::read_file_bytes,
            files::write_base64,
            files::write_text_file,
            vision::remove_background,
            vision::recognize_text
        ])
        .run(context)
        .expect("error while running transform");
}
