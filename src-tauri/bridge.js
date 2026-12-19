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
  if (!window.SpeechRecognition && !window.webkitSpeechRecognition) {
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
})()
