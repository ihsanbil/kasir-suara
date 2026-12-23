import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { SettingsProvider } from './hooks/useSettings.jsx'
import { ToastProvider } from './hooks/useToast.jsx'
import { CartProvider } from './hooks/CartContext.jsx'
import { startCloudSync } from './services/cloud.js'

// Sinkron akun berjalan di latar; tanpa akun aplikasi tetap jalan seperti biasa.
startCloudSync()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <SettingsProvider>
        <ToastProvider>
          <CartProvider>
            <App />
          </CartProvider>
        </ToastProvider>
      </SettingsProvider>
    </BrowserRouter>
  </StrictMode>,
)
