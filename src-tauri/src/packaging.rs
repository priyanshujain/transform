use std::path::Path;

const NIX_APP_FOLDERS: [&str; 2] = ["Home Manager Apps", "Nix Apps"];

#[tauri::command]
pub fn packaged_by() -> Option<String> {
    manager(
        std::env::var("TRANSFORM_PACKAGED_BY").ok(),
        std::env::current_exe().ok().as_deref(),
    )
}

fn manager(declared: Option<String>, exe: Option<&Path>) -> Option<String> {
    declared.filter(|manager| !manager.is_empty()).or_else(|| {
        exe.filter(|path| installed_by_nix(path))
            .map(|_| "nix".into())
    })
}

fn installed_by_nix(exe: &Path) -> bool {
    exe.starts_with("/nix/store")
        || exe.components().any(|part| {
            NIX_APP_FOLDERS
                .iter()
                .any(|folder| part.as_os_str() == *folder)
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_app_installed_by_nix_is_packaged_by_nix() {
        let store = Path::new(
            "/nix/store/abc-transform/Applications/Transform.app/Contents/MacOS/transform",
        );
        let copied = Path::new(
            "/Users/a/Applications/Home Manager Apps/Transform.app/Contents/MacOS/transform",
        );
        let applications = Path::new("/Applications/Transform.app/Contents/MacOS/transform");
        assert_eq!(manager(None, Some(store)).as_deref(), Some("nix"));
        assert_eq!(manager(None, Some(copied)).as_deref(), Some("nix"));
        assert_eq!(
            manager(Some("homebrew".into()), Some(store)).as_deref(),
            Some("homebrew")
        );
        assert_eq!(manager(Some(String::new()), Some(applications)), None);
    }
}
