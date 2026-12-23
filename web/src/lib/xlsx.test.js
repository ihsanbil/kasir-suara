import { describe, expect, it } from 'vitest'
import { buildXlsx, columnName, crc32 } from './xlsx.js'

describe('xlsx', () => {
  it('menamai kolom seperti Excel', () => {
    expect(columnName(0)).toBe('A')
    expect(columnName(25)).toBe('Z')
    expect(columnName(26)).toBe('AA')
    expect(columnName(27)).toBe('AB')
  })
  it('menghitung CRC32 standar', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
  it('menghasilkan arsip zip berisi lembar kerja', () => {
    const bytes = buildXlsx([{ name: 'Ringkasan', rows: [['Omzet', 73000]] }])
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('xl/worksheets/sheet1.xml')
    expect(text).toContain('<v>73000</v>')
  })
})
