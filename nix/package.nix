{ lib
, rustPlatform
, pkg-config
, wrapGAppsHook3
, webkitgtk_4_1
, gtk3
, glib
, cairo
, pango
, gdk-pixbuf
, libsoup_3
, libayatana-appindicator-gtk3
, librsvg
, alsa-lib
, openssl
, xdotool
}:

rustPlatform.buildRustPackage {
  pname = "veilfetch";
  version = "0.2.0";

  src = ../src-tauri;

  # Note: src-tauri/Cargo.lock is not tracked in git. Generate it locally first
  # (`cargo generate-lockfile --manifest-path src-tauri/Cargo.toml`) before `nix build`.
  cargoLock = {
    lockFile = ../src-tauri/Cargo.lock;
  };

  cargoBuildFlags = [ "--bin" "veilfetch" ];
  cargoTestFlags = [ "--bin" "veilfetch" ];

  nativeBuildInputs = [
    pkg-config
    wrapGAppsHook3
  ];

  buildInputs = [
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
  ];

  meta = with lib; {
    description = "Built-in cross-OS system-info and media tool for Veil terminal";
    homepage = "https://github.com/zero1-spec/VEIL_Terminal";
    license = licenses.mit;
    mainProgram = "veilfetch";
    platforms = platforms.linux;
  };
}
