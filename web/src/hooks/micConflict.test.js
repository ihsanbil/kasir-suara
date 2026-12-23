import { afterEach, describe, expect, it, vi } from 'vitest'
import { isMobileDevice, prefersSynthetic } from './micConflict.js'

const setAgent = (ua, mobile) => {
  vi.stubGlobal('navigator', { userAgent: ua, userAgentData: mobile === undefined ? undefined : { mobile } })
}

describe('spektrum di HP', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('Chrome Android selalu memakai spektrum tiruan supaya mikrofon tidak direbut', () => {
    setAgent('Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')
    expect(isMobileDevice()).toBe(true)
    expect(prefersSynthetic()).toBe(true)
  })

  it('userAgentData.mobile juga dikenali', () => {
    setAgent('Mozilla/5.0 (Linux; Android 10; K)', true)
    expect(isMobileDevice()).toBe(true)
  })

  it('tablet dengan Situs desktop (mengaku komputer) tetap dianggap tablet', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', maxTouchPoints: 5 })
    vi.stubGlobal('window', { matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }) })
    expect(isMobileDevice()).toBe(true)
    expect(prefersSynthetic()).toBe(true)
  })

  it('laptop tetap boleh membaca mikrofon asli', () => {
    setAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36', false)
    expect(isMobileDevice()).toBe(false)
  })
})
