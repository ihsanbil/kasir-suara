# Wara

**Wara** (dari *warung* dan *suara*) adalah aplikasi kasir untuk warung dan UMKM yang bisa dipakai cukup dengan bicara. Pemilik warung tinggal bilang *"dua es teh sama satu indomie goreng, bayar dua puluh ribu"*, lalu aplikasi menyusun struk, menghitung kembalian, mengurangi stok, dan mencatat penjualan.

Di layar Kasir yang sama, Wara juga menjawab pertanyaan seperti *"omzet hari ini berapa?"*, menambah produk lewat tanya jawab (*"tambah produk"*), dan mencatat pengeluaran (*"keluar beli gas dua puluh dua ribu"*), tanpa pindah halaman. Setiap perubahan data baru disimpan setelah pemilik menekan **Simpan**.

Menu mengikuti siklus data aplikasi: **Beranda** (ringkasan cepat hari ini), **Kasir**, **Transaksi** (penjualan, utang, stok masuk, buku kas), **Data master** (produk, pelanggan, supplier, menu pesan sendiri), dan **Laporan** (tabel rinci dengan total, filter harian sampai tahunan atau rentang tanggal, cetak, PDF, dan Excel). Pengaturan ada di menu profil.

Lebih dari kasir: Wara juga bisa dipakai tanpa melihat layar, mengenali uang kertas lewat kamera, mencatat pengeluaran dengan suara, dan menyusun **Rapor Usaha** dari catatan jualan untuk mengajukan modal ke bank atau koperasi.

Gratis sepenuhnya: tanpa AI berbayar, data tersimpan di HP sendiri dan tetap jalan tanpa internet, dengan pilihan simpan online lewat akun di paket gratis Supabase. Dirancang untuk pemilik warung yang jarang memakai HP: jendela pengaturan awal saat pertama dibuka, lima menu utama, dan pilihan huruf besar.

- **Link aplikasi:** https://waraid.vercel.app
- **Video demo:** https://youtu.be/mn81vo57RF0
- **Lomba:** PADECO 2026, kategori Vibe Coding, tema produktivitas
- **Nama tim:** Ihsan Bilhaq (peserta individu)
- **Anggota:** Ihsan Bilhaq

## Masalah yang diselesaikan

Di warung, pencatatan penjualan sering dilewati karena tangan sibuk melayani pembeli. Akibatnya omzet tidak tercatat, stok habis tanpa disadari, dan utang pelanggan tercecer di buku tulis. Wara membuat pencatatan secepat bicara, jadi tidak ada lagi alasan untuk melewatkannya.

## Yang membedakan

| Fitur | Keterangan |
|---|---|
| Pesan sendiri lewat QR | Pembeli memindai poster QR menu, memilih pesanan di HP-nya tanpa daftar atau pasang aplikasi, lalu HP-nya menampilkan kode QR pesanan. Kasir memindai kode itu dan semua barang langsung masuk struk. Menu ada di tautan dan pesanan ada di kode QR, jadi tidak perlu server. Harga selalu mengikuti kasir. |
| Tagih utang, bayar QRIS | Tombol Tagih lewat WhatsApp mengirim pesan sopan berisi tautan tagihan. Pelanggan membuka rincian utangnya dan QRIS dengan nominal sisa utang, menyimpannya ke galeri, lalu membayar dari e-wallet atau m-banking. |
| Cicil utang lewat tautan | Tautan tagihan menampilkan sisa utang dan riwayat belanja serta cicilan. Pelanggan memilih bayar berapa (nominal cepat, semua, atau ketik sendiri), membayar lewat QRIS bernominal, lalu menekan **Sudah bayar**. Bayaran itu muncul di Buku utang sebagai **Bayaran QRIS masuk**; pemilik mengecek uangnya lalu menekan Terima atau Tolak, karena web tidak bisa memastikan uang QRIS masuk. Pemilik juga bisa mencatat cicilan tunai atau QRIS sendiri. Cicilan dibagi ke utang paling lama dulu; Buku kas hanya menghitung yang tunai. Tautan memakai token acak 144 bit, dan pelanggan hanya bisa membaca tagihannya lewat dua fungsi database, tanpa akses ke tabel. |
| Pengingat jatuh tempo sekali tap | Setiap utang wajib mencatat nomor WhatsApp pelanggan dan tanggal paling lambat bayar, dipilih dari kalender. Di hari jatuh tempo, lonceng dan Buku utang menampilkan tagihannya. Satu tekan **Ingatkan** membuka WhatsApp langsung ke nomor pelanggan dengan pesan dan tautan bayar QRIS yang sudah terisi; pemilik tinggal menekan Kirim. Tanpa API berbayar. |
| Foto nota jadi stok dan produk baru | Foto nota belanja grosir dibaca di HP memakai Tesseract (sumber terbuka, tanpa server). Barang dicocokkan dengan produk toko; barang yang belum ada langsung disiapkan jadi produk baru lengkap dengan harga modal, stok, kategori, dan saran harga jual (modal plus sekitar 20%), jadi menambah produk tidak perlu diketik satu per satu. pemilik memeriksa setiap baris, dan aplikasi memperingatkan bila harga modal naik sampai laba menipis. Stok, harga modal, dan pengeluaran belanja tercatat sekaligus. |
| Mode kasir tanpa layar | Seluruh transaksi lewat percakapan: aplikasi membacakan pesanan, menunggu jawaban "ya" atau "tidak" (termasuk *nggih* dan *muhun*), lalu menyimpan dan menyebut kembalian. Untuk tangan yang sibuk atau kasir tunanetra. |
| Kenali uang lewat kamera | Arahkan uang kertas ke kamera, nominalnya diucapkan, dijumlahkan, dan kembaliannya dihitung. Mengenali warna tiap pecahan tanpa AI dan bisa "diajari" dengan uang sendiri bila cahaya warung berbeda. |
| Rapor Usaha | Catatan kasir diringkas menjadi laporan satu halaman siap cetak: omzet dan laba per bulan, hari buka, cara bayar, piutang, skor kesehatan usaha dari enam komponen, dan perkiraan cicilan yang aman. |
| Bahasa Jawa dan Sunda | "Es teh loro karo gorengan telu" dan "kopi hiji" dikenali, begitu pula angka seperti *selawe* dan *seket*. |
| Struk lewat kode QR | Pembeli memindai kode QR dan struk terbuka di HP-nya. Isi struk ada di tautan itu sendiri (bagian setelah #), jadi tidak ada server yang menyimpan data, dan tanda cek menunjukkan bila tautan diubah. |
| Saran paket barang | Analisis keranjang belanja (support, confidence, lift) menemukan barang yang sering dibeli bersama, lalu menyarankan paket hemat dan tawaran di kasir. |
| Peta jualan keliling | Untuk pedagang gerobak atau motor: lokasi tiap transaksi dikelompokkan per tempat, lalu peta menunjukkan tempat dan jam paling laku serta jadwal mangkal terbaik. |
| Resep dan bahan baku | Seporsi Indomie telur mengurangi stok mi dan telur. Stok menu dihitung sebagai porsi yang masih bisa dibuat, modal dihitung dari bahan. |
| QRIS bernominal | Pemilik mengunggah foto QRIS statis sekali. Saat bayar, kasir membuat kode QRIS dengan nominal sudah terisi (standar EMVCo, tag 54 dan cek CRC16), jadi pembeli tidak salah ketik jumlah. Uang tetap masuk ke rekening QRIS pemilik, tanpa payment gateway berbayar. |
| Buku kas | Pengeluaran lewat suara ("keluar beli gas dua puluh dua ribu"), laba bersih, target omzet harian, tutup kasir dengan hitung uang per pecahan, dan rekap harian ke WhatsApp. |

## Fitur dasar

| Fitur | Keterangan |
|---|---|
| Asisten di Kasir | Menjawab pertanyaan seperti omzet, laba, stok, utang, barang terlaris, jam ramai, dan rencana belanja langsung di layar Kasir. Tambah produk dan catat pengeluaran tampil sebagai kartu usulan dengan tombol Simpan dan Batal. Berjalan di HP tanpa internet. |
| Laporan dan unduhan | Laporan penjualan, barang, laba, pengeluaran, dan utang dalam tabel dengan total akhir. Periode hari ini, minggu ini, bulan ini, tahun ini, atau tanggal pilihan. Bisa dicetak, disimpan sebagai PDF lewat jendela cetak, dan diunduh sebagai file Excel (.xlsx) yang dibuat langsung di HP tanpa pustaka atau layanan luar. |
| Pelanggan dan supplier | Data master pelanggan (nomor WhatsApp, catatan, sisa utang) dan supplier (nama, nomor, catatan). Supplier bisa dipilih saat mencatat stok masuk. |
| Kasir suara | Sebut pesanan dalam bahasa Indonesia sehari-hari. Hasilnya ditampilkan di layar konfirmasi sebelum masuk struk. |
| Perintah lengkap | Menambah, mengurangi, menghapus barang, membayar ("bayar lima puluh ribu"), mengosongkan struk, dan mencatat stok masuk. |
| Tahan salah dengar | "indomi", "kopi kapalapi", dan "teh es" tetap dikenali sebagai Indomie, Kopi Kapal Api, dan Es Teh. |
| Kasir manual | Tombol produk, pencarian, kategori, dan kolom ketik perintah sebagai cadangan saat bising atau offline. |
| Pembayaran | Tunai dengan saran nominal dan kembalian, QRIS, atau utang atas nama pelanggan. |
| Bacakan total | Total dan kembalian diucapkan aplikasi memakai fungsi terbilang buatan sendiri. |
| Produk dan stok | Harga jual, harga modal, stok, batas minimum, satuan, kategori, dan nama lain yang sering diucapkan. Setiap perubahan stok tercatat di riwayat. |
| Prediksi stok habis | Penjualan harian dihaluskan dengan exponential smoothing untuk meramal kapan stok habis dan berapa yang perlu dibeli. |
| Rencana belanja | Daftar belanja otomatis beserta perkiraan modal, bisa dikirim lewat WhatsApp. |
| Cetak dan kirim struk | Dialog cetak (kertas 58 atau 80 mm, atau PDF), printer termal Bluetooth langsung (ESC/POS lewat Web Bluetooth), atau kirim struk digital ke WhatsApp: kasir mengetik nomor pembeli, WhatsApp langsung terbuka ke nomor itu dengan nota terisi. Nomor pembeli yang namanya tercatat diingat untuk berikutnya. Nota utang ikut membawa tautan bayar dengan QRIS bernominal. |
| Laporan | Omzet, laba kotor, rata-rata belanja, perbandingan dengan periode sebelumnya, grafik harian, barang terlaris, dan jam ramai. |
| Buku utang | Utang dikelompokkan per pelanggan dengan sisa setelah cicilan. Bisa dilunasi per catatan, dicicil, atau dilunasi sekaligus, tunai atau QRIS. |
| Batalkan struk | Transaksi yang salah bisa dibatalkan dan stoknya kembali otomatis. |
| Data aman di perangkat | Cadangan dan pemulihan JSON, ekspor transaksi ke CSV. |
| Bisa dipasang dan offline | PWA: bisa dipasang di layar utama HP dan tetap jalan tanpa internet. |
| Pengingat | Lonceng di kepala aplikasi mengumpulkan hal yang perlu diurus dari catatan toko sendiri: stok habis atau hampir habis, utang lebih dari seminggu, target tercapai, kasir belum ditutup, dan cadangan data. |
| Tambah produk lewat tanya jawab | Di Kasir, bilang "tambah produk". Asisten bertanya satu per satu: nama, harga jual, harga modal (boleh dilewati), stok, dan satuan, lalu "Ada produk lain lagi? Ya atau tidak?". Setiap pertanyaan diucapkan dan mikrofon terbuka lagi sendiri. Setelah "tidak", semua produk tampil sebagai satu usulan yang baru disimpan setelah disetujui. Aturannya ditulis sendiri, tanpa AI berbayar. |
| Menu samping bisa diciutkan | Di tablet dan laptop, tombol ikon di sebelah logo mengubah menu samping jadi deret ikon supaya layar kasir lebih lega. Pilihannya diingat di perangkat. |
| Akun dan simpan online | Data tetap disimpan di HP supaya aplikasi jalan tanpa internet. Kalau pemilik masuk ke akun (email dan kata sandi), salinan data toko disimpan ke Supabase setiap ada perubahan dan bisa dibuka di HP lain dengan akun yang sama. Bila dua HP dipakai bersamaan, datanya digabung per catatan (jualan, stok, pengeluaran, cicilan), dan catatan yang dihapus ikut terhapus di HP lain. Setiap akun hanya bisa membaca salinannya sendiri (Row Level Security). |
| Pemilik dan kasir | Pemilik memasang PIN 4 sampai 6 angka di Pengaturan. Sejak itu aplikasi terbuka dalam mode kasir: kasir bisa jualan dan mencatat utang, sedangkan laporan, produk dan harga, Buku kas, Rapor, dan Pengaturan perlu PIN. PIN disimpan sebagai sidik SHA-256 bergaram, salah lima kali harus menunggu, dan kode cadangan melepas PIN bila pemilik lupa. |
| Ramah pemula | Halaman depan berisi warung contoh yang bisa langsung dicoba (bicara, ketik, atau ketuk barang) memakai parser kasir yang asli, lalu daftar dengan kode aktivasi email dan jendela pengaturan awal (PIN pemilik, profil usaha dan huruf besar, jenis usaha, pasang QRIS, lalu masukkan barang lewat foto nota atau contoh warung), bisa diulang dari Pengaturan, menu menyesuaikan jenis usaha, huruf besar, dan spektrum suara yang bergerak saat aplikasi mendengar. |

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

### Cara kerja Asisten

```
 Pemilik: "stok kerupuk tinggal berapa?"      Pemilik: "catat stok masuk aqua 24"
        │                                              │
        ▼                                              ▼
 lib/assistant.js mengenali pertanyaan        parser kasir membaca perintah
 lalu memilih fungsi jawaban (stok, omzet,    lalu asisten/actions.js menyiapkan
 laba, utang, terlaris, belanja, jam ramai)   kartu usulan, belum mengubah apa pun
        │                                              │
        ▼                                              ▼
 Jawaban tampil dan dibacakan                 Pemilik menekan Setujui atau Tolak
                                              Setujui: aksi dijalankan dan dicatat
```

Usulan berbentuk `{ title, lines, apply }`. Fungsi `apply` baru dipanggil setelah pemilik setuju, jadi tidak ada data yang berubah tanpa izin.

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
- Web Audio (AnalyserNode) untuk spektrum suara, getUserMedia dan Canvas untuk kamera uang
- Web Bluetooth dan perintah ESC/POS untuk printer struk termal
- Geolocation, Leaflet, dan peta OpenStreetMap untuk peta jualan
- qrcode dan jsQR untuk membuat dan memindai kode QR (struk, menu, pesanan, tagihan)
- Tesseract.js dengan data bahasa Indonesia untuk membaca foto nota, berjalan di browser
- BarcodeDetector bawaan Chrome untuk memindai kode QR dari kamera
- vite-plugin-pwa untuk mode offline dan pemasangan di HP
- lucide-react untuk ikon, Plus Jakarta Sans dan IBM Plex Mono untuk huruf
- Vitest untuk unit test
- Vercel untuk hosting

## Isi repo

Repo ini berisi dua bagian Wara, masing-masing di foldernya sendiri:

| Folder | Isi |
| --- | --- |
| [`web/`](web) | Wara versi web (React + Vite), yang tayang di [waraid.vercel.app](https://waraid.vercel.app). |
| [`android/`](android) | Wara versi aplikasi Android (Tauri 2 dengan Rust dan Kotlin). Tampilannya memakai ulang `web/`, ditambah konfirmasi QRIS otomatis dari notifikasi dan suara Android. Penjelasan lengkap ada di [android/README.md](android/README.md). |

APK terbaru bisa diunduh dari halaman depan [waraid.vercel.app](https://waraid.vercel.app) atau dari tab Releases repo ini.

## Struktur kode web

```
web/src/
├── asisten/       logika asisten di Kasir: memilah pertanyaan dan perintah
├── db/            skema database dan konstanta
├── services/      logika bisnis: produk, transaksi, utang, cadangan, data contoh
├── lib/
│   ├── parser/    parser perintah suara beserta tesnya
│   ├── report.js  perhitungan laporan (fungsi murni)
│   ├── forecast.js   ramalan stok habis dan rencana belanja
│   ├── assistant.js  jawaban pertanyaan toko tanpa internet
│   ├── receiptText.js dan escpos.js  struk teks dan perintah printer
│   ├── terbilang.js  angka menjadi kata
│   ├── cash.js    saran nominal uang tunai
│   ├── handsfree.js     percakapan mode tanpa layar
│   ├── moneyVision.js   pengenal warna uang kertas
│   ├── rapor.js   Rapor Usaha dan skor kesehatan
│   ├── basket.js  analisis keranjang belanja
│   ├── spots.js   pengelompokan lokasi jualan
│   ├── recipe.js  resep dan pemakaian bahan baku
│   ├── expense.js dan cashbook.js  pengeluaran, target, tutup kasir
│   ├── digitalReceipt.js  struk di dalam tautan
│   └── format.js  format rupiah dan tanggal
├── hooks/         pengenalan suara, keranjang, pengaturan, notifikasi
├── components/    struk, tombol mikrofon, layar konfirmasi, grafik, dan lainnya
└── pages/         Kasir, Produk, Laporan, Utang, Buku kas, Rapor, Peta, Pengaturan
```

Lapisan `lib` tidak bergantung pada React maupun database, jadi parser dan laporan bisa diuji tanpa browser. Rencana dan standar wajib proyek ada di [PLAN.md](PLAN.md).

## Cara menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
git clone https://github.com/ihsanbil/kasir-suara.git
cd kasir-suara/web
npm install
npm run dev        # buka http://localhost:5173
```

Perintah lain (dijalankan di folder `web/`):

```bash
npm test           # unit test parser, asisten, ramalan, laporan, struk, dan lainnya
npm run build      # membuat versi produksi di folder dist
npm run preview    # mencoba versi produksi secara lokal
```

### Mencoba aplikasi

1. Buka aplikasi di **Google Chrome** (input suara tidak didukung Firefox). Halaman depan menjelaskan Wara; tekan **Daftar gratis**, isi email dan kata sandi, lalu ketik kode aktivasi yang dikirim ke email. Sudah punya akun? Tekan **Masuk**.
2. Di jendela pengaturan awal, buat PIN pemilik dan catat kode cadangannya, isi nama usaha dan nama pemilik, pilih jenis usaha, pasang QRIS atau tekan **Nanti saja**, lalu tekan **Coba dengan contoh warung** untuk mengisi produk dan transaksi 90 hari terakhir. Data contoh bisa dihapus sekali tap dari Kasir atau Pengaturan.
3. Tekan tombol mikrofon, izinkan mikrofon, lalu sebut misalnya *"dua es teh sama satu indomie goreng"*.
4. Periksa layar konfirmasi, tekan **Masukkan ke struk**, pilih metode bayar, lalu **Simpan transaksi**.
5. Masih di Kasir, tanya *"omzet hari ini berapa?"* atau bilang *"tambah produk"*. Jawabannya muncul di Kasir dan dibacakan.
6. Lihat hasilnya di **Beranda**, **Transaksi** (riwayat penjualan dan utang), dan **Laporan** (pilih jenis laporan dan periode, lalu unduh Excel atau PDF).
7. Coba **Mode tanpa layar** di Kasir, **Hitung uang dengan kamera** saat bayar tunai, lalu buka **Rapor usaha** di Laporan dan **Buku kas** di Transaksi.

8. Buka **Data master** lalu **Menu pesan sendiri**, tekan **Coba sebagai pembeli**, pilih pesanan, lalu pindai kode pesanannya dari Kasir dengan **Pindai pesanan pembeli**.
9. Di **Transaksi** lalu **Stok masuk**, tekan **Foto nota belanja** lalu **Coba contoh nota**. Barang yang sudah ada bertambah stoknya, yang belum ada jadi produk baru. Tekan satu tombol simpan.
10. Di **Transaksi** lalu **Utang**, bagian **Tagihan jatuh tempo** di atas menampilkan Pak Darto. Buka namanya, isi nomor WhatsApp (pakai nomor sendiri saat mencoba), lalu tekan **Ingatkan**. Saat mencatat utang baru di Kasir, nomor WhatsApp pelanggan dan tanggal bayar wajib diisi. Buka tautan tagihannya, pilih nominal cicilan, tekan **Sudah bayar**, lalu kembali ke Buku utang dan tekan **Terima** di bagian **Bayaran QRIS masuk**.

Tanpa mikrofon, perintah yang sama bisa diketik di kolom perintah atau dipilih dari contoh di bawahnya.

## Keterbatasan

- Pengenalan suara di Chrome memakai layanan Google, jadi butuh internet. Saat offline, tombol produk dan kolom ketik tetap bisa dipakai.
- Data tersimpan di browser perangkat dan disalin ke akun saat ada internet. Sebelum menghapus data browser, pastikan sinkron sudah selesai atau unduh cadangan.
- Kamera uang mengenali warna, bukan gambar, sehingga tidak bisa mendeteksi uang palsu dan bisa keliru di cahaya ekstrem. Ajari kamera sekali di tempat jualan untuk hasil terbaik.
- Gambar peta butuh internet; daftar tempat dan jadwal tetap terbaca tanpa internet.
- Chrome Android tidak mengizinkan dua pengguna mikrofon sekaligus, jadi di HP dan tablet spektrum suara digerakkan oleh kata yang dikenali, bukan oleh mikrofon. Bila suara tidak terdengar, **Tes suara** di Pengaturan mencatat di langkah mana suara berhenti. Di tablet, matikan mode Situs desktop di Chrome supaya tampilan pas.
- Skor di Rapor Usaha adalah penilaian sederhana aplikasi, bukan penilaian resmi bank.
- Pembaca nota bisa salah membaca tulisan buram atau tulisan tangan. Karena itu setiap baris diperiksa pemilik dulu, dan tebakan yang kurang yakin tidak langsung dicentang. Pertama kali dipakai, mesin baca nota diunduh sekitar 5 MB.
- Pesanan lewat QR memakai daftar menu saat poster dicetak. Kalau barang atau harga berubah, cetak ulang posternya; harga akhir selalu mengikuti kasir.
- Aplikasi web tidak boleh mengirim WhatsApp sendiri di latar belakang, dan jalur otomatis penuh (WhatsApp Business API) berbayar. Karena itu pengingat jatuh tempo menyiapkan pesannya, lalu pemilik menekan Kirim di WhatsApp. Pengingat muncul saat aplikasi dibuka.
- Simpan online memakai paket gratis Supabase. Proyek gratis dijeda bila seminggu tidak dipakai; pemilik proyek bisa mengaktifkannya lagi dari dasbor Supabase. Sinkron menggabungkan dua HP per catatan; bila nama atau harga produk diubah di dua HP, suntingan terakhir yang dipakai.
- PIN pemilik adalah kunci untuk karyawan di warung, bukan pengaman data. Data tetap tersimpan di browser HP, jadi orang yang paham browser masih bisa membukanya.
- QRIS bernominal tidak bisa memastikan uang sudah masuk, karena aplikasi web tidak boleh membaca notifikasi HP. Kasir tetap mengecek notifikasi di aplikasi QRIS sebelum menyimpan transaksi.

## Rencana pengembangan

- Versi aplikasi Android (sudah ada di folder `android/`, dibangun dengan Tauri 2) membaca notifikasi pembayaran QRIS dengan izin pemilik, sehingga status bayar langsung berubah saat uang masuk. Berikutnya: cetak langsung ke printer Bluetooth.
- Konfirmasi cicilan QRIS otomatis di versi Android, tanpa pemilik menekan Terima.

## Deklarasi penggunaan AI

Sesuai aturan lomba yang membolehkan AI pair-programming, kode aplikasi ini ditulis bersama asisten AI (Claude) selama masa lomba 17 sampai 23 Desember 2026, dengan arahan, pengujian, dan keputusan dari peserta. Aplikasinya sendiri tidak memakai layanan AI: parser suara, asisten, mode tanpa layar, pengenal uang, pembaca baris nota, ramalan stok, analisis keranjang, rapor, dan laporan adalah logika yang ditulis langsung di kode dan diuji dengan unit test. Untuk mengubah foto nota menjadi teks, aplikasi memakai Tesseract, mesin OCR sumber terbuka yang berjalan di HP dan tidak memakai layanan berbayar.

