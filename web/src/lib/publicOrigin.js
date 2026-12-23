/** Alamat Wara yang bisa dibuka siapa saja di internet. */
export const PUBLIC_ORIGIN = 'https://waraid.vercel.app'

/**
 * Alamat depan untuk tautan yang dikirim ke orang lain: tagihan, struk, dan
 * menu. Di aplikasi Android halaman dibuka dari alamat internal
 * (tauri.localhost) yang tidak ada di HP lain, jadi dipakai alamat web Wara.
 */
export function publicOrigin(win = window) {
  const { origin, hostname } = win.location
  return win.__WARA_APP__ || hostname === 'tauri.localhost' ? PUBLIC_ORIGIN : origin
}
