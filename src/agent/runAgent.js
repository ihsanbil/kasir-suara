/**
 * Putaran kerja agen AI (agent loop) dengan persetujuan manusia.
 *
 *   pengguna bicara
 *        │
 *        ▼
 *   Gemini memutuskan ──► jawaban teks ──────────────────────────► selesai
 *        │
 *        └─► minta alat
 *              ├─ alat baca  : dijalankan langsung di HP, hasilnya dikirim balik
 *              └─ alat ubah  : BERHENTI, tampilkan usulan ke pemilik
 *                               ├─ Setujui : jalankan, kirim hasil ke Gemini
 *                               └─ Tolak   : kirim "ditolak" ke Gemini
 *                               lalu Gemini melanjutkan (biasanya menutup dengan jawaban)
 *
 * Fungsi di sini tidak tahu soal tampilan. Pemanggil cukup memberi `callModel`
 * (pemanggil server) dan `getContext` (data toko + keranjang), sehingga loop ini
 * bisa diuji dengan model palsu.
 */
import { READ_TOOLS, WRITE_TOOLS } from './declarations.js'
import { runReadTool, prepareWriteTool } from './tools.js'

/** Batas putaran supaya agen tidak berputar tanpa akhir. */
export const MAX_STEPS = 6

export class AgentUnavailableError extends Error {
  constructor(message, code) {
    super(message)
    this.code = code
  }
}

const textOf = (parts) =>
  parts
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim()

const callsOf = (parts) => parts.filter((p) => p.functionCall).map((p) => p.functionCall)

const responsePart = (call, response) => ({
  functionResponse: { name: call.name, ...(call.id ? { id: call.id } : {}), response },
})

/**
 * Melanjutkan percakapan sampai agen selesai menjawab atau butuh persetujuan.
 *
 * @param {object[]} contents riwayat percakapan format Gemini
 * @param {{ callModel: Function, getContext: Function, onActivity?: Function }} deps
 * @returns {Promise<
 *   { status: 'done', text: string, contents: object[] } |
 *   { status: 'needs_approval', contents: object[], pending: object }
 * >}
 */
export async function continueAgent(contents, deps, step = 0) {
  if (step >= MAX_STEPS) {
    return { status: 'done', text: 'Maaf, permintaan ini terlalu panjang untuk saya selesaikan. Coba pecah jadi beberapa langkah.', contents }
  }

  const parts = await deps.callModel(contents)
  const history = [...contents, { role: 'model', parts: parts.length ? parts : [{ text: '' }] }]
  const calls = callsOf(parts)

  if (!calls.length) {
    return { status: 'done', text: textOf(parts) || 'Maaf, saya belum bisa menjawab itu.', contents: history }
  }

  const ctx = await deps.getContext()
  const responses = new Array(calls.length)
  const proposals = []

  calls.forEach((call, index) => {
    if (READ_TOOLS.has(call.name)) {
      deps.onActivity?.(call.name)
      responses[index] = responsePart(call, runReadTool(call.name, call.args, ctx))
    } else if (WRITE_TOOLS.has(call.name)) {
      const proposal = prepareWriteTool(call.name, call.args, ctx)
      // Usulan yang gagal disiapkan (misalnya produk tidak ada) langsung dilaporkan ke model.
      if (proposal.error) responses[index] = responsePart(call, { hasil: 'gagal', pesan: proposal.error })
      else proposals.push({ index, call, ...proposal })
    } else {
      responses[index] = responsePart(call, { hasil: 'gagal', pesan: 'Alat tidak dikenal.' })
    }
  })

  if (proposals.length) {
    return { status: 'needs_approval', contents: history, pending: { calls, responses, proposals, step } }
  }
  return continueAgent([...history, { role: 'user', parts: responses }], deps, step + 1)
}

/**
 * Menjalankan atau menolak usulan, lalu melanjutkan agen.
 * @param {boolean} approved keputusan pemilik warung
 */
export async function resolveApproval(state, approved, deps) {
  const { responses, proposals, step } = state.pending
  const filled = [...responses]
  for (const proposal of proposals) {
    let result
    if (!approved) {
      result = { hasil: 'ditolak', pesan: 'Pemilik warung tidak menyetujui aksi ini. Jangan ulangi tanpa diminta.' }
    } else {
      try {
        result = await proposal.apply()
      } catch (error) {
        result = { hasil: 'gagal', pesan: error.message }
      }
    }
    filled[proposal.index] = responsePart(proposal.call, result)
  }
  return continueAgent([...state.contents, { role: 'user', parts: filled }], deps, step + 1)
}

/** Memanggil fungsi server /api/agent. */
export function createServerModel(context) {
  return async (contents) => {
    let response
    try {
      response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents, context }),
      })
    } catch {
      throw new AgentUnavailableError('Tidak ada koneksi internet.', 'offline')
    }
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new AgentUnavailableError(data.message || 'Asisten AI sedang tidak bisa dihubungi.', data.error || 'error')
    return data.parts ?? []
  }
}
