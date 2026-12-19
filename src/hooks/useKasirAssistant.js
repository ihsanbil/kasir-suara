import { useCallback, useRef, useState } from 'react'
import { answerQuestion } from '../lib/assistant.js'
import { describeDraft, isAddProductIntent, startFlow, stepFlow } from '../lib/productFlow.js'
import { isExpenseCommand, parseExpense, EXPENSE_CATEGORIES } from '../lib/expense.js'
import { createProduct } from '../services/products.js'
import { addExpense } from '../services/expenses.js'
import { loadStoreData } from '../asisten/actions.js'
import { rupiah } from '../lib/format.js'
import { speak, speakAsync } from './speak.js'

/**
 * Asisten yang tinggal di layar Kasir. Pertanyaan ("omzet hari ini berapa"),
 * tambah produk lewat tanya jawab, dan catat pengeluaran dijawab di tempat,
 * tanpa pindah halaman. Perubahan data tampil sebagai usulan dan baru
 * dijalankan setelah pemilik menekan Simpan.
 *
 * `listen` dipanggil untuk membuka mikrofon lagi saat tanya jawab berlanjut
 * dan jawaban sebelumnya diucapkan.
 */
// Pertanyaan soal uang dan laporan hanya dijawab untuk pemilik.
const OWNER_TOOLS = new Set(['laba', 'omzet', 'terlaris', 'jamRamai'])
const OWNER_ONLY = 'Itu hanya untuk pemilik. Minta pemilik membuka lewat menu Pemilik dengan PIN.'

export function useKasirAssistant({ speakReplies = true, listen, isOwner = true } = {}) {
  const [turn, setTurn] = useState(null)
  const flowRef = useRef(null)
  const byVoice = useRef(false)
  const listenRef = useRef(listen)
  listenRef.current = listen

  const say = (text, speech) => {
    if (speakReplies) speak(speech ?? text)
  }

  /** Apakah teks ini untuk asisten, bukan pesanan untuk struk. */
  const wants = useCallback((text) => Boolean(flowRef.current) || isAddProductIntent(text) || isExpenseCommand(text), [])

  const runFlow = async (text) => {
    const { products } = await loadStoreData()
    const result = flowRef.current ? stepFlow(flowRef.current, text, products) : startFlow()
    flowRef.current = result.state
    if (result.finished?.length) {
      const drafts = result.finished
      setTurn({
        you: text,
        text: result.text,
        step: null,
        proposal: {
          title: drafts.length === 1 ? `Tambah produk ${drafts[0].name}` : `Tambah ${drafts.length} produk baru`,
          lines: drafts.map(describeDraft),
          apply: async () => {
            for (const d of drafts) await createProduct({ ...d, minStock: 0, aliases: [] })
          },
          done: 'Produk baru sudah masuk daftar.',
        },
      })
      say(result.text)
      return
    }
    setTurn({ you: text, text: result.text, step: result.state?.step ?? null, proposal: null })
    if (!speakReplies) return
    await speakAsync(result.text)
    if (byVoice.current && flowRef.current) listenRef.current?.()
  }

  const expense = (text) => {
    const parsed = parseExpense(text)
    if (!parsed.amount) {
      const reply = 'Berapa nominal pengeluarannya? Coba sebut lagi, misalnya "keluar beli gas dua puluh dua ribu".'
      setTurn({ you: text, text: reply, step: null, proposal: null })
      say(reply)
      return
    }
    const label = EXPENSE_CATEGORIES[parsed.category]?.label ?? 'Lainnya'
    const reply = `Catat pengeluaran ${rupiah(parsed.amount)}?`
    setTurn({
      you: text,
      text: reply,
      step: null,
      proposal: {
        title: `Pengeluaran ${rupiah(parsed.amount)}`,
        lines: [parsed.note || label, `Kategori: ${label}`, 'Diambil dari laci kasir'],
        apply: () => addExpense({ amount: parsed.amount, category: parsed.category, note: parsed.note, fromDrawer: true }),
        done: 'Pengeluaran sudah dicatat di Buku kas.',
      },
    })
    say(reply)
  }

  /** Menjawab teks. Mengembalikan false bila teks bukan untuk asisten (biar diurus kasir). */
  const ask = useCallback(
    async (text, { voice = false, fallback = false } = {}) => {
      if (!text?.trim()) return false
      byVoice.current = voice
      const changesData = flowRef.current || isAddProductIntent(text) || isExpenseCommand(text)
      if (changesData && !isOwner) {
        flowRef.current = null
        setTurn({ you: text, text: 'Menambah produk dan mencatat pengeluaran perlu PIN pemilik. Buka lewat menu Pemilik.', step: null, proposal: null })
        say('Menambah produk dan mencatat pengeluaran perlu PIN pemilik.')
        return true
      }
      if (flowRef.current || isAddProductIntent(text)) {
        await runFlow(text)
        return true
      }
      if (isExpenseCommand(text)) {
        expense(text)
        return true
      }
      const answer = answerQuestion(text, await loadStoreData())
      if (answer && !isOwner && OWNER_TOOLS.has(answer.tool)) {
        setTurn({ you: text, text: OWNER_ONLY, step: null, proposal: null })
        say(OWNER_ONLY)
        return true
      }
      if (answer) {
        setTurn({ you: text, text: answer.text, step: null, proposal: null })
        say(answer.text, answer.speech)
        return true
      }
      if (!fallback) return false
      const reply = 'Maaf, saya belum paham. Sebut nama barang dan jumlahnya, atau tanya soal omzet, stok, dan utang.'
      setTurn({ you: text, text: reply, step: null, proposal: null })
      say(reply)
      return true
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [speakReplies, isOwner],
  )

  const decide = useCallback(
    async (approved) => {
      const proposal = turn?.proposal
      if (!proposal || turn.decided) return
      if (!approved) {
        setTurn({ ...turn, decided: 'tolak', text: 'Baik, tidak jadi. Tidak ada yang diubah.' })
        return
      }
      try {
        await proposal.apply()
        setTurn({ ...turn, decided: 'setuju', text: proposal.done })
        say(proposal.done)
      } catch (error) {
        setTurn({ ...turn, text: `Gagal disimpan: ${error.message}` })
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [turn, speakReplies],
  )

  const dismiss = useCallback(() => {
    flowRef.current = null
    setTurn(null)
  }, [])

  return { turn, ask, wants, decide, dismiss }
}
