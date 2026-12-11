{
  lib,
  stdenvNoCC,
  fetchurl,
}:

let
  release = lib.importJSON ./release.json;
in
stdenvNoCC.mkDerivation {
  pname = "transform";
  inherit (release) version;

  src = fetchurl {
    url = "https://github.com/priyanshujain/transform/releases/download/v${release.version}/Transform_universal.app.tar.gz";
    inherit (release) hash;
  };

  sourceRoot = ".";

  # The bundle is notarized; any byte fixup touches would break its signature.
  dontFixup = true;

  installPhase = ''
    runHook preInstall
    mkdir -p $out/Applications
    cp -R Transform.app $out/Applications/
    runHook postInstall
  '';

  meta = {
    description = "A fast, fully-local office utility for macOS";
    homepage = "https://github.com/priyanshujain/transform";
    license = lib.licenses.unfree;
    sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
    platforms = lib.platforms.darwin;
  };
}
