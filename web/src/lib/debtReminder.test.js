import { describe, expect, it } from 'vitest'
import { daysPastDue, displayPhone, dueDebts, dueLabel, mergeContact, normalizePhone, reminderMessage, whatsappTo } from './debtReminder.js'

const now = new Date(2026, 11, 19, 10)

describe('pengingat utang jatuh tempo', () => {
  it('nomor HP diseragamkan ke format WhatsApp', () => {
    expect(normalizePhone('0812-3456-7890')).toBe('6281234567890')
    expect(normalizePhone('+62 812 3456 7890')).toBe('6281234567890')
    expect(normalizePhone('81234567890')).toBe('6281234567890')
    expect(normalizePhone('12345')).toBe('')
    expect(displayPhone('6281234567890')).toBe('0812 3456 7890')
  })

  it('hari lewat jatuh tempo dihitung per tanggal, bukan per jam', () => {
    expect(daysPastDue('2026-12-19', now)).toBe(0)
    expect(daysPastDue('2026-12-16', now)).toBe(3)
    expect(daysPastDue('2026-12-20', now)).toBe(-1)
    expect(dueLabel(0)).toBe('jatuh tempo hari ini')
    expect(dueLabel(-1)).toBe('jatuh tempo besok')
  })

  it('utang baru tidak memundurkan jatuh tempo yang masih berjalan', () => {
    expect(mergeContact({ due: '2026-12-22', phone: '6281111111111' }, { phone: '', days: 7 }, now)).toMatchObject({ due: '2026-12-22', phone: '6281111111111' })
    expect(mergeContact({ due: '2026-12-10' }, { phone: '0812 2222 3333', days: 7 }, now)).toMatchObject({ due: '2026-12-10', phone: '6281222223333' })
    expect(mergeContact({ phone: '6281111111111' }, { phone: '', days: 7 }, now)).toMatchObject({ due: '2026-12-26', phone: '6281111111111', remindedOn: null })
  })

  it('tanggal dari kalender kasir dipakai', () => {
    expect(mergeContact({ due: '2026-12-22', remindedOn: '2026-12-19' }, { phone: '', due: '2026-12-31' }, now)).toMatchObject({ due: '2026-12-31', remindedOn: null })
    expect(mergeContact({ due: '2026-12-22', remindedOn: '2026-12-19' }, { phone: '', due: '2026-12-22' }, now)).toMatchObject({ due: '2026-12-22', remindedOn: '2026-12-19' })
  })

  it('daftar jatuh tempo melewatkan yang belum waktunya dan yang sudah diingatkan hari ini', () => {
    const groups = [
      { key: 'budi', name: 'Pak Budi', total: 40000 },
      { key: 'sri', name: 'Bu Sri', total: 10000 },
      { key: 'andi', name: 'Mas Andi', total: 5000 },
      { key: 'tono', name: 'Pak Tono', total: 7000 },
    ]
    const contacts = {
      budi: { due: '2026-12-19' },
      sri: { due: '2026-12-15' },
      andi: { due: '2026-12-25' },
      tono: { due: '2026-12-18', remindedOn: '2026-12-19' },
    }
    expect(dueDebts(groups, contacts, now).map((g) => [g.name, g.pastDue])).toEqual([['Bu Sri', 4], ['Pak Budi', 0]])
  })

  it('pesan dan tautan WhatsApp siap kirim ke nomor pelanggan', () => {
    const text = reminderMessage({ storeName: 'Warung Bu Sri', customer: 'Pak Budi', total: 40000, url: 'https://x/tagihan#a', hasQris: true, pastDue: 2 })
    expect(text).toContain('Rp40.000 sudah lewat 2 hari dari jatuh tempo')
    expect(whatsappTo('0812 3456 7890', text)).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=Halo%20Pak%20Budi/)
    expect(whatsappTo('', 'x')).toBe('https://wa.me/?text=x')
  })
})
