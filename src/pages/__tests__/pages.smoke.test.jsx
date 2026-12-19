// @vitest-environment jsdom
/**
 * Uji asap: setiap halaman digambar dengan data contoh tanpa galat.
 * Menangkap kesalahan seperti variabel dipakai sebelum dideklarasikan,
 * yang tidak terlihat di uji fungsi murni.
 */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../../App.jsx'
import { markAuthReadyForTests } from '../../services/cloud.js'
import { SettingsProvider } from '../../hooks/useSettings.jsx'
import { ToastProvider } from '../../hooks/useToast.jsx'
import { CartProvider } from '../../hooks/CartContext.jsx'
import { seedSampleData } from '../../services/seed.js'
import { db } from '../../db/database.js'

beforeAll(async () => {
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  await seedSampleData()
  await db.settings.put({ key: 'businessKind', value: 'keliling' })
})

const ROUTES = [
  ['/', 'Sebut pesanan'],
  ['/beranda', 'Warung'],
  ['/transaksi', 'Riwayat penjualan'],
  ['/stok-masuk', 'Stok masuk'],
  ['/pelanggan', 'Pelanggan'],
  ['/supplier', 'Supplier'],
  ['/produk', 'Produk dan stok'],
  ['/laporan', 'Laporan'],
  ['/utang', null],
  ['/kas', 'Buku kas hari ini'],
  ['/rapor', 'Rapor usaha'],
  ['/peta', 'Peta jualan'],
  ['/pengaturan', 'Pengaturan'],
]


markAuthReadyForTests()
describe('halaman tampil tanpa galat', () => {
  it.each(ROUTES)('%s', async (path, heading) => {
    const errors = vi.spyOn(console, 'error').mockImplementation((...a) => { if (String(a[0]).includes('gagal digambar')) process.stdout.write('ERR ' + String(a[1]?.stack ?? a[1]).slice(0, 600) + '\n') })
    render(
      <MemoryRouter initialEntries={[path]}>
        <SettingsProvider>
          <ToastProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </ToastProvider>
        </SettingsProvider>
      </MemoryRouter>,
    )
    if (heading) expect((await screen.findAllByRole('heading', { level: 1, name: new RegExp(heading, 'i') }, { timeout: 4000 })).length).toBeGreaterThan(0)
    else await new Promise((r) => setTimeout(r, 300))
    expect(screen.queryByText('Halaman ini gagal dibuka')).toBeNull()
    const pageErrors = errors.mock.calls.filter((args) => String(args[0]).includes('gagal digambar'))
    expect(pageErrors).toEqual([])
    errors.mockRestore()
    cleanup()
  })
})

describe('asisten di layar kasir', () => {
  it('pertanyaan omzet dijawab di Kasir tanpa pindah halaman', async () => {
    const { fireEvent } = await import('@testing-library/react')
    window.speechSynthesis ??= { speak() {}, cancel() {}, getVoices: () => [] }
    window.SpeechSynthesisUtterance ??= class { constructor(text) { this.text = text } }
    render(
      <MemoryRouter initialEntries={['/']}>
        <SettingsProvider>
          <ToastProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </ToastProvider>
        </SettingsProvider>
      </MemoryRouter>,
    )
    await screen.findAllByRole('heading', { level: 1, name: /Sebut pesanan/i }, { timeout: 4000 })
    const [input] = screen.getAllByLabelText('Ketik perintah kasir')
    fireEvent.change(input, { target: { value: 'omzet hari ini berapa' } })
    fireEvent.submit(input.closest('form'))
    const card = await screen.findByRole('region', { name: 'Jawaban asisten' }, { timeout: 4000 })
    expect(card.textContent).toMatch(/omzet hari ini berapa/i)
    expect(screen.getAllByRole('heading', { level: 1, name: /Sebut pesanan/i }).length).toBeGreaterThan(0)
    cleanup()
  })
})

describe('mode kasir', () => {
  it('pertanyaan omzet tidak dijawab tanpa PIN pemilik', async () => {
    const { fireEvent } = await import('@testing-library/react')
    window.speechSynthesis ??= { speak() {}, cancel() {}, getVoices: () => [] }
    window.SpeechSynthesisUtterance ??= class { constructor(text) { this.text = text } }
    await db.settings.put({ key: 'ownerPinHash', value: 'abc' })
    sessionStorage.removeItem('kasir-suara:owner-unlocked')
    render(
      <MemoryRouter initialEntries={['/']}>
        <SettingsProvider>
          <ToastProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </ToastProvider>
        </SettingsProvider>
      </MemoryRouter>,
    )
    await screen.findAllByRole('heading', { level: 1, name: /Sebut pesanan/i }, { timeout: 4000 })
    const [input] = screen.getAllByLabelText('Ketik perintah kasir')
    fireEvent.change(input, { target: { value: 'omzet hari ini berapa' } })
    fireEvent.submit(input.closest('form'))
    const card = await screen.findByRole('region', { name: 'Jawaban asisten' }, { timeout: 4000 })
    expect(card.textContent).toMatch(/hanya untuk pemilik/i)
    expect(card.textContent).not.toMatch(/Rp/)
    await db.settings.delete('ownerPinHash')
    cleanup()
  })
})
