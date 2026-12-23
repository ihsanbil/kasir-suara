import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, Bluetooth, Share2, QrCode } from 'lucide-react'
import { Sheet } from './Sheet.jsx'
import { ReceiptQr } from './ReceiptQr.jsx'
import { SendReceiptWa } from './SendReceiptWa.jsx'
import { buildReceiptLines } from '../lib/receiptText.js'
import { encodeReceipt } from '../lib/escpos.js'
import { bluetoothSupported, printBytes, printerErrorMessage, connectedPrinterName } from '../services/printer.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { receiptMessage } from '../lib/share.js'
import { receiptWithPayment } from '../lib/billing.js'
import { publicOrigin } from '../lib/publicOrigin.js'

/**
 * Tombol cetak dan kirim struk. Ada tiga jalan:
 * 1. "Cetak": dialog cetak bawaan browser. Bisa ke printer biasa, simpan PDF,
 *    atau printer termal lewat aplikasi seperti RawBT di Android.
 * 2. "Printer Bluetooth": langsung ke printer termal lewat Web Bluetooth.
 * 3. "Kirim ke WhatsApp": struk digital untuk pembeli, tanpa kertas.
 * 4. "Struk QR": pembeli memindai kode QR dan struk terbuka di HP-nya.
 */
export function PrintReceipt({ transaction, compact = false }) {
  const { settings } = useSettings()
  const toast = useToast()
  const [printing, setPrinting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [waOpen, setWaOpen] = useState(false)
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
        <button type="button" className={`btn btn-quiet ${size}`} onClick={() => setQrOpen(true)}>
          <QrCode size={18} aria-hidden="true" />
          Struk QR
        </button>
        <button
          type="button"
          className={`btn btn-quiet ${size}`}
          onClick={() => setWaOpen(true)}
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
      <Sheet
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Struk lewat kode QR"
        description={`Total ${new Intl.NumberFormat('id-ID').format(transaction.total)} rupiah`}
      >
        {qrOpen && <ReceiptQr transaction={transaction} storeName={settings.storeName} />}
      </Sheet>
      <Sheet
        open={waOpen}
        onClose={() => setWaOpen(false)}
        title="Kirim nota ke WhatsApp"
        description={`Total ${new Intl.NumberFormat('id-ID').format(transaction.total)} rupiah`}
      >
        {waOpen && <SendReceiptWa transaction={transaction} text={receiptWithPayment({
              text: receiptMessage(lines),
              transaction,
              storeName: settings.storeName,
              qris: settings.qrisPayload || '',
              origin: publicOrigin(),
            })}
            needsQris={transaction.status === 'utang' && !settings.qrisPayload} onDone={() => setWaOpen(false)} />}
      </Sheet>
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
