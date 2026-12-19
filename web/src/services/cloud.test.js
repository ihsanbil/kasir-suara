import { describe, expect, it } from 'vitest'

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
