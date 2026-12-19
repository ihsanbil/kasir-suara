# Wara untuk Android

Versi aplikasi Android dari [Wara](https://waraid.vercel.app), kasir suara untuk
warung. Dibangun dengan **Tauri 2**: inti aplikasi ditulis dengan Rust, tampilan
memakai ulang Wara versi web.

## Cara memasang

1. Buka tab **Releases** di repo ini, unduh file `Wara-x.y.z.apk` terbaru.
2. Buka file itu di HP. Bila diminta, izinkan pemasangan dari sumber ini.
3. Versi baru bisa langsung dipasang menimpa versi lama. Data warung tetap ada.

## Apa yang berbeda dari versi web

| Fitur | Cara kerja di aplikasi |
| --- | --- |
| Data | Tersimpan di HP, bisa dipakai tanpa internet. Login Supabase tetap bisa untuk sinkron antar HP. |
| Suara | Memakai pengenal suara Android (layanan suara Google di HP), gratis, tanpa API key. |
| Kamera | Pindai QR pesanan, kenali uang, dan foto nota memakai kamera HP. |
| WhatsApp | Tautan nota, tagihan, dan pengingat utang langsung membuka aplikasi WhatsApp. |
| Cetak | Struk, laporan, dan poster QR dicetak lewat layanan cetak Android (printer atau simpan PDF). |
| Unduh | Excel, gambar QRIS, dan cadangan disimpan ke folder Download. |

## Susunan repo

- `web/` salinan Wara web (repo `ihsanbil/kasir-suara`). Perbarui dengan
  `scripts/sync-web.sh ../kasir-suara`. Commit asalnya ada di `web/.sumber-commit`.
- `web-patches/` tambalan kecil khusus aplikasi untuk `web/` (misalnya tombol
  Batalkan di layar Berhasil QRIS). Dipasang saat build, jadi `web/` tetap sama
  dengan repo web.
- `src-tauri/` inti Rust: membuka jendela, membuka tautan luar di aplikasinya,
  dan memasang `bridge.js`.
- `src-tauri/bridge.js` jembatan yang mengisi fitur browser yang tidak ada di
  WebView Android (pengenalan suara, cetak, unduhan) tanpa mengubah kode web.
- `plugins/wara/` plugin Tauri dengan kode Kotlin untuk fitur Android.
- `.github/workflows/android.yml` membangun APK setiap ada perubahan di `main`.

## Membangun sendiri

Butuh Node 22, Rust, JDK 21, Android SDK dan NDK.

```bash
npm ci
npm ci --prefix web && npm run build --prefix web
npx tauri android init
npx tauri android build --apk
```
