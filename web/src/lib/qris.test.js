import { describe, it, expect } from 'vitest'
import { crc16, parseTlv, readQris, makeDynamicQris } from './qris.js'

const f = (tag, value) => `${tag}${String(value.length).padStart(2, '0')}${value}`
/** QRIS statis tiruan untuk pengujian (bukan merchant sungguhan). */
function sampleStatic() {
  const merchant = f('00', 'ID.CO.QRIS.WWW') + f('01', 'ID1234567890123') + f('02', '1234567890') + f('03', 'UMI')
  const body = f('00', '01') + f('01', '11') + f('51', merchant) + f('52', '5812') + f('53', '360') + f('58', 'ID') + f('59', 'WARUNG BU SRI') + f('60', 'BANDUNG') + f('61', '40115') + '6304'
  return body + crc16(body)
}

describe('QRIS bernominal', () => {
  it('CRC16 sesuai nilai uji standar', () => {
    expect(crc16('123456789')).toBe('29B1')
  })

  it('membaca QRIS statis', () => {
    expect(readQris(sampleStatic())).toEqual({ merchant: 'WARUNG BU SRI', city: 'BANDUNG', dynamic: false })
  })

  it('menolak kode yang bukan QRIS atau rusak', () => {
    expect(() => readQris('https://contoh.id')).toThrow('bukan kode QRIS')
    const broken = sampleStatic().slice(0, -1) + '0'
    expect(() => readQris(broken)).toThrow()
  })

  it('membuat QRIS bernominal yang sah', () => {
    const dynamic = makeDynamicQris(sampleStatic(), 23500)
    const fields = parseTlv(dynamic)
    expect(fields.find((x) => x.tag === '01').value).toBe('12')
    expect(fields.find((x) => x.tag === '54').value).toBe('23500')
    // Nominal ada di antara mata uang (53) dan negara (58).
    const tags = fields.map((x) => x.tag)
    expect(tags.indexOf('54')).toBe(tags.indexOf('53') + 1)
    // Rekening merchant tidak berubah dan tanda ceknya sah.
    expect(fields.find((x) => x.tag === '51').value).toBe(parseTlv(sampleStatic()).find((x) => x.tag === '51').value)
    expect(readQris(dynamic).dynamic).toBe(true)
  })

  it('mengganti nominal lama bila kodenya sudah bernominal', () => {
    const twice = makeDynamicQris(makeDynamicQris(sampleStatic(), 1000), 5000)
    expect(parseTlv(twice).filter((x) => x.tag === '54').map((x) => x.value)).toEqual(['5000'])
  })

  it('menolak nominal nol', () => {
    expect(() => makeDynamicQris(sampleStatic(), 0)).toThrow('Nominal')
  })
})
