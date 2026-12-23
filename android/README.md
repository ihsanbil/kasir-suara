# Wara untuk Android

Versi aplikasi Android dari [Wara](https://waraid.vercel.app), kasir suara untuk
warung. Dibangun dengan **Tauri 2**: inti aplikasi ditulis dengan Rust, tampilan
memakai ulang Wara versi web.

## Cara memasang

1. Unduh APK dari halaman depan [waraid.vercel.app](https://waraid.vercel.app),
   atau file `Wara-x.y.z.apk` terbaru di tab **Releases** repo ini.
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

## Susunan folder

- `../web/` Wara versi web. Aplikasi memakai tampilan ini apa adanya.
- `web-patches/` tambalan kecil khusus aplikasi untuk `../web/` (misalnya tombol
  Batalkan di layar Berhasil QRIS). Dipasang hanya saat build APK, jadi web yang
  tayang tidak berubah.
- `src-tauri/` inti Rust: membuka jendela, membuka tautan luar di aplikasinya,
  dan memasang `bridge.js`.
- `src-tauri/bridge.js` jembatan yang mengisi fitur browser yang tidak ada di
  WebView Android (pengenalan suara, cetak, unduhan) tanpa mengubah kode web.
- `plugins/wara/` plugin Tauri dengan kode Kotlin untuk fitur Android.
- `tests/` tes Kotlin (pembaca notifikasi QRIS dan kalimat suara) dan tes jembatan.
- `../.github/workflows/android.yml` membangun APK setiap ada perubahan Android
  atau web di `main`, lalu menerbitkannya di Releases.

## Membangun sendiri

Butuh Node 22, Rust, JDK 21, Android SDK dan NDK.

```bash
# dari akar repo
for p in android/web-patches/*.patch; do git apply "$p"; done
npm ci --prefix web && npm run build --prefix web
cd android
npm ci
npx tauri android init
npx tauri android build --apk
```
