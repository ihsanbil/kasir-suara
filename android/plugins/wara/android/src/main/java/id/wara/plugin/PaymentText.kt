package id.wara.plugin

/**
 * Membaca teks notifikasi pembayaran: apakah ini uang masuk, berapa nominalnya,
 * dan siapa pembayarnya, lalu menyusun kalimat yang dibacakan Wara.
 *
 * Murni Kotlin tanpa Android, supaya bisa diuji di komputer (tests/kotlin).
 */
object PaymentText {
    data class Payment(val amount: Long, val name: String?)

    private val KELUAR = Regex(
        "(kamu|anda)\\s+(telah\\s+)?(membayar|bayar|mengirim|transfer\\s+ke|top\\s?up)" +
            "|pembayaran\\s+(ke|kepada|untuk)\\s|berhasil\\s+(dibayar|membayar|transfer\\s+ke)" +
            "|transfer\\s+keluar|uang\\s+keluar|dana\\s+keluar|isi\\s+saldo|top\\s?-?up|tarik\\s+tunai" +
            "|cashback|promo|diskon|voucher|tagihan\\s+kamu|jatuh\\s+tempo|cicilan",
        RegexOption.IGNORE_CASE,
    )
    private val MASUK = Regex(
        "terima|diterima|menerima|masuk|received|qris|dibayar\\s+oleh|pembayaran\\s+dari|transfer\\s+dari|kiriman\\s+dari",
        RegexOption.IGNORE_CASE,
    )
    private val NOMINAL = Regex(
        "Rp\\.?\\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+)(?:[.,]([0-9]{1,2}))?(?![0-9])",
        RegexOption.IGNORE_CASE,
    )

    /** Kata yang menandai akhir nama pembayar di kalimat notifikasi. */
    private const val SESUDAH_NAMA =
        "(?=\\s+(?:telah|sudah|berhasil|ke|via|melalui|lewat|sebesar|senilai|sejumlah|di|pada|untuk|dengan|tanggal|tgl|jam|pukul)\\b" +
            "|\\s*(?:[.,!:;()\\-]|Rp|\\d|$))"
    private val POLA_NAMA = listOf(
        Regex("\\b(?:dibayar\\s+oleh|nama\\s+pengirim|pengirim|pembayar|nama\\s+pembeli)\\b\\s*:?\\s*([A-Za-z][A-Za-z.' ]{1,40}?)$SESUDAH_NAMA", RegexOption.IGNORE_CASE),
        Regex("\\bdari\\s+([A-Za-z][A-Za-z.' ]{1,40}?)$SESUDAH_NAMA", RegexOption.IGNORE_CASE),
    )

    /** Kata yang bukan nama orang (aplikasi, bank, kata umum). */
    private val BUKAN_NAMA = setOf(
        "gopay", "gojek", "dana", "ovo", "shopeepay", "shopee", "linkaja", "qris", "bank", "bca", "bri", "bni",
        "mandiri", "bsi", "cimb", "jago", "seabank", "jenius", "btn", "saldo", "pelanggan", "pembeli", "customer",
        "rekening", "merchant", "terima", "diterima", "masuk", "berhasil", "sukses", "pembayaran", "transaksi", "toko", "akun", "aplikasi", "e-wallet", "ewallet", "dompet", "kamu", "anda",
    )

    fun parse(title: String?, text: String?): Payment? {
        val s = "${title.orEmpty()} \n ${text.orEmpty()}"
        if (KELUAR.containsMatchIn(s)) return null
        if (!MASUK.containsMatchIn(s)) return null
        val m = NOMINAL.find(s) ?: return null
        val amount = m.groupValues[1].replace(".", "").replace(",", "").toLongOrNull() ?: return null
        if (amount <= 0 || amount > 100_000_000) return null
        return Payment(amount, findName(s))
    }

    private fun findName(s: String): String? {
        for (pola in POLA_NAMA) {
            for (m in pola.findAll(s)) {
                val name = cleanName(m.groupValues[1])
                if (name != null) return name
            }
        }
        return null
    }

    private fun cleanName(raw: String): String? {
        val words = raw.replace(Regex("[^A-Za-z.' ]"), " ").split(Regex("\\s+")).map { it.trim('.', '\'') }.filter { it.isNotEmpty() }
        if (words.isEmpty() || words.size > 4) return null
        if (words.any { it.lowercase() in BUKAN_NAMA }) return null
        if (words.all { it.length < 2 }) return null
        return words.joinToString(" ") { w -> w.lowercase().replaceFirstChar { it.uppercase() } }
    }

    private val SATUAN = arrayOf(
        "", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas",
    )

    /** Angka ke kata dalam bahasa Indonesia: 25500 -> "dua puluh lima ribu lima ratus". */
    fun words(n: Long): String = if (n == 0L) "nol" else spell(n).trim().replace(Regex("\\s+"), " ")

    private fun spell(n: Long): String = when {
        n < 12 -> SATUAN[n.toInt()]
        n < 20 -> spell(n - 10) + " belas"
        n < 100 -> spell(n / 10) + " puluh " + spell(n % 10)
        n < 200 -> "seratus " + spell(n - 100)
        n < 1_000 -> spell(n / 100) + " ratus " + spell(n % 100)
        n < 2_000 -> "seribu " + spell(n - 1_000)
        n < 1_000_000 -> spell(n / 1_000) + " ribu " + spell(n % 1_000)
        n < 1_000_000_000 -> spell(n / 1_000_000) + " juta " + spell(n % 1_000_000)
        else -> spell(n / 1_000_000_000) + " miliar " + spell(n % 1_000_000_000)
    }

    /** Kalimat bawaan saat uang masuk (pilihan user). */
    const val DEFAULT_TEMPLATE = "Alhamdulillah, {nominal} dari {nama} sudah masuk."

    /** Isi kalimat dari template. Bagian "dari {nama}" (juga "saking", "ti") hilang kalau nama tidak ada. */
    fun render(template: String, payment: Payment): String {
        var t = template.ifBlank { DEFAULT_TEMPLATE }
        val nominal = words(payment.amount) + " rupiah"
        t = t.replace("{nominal}", nominal, ignoreCase = true)
        t = if (payment.name != null) {
            t.replace("{nama}", payment.name, ignoreCase = true)
        } else {
            t.replace(Regex("\\s*(dari|oleh|atas\\s+nama|a\\.n\\.?|saking|ti)\\s+\\{nama\\}", RegexOption.IGNORE_CASE), "")
                .replace(Regex("\\{nama\\}", RegexOption.IGNORE_CASE), "")
        }
        return t.replace(Regex("\\s+([,.!?])"), "$1").replace(Regex("\\s{2,}"), " ").trim()
    }
}
