import { useEffect, useRef } from 'react'
import { Check, MessageSquareText, X } from 'lucide-react'

/**
 * Jawaban asisten di layar Kasir: pertanyaanmu, jawabannya, dan bila ada,
 * usulan yang menunggu Simpan. Tanya jawab tambah produk menampilkan
 * jawaban cepat supaya tidak perlu mengetik.
 */
export function AssistantCard({ turn, onDecide, onDismiss, onQuick }) {
  const ref = useRef(null)
  // Jawaban baru digulir ke pandangan, terutama di HP saat bicara lewat dok bawah.
  useEffect(() => {
    if (turn) ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }, [turn])
  if (!turn) return null
  const chips = turn.step === 'more' ? ['Ya', 'Tidak'] : turn.step === 'cost' || turn.step === 'unit' ? ['Lewati', 'Batal'] : turn.step ? ['Batal'] : []
  return (
    <section ref={ref} className="panel muncul scroll-mt-24 p-4" aria-live="polite" aria-label="Jawaban asisten">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-rolling-soft text-rolling" aria-hidden="true">
          <MessageSquareText size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-struk text-kecil text-abu">"{turn.you}"</p>
          <p className="mt-1 text-sedang font-semibold">{turn.text}</p>
        </div>
        <button type="button" className="icon-btn -mt-1 -mr-1 text-abu" onClick={onDismiss} aria-label="Tutup jawaban">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      {turn.proposal && !turn.decided && (
        <div className="struk-wrap mt-3">
          <div className="struk px-4" style={{ '--gerigi': '5px' }}>
            <p className="font-semibold">{turn.proposal.title}</p>
            <ul className="mt-1 flex flex-col gap-0.5 text-kecil">
              {turn.proposal.lines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2 font-sans">
              <button type="button" className="btn btn-primary min-h-11 flex-1" onClick={() => onDecide(true)}>
                <Check size={18} aria-hidden="true" />
                Simpan
              </button>
              <button type="button" className="btn btn-quiet min-h-11 flex-1" onClick={() => onDecide(false)}>
                <X size={18} aria-hidden="true" />
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 pl-12" role="group" aria-label="Jawaban cepat">
          {chips.map((chip) => (
            <button key={chip} type="button" className="btn btn-quiet min-h-10 px-4" onClick={() => onQuick(chip)}>
              {chip}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
