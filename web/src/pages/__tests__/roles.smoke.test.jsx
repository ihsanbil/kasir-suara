// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeAll } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../../App.jsx'
import { markAuthReadyForTests } from '../../services/cloud.js'
import { SettingsProvider } from '../../hooks/useSettings.jsx'
import { ToastProvider } from '../../hooks/useToast.jsx'
import { CartProvider } from '../../hooks/CartContext.jsx'
import { db } from '../../db/database.js'
import { setOwnerPin } from '../../services/ownerPin.js'

const renderAt = (path) =>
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


markAuthReadyForTests()
describe('mode kasir', () => {
  beforeAll(async () => {
    window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    await db.settings.put({ key: 'setupDone', value: true })
    await db.settings.put({ key: 'onboarded', value: true })
    await setOwnerPin('2468')
  })

  it('laporan meminta PIN, PIN salah ditolak, PIN benar membuka', async () => {
    renderAt('/laporan')
    expect(await screen.findByRole('heading', { name: 'Khusus pemilik' })).toBeTruthy()
    const input = screen.getByLabelText('PIN pemilik')
    fireEvent.change(input, { target: { value: '1111' } })
    fireEvent.click(screen.getByRole('button', { name: /Buka/ }))
    expect(await screen.findByText('PIN belum cocok. Coba lagi.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('PIN pemilik'), { target: { value: '2468' } })
    fireEvent.click(screen.getByRole('button', { name: /Buka/ }))
    expect(await screen.findByRole('heading', { name: 'Laporan penjualan' })).toBeTruthy()
  })
})
