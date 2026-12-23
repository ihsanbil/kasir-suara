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
import android.util.Base64
import android.graphics.Color
import android.view.View
import android.webkit.WebView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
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
class VoiceArgs {
    var engine: String = ""
    var voice: String = ""
    var rate: Float = 1f
    var pitch: Float = 1f
    var template: String = ""
    var sample: String = ""
    var channel: Channel? = null
}

@InvokeArg
class AnnounceArgs {
    var amount: Long = 0
    var name: String? = null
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
        foreground = true
        activity.runOnUiThread { keepClearOfSystemBars(webView) }
    }

    /**
     * Android 15 ke atas menggambar aplikasi sampai ke bawah status bar dan
     * bilah navigasi. Halaman Wara diberi jarak sebesar bilah-bilah itu (dan
     * papan ketik), dengan latar hijau Wara dan ikon status bar terang.
     */
    private fun keepClearOfSystemBars(webView: WebView) {
        val host = (webView.parent as? View) ?: webView
        host.setBackgroundColor(Color.parseColor("#0E5A4A"))
        ViewCompat.setOnApplyWindowInsetsListener(host) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(host)
        val controller = WindowCompat.getInsetsController(activity.window, host)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false
    }

    // --- Membacakan teks dan pengaturan Suara Wara ----------------------------

    private val voice by lazy { TtsHolder.shared(activity) }

    private fun channelEvents(ch: Channel?): ((String) -> Unit)? =
        ch?.let { c -> { type: String -> try { c.send(event(type)) } catch (_: Exception) {} } }

    /** speechSynthesis halaman Wara: memakai suara pilihan di Pengaturan. */
    @Command
    fun speak(invoke: Invoke) {
        val args = invoke.parseArgs(SpeakArgs::class.java)
        val v = VoiceSettings.read(activity)
        voice.speak(v, args.text, args.lang, args.rate, args.pitch, channelEvents(args.channel))
        invoke.resolve()
    }

    @Command
    fun hush(invoke: Invoke) {
        voice.stop()
        invoke.resolve()
    }

    @Command
    fun voiceget(invoke: Invoke) {
        invoke.resolve(VoiceSettings.toJs(VoiceSettings.read(activity)))
    }

    @Command
    fun voiceset(invoke: Invoke) {
        val a = invoke.parseArgs(VoiceArgs::class.java)
        VoiceSettings.write(activity, VoiceSettings.Values(a.engine, a.voice, a.rate, a.pitch, a.template))
        invoke.resolve(VoiceSettings.toJs(VoiceSettings.read(activity)))
    }

    /** Daftar mesin suara dan suara bahasa Indonesia dari mesin [engine]. */
    @Command
    fun voices(invoke: Invoke) {
        val a = invoke.parseArgs(VoiceArgs::class.java)
        voice.withEngine(a.engine) { tts ->
            val ret = JSObject()
            if (tts == null) {
                ret.put("ok", false)
                ret.put("engines", JSArray())
                ret.put("voices", JSArray())
            } else {
                ret.put("ok", true)
                ret.put("engines", VoiceSettings.listEngines(tts))
                ret.put("defaultEngine", tts.defaultEngine ?: "")
                ret.put("voices", VoiceSettings.listIndonesian(tts))
            }
            invoke.resolve(ret)
        }
    }

    /** Dengar contoh: kalimat sendiri, atau template QRIS dengan contoh Rp20.000 dari Budi. */
    @Command
    fun voicetest(invoke: Invoke) {
        val a = invoke.parseArgs(VoiceArgs::class.java)
        val text = if (a.sample.isNotBlank()) {
            a.sample
        } else {
            PaymentText.render(a.template, PaymentText.Payment(20000, "Budi"))
        }
        val v = VoiceSettings.Values(a.engine, a.voice, a.rate, a.pitch, a.template)
        voice.speak(v, text, onEvent = channelEvents(a.channel))
        invoke.resolve()
    }

    /** Setelan text-to-speech Android, untuk mengunduh atau menambah suara. */
    @Command
    fun ttssettings(invoke: Invoke) {
        try {
            activity.startActivity(Intent("com.android.settings.TTS_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
            activity.startActivity(Intent(Settings.ACTION_SETTINGS))
        }
        invoke.resolve()
    }

    override fun onResume() {
        foreground = true
        super.onResume()
    }

    override fun onPause() {
        foreground = false
        super.onPause()
    }

    /** Bacakan kalimat QRIS masuk dengan template dan suara pilihan. */
    @Command
    fun announce(invoke: Invoke) {
        val a = invoke.parseArgs(AnnounceArgs::class.java)
        val v = VoiceSettings.read(activity)
        val text = PaymentText.render(v.template, PaymentText.Payment(a.amount, a.name?.ifBlank { null }))
        voice.speak(v, text, onEvent = channelEvents(a.channel), announce = true, source = "halaman")
        invoke.resolve()
    }

    /** Catatan ucapan terakhir, untuk dicek di layar Suara Wara. */
    @Command
    fun lastspeech(invoke: Invoke) {
        invoke.resolve(voice.lastInfo())
    }

    override fun onDestroy() {
        // Mesin suara dipakai bersama halaman dan layanan, jadi tidak dimatikan di sini.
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
        foreground = true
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

        /** Wara sedang tampil di layar dan halamannya mendengarkan pembayaran. */
        @Volatile var foreground = false

        fun pageListening(): Boolean = foreground && watcher != null

        /**
         * Dipanggil PaymentListenerService di thread utama. Mengembalikan true bila
         * halaman menerimanya; halaman lalu membacakan kalimatnya setelah transaksi
         * disimpan, supaya kalimat Suara Wara terdengar paling akhir.
         */
        fun deliverPayment(obj: JSObject): Boolean {
            recent.addLast(obj)
            while (recent.size > 20) recent.removeFirst()
            val listening = pageListening()
            obj.put("speakByPage", listening)
            sendPayment(obj)
            return listening && watcher != null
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
