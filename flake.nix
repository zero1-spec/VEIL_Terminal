{
  description = "Veil — keyboard-driven tiling terminal emulator (Tauri v2 + veilfetch)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachSystem [ "x86_64-linux" "aarch64-linux" ] (system:
      let
        pkgs = nixpkgs.legacyPackages.${system};
        veilPackage = pkgs.callPackage ./nix/package.nix { };
      in
      {
        packages = {
          default = veilPackage;
          veil = veilPackage;
        };

        devShells.default = pkgs.mkShell {
          nativeBuildInputs = with pkgs; [
            pkg-config
            rustc
            cargo
            nodejs_22
            python3
            wrapGAppsHook3
          ];

          buildInputs = with pkgs; [
            webkitgtk_4_1
            gtk3
            glib
            cairo
            pango
            gdk-pixbuf
            libsoup_3
            libayatana-appindicator-gtk3
            librsvg
            alsa-lib
            openssl
            xdotool
            ffmpeg
          ];

          shellHook = ''
            export WEBKIT_DISABLE_DMABUF_RENDERER=1
            echo "Veil dev shell ready (Tauri v2 + veilfetch). Run: npm install && npm run tauri dev"
          '';
        };
      });
}
