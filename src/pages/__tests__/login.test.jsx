// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import LoginPage, { greeting } from '../LoginPage.jsx'
import { ToastProvider } from '../../hooks/useToast.jsx'
import { isGuest, setGuest } from '../../services/cloud.js'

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
  it('mulai dari Daftar, bisa pindah ke Masuk, dan bisa lihat-lihat tanpa akun', () => {
    setGuest(false)
    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Bikin akun dulu, gratis' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Masuk di sini' }))
    expect(screen.getByRole('heading', { name: 'Selamat datang lagi' })).toBeTruthy()
    const sandi = screen.getByLabelText('Kata sandi')
    expect(sandi.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: 'Lihat kata sandi' }))
    expect(sandi.type).toBe('text')
    fireEvent.click(screen.getByRole('button', { name: /Lihat-lihat dulu tanpa akun/ }))
    expect(isGuest()).toBe(true)
    setGuest(false)
  })
})
