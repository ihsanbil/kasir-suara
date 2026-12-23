# Kunci tanda tangan APK

`wara-debug.keystore` adalah kunci *debug* biasa (sandi `android`, alias
`androiddebugkey`), sama seperti kunci debug bawaan Android. Kunci ini tidak
rahasia. Gunanya hanya supaya setiap APK hasil GitHub Actions ditandatangani
dengan kunci yang sama, jadi versi baru bisa dipasang menimpa versi lama tanpa
menghapus data warung di HP.

Untuk rilis ke Play Store nanti, buat kunci rilis baru dan simpan sebagai
secret repo, jangan di sini.
