/**
 * Berbagi teks (struk atau daftar belanja) ke WhatsApp atau aplikasi lain.
 * Di HP, menu bagikan bawaan (Web Share API) dipakai lebih dulu karena bisa
 * memilih WhatsApp, Telegram, atau SMS. Kalau tidak tersedia, WhatsApp dibuka
 * lewat tautan wa.me.
 */
export function whatsappUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** Struk sebagai teks rapi untuk chat. Tiga tanda petik membuat WhatsApp memakai huruf mono. */
export function receiptMessage(lines) {
  return '```\n' + lines.map((l) => l.text.trimEnd()).join('\n') + '\n```'
}

/** @returns {Promise<'shared' | 'opened' | 'cancelled'>} */
export async function shareText(text, title) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text })
      return 'shared'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
    }
  }
  window.open(whatsappUrl(text), '_blank', 'noopener')
  return 'opened'
}
