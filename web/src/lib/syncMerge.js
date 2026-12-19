/**
 * Menggabungkan data dua perangkat (HP ini dan salinan di akun) tanpa saling
 * menimpa. Dipakai saat sinkron, sehingga HP pemilik dan HP kasir yang
 * dipakai bersamaan sama-sama tersimpan.
 *
 * Aturan singkatnya:
 * - Catatan dikenali dari waktu dibuat dan isinya, karena dua HP bisa memberi
 *   nomor urut (id) yang sama untuk catatan berbeda.
 * - Transaksi yang ada di salah satu sisi dipakai semua. Kalau ada di kedua
 *   sisi, yang statusnya lebih maju menang (batal > lunas > belum lunas).
 *   Cicilan utang dari kedua sisi digabung.
 * - Stok produk = stok di HP ini + gerakan stok yang hanya ada di sisi lain.
 * - Data produk (nama, harga) mengikuti suntingan terakhir (editedAt).
 * - Pengaturan mengikuti yang terakhir diubah (updatedAt); daftar pelanggan
 *   dan supplier digabung.
 * - Catatan yang sudah dihapus (tercatat di "tombstones") tidak hidup lagi.
 */

import { mergePayments, paymentsOf, withPayments } from './debtPayments.js'

export const SYNC_TABLES = ['products', 'transactions', 'stockMoves', 'settings', 'expenses', 'closings']
export const TOMBSTONE_KEY = 'tombstones'

/** Kunci isi tiap jenis catatan. */
export const recordKey = {
  products: (p) => `p|${p.createdAt ?? ''}|${p.id}`,
  transactions: (t) => `t|${t.createdAt}|${t.total}`,
  stockMoves: (m) => `m|${m.createdAt}|${m.delta}|${m.reason}`,
  expenses: (e) => `e|${e.createdAt}|${e.amount}`,
  closings: (c) => `c|${c.createdAt}`,
}

const progress = (t) => (t.status === 'batal' ? 3 : t.settledAt || (t.method === 'utang' && t.status === 'lunas') ? 2 : 1)

function tombstonesOf(settingsRows) {
  const row = settingsRows.find((r) => r.key === TOMBSTONE_KEY)
  return row && row.value && typeof row.value === 'object' ? row.value : {}
}

/**
 * Menggabungkan dua daftar tombstone. Nilai positif = waktu dihapus, nilai
 * negatif = waktu dibuat lagi (misalnya dari file cadangan). Yang terbaru menang.
 */
export function mergeTombstones(a = {}, b = {}) {
  const out = { ...a }
  for (const [key, at] of Object.entries(b)) if (Math.abs(at) > Math.abs(out[key] ?? 0)) out[key] = at
  return out
}

/** Nomor urut baru yang belum dipakai. */
function idAllocator(rows) {
  let next = rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1
  const used = new Set(rows.map((r) => r.id))
  return (preferred) => {
    if (preferred != null && !used.has(preferred)) {
      used.add(preferred)
      next = Math.max(next, Number(preferred) + 1)
      return preferred
    }
    while (used.has(next)) next += 1
    used.add(next)
    return next++
  }
}

function mergeSettingValue(key, local, remote) {
  if (key === TOMBSTONE_KEY) return mergeTombstones(local, remote)
  if (key === 'debtContacts' && isPlainObject(local) && isPlainObject(remote)) {
    const out = { ...local }
    for (const [k, v] of Object.entries(remote)) out[k] = { ...(v ?? {}), ...(local[k] ?? {}) }
    return out
  }
  if (key === 'suppliers' && Array.isArray(local) && Array.isArray(remote)) {
    const ids = new Set(local.map((s) => s.id))
    return [...local, ...remote.filter((s) => !ids.has(s.id))]
  }
  if (key === 'notifSeen' && Array.isArray(local) && Array.isArray(remote)) return [...new Set([...local, ...remote])]
  return undefined
}
const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v)

/**
 * @param {Record<string, object[]>} local  isi tabel di HP ini
 * @param {Record<string, object[]>} remote isi tabel di salinan akun
 * @returns {{ data: Record<string, object[]>, changedLocal: boolean, changedRemote: boolean }}
 */
export function mergeStores(local, remote) {
  const L = Object.fromEntries(SYNC_TABLES.map((t) => [t, Array.isArray(local?.[t]) ? local[t] : []]))
  const R = Object.fromEntries(SYNC_TABLES.map((t) => [t, Array.isArray(remote?.[t]) ? remote[t] : []]))
  const tombstones = mergeTombstones(tombstonesOf(L.settings), tombstonesOf(R.settings))
  const dead = (key) => (tombstones[key] ?? 0) > 0

  // --- produk: cocokkan, tetapkan id, dan catat pemetaan id dari sisi akun ---
  const products = []
  const productIds = idAllocator(L.products)
  const remap = new Map() // id produk di sisi akun -> id di hasil gabungan
  const localByKey = new Map(L.products.map((p) => [recordKey.products(p), p]))
  const localById = new Map(L.products.map((p) => [p.id, p]))
  for (const p of L.products) if (!dead(recordKey.products(p))) products.push({ ...p })
  const merged = new Map(products.map((p) => [p.id, p]))
  for (const rp of R.products) {
    const key = recordKey.products(rp)
    if (dead(key)) continue
    const same = localByKey.get(key)
    if (same) {
      remap.set(rp.id, same.id)
      const target = merged.get(same.id)
      // Suntingan nama, harga, satuan mengikuti yang terakhir disunting.
      if (target && (rp.editedAt ?? 0) > (same.editedAt ?? 0)) {
        const { id: _ignored, stock: _stock, ...fields } = rp
        Object.assign(target, fields, { id: same.id, stock: target.stock })
      }
      continue
    }
    const id = productIds(rp.id)
    remap.set(rp.id, id)
    const copy = { ...rp, id }
    products.push(copy)
    merged.set(id, copy)
  }
  const mapProduct = (id) => (id == null ? id : remap.get(id) ?? id)

  // --- gerakan stok: yang hanya ada di akun ditambahkan, dan stoknya ikut ---
  const moveKeys = new Set(L.stockMoves.map(recordKey.stockMoves))
  const stockMoves = L.stockMoves.filter((m) => !dead(recordKey.stockMoves(m))).map((m) => ({ ...m }))
  const moveIds = idAllocator(stockMoves)
  for (const rm of R.stockMoves) {
    const key = recordKey.stockMoves(rm)
    if (moveKeys.has(key) || dead(key)) continue
    moveKeys.add(key)
    const productId = mapProduct(rm.productId)
    stockMoves.push({ ...rm, id: moveIds(null), productId })
    // Produk yang baru datang dari akun sudah membawa stoknya sendiri.
    const product = merged.get(productId)
    if (product && localById.has(productId)) product.stock = (Number(product.stock) || 0) + (Number(rm.delta) || 0)
  }

  // --- transaksi ---
  const txByKey = new Map()
  const transactions = []
  for (const t of L.transactions) {
    const key = recordKey.transactions(t)
    if (dead(key)) continue
    const copy = { ...t }
    txByKey.set(key, copy)
    transactions.push(copy)
  }
  const txIds = idAllocator(transactions)
  for (const rt of R.transactions) {
    const key = recordKey.transactions(rt)
    if (dead(key)) continue
    const mine = txByKey.get(key)
    const items = (rt.items ?? []).map((i) => ({ ...i, productId: mapProduct(i.productId) }))
    if (mine) {
      const localPayments = paymentsOf(mine)
      const remotePayments = paymentsOf(rt)
      if (progress(rt) > progress(mine)) Object.assign(mine, { ...rt, id: mine.id, items })
      // Cicilan dari dua HP digabung, lalu status dihitung ulang dari pembayarannya.
      if ((localPayments.length || remotePayments.length) && mine.status !== 'batal' && mine.method === 'utang') {
        const merged = mergePayments(localPayments, remotePayments)
        Object.assign(mine, withPayments(mine, merged))
      }
      continue
    }
    const copy = { ...rt, id: txIds(rt.id), items }
    txByKey.set(key, copy)
    transactions.push(copy)
  }

  // --- pengeluaran dan tutup kasir: gabungan biasa ---
  const union = (table) => {
    const rows = L[table].filter((r) => !dead(recordKey[table](r))).map((r) => ({ ...r }))
    const keys = new Set(rows.map(recordKey[table]))
    const ids = idAllocator(rows)
    for (const r of R[table]) {
      const key = recordKey[table](r)
      if (keys.has(key) || dead(key)) continue
      keys.add(key)
      rows.push({ ...r, id: ids(r.id) })
    }
    return rows
  }
  const expenses = union('expenses')
  const closings = union('closings')

  // --- pengaturan: yang terakhir diubah menang; beberapa digabung ---
  const settings = new Map(L.settings.map((s) => [s.key, { ...s }]))
  for (const rs of R.settings) {
    const ls = settings.get(rs.key)
    const deletedAt = Math.max(0, tombstones[`s|${rs.key}`] ?? 0)
    if (!ls) {
      if ((rs.updatedAt ?? 0) > deletedAt) settings.set(rs.key, { ...rs })
      continue
    }
    const combined = mergeSettingValue(rs.key, ls.value, rs.value)
    if (combined !== undefined) ls.value = combined
    else if ((rs.updatedAt ?? 0) > (ls.updatedAt ?? 0)) settings.set(rs.key, { ...rs })
  }
  for (const [key, row] of settings) {
    const deletedAt = tombstones[`s|${key}`] ?? 0
    if (deletedAt > 0 && (row.updatedAt ?? 0) <= deletedAt) settings.delete(key)
  }
  if (Object.keys(tombstones).length) {
    const row = settings.get(TOMBSTONE_KEY) ?? { key: TOMBSTONE_KEY }
    settings.set(TOMBSTONE_KEY, { ...row, value: tombstones, updatedAt: Math.max(row.updatedAt ?? 0, ...Object.values(tombstones).map(Math.abs)) })
  }

  const data = { products, transactions, stockMoves, settings: [...settings.values()], expenses, closings }
  return {
    data,
    changedLocal: !sameStore(data, L),
    changedRemote: !sameStore(data, R),
  }
}

/** Sama isinya, tanpa peduli urutan baris. */
export function sameStore(a, b) {
  for (const table of SYNC_TABLES) {
    const left = canonical(a[table] ?? [], table)
    const right = canonical(b[table] ?? [], table)
    if (left !== right) return false
  }
  return true
}

function canonical(rows, table) {
  const sorted = [...rows].sort((x, y) => (table === 'settings' ? String(x.key).localeCompare(String(y.key)) : (x.id ?? 0) - (y.id ?? 0)))
  return JSON.stringify(sorted, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => p.localeCompare(q))) : v))
}
