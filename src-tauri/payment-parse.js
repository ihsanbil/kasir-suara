// Membaca notifikasi pembayaran: apakah ini uang masuk, dan berapa nominalnya.
// Dipakai bridge.js. Fungsi murni, diuji di tests/payment-parse.test.mjs.
;(function (root) {
  'use strict'
  var KELUAR = /(kamu|anda)\s+(telah\s+)?(membayar|bayar|mengirim|transfer\s+ke|top\s?up)|pembayaran\s+(ke|kepada|untuk)\s|berhasil\s+(dibayar|membayar|transfer\s+ke)|transfer\s+keluar|uang\s+keluar|dana\s+keluar|isi\s+saldo|top\s?-?up|tarik\s+tunai|cashback|promo|diskon|voucher|tagihan\s+kamu|jatuh\s+tempo|cicilan/i
  var MASUK = /terima|diterima|menerima|masuk|received|qris|dibayar\s+oleh|pembayaran\s+dari|transfer\s+dari|kiriman\s+dari/i
  var NOMINAL = /Rp\.?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+)(?:[.,]([0-9]{1,2}))?(?![0-9])/i

  function parsePayment(title, text) {
    var s = String(title || '') + ' \n ' + String(text || '')
    if (KELUAR.test(s)) return null
    if (!MASUK.test(s)) return null
    var m = s.match(NOMINAL)
    if (!m) return null
    var amount = parseInt(m[1].replace(/[.,]/g, ''), 10)
    if (!(amount > 0) || amount > 100000000) return null
    return { amount: amount }
  }

  root.__waraParsePayment = parsePayment
})(typeof window !== 'undefined' ? window : globalThis)
