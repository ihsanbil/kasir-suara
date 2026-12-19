/**
 * Fungsi server (Vercel Function) yang meneruskan percakapan ke Gemini.
 *
 * Kenapa lewat server? Supaya API key Gemini tidak pernah sampai ke browser
 * dan tidak tertulis di repo publik. Key disimpan sebagai environment variable
 * GEMINI_API_KEY di Vercel.
 *
 * Server ini sengaja "tipis": tidak menyimpan data toko. Data tetap di HP
 * pemilik. Server hanya menerima percakapan, menambahkan instruksi sistem dan
 * daftar alat, lalu mengembalikan jawaban atau permintaan alat dari Gemini.
 */
import { FUNCTION_DECLARATIONS, systemPrompt } from '../src/agent/declarations.js'

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
/** Model dicoba berurutan. Model kedua dipakai bila model pertama penuh (kuota habis) atau tidak tersedia. */
const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite,gemini-2.5-flash-lite')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)

const MAX_TURNS = 40
const MAX_BODY_CHARS = 60_000
const RATE_LIMIT = 20 // permintaan per menit per alamat IP
const hits = new Map()

/** Pembatas sederhana supaya kuota gratis tidak dihabiskan orang lain. Berlaku per instance server. */
function rateLimited(ip, now = Date.now()) {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000)
  recent.push(now)
  hits.set(ip, recent)
  return recent.length > RATE_LIMIT
}

/** Memeriksa bentuk percakapan dari browser sebelum diteruskan. */
export function validateContents(contents) {
  if (!Array.isArray(contents) || contents.length === 0) return 'Percakapan kosong.'
  if (contents.length > MAX_TURNS) return 'Percakapan terlalu panjang. Mulai percakapan baru.'
  for (const turn of contents) {
    if (!turn || !['user', 'model'].includes(turn.role) || !Array.isArray(turn.parts) || !turn.parts.length) {
      return 'Format percakapan tidak dikenali.'
    }
  }
  if (JSON.stringify(contents).length > MAX_BODY_CHARS) return 'Percakapan terlalu panjang. Mulai percakapan baru.'
  return null
}

const clean = (value, fallback, max = 80) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const key = process.env.GEMINI_API_KEY
  if (!key) return res.status(503).json({ error: 'not_configured', message: 'Asisten AI belum diaktifkan di server.' })

  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'tanpa-ip'
  if (rateLimited(ip)) return res.status(429).json({ error: 'rate_limited', message: 'Terlalu banyak permintaan. Tunggu sebentar.' })

  const { contents, context = {} } = req.body ?? {}
  const invalid = validateContents(contents)
  if (invalid) return res.status(400).json({ error: 'bad_request', message: invalid })

  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt({ storeName: clean(context.storeName, 'Warung'), today: clean(context.today, 'hari ini') }) }],
    },
    contents,
    tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
  }

  let lastStatus = 502
  for (const model of MODELS) {
    try {
      const response = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
      })
      if (response.status === 404 || response.status === 429 || response.status >= 500) {
        lastStatus = response.status
        continue // coba model berikutnya
      }
      const data = await response.json()
      if (!response.ok) {
        return res.status(502).json({ error: 'upstream', message: 'Gemini menolak permintaan ini.' })
      }
      const parts = data.candidates?.[0]?.content?.parts ?? []
      return res.status(200).json({ model, parts })
    } catch {
      lastStatus = 502
    }
  }

  const message =
    lastStatus === 429 ? 'Kuota gratis Gemini sedang habis. Coba lagi nanti.' : 'Gemini sedang tidak bisa dihubungi.'
  return res.status(lastStatus === 429 ? 429 : 502).json({ error: 'unavailable', message })
}
