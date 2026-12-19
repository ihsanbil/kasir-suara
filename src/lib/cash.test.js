import { describe, it, expect } from 'vitest'
import { suggestCash } from './cash.js'

describe('saran uang tunai', () => {
  it('mulai dari uang pas lalu pecahan di atasnya', () => {
    expect(suggestCash(24000)).toEqual([24000, 25000, 30000, 50000, 100000])
  })
  it('tidak menggandakan nominal yang sama', () => {
    expect(suggestCash(50000)).toEqual([50000, 100000])
  })
  it('kosong untuk total nol', () => {
    expect(suggestCash(0)).toEqual([])
  })
})
