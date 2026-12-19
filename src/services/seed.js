/**
 * Data contoh supaya aplikasi bisa langsung dicoba (misalnya oleh juri).
 * Transaksi dibuat dengan pengacak berbibit tetap, jadi hasilnya selalu sama.
 */
import { db } from '../db/database.js'

const SAMPLE_PRODUCTS = [
  { name: 'Es Teh', price: 3000, cost: 1000, stock: 80, minStock: 15, unit: 'gelas', category: 'Minuman', aliases: ['teh es', 'es teh manis'] },
  { name: 'Es Jeruk', price: 5000, cost: 2000, stock: 40, minStock: 10, unit: 'gelas', category: 'Minuman', aliases: ['jeruk es'] },
  { name: 'Kopi Kapal Api', price: 4000, cost: 1500, stock: 35, minStock: 10, unit: 'gelas', category: 'Minuman', aliases: ['kopi hitam', 'kopi'] },
  { name: 'Aqua 600ml', price: 4000, cost: 2800, stock: 24, minStock: 12, unit: 'botol', category: 'Minuman', aliases: ['aqua', 'air mineral', 'air putih'] },
  { name: 'Teh Botol Sosro', price: 5000, cost: 3500, stock: 6, minStock: 8, unit: 'botol', category: 'Minuman', aliases: ['teh botol'] },
  { name: 'Indomie Goreng', price: 7000, cost: 3500, stock: 30, minStock: 10, unit: 'porsi', category: 'Makanan', aliases: ['mie goreng', 'indomie'] },
  { name: 'Indomie Rebus', price: 7000, cost: 3500, stock: 25, minStock: 10, unit: 'porsi', category: 'Makanan', aliases: ['mie rebus', 'mie kuah'] },
  { name: 'Nasi Uduk', price: 8000, cost: 4500, stock: 20, minStock: 5, unit: 'porsi', category: 'Makanan', aliases: ['uduk'] },
  { name: 'Gorengan', price: 1000, cost: 500, stock: 60, minStock: 20, unit: 'pcs', category: 'Makanan', aliases: ['bakwan', 'tahu isi', 'tempe goreng', 'pisang goreng'] },
  { name: 'Telur Ceplok', price: 4000, cost: 2200, stock: 18, minStock: 6, unit: 'pcs', category: 'Makanan', aliases: ['telor ceplok', 'telur', 'telor'] },
  { name: 'Kerupuk', price: 1000, cost: 500, stock: 4, minStock: 10, unit: 'pcs', category: 'Makanan', aliases: [] },
  { name: 'Rokok Surya 12', price: 27000, cost: 24500, stock: 12, minStock: 5, unit: 'bungkus', category: 'Lainnya', aliases: ['surya', 'rokok surya'] },
]

/** Pengacak sederhana berbibit (mulberry32): angka acak yang bisa diulang persis. */
function seededRandom(seed) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const CUSTOMERS = ['Pak Darto', 'Bu Sri', 'Mas Andi']
// Pasangan yang di dunia nyata sering dibeli bersama, supaya analisis keranjang punya pola untuk ditemukan.
const PARTNERS = {
  'Indomie Goreng': 'Telur Ceplok',
  'Indomie Rebus': 'Telur Ceplok',
  'Kopi Kapal Api': 'Gorengan',
  'Nasi Uduk': 'Kerupuk',
}
// Bobot jam buka warung: ramai pagi (sarapan), siang, dan sore.
const HOURS = [6, 7, 7, 8, 9, 11, 12, 12, 13, 15, 16, 17, 17, 18, 19, 20]

export async function seedSampleData() {
  const random = seededRandom(2026)
  const pick = (list) => list[Math.floor(random() * list.length)]
  const now = Date.now()

  await db.transaction('rw', db.products, db.transactions, db.stockMoves, async () => {
    const ids = await db.products.bulkAdd(
      SAMPLE_PRODUCTS.map((p) => ({ ...p, createdAt: now, updatedAt: now })),
      { allKeys: true },
    )
    const products = SAMPLE_PRODUCTS.map((p, i) => ({ ...p, id: ids[i] }))

    const transactions = []
    for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
      const count = 8 + Math.floor(random() * 10) + (daysAgo % 7 === 1 ? 6 : 0)
      for (let n = 0; n < count; n++) {
        const date = new Date(now)
        date.setDate(date.getDate() - daysAgo)
        date.setHours(pick(HOURS), Math.floor(random() * 60), 0, 0)
        if (date.getTime() > now) continue

        const lineCount = 1 + Math.floor(random() * 3)
        const chosen = new Set()
        const items = []
        for (let k = 0; k < lineCount; k++) {
          const product = pick(products)
          if (chosen.has(product.id)) continue
          chosen.add(product.id)
          const qty = product.price <= 1000 ? 1 + Math.floor(random() * 5) : 1 + Math.floor(random() * 2)
          items.push({ productId: product.id, name: product.name, price: product.price, cost: product.cost, qty, unit: product.unit })
          const partner = products.find((p) => p.name === PARTNERS[product.name])
          if (partner && !chosen.has(partner.id) && random() < 0.65) {
            chosen.add(partner.id)
            items.push({ productId: partner.id, name: partner.name, price: partner.price, cost: partner.cost, qty: 1, unit: partner.unit })
          }
        }
        const total = items.reduce((s, i) => s + i.price * i.qty, 0)
        const cost = items.reduce((s, i) => s + i.cost * i.qty, 0)
        const roll = random()
        const method = roll < 0.08 ? 'utang' : roll < 0.25 ? 'qris' : 'tunai'
        const paid = method === 'tunai' ? Math.ceil(total / 5000) * 5000 : method === 'qris' ? total : 0
        transactions.push({
          createdAt: date.getTime(),
          items,
          total,
          cost,
          paid,
          change: method === 'tunai' ? paid - total : 0,
          method,
          customer: method === 'utang' ? pick(CUSTOMERS) : '',
          // Utang lama dianggap sudah lunas, yang seminggu terakhir masih terbuka.
          status: method === 'utang' && daysAgo < 7 ? 'utang' : 'lunas',
          source: random() < 0.6 ? 'suara' : 'manual',
        })
      }
    }
    transactions.sort((a, b) => a.createdAt - b.createdAt)
    await db.transactions.bulkAdd(transactions)
  })
}
