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
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i]
      if (!img.offsetParent && img.getClientRects().length === 0) continue
      var form = img.closest('form')
      var submit = form ? form.querySelector('button[type="submit"]') : null
      return { amount: digitsOf(img.getAttribute('alt')), submit: submit }
    }
    return null
  }

  var seen = {}
  function onPayment(p) {
    if (!p || seen[p.id]) return
    seen[p.id] = true
    if (Date.now() - Number(p.time || 0) > 5 * 60 * 1000) return
    var parsed = window.__waraParsePayment && window.__waraParsePayment(p.title, p.text)
    if (!parsed) return
    var qris = visibleQris()
    var sumber = p.app ? 'lewat ' + p.app : ''
    if (qris && qris.amount === parsed.amount && qris.submit && !qris.submit.disabled) {
      var left = 3
      var cancelled = false
      var countdownBtn = { label: 'Simpan sekarang', primary: true, onClick: save }
      var box = showBanner({
        dark: true,
        icon: IKON_CEK,
        title: 'Pembayaran ' + rupiah(parsed.amount) + ' sudah masuk',
        text: (sumber ? sumber.charAt(0).toUpperCase() + sumber.slice(1) + '. ' : '') + 'Transaksi disimpan dalam ' + left + ' detik.',
        buttons: [
          { label: 'Batal', onClick: function () { cancelled = true; closeBanner() } },
          countdownBtn,
        ],
      })
      var line = box.querySelector('.wara-banner-text')
      bannerTimer = setInterval(function () {
        left -= 1
        if (left <= 0) return save()
        if (line) line.textContent = (sumber ? sumber.charAt(0).toUpperCase() + sumber.slice(1) + '. ' : '') + 'Transaksi disimpan dalam ' + left + ' detik.'
      }, 1000)
      function save() {
        if (cancelled) return
        cancelled = true
        closeBanner()
        var now = visibleQris()
        if (now && now.amount === parsed.amount && now.submit && !now.submit.disabled) now.submit.click()
      }
      return
    }
    showBanner({
      dark: true,
      icon: IKON_LONCENG,
      title: 'Uang masuk ' + rupiah(parsed.amount),
      text: sumber ? sumber.charAt(0).toUpperCase() + sumber.slice(1) : '',
      buttons: [{ label: 'Oke', primary: true, onClick: closeBanner }],
    })
    bannerTimer = setTimeout(closeBanner, 10000)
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
      if (!st || st.granted) return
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

  // Tombol "Akses aplikasi" di halaman Pengaturan.
  function injectSettingsEntry() {
    if (location.pathname !== '/pengaturan' || document.getElementById('wara-akses-entry')) return
    var h1 = Array.prototype.find.call(document.querySelectorAll('h1'), function (h) {
      return h.textContent.trim() === 'Pengaturan'
    })
    if (!h1 || !h1.parentElement || !h1.parentElement.parentElement) return
    var sec = document.createElement('section')
    sec.id = 'wara-akses-entry'
    sec.className = 'panel p-5'
    sec.style.cssText = 'display:flex;align-items:center;gap:12px'
    var ic = document.createElement('span')
    ic.style.cssText = 'flex:none;color:' + HIJAU
    ic.innerHTML = IKON.perisai
    var words = document.createElement('div')
    words.style.cssText = 'flex:1;min-width:0'
    words.innerHTML = '<div style="font-weight:700">Akses aplikasi</div><div style="opacity:.65">Mikrofon, kamera, lokasi, QRIS</div>'
    var b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn btn-primary'
    b.textContent = 'Atur'
    b.addEventListener('click', openAccess)
    sec.appendChild(ic)
    sec.appendChild(words)
    sec.appendChild(b)
    h1.parentElement.insertAdjacentElement('afterend', sec)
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
        if (!accessModal) maybeOffer()
      }, 600)
    }
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true })
    schedule()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady)
  else onReady()
})()
