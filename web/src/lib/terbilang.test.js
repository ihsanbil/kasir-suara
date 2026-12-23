import { describe, it, expect } from 'vitest'
import { terbilang } from './terbilang.js'

describe('terbilang', () => {
  it.each([
    [0, 'nol'],
    [11, 'sebelas'],
    [15, 'lima belas'],
    [100, 'seratus'],
    [1000, 'seribu'],
    [1500, 'seribu lima ratus'],
    [24500, 'dua puluh empat ribu lima ratus'],
    [100000, 'seratus ribu'],
    [2_750_000, 'dua juta tujuh ratus lima puluh ribu'],
  ])('%d -> %s', (n, words) => {
    expect(terbilang(n)).toBe(words)
  })
})
