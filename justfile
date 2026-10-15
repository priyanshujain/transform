install:
    pnpm install
    pnpm tauri build --bundles app
    rm -rf /Applications/Transform.app
    cp -R src-tauri/target/release/bundle/macos/Transform.app /Applications/
