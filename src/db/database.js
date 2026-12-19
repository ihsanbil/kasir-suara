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

export const DEFAULT_SETTINGS = {
  storeName: 'Warung Saya',
  speakTotal: true,
  autoApply: false,
  paperWidth: 58,
  speakAgent: true,
}

/** Satuan yang bisa dipilih saat menambah produk. */
export const UNITS = ['pcs', 'bungkus', 'gelas', 'botol', 'porsi', 'kg', 'liter', 'sachet', 'renteng', 'dus']

/** Metode pembayaran yang dikenal aplikasi. */
export const PAYMENT_METHODS = {
  tunai: 'Tunai',
  qris: 'QRIS',
  utang: 'Utang',
}
