import { createContext, useContext } from 'react'
import { useCart } from './useCart.js'

/**
 * Struk yang sedang dibuat disimpan di konteks tingkat aplikasi, supaya kasir
 * dan asisten AI mengisi struk yang sama, dan isinya tidak hilang saat
 * berpindah halaman.
 */
const CartContext = createContext(null)

export function CartProvider({ children }) {
  const cart = useCart()
  return <CartContext.Provider value={cart}>{children}</CartContext.Provider>
}

export const useCartContext = () => useContext(CartContext)
