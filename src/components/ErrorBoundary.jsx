import { Component } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'

/**
 * Penjaga terakhir: kalau satu halaman gagal digambar, tampilkan pesan dan
 * tombol muat ulang, bukan layar kosong. Data di perangkat tidak tersentuh.
 */
export class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Halaman gagal digambar', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="panel mx-auto mt-8 flex max-w-md flex-col items-center gap-3 p-6 text-center" role="alert">
        <TriangleAlert size={28} className="text-cabai" aria-hidden="true" />
        <h1 className="text-sedang font-bold">Halaman ini gagal dibuka</h1>
        <p className="text-abu">Data kamu tetap aman di perangkat. Coba muat ulang halaman.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          <RotateCcw size={18} aria-hidden="true" />
          Muat ulang
        </button>
      </div>
    )
  }
}
