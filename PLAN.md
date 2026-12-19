# Rencana Pengembangan Wara

Dokumen ini adalah rencana kerja dan standar wajib proyek **Wara**, aplikasi kasir berbasis suara untuk warung dan UMKM. Dibuat untuk lomba PADECO 2026 kategori Vibe Coding (tema produktivitas). Semua keputusan di bawah wajib diikuti selama pengembangan dan dicek ulang sebelum pengumpulan.

## 1. Masalah dan solusi

Pemilik warung mencatat penjualan sambil melayani pembeli. Tangan sibuk, pembeli antre, dan pencatatan sering dilewati. Akibatnya stok habis tanpa disadari, omzet tidak tercatat, dan utang pelanggan tercecer di buku tulis.

Wara membuat pencatatan secepat bicara. Pemilik cukup bilang *"dua es teh sama satu indomie goreng"* dan aplikasi menyusun struk, menghitung total, mengurangi stok, lalu menyimpan transaksi. Tanpa biaya: tidak ada AI berbayar, tidak ada server, dan data tersimpan di perangkat sendiri.

## 2. Siapa penggunanya

- Pemilik warung, kios, kedai minuman, dan UMKM kecil.
- Memakai HP Android kelas menengah ke bawah, sering di tempat terang dan bising.
- Tidak selalu melek teknologi, jadi tombol harus besar, teks jelas, dan alur pendek.

## 3. Fitur

### Inti (wajib jadi)
1. **Kelola produk**: tambah, ubah, hapus, harga jual, harga modal, stok, batas stok minimum, satuan, kategori, dan nama lain (alias) supaya ucapan seperti "teh es" tetap dikenali sebagai "Es Teh".
2. **Kasir manual**: tombol produk, pencarian, keranjang dalam bentuk struk, ubah jumlah, total, uang dibayar, dan kembalian.
3. **Kasir suara**: Web Speech API bawaan browser (bahasa Indonesia), lalu diproses parser buatan sendiri. Hasilnya ditampilkan di layar konfirmasi sebelum masuk struk.
4. **Perintah suara lengkap**: menambah barang, menghapus barang ("hapus es teh"), membayar ("bayar lima puluh ribu"), dan mengosongkan struk ("kosongkan").
5. **Simpan transaksi atomik**: transaksi dan pengurangan stok disimpan dalam satu transaksi database, jadi tidak ada data setengah jadi.
6. **Laporan**: omzet, laba kotor, jumlah transaksi, rata-rata belanja, barang terlaris, grafik 7 hari, dan jam ramai.
7. **Peringatan stok menipis**: lencana di menu, daftar barang yang perlu dibeli lagi.
8. **Mode offline (PWA)**: bisa dipasang di layar utama HP dan tetap jalan tanpa internet (kecuali pengenalan suara, yang di Chrome butuh internet; saat offline aplikasi memberi tahu dan tombol manual tetap jalan).

### Pembeda (nilai inovasi)
9. **Buku utang (kasbon)**: transaksi bisa dicatat sebagai utang atas nama pelanggan, lalu ditandai lunas. Ini kebiasaan nyata warung di Indonesia.
10. **Bacakan total**: aplikasi membacakan total dan kembalian dengan suara (Speech Synthesis bawaan browser), memakai fungsi terbilang Indonesia buatan sendiri.
11. **Kolom ketik perintah**: parser yang sama bisa dipakai dengan mengetik, berguna di browser tanpa dukungan suara dan saat suasana bising.
12. **Riwayat mutasi stok**: setiap perubahan stok (penjualan, stok masuk, koreksi) tercatat beserta alasannya.
13. **Cadangan data**: ekspor dan impor JSON, serta ekspor transaksi ke CSV untuk dibuka di Excel.
14. **Data contoh**: satu tombol untuk mengisi produk dan transaksi contoh, supaya juri bisa langsung mencoba.

## 4. Arsitektur

```
src/
├── db/            skema Dexie (IndexedDB) dan data contoh
├── services/      logika bisnis yang menyentuh database (produk, transaksi, utang, cadangan)
├── lib/
│   ├── parser/    parser perintah suara (angka, normalisasi, pencocokan ejaan, intent)
│   ├── report.js  perhitungan laporan (fungsi murni, mudah diuji)
│   ├── terbilang.js angka menjadi kata
│   └── format.js  format rupiah dan tanggal
├── hooks/         hook React (pengenalan suara, keranjang, status online, suara)
├── components/    komponen tampilan yang dipakai ulang
└── pages/         halaman: Kasir, Produk, Laporan, Utang, Pengaturan
```

Aturan lapisan: `pages` boleh memanggil `components`, `hooks`, dan `services`. `services` memanggil `db` dan `lib`. `lib` tidak boleh tahu soal React atau database, sehingga parser dan laporan bisa diuji tanpa browser.

### Alur parser suara
1. **Normalisasi**: huruf kecil, buang tanda baca, rapikan imbuhan "se-" (segelas → 1 gelas), pisahkan "50rb" menjadi angka.
2. **Pecah segmen**: kalimat dipecah di kata sambung (dan, sama, terus, lalu, plus, koma).
3. **Kenali intent tiap segmen**: bayar, hapus, kosongkan, atau tambah barang.
4. **Baca angka**: angka digit maupun kata ("dua puluh lima", "seribu", "setengah lusin", "satu setengah").
5. **Cocokkan produk**: n-gram kata dibandingkan dengan nama dan alias produk memakai jarak Damerau-Levenshtein plus kunci fonetik sederhana (dj→j, oe→u, huruf ganda). Skor di bawah ambang ditandai "tidak yakin".
6. **Hasil**: daftar barang beserta jumlah dan tingkat keyakinan, kata yang tidak dikenali, dan perintah bayar atau hapus. Semua tampil di layar konfirmasi.

## 5. Standar wajib

### Kode
- Tidak ada kode yang disalin dari proyek lama. Semua ditulis baru selama masa lomba.
- Fungsi kecil dengan satu tugas. Logika yang tidak langsung terbaca diberi komentar yang menjelaskan alasannya, terutama parser.
- Nama variabel dan fungsi jelas. Komentar dan teks antarmuka dalam bahasa Indonesia.
- Parser, terbilang, dan laporan wajib punya unit test (Vitest) dan semuanya lulus sebelum deploy.
- Uang disimpan sebagai bilangan bulat rupiah. Tidak ada pembulatan desimal.
- Tidak ada API key, tidak ada layanan berbayar, tidak ada pelacak.

### Tampilan (anti template)
- **Ikon**: hanya Lucide (SVG). Tidak ada emoji sebagai ikon.
- **Identitas visual dari dunia warung**: hijau rolling door warung sebagai warna utama, kuning terpal sebagai aksen aktif, dan struk kertas termal (tepi bergerigi, huruf mono khas printer kasir) sebagai elemen paling berkesan. Huruf mono hanya dipakai di struk, karena memang meniru cetakan printer kasir.
- **Huruf**: Plus Jakarta Sans (karya Tokotype, foundry Indonesia, dibuat untuk identitas kota Jakarta) untuk seluruh antarmuka, IBM Plex Mono khusus struk. Font dipasang lokal supaya tetap tampil saat offline.
- **Dilarang**: label huruf kapital semua, teks kecil di atas setiap judul, satu kata diwarnai beda di judul, gradasi sebagai hiasan, semua kartu dengan sudut dan bayangan yang sama, tanda panah di teks tombol, dan latar krem dengan aksen oranye bata.
- **Animasi**: hanya untuk menjawab aksi pengguna (mendengarkan, struk bertambah, sheet terbuka). Menghormati `prefers-reduced-motion`.
- **Teks antarmuka**: kalimat biasa, kata kerja jelas ("Simpan transaksi", bukan "Submit"). Nama aksi konsisten dari tombol sampai notifikasi. Pesan kosong dan pesan galat memberi arah, bukan sekadar "Tidak ada data".

### Aksesibilitas dan perangkat
- Mobile first, nyaman di layar 360 px, dua kolom di layar lebar.
- Target sentuh minimal 44 px.
- Fokus keyboard terlihat jelas, semua tombol ikon punya label untuk pembaca layar.
- Kontras warna memenuhi WCAG AA.
- Fitur yang tidak didukung browser (suara di Firefox) tidak membuat aplikasi rusak; ada penjelasan dan jalan lain.

## 6. Teknologi (semua gratis)

| Kebutuhan | Pilihan |
|---|---|
| Antarmuka | React 19, Vite, Tailwind CSS 4 |
| Data | Dexie (IndexedDB) di perangkat |
| Suara ke teks | Web Speech API bawaan browser |
| Teks ke suara | Speech Synthesis bawaan browser |
| Offline | vite-plugin-pwa (service worker) |
| Ikon | lucide-react |
| Uji | Vitest |
| Hosting | Vercel (gratis) |

## 7. Daftar cek sebelum kumpul (Rabu 23 Desember 2026, 23.59 WIB)

- [x] Semua unit test lulus
- [x] Build produksi berhasil, tidak ada error di console
- [ ] Dicoba di HP Android dengan Chrome: suara, kasir manual, laporan, offline
- [ ] Repo GitHub diubah menjadi publik
- [x] README berisi nama tim, nama anggota, alur program, dan cara menjalankan
- [x] Link deploy Vercel jalan
- [ ] Video demo 3–5 menit direkam
- [ ] Peserta memahami alur parser untuk sesi code review

## Tambahan pembeda (19 Des)

- [x] Struk digital lewat kode QR tanpa server (isi struk di tautan, ada tanda cek)
- [x] Spektrum suara dari mikrofon asli, dengan cadangan tiruan bila mikrofon bentrok
- [x] Bahasa Jawa dan Sunda di parser
- [x] Saran paket barang dari analisis keranjang
- [x] Buku kas: pengeluaran lewat suara, laba bersih, target harian, tutup kasir, rekap WhatsApp
- [x] Rapor Usaha siap cetak untuk pengajuan modal
- [x] Peta jualan keliling (Leaflet dan OpenStreetMap)
- [x] Kenali uang kertas lewat kamera, bisa diajari
- [x] Mode kasir tanpa layar dengan konfirmasi ya atau tidak
- [x] Resep dan bahan baku
- [x] Ramah pemula: kenalan tiga langkah, jenis usaha mengatur menu, menu Lainnya, huruf besar
- [x] Uji asap semua halaman dan penjaga galat per halaman
- [x] Pengingat di lonceng menggantikan ikon pengaturan ganda
- [x] QRIS statis menjadi QRIS bernominal (diuji dengan QRIS GoPay asli: terbaca, nominal masuk, CRC valid)
- [x] Pesan sendiri lewat QR (menu di tautan, pesanan di kode QR, tanpa server)
- [x] Tagih utang lewat WhatsApp dengan QRIS bernominal di halaman tagihan
- [x] Akun pemilik dan simpan online lewat Supabase (offline-first)
- [x] Tambah produk lewat tanya jawab suara di Asisten
- [x] Peran pemilik dan kasir dengan PIN di satu HP
- [x] Jendela pengaturan awal saat aplikasi pertama dibuka
- [x] Foto nota: barang yang belum ada langsung jadi produk baru
- [x] Nota utang ke WhatsApp membawa tautan bayar QRIS
- [x] Nomor WhatsApp wajib untuk utang, jatuh tempo, dan pengingat sekali tap di lonceng dan Buku utang
- [x] Foto nota grosir jadi stok, harga modal, dan pengeluaran belanja (Tesseract di browser)
- [ ] Mode tanpa layar, kamera uang, QRIS bernominal, dan pindai pesanan dicoba langsung di HP
