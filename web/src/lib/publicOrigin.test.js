import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PUBLIC_ORIGIN, publicOrigin } from './publicOrigin.js'
import { billLinkUrl } from './billing.js'

const at = (url, extra = {}) => ({ location: new URL(url), ...extra })

describe('Alamat tautan yang dibagikan', () => {
  it('di aplikasi Android memakai alamat web, bukan tauri.localhost', () => {
    expect(publicOrigin(at('https://tauri.localhost/utang'))).toBe(PUBLIC_ORIGIN)
    expect(publicOrigin(at('http://localhost:1420/', { __WARA_APP__: { platform: 'android' } }))).toBe(PUBLIC_ORIGIN)
    expect(billLinkUrl('abc', publicOrigin(at('https://tauri.localhost/utang')))).toBe('https://waraid.vercel.app/tagihan?t=abc')
  })

  it('di web memakai alamat yang sedang dibuka', () => {
    expect(publicOrigin(at('https://waraid.vercel.app/utang'))).toBe('https://waraid.vercel.app')
    expect(publicOrigin(at('http://localhost:5173/'))).toBe('http://localhost:5173')
  })

  it('tidak ada kode lain yang membuat tautan dari window.location.origin', () => {
    const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]))
    const offenders = files('src').filter((f) => /\.jsx?$/.test(f) && !/\.test\./.test(f) && readFileSync(f, 'utf8').includes('location.origin'))
    expect(offenders).toEqual([])
  })
})
