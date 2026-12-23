/**
 * Keranjang belanja (isi struk yang sedang dibuat).
 * Memakai reducer supaya setiap perubahan jelas dan mudah dilacak.
 * Harga disalin saat barang masuk, jadi perubahan harga produk tidak
 * mengubah struk yang sedang berjalan.
 */
import { useReducer } from 'react'

const initialState = { lines: [], payment: null, usedVoice: false, usedManual: false }

function reducer(state, action) {
  switch (action.type) {
    case 'add': {
      const { product, qty, via } = action
      const existing = state.lines.find((l) => l.productId === product.id)
      const lines = existing
        ? state.lines.map((l) => (l.productId === product.id ? { ...l, qty: round(l.qty + qty) } : l))
        : [
            ...state.lines,
            {
              productId: product.id,
              name: product.name,
              price: product.price,
              cost: product.cost || 0,
              unit: product.unit,
              qty: round(qty),
            },
          ]
      return { ...state, lines, ...markSource(via) }
    }
    case 'setQty': {
      const lines = state.lines
        .map((l) => (l.productId === action.productId ? { ...l, qty: round(action.qty) } : l))
        .filter((l) => l.qty > 0)
      return { ...state, lines }
    }
    case 'remove': {
      // qty null berarti hapus seluruh baris.
      const lines = state.lines
        .map((l) => (l.productId === action.productId ? { ...l, qty: action.qty == null ? 0 : round(l.qty - action.qty) } : l))
        .filter((l) => l.qty > 0)
      return { ...state, lines }
    }
    case 'setPayment':
      return { ...state, payment: action.payment }
    case 'clear':
      return initialState
    default:
      return state
  }
}

/** Membulatkan jumlah ke dua desimal, karena "setengah kilo" sah di warung. */
function round(n) {
  return Math.round(n * 100) / 100
}

function markSource(via) {
  return via === 'suara' ? { usedVoice: true } : { usedManual: true }
}

export function useCart() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const total = state.lines.reduce((sum, l) => sum + Math.round(l.price * l.qty), 0)
  const count = state.lines.reduce((sum, l) => sum + l.qty, 0)
  const source = state.usedVoice && state.usedManual ? 'campuran' : state.usedVoice ? 'suara' : 'manual'

  return {
    lines: state.lines,
    payment: state.payment,
    total,
    count,
    source,
    add: (product, qty = 1, via = 'manual') => dispatch({ type: 'add', product, qty, via }),
    setQty: (productId, qty) => dispatch({ type: 'setQty', productId, qty }),
    remove: (productId, qty = null) => dispatch({ type: 'remove', productId, qty }),
    setPayment: (payment) => dispatch({ type: 'setPayment', payment }),
    clear: () => dispatch({ type: 'clear' }),
  }
}
