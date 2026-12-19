import { describe, expect, it } from 'vitest'
import { syncDirection } from './cloud.js'

describe('arah sinkron akun', () => {
  const t = (h) => new Date(2026, 11, 19, h).toISOString()
  it('akun kosong: data HP diunggah', () => {
    expect(syncDirection({ remoteAt: null, lastSync: null, dirty: false, hasLocal: true })).toBe('upload')
  })
  it('HP baru yang kosong mengambil data akun', () => {
    expect(syncDirection({ remoteAt: t(10), lastSync: null, dirty: true, hasLocal: false })).toBe('pull')
  })
  it('hanya HP lain yang berubah: ambil dari akun', () => {
    expect(syncDirection({ remoteAt: t(11), lastSync: t(10), dirty: false, hasLocal: true })).toBe('pull')
  })
  it('hanya HP ini yang berubah: unggah', () => {
    expect(syncDirection({ remoteAt: t(10), lastSync: t(10), dirty: true, hasLocal: true })).toBe('upload')
  })
  it('tidak ada yang berubah', () => {
    expect(syncDirection({ remoteAt: t(10), lastSync: t(10), dirty: false, hasLocal: true })).toBe('none')
  })
  it('dua-duanya berubah: pemilik memilih', () => {
    expect(syncDirection({ remoteAt: t(11), lastSync: t(10), dirty: true, hasLocal: true })).toBe('conflict')
  })
})

describe('readAuthReturn', () => {
  it('mengenali tautan aktivasi dan tautan kedaluwarsa', async () => {
    const { readAuthReturn } = await import('./cloud.js')
    expect(readAuthReturn('#access_token=abc&type=signup').tone).toBe('ok')
    expect(readAuthReturn('#error=access_denied&error_description=Email+link+is+invalid').tone).toBe('error')
    expect(readAuthReturn('#WzEsIldhcnVuZy')).toBe(null)
    expect(readAuthReturn('')).toBe(null)
  })
})

describe('isRepeatedSignup', () => {
  it('mengenali email yang sudah aktif dari identitas kosong', async () => {
    const { isRepeatedSignup } = await import('./cloud.js')
    expect(isRepeatedSignup({ user: { identities: [] }, session: null })).toBe(true)
    expect(isRepeatedSignup({ user: { identities: [{ id: 'a' }] }, session: null })).toBe(false)
    expect(isRepeatedSignup({ user: { identities: [{ id: 'a' }] }, session: {} })).toBe(false)
    expect(isRepeatedSignup({ user: null, session: null })).toBe(false)
  })
})
