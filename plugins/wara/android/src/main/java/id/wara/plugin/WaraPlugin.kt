package id.wara.plugin

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.webkit.WebView
import android.widget.Toast
import androidx.core.app.NotificationManagerCompat
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.util.Locale

@InvokeArg
class ListenArgs {
    var lang: String = "id-ID"
    var maxResults: Int = 4
    var interim: Boolean = true
    var channel: Channel? = null
}

@InvokeArg
class GrantArgs {
    var names: Array<String> = arrayOf()
}

@InvokeArg
class SpeakArgs {
    var text: String = ""
    var lang: String = "id-ID"
    var rate: Float = 1f
    var pitch: Float = 1f
    var channel: Channel? = null
}

@InvokeArg
class WatchArgs {
    var channel: Channel? = null
}

@InvokeArg
class PrintArgs {
    var title: String = "Wara"
}

@InvokeArg
class SaveArgs {
    var name: String = "wara"
    var data: String = ""
    var mime: String = "application/octet-stream"
}

/**
 * Fitur Android yang tidak tersedia di WebView, dipanggil dari bridge.js:
 * - listen/halt/cancel: pengenalan suara gratis memakai SpeechRecognizer HP
 *   (layanan suara Google), dengan kejadian yang meniru Web Speech API.
 * - print: mencetak halaman lewat layanan cetak Android (printer, simpan PDF).
 * - save: menyimpan file unduhan (Excel, PDF, gambar QRIS) ke folder Download.
 * - notifstatus/notifsettings/watch: konfirmasi QRIS dari notifikasi pembayaran
 *   (lihat PaymentListenerService).
 */
@TauriPlugin(
    permissions = [
        Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "microphone"),
        Permission(strings = [Manifest.permission.CAMERA], alias = "camera"),
        Permission(
            strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION],
            alias = "location",
        ),
    ],
)
class WaraPlugin(private val activity: Activity) : Plugin(activity) {
    private var webView: WebView? = null
    private var recognizer: SpeechRecognizer? = null
    private var channel: Channel? = null

    /** Sesi yang sedang berjalan; kejadian dari sesi lama diabaikan. */
    private var session = 0
    private var ended = true

    override fun load(webView: WebView) {
        this.webView = webView
    }

    // --- Membacakan teks ------------------------------------------------------

    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private val ttsWaiting = ArrayList<Invoke>()
    private val ttsChannels = HashMap<String, Channel>()
    private var ttsCounter = 0

    private fun ensureTts() {
        if (tts != null) return
        tts = TextToSpeech(activity.applicationContext) { status ->
            activity.runOnUiThread {
                ttsReady = status == TextToSpeech.SUCCESS
                val waiting = ArrayList(ttsWaiting)
                ttsWaiting.clear()
                waiting.forEach { speakNow(it) }
            }
        }
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String) {
                ttsSend(utteranceId, "start", false)
            }

            override fun onDone(utteranceId: String) {
                ttsSend(utteranceId, "end", true)
            }

            @Deprecated("Diganti onError(String, Int) di Android baru")
            override fun onError(utteranceId: String) {
                ttsSend(utteranceId, "error", true)
            }

            override fun onError(utteranceId: String, errorCode: Int) {
                ttsSend(utteranceId, "error", true)
            }

            override fun onStop(utteranceId: String, interrupted: Boolean) {
                ttsSend(utteranceId, "end", true)
            }
        })
    }

    private fun ttsSend(id: String, type: String, last: Boolean) {
        activity.runOnUiThread {
            val ch = if (last) ttsChannels.remove(id) else ttsChannels[id]
            try {
                ch?.send(event(type))
            } catch (_: Exception) {}
        }
    }

    @Command
    fun speak(invoke: Invoke) {
        activity.runOnUiThread {
            ensureTts()
            if (!ttsReady && tts != null && ttsWaiting.size < 20) {
                ttsWaiting.add(invoke)
                // Bila mesin suara gagal disiapkan, callback init tetap dipanggil dan antrean diproses.
                return@runOnUiThread
            }
            speakNow(invoke)
        }
    }

    private fun speakNow(invoke: Invoke) {
        val args = invoke.parseArgs(SpeakArgs::class.java)
        val engine = tts
        if (!ttsReady || engine == null) {
            args.channel?.send(event("error").put("error", "synthesis-unavailable"))
            invoke.resolve()
            return
        }
        val locale = Locale.forLanguageTag(args.lang.ifBlank { "id-ID" })
        val langResult = engine.setLanguage(locale)
        if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
            engine.setLanguage(Locale("id", "ID"))
        }
        engine.setSpeechRate(args.rate.coerceIn(0.3f, 3f))
        engine.setPitch(args.pitch.coerceIn(0.3f, 3f))
        ttsCounter += 1
        val id = "wara-$ttsCounter"
        args.channel?.let { ttsChannels[id] = it }
        val result = engine.speak(args.text, TextToSpeech.QUEUE_FLUSH, null, id)
        if (result != TextToSpeech.SUCCESS) {
            ttsChannels.remove(id)
            args.channel?.send(event("error").put("error", "synthesis-failed"))
        }
        invoke.resolve()
    }

    /** Hentikan suara yang sedang dibacakan. */
    @Command
    fun hush(invoke: Invoke) {
        activity.runOnUiThread {
            tts?.stop()
            invoke.resolve()
        }
    }

    override fun onDestroy() {
        tts?.shutdown()
        tts = null
        super.onDestroy()
    }

    // --- Akses aplikasi (layar "Aktifkan akses") ---------------------------------

    private fun accessState(): JSObject {
        val ret = JSObject()
        for (alias in listOf("microphone", "camera", "location")) {
            ret.put(alias, (getPermissionState(alias) ?: PermissionState.PROMPT).toString())
        }
        val listener = NotificationManagerCompat.getEnabledListenerPackages(activity).contains(activity.packageName)
        ret.put("payments", if (listener) "granted" else "prompt")
        ret.put("restricted", Build.VERSION.SDK_INT >= 33)
        return ret
    }

    @Command
    fun access(invoke: Invoke) {
        invoke.resolve(accessState())
    }

    /** Minta izin Android untuk mikrofon, kamera, dan/atau lokasi sekaligus. */
    @Command
    fun grant(invoke: Invoke) {
        val args = invoke.parseArgs(GrantArgs::class.java)
        val wanted = args.names.filter { it == "microphone" || it == "camera" || it == "location" }
            .filter { getPermissionState(it) != PermissionState.GRANTED }
        if (wanted.isEmpty()) {
            invoke.resolve(accessState())
            return
        }
        requestPermissionForAliases(wanted.toTypedArray(), invoke, "grantCallback")
    }

    @PermissionCallback
    private fun grantCallback(invoke: Invoke) {
        invoke.resolve(accessState())
    }

    /** Buka Info aplikasi Wara, untuk izin yang sudah pernah ditolak permanen. */
    @Command
    fun appsettings(invoke: Invoke) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.packageName, null))
        activity.startActivity(intent)
        invoke.resolve()
    }

    // --- Notifikasi pembayaran QRIS -------------------------------------------

    @Command
    fun notifstatus(invoke: Invoke) {
        val granted = NotificationManagerCompat.getEnabledListenerPackages(activity).contains(activity.packageName)
        val ret = JSObject()
        ret.put("granted", granted)
        ret.put("restricted", Build.VERSION.SDK_INT >= 33)
        invoke.resolve(ret)
    }

    /** Membuka layar izin akses notifikasi. Pengguna sendiri yang menyalakannya. */
    @Command
    fun notifsettings(invoke: Invoke) {
        try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                    Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                    ComponentName(activity, PaymentListenerService::class.java).flattenToString(),
                )
            } else {
                Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            }
            activity.startActivity(intent)
        } catch (_: Exception) {
            activity.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
        invoke.resolve()
    }

    /** Halaman mendaftar untuk menerima pembayaran yang masuk; yang baru saja masuk ikut dikirim. */
    @Command
    fun watch(invoke: Invoke) {
        val args = invoke.parseArgs(WatchArgs::class.java)
        watcher = args.channel
        val cutoff = System.currentTimeMillis() - 10 * 60 * 1000
        recent.filter { it.optLong("time") >= cutoff }.forEach { sendPayment(it) }
        invoke.resolve()
    }

    @Command
    fun available(invoke: Invoke) {
        val ret = JSObject()
        ret.put("speech", SpeechRecognizer.isRecognitionAvailable(activity))
        ret.put("microphone", getPermissionState("microphone") == PermissionState.GRANTED)
        invoke.resolve(ret)
    }

    // --- Pengenalan suara ---------------------------------------------------

    @Command
    fun listen(invoke: Invoke) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", invoke, "microphoneCallback")
            return
        }
        startRecognizer(invoke)
    }

    @PermissionCallback
    private fun microphoneCallback(invoke: Invoke) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            startRecognizer(invoke)
        } else {
            val args = invoke.parseArgs(ListenArgs::class.java)
            args.channel?.send(event("error").put("error", "not-allowed"))
            args.channel?.send(event("end"))
            invoke.resolve()
        }
    }

    private fun startRecognizer(invoke: Invoke) {
        val args = invoke.parseArgs(ListenArgs::class.java)
        activity.runOnUiThread {
            finishSession(null)
            recognizer?.destroy()
            recognizer = null

            val out = args.channel
            if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
                out?.send(event("error").put("error", "service-not-allowed"))
                out?.send(event("end"))
                invoke.resolve()
                return@runOnUiThread
            }

            session += 1
            val mySession = session
            ended = false
            channel = out

            val r = SpeechRecognizer.createSpeechRecognizer(activity)
            recognizer = r
            r.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    if (mySession != session) return
                    send(event("start"))
                    send(event("audiostart"))
                }

                override fun onBeginningOfSpeech() {
                    if (mySession != session) return
                    send(event("soundstart"))
                    send(event("speechstart"))
                }

                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}

                override fun onEndOfSpeech() {
                    if (mySession != session) return
                    send(event("speechend"))
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    if (mySession != session) return
                    val texts = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    if (texts.isNullOrEmpty() || texts[0].isNullOrBlank()) return
                    send(resultEvent(texts, null, false))
                }

                override fun onResults(results: Bundle?) {
                    if (mySession != session) return
                    val texts = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val scores = results?.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)
                    if (texts.isNullOrEmpty()) {
                        send(event("error").put("error", "no-speech"))
                    } else {
                        send(resultEvent(texts, scores, true))
                    }
                    finishSession(mySession)
                }

                override fun onError(error: Int) {
                    if (mySession != session) return
                    send(event("error").put("error", errorName(error)))
                    finishSession(mySession)
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, args.lang)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, args.lang)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, args.interim)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, args.maxResults.coerceIn(1, 10))
                putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, activity.packageName)
            }
            try {
                r.startListening(intent)
            } catch (e: Exception) {
                send(event("error").put("error", "audio-capture"))
                finishSession(mySession)
            }
            invoke.resolve()
        }
    }

    /** Berhenti mendengar dan tetap memberi hasil dari yang sudah diucapkan. */
    @Command
    fun halt(invoke: Invoke) {
        activity.runOnUiThread {
            recognizer?.stopListening()
            invoke.resolve()
        }
    }

    /** Batalkan tanpa hasil, seperti abort() di Web Speech API. */
    @Command
    fun cancel(invoke: Invoke) {
        activity.runOnUiThread {
            if (!ended) {
                recognizer?.cancel()
                send(event("error").put("error", "aborted"))
                finishSession(session)
            }
            invoke.resolve()
        }
    }

    private fun finishSession(which: Int?) {
        if (ended) return
        if (which != null && which != session) return
        ended = true
        send(event("end"))
        channel = null
        // Pengenal dilepas setelah sesi selesai supaya mikrofon kembali bebas.
        val r = recognizer
        recognizer = null
        activity.runOnUiThread { r?.destroy() }
    }

    private fun send(data: JSObject) {
        try {
            channel?.send(data)
        } catch (_: Exception) {
            // Halaman sudah ditutup atau dimuat ulang.
        }
    }

    private fun event(type: String): JSObject {
        val obj = JSObject()
        obj.put("type", type)
        return obj
    }

    private fun resultEvent(texts: List<String?>, scores: FloatArray?, final: Boolean): JSObject {
        val alternatives = JSArray()
        val confidences = JSArray()
        texts.forEachIndexed { i, t ->
            if (!t.isNullOrBlank()) {
                alternatives.put(t)
                confidences.put((scores?.getOrNull(i) ?: 0f).toDouble())
            }
        }
        val obj = event("result")
        obj.put("final", final)
        obj.put("alternatives", alternatives)
        obj.put("confidences", confidences)
        return obj
    }

    /** Kode galat Android diterjemahkan ke nama galat Web Speech API yang dipahami Wara. */
    private fun errorName(code: Int): String = when (code) {
        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-speech"
        SpeechRecognizer.ERROR_AUDIO, SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "audio-capture"
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> "network"
        SpeechRecognizer.ERROR_CLIENT -> "aborted"
        12, 13 -> "language-not-supported" // ERROR_LANGUAGE_NOT_SUPPORTED, ERROR_LANGUAGE_UNAVAILABLE (Android 12+)
        else -> "service-not-allowed"
    }

    // --- Cetak ----------------------------------------------------------------

    @Command
    fun print(invoke: Invoke) {
        val args = invoke.parseArgs(PrintArgs::class.java)
        activity.runOnUiThread {
            val view = webView
            if (view == null) {
                invoke.reject("Halaman belum siap dicetak")
                return@runOnUiThread
            }
            val manager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
            val adapter = view.createPrintDocumentAdapter(args.title)
            manager.print(args.title, adapter, PrintAttributes.Builder().build())
            invoke.resolve()
        }
    }

    // --- Simpan file ------------------------------------------------------------

    @Command
    fun save(invoke: Invoke) {
        val args = invoke.parseArgs(SaveArgs::class.java)
        val name = args.name.replace(Regex("[\\\\/:*?\"<>|]"), "-").ifBlank { "wara" }
        try {
            val bytes = Base64.decode(args.data, Base64.DEFAULT)
            val where: String
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                    put(MediaStore.MediaColumns.MIME_TYPE, args.mime)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val resolver = activity.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Folder Download tidak bisa dibuka")
                resolver.openOutputStream(uri)?.use { it.write(bytes) }
                    ?: throw IllegalStateException("File tidak bisa ditulis")
                where = "folder Download"
            } else {
                val dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: activity.filesDir
                File(dir, name).writeBytes(bytes)
                where = dir.absolutePath
            }
            activity.runOnUiThread {
                Toast.makeText(activity, "Tersimpan di $where: $name", Toast.LENGTH_LONG).show()
            }
            val ret = JSObject()
            ret.put("name", name)
            ret.put("where", where)
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject("Gagal menyimpan file: ${e.message}")
        }
    }

    companion object {
        private var watcher: Channel? = null
        private val recent = ArrayDeque<JSObject>()

        /** Dipanggil PaymentListenerService di thread utama. */
        fun deliverPayment(obj: JSObject) {
            recent.addLast(obj)
            while (recent.size > 20) recent.removeFirst()
            sendPayment(obj)
        }

        private fun sendPayment(obj: JSObject) {
            try {
                watcher?.send(obj)
            } catch (_: Exception) {
                watcher = null
            }
        }
    }
}
