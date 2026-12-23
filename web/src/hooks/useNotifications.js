import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/database.js'
import { buildNotifications, unseenCount } from '../lib/notifications.js'
import { withComputedStock } from '../lib/recipe.js'
import { groupDebts } from '../services/debts.js'
import { dueDebts } from '../lib/debtReminder.js'
import { summarize } from '../lib/report.js'
import { startOfDay } from '../lib/format.js'
import { useSettings } from './useSettings.jsx'
import { useBillClaims } from './useBillClaims.js'

const DAY = 86_400_000

/** Pengingat terkini beserta jumlah yang belum dilihat. */
export function useNotifications() {
  const { settings, update } = useSettings()
  const claims = useBillClaims()
  const data = useLiveQuery(async () => {
    const start = startOfDay(new Date()).getTime()
    const [products, recentSales, openDebts, closing, totalSales] = await Promise.all([
      db.products.toArray(),
      db.transactions.where('createdAt').aboveOrEqual(start - 14 * DAY).toArray(),
      db.transactions.where('status').equals('utang').toArray(),
      db.closings.where('createdAt').aboveOrEqual(start).count(),
      db.transactions.count(),
    ])
    return { products: withComputedStock(products), recentSales, openDebts, closedToday: closing > 0, totalSales, start }
  }, [])

  const items = useMemo(() => {
    if (!data) return []
    const today = summarize(data.recentSales.filter((t) => t.createdAt >= data.start))
    const debts = groupDebts(data.openDebts)
    return buildNotifications({
      products: data.products,
      recentSales: data.recentSales,
      debts,
      debtsDue: dueDebts(debts, settings.debtContacts ?? {}),
      claims,
      revenueToday: today.revenue,
      salesToday: today.count,
      target: Number(settings.dailyTarget) || 0,
      closedToday: data.closedToday,
      lastBackupAt: settings.lastBackupAt ?? null,
      totalSales: data.totalSales,
    })
  }, [data, claims, settings.dailyTarget, settings.lastBackupAt, settings.debtContacts])

  const seen = useMemo(() => (Array.isArray(settings.notifSeen) ? settings.notifSeen : []), [settings.notifSeen])
  return {
    items,
    unseen: unseenCount(items, seen),
    isSeen: (id) => seen.includes(id),
    // Simpan hanya id yang masih berlaku, supaya daftar tidak terus membesar.
    markAllSeen: () => update('notifSeen', items.map((n) => n.id)),
  }
}
