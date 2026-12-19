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
