package id.wara.plugin

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.Voice
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import java.util.Locale

/**
 * Pengaturan "Suara Wara": suara yang dipilih, kecepatan, tinggi suara, dan
 * kalimat yang dibacakan saat pembayaran QRIS masuk. Disimpan di HP
 * (SharedPreferences) supaya dipakai juga oleh layanan notifikasi saat
 * aplikasi tertutup.
 */
object VoiceSettings {
    private const val PREFS = "wara_suara"
    const val DEFAULT_TEMPLATE = PaymentText.DEFAULT_TEMPLATE

    data class Values(val engine: String, val voice: String, val rate: Float, val pitch: Float, val template: String)

    fun read(context: Context): Values {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        return Values(
            engine = p.getString("engine", "") ?: "",
            voice = p.getString("voice", "") ?: "",
            rate = p.getFloat("rate", 1f),
            pitch = p.getFloat("pitch", 1f),
            template = p.getString("template", DEFAULT_TEMPLATE)?.ifBlank { DEFAULT_TEMPLATE } ?: DEFAULT_TEMPLATE,
        )
    }

    fun write(context: Context, v: Values) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("engine", v.engine)
            .putString("voice", v.voice)
            .putFloat("rate", v.rate.coerceIn(0.5f, 2f))
            .putFloat("pitch", v.pitch.coerceIn(0.5f, 2f))
            .putString("template", v.template.take(200))
            .apply()
    }

    fun toJs(v: Values): JSObject {
        val o = JSObject()
        o.put("engine", v.engine)
        o.put("voice", v.voice)
        o.put("rate", v.rate.toDouble())
        o.put("pitch", v.pitch.toDouble())
        o.put("template", v.template)
        o.put("defaultTemplate", DEFAULT_TEMPLATE)
        return o
    }

    /**
     * Pasang suara pilihan ke mesin TTS. [extraRate] dari halaman (misalnya 1.05)
     * dikalikan dengan kecepatan pilihan pengguna.
     */
    fun apply(tts: TextToSpeech, v: Values, lang: String = "id-ID", extraRate: Float = 1f, extraPitch: Float = 1f) {
        var chosen: Voice? = null
        if (v.voice.isNotBlank()) {
            chosen = try {
                tts.voices?.firstOrNull { it.name == v.voice }
            } catch (_: Exception) {
                null
            }
        }
        if (chosen != null) {
            tts.voice = chosen
        } else {
            val r = tts.setLanguage(Locale.forLanguageTag(lang.ifBlank { "id-ID" }))
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale("id", "ID"))
        }
        tts.setSpeechRate((v.rate * extraRate).coerceIn(0.3f, 3f))
        tts.setPitch((v.pitch * extraPitch).coerceIn(0.3f, 3f))
    }

    /** Mesin suara yang terpasang di HP (Google, Samsung, RHVoice, eSpeak NG, ...). */
    fun listEngines(tts: TextToSpeech): JSArray {
        val out = JSArray()
        for (e in tts.engines.orEmpty()) {
            val o = JSObject()
            o.put("name", e.name)
            o.put("label", e.label)
            out.put(o)
        }
        return out
    }

    /** Semua suara bahasa Indonesia di mesin TTS HP, diberi nama ramah. */
    fun listIndonesian(tts: TextToSpeech): JSArray {
        val voices = try {
            tts.voices.orEmpty()
        } catch (_: Exception) {
            emptySet()
        }
        val indo = voices.filter { it.locale.language == "id" || it.locale.language == "in" }
            .sortedWith(compareBy({ baseCode(it.name) }, { it.isNetworkConnectionRequired }))
        val bases = indo.map { baseCode(it.name) }.distinct()
        val out = JSArray()
        for (v in indo) {
            val features = v.features.orEmpty()
            val o = JSObject()
            o.put("name", v.name)
            o.put("label", "Suara ${bases.indexOf(baseCode(v.name)) + 1}")
            o.put("network", v.isNetworkConnectionRequired)
            o.put("notInstalled", features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))
            o.put("gender", guessGender(v.name, features))
            o.put("quality", v.quality)
            out.put(o)
        }
        return out
    }

    /** "id-id-x-ide-local" dan "id-id-x-ide-network" adalah suara yang sama. */
    private fun baseCode(name: String): String =
        name.lowercase().removeSuffix("-local").removeSuffix("-network").removeSuffix("#local").removeSuffix("#network")

    private fun guessGender(name: String, features: Set<String>): String {
        val all = (name + " " + features.joinToString(" ")).lowercase()
        return when {
            Regex("female|wanita|perempuan").containsMatchIn(all) -> "wanita"
            Regex("(^|[^e])male|pria|laki").containsMatchIn(all) -> "pria"
            else -> ""
        }
    }
}
