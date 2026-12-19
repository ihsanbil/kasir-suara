// Jembatan Wara versi aplikasi Android.
//
// Dijalankan sebelum halaman Wara dimuat. Tampilan Wara ditulis untuk browser,
// dan beberapa fitur browser tidak ada di WebView Android. Skrip ini mengisinya
// dengan fitur Android asli lewat plugin "wara", tanpa mengubah kode web:
// - SpeechRecognition (Web Speech API) memakai SpeechRecognizer Android
// - window.print() memakai layanan cetak Android
// - unduhan (<a download>) disimpan ke folder Download
// - tautan luar (WhatsApp, telepon, peta) dibuka di aplikasinya
;(function () {
  'use strict'
  if (window.__WARA_BRIDGE__) return
  window.__WARA_BRIDGE__ = true
  window.__WARA_APP__ = { platform: 'android' }

  function invoke(cmd, args) {
    var internals = window.__TAURI_INTERNALS__
    if (!internals) return Promise.reject(new Error('Tauri belum siap'))
    return internals.invoke(cmd, args || {})
  }

  // --- Penanda WebView -------------------------------------------------------
  // Wara web memperingatkan bila dibuka di WebView aplikasi lain ("; wv").
  // Di sini WebView adalah aplikasi Wara sendiri, jadi penanda itu disembunyikan.
  try {
    var ua = navigator.userAgent.replace('; wv)', ')')
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: function () { return ua }, configurable: true })
  } catch (e) {}

  // --- Service worker ----------------------------------------------------------
  // Semua file sudah ada di dalam APK, jadi service worker PWA tidak dipakai.
  try {
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register = function () {
        return new Promise(function () {})
      }
    }
  } catch (e) {}

  // --- Pengenalan suara ---------------------------------------------------------
  // WebView Android punya webkitSpeechRecognition, tapi tidak pernah mendengar
  // apa pun. Jadi selalu diganti dengan pengenal suara Android.
  {
    var SpeechRecognition = function SpeechRecognition() {
      this.lang = 'id-ID'
      this.interimResults = false
      this.continuous = false
      this.maxAlternatives = 1
      this._listeners = {}
      this._session = 0
      this._active = false
    }
    var SR = SpeechRecognition.prototype

    SR.addEventListener = function (type, fn) {
      ;(this._listeners[type] = this._listeners[type] || []).push(fn)
    }
    SR.removeEventListener = function (type, fn) {
      var list = this._listeners[type] || []
      var i = list.indexOf(fn)
      if (i >= 0) list.splice(i, 1)
    }
    SR._emit = function (type, extra) {
      var ev = extra || {}
      ev.type = type
      ev.target = this
      ev.currentTarget = this
      var handler = this['on' + type]
      try {
        if (typeof handler === 'function') handler.call(this, ev)
      } catch (err) {
        console.error(err)
      }
      ;(this._listeners[type] || []).slice().forEach(function (fn) {
        try {
          fn.call(this, ev)
        } catch (err) {
          console.error(err)
        }
      }, this)
    }

    function makeResult(alternatives, confidences, isFinal) {
      var result = alternatives.map(function (text, i) {
        return { transcript: text, confidence: confidences && confidences[i] != null ? confidences[i] : 0 }
      })
      result.isFinal = isFinal
      result.item = function (i) {
        return result[i]
      }
      return result
    }

    SR.start = function () {
      if (this._active) throw new DOMException('Pengenalan suara sudah berjalan', 'InvalidStateError')
      var self = this
      var core = window.__TAURI__ && window.__TAURI__.core
      if (!core || !core.Channel) {
        setTimeout(function () {
          self._emit('error', { error: 'service-not-allowed', message: 'Tauri belum siap' })
          self._emit('end')
        })
        return
      }
      this._active = true
      var session = ++this._session
      var channel = new core.Channel()
      var finished = false
      function finish() {
        if (finished) return
        finished = true
        if (self._session === session) self._active = false
        self._emit('end')
      }
      channel.onmessage = function (msg) {
        if (finished || !msg) return
        switch (msg.type) {
          case 'result': {
            var result = makeResult(msg.alternatives || [], msg.confidences, !!msg.final)
            if (!result.isFinal && !self.interimResults) return
            var list = [result]
            list.item = function (i) {
              return list[i]
            }
            self._emit('result', { resultIndex: 0, results: list })
            break
          }
          case 'error':
            self._emit('error', { error: msg.error, message: msg.error })
            break
          case 'end':
            finish()
            break
          default:
            self._emit(msg.type)
        }
      }
      invoke('plugin:wara|listen', {
        lang: this.lang || 'id-ID',
        maxResults: Math.max(1, this.maxAlternatives | 0),
        interim: true,
        channel: channel,
      }).catch(function (err) {
        self._emit('error', { error: 'service-not-allowed', message: String(err) })
        finish()
      })
    }
    SR.stop = function () {
      if (this._active) invoke('plugin:wara|halt').catch(function () {})
    }
    SR.abort = function () {
      if (this._active) invoke('plugin:wara|cancel').catch(function () {})
    }

    window.SpeechRecognition = SpeechRecognition
    window.webkitSpeechRecognition = SpeechRecognition
  }


  // --- Membacakan teks (Speech Synthesis) ---------------------------------------
  // WebView Android tidak bersuara lewat speechSynthesis, jadi dipakai
  // TextToSpeech Android (mesin suara HP, gratis dan bisa offline).
  ;(function () {
    var VOICE = { name: 'Suara Android', lang: 'id-ID', voiceURI: 'android', localService: true, default: true }
    function Utterance(text) {
      this.text = text == null ? '' : String(text)
      this.lang = 'id-ID'
      this.rate = 1
      this.pitch = 1
      this.volume = 1
      this.voice = null
      this._listeners = {}
    }
    Utterance.prototype.addEventListener = SR_add
    Utterance.prototype.removeEventListener = SR_remove
    function SR_add(type, fn) {
      ;(this._listeners[type] = this._listeners[type] || []).push(fn)
    }
    function SR_remove(type, fn) {
      var list = this._listeners[type] || []
      var i = list.indexOf(fn)
      if (i >= 0) list.splice(i, 1)
    }
    function fire(target, type, extra) {
      var ev = extra || {}
      ev.type = type
      ev.target = target
      ev.utterance = target
      try {
        if (typeof target['on' + type] === 'function') target['on' + type](ev)
      } catch (err) {
        console.error(err)
      }
      ;(target._listeners[type] || []).slice().forEach(function (fn) {
        try {
          fn.call(target, ev)
        } catch (err) {
          console.error(err)
        }
      })
    }

    var queue = []
    var current = null
    var synth = {
      speaking: false,
      pending: false,
      paused: false,
      onvoiceschanged: null,
      getVoices: function () {
        return [VOICE]
      },
      addEventListener: function () {},
      removeEventListener: function () {},
      speak: function (u) {
        if (!u) return
        var app = window.__WARA_APP__ || {}
        if (Date.now() < (app.quietTotalUntil || 0) && /^\s*total\b/i.test(u.text || '')) {
          app.quietTotalUntil = 0
          setTimeout(function () {
            fire(u, 'end', { elapsedTime: 0 })
          })
          return
        }
        queue.push(u)
        synth.pending = queue.length > 0 && !!current
        if (!current) next()
      },
      cancel: function () {
        var was = current
        queue = []
        current = null
        synth.speaking = false
        synth.pending = false
        invoke('plugin:wara|hush').catch(function () {})
        if (was) fire(was, 'end', { elapsedTime: 0 })
      },
      pause: function () {},
      resume: function () {},
    }
    function next() {
      var u = queue.shift()
      synth.pending = queue.length > 0
      if (!u) {
        current = null
        synth.speaking = false
        return
      }
      current = u
      synth.speaking = true
      var core = window.__TAURI__ && window.__TAURI__.core
      if (!core || !core.Channel) {
        fire(u, 'error', { error: 'synthesis-unavailable' })
        return next()
      }
      var done = false
      var channel = new core.Channel()
      function finish(type, extra) {
        if (done) return
        done = true
        if (current === u) {
          fire(u, type, extra)
          next()
        }
      }
      channel.onmessage = function (msg) {
        if (!msg || current !== u) return
        if (msg.type === 'start') fire(u, 'start')
        else if (msg.type === 'end') finish('end', { elapsedTime: 0 })
        else if (msg.type === 'error') finish('error', { error: msg.error || 'synthesis-failed' })
      }
      invoke('plugin:wara|speak', {
        text: u.text,
        lang: (u.voice && u.voice.lang) || u.lang || 'id-ID',
        rate: Number(u.rate) || 1,
        pitch: Number(u.pitch) || 1,
        channel: channel,
      }).catch(function (err) {
        finish('error', { error: 'synthesis-failed', message: String(err) })
      })
    }

    try {
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true })
    } catch (e) {
      window.speechSynthesis = synth
    }
    window.SpeechSynthesisUtterance = Utterance
  })()

  // --- Tautan luar -----------------------------------------------------------
  function absolute(href) {
    try {
      return new URL(href, location.href)
    } catch (e) {
      return null
    }
  }
  function isExternal(href) {
    var u = absolute(href)
    if (!u) return false
    if (u.protocol === 'blob:' || u.protocol === 'data:' || u.protocol === 'javascript:') return false
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return true
    return u.host !== location.host
  }
  function openExternal(href) {
    var url = absolute(href).href
    invoke('plugin:opener|open_url', { url: url }).catch(function () {
      location.href = url
    })
  }

  var originalOpen = window.open
  window.open = function (url) {
    if (url && isExternal(String(url))) {
      openExternal(String(url))
      return null
    }
    return originalOpen.apply(window, arguments)
  }

  // --- Unduhan -----------------------------------------------------------------
  // Tautan blob dibatalkan halaman setelah sedetik, padahal file baru dibaca
  // setelahnya. Pembatalan ditunda supaya file sempat disimpan.
  var originalRevoke = URL.revokeObjectURL.bind(URL)
  URL.revokeObjectURL = function (url) {
    setTimeout(function () {
      originalRevoke(url)
    }, 60000)
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader()
      reader.onload = function () {
        var s = String(reader.result)
        resolve(s.slice(s.indexOf(',') + 1))
      }
      reader.onerror = function () {
        reject(reader.error)
      }
      reader.readAsDataURL(blob)
    })
  }

  function saveAnchor(a) {
    var name = a.getAttribute('download') || (absolute(a.href) || {}).pathname || 'wara'
    name = String(name).split('/').pop() || 'wara'
    fetch(a.href)
      .then(function (r) {
        return r.blob()
      })
      .then(function (blob) {
        return blobToBase64(blob).then(function (data) {
          return invoke('plugin:wara|save', { name: name, data: data, mime: blob.type || 'application/octet-stream' })
        })
      })
      .catch(function (err) {
        alert('File tidak bisa disimpan. ' + (err && err.message ? err.message : err))
      })
  }

  var originalClick = HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && this.href) return saveAnchor(this)
    if (this.href && isExternal(this.href)) return openExternal(this.href)
    return originalClick.call(this)
  }

  document.addEventListener(
    'click',
    function (e) {
      if (e.defaultPrevented && !e.isTrusted) return
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null
      if (!a) return
      if (a.hasAttribute('download')) {
        e.preventDefault()
        saveAnchor(a)
      } else if (isExternal(a.href)) {
        e.preventDefault()
        openExternal(a.href)
      }
    },
    true,
  )

  // --- Cetak -----------------------------------------------------------------------
  window.print = function () {
    invoke('plugin:wara|print', { title: document.title || 'Wara' }).catch(function (err) {
      alert('Tidak bisa mencetak. ' + (err && err.message ? err.message : err))
    })
  }

  // --- Konfirmasi QRIS dari notifikasi pembayaran --------------------------------
  // Saat kode QRIS bernominal tampil di Kasir dan notifikasi "uang masuk" dengan
  // nominal yang sama datang dari aplikasi dompet atau bank, transaksi disimpan
  // otomatis setelah hitungan mundur (bisa dibatalkan).
  var HIJAU = '#0E5A4A'
  var KUNING = '#F4B400'
  var IKON_CEK =
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>'
  var IKON_LONCENG =
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M3.3 15.3A1 1 0 0 0 4 17h16a1 1 0 0 0 .7-1.7C19.4 14 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.4 6-2.7 7.3"/></svg>'

  function rupiah(n) {
    return 'Rp' + Number(n).toLocaleString('id-ID')
  }
  function digitsOf(text) {
    var d = String(text || '').replace(/[^0-9]/g, '')
    return d ? parseInt(d, 10) : 0
  }

  var banner = null
  var bannerTimer = null
  function closeBanner() {
    clearInterval(bannerTimer)
    bannerTimer = null
    if (banner) banner.remove()
    banner = null
  }
  function showBanner(opts) {
    closeBanner()
    var box = document.createElement('div')
    box.setAttribute('role', 'alert')
    box.style.cssText =
      'position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:2147483000;' +
      'background:' + (opts.dark ? HIJAU : '#fff') + ';color:' + (opts.dark ? '#fff' : '#1B2A24') + ';' +
      'border-radius:18px;padding:16px;box-shadow:0 12px 32px rgba(0,0,0,.25);font-family:inherit;' +
      'display:flex;flex-direction:column;gap:12px;max-width:520px;margin:0 auto;font-size:17px;line-height:1.4'
    var head = document.createElement('div')
    head.style.cssText = 'display:flex;gap:12px;align-items:flex-start'
    var icon = document.createElement('span')
    icon.style.cssText = 'flex:none;color:' + (opts.dark ? KUNING : HIJAU)
    icon.innerHTML = opts.icon
    var words = document.createElement('div')
    var strong = document.createElement('div')
    strong.style.cssText = 'font-weight:700;font-size:19px'
    strong.textContent = opts.title
    words.appendChild(strong)
    if (opts.text) {
      var small = document.createElement('div')
      small.className = 'wara-banner-text'
      small.style.cssText = 'opacity:.85;margin-top:2px'
      small.textContent = opts.text
      words.appendChild(small)
    }
    head.appendChild(icon)
    head.appendChild(words)
    box.appendChild(head)
    if (opts.buttons && opts.buttons.length) {
      var row = document.createElement('div')
      row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap'
      opts.buttons.forEach(function (b) {
        var btn = document.createElement('button')
        btn.type = 'button'
        btn.textContent = b.label
        btn.style.cssText =
          'min-height:48px;padding:0 18px;border-radius:12px;font:inherit;font-weight:700;border:none;cursor:pointer;' +
          (b.primary
            ? 'background:' + (opts.dark ? KUNING : HIJAU) + ';color:' + (opts.dark ? '#1B2A24' : '#fff')
            : 'background:transparent;color:inherit;border:2px solid currentColor;opacity:.9')
        btn.addEventListener('click', function () {
          b.onClick && b.onClick()
        })
        row.appendChild(btn)
        b.el = btn
      })
      box.appendChild(row)
    }
    document.body.appendChild(box)
    banner = box
    return box
  }

  /** Kode QRIS bernominal yang sedang tampil, beserta tombol simpan transaksinya. */
  function visibleQris() {
    var imgs = document.querySelectorAll('img[alt^="Kode QRIS"]')
    var found = null
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i]
      if (!img.offsetParent && img.getClientRects().length === 0) continue
      var form = img.closest('form')
      var submit = form ? form.querySelector('button[type="submit"]') : null
      var info = { amount: digitsOf(img.getAttribute('alt')), submit: submit }
      if (submit) return info
      if (!found) found = info
    }
    if (found && !found.submit) {
      // QRIS layar penuh: tombol simpannya ada di formulir di belakang lembar.
      var any = document.querySelector('form button[type="submit"]')
      var other = document.querySelector('form img[alt^="Kode QRIS"]')
      if (other) found.submit = other.closest('form').querySelector('button[type="submit"]') || any
    }
    return found
  }

  /** Tutup lembar QRIS layar penuh supaya bilah konfirmasi terlihat. */
  function closeQrisSheets() {
    document.querySelectorAll('dialog[open]').forEach(function (d) {
      if (!d.querySelector('img[alt^="Kode QRIS"]')) return
      var b = d.querySelector('button[aria-label="Tutup"]')
      if (b) b.click()
      else d.close()
    })
  }

  // Setelah transaksi QRIS disimpan otomatis, bacaan "Total ..." dari halaman
  // dilewati supaya yang terdengar kalimat Suara Wara.
  window.__WARA_APP__.quietTotalUntil = 0

  /** Bacakan kalimat Suara Wara untuk pembayaran ini (bila halaman yang bertugas). */
  function announcePayment(p, parsed) {
    if (!p.speakByPage) return
    invoke('plugin:wara|announce', { amount: parsed.amount, name: parsed.name || null }).catch(function () {})
  }

  var seen = {}
  function onPayment(p) {
    if (!p || seen[p.id]) return
    seen[p.id] = true
    if (Date.now() - Number(p.time || 0) > 2 * 60 * 1000) return
    var parsed = { amount: Number(p.amount) || 0, name: p.name || '' }
    if (!(parsed.amount > 0)) return
    var qris = visibleQris()
    var sumber = (parsed.name ? 'dari ' + parsed.name + ' ' : '') + (p.app ? 'lewat ' + p.app : '')
    sumber = sumber.trim()
    if (qris && qris.amount === parsed.amount && qris.submit && !qris.submit.disabled) {
      // Satu alur: QR berubah jadi centang di tempatnya, transaksi langsung
      // tersimpan, lalu layar "Transaksi tersimpan" menampilkan pembayarannya.
      closeBanner()
      playSuccess(function () {
        closeQrisSheets()
        var now = visibleQris()
        if (now && now.submit && !now.submit.disabled) {
          pendingHero = { amount: parsed.amount, name: parsed.name, app: p.app || '', until: Date.now() + 10000 }
          window.__WARA_APP__.quietTotalUntil = Date.now() + 8000
          now.submit.click()
        }
        // Kalimat Suara Wara dibacakan paling akhir, sesudah transaksi tersimpan.
        setTimeout(function () {
          announcePayment(p, parsed)
        }, 400)
      })
      return
    }
    announcePayment(p, parsed)
    showBanner({
      dark: true,
      icon: IKON_LONCENG,
      title: 'Uang masuk ' + rupiah(parsed.amount),
      text: sumber ? sumber.charAt(0).toUpperCase() + sumber.slice(1) : '',
      buttons: [{ label: 'Oke', primary: true, onClick: closeBanner }],
    })
    bannerTimer = setTimeout(closeBanner, 10000)
  }


  // --- Tampilan QRIS: menunggu pembayaran, lalu berhasil --------------------------
  ;(function addQrisStyle() {
    var st = document.createElement('style')
    st.textContent =
      '@keyframes wara-jalan{to{stroke-dashoffset:-240}}' +
      '@keyframes wara-putar{to{transform:rotate(360deg)}}' +
      '@keyframes wara-gores{to{stroke-dashoffset:0}}' +
      '@keyframes wara-pantul{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}' +
      '.wara-cincin rect{fill:none;stroke:' + HIJAU + ';stroke-width:4;stroke-linecap:round;stroke-dasharray:60 180;animation:wara-jalan 1.6s linear infinite}' +
      '.wara-cincin.ok rect{stroke-dasharray:none;animation:none;transition:stroke .2s;stroke:' + HIJAU + '}' +
      '.wara-cincin.cepat rect{animation-duration:.35s}' +
      '.wara-titik{width:14px;height:14px;border-radius:999px;border:2.5px solid ' + HIJAU + ';border-right-color:transparent;animation:wara-putar .9s linear infinite;flex:none}' +
      '.wara-centang{animation:wara-pantul .45s ease-out both}' +
      '.wara-centang path{stroke-dasharray:40;stroke-dashoffset:40;animation:wara-gores .35s .2s ease-out forwards}' +
      '@media (prefers-reduced-motion: reduce){.wara-cincin rect,.wara-titik,.wara-centang,.wara-centang path{animation:none!important;stroke-dashoffset:0}}'
    ;(document.head || document.documentElement).appendChild(st)
  })()

  var rings = [] // { img, ring, pill, host }
  var ringLoop = 0

  function placeRings() {
    ringLoop = 0
    rings = rings.filter(function (r) {
      var alive = r.img.isConnected && (r.img.offsetParent || r.img.getClientRects().length)
      if (!alive) {
        r.ring.remove()
        r.pill.remove()
      }
      return alive
    })
    rings.forEach(function (r) {
      var b = r.img.getBoundingClientRect()
      var pad = 10
      r.ring.style.left = b.left - pad + 'px'
      r.ring.style.top = b.top - pad + 'px'
      r.ring.style.width = b.width + pad * 2 + 'px'
      r.ring.style.height = b.height + pad * 2 + 'px'
      r.pill.style.left = b.left + b.width / 2 + 'px'
      r.pill.style.top = b.bottom + pad + 6 + 'px'
    })
    if (rings.length) ringLoop = requestAnimationFrame(placeRings)
  }

  function decorateQris() {
    var imgs = document.querySelectorAll('img[alt^="Kode QRIS"]')
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i]
      if (img.__waraRing) continue
      if (!img.offsetParent && !img.getClientRects().length) continue
      img.__waraRing = true
      var host = img.closest('dialog') || document.body
      var ring = document.createElement('div')
      ring.className = 'wara-cincin'
      ring.setAttribute('aria-hidden', 'true')
      ring.style.cssText = 'position:fixed;pointer-events:none;z-index:2147482000'
      ring.innerHTML =
        '<svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" style="overflow:visible">' +
        '<rect x="2" y="2" width="96" height="96" rx="10" vector-effect="non-scaling-stroke" pathLength="240"/></svg>'
      var pill = document.createElement('div')
      pill.style.cssText =
        'position:fixed;transform:translateX(-50%);z-index:2147482001;display:flex;align-items:center;gap:8px;white-space:nowrap;' +
        'background:#fff;color:#1B2A24;border:1px solid #D5DED9;border-radius:999px;padding:4px 6px 4px 12px;font:inherit;font-size:15px;box-shadow:0 4px 12px rgba(0,0,0,.08)'
      pill.innerHTML = '<span class="wara-titik"></span><span>Menunggu pembayaran</span>'
      var paid = document.createElement('button')
      paid.type = 'button'
      paid.textContent = 'Sudah dibayar'
      paid.style.cssText = 'min-height:34px;padding:0 12px;border-radius:999px;border:none;background:#E3EFEA;color:' + HIJAU + ';font:inherit;font-weight:700'
      paid.addEventListener('click', function () {
        closeQrisSheets()
        var now = visibleQris()
        if (now && now.submit && !now.submit.disabled) now.submit.click()
      })
      pill.appendChild(paid)
      host.appendChild(ring)
      host.appendChild(pill)
      rings.push({ img: img, ring: ring, pill: pill, host: host })
    }
    if (rings.length && !ringLoop) ringLoop = requestAnimationFrame(placeRings)
  }

  /** QR berubah jadi centang: cincin berputar cepat, menutup, centang tergambar. */
  function playSuccess(done) {
    var live = rings.filter(function (r) {
      return r.img.isConnected
    })
    if (!live.length) return done()
    live.forEach(function (r) {
      r.ring.classList.add('cepat')
      r.pill.innerHTML = '<span style="font-weight:700;color:' + HIJAU + '">Pembayaran masuk</span>'
    })
    setTimeout(function () {
      live.forEach(function (r) {
        r.ring.classList.remove('cepat')
        r.ring.classList.add('ok')
        var b = r.img.getBoundingClientRect()
        var size = Math.max(72, Math.min(160, b.width * 0.55))
        var badge = document.createElement('div')
        badge.style.cssText =
          'position:absolute;left:50%;top:50%;width:' + size + 'px;height:' + size + 'px;margin:-' + size / 2 + 'px 0 0 -' + size / 2 + 'px;' +
          'border-radius:999px;background:' + HIJAU + ';display:grid;place-items:center;box-shadow:0 0 0 ' + Math.max(b.width, b.height) + 'px rgba(255,255,255,.82)'
        badge.className = 'wara-centang'
        badge.innerHTML =
          '<svg width="55%" height="55%" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="40"/></svg>'
        r.ring.style.overflow = 'hidden'
        r.ring.style.borderRadius = '14px'
        r.ring.appendChild(badge)
      })
      setTimeout(done, 750)
    }, 450)
  }

  // Layar "Transaksi tersimpan" dari halaman diberi keterangan pembayaran QRIS
  // dan tautan kecil untuk membatalkan bila ternyata bukan pembayaran ini.
  var pendingHero = null
  function decorateSaved() {
    if (!pendingHero || Date.now() > pendingHero.until) return
    var dlg = Array.prototype.find.call(document.querySelectorAll('dialog[open]'), function (d) {
      return /Transaksi tersimpan/.test(d.textContent || '') && !d.querySelector('#wara-hero')
    })
    if (!dlg) return
    var info = pendingHero
    pendingHero = null
    var sale = (window.__WARA_APP__ || {}).lastSale
    var hero = document.createElement('div')
    hero.id = 'wara-hero'
    hero.style.cssText = 'display:flex;align-items:center;gap:14px;padding:14px 16px;margin:0 0 8px;border-radius:16px;background:#E3EFEA;color:#1B2A24'
    hero.innerHTML =
      '<span class="wara-centang" style="flex:none;width:52px;height:52px;border-radius:999px;background:' + HIJAU + ';display:grid;place-items:center">' +
      '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="40"/></svg></span>' +
      '<div style="min-width:0"><div class="wara-hero-judul" style="font-weight:800;font-size:20px"></div><div class="wara-hero-sub" style="opacity:.75"></div></div>'
    hero.querySelector('.wara-hero-judul').textContent = 'QRIS ' + rupiah(info.amount) + ' masuk'
    hero.querySelector('.wara-hero-sub').textContent = [info.name ? 'dari ' + info.name : '', info.app ? 'lewat ' + info.app : ''].filter(Boolean).join(' ')
    var body = dlg.querySelector('form') || dlg.firstElementChild || dlg
    var target = body.children[1] || body.firstElementChild
    if (target && target.parentNode) target.parentNode.insertBefore(hero, target)
    else body.prepend(hero)

    var app = window.__WARA_APP__ || {}
    if (!sale || !app.voidTransaction) return
    var undo = document.createElement('div')
    undo.style.cssText = 'text-align:center;margin-top:10px;font-size:15px'
    function showLink() {
      undo.innerHTML = ''
      var a = document.createElement('button')
      a.type = 'button'
      a.textContent = 'Bukan pembayaran ini? Batalkan'
      a.style.cssText = 'background:none;border:none;color:#B3412E;font:inherit;text-decoration:underline;min-height:40px'
      a.addEventListener('click', askUndo)
      undo.appendChild(a)
    }
    function askUndo() {
      undo.innerHTML = ''
      undo.appendChild(el('div', 'margin-bottom:8px', 'Batalkan transaksi ini dan kembalikan stoknya?'))
      var row = el('div', 'display:flex;gap:8px;justify-content:center')
      var no = el('button', btnCss(false) + ';min-height:44px', 'Tidak')
      no.type = 'button'
      no.addEventListener('click', showLink)
      var yes = el('button', 'min-height:44px;padding:0 18px;border-radius:12px;border:none;background:#B3412E;color:#fff;font:inherit;font-weight:700', 'Ya, batalkan')
      yes.type = 'button'
      yes.addEventListener('click', function () {
        yes.disabled = true
        app
          .voidTransaction(sale.id)
          .then(function () {
            var close = Array.prototype.find.call(dlg.querySelectorAll('button'), function (b) {
              return b.textContent.trim() === 'Transaksi baru'
            })
            if (close) close.click()
            showBanner({ dark: true, icon: IKON_CEK, title: 'Transaksi dibatalkan', text: 'Stoknya sudah dikembalikan.' })
            bannerTimer = setTimeout(closeBanner, 3500)
          })
          .catch(function (err) {
            yes.disabled = false
            alert('Gagal membatalkan. ' + (err && err.message ? err.message : err))
          })
      })
      row.appendChild(no)
      row.appendChild(yes)
      undo.appendChild(row)
    }
    showLink()
    var foot = Array.prototype.find.call(dlg.querySelectorAll('button'), function (b) {
      return b.textContent.trim() === 'Transaksi baru'
    })
    if (foot && foot.parentNode) foot.parentNode.appendChild(undo)
    else dlg.appendChild(undo)
  }

  function startWatching() {
    var core = window.__TAURI__ && window.__TAURI__.core
    if (!core || !core.Channel) return
    var channel = new core.Channel()
    channel.onmessage = onPayment
    invoke('plugin:wara|watch', { channel: channel }).catch(function () {})
  }

  // Tawaran menyalakan izin, sekali per buka aplikasi, saat QRIS pertama tampil.
  var SNOOZE_KEY = 'wara-app:tawar-qris'
  var offered = false
  function maybeOffer() {
    if (offered || !visibleQris()) return
    offered = true
    try {
      if (Number(localStorage.getItem(SNOOZE_KEY) || 0) > Date.now()) return
    } catch (e) {}
    invoke('plugin:wara|notifstatus').then(function (st) {
      if (!st || st.granted || banner) return
      showBanner({
        dark: false,
        icon: IKON_LONCENG,
        title: 'Konfirmasi QRIS otomatis',
        text:
          'Izinkan Wara membaca notifikasi pembayaran dari aplikasi dompet atau bank. Begitu uang masuk, transaksi tersimpan sendiri.' +
          (st.restricted ? ' Bila tombolnya abu-abu, buka Info aplikasi Wara, ketuk titik tiga, pilih Izinkan setelan terbatas.' : ''),
        buttons: [
          {
            label: 'Nanti',
            onClick: function () {
              try {
                localStorage.setItem(SNOOZE_KEY, String(Date.now() + 7 * 24 * 3600 * 1000))
              } catch (e) {}
              closeBanner()
            },
          },
          {
            label: 'Izinkan',
            primary: true,
            onClick: function () {
              closeBanner()
              invoke('plugin:wara|notifsettings').catch(function () {})
            },
          },
        ],
      })
    }).catch(function () {})
  }


  // --- Layar "Aktifkan akses" ---------------------------------------------------
  // Muncul sekali setelah masuk akun bila ada akses yang belum menyala, dan bisa
  // dibuka lagi dari Pengaturan. Status diperbarui saat kembali dari setelan HP.
  function svg(paths) {
    return (
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      paths +
      '</svg>'
    )
  }
  var IKON = {
    perisai: svg('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>'),
    mikrofon: svg('<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>'),
    kamera: svg('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>'),
    lokasi: svg('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'),
    qris: svg('<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>'),
    cek: svg('<path d="M20 6 9 17l-5-5"/>'),
  }
  var AKSES = [
    { key: 'microphone', icon: 'mikrofon', label: 'Mikrofon', hint: 'Kasir suara' },
    { key: 'camera', icon: 'kamera', label: 'Kamera', hint: 'Pindai QR, foto nota, cek uang' },
    { key: 'location', icon: 'lokasi', label: 'Lokasi', hint: 'Peta jualan keliling' },
    { key: 'payments', icon: 'qris', label: 'Notifikasi pembayaran', hint: 'QRIS terkonfirmasi sendiri' },
  ]
  var AKSES_NANTI = 'wara-app:akses-nanti'
  var accessModal = null
  var accessState = null

  function allGranted(st) {
    return AKSES.every(function (a) {
      return st && st[a.key] === 'granted'
    })
  }
  function readAccess() {
    return invoke('plugin:wara|access').then(function (st) {
      accessState = st
      if (accessModal) renderAccess()
      return st
    })
  }
  function askOne(key) {
    if (key === 'payments') return invoke('plugin:wara|notifsettings').catch(function () {})
    if (accessState && accessState[key] === 'denied') return invoke('plugin:wara|appsettings').catch(function () {})
    return invoke('plugin:wara|grant', { names: [key] }).then(function (st) {
      accessState = st
      renderAccess()
    })
  }
  function askAll() {
    var runtime = ['microphone', 'camera', 'location'].filter(function (k) {
      return accessState && accessState[k] !== 'granted' && accessState[k] !== 'denied'
    })
    var step = runtime.length ? invoke('plugin:wara|grant', { names: runtime }) : readAccess()
    step
      .then(function (st) {
        accessState = st
        renderAccess()
        if (st.payments !== 'granted') return invoke('plugin:wara|notifsettings')
      })
      .catch(function () {})
  }
  function closeAccess(snooze) {
    if (snooze) {
      try {
        localStorage.setItem(AKSES_NANTI, String(Date.now() + 3 * 24 * 3600 * 1000))
      } catch (e) {}
    }
    if (accessModal) accessModal.remove()
    accessModal = null
  }
  function btnCss(primary) {
    return (
      'min-height:48px;padding:0 18px;border-radius:12px;font:inherit;font-weight:700;cursor:pointer;' +
      (primary ? 'background:' + HIJAU + ';color:#fff;border:none' : 'background:transparent;color:' + HIJAU + ';border:2px solid ' + HIJAU)
    )
  }
  function renderAccess() {
    if (!accessModal || !accessState) return
    var card = accessModal.firstChild
    card.innerHTML = ''
    var head = document.createElement('div')
    head.style.cssText = 'display:flex;align-items:center;gap:12px'
    head.innerHTML =
      '<span style="display:grid;place-items:center;width:48px;height:48px;border-radius:14px;background:#E3EFEA;color:' + HIJAU + '">' + IKON.perisai + '</span>'
    var title = document.createElement('div')
    title.innerHTML = '<div style="font-weight:800;font-size:21px">Aktifkan akses</div><div style="opacity:.7">Supaya semua fitur Wara jalan</div>'
    head.appendChild(title)
    card.appendChild(head)

    var list = document.createElement('div')
    list.style.cssText = 'display:flex;flex-direction:column;gap:8px'
    AKSES.forEach(function (a) {
      var on = accessState[a.key] === 'granted'
      var row = document.createElement('div')
      row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:' + (on ? '#E3EFEA' : '#F4F6F5')
      var ic = document.createElement('span')
      ic.style.cssText = 'flex:none;color:' + HIJAU
      ic.innerHTML = IKON[a.icon]
      var words = document.createElement('div')
      words.style.cssText = 'flex:1;min-width:0'
      words.innerHTML = '<div style="font-weight:700"></div><div style="opacity:.65;font-size:15px"></div>'
      words.firstChild.textContent = a.label
      words.lastChild.textContent = a.hint
      row.appendChild(ic)
      row.appendChild(words)
      if (on) {
        var ok = document.createElement('span')
        ok.setAttribute('aria-label', 'Sudah aktif')
        ok.style.cssText = 'display:grid;place-items:center;width:36px;height:36px;border-radius:999px;background:' + HIJAU + ';color:#fff'
        ok.innerHTML = IKON.cek
        row.appendChild(ok)
      } else {
        var b = document.createElement('button')
        b.type = 'button'
        b.textContent = accessState[a.key] === 'denied' ? 'Setelan' : 'Izinkan'
        b.style.cssText = btnCss(false) + ';min-height:44px;padding:0 14px'
        b.addEventListener('click', function () {
          askOne(a.key)
        })
        row.appendChild(b)
      }
      list.appendChild(row)
    })
    card.appendChild(list)

    if (accessState.payments !== 'granted' && accessState.restricted) {
      var tip = document.createElement('div')
      tip.style.cssText = 'font-size:14px;opacity:.7'
      tip.textContent = 'Notifikasi pembayaran abu-abu? Info aplikasi Wara, titik tiga, Izinkan setelan terbatas.'
      card.appendChild(tip)
    }

    var row2 = document.createElement('div')
    row2.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap'
    var done = allGranted(accessState)
    if (!done) {
      var later = document.createElement('button')
      later.type = 'button'
      later.textContent = 'Nanti saja'
      later.style.cssText = btnCss(false)
      later.addEventListener('click', function () {
        closeAccess(true)
      })
      row2.appendChild(later)
    }
    var main = document.createElement('button')
    main.type = 'button'
    main.textContent = done ? 'Selesai' : 'Izinkan semua'
    main.style.cssText = btnCss(true)
    main.addEventListener('click', function () {
      if (done) closeAccess(false)
      else askAll()
    })
    row2.appendChild(main)
    card.appendChild(row2)
  }
  function openAccess() {
    if (accessModal) return
    var overlay = document.createElement('div')
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    overlay.setAttribute('aria-label', 'Aktifkan akses')
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483100;background:rgba(14,40,32,.55);display:flex;align-items:center;justify-content:center;padding:16px'
    var card = document.createElement('div')
    card.style.cssText =
      'width:100%;max-width:440px;max-height:100%;overflow:auto;background:#fff;color:#1B2A24;border-radius:22px;padding:20px;' +
      'display:flex;flex-direction:column;gap:16px;font-family:inherit;font-size:17px;line-height:1.35;box-shadow:0 20px 50px rgba(0,0,0,.3)'
    overlay.appendChild(card)
    document.body.appendChild(overlay)
    accessModal = overlay
    readAccess().catch(function () {
      closeAccess(false)
    })
  }
  window.__WARA_APP__.openAccess = openAccess

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && accessModal) readAccess().catch(function () {})
  })

  var accessChecked = false
  function maybeShowAccess() {
    if (accessChecked || !document.querySelector('nav[aria-label="Menu utama"]')) return
    accessChecked = true
    try {
      if (Number(localStorage.getItem(AKSES_NANTI) || 0) > Date.now()) return
    } catch (e) {}
    invoke('plugin:wara|access')
      .then(function (st) {
        if (!allGranted(st)) openAccess()
      })
      .catch(function () {})
  }


  // --- Layar "Suara Wara" -------------------------------------------------------
  // Pilih mesin suara dan suaranya (kartu beravatar), atur kecepatan dan tinggi
  // suara, dan ubah kalimat yang dibacakan saat QRIS masuk.
  var SAMPLE_DEFAULT = 'Halo, saya siap bantu jualan hari ini.'
  var voiceModal = null
  var vs = null // { settings, engines, voices, defaultEngine, sample, playing }

  ;(function addStyle() {
    var st = document.createElement('style')
    st.textContent =
      '@keyframes wara-mulut{0%,100%{transform:scaleY(.6)}50%{transform:scaleY(2.4)}}' +
      '@keyframes wara-angguk{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}' +
      '.wara-bicara .wara-mulut{transform-box:fill-box;transform-origin:center;animation:wara-mulut .28s ease-in-out infinite}' +
      '.wara-bicara .wara-avatar{animation:wara-angguk .6s ease-in-out infinite}' +
      '.wara-chip{min-height:40px;padding:0 14px;border-radius:999px;border:2px dashed ' + HIJAU + ';background:#fff;color:' + HIJAU + ';font:inherit;font-weight:700}' +
      '.wara-range{width:100%;accent-color:' + HIJAU + '}'
    ;(document.head || document.documentElement).appendChild(st)
  })()

  var WARNA_LATAR = ['#FDE7B0', '#CDEBDF', '#F7D3C6', '#D9E3F6', '#E8DAF4', '#F3E1C7']
  var WARNA_KULIT = ['#F1C7A1', '#D9A27A', '#E8B48C', '#B57B57']
  var WARNA_RAMBUT = ['#2B211C', '#4A3427', '#1E1E1E', '#6B4A33']
  var WARNA_BAJU = ['#0E5A4A', '#F4B400', '#C8553D', '#3D6BC8', '#7A4FA8', '#2F8F6B']
  var GAYA_WANITA = ['hijab', 'panjang', 'sanggul']
  var GAYA_PRIA = ['peci', 'pendek', 'ikal']
  var GAYA_SEMUA = ['hijab', 'pendek', 'panjang', 'peci', 'sanggul', 'ikal']
  var NAMA_WANITA = ['Mbak Sari', 'Mbak Ayu', 'Bu Wati', 'Mbak Rina', 'Mbak Lestari', 'Bu Ningsih']
  var NAMA_PRIA = ['Mas Bayu', 'Pak Joko', 'Mas Dimas', 'Mas Raka', 'Pak Darto', 'Mas Fajar']
  var NAMA_BURUNG = ['Kenari', 'Murai', 'Jalak', 'Nuri', 'Kutilang', 'Cucak', 'Perkutut', 'Merpati']

  function avatarSvg(i, gender, o) {
    o = o || {}
    var gaya = gender === 'wanita' ? GAYA_WANITA : gender === 'pria' ? GAYA_PRIA : GAYA_SEMUA
    var g = o.gaya || gaya[i % gaya.length]
    var bg = o.bg || WARNA_LATAR[i % WARNA_LATAR.length]
    var kulit = o.kulit || WARNA_KULIT[(i * 3) % WARNA_KULIT.length]
    var rambut = o.rambut || WARNA_RAMBUT[(i * 5) % WARNA_RAMBUT.length]
    var baju = o.baju || WARNA_BAJU[(i * 7) % WARNA_BAJU.length]
    var id = o.id || 'v' + i
    var belakang = '', depan = ''
    if (g === 'hijab') {
      belakang = '<path d="M10 64c0-15 8-25 22-25s22 10 22 25z" fill="' + baju + '"/>'
      depan =
        '<path d="M14 40c0-15 8-24 18-24s18 9 18 24c0 7-3 12-6 15l-3-1c3-4 4-9 4-14 0-9-6-15-13-15s-13 6-13 15c0 5 1 10 4 14l-3 1c-3-3-6-8-6-15z" fill="' + baju + '"/>'
    } else {
      belakang = '<path d="M13 64c1-10 8-15 19-15s18 5 19 15z" fill="' + baju + '"/>'
      if (g === 'panjang') {
        belakang = '<path d="M15 37c0-14 7-21 17-21s17 7 17 21v15c-4 3-9 4-17 4s-13-1-17-4z" fill="' + rambut + '"/>' + belakang
        depan = '<path d="M18 34c1-9 6-15 14-15s13 6 14 15c-5-6-9-8-14-8s-9 2-14 8z" fill="' + rambut + '"/>'
      } else if (g === 'sanggul') {
        depan = '<circle cx="32" cy="15" r="6" fill="' + rambut + '"/><path d="M18 33c0-10 6-15 14-15s14 5 14 15c-3-5-8-7-14-7s-11 2-14 7z" fill="' + rambut + '"/>'
      } else if (g === 'peci' || g === 'kopiah') {
        depan =
          '<path d="M18 33c0-9 6-14 14-14s14 5 14 14c-3-5-8-6-14-6s-11 1-14 6z" fill="' + rambut + '"/>' +
          (g === 'kopiah'
            ? '<path d="M19 27c0-6 6-10 13-10s13 4 13 10v2H19z" fill="#F7F7F2"/><path d="M19 27h26" stroke="#D8D8CF" stroke-width="1.5"/>'
            : '<path d="M20 26c0-5 5-8 12-8s12 3 12 8v3H20z" fill="#1E1E1E"/>')
      } else if (g === 'topi') {
        depan =
          '<path d="M18 33c0-9 6-14 14-14s14 5 14 14c-3-5-8-6-14-6s-11 1-14 6z" fill="' + rambut + '"/>' +
          '<path d="M18 27c0-6 6-10 14-10s14 4 14 10z" fill="' + baju + '"/><path d="M30 26h20c0 2-2 3-4 3H30z" fill="' + baju + '"/>'
      } else if (g === 'ikal') {
        depan =
          '<g fill="' + rambut + '"><circle cx="21" cy="27" r="5"/><circle cx="27" cy="22" r="5"/><circle cx="34" cy="21" r="5"/><circle cx="41" cy="24" r="5"/><circle cx="44" cy="30" r="4"/><circle cx="19" cy="32" r="4"/></g>'
      } else {
        depan = '<path d="M18 33c0-10 6-16 14-16s14 6 14 16c-3-5-8-7-14-7s-11 2-14 7z" fill="' + rambut + '"/>'
      }
    }
    return (
      '<svg class="wara-avatar" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">' +
      '<clipPath id="wara-bulat-' + id + '"><circle cx="32" cy="32" r="32"/></clipPath>' +
      '<g clip-path="url(#wara-bulat-' + id + ')">' +
      '<rect width="64" height="64" fill="' + bg + '"/>' + belakang +
      '<ellipse cx="32" cy="37" rx="13" ry="15" fill="' + kulit + '"/>' + depan +
      (o.mataBesar
        ? '<circle cx="26.5" cy="36" r="3" fill="#fff"/><circle cx="37.5" cy="36" r="3" fill="#fff"/><circle cx="27" cy="36.5" r="1.9" fill="#2B2B2B"/><circle cx="38" cy="36.5" r="1.9" fill="#2B2B2B"/>'
        : '<circle cx="26.5" cy="36" r="1.8" fill="#2B2B2B"/><circle cx="37.5" cy="36" r="1.8" fill="#2B2B2B"/>') +
      (o.kacamata
        ? '<g fill="none" stroke="#5A4636" stroke-width="1.6"><circle cx="26.5" cy="36" r="4"/><circle cx="37.5" cy="36" r="4"/><path d="M30.5 36h3"/></g>'
        : '') +
      '<circle cx="23" cy="42" r="2.6" fill="#E88C8C" opacity=".35"/><circle cx="41" cy="42" r="2.6" fill="#E88C8C" opacity=".35"/>' +
      (o.jenggot ? '<path d="M21 43c2 9 7 12 11 12s9-3 11-12c-3 3-7 4-11 4s-8-1-11-4z" fill="' + (o.jenggotWarna || '#9C9C9C') + '"/>' : '') +
      '<ellipse class="wara-mulut" cx="32" cy="45" rx="3.6" ry="1.4" fill="#8A3B2E"/>' +
      '</g></svg>'
    )
  }

  function voiceNick(v, i) {
    if (!v) return 'Bawaan HP'
    var namaW = 0, namaP = 0, burung = 0
    for (var k = 0; k < i; k++) {
      var g = vs.voices[k].gender
      if (g === 'wanita') namaW++
      else if (g === 'pria') namaP++
      else burung++
    }
    if (v.gender === 'wanita') return NAMA_WANITA[namaW % NAMA_WANITA.length]
    if (v.gender === 'pria') return NAMA_PRIA[namaP % NAMA_PRIA.length]
    return 'Suara ' + NAMA_BURUNG[burung % NAMA_BURUNG.length]
  }

  var IKON_SPEAKER = svg('<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>')
  var IKON_PUTAR = svg('<path d="M6 4l14 8-14 8z" fill="currentColor"/>')
  var IKON_AWAN = svg('<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>')
  var IKON_UNDUH = svg('<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>')
  var IKON_TUTUP = svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>')
  var IKON_TAMBAH = svg('<path d="M5 12h14"/><path d="M12 5v14"/>')


  // Karakter suara orisinal: avatar, jenis suara yang dicari, kecepatan, tinggi.
  var KARAKTER = [
    { id: 'haji', nama: 'Pak Haji', gender: 'pria', rate: 0.9, pitch: 0.8,
      av: { id: 'haji', gaya: 'kopiah', bg: '#CDEBDF', kulit: '#D9A27A', rambut: '#7A7A7A', baju: '#F7F7F2', jenggot: true } },
    { id: 'sari', nama: 'Mbak Sari', gender: 'wanita', rate: 1.05, pitch: 1.15,
      av: { id: 'sari', gaya: 'hijab', bg: '#F7D3C6', kulit: '#F1C7A1', baju: '#C8553D' } },
    { id: 'mbah', nama: 'Mbah Putri', gender: 'wanita', rate: 0.8, pitch: 1.0,
      av: { id: 'mbah', gaya: 'sanggul', bg: '#E8DAF4', kulit: '#E8B48C', rambut: '#BDBDBD', baju: '#7A4FA8', kacamata: true } },
    { id: 'bayu', nama: 'Mas Bayu', gender: 'pria', rate: 1.05, pitch: 0.95,
      av: { id: 'bayu', gaya: 'pendek', bg: '#D9E3F6', kulit: '#E8B48C', rambut: '#2B211C', baju: '#3D6BC8' } },
    { id: 'bocil', nama: 'Bocil', gender: '', rate: 1.15, pitch: 1.55,
      av: { id: 'bocil', gaya: 'topi', bg: '#FDE7B0', kulit: '#F1C7A1', rambut: '#4A3427', baju: '#F4B400', mataBesar: true } },
  ]
  var GAYA_BAHASA = [
    { id: 'indonesia', label: 'Indonesia', tpl: 'Alhamdulillah, {nominal} dari {nama} sudah masuk.' },
    { id: 'jawa', label: 'Jawa', tpl: 'Alhamdulillah, {nominal} saking {nama} sampun mlebet.' },
    { id: 'sunda', label: 'Sunda', tpl: 'Alhamdulillah, {nominal} ti {nama} parantos lebet.' },
    { id: 'betawi', label: 'Betawi', tpl: 'Alhamdulillah, {nominal} dari {nama} udah masuk nih.' },
  ]
  var KARAKTER_KEY = 'wara-app:karakter'

  /** Suara dasar untuk karakter: yang terpasang di HP, cocok jenisnya bila diketahui. */
  function baseVoiceFor(ch, idx) {
    var ready = vs.voices.filter(function (v) {
      return !v.notInstalled
    })
    var pool = ready.length ? ready : vs.voices
    if (!pool.length) return ''
    var offline = pool.filter(function (v) {
      return !v.network
    })
    if (offline.length) pool = offline
    var match = pool.filter(function (v) {
      return ch.gender && v.gender === ch.gender
    })
    var list = match.length ? match : pool
    return list[idx % list.length].name
  }

  function pickCharacter(ch, idx) {
    vs.character = ch.id
    vs.settings.voice = baseVoiceFor(ch, idx)
    vs.settings.rate = ch.rate
    vs.settings.pitch = ch.pitch
    try {
      localStorage.setItem(KARAKTER_KEY, ch.id)
    } catch (e) {}
  }

  function renderCharacters(card) {
    card.appendChild(el('div', 'font-weight:800', 'Karakter'))
    var row = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px')
    KARAKTER.forEach(function (ch, idx) {
      var picked = vs.character === ch.id
      var c = el(
        'div',
        'display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 8px 8px;border-radius:16px;cursor:pointer;text-align:center;' +
          'border:2px solid ' + (picked ? HIJAU : '#E1E7E4') + ';background:' + (picked ? '#E3EFEA' : '#fff'),
      )
      c.setAttribute('role', 'radio')
      c.setAttribute('aria-checked', picked ? 'true' : 'false')
      var av = el('div')
      av.innerHTML = avatarSvg(idx, ch.gender, ch.av)
      c.appendChild(av)
      c.appendChild(el('div', 'font-weight:700', ch.nama))
      var play = el('button', btnCss(true) + ';min-height:40px;width:100%;display:inline-flex;align-items:center;justify-content:center;gap:6px')
      play.type = 'button'
      play.setAttribute('aria-label', 'Dengar ' + ch.nama)
      play.innerHTML = IKON_PUTAR
      play.addEventListener('click', function (e) {
        e.stopPropagation()
        var save = { voice: vs.settings.voice, rate: vs.settings.rate, pitch: vs.settings.pitch }
        vs.settings.voice = baseVoiceFor(ch, idx)
        vs.settings.rate = ch.rate
        vs.settings.pitch = ch.pitch
        testVoice({ voice: vs.settings.voice, sample: vs.sample || SAMPLE_DEFAULT }, c)
        vs.settings.voice = save.voice
        vs.settings.rate = save.rate
        vs.settings.pitch = save.pitch
      })
      c.appendChild(play)
      c.addEventListener('click', function () {
        pickCharacter(ch, idx)
        renderVoice()
      })
      row.appendChild(c)
    })
    card.appendChild(row)

    var styles = el('div', 'display:flex;gap:8px;flex-wrap:wrap;align-items:center')
    styles.appendChild(el('span', 'font-weight:700;margin-right:4px', 'Gaya bahasa'))
    GAYA_BAHASA.forEach(function (g) {
      var on = vs.settings.template === g.tpl
      var b = el('button', btnCss(on) + ';min-height:40px;padding:0 14px', g.label)
      b.type = 'button'
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
      b.addEventListener('click', function () {
        vs.settings.template = g.tpl
        renderVoice()
      })
      styles.appendChild(b)
    })
    card.appendChild(styles)
  }

  function testVoice(opts, card) {
    var core = window.__TAURI__ && window.__TAURI__.core
    if (!core || !core.Channel) return
    document.querySelectorAll('.wara-bicara').forEach(function (el) {
      el.classList.remove('wara-bicara')
    })
    var ch = new core.Channel()
    var timer = setTimeout(function () {
      if (card) card.classList.remove('wara-bicara')
    }, 15000)
    ch.onmessage = function (m) {
      if (!m || !card) return
      if (m.type === 'start') card.classList.add('wara-bicara')
      else {
        card.classList.remove('wara-bicara')
        clearTimeout(timer)
      }
    }
    if (card) card.classList.add('wara-bicara')
    invoke('plugin:wara|voicetest', {
      engine: vs.settings.engine,
      voice: opts.voice,
      rate: Number(vs.settings.rate),
      pitch: Number(vs.settings.pitch),
      template: opts.template || '',
      sample: opts.sample || '',
      channel: ch,
    }).catch(function () {
      if (card) card.classList.remove('wara-bicara')
    })
  }

  function loadVoices() {
    return invoke('plugin:wara|voices', { engine: vs.settings.engine }).then(function (r) {
      vs.engines = r.engines || []
      // Satu kartu untuk tiap suara: versi offline dipilih bila ada.
      var byLabel = {}
      ;(r.voices || []).forEach(function (v) {
        var cur = byLabel[v.label]
        var score = (v.notInstalled ? 0 : 2) + (v.network ? 0 : 1)
        if (!cur || score > cur.score) byLabel[v.label] = { v: v, score: score }
      })
      vs.voices = Object.keys(byLabel).map(function (k) {
        return byLabel[k].v
      })
      vs.defaultEngine = r.defaultEngine || ''
      vs.ok = !!r.ok
      renderVoice()
    })
  }

  function el(tag, css, text) {
    var e = document.createElement(tag)
    if (css) e.style.cssText = css
    if (text != null) e.textContent = text
    return e
  }

  function renderVoice() {
    if (!voiceModal || !vs) return
    var card = voiceModal.firstChild
    var scroll = card.scrollTop
    card.innerHTML = ''

    var head = el('div', 'display:flex;align-items:center;gap:12px')
    head.innerHTML =
      '<span style="display:grid;place-items:center;width:48px;height:48px;border-radius:14px;background:#E3EFEA;color:' + HIJAU + '">' + IKON_SPEAKER + '</span>'
    var t = el('div', 'flex:1')
    t.appendChild(el('div', 'font-weight:800;font-size:21px', 'Suara Wara'))
    t.appendChild(el('div', 'opacity:.7', vs.voices.length + ' suara Indonesia di mesin ini'))
    head.appendChild(t)
    var x = el('button', 'width:44px;height:44px;border-radius:12px;border:none;background:#F4F6F5;color:inherit;display:grid;place-items:center')
    x.type = 'button'
    x.setAttribute('aria-label', 'Tutup')
    x.innerHTML = IKON_TUTUP
    x.addEventListener('click', closeVoice)
    head.appendChild(x)
    card.appendChild(head)

    // Kalimat contoh untuk didengar (bisa diganti)
    var sample = el('input', 'width:100%;min-height:48px;border-radius:12px;border:2px solid #D5DED9;padding:0 12px;font:inherit;box-sizing:border-box')
    sample.value = vs.sample
    sample.setAttribute('aria-label', 'Kalimat contoh untuk didengar')
    sample.addEventListener('input', function () {
      vs.sample = sample.value
    })
    card.appendChild(sample)


    // Karakter dan gaya bahasa
    renderCharacters(card)

    card.appendChild(el('div', 'font-weight:800;margin-top:4px', 'Suara dasar'))
    // Mesin suara
    var engRow = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap')
    var sel = el('select', 'flex:1;min-width:180px;min-height:48px;border-radius:12px;border:2px solid #D5DED9;padding:0 12px;font:inherit;background:#fff;color:inherit')
    sel.setAttribute('aria-label', 'Mesin suara')
    var optDef = el('option', '', 'Bawaan HP')
    optDef.value = ''
    sel.appendChild(optDef)
    vs.engines.forEach(function (e) {
      var o = el('option', '', e.label + (e.name === vs.defaultEngine ? ' (bawaan)' : ''))
      o.value = e.name
      sel.appendChild(o)
    })
    sel.value = vs.settings.engine || ''
    sel.addEventListener('change', function () {
      vs.settings.engine = sel.value
      vs.settings.voice = ''
      loadVoices().catch(function () {})
    })
    engRow.appendChild(sel)
    var add = el('button', btnCss(false) + ';display:inline-flex;align-items:center;gap:6px')
    add.type = 'button'
    add.innerHTML = IKON_TAMBAH + '<span>Tambah suara</span>'
    add.addEventListener('click', function () {
      invoke('plugin:wara|ttssettings').catch(function () {})
    })
    engRow.appendChild(add)
    card.appendChild(engRow)

    // Kartu suara
    var grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px')
    var list = [null].concat(vs.voices)
    list.forEach(function (v, idx) {
      var i = idx - 1
      var name = v ? v.name : ''
      var picked = (vs.settings.voice || '') === name
      var c = el(
        'div',
        'position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 10px 10px;border-radius:16px;cursor:pointer;text-align:center;' +
          'border:2px solid ' + (picked ? HIJAU : '#E1E7E4') + ';background:' + (picked ? '#E3EFEA' : '#fff'),
      )
      c.setAttribute('role', 'radio')
      c.setAttribute('aria-checked', picked ? 'true' : 'false')
      var av = el('div')
      av.innerHTML = avatarSvg(idx, v ? v.gender : '')
      c.appendChild(av)
      c.appendChild(el('div', 'font-weight:700', voiceNick(v, i)))
      var sub = el('div', 'display:flex;gap:6px;align-items:center;font-size:13px;opacity:.7;min-height:18px')
      if (v && v.network) sub.innerHTML += '<span title="Perlu internet" style="display:inline-flex;transform:scale(.7)">' + IKON_AWAN + '</span>'
      if (v && v.notInstalled) sub.innerHTML += '<span title="Belum terunduh" style="display:inline-flex;transform:scale(.7)">' + IKON_UNDUH + '</span>'
      if (v && v.gender) sub.appendChild(el('span', '', v.gender === 'wanita' ? 'Wanita' : 'Pria'))
      if (!v) sub.appendChild(el('span', '', 'Ikut setelan HP'))
      c.appendChild(sub)
      var play = el('button', btnCss(true) + ';min-height:40px;width:100%;display:inline-flex;align-items:center;justify-content:center;gap:6px')
      play.type = 'button'
      play.innerHTML = IKON_PUTAR + '<span>Dengar</span>'
      play.addEventListener('click', function (e) {
        e.stopPropagation()
        testVoice({ voice: name, sample: vs.sample || SAMPLE_DEFAULT }, c)
      })
      c.appendChild(play)
      c.addEventListener('click', function () {
        vs.settings.voice = name
        vs.character = ''
        try {
          localStorage.removeItem(KARAKTER_KEY)
        } catch (e) {}
        renderVoice()
      })
      grid.appendChild(c)
    })
    card.appendChild(grid)
    if (!vs.voices.length) {
      card.appendChild(el('div', 'font-size:15px;opacity:.75', 'Mesin ini belum punya suara bahasa Indonesia. Ketuk Tambah suara untuk mengunduh, atau pilih mesin lain.'))
    }

    // Kecepatan dan tinggi suara
    ;[
      ['rate', 'Kecepatan'],
      ['pitch', 'Tinggi suara'],
    ].forEach(function (pair) {
      var wrap = el('label', 'display:flex;flex-direction:column;gap:4px')
      var top = el('div', 'display:flex;justify-content:space-between;font-weight:700')
      top.appendChild(el('span', '', pair[1]))
      var val = el('span', 'opacity:.7', Number(vs.settings[pair[0]]).toFixed(1) + 'x')
      top.appendChild(val)
      var r = el('input')
      r.type = 'range'
      r.min = '0.5'
      r.max = '2'
      r.step = '0.1'
      r.className = 'wara-range'
      r.value = String(vs.settings[pair[0]])
      r.addEventListener('input', function () {
        vs.settings[pair[0]] = Number(r.value)
        val.textContent = Number(r.value).toFixed(1) + 'x'
      })
      wrap.appendChild(top)
      wrap.appendChild(r)
      card.appendChild(wrap)
    })

    // Kalimat saat QRIS masuk
    var tplBox = el('div', 'display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:16px;background:#F4F6F5')
    var tplHead = el('div', 'display:flex;align-items:center;gap:8px;font-weight:700')
    tplHead.innerHTML = '<span style="color:' + HIJAU + ';display:inline-flex">' + IKON.qris + '</span>'
    tplHead.appendChild(el('span', '', 'Kalimat saat QRIS masuk'))
    tplBox.appendChild(tplHead)
    var ta = el('textarea', 'width:100%;min-height:72px;border-radius:12px;border:2px solid #D5DED9;padding:10px 12px;font:inherit;box-sizing:border-box;resize:vertical')
    ta.value = vs.settings.template
    ta.maxLength = 200
    ta.addEventListener('input', function () {
      vs.settings.template = ta.value
    })
    tplBox.appendChild(ta)
    var chips = el('div', 'display:flex;gap:8px;flex-wrap:wrap;align-items:center')
    ;['{nominal}', '{nama}'].forEach(function (tag) {
      var b = el('button', '', tag)
      b.type = 'button'
      b.className = 'wara-chip'
      b.addEventListener('click', function () {
        var a = ta.selectionStart != null ? ta.selectionStart : ta.value.length
        var z = ta.selectionEnd != null ? ta.selectionEnd : a
        ta.value = ta.value.slice(0, a) + tag + ta.value.slice(z)
        vs.settings.template = ta.value
        ta.focus()
        ta.selectionStart = ta.selectionEnd = a + tag.length
      })
      chips.appendChild(b)
    })
    chips.appendChild(el('span', 'font-size:13px;opacity:.65', '"dari {nama}" hilang sendiri kalau nama tidak ada'))
    tplBox.appendChild(chips)
    var tplBtns = el('div', 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap')
    var reset = el('button', btnCss(false), 'Bawaan')
    reset.type = 'button'
    reset.addEventListener('click', function () {
      vs.settings.template = vs.settings.defaultTemplate
      renderVoice()
    })
    var hear = el('button', btnCss(true) + ';display:inline-flex;align-items:center;gap:6px')
    hear.type = 'button'
    hear.innerHTML = IKON_PUTAR + '<span>Coba dengar</span>'
    hear.addEventListener('click', function () {
      testVoice({ voice: vs.settings.voice, template: vs.settings.template }, null)
    })
    var uji = el('button', btnCss(false) + ';display:inline-flex;align-items:center;gap:6px')
    uji.type = 'button'
    uji.innerHTML = IKON.qris + '<span>Uji QRIS masuk</span>'
    uji.addEventListener('click', function () {
      // Simpan dulu supaya uji memakai pilihan yang tampil, lalu bacakan lewat jalur QRIS.
      invoke('plugin:wara|voiceset', {
        engine: vs.settings.engine || '',
        voice: vs.settings.voice || '',
        rate: Number(vs.settings.rate),
        pitch: Number(vs.settings.pitch),
        template: vs.settings.template || '',
      })
        .then(function () {
          return invoke('plugin:wara|announce', { amount: 20000, name: 'Budi' })
        })
        .then(function () {
          setTimeout(refreshLastSpeech, 1500)
        })
        .catch(function () {})
    })
    tplBtns.appendChild(reset)
    tplBtns.appendChild(uji)
    tplBtns.appendChild(hear)
    tplBox.appendChild(tplBtns)
    card.appendChild(tplBox)

    // Catatan ucapan terakhir, untuk mengecek bila Wara diam.
    var log = el('div', 'font-size:14px;opacity:.75;padding:0 4px')
    log.id = 'wara-ucapan-terakhir'
    log.textContent = lastSpeechText()
    card.appendChild(log)

    // Simpan
    var foot = el('div', 'display:flex;gap:8px;justify-content:flex-end;position:sticky;bottom:-20px;background:#fff;padding:12px 0 4px')
    var batal = el('button', btnCss(false), 'Tutup')
    batal.type = 'button'
    batal.addEventListener('click', closeVoice)
    var simpan = el('button', btnCss(true), 'Simpan')
    simpan.type = 'button'
    simpan.addEventListener('click', function () {
      invoke('plugin:wara|voiceset', {
        engine: vs.settings.engine || '',
        voice: vs.settings.voice || '',
        rate: Number(vs.settings.rate),
        pitch: Number(vs.settings.pitch),
        template: vs.settings.template || '',
      })
        .then(function () {
          closeVoice()
          showBanner({ dark: true, icon: IKON.cek, title: 'Suara Wara tersimpan' })
          bannerTimer = setTimeout(closeBanner, 2500)
        })
        .catch(function (err) {
          alert('Gagal menyimpan. ' + err)
        })
    })
    foot.appendChild(batal)
    foot.appendChild(simpan)
    card.appendChild(foot)
    card.scrollTop = scroll
  }

  var lastSpeech = null
  function lastSpeechText() {
    if (!lastSpeech || !lastSpeech.text) return 'Ucapan terakhir: belum ada'
    var jam = new Date(Number(lastSpeech.at)).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    return 'Ucapan terakhir (' + jam + ', ' + (lastSpeech.source || 'halaman') + ', ' + lastSpeech.status + '): "' + lastSpeech.text + '"'
  }
  function refreshLastSpeech() {
    invoke('plugin:wara|lastspeech')
      .then(function (info) {
        lastSpeech = info
        var node = document.getElementById('wara-ucapan-terakhir')
        if (node) node.textContent = lastSpeechText()
      })
      .catch(function () {})
  }

  function closeVoice() {
    invoke('plugin:wara|hush').catch(function () {})
    if (voiceModal) voiceModal.remove()
    voiceModal = null
  }

  function openVoice() {
    if (voiceModal) return
    var overlay = el('div', 'position:fixed;inset:0;z-index:2147483100;background:rgba(14,40,32,.55);display:flex;align-items:center;justify-content:center;padding:12px')
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    overlay.setAttribute('aria-label', 'Suara Wara')
    var card = el(
      'div',
      'width:100%;max-width:720px;max-height:100%;overflow:auto;background:#fff;color:#1B2A24;border-radius:22px;padding:20px;' +
        'display:flex;flex-direction:column;gap:14px;font-family:inherit;font-size:17px;line-height:1.35;box-shadow:0 20px 50px rgba(0,0,0,.3);box-sizing:border-box',
    )
    card.appendChild(el('div', 'opacity:.7', 'Memuat suara...'))
    overlay.appendChild(card)
    document.body.appendChild(overlay)
    voiceModal = overlay
    invoke('plugin:wara|voiceget')
      .then(function (settings) {
        var karakter = ''
        try {
          karakter = localStorage.getItem(KARAKTER_KEY) || ''
        } catch (e) {}
        vs = { settings: settings, engines: [], voices: [], sample: (vs && vs.sample) || SAMPLE_DEFAULT, character: karakter }
        refreshLastSpeech()
        return loadVoices()
      })
      .catch(function () {
        closeVoice()
      })
  }
  window.__WARA_APP__.openVoice = openVoice

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && voiceModal && vs) loadVoices().catch(function () {})
  })

  // Tombol "Akses aplikasi" di halaman Pengaturan.
  function settingsCard(id, icon, title, sub, onClick) {
    var sec = document.createElement('section')
    sec.id = id
    sec.className = 'panel p-5'
    sec.style.cssText = 'display:flex;align-items:center;gap:12px'
    var ic = document.createElement('span')
    ic.style.cssText = 'flex:none;color:' + HIJAU
    ic.innerHTML = icon
    var words = document.createElement('div')
    words.style.cssText = 'flex:1;min-width:0'
    words.innerHTML = '<div style="font-weight:700"></div><div style="opacity:.65"></div>'
    words.firstChild.textContent = title
    words.lastChild.textContent = sub
    var b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn btn-primary'
    b.textContent = 'Atur'
    b.addEventListener('click', onClick)
    sec.appendChild(ic)
    sec.appendChild(words)
    sec.appendChild(b)
    return sec
  }
  function injectSettingsEntry() {
    if (location.pathname !== '/pengaturan' || document.getElementById('wara-akses-entry')) return
    var h1 = Array.prototype.find.call(document.querySelectorAll('h1'), function (h) {
      return h.textContent.trim() === 'Pengaturan'
    })
    if (!h1 || !h1.parentElement || !h1.parentElement.parentElement) return
    var akses = settingsCard('wara-akses-entry', IKON.perisai, 'Akses aplikasi', 'Mikrofon, kamera, lokasi, QRIS', openAccess)
    var suara = settingsCard('wara-suara-entry', IKON_SPEAKER, 'Suara Wara', 'Pilih suara, kalimat QRIS masuk', openVoice)
    h1.parentElement.insertAdjacentElement('afterend', akses)
    akses.insertAdjacentElement('afterend', suara)
  }

  function onReady() {
    startWatching()
    var pending = false
    function schedule() {
      if (pending) return
      pending = true
      setTimeout(function () {
        pending = false
        maybeShowAccess()
        injectSettingsEntry()
        decorateQris()
        decorateSaved()
        if (!accessModal) maybeOffer()
      }, 600)
    }
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true })
    schedule()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady)
  else onReady()
})()
