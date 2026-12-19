import { describe, expect, it } from 'vitest'
import { hashSecret, isOwnerRoute, lockoutMs, normalizeCode, recoveryCode, validPin } from './roles.js'

describe('peran pemilik dan kasir', () => {
  it('kasir hanya membuka kasir, utang, dan menu lainnya', () => {
    expect(isOwnerRoute('/')).toBe(false)
    expect(isOwnerRoute('/utang')).toBe(false)
    expect(isOwnerRoute('/laporan')).toBe(true)
    expect(isOwnerRoute('/produk')).toBe(true)
    expect(isOwnerRoute('/pengaturan')).toBe(true)
  })
  it('PIN 4 sampai 6 angka', () => {
    expect(validPin('1234')).toBe(true)
    expect(validPin('123')).toBe(false)
    expect(validPin('12a4')).toBe(false)
    expect(validPin('1234567')).toBe(false)
  })
  it('sidik PIN tergantung garam dan tidak memuat angkanya', async () => {
    const a = await hashSecret('1234', 'aa')
    expect(a).toHaveLength(64)
    expect(a).not.toContain('1234')
    expect(await hashSecret('1234', 'aa')).toBe(a)
    expect(await hashSecret('1234', 'bb')).not.toBe(a)
  })
  it('kode cadangan mudah dibaca dan diketik ulang', () => {
    const code = recoveryCode()
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(normalizeCode(code.toLowerCase().replace('-', ' '))).toBe(code.replace('-', ''))
  })
  it('jeda makin lama setelah salah berkali-kali', () => {
    expect(lockoutMs(4)).toBe(0)
    expect(lockoutMs(5)).toBe(30_000)
    expect(lockoutMs(10)).toBe(60_000)
    expect(lockoutMs(100)).toBe(300_000)
  })
})
