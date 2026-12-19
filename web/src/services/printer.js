/**
 * Mencetak struk ke printer termal Bluetooth lewat Web Bluetooth (Chrome di
 * Android, Windows, dan Mac). Tidak butuh aplikasi tambahan atau server.
 *
 * Printer Bluetooth murah memakai layanan BLE yang berbeda-beda, jadi beberapa
 * UUID yang umum didaftarkan. Setelah tersambung, aplikasi mencari
 * karakteristik pertama yang bisa ditulisi lalu mengirim data sedikit demi sedikit.
 */
const KNOWN_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // printer 58 mm generik (paling umum)
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // printer label/struk tipe lain
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // modul ISSC (Microchip)
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
]

/** Ukuran potongan data. BLE hanya kuat mengirim paket kecil sekali kirim. */
const CHUNK_SIZE = 100

let cached = null // { device, characteristic }

export const bluetoothSupported = () => typeof navigator !== 'undefined' && Boolean(navigator.bluetooth)

export const connectedPrinterName = () => (cached?.device.gatt.connected ? cached.device.name || 'Printer Bluetooth' : null)

async function findWritable(server) {
  const services = await server.getPrimaryServices()
  for (const service of services) {
    const characteristics = await service.getCharacteristics()
    const writable = characteristics.find((c) => c.properties.write || c.properties.writeWithoutResponse)
    if (writable) return writable
  }
  return null
}

/** Meminta pengguna memilih printer (dialog bawaan browser), lalu menyambung. */
export async function connectPrinter() {
  if (!bluetoothSupported()) throw new Error('Browser ini belum mendukung Bluetooth. Pakai Chrome di Android atau laptop.')
  if (cached?.device.gatt.connected) return cached

  const device =
    cached?.device ??
    (await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: KNOWN_SERVICES }))
  const server = await device.gatt.connect()
  const characteristic = await findWritable(server)
  if (!characteristic) {
    device.gatt.disconnect()
    throw new Error('Perangkat ini bukan printer struk yang dikenali. Pilih printer termal Bluetooth.')
  }
  cached = { device, characteristic }
  device.addEventListener('gattserverdisconnected', () => {
    // Perangkat diingat supaya cetakan berikutnya tidak perlu memilih ulang.
    if (cached) cached = { device, characteristic: null }
  })
  return cached
}

/** Mengirim byte ESC/POS ke printer. */
export async function printBytes(bytes) {
  let printer = await connectPrinter()
  if (!printer.characteristic) {
    cached = null
    printer = await connectPrinter()
  }
  const { characteristic } = printer
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.slice(i, i + CHUNK_SIZE)
    if (characteristic.properties.write) await characteristic.writeValueWithResponse(chunk)
    else await characteristic.writeValueWithoutResponse(chunk)
  }
}

/** Pesan galat Web Bluetooth yang bisa dimengerti pengguna. */
export function printerErrorMessage(error) {
  if (error?.name === 'NotFoundError') return null // pengguna menutup dialog pilih printer
  if (error?.name === 'SecurityError') return 'Izin Bluetooth ditolak. Izinkan Bluetooth untuk situs ini lalu coba lagi.'
  if (error?.name === 'NetworkError') return 'Printer tidak bisa dihubungi. Pastikan printer menyala dan dekat, lalu coba lagi.'
  return error?.message || 'Struk gagal dicetak. Coba lagi.'
}
