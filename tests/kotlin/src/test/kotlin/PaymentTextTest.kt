import id.wara.plugin.PaymentText
import id.wara.plugin.PaymentText.Payment
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class PaymentTextTest {
    @Test
    fun uangMasukTerbacaBesertaNama() {
        assertEquals(Payment(15000, null), PaymentText.parse("Pembayaran diterima", "Rp15.000 telah masuk ke GoPay"))
        assertEquals(Payment(25500, "Budi"), PaymentText.parse("DANA", "Kamu menerima Rp 25.500 dari Budi"))
        assertEquals(Payment(1250000, null), PaymentText.parse("Transaksi QRIS", "Pembayaran QRIS sebesar Rp1.250.000,00 berhasil"))
        assertEquals(Payment(12000, null), PaymentText.parse("Payment received", "You received Rp 12,000.00"))
        assertEquals(Payment(50000, "Siti Aminah"), PaymentText.parse("BCA", "Transfer dari SITI AMINAH Rp. 50.000"))
        assertEquals(Payment(20000, "Andi Pratama"), PaymentText.parse("Uang masuk", "Pembayaran QRIS Rp20.000 dari ANDI PRATAMA via ShopeePay"))
        // GoPay Merchant: "di ..." adalah nama toko, bukan pembeli.
        assertEquals(Payment(1, null), PaymentText.parse("Pembayaran QRIS statis diterima", "Rp 1 di IHSAN BILHAQ, Edukasi."))
        assertEquals(Payment(15000, null), PaymentText.parse("Pembayaran QRIS diterima", "Rp 15.000 di Warung Bapak Aben."))
        assertEquals(Payment(8000, "Rina"), PaymentText.parse("GoPay Merchant", "Pembayaran Rp8.000 diterima. Dibayar oleh: Rina"))
    }

    @Test
    fun namaYangBukanOrangDiabaikan() {
        assertEquals(Payment(15000, null), PaymentText.parse("Uang masuk", "Rp15.000 dari GoPay sudah masuk"))
        assertEquals(Payment(5000, null), PaymentText.parse("Saldo masuk", "Kamu menerima Rp5.000 dari pelanggan"))
        assertEquals(Payment(7000, null), PaymentText.parse("QRIS", "Rp7.000 diterima dari BU*** SA***"))
    }

    @Test
    fun uangKeluarDanPromoDiabaikan() {
        assertNull(PaymentText.parse("GoPay", "Kamu membayar Rp15.000 ke Warung Bu Tini"))
        assertNull(PaymentText.parse("Pembayaran berhasil", "Pembayaran ke Indomaret Rp 20.000"))
        assertNull(PaymentText.parse("Promo", "Cashback Rp10.000 menunggumu, bayar pakai QRIS"))
        assertNull(PaymentText.parse("Top up berhasil", "Saldo masuk Rp100.000 lewat top up"))
        assertNull(PaymentText.parse("Saldo", "Saldo kamu Rp 40.000"))
    }

    @Test
    fun angkaJadiKata() {
        assertEquals("dua puluh ribu", PaymentText.words(20000))
        assertEquals("dua puluh lima ribu lima ratus", PaymentText.words(25500))
        assertEquals("seribu", PaymentText.words(1000))
        assertEquals("sebelas ribu seratus", PaymentText.words(11100))
        assertEquals("satu juta dua ratus lima puluh ribu", PaymentText.words(1250000))
        assertEquals("seratus dua belas", PaymentText.words(112))
    }

    @Test
    fun kalimatDariTemplate() {
        val t = PaymentText.DEFAULT_TEMPLATE
        assertEquals("Alhamdulillah, dua puluh ribu rupiah dari Budi sudah masuk.", PaymentText.render(t, Payment(20000, "Budi")))
        assertEquals("Alhamdulillah, dua puluh ribu rupiah sudah masuk.", PaymentText.render(t, Payment(20000, null)))
        assertEquals("Pembayaran atas nama Budi lima ribu rupiah berhasil.", PaymentText.render("Pembayaran atas nama {nama} {nominal} berhasil.", Payment(5000, "Budi")))
        assertEquals("Pembayaran lima ribu rupiah berhasil.", PaymentText.render("Pembayaran atas nama {nama} {nominal} berhasil.", Payment(5000, null)))
    }

    @Test
    fun gayaBahasaDaerah() {
        val jawa = "Alhamdulillah, {nominal} saking {nama} sampun mlebet."
        val sunda = "Alhamdulillah, {nominal} ti {nama} parantos lebet."
        assertEquals("Alhamdulillah, sepuluh ribu rupiah saking Budi sampun mlebet.", PaymentText.render(jawa, Payment(10000, "Budi")))
        assertEquals("Alhamdulillah, sepuluh ribu rupiah sampun mlebet.", PaymentText.render(jawa, Payment(10000, null)))
        assertEquals("Alhamdulillah, sepuluh ribu rupiah parantos lebet.", PaymentText.render(sunda, Payment(10000, null)))
    }
}
