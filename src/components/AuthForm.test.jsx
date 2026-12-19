// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

const calls = vi.hoisted(() => ({ verify: [], resend: [] }))
vi.mock('../services/cloud.js', () => ({
  signUp: async () => ({ needsConfirm: true }),
  signIn: async () => {},
  verifySignupCode: async (email, code) => calls.verify.push([email, code]),
  resendConfirmation: async (email) => calls.resend.push(email),
  emailNotConfirmed: () => false,
}))

const { AuthForm } = await import('./AuthForm.jsx')
const { ToastProvider } = await import('../hooks/useToast.jsx')

describe('daftar dengan kode aktivasi', () => {
  it('setelah daftar meminta kode dari email, bisa kirim ulang', async () => {
    render(
      <ToastProvider>
        <AuthForm large initialMode="daftar" />
      </ToastProvider>,
    )
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sri@contoh.id' } })
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'rahasia1' } })
    fireEvent.click(screen.getByRole('button', { name: /Daftar sekarang/ }))
    expect(await screen.findByRole('heading', { name: 'Cek emailmu ya' })).toBeTruthy()
    const kode = screen.getByLabelText('Kode dari email')
    fireEvent.change(kode, { target: { value: '12a3 456' } })
    expect(kode.value).toBe('123456')
    fireEvent.click(screen.getByRole('button', { name: /Aktifkan akun/ }))
    await vi.waitFor(() => expect(calls.verify).toEqual([['sri@contoh.id', '123456']]))
    const ulang = screen.getByRole('button', { name: /Kirim ulang kode/ })
    await vi.waitFor(() => expect(ulang.disabled).toBe(false))
    fireEvent.click(ulang)
    await vi.waitFor(() => expect(calls.resend).toEqual(['sri@contoh.id']))
  })
})
