// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const calls = vi.hoisted(() => ({ verify: [], resend: [], signUpError: '' }))
vi.mock('../services/cloud.js', () => ({
  signUp: async () => {
    if (calls.signUpError) throw new Error(calls.signUpError)
    return { needsConfirm: true }
  },
  signIn: async () => {},
  verifySignupCode: async (email, code) => calls.verify.push([email, code]),
  resendConfirmation: async (email) => calls.resend.push(email),
  emailNotConfirmed: () => false,
}))

const { AuthForm } = await import('./AuthForm.jsx')
const { ToastProvider } = await import('../hooks/useToast.jsx')

afterEach(() => {
  cleanup()
  calls.signUpError = ''
})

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

describe('email yang sudah terdaftar', () => {
  it('memberi tahu dan pindah ke Masuk, bukan layar kode', async () => {
    calls.signUpError = 'Email ini sudah terdaftar. Silakan masuk dengan kata sandinya.'
    render(
      <ToastProvider>
        <AuthForm large initialMode="daftar" />
      </ToastProvider>,
    )
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'budi@contoh.id' } })
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'rahasia1' } })
    fireEvent.click(screen.getByRole('button', { name: /Daftar sekarang/ }))
    expect(await screen.findByText('Email ini sudah terdaftar')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Cek emailmu ya' })).toBeNull()
    expect(document.querySelector('button[type="submit"]').textContent).toMatch(/Masuk/)
    expect(screen.getByLabelText('Email').value).toBe('budi@contoh.id')
    expect(screen.getByLabelText('Kata sandi').value).toBe('')
  })
})
