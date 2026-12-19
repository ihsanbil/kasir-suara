// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import LoginPage, { greeting } from '../LoginPage.jsx'
import LandingPage from '../LandingPage.jsx'
import App from '../../App.jsx'
import { ToastProvider } from '../../hooks/useToast.jsx'
import { SettingsProvider } from '../../hooks/useSettings.jsx'
import { CartProvider } from '../../hooks/CartContext.jsx'
import { markAuthReadyForTests } from '../../services/cloud.js'

afterEach(cleanup)

// jsdom belum punya dialog.showModal; lembar (Sheet) memakainya.
HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
HTMLDialogElement.prototype.close ??= function () { this.open = false }

const at = (h) => new Date(2026, 11, 19, h, 0)

describe('greeting', () => {
  it('menyapa sesuai jam', () => {
    expect(greeting(at(7))).toBe('Selamat pagi')
    expect(greeting(at(12))).toBe('Selamat siang')
    expect(greeting(at(16))).toBe('Selamat sore')
    expect(greeting(at(20))).toBe('Selamat malam')
  })
})

describe('LoginPage', () => {
  it('mulai dari Daftar, bisa pindah ke Masuk, tanpa pilihan tanpa akun', () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Bikin akun dulu, gratis' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Masuk di sini' }))
    expect(screen.getByRole('heading', { name: 'Selamat datang lagi' })).toBeTruthy()
    const sandi = screen.getByLabelText('Kata sandi')
    expect(sandi.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: 'Lihat kata sandi' }))
    expect(sandi.type).toBe('text')
    expect(screen.queryByText(/tanpa akun/i)).toBeNull()
    expect(screen.getByRole('link', { name: /Kembali ke halaman depan/ })).toBeTruthy()
  })
})

describe('halaman depan', () => {
  it('menampilkan Wara dan tombol Daftar serta Masuk', () => {
    window.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/diucapkan/)
    expect(screen.getAllByRole('link', { name: 'Daftar gratis' })[0].getAttribute('href')).toBe('/daftar')
    expect(screen.getByRole('heading', { name: 'Sehari di warung bersama Wara' })).toBeTruthy()
  })

  it('pengunjung yang belum masuk melihat halaman depan, lalu layar Masuk', async () => {
    window.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
    markAuthReadyForTests({ user: null })
    render(
      <MemoryRouter initialEntries={['/masuk']}>
        <SettingsProvider>
          <ToastProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </ToastProvider>
        </SettingsProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Selamat datang lagi' })).toBeTruthy()
    markAuthReadyForTests()
  })
})
