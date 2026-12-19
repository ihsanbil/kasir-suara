//! Inti aplikasi Wara versi Android.
//!
//! Tampilan memakai ulang Wara versi web (folder `web/`), dimuat dari dalam
//! APK sehingga tetap bisa dibuka tanpa internet. Rust membuka jendela,
//! memasang jembatan (`bridge.js`) yang mengganti fitur browser yang tidak
//! ada di WebView Android (pengenalan suara, cetak, unduh file), dan membuka
//! tautan luar seperti WhatsApp di aplikasinya sendiri.

use tauri::{Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// Skrip yang dijalankan sebelum halaman Wara dimuat.
const BRIDGE: &str = concat!(include_str!("../payment-parse.js"), "\n", include_str!("../bridge.js"));

/// Alamat yang termasuk aplikasi sendiri. Selain ini dibuka di aplikasi lain.
fn is_internal(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "about" | "blob" | "data" | "asset" | "ipc" => true,
        "http" | "https" => matches!(
            url.host_str(),
            Some("tauri.localhost") | Some("ipc.localhost") | Some("asset.localhost") | Some("localhost")
        ),
        _ => false,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_wara::init())
        .setup(|app| {
            let handle = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Wara")
                // https://tauri.localhost adalah konteks aman, syarat kamera dan mikrofon di WebView.
                .use_https_scheme(true)
                .initialization_script(BRIDGE)
                .on_navigation(move |url| {
                    if is_internal(url) {
                        return true;
                    }
                    // wa.me, tel:, mailto:, peta, dan situs lain dibuka di aplikasinya.
                    let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    false
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("gagal menjalankan Wara");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn alamat_aplikasi_tetap_di_dalam() {
        assert!(is_internal(&Url::parse("https://tauri.localhost/kasir").unwrap()));
        assert!(is_internal(&Url::parse("http://tauri.localhost/").unwrap()));
        assert!(is_internal(&Url::parse("tauri://localhost/").unwrap()));
    }

    #[test]
    fn tautan_luar_dibuka_di_aplikasi_lain() {
        assert!(!is_internal(&Url::parse("https://wa.me/628123?text=halo").unwrap()));
        assert!(!is_internal(&Url::parse("tel:08123").unwrap()));
        assert!(!is_internal(&Url::parse("https://aqahmgthedwgwbtktboz.supabase.co/").unwrap()));
    }
}
