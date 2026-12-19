/**
 * Membacakan teks dengan suara bawaan browser (Speech Synthesis). Gratis dan offline
 * di sebagian besar perangkat Android karena memakai mesin suara HP.
 */
export function speak(text) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'id-ID'
  utterance.rate = 1.05
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('id'))
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
}

/**
 * Seperti speak(), tetapi menunggu sampai selesai diucapkan. Dipakai mode tanpa
 * layar supaya mikrofon baru dibuka lagi setelah aplikasi selesai bicara
 * (kalau tidak, suara aplikasi sendiri ikut terdengar sebagai perintah).
 */
export function speakAsync(text) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis || !text) return resolve()
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'id-ID'
    utterance.rate = 1.05
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('id'))
    if (voice) utterance.voice = voice
    // Cadangan bila peristiwa "end" tidak pernah datang (terjadi di sebagian browser).
    const fallback = setTimeout(resolve, 1500 + text.length * 90)
    utterance.onend = utterance.onerror = () => {
      clearTimeout(fallback)
      resolve()
    }
    window.speechSynthesis.speak(utterance)
  })
}
