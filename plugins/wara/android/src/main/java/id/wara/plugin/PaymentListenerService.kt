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
 * beberapa menit. Tidak ada yang dikirim ke internet. Penentuan apakah itu uang
 * masuk dilakukan bridge.js (payment-parse.js).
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

        val obj = JSObject()
        obj.put("id", "${sbn.key}:${sbn.postTime}")
        obj.put("app", appLabel(sbn.packageName))
        obj.put("title", title.take(160))
        obj.put("text", text.take(400))
        obj.put("time", sbn.postTime)
        Handler(Looper.getMainLooper()).post { WaraPlugin.deliverPayment(obj) }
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
