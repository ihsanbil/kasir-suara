import { describe, expect, it } from 'vitest'
import { initials } from './ProfileMenu.jsx'
import { backPath } from './PreviewBar.jsx'

describe('initials', () => {
  it('ambil huruf depan tanpa kata warung atau toko', () => {
    expect(initials('Warung Bu Sri')).toBe('BS')
    expect(initials('Sri Wahyuni')).toBe('SW')
    expect(initials('Toko Makmur')).toBe('M')
    expect(initials('')).toBe('W')
  })
})

describe('backPath', () => {
  it('hanya jalur di dalam Wara', () => {
    expect(backPath('?kembali=/qr-menu')).toBe('/qr-menu')
    expect(backPath('')).toBe('/')
    expect(backPath('?kembali=https://contoh.com')).toBe('/')
    expect(backPath('?kembali=//contoh.com')).toBe('/')
  })
})
