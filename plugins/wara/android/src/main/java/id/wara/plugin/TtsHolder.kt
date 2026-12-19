package id.wara.plugin

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener

/**
 * Satu mesin TextToSpeech yang bisa diganti (Google, Samsung, RHVoice, dll).
 * Perintah yang datang sebelum mesin siap diantrekan. Semua dipanggil di
 * thread utama.
 */
class TtsHolder private constructor(private val context: Context) {
    companion object {
        @Volatile private var instance: TtsHolder? = null

        /** Satu mesin untuk seluruh aplikasi: halaman Wara dan layanan notifikasi. */
        fun shared(context: Context): TtsHolder =
            instance ?: synchronized(this) {
                instance ?: TtsHolder(context.applicationContext).also { instance = it }
            }
    }

    /** Pengumuman QRIS masuk yang sedang dibacakan; tidak boleh terpotong bacaan lain. */
    private var announcing: String? = null
    private var announcingUntil = 0L

    // Catatan ucapan terakhir: teks, asal, dan hasilnya.
    private var lastText = ""
    private var lastSource = ""
    private var lastStatus = ""
    private var lastAt = 0L
    private var lastId = ""

    fun lastInfo(): app.tauri.plugin.JSObject {
        val o = app.tauri.plugin.JSObject()
        o.put("text", lastText)
        o.put("source", lastSource)
        o.put("status", lastStatus)
        o.put("at", lastAt)
        return o
    }

    private fun note(id: String, status: String) {
        if (id == lastId) lastStatus = status
    }

    fun isAnnouncing(): Boolean = announcing != null && System.currentTimeMillis() < announcingUntil

    private val main = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var engine: String? = null
    private var ready = false
    private var initializing = false
    private val waiting = ArrayList<(TextToSpeech?) -> Unit>()
    private val callbacks = HashMap<String, (String) -> Unit>()
    private var counter = 0

    /** Jalankan [block] dengan mesin [wanted] ("" = bawaan HP). Null kalau mesin gagal dibuka. */
    fun withEngine(wanted: String, block: (TextToSpeech?) -> Unit) {
        main.post {
            if (tts != null && engine == wanted) {
                if (ready) block(tts) else waiting.add(block)
                return@post
            }
            shutdownInternal()
            engine = wanted
            ready = false
            initializing = true
            waiting.add(block)
            val listener = TextToSpeech.OnInitListener { status ->
                main.post {
                    initializing = false
                    ready = status == TextToSpeech.SUCCESS
                    val pending = ArrayList(waiting)
                    waiting.clear()
                    pending.forEach { it(if (ready) tts else null) }
                }
            }
            tts = if (wanted.isBlank()) TextToSpeech(context, listener) else TextToSpeech(context, listener, wanted)
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String) = emit(utteranceId, "start", false)
                override fun onDone(utteranceId: String) = emit(utteranceId, "end", true)

                @Deprecated("Diganti onError(String, Int) di Android baru")
                override fun onError(utteranceId: String) = emit(utteranceId, "error", true)
                override fun onError(utteranceId: String, errorCode: Int) = emit(utteranceId, "error", true)
                override fun onStop(utteranceId: String, interrupted: Boolean) = emit(utteranceId, "end", true)
            })
        }
    }

    private fun emit(id: String, type: String, last: Boolean) {
        main.post {
            if (last && id == announcing) announcing = null
            note(id, when (type) { "start" -> "sedang dibacakan"; "end" -> "selesai dibacakan"; else -> "gagal dibacakan" })
            val cb = if (last) callbacks.remove(id) else callbacks[id]
            cb?.invoke(type)
        }
    }

    /** Ucapkan [text] dengan pengaturan [v]. [onEvent] menerima "start", "end", atau "error". */
    fun speak(
        v: VoiceSettings.Values,
        text: String,
        lang: String = "id-ID",
        extraRate: Float = 1f,
        extraPitch: Float = 1f,
        onEvent: ((String) -> Unit)? = null,
        announce: Boolean = false,
        source: String = "",
    ) {
        withEngine(v.engine) { engineTts ->
            if (announce || source.isNotEmpty()) {
                lastText = text
                lastSource = source
                lastAt = System.currentTimeMillis()
                lastId = ""
                lastStatus = if (engineTts == null) "mesin suara tidak bisa dibuka" else "menunggu"
            }
            if (engineTts == null) {
                onEvent?.invoke("error")
                return@withEngine
            }
            VoiceSettings.apply(engineTts, v, lang, extraRate, extraPitch)
            counter += 1
            val id = "wara-$counter"
            if (announce || source.isNotEmpty()) lastId = id
            if (onEvent != null) callbacks[id] = onEvent
            // Bacaan lain yang datang saat pengumuman QRIS diantrekan di belakangnya.
            val mode = if (!announce && isAnnouncing()) TextToSpeech.QUEUE_ADD else TextToSpeech.QUEUE_FLUSH
            if (announce) {
                announcing = id
                announcingUntil = System.currentTimeMillis() + 2_000 + text.length * 120L
            }
            if (engineTts.speak(text, mode, null, id) != TextToSpeech.SUCCESS) {
                if (announce) announcing = null
                note(id, "ditolak mesin suara")
                callbacks.remove(id)
                onEvent?.invoke("error")
            }
        }
    }

    /** Hentikan bacaan halaman; pengumuman QRIS yang sedang berjalan dibiarkan selesai. */
    fun stop() {
        main.post { if (!isAnnouncing()) tts?.stop() }
    }

    fun current(): TextToSpeech? = if (ready) tts else null

    private fun shutdownInternal() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) {}
        tts = null
        callbacks.clear()
    }

    fun shutdown() {
        main.post { shutdownInternal() }
    }
}
