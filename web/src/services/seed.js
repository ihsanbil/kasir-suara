/**
 * Data contoh supaya aplikasi bisa langsung dicoba (misalnya oleh juri).
 * Transaksi dibuat dengan pengacak berbibit tetap, jadi hasilnya selalu sama.
 */
import { db } from '../db/database.js'
import { dueInDays } from '../lib/debtReminder.js'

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
const SEED_DAYS = 90

/**
 * Titik mangkal untuk contoh peta jualan keliling. Penjual berpindah sesuai jam:
 * pagi di depan sekolah, siang di dekat kantor, sore di taman, malam di pasar malam.
 */
const SPOTS = [
  { lat: -6.9147, lng: 107.6098, hours: [6, 7, 8, 9], name: 'Depan SD' },
  { lat: -6.9025, lng: 107.6187, hours: [11, 12, 13], name: 'Dekat kantor kelurahan' },
  { lat: -6.9213, lng: 107.6042, hours: [15, 16, 17], name: 'Taman kota' },
  { lat: -6.9178, lng: 107.6231, hours: [18, 19, 20], name: 'Pasar malam' },
]
const spotFor = (hour) => SPOTS.find((spot) => spot.hours.includes(hour)) ?? SPOTS[0]

export async function seedSampleData() {
  const random = seededRandom(2026)
  const pick = (list) => list[Math.floor(random() * list.length)]
  const now = Date.now()

  await db.transaction('rw', db.products, db.transactions, db.stockMoves, db.expenses, db.settings, async () => {
    await db.settings.put({ key: 'onboarded', value: true })
    await db.settings.put({ key: 'sampleSeededAt', value: now })
    await db.settings.put({ key: 'spotNames', value: SPOTS.map(({ lat, lng, name }) => ({ lat, lng, name })) })
    // Contoh jatuh tempo tanpa nomor sungguhan: nomor diisi sendiri saat mencoba.
    await db.settings.put({
      key: 'debtContacts',
      value: {
        'pak darto': { phone: '', due: dueInDays(0), remindedOn: null },
        'mas andi': { phone: '', due: dueInDays(3), remindedOn: null },
      },
    })
    const ids = await db.products.bulkAdd(
      SAMPLE_PRODUCTS.map((p) => ({ ...p, sample: true, createdAt: now, updatedAt: now })),
      { allKeys: true },
    )
    const products = SAMPLE_PRODUCTS.map((p, i) => ({ ...p, id: ids[i] }))

    // Bahan baku dan resep: Indomie dan telur ceplok dimasak dari bahan, jadi
    // yang berkurang saat terjual adalah stok mi instan dan telur.
    const [miId, telurId] = await db.products.bulkAdd(
      [
        { name: 'Mi instan', price: 0, cost: 3000, stock: 48, minStock: 12, unit: 'bungkus', category: 'Bahan', aliases: ['mie instan', 'indomie', 'indomie goreng'], isIngredient: true, recipe: [] },
        { name: 'Telur', price: 0, cost: 2000, stock: 9, minStock: 10, unit: 'butir', category: 'Bahan', aliases: ['telor'], isIngredient: true, recipe: [] },
      ].map((p) => ({ ...p, sample: true, createdAt: now, updatedAt: now })),
      { allKeys: true },
    )
    const recipes = { 'Indomie Goreng': [{ productId: miId, qty: 1 }], 'Indomie Rebus': [{ productId: miId, qty: 1 }], 'Telur Ceplok': [{ productId: telurId, qty: 1 }] }
    for (const product of products) {
      if (recipes[product.name]) await db.products.update(product.id, { recipe: recipes[product.name] })
    }

    const transactions = []
    const expenses = []
    const expense = (daysAgo, hour, amount, category, note, fromDrawer = true) => {
      const date = new Date(now)
      date.setDate(date.getDate() - daysAgo)
      date.setHours(hour, 15, 0, 0)
      if (date.getTime() <= now) expenses.push({ createdAt: date.getTime(), amount, category, note, fromDrawer, sample: true })
    }
    for (let daysAgo = SEED_DAYS - 1; daysAgo >= 0; daysAgo--) {
      // Beberapa hari tutup (misalnya pulang kampung), supaya rapor terasa nyata.
      if ([83, 61, 40].includes(daysAgo)) continue
      // Usaha pelan-pelan tumbuh: makin baru, makin banyak pembeli.
      const growth = 0.8 + ((SEED_DAYS - daysAgo) / SEED_DAYS) * 0.35
      const count = Math.round((8 + Math.floor(random() * 10) + (daysAgo % 7 === 1 ? 6 : 0)) * growth)
      if (daysAgo % 4 === 0) expense(daysAgo, 6, 22000, 'energi', 'Gas 3 kg')
      if (daysAgo % 7 === 2) expense(daysAgo, 9, 50000, 'energi', 'Token listrik', false)
      if (daysAgo % 3 === 0) expense(daysAgo, 5, 150000 + Math.floor(random() * 15) * 10000, 'stok', 'Kulakan di pasar')
      if (daysAgo % 2 === 0) expense(daysAgo, 20, 5000, 'transport', 'Parkir dan bensin')
      if (new Date(now - daysAgo * 86_400_000).getDate() === 1) expense(daysAgo, 8, 300000, 'sewa', 'Sewa lapak', false)
      for (let n = 0; n < count; n++) {
        const date = new Date(now)
        date.setDate(date.getDate() - daysAgo)
        date.setHours(pick(HOURS), Math.floor(random() * 60), 0, 0)
        if (date.getTime() > now) continue
        const spot = spotFor(date.getHours())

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
          sample: true,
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
          ...(method === 'utang' && daysAgo >= 7 ? { settledAt: date.getTime() + 3 * 86_400_000 } : {}),
          source: random() < 0.6 ? 'suara' : 'manual',
          // Titik acak dalam radius sekitar 60 meter dari tempat mangkal.
          location: { lat: spot.lat + (random() - 0.5) * 0.001, lng: spot.lng + (random() - 0.5) * 0.001, accuracy: 15 },
        })
      }
    }
    transactions.sort((a, b) => a.createdAt - b.createdAt)
    await db.transactions.bulkAdd(transactions)
    await db.expenses.bulkAdd(expenses)
  })
}

const SAMPLE_NAMES = new Set([...SAMPLE_PRODUCTS.map((p) => p.name), 'Mi instan', 'Telur'])
const SAMPLE_CUSTOMER_KEYS = CUSTOMERS.map((c) => c.toLowerCase())

/**
 * Kapan data contoh dimuat. Data contoh lama belum punya tanda, jadi dikenali
 * dari barang contoh yang dibuat bersamaan (waktu buatnya sama persis).
 */
async function sampleSeedTime() {
  const saved = await db.settings.get('sampleSeededAt')
  if (saved?.value) return saved.value
  const counts = new Map()
  for (const p of await db.products.toArray()) {
    if (SAMPLE_NAMES.has(p.name)) counts.set(p.createdAt, (counts.get(p.createdAt) ?? 0) + 1)
  }
  let best = null
  for (const [at, n] of counts) if (n >= 8 && (best === null || n > counts.get(best))) best = at
  return best
}

/** Berapa barang, transaksi, dan pengeluaran contoh yang masih ada. Kosong bila tidak ada. */
export async function findSampleData() {
  const seedAt = await sampleSeedTime()
  const isSampleProduct = (p) => p.sample === true || (seedAt !== null && p.createdAt === seedAt && SAMPLE_NAMES.has(p.name))
  // Contoh hanya bisa dimuat saat toko masih kosong, jadi semua catatan sebelum saat itu ikut contoh.
  const isSampleRecord = (r) => r.sample === true || (seedAt !== null && r.sample !== false && r.createdAt <= seedAt)
  const products = (await db.products.toArray()).filter(isSampleProduct)
  const transactions = (await db.transactions.toArray()).filter(isSampleRecord)
  const expenses = (await db.expenses.toArray()).filter(isSampleRecord)
  return { seedAt, products, transactions, expenses, any: products.length + transactions.length + expenses.length > 0 }
}

/**
 * Hapus hanya data contoh. Barang, transaksi, dan pengeluaran yang dicatat
 * sendiri setelah itu tetap ada.
 */
export async function removeSampleData() {
  const found = await findSampleData()
  const productIds = found.products.map((p) => p.id)
  await db.transaction('rw', db.products, db.transactions, db.stockMoves, db.expenses, db.settings, async () => {
    await db.products.bulkDelete(productIds)
    await db.transactions.bulkDelete(found.transactions.map((t) => t.id))
    await db.expenses.bulkDelete(found.expenses.map((e) => e.id))
    if (productIds.length) await db.stockMoves.where('productId').anyOf(productIds).delete()
    await db.settings.delete('sampleSeededAt')
    await db.settings.delete('spotNames')
    const contacts = (await db.settings.get('debtContacts'))?.value
    if (contacts) {
      const kept = Object.fromEntries(Object.entries(contacts).filter(([key, c]) => !(SAMPLE_CUSTOMER_KEYS.includes(key) && !c?.phone)))
      await db.settings.put({ key: 'debtContacts', value: kept })
    }
  })
  return { products: found.products.length, transactions: found.transactions.length, expenses: found.expenses.length }
}
