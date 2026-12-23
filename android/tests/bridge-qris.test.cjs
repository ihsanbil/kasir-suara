// Uji alur QRIS di bridge.js: menunggu (cincin + "Sudah dibayar") -> notifikasi
// cocok -> centang di tempat QR -> lembar QR ditutup -> transaksi tersimpan tanpa
// hitung mundur -> layar "Transaksi tersimpan" diberi keterangan QRIS dan tautan
// Batalkan -> kalimat Suara Wara dibacakan PALING AKHIR, bacaan "Total" dilewati.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { JSDOM } = require('jsdom')

const BRIDGE = fs.readFileSync(path.join(__dirname, '..', 'src-tauri', 'bridge.js'), 'utf8')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const windows = []
afterEach(() => {
  while (windows.length) windows.pop().close()
})

function setup() {
  // Struktur sama dengan QrisPay setelah web-patches/02.
  const html =
    '<!doctype html><body><nav aria-label="Menu utama"></nav><form id="f"><div class="wara-qris" id="kartu"><span class="wara-qr"><img alt="Kode QRIS Rp1" src="x"></span>' +
    '<div class="wara-qr-status"><span class="wara-tunggu">Menunggu pembayaran</span></div></div>' +
    '<button type="submit">Simpan transaksi</button><dialog id="d"><button aria-label="Tutup" type="button">x</button>' +
    '<div class="wara-qris"><span class="wara-qr"><img alt="Kode QRIS Rp1" src="x"></span></div></dialog></form>' +
    '<dialog id="saved"><div><h2>Transaksi tersimpan</h2><p>Stok sudah dikurangi otomatis.</p><div><button type="button" id="baru">Transaksi baru</button></div></div></dialog></body>'
  const dom = new JSDOM(html, { url: 'https://tauri.localhost/', runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  windows.push(w)
  w.URL.revokeObjectURL = () => {}
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.closest('dialog:not([open])') ? null : this.parentNode } })
  const calls = []
  const ctx = { channel: null, calls, w, submitted: 0, voided: [] }
  w.__TAURI_INTERNALS__ = {
    invoke: (cmd, args) => {
      calls.push({ cmd: cmd.split('|')[1], args })
      if (cmd.endsWith('|watch')) ctx.channel = args.channel
      if (cmd.endsWith('|access')) return Promise.resolve({ microphone: 'granted', camera: 'granted', location: 'granted', payments: 'granted' })
      if (cmd.endsWith('|notifstatus')) return Promise.resolve({ granted: true })
      return Promise.resolve({})
    },
  }
  w.__TAURI__ = { core: { Channel: class {} } }
  w.eval(BRIDGE)
  const d = w.document.getElementById('d')
  d.showModal()
  w.document.querySelector('[aria-label=Tutup]').addEventListener('click', () => d.close())
  const saved = w.document.getElementById('saved')
  w.document.getElementById('baru').addEventListener('click', () => saved.close())
  // Halaman Wara: simpan, buka "Transaksi tersimpan", lalu membacakan total.
  w.document.getElementById('f').addEventListener('submit', (e) => {
    e.preventDefault()
    ctx.submitted++
    ctx.okAtSubmit = w.document.getElementById('kartu').getAttribute('data-wara-qris')
    w.__WARA_APP__.lastSale = { id: 42, total: 1, method: 'qris' }
    w.__WARA_APP__.voidTransaction = (id) => { ctx.voided.push(id); return Promise.resolve() }
    saved.showModal()
    w.speechSynthesis.cancel()
    w.speechSynthesis.speak(new w.SpeechSynthesisUtterance('Total satu rupiah'))
  })
  return ctx
}

test('tidak ada lapisan mengambang di atas halaman saat menunggu', async () => {
  const ctx = setup()
  await wait(900)
  const fixed = [...ctx.w.document.querySelectorAll('body > div')].filter((d) => d.style.position === 'fixed')
  assert.equal(fixed.length, 0, 'status menunggu ada di dalam kartu QRIS, bukan lapisan terpisah')
})

test('QRIS cocok: centang, simpan tanpa hitung mundur, keterangan QRIS, kalimat terakhir', async () => {
  const ctx = setup()
  await wait(900)
  ctx.channel.onmessage({ id: 'a', amount: 1, name: 'Budi', app: 'GoPay Merchant', time: Date.now(), speakByPage: true })
  assert.equal(ctx.w.document.querySelector('[role=alert]'), null, 'tidak ada bilah Batal/Simpan sekarang')
  await wait(2500)
  assert.equal(ctx.w.document.getElementById('d').hasAttribute('open'), false, 'lembar QR layar penuh tertutup')
  assert.equal(ctx.submitted, 1, 'transaksi tersimpan sekali')
  assert.equal(ctx.okAtSubmit, 'ok', 'centang tampil di tempat QR sebelum tersimpan')
  const hero = ctx.w.document.getElementById('wara-hero')
  assert.ok(hero, 'keterangan QRIS di layar Transaksi tersimpan')
  assert.match(hero.textContent, /QRIS Rp\s?1 masuk/)
  assert.match(hero.textContent, /dari Budi lewat GoPay Merchant/)
  const voice = ctx.calls.filter((c) => ['speak', 'hush', 'announce'].includes(c.cmd))
  assert.equal(voice.some((c) => c.cmd === 'speak' && /^Total/.test(c.args.text)), false, 'bacaan Total dilewati')
  assert.equal(voice.at(-1).cmd, 'announce', 'kalimat Suara Wara paling akhir')
  assert.equal(JSON.stringify(voice.at(-1).args), JSON.stringify({ amount: 1, name: 'Budi' }))

  // Batalkan: konfirmasi dulu, lalu transaksi dibatalkan dan layar ditutup.
  const link = [...ctx.w.document.querySelectorAll('#saved button')].find((b) => /Batalkan/.test(b.textContent))
  link.click()
  const yes = [...ctx.w.document.querySelectorAll('#saved button')].find((b) => b.textContent === 'Ya, batalkan')
  yes.click()
  await wait(50)
  assert.deepEqual(ctx.voided, [42])
  assert.equal(ctx.w.document.getElementById('saved').hasAttribute('open'), false)
})

test('Wara tertutup (layanan yang membacakan): halaman tidak ikut membacakan', async () => {
  const ctx = setup()
  await wait(900)
  ctx.channel.onmessage({ id: 'b', amount: 1, name: null, app: 'GoPay Merchant', time: Date.now(), speakByPage: false })
  await wait(2500)
  assert.equal(ctx.calls.some((c) => c.cmd === 'announce'), false)
  assert.equal(ctx.submitted, 1)
})
