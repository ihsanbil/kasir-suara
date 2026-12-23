package id.wara.plugin

import android.app.Notification
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import app.tauri.plugin.JSObject

/**
 * Membaca notifikasi pembayaran dari aplikasi dompet digital, bank, dan
 * aplikasi merchant QRIS, supaya Wara bisa mengonfirmasi pembayaran QRIS
 * tanpa kasir membuka aplikasi lain.
 *
 * Hanya notifikasi yang memuat nominal rupiah dari aplikasi pembayaran (atau
 * yang menyebut QRIS) yang diteruskan, dan hanya disimpan di memori HP selama
 * beberapa menit. Tidak ada yang dikirim ke internet. Uang masuk, nominal, dan
 * nama pembayar dibaca PaymentText, lalu dibacakan dengan pengaturan Suara Wara.
 */
class PaymentListenerService : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == packageName) return
        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        val all = "$title $text"
        if (!AMOUNT.containsMatchIn(all)) return
        val fromPaymentApp = PAYMENT_APPS.contains(sbn.packageName)
        if (!fromPaymentApp && !all.contains("qris", ignoreCase = true)) return

        val payment = PaymentText.parse(title, text) ?: return

        // Satu pembayaran bisa memunculkan beberapa notifikasi (dompet dan bank).
        val now = System.currentTimeMillis()
        val key = "${payment.amount}:${payment.name ?: ""}"
        recentKeys.entries.removeAll { now - it.value > 30_000 }
        if (recentKeys.containsKey(key)) return
        recentKeys[key] = now

        val obj = JSObject()
        obj.put("id", "${sbn.key}:${sbn.postTime}")
        obj.put("app", appLabel(sbn.packageName))
        obj.put("amount", payment.amount)
        obj.put("name", payment.name)
        obj.put("time", sbn.postTime)
        val main = Handler(Looper.getMainLooper())
        main.post {
            // Saat Wara terbuka, halaman yang membacakan setelah transaksi disimpan.
            val pageWillSpeak = WaraPlugin.deliverPayment(obj)
            if (pageWillSpeak) return@post
            // Wara tertutup atau layar mati: dibacakan dari sini, sesudah bunyi
            // notifikasi aplikasi dompet selesai.
            main.postDelayed({
                val v = VoiceSettings.read(this)
                voice.speak(v, PaymentText.render(v.template, payment), announce = true, source = "layanan notifikasi")
            }, 1500)
        }
    }

    private val voice by lazy { TtsHolder.shared(applicationContext) }
    private val recentKeys = HashMap<String, Long>()

    override fun onListenerConnected() {
        super.onListenerConnected()
        // Siapkan mesin suara lebih awal supaya pembayaran pertama langsung terbaca.
        voice.withEngine(VoiceSettings.read(this).engine) {}
    }

    override fun onDestroy() {
        // Mesin suara dipakai bersama halaman dan layanan, jadi tidak dimatikan di sini.
        super.onDestroy()
    }

    private fun appLabel(pkg: String): String = try {
        val pm = applicationContext.packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (_: Exception) {
        pkg
    }

    companion object {
        private val AMOUNT = Regex("Rp\\.?\\s?\\d", RegexOption.IGNORE_CASE)

        /** Aplikasi dompet digital, bank, dan merchant QRIS yang umum di Indonesia. */
        val PAYMENT_APPS = setOf(
            "com.gojek.app", "com.gojek.gopay", "com.gojek.resto", "com.gojek.merchant",
            "id.dana", "id.dana.business",
            "ovo.id", "ovo.id.merchant",
            "com.shopee.id", "com.shopeepay.id", "com.shopee.partner", "com.shopeepay.merchant.id",
            "com.telkom.mwallet",
            "com.bca", "com.bca.mybca.omni.android", "com.bca.merchant",
            "id.co.bri.brimo", "id.co.bri.merchant", "id.co.bri.qris",
            "id.bmri.livin", "id.bmri.livinmerchant",
            "id.bni.wondr", "src.com.bni",
            "com.bsm.activity2", "com.bankbsi.bsimobile",
            "com.btpn.dc", "com.jago.digitalBanking", "id.co.bankbkemobile.digitalbank",
            "com.cimbniaga.mobile.cimbgo", "id.co.btn.mobilebanking.android",
            "com.dananow.qris", "com.qris.merchant", "id.qris.merchant",
        )
    }
}
