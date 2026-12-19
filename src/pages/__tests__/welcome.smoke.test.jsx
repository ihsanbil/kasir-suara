// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../../App.jsx'
import { markAuthReadyForTests } from '../../services/cloud.js'
import { SettingsProvider } from '../../hooks/useSettings.jsx'
import { ToastProvider } from '../../hooks/useToast.jsx'
import { CartProvider } from '../../hooks/CartContext.jsx'


markAuthReadyForTests()
describe('pengaturan awal', () => {
  it('muncul sebagai jendela saat pertama dibuka dan berjalan empat langkah', async () => {
    window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false
    }
    render(
      <MemoryRouter>
        <SettingsProvider>
          <ToastProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </ToastProvider>
        </SettingsProvider>
      </MemoryRouter>,
    )
    fireEvent.change(await screen.findByLabelText('Nama usaha'), { target: { value: 'Warung Bu Sri' } })
    fireEvent.click(screen.getByRole('button', { name: /Lanjut/ }))
    expect(await screen.findByRole('heading', { name: 'Jualannya seperti apa?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Lanjut/ }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Pedagang keliling/ }))
    fireEvent.click(screen.getByRole('button', { name: /Lanjut/ }))
    expect(await screen.findByRole('heading', { name: 'Mau terima bayar QRIS?' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Nanti saja/ }))
    expect(await screen.findByRole('heading', { name: 'Sekarang isi barang jualan' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Foto nota belanja/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Coba dengan contoh warung/ })).toBeTruthy()
  })
})
