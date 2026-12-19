import { useState } from 'react'
import { Send, Users } from 'lucide-react'
import { Field } from './ui.jsx'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { displayPhone, normalizePhone, whatsappTo } from '../lib/debtReminder.js'
import { contactKey, updateDebtContact } from '../services/debtContacts.js'
import { shareText } from '../lib/share.js'

/**
 * Kirim nota ke WhatsApp pembeli: kasir mengetik nomor pembeli, lalu WhatsApp
 * terbuka langsung ke nomor itu dengan nota yang sudah terisi. Pembeli yang
 * namanya tercatat dan pernah memberi nomor tidak perlu diketik ulang.
 */
export function SendReceiptWa({ transaction, text, needsQris = false, onDone }) {
  const { settings } = useSettings()
  const toast = useToast()
  const key = contactKey(transaction.customer)
  const saved = key ? settings.debtContacts?.[key]?.phone : ''
  const [phone, setPhone] = useState(displayPhone(saved))
  const number = normalizePhone(phone)
  const invalid = phone.trim() !== '' && !number

  const send = async (e) => {
    e.preventDefault()
    if (!number) return
    window.open(whatsappTo(number, text), '_blank', 'noopener')
    if (key && number !== saved) await updateDebtContact(key, { phone: number })
    toast('WhatsApp pembeli dibuka, tinggal tekan Kirim')
    onDone?.()
  }

  const pickContact = async () => {
    const result = await shareText(text, `Struk ${settings.storeName}`)
    if (result !== 'cancelled') onDone?.()
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={send}>
      <Field
        label="Nomor WhatsApp pembeli"
        hint={invalid ? 'Nomor belum lengkap. Contoh: 0812 3456 7890.' : 'Nota langsung terbuka di WhatsApp nomor ini.'}
      >
        {(props) => (
          <input
            {...props}
            className="input text-lg"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            autoFocus
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812 3456 7890"
            aria-invalid={invalid}
          />
        )}
      </Field>
      {transaction.status === 'utang' && (
        <p className="text-kecil text-abu">
          {needsQris
            ? 'Nota utang ini membawa tautan rincian utang. Pasang QRIS toko di Pengaturan supaya pembeli juga bisa langsung bayar dari tautan itu.'
            : 'Nota utang ini membawa tautan bayar QRIS dengan nominal yang sudah terisi.'}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={!number}>
        <Send size={18} aria-hidden="true" />
        Buka WhatsApp
      </button>
      <button type="button" className="btn btn-quiet w-full" onClick={pickContact}>
        <Users size={18} aria-hidden="true" />
        Pilih dari kontak saja
      </button>
    </form>
  )
}
