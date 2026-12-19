//! Plugin Wara: menyambungkan halaman web ke fitur Android yang tidak ada di
//! WebView, yaitu pengenalan suara (SpeechRecognizer), cetak, dan simpan file.
//! Semua perintahnya dijalankan oleh `android/.../WaraPlugin.kt`.

use tauri::{
    plugin::{Builder, TauriPlugin},
    Runtime,
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("wara")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("id.wara.plugin", "WaraPlugin")?;
            Ok(())
        })
        .build()
}
