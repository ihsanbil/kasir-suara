/**
 * Jenis usaha. Dipilih sekali saat kenalan di awal (bisa diubah di Pengaturan),
 * lalu dipakai untuk menyesuaikan aplikasi: menu yang tampil, contoh perintah,
 * dan teks jenis usaha di Rapor.
 */
import { UtensilsCrossed, Store, Bike, CupSoda, Shapes } from 'lucide-react'

export const BUSINESS_KINDS = {
  warung: { label: 'Warung makan', hint: 'Nasi, mi, gorengan, minuman', icon: UtensilsCrossed, example: 'dua nasi uduk sama satu es teh' },
  kelontong: { label: 'Toko kelontong', hint: 'Sembako, rokok, jajanan, sabun', icon: Store, example: 'satu aqua, dua indomie, sebungkus rokok' },
  keliling: { label: 'Pedagang keliling', hint: 'Gerobak, motor, lapak pindah-pindah', icon: Bike, example: 'tiga gorengan, bayar lima ribu', mobile: true },
  minuman: { label: 'Kedai minuman', hint: 'Kopi, es teh, jus', icon: CupSoda, example: 'dua kopi hitam sama satu es jeruk' },
  lainnya: { label: 'Usaha lain', hint: 'Jenis usaha lainnya', icon: Shapes, example: 'dua es teh sama satu indomie goreng' },
}

export const kindOf = (settings) => BUSINESS_KINDS[settings.businessKind] ?? null

/** Peta jualan hanya ditawarkan untuk pedagang keliling, atau bila lokasi sudah pernah dicatat. */
export const showsSalesMap = (settings) => Boolean(kindOf(settings)?.mobile || settings.trackLocation)
