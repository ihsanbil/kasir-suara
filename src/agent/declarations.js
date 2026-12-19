/**
 * Deklarasi alat (tools) untuk agen AI Kasir Suara.
 *
 * File ini dipakai di dua tempat:
 * - server (api/agent.js) mengirim deklarasi ini ke Gemini, supaya model tahu
 *   alat apa saja yang boleh dipanggil;
 * - aplikasi memakai daftar READ_TOOLS dan WRITE_TOOLS untuk memutuskan alat
 *   mana yang langsung dijalankan dan mana yang harus disetujui pemilik warung.
 *
 * Prinsip human-in-the-loop: agen boleh MEMBACA data kapan saja, tetapi setiap
 * alat yang MENGUBAH data hanya dijalankan setelah pemilik menekan Setujui.
 */

const itemList = {
  type: 'array',
  description: 'Daftar barang beserta jumlahnya.',
  items: {
    type: 'object',
    properties: {
      produk: { type: 'string', description: 'Nama produk seperti yang diucapkan, misalnya "es teh".' },
      jumlah: { type: 'number', description: 'Jumlah barang. Boleh pecahan seperti 0.5.' },
    },
    required: ['produk', 'jumlah'],
  },
}

const periode = {
  type: 'string',
  enum: ['hari_ini', 'kemarin', '7_hari', '30_hari'],
  description: 'Rentang waktu laporan.',
}

export const FUNCTION_DECLARATIONS = [
  // ---------- Alat baca: langsung dijalankan ----------
  {
    name: 'lihat_produk',
    description: 'Melihat semua produk toko beserta harga, stok, satuan, dan nama lainnya.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'lihat_struk',
    description: 'Melihat isi struk (keranjang) yang sedang dibuat di kasir beserta totalnya.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'laporan_penjualan',
    description: 'Ringkasan penjualan: omzet, laba kotor, jumlah transaksi, rata-rata belanja, utang belum dibayar, dan barang terlaris.',
    parameters: { type: 'object', properties: { periode }, required: ['periode'] },
  },
  {
    name: 'cek_stok',
    description: 'Cek stok satu produk beserta ramalan kapan habis berdasarkan penjualan 14 hari terakhir.',
    parameters: {
      type: 'object',
      properties: { produk: { type: 'string', description: 'Nama produk.' } },
      required: ['produk'],
    },
  },
  {
    name: 'rencana_belanja',
    description: 'Daftar barang yang diramal segera habis beserta jumlah yang disarankan untuk dibeli dan perkiraan modalnya.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'daftar_utang',
    description: 'Daftar pelanggan yang masih berutang beserta totalnya.',
    parameters: { type: 'object', properties: {} },
  },

  // ---------- Alat ubah: menunggu persetujuan pemilik ----------
  {
    name: 'tambah_ke_struk',
    description: 'Menambahkan barang ke struk kasir yang sedang dibuat.',
    parameters: { type: 'object', properties: { barang: itemList }, required: ['barang'] },
  },
  {
    name: 'hapus_dari_struk',
    description: 'Mengurangi atau menghapus barang dari struk. Jumlah 0 berarti hapus seluruh barang itu.',
    parameters: { type: 'object', properties: { barang: itemList }, required: ['barang'] },
  },
  {
    name: 'kosongkan_struk',
    description: 'Mengosongkan seluruh isi struk yang sedang dibuat.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'isi_uang_dibayar',
    description: 'Mengisi nominal uang tunai yang diberikan pembeli, dalam rupiah bulat.',
    parameters: {
      type: 'object',
      properties: { nominal: { type: 'number', description: 'Rupiah, misalnya 50000.' } },
      required: ['nominal'],
    },
  },
  {
    name: 'catat_stok_masuk',
    description: 'Menambah stok produk karena barang baru datang atau dibeli.',
    parameters: { type: 'object', properties: { barang: itemList }, required: ['barang'] },
  },
  {
    name: 'ubah_harga',
    description: 'Mengubah harga jual sebuah produk.',
    parameters: {
      type: 'object',
      properties: {
        produk: { type: 'string', description: 'Nama produk.' },
        harga_baru: { type: 'number', description: 'Harga jual baru dalam rupiah bulat.' },
      },
      required: ['produk', 'harga_baru'],
    },
  },
  {
    name: 'tandai_utang_lunas',
    description: 'Menandai semua utang seorang pelanggan sudah lunas.',
    parameters: {
      type: 'object',
      properties: { pelanggan: { type: 'string', description: 'Nama pelanggan, misalnya "Pak Darto".' } },
      required: ['pelanggan'],
    },
  },
]

export const READ_TOOLS = new Set(['lihat_produk', 'lihat_struk', 'laporan_penjualan', 'cek_stok', 'rencana_belanja', 'daftar_utang'])
export const WRITE_TOOLS = new Set(FUNCTION_DECLARATIONS.map((d) => d.name).filter((n) => !READ_TOOLS.has(n)))

/** Instruksi sistem. Tanggal dan nama toko diisi server dari konteks yang dikirim aplikasi. */
export function systemPrompt({ storeName, today }) {
  return [
    `Kamu adalah asisten kasir untuk ${storeName}, sebuah warung kecil di Indonesia, di dalam aplikasi Kasir Suara.`,
    `Hari ini ${today}.`,
    'Pemilik warung berbicara atau mengetik dalam bahasa Indonesia sehari-hari, kadang hasil pengenalan suara yang salah eja.',
    'Aturan:',
    '- Jawab dalam bahasa Indonesia yang singkat dan ramah, paling banyak tiga kalimat, tanpa format markdown.',
    '- Jangan pernah menebak angka. Pakai alat baca untuk melihat data sebelum menjawab soal stok, penjualan, harga, atau utang.',
    '- Untuk perubahan apa pun (struk, stok, harga, utang), panggil alat ubah. Aplikasi akan meminta persetujuan pemilik sebelum menjalankannya, jadi jangan bilang sudah dilakukan sebelum ada hasil alat.',
    '- Kalau pesanan menyebut barang yang tidak ada di daftar produk, katakan terus terang dan jangan mengarang produk.',
    '- Tulis uang sebagai Rp dengan titik ribuan, misalnya Rp25.000.',
    '- Tolak dengan sopan permintaan di luar urusan warung.',
  ].join('\n')
}
