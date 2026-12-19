// Uji alur konfirmasi QRIS di bridge.js: notifikasi cocok -> lembar QR layar
// penuh ditutup -> transaksi disimpan -> kalimat Suara Wara dibacakan PALING
// AKHIR, dan bacaan "Total ..." dari halaman dilewati.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { JSDOM } = require('jsdom')

const BRIDGE = fs.readFileSync(path.join(__dirname, '..', 'src-tauri', 'bridge.js'), 'utf8')

function setup() {
  const html =
    '<!doctype html><body><nav aria-label="Menu utama"></nav><form id="f"><img alt="Kode QRIS Rp1" src="x">' +
    '<button type="submit">Simpan transaksi</button><dialog id="d"><button aria-label="Tutup" type="button">x</button>' +
    '<img alt="Kode QRIS Rp1" src="x"></dialog></form></body>'
  const dom = new JSDOM(html, { url: 'https://tauri.localhost/', runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  w.URL.revokeObjectURL = () => {}
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode } })
  const calls = []
  const ctx = { channel: null, calls, w, submitted: 0 }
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
  // Halaman Wara: setelah simpan, membatalkan suara lalu membacakan total.
  w.document.getElementById('f').addEventListener('submit', (e) => {
    e.preventDefault()
    ctx.submitted++
    w.speechSynthesis.cancel()
    w.speechSynthesis.speak(new w.SpeechSynthesisUtterance('Total satu rupiah'))
  })
  return ctx
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

test('QRIS cocok: lembar ditutup, transaksi disimpan, kalimat dibacakan terakhir', async () => {
  const ctx = setup()
  await wait(100)
  ctx.channel.onmessage({ id: 'a', amount: 1, name: null, app: 'GoPay Merchant', time: Date.now(), speakByPage: true })
  assert.equal(ctx.w.document.getElementById('d').hasAttribute('open'), false, 'lembar QR layar penuh tertutup')
  await wait(3800)
  assert.equal(ctx.submitted, 1, 'transaksi tersimpan sekali')
  const voice = ctx.calls.filter((c) => ['speak', 'hush', 'announce'].includes(c.cmd))
  const spokenTotal = voice.some((c) => c.cmd === 'speak' && /^Total/.test(c.args.text))
  assert.equal(spokenTotal, false, 'bacaan Total dilewati')
  assert.equal(voice.at(-1).cmd, 'announce', 'kalimat Suara Wara paling akhir')
  assert.equal(JSON.stringify(voice.at(-1).args), JSON.stringify({ amount: 1, name: null }))
})

test('Wara tertutup (layanan yang membacakan): halaman tidak ikut membacakan', async () => {
  const ctx = setup()
  await wait(100)
  ctx.channel.onmessage({ id: 'b', amount: 1, name: null, app: 'GoPay Merchant', time: Date.now(), speakByPage: false })
  await wait(3800)
  assert.equal(ctx.calls.some((c) => c.cmd === 'announce'), false)
})
