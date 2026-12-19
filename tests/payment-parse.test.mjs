import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const ctx = { globalThis: {} }
ctx.globalThis = ctx
vm.runInNewContext(readFileSync(new URL('../src-tauri/payment-parse.js', import.meta.url), 'utf8'), ctx)
const parse = ctx.__waraParsePayment

test('uang masuk dari berbagai aplikasi terbaca nominalnya', () => {
  assert.equal(parse('Pembayaran diterima', 'Rp15.000 dari GoPay telah masuk')?.amount, 15000)
  assert.equal(parse('DANA', 'Kamu menerima Rp 25.500 dari Budi')?.amount, 25500)
  assert.equal(parse('Transaksi QRIS', 'Pembayaran QRIS sebesar Rp1.250.000,00 berhasil')?.amount, 1250000)
  assert.equal(parse('Uang masuk', 'Rp5000 masuk ke saldo')?.amount, 5000)
  assert.equal(parse('Payment received', 'You received Rp 12,000.00')?.amount, 12000)
  assert.equal(parse('BCA', 'Transfer dari SITI Rp. 50.000')?.amount, 50000)
})

test('uang keluar, promo, dan tagihan diabaikan', () => {
  assert.equal(parse('GoPay', 'Kamu membayar Rp15.000 ke Warung Bu Tini'), null)
  assert.equal(parse('Pembayaran berhasil', 'Pembayaran ke Indomaret Rp 20.000'), null)
  assert.equal(parse('Promo', 'Cashback Rp10.000 menunggumu, bayar pakai QRIS'), null)
  assert.equal(parse('Top up berhasil', 'Saldo masuk Rp100.000 lewat top up'), null)
  assert.equal(parse('Info', 'Tagihan kamu Rp 75.000 jatuh tempo besok'), null)
})

test('tanpa nominal atau tanpa tanda uang masuk diabaikan', () => {
  assert.equal(parse('Pembayaran diterima', 'Cek aplikasi untuk detail'), null)
  assert.equal(parse('Saldo', 'Saldo kamu Rp 40.000'), null)
})
