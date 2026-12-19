import { describe, expect, it } from 'vitest'
import { billMessage, decodeBill, describeItems, encodeBill } from './billing.js'

const transactions = [
  { createdAt: Date.UTC(2026, 11, 10, 3), total: 13000, items: [{ name: 'Es Teh', qty: 2 }, { name: 'Indomie Goreng', qty: 1 }] },
  { createdAt: Date.UTC(2026, 11, 8, 3), total: 27000, items: [{ name: 'Rokok Surya 12', qty: 1 }] },
]

describe('tagihan utang lewat tautan', () => {
  it('rincian utang dan QRIS toko terbawa utuh, urut dari yang paling lama', () => {
    const bill = decodeBill(encodeBill({ storeName: 'Warung Bu Sri', customer: 'Pak Budi', transactions, qris: '000201ABC' }))
    expect(bill).toMatchObject({ storeName: 'Warung Bu Sri', customer: 'Pak Budi', total: 40000, qris: '000201ABC', intact: true })
    expect(bill.rows.map((r) => r.amount)).toEqual([27000, 13000])
    expect(bill.rows[1].desc).toBe('2 Es Teh, 1 Indomie Goreng')
  })

  it('tautan yang diubah ketahuan, kode rusak ditolak', () => {
    const [body] = encodeBill({ storeName: 'W', customer: 'A', transactions }).split('.')
    expect(decodeBill(`${body}.xxxx`).intact).toBe(false)
    expect(decodeBill('###')).toBeNull()
  })

  it('ringkasan barang dipotong supaya kode QR tetap pendek', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ name: `Barang nomor ${i}`, qty: 1 }))
    expect(describeItems(items).length).toBeLessThanOrEqual(40)
  })

  it('pesan WhatsApp menyebut total dan tautan', () => {
    const text = billMessage({ storeName: 'Warung Bu Sri', customer: 'Pak Budi', total: 40000, url: 'https://x/tagihan#a', hasQris: true })
    expect(text).toContain('Halo Pak Budi,')
    expect(text).toContain('Rp40.000')
    expect(text).toContain('https://x/tagihan#a')
  })
})
