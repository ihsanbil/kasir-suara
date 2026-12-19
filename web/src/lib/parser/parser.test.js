import { describe, it, expect } from 'vitest'
import { parseNumberText } from './numbers.js'
import { tokenize } from './normalize.js'
import { editDistance, phoneticKey } from './fuzzy.js'
import { parseCommand, confidenceLevel, pickBestTranscript } from './parseCommand.js'

const products = [
  { id: 1, name: 'Es Teh', aliases: ['teh es', 'es teh manis'] },
  { id: 2, name: 'Indomie Goreng', aliases: ['mie goreng'] },
  { id: 3, name: 'Indomie Soto', aliases: [] },
  { id: 4, name: 'Kopi Kapal Api', aliases: ['kopi hitam'] },
  { id: 5, name: 'Gorengan', aliases: ['bakwan', 'tahu isi'] },
  { id: 6, name: 'Aqua 600ml', aliases: ['air mineral', 'aqua'] },
  { id: 7, name: 'Telur', aliases: ['telor'] },
  { id: 8, name: 'Nasi Uduk', aliases: [] },
]

const summary = (rows) => rows.map((r) => [r.product.name, r.qty])

describe('angka bahasa Indonesia', () => {
  it.each([
    ['satu', 1],
    ['sebelas', 11],
    ['dua belas', 12],
    ['dua puluh lima', 25],
    ['seratus', 100],
    ['seratus dua puluh', 120],
    ['dua ratus lima puluh', 250],
    ['seribu', 1000],
    ['seribu lima ratus', 1500],
    ['lima puluh ribu', 50000],
    ['dua juta lima ratus ribu', 2500000],
    ['setengah', 0.5],
    ['satu setengah', 1.5],
    ['selusin', 12],
    ['setengah lusin', 6],
    ['dua lusin', 24],
    ['50.000', 50000],
    ['50 ribu', 50000],
    ['2,5', 2.5],
  ])('"%s" = %d', (text, expected) => {
    expect(parseNumberText(text)).toBe(expected)
  })

  it('tidak menggabungkan dua angka yang berdiri sendiri', () => {
    expect(parseNumberText('dua tiga')).toBeNull()
  })
})

describe('normalisasi', () => {
  it('memecah nominal singkat dan awalan se-', () => {
    expect(tokenize('Bayar 50rb')).toEqual(['bayar', '50', 'ribu'])
    expect(tokenize('segelas es teh')).toEqual(['1', 'gelas', 'es', 'teh'])
    expect(tokenize('Rp20.000')).toEqual(['20.000'])
  })

  it('tidak memecah kata biasa berawalan se', () => {
    expect(tokenize('mie sedap')).toEqual(['mie', 'sedap'])
  })

  it('menjadikan koma sebagai pemisah', () => {
    expect(tokenize('es teh, kopi')).toEqual(['es', 'teh', ',', 'kopi'])
  })
})

describe('pencocokan ejaan', () => {
  it('menghitung huruf tertukar sebagai satu langkah', () => {
    expect(editDistance('kopi', 'kpoi')).toBe(1)
  })

  it('menyamakan ejaan lama dan huruf ganda', () => {
    expect(phoneticKey('Kopi Djago')).toBe(phoneticKey('kopi jago'))
    expect(phoneticKey('indomi')).toBe(phoneticKey('Indomie'))
  })
})

describe('parseCommand', () => {
  it('membaca beberapa pesanan dengan kata sambung', () => {
    const result = parseCommand('dua es teh sama satu indomie goreng', products)
    expect(summary(result.items)).toEqual([
      ['Es Teh', 2],
      ['Indomie Goreng', 1],
    ])
  })

  it('membaca pesanan tanpa kata sambung', () => {
    const result = parseCommand('3 gorengan 2 kopi kapal api', products)
    expect(summary(result.items)).toEqual([
      ['Gorengan', 3],
      ['Kopi Kapal Api', 2],
    ])
  })

  it('menerima angka di belakang nama produk dan satuan', () => {
    const result = parseCommand('es teh dua gelas', products)
    expect(summary(result.items)).toEqual([['Es Teh', 2]])
  })

  it('tahan salah dengar', () => {
    const result = parseCommand('satu indomi goreng dan kopi kapalapi', products)
    expect(summary(result.items)).toEqual([
      ['Indomie Goreng', 1],
      ['Kopi Kapal Api', 1],
    ])
  })

  it('mengenali alias dan urutan kata terbalik', () => {
    const result = parseCommand('dua teh es tiga bakwan', products)
    expect(summary(result.items)).toEqual([
      ['Es Teh', 2],
      ['Gorengan', 3],
    ])
  })

  it('menandai nama yang ambigu', () => {
    const result = parseCommand('satu indomie', products)
    expect(result.items).toHaveLength(1)
    expect(result.items[0].alternatives.map((p) => p.name)).toContain(
      result.items[0].product.name === 'Indomie Goreng' ? 'Indomie Soto' : 'Indomie Goreng',
    )
    expect(confidenceLevel(result.items[0])).toBe('ragu')
  })

  it('menggabungkan produk yang disebut dua kali', () => {
    const result = parseCommand('es teh dan dua es teh', products)
    expect(summary(result.items)).toEqual([['Es Teh', 3]])
  })

  it('membaca nominal bayar', () => {
    expect(parseCommand('bayar lima puluh ribu', products).payment).toBe(50000)
    expect(parseCommand('uangnya 20.000', products).payment).toBe(20000)
    expect(parseCommand('bayar lima puluh', products).payment).toBe(50000)
    expect(parseCommand('uang pas', products).payment).toBe('exact')
  })

  it('membaca pesanan dan bayar dalam satu kalimat', () => {
    const result = parseCommand('dua nasi uduk, dua telor, bayar 30 ribu', products)
    expect(summary(result.items)).toEqual([
      ['Nasi Uduk', 2],
      ['Telur', 2],
    ])
    expect(result.payment).toBe(30000)
  })

  it('membaca perintah hapus dan mewariskannya ke segmen berikutnya', () => {
    const result = parseCommand('hapus es teh dan kopi kapal api', products)
    expect(summary(result.removals)).toEqual([
      ['Es Teh', null],
      ['Kopi Kapal Api', null],
    ])
    expect(result.items).toHaveLength(0)
  })

  it('membaca pengurangan dengan jumlah', () => {
    const result = parseCommand('kurangi gorengan satu', products)
    expect(summary(result.removals)).toEqual([['Gorengan', 1]])
  })

  it('membaca perintah kosongkan', () => {
    expect(parseCommand('kosongkan', products).clear).toBe(true)
    expect(parseCommand('hapus semua', products).clear).toBe(true)
  })

  it('membaca stok masuk', () => {
    const result = parseCommand('stok masuk indomie goreng dua puluh dan telur tiga puluh', products)
    expect(summary(result.restocks)).toEqual([
      ['Indomie Goreng', 20],
      ['Telur', 30],
    ])
  })

  it('melaporkan kata yang tidak dikenali tanpa kata pengisi', () => {
    const result = parseCommand('mas minta dua es teh sama martabak', products)
    expect(summary(result.items)).toEqual([['Es Teh', 2]])
    expect(result.unknown).toEqual(['martabak'])
  })

  it('mengabaikan kata perintah seperti masukkan', () => {
    const result = parseCommand('masukkan dua es teh ke struk', products)
    expect(summary(result.items)).toEqual([['Es Teh', 2]])
    expect(result.unknown).toEqual([])
  })

  it('kalimat kosong menghasilkan isEmpty', () => {
    expect(parseCommand('halo', products).isEmpty).toBe(true)
  })

  it('memilih transkrip terbaik dari beberapa kemungkinan', () => {
    const best = pickBestTranscript(['dua estee', 'dua es teh'], products)
    expect(best.transcript).toBe('dua es teh')
  })
})

describe('bahasa Jawa dan Sunda', () => {
  it.each([
    ['loro', 2],
    ['rolas', 12],
    ['rong puluh limo', 25],
    ['selawe ewu', 25000],
    ['seket ewu', 50000],
    ['telung atus', 300],
    ['sewu limang atus', 1500],
    ['tilu', 3],
    ['dua welas', 12],
    ['sarebu lima ratus', 1500],
    ['separo', 0.5],
  ])('"%s" = %d', (text, expected) => {
    expect(parseNumberText(text)).toBe(expected)
  })

  it('membaca pesanan bahasa Jawa', () => {
    const result = parseCommand('es teh loro karo indomie goreng siji', products)
    expect(summary(result.items)).toEqual([
      ['Es Teh', 2],
      ['Indomie Goreng', 1],
    ])
  })

  it('membaca pesanan bahasa Sunda', () => {
    const result = parseCommand('kopi hitam hiji jeung gorengan tilu', products)
    expect(summary(result.items)).toEqual([
      ['Kopi Kapal Api', 1],
      ['Gorengan', 3],
    ])
  })

  it('membaca bayar dan batal dalam bahasa daerah', () => {
    expect(parseCommand('duite seket ewu', products).payment).toBe(50000)
    expect(summary(parseCommand('gorengan ora sido', products).removals)).toEqual([['Gorengan', null]])
    expect(summary(parseCommand('es teh nggak jadi', products).removals)).toEqual([['Es Teh', null]])
    expect(summary(parseCommand('ora sido gorengan', products).removals)).toEqual([['Gorengan', null]])
  })
})

describe('pola nama lalu jumlah untuk beberapa barang', () => {
  const list = [
    { id: 1, name: 'Kopi', aliases: [] },
    { id: 2, name: 'Es Teh', aliases: [] },
    { id: 3, name: 'Gorengan', aliases: [] },
    { id: 4, name: 'Beras', aliases: [] },
  ]
  const read = (text) => parseCommand(text, list).items.map((i) => `${i.qty} ${i.product.name}`)
  it('kopi dua es teh tiga', () => expect(read('kopi dua es teh tiga')).toEqual(['2 Kopi', '3 Es Teh']))
  it('es teh 2 kopi 3', () => expect(read('es teh 2 kopi 3')).toEqual(['2 Es Teh', '3 Kopi']))
  it('pola campuran tetap benar', () => expect(read('es teh dua tiga gorengan')).toEqual(['2 Es Teh', '3 Gorengan']))
  it('seperempat', () => expect(read('seperempat beras')).toEqual(['0.25 Beras']))
})

