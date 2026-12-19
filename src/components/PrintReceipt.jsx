import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, Bluetooth, Share2 } from 'lucide-react'
import { buildReceiptLines } from '../lib/receiptText.js'
import { encodeReceipt } from '../lib/escpos.js'
import { bluetoothSupported, printBytes, printerErrorMessage, connectedPrinterName } from '../services/printer.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { receiptMessage, shareText } from '../lib/share.js'

/**
 * Tombol cetak dan kirim struk. Ada tiga jalan:
 * 1. "Cetak": dialog cetak bawaan browser. Bisa ke printer biasa, simpan PDF,
 *    atau printer termal lewat aplikasi seperti RawBT di Android.
 * 2. "Printer Bluetooth": langsung ke printer termal lewat Web Bluetooth.
 * 3. "Kirim ke WhatsApp": struk digital untuk pembeli, tanpa kertas.
 */
export function PrintReceipt({ transaction, compact = false }) {
  const { settings } = useSettings()
  const toast = useToast()
  const [printing, setPrinting] = useState(false)
  const [busy, setBusy] = useState(false)
  const paperWidth = Number(settings.paperWidth) || 58
  const lines = buildReceiptLines(transaction, { storeName: settings.storeName, paperWidth })

  const printWithBrowser = () => {
    setPrinting(true)
    // Tunggu area cetak dirender dulu, baru buka dialog cetak.
    requestAnimationFrame(() => {
      const done = () => {
        setPrinting(false)
        window.removeEventListener('afterprint', done)
      }
      window.addEventListener('afterprint', done)
      window.print()
    })
  }

  const printWithBluetooth = async () => {
    setBusy(true)
    try {
      await printBytes(encodeReceipt(lines))
      toast(`Struk dicetak di ${connectedPrinterName() ?? 'printer Bluetooth'}`)
    } catch (error) {
      const message = printerErrorMessage(error)
      if (message) toast(message, { tone: 'error', duration: 6000 })
    } finally {
      setBusy(false)
    }
  }

  const size = compact ? 'min-h-10 px-3 text-kecil' : ''
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`btn btn-quiet ${size}`} onClick={printWithBrowser}>
          <Printer size={18} aria-hidden="true" />
          Cetak struk
        </button>
        <button
          type="button"
          className={`btn btn-quiet ${size}`}
          onClick={() => shareText(receiptMessage(lines), `Struk ${settings.storeName}`)}
        >
          <Share2 size={18} aria-hidden="true" />
          Kirim ke WhatsApp
        </button>
        {bluetoothSupported() && (
          <button type="button" className={`btn btn-quiet ${size}`} onClick={printWithBluetooth} disabled={busy}>
            <Bluetooth size={18} aria-hidden="true" />
            {busy ? 'Mencetak' : 'Printer Bluetooth'}
          </button>
        )}
      </div>
      {printing &&
        createPortal(
          <div className="print-area" style={{ '--paper': `${paperWidth}mm` }}>
            <style>{`@page { size: ${paperWidth}mm auto; margin: 0; }`}</style>
            <pre>
              {lines.map((line, i) => (
                <span key={i} className={line.style ? 'print-strong' : undefined}>
                  {line.text}
                  {'\n'}
                </span>
              ))}
            </pre>
          </div>,
          document.body,
        )}
    </>
  )
}
