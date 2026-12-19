/**
 * Database lokal di perangkat (IndexedDB) lewat Dexie.
 *
 * Tidak ada server: semua data toko tersimpan di browser pengguna, sehingga
 * aplikasi gratis, cepat, dan tetap jalan tanpa internet.
 *
 * Tabel:
 * - products     : barang dagangan
 * - transactions : penjualan (berisi salinan nama dan harga saat transaksi)
 * - stockMoves   : riwayat setiap perubahan stok beserta alasannya
 * - settings     : pengaturan toko (key-value)
 * - expenses     : pengeluaran (versi 2)
 * - closings     : catatan tutup kasir harian (versi 2)
 */
import Dexie from 'dexie'

export const db = new Dexie('kasir-suara')

// Hanya kolom yang perlu dicari atau diurutkan yang dijadikan indeks.
// Kolom lain tetap tersimpan, hanya tidak diindeks.
db.version(1).stores({
  products: '++id, name, category, updatedAt',
  transactions: '++id, createdAt, method, customer, status',
  stockMoves: '++id, productId, createdAt',
  settings: 'key',
})

// Versi 2: buku kas. Data versi 1 tetap utuh, Dexie hanya menambah tabel.
db.version(2).stores({
  expenses: '++id, createdAt, category',
  closings: '++id, createdAt',
})

export const DEFAULT_SETTINGS = {
  storeName: 'Warung Saya',
  speakTotal: true,
  autoApply: false,
  paperWidth: 58,
  speakAgent: true,
  dailyTarget: 0,
  trackLocation: false,
  ownerName: '',
  businessType: 'Warung makan dan minuman',
  businessAddress: '',
  businessSince: '',
}

/** Satuan yang bisa dipilih saat menambah produk. */
export const UNITS = ['pcs', 'bungkus', 'gelas', 'botol', 'porsi', 'butir', 'kg', 'ons', 'gram', 'liter', 'sachet', 'renteng', 'dus']

/** Metode pembayaran yang dikenal aplikasi. */
export const PAYMENT_METHODS = {
  tunai: 'Tunai',
  qris: 'QRIS',
  utang: 'Utang',
}
