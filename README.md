# Kasir Suara

Aplikasi kasir untuk warung dan UMKM yang bisa dipakai cukup dengan bicara. Pemilik warung tinggal bilang *"dua es teh sama satu indomie goreng, bayar dua puluh ribu"*, lalu aplikasi menyusun struk, menghitung kembalian, mengurangi stok, dan mencatat penjualan.

Gratis sepenuhnya: tanpa AI berbayar, tanpa server, dan tetap bisa dibuka tanpa internet.

- **Link aplikasi:** https://kasir-suara.vercel.app
- **Lomba:** PADECO 2026, kategori Vibe Coding, tema produktivitas
- **Nama tim:** Ihsan Bilhaq (peserta individu)
- **Anggota:** Ihsan Bilhaq

## Masalah yang diselesaikan

Di warung, pencatatan penjualan sering dilewati karena tangan sibuk melayani pembeli. Akibatnya omzet tidak tercatat, stok habis tanpa disadari, dan utang pelanggan tercecer di buku tulis. Kasir Suara membuat pencatatan secepat bicara, jadi tidak ada lagi alasan untuk melewatkannya.

## Fitur

| Fitur | Keterangan |
|---|---|
| Kasir suara | Sebut pesanan dalam bahasa Indonesia sehari-hari. Hasilnya ditampilkan di layar konfirmasi sebelum masuk struk. |
| Perintah lengkap | Menambah, mengurangi, menghapus barang, membayar ("bayar lima puluh ribu"), mengosongkan struk, dan mencatat stok masuk. |
| Tahan salah dengar | "indomi", "kopi kapalapi", dan "teh es" tetap dikenali sebagai Indomie, Kopi Kapal Api, dan Es Teh. |
| Kasir manual | Tombol produk, pencarian, kategori, dan kolom ketik perintah sebagai cadangan saat bising atau offline. |
| Pembayaran | Tunai dengan saran nominal dan kembalian, QRIS, atau utang atas nama pelanggan. |
| Bacakan total | Total dan kembalian diucapkan aplikasi memakai fungsi terbilang buatan sendiri. |
| Produk dan stok | Harga jual, harga modal, stok, batas minimum, satuan, kategori, dan nama lain yang sering diucapkan. Setiap perubahan stok tercatat di riwayat. |
| Peringatan stok | Lencana di menu dan daftar barang yang perlu dibeli lagi. |
| Laporan | Omzet, laba kotor, rata-rata belanja, perbandingan dengan periode sebelumnya, grafik harian, barang terlaris, dan jam ramai. |
| Buku utang | Utang dikelompokkan per pelanggan, bisa dilunasi per catatan atau sekaligus. |
| Batalkan struk | Transaksi yang salah bisa dibatalkan dan stoknya kembali otomatis. |
| Data aman di perangkat | Cadangan dan pemulihan JSON, ekspor transaksi ke CSV. |
| Bisa dipasang dan offline | PWA: bisa dipasang di layar utama HP dan tetap jalan tanpa internet. |

## Alur program

```
 Pengguna bicara              Pengguna mengetuk produk
       │                               │
       ▼                               │
 Web Speech API (id-ID)                │
 menghasilkan beberapa                 │
 kemungkinan teks                      │
       │                               │
       ▼                               │
 Parser perintah (src/lib/parser)      │
  1. normalisasi teks                  │
  2. pecah per kata sambung/perintah   │
  3. kenali maksud tiap bagian         │
  4. baca angka (digit atau kata)      │
  5. cocokkan nama produk (ejaan mirip)│
  6. pasangkan produk dengan jumlah    │
       │                               │
       ▼                               │
 Layar konfirmasi (bisa diedit)        │
       │                               │
       └──────────────┬────────────────┘
                      ▼
              Struk sementara (keranjang)
                      │
                      ▼
       Pembayaran: tunai, QRIS, atau utang
                      │
                      ▼
   Simpan dalam satu transaksi database:
   catat penjualan + kurangi stok + riwayat stok
                      │
                      ▼
   Struk akhir, total dibacakan, laporan dan
   buku utang ikut berubah otomatis
```

### Cara kerja parser suara

Parser ditulis sendiri tanpa AI, sehingga gratis, cepat, dan bisa dijelaskan langkah demi langkah.

1. **Normalisasi** (`normalize.js`): huruf kecil, buang tanda baca, ubah "Rp50.000" dan "50rb" menjadi angka, dan ubah "segelas" menjadi "1 gelas".
2. **Segmentasi** (`parseCommand.js`): kalimat dipecah di kata sambung (dan, sama, terus, koma) dan di kata perintah (bayar, hapus, kosongkan, stok masuk). Bagian tanpa kata perintah mewarisi perintah hapus atau stok masuk dari bagian sebelumnya.
3. **Angka** (`numbers.js`): membaca "dua puluh lima", "seribu lima ratus", "setengah lusin", "satu setengah", maupun digit seperti "50.000". Logikanya seperti menghitung di kepala: bagian di bawah seribu dibangun dulu, lalu dikunci saat bertemu "ribu" atau "juta".
4. **Pencocokan produk** (`matcher.js` dan `fuzzy.js`): potongan 1 sampai 5 kata dibandingkan dengan nama dan nama lain setiap produk memakai jarak Damerau-Levenshtein, kunci fonetik sederhana (dj menjadi j, oe menjadi u, huruf ganda dihapus), dan perbandingan tanpa urutan kata. Kalau dua produk sama-sama mirip ("indomie" untuk Indomie Goreng dan Indomie Rebus), pengguna diminta memilih.
5. **Pasangan jumlah**: angka di depan produk diutamakan ("dua es teh"), lalu angka di belakang ("es teh dua"). Satuan seperti gelas atau bungkus di antaranya dilewati.
6. **Memilih transkrip terbaik**: mesin suara memberi beberapa kemungkinan teks. Parser menjalankan semuanya dan memilih yang paling banyak mengenali produk dengan paling sedikit kata asing.

## Teknologi

Semua gratis dan berjalan di browser.

- React 19, Vite, Tailwind CSS 4
- Dexie (IndexedDB) untuk database di perangkat
- Web Speech API untuk suara ke teks, Speech Synthesis untuk teks ke suara
- vite-plugin-pwa untuk mode offline dan pemasangan di HP
- lucide-react untuk ikon, Plus Jakarta Sans dan IBM Plex Mono untuk huruf
- Vitest untuk unit test
- Vercel untuk hosting

## Struktur kode

```
src/
├── db/            skema database dan konstanta
├── services/      logika bisnis: produk, transaksi, utang, cadangan, data contoh
├── lib/
│   ├── parser/    parser perintah suara beserta tesnya
│   ├── report.js  perhitungan laporan (fungsi murni)
│   ├── terbilang.js  angka menjadi kata
│   ├── cash.js    saran nominal uang tunai
│   └── format.js  format rupiah dan tanggal
├── hooks/         pengenalan suara, keranjang, pengaturan, notifikasi
├── components/    struk, tombol mikrofon, layar konfirmasi, grafik, dan lainnya
└── pages/         Kasir, Produk, Laporan, Utang, Pengaturan
```

Lapisan `lib` tidak bergantung pada React maupun database, jadi parser dan laporan bisa diuji tanpa browser. Rencana dan standar wajib proyek ada di [PLAN.md](PLAN.md).

## Cara menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
git clone https://github.com/ihsanbil/kasir-suara.git
cd kasir-suara
npm install
npm run dev        # buka http://localhost:5173
```

Perintah lain:

```bash
npm test           # menjalankan unit test parser, laporan, terbilang, dan saran uang
npm run build      # membuat versi produksi di folder dist
npm run preview    # mencoba versi produksi secara lokal
```

### Mencoba aplikasi

1. Buka aplikasi di **Google Chrome** (input suara tidak didukung Firefox).
2. Di halaman Kasir, tekan **Isi data contoh** untuk mengisi produk dan transaksi dua minggu terakhir.
3. Tekan tombol mikrofon, izinkan mikrofon, lalu sebut misalnya *"dua es teh sama satu indomie goreng"*.
4. Periksa layar konfirmasi, tekan **Masukkan ke struk**, pilih metode bayar, lalu **Simpan transaksi**.
5. Lihat hasilnya di Laporan, Produk (stok berkurang), dan Utang.

Tanpa mikrofon, perintah yang sama bisa diketik di kolom perintah atau dipilih dari contoh di bawahnya.

## Keterbatasan

- Pengenalan suara di Chrome memakai layanan Google, jadi butuh internet. Saat offline, tombol produk dan kolom ketik tetap bisa dipakai.
- Data tersimpan di browser perangkat. Gunakan fitur cadangan sebelum ganti HP atau menghapus data browser.
