{
  description = "Transform, a fast, fully-local office utility for macOS";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      system = "aarch64-darwin";
      pkgs = import nixpkgs {
        inherit system;
        config.allowUnfree = true;
      };
    in
    {
      overlays.default = final: prev: {
        transform = final.callPackage ./nix/package.nix { };
      };

      packages.${system} = {
        transform = pkgs.callPackage ./nix/package.nix { };
        default = self.packages.${system}.transform;
      };
    };
}
