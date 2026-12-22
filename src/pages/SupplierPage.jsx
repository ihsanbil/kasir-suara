import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Truck, Phone, Pencil, MessageCircle, PackagePlus } from 'lucide-react'
import { displayPhone, normalizePhone } from '../lib/debtReminder.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { Field, EmptyState } from '../components/ui.jsx'

/**
 * Supplier: tempat kulakan atau sales yang mengantar barang. Cukup nama, nomor,
 * dan catatan. Supplier bisa dipilih saat mencatat stok masuk.
 */
export default function SupplierPage() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const suppliers = Array.isArray(settings.suppliers) ? settings.suppliers : []
  const [editing, setEditing] = useState(null)

  const save = async (supplier) => {
    const exists = suppliers.some((s) => s.id === supplier.id)
    await update('suppliers', exists ? suppliers.map((s) => (s.id === supplier.id ? supplier : s)) : [...suppliers, supplier])
    setEditing(null)
    toast(`Supplier ${supplier.name} tersimpan`)
  }
  const remove = async (supplier) => {
    await update('suppliers', suppliers.filter((s) => s.id !== supplier.id))
    setEditing(null)
    toast(`${supplier.name} dihapus dari daftar`)
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Supplier</h1>
          <p className="text-abu">Tempat kulakan dan sales yang mengantar barang.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden="true" />
          Tambah supplier
        </button>
      </div>

      {suppliers.length === 0 ? (
        <div className="panel mt-5">
          <EmptyState icon={Truck} title="Belum ada supplier">
            Catat grosir atau sales langgananmu supaya nomornya mudah dicari dan bisa dipilih saat stok masuk.
          </EmptyState>
        </div>
      ) : (
        <ul className="panel mt-5 divide-y divide-garis overflow-hidden">
          {suppliers.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-4 py-3">
              <span className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-terpal-soft text-tinta sm:flex" aria-hidden="true">
                <Truck size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{s.name}</span>
                <span className="flex flex-wrap items-center gap-x-3 text-kecil text-abu">
                  <span className="flex items-center gap-1">
                    <Phone size={13} aria-hidden="true" />
                    {s.phone ? displayPhone(s.phone) : 'Belum ada nomor'}
                  </span>
                  {s.note && <span className="truncate">{s.note}</span>}
                </span>
              </span>
              {s.phone && (
                <a href={`https://wa.me/${s.phone}`} target="_blank" rel="noreferrer" className="icon-btn shrink-0 text-rolling" aria-label={`Kirim WhatsApp ke ${s.name}`}>
                  <MessageCircle size={20} aria-hidden="true" />
                </a>
              )}
              <button type="button" className="icon-btn shrink-0 text-abu" onClick={() => setEditing(s)} aria-label={`Ubah ${s.name}`}>
                <Pencil size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {suppliers.length > 0 && (
        <Link to="/stok-masuk" className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-rolling">
          <PackagePlus size={18} aria-hidden="true" />
          Catat barang yang datang dari supplier
        </Link>
      )}

      <Sheet open={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Tambah supplier' : 'Ubah supplier'}>
        {editing && <SupplierForm key={editing === 'new' ? 'baru' : editing.id} supplier={editing === 'new' ? null : editing} onSave={save} onRemove={remove} />}
      </Sheet>
    </div>
  )
}

function SupplierForm({ supplier, onSave, onRemove }) {
  const [name, setName] = useState(supplier?.name ?? '')
  const [phone, setPhone] = useState(supplier?.phone ? displayPhone(supplier.phone) : '')
  const [note, setNote] = useState(supplier?.note ?? '')
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    if (!name.trim()) return setError('Nama supplier wajib diisi.')
    const normalized = phone.trim() ? normalizePhone(phone) : ''
    if (phone.trim() && !normalized) return setError('Nomor belum benar. Contoh: 0812 3456 7890.')
    onSave({ id: supplier?.id ?? `sup-${Date.now().toString(36)}`, name: name.trim(), phone: normalized, note: note.trim() })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Nama supplier">
        {(props) => <input {...props} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Grosir Makmur" autoComplete="off" />}
      </Field>
      <Field label="Nomor HP atau WhatsApp">
        {(props) => <input {...props} className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812 3456 7890" />}
      </Field>
      <Field label="Catatan" hint="Misalnya barang apa saja dan kapan biasanya datang.">
        {(props) => <input {...props} className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sembako, antar tiap Senin" />}
      </Field>
      {error && (
        <p role="alert" className="rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary min-h-12">
        Simpan
      </button>
      {supplier && (
        <button type="button" className="btn btn-ghost text-cabai" onClick={() => onRemove(supplier)}>
          Hapus supplier ini
        </button>
      )}
    </form>
  )
}
