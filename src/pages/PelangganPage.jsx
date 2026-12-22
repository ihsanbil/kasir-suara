import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Search, Users, Phone, Pencil, NotebookPen } from 'lucide-react'
import { db } from '../db/database.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { displayPhone, normalizePhone } from '../lib/debtReminder.js'
import { normalizeName } from '../lib/parser/normalize.js'
import { contactKey, updateDebtContact, removeContact } from '../services/debtContacts.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { Field, EmptyState } from '../components/ui.jsx'
import { remainingOf } from '../lib/debtPayments.js'

/**
 * Data pelanggan: nama, nomor WhatsApp, catatan, dan sisa utangnya. Nomor yang
 * diisi di sini dipakai lagi saat mencatat utang atau mengirim nota ke WhatsApp.
 */
export default function PelangganPage() {
  const { settings } = useSettings()
  const toast = useToast()
  const named = useLiveQuery(() => db.transactions.filter((t) => Boolean(t.customer?.trim())).toArray(), [], [])
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)

  const customers = useMemo(() => {
    const contacts = settings.debtContacts ?? {}
    const map = new Map()
    const ensure = (key, name) => {
      if (!map.has(key)) map.set(key, { key, name, phone: '', note: '', owed: 0, visits: 0, last: 0 })
      return map.get(key)
    }
    for (const trx of named) {
      const row = ensure(contactKey(trx.customer), trx.customer.trim())
      row.visits += 1
      row.last = Math.max(row.last, trx.createdAt)
      if (trx.status === 'utang') row.owed += remainingOf(trx)
    }
    for (const [key, contact] of Object.entries(contacts)) {
      const row = ensure(key, contact.name || key.replace(/\b\w/g, (c) => c.toUpperCase()))
      if (contact.name) row.name = contact.name
      row.phone = contact.phone ?? ''
      row.note = contact.note ?? ''
    }
    return [...map.values()].sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name, 'id'))
  }, [named, settings.debtContacts])

  const q = normalizeName(query)
  const digits = query.replace(/\D/g, '')
  const visible = q
    ? customers.filter((c) => normalizeName(c.name).includes(q) || (digits.length > 2 && displayPhone(c.phone).replace(/\D/g, '').includes(digits)))
    : customers

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Pelanggan</h1>
          <p className="text-abu">Nomor WhatsApp di sini dipakai untuk nota dan tagihan utang.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden="true" />
          Tambah pelanggan
        </button>
      </div>

      {customers.length > 0 && (
        <div className="relative mt-5">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-abu" aria-hidden="true" />
          <input type="search" className="input pl-10" placeholder="Cari nama atau nomor" aria-label="Cari pelanggan" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}

      {customers.length === 0 ? (
        <div className="panel mt-5">
          <EmptyState icon={Users} title="Belum ada pelanggan">
            Pelanggan tercatat sendiri saat kamu mencatat utang atau mengirim nota ke WhatsApp. Bisa juga ditambah di sini.
          </EmptyState>
        </div>
      ) : (
        <ul className="panel mt-4 divide-y divide-garis overflow-hidden">
          {visible.map((c) => (
            <li key={c.key} className="flex items-center gap-3 px-4 py-3">
              <span className="hidden size-11 shrink-0 items-center justify-center rounded-full bg-rolling-soft font-bold text-rolling sm:flex" aria-hidden="true">
                {c.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="flex flex-wrap items-center gap-x-3 text-kecil text-abu">
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <Phone size={13} aria-hidden="true" />
                    {c.phone ? displayPhone(c.phone) : 'Belum ada nomor'}
                  </span>
                  {c.visits > 0 && <span>{formatNumber(c.visits)} transaksi</span>}
                  {c.note && <span className="truncate">{c.note}</span>}
                </span>
                {c.owed > 0 && (
                  <Link to="/utang" className="mt-1 inline-flex items-center gap-1 rounded-full bg-cabai-soft px-3 py-1 text-kecil font-semibold text-cabai sm:hidden">
                    <NotebookPen size={14} aria-hidden="true" />
                    Utang {rupiah(c.owed)}
                  </Link>
                )}
              </span>
              {c.owed > 0 && (
                <Link to="/utang" className="hidden shrink-0 sm:flex items-center gap-1 rounded-full bg-cabai-soft px-3 py-1 text-kecil font-semibold text-cabai">
                  <NotebookPen size={14} aria-hidden="true" />
                  {rupiah(c.owed)}
                </Link>
              )}
              <button type="button" className="icon-btn shrink-0 text-abu" onClick={() => setEditing(c)} aria-label={`Ubah ${c.name}`}>
                <Pencil size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
          {visible.length === 0 && <li className="px-4 py-6 text-center text-abu">Tidak ada pelanggan yang cocok.</li>}
        </ul>
      )}

      <CustomerSheet
        customer={editing}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          setEditing(null)
          toast(message)
        }}
      />
    </div>
  )
}

function CustomerSheet({ customer, onClose, onSaved }) {
  const isNew = customer === 'new'
  const open = Boolean(customer)
  return (
    <Sheet open={open} onClose={onClose} title={isNew ? 'Tambah pelanggan' : 'Ubah pelanggan'}>
      {open && <CustomerForm key={isNew ? 'baru' : customer.key} customer={isNew ? null : customer} onSaved={onSaved} />}
    </Sheet>
  )
}

function CustomerForm({ customer, onSaved }) {
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ? displayPhone(customer.phone) : '')
  const [note, setNote] = useState(customer?.note ?? '')
  const [error, setError] = useState('')
  const hasHistory = (customer?.visits ?? 0) > 0

  const save = async (e) => {
    e.preventDefault()
    const clean = name.trim()
    if (!clean) return setError('Nama pelanggan wajib diisi.')
    if (phone.trim() && !normalizePhone(phone)) return setError('Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.')
    // Nama dari riwayat transaksi tidak diubah, supaya utangnya tetap terhubung.
    const key = customer?.key ?? contactKey(clean)
    await updateDebtContact(key, { name: hasHistory ? customer.name : clean, phone, note })
    onSaved(`Data ${clean} tersimpan`)
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <Field label="Nama" hint={hasHistory ? 'Nama mengikuti catatan transaksi, supaya utangnya tetap terhubung.' : undefined}>
        {(props) => <input {...props} className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={hasHistory} placeholder="Bu Sri" autoComplete="off" />}
      </Field>
      <Field label="Nomor WhatsApp">
        {(props) => <input {...props} className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812 3456 7890" />}
      </Field>
      <Field label="Catatan" hint="Misalnya alamat atau langganan apa.">
        {(props) => <input {...props} className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Rumah cat hijau, langganan gas" />}
      </Field>
      {error && (
        <p role="alert" className="rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary min-h-12">
        Simpan
      </button>
      {customer && !hasHistory && (
        <button
          type="button"
          className="btn btn-ghost text-cabai"
          onClick={async () => {
            await removeContact(customer.key)
            onSaved(`${customer.name} dihapus dari daftar`)
          }}
        >
          Hapus pelanggan ini
        </button>
      )}
    </form>
  )
}
