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
class TtsHolder(private val context: Context) {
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
    ) {
        withEngine(v.engine) { engineTts ->
            if (engineTts == null) {
                onEvent?.invoke("error")
                return@withEngine
            }
            VoiceSettings.apply(engineTts, v, lang, extraRate, extraPitch)
            counter += 1
            val id = "wara-$counter"
            if (onEvent != null) callbacks[id] = onEvent
            if (engineTts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) {
                callbacks.remove(id)
                onEvent?.invoke("error")
            }
        }
    }

    fun stop() {
        main.post { tts?.stop() }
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
