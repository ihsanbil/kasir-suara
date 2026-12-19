import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { SettingsProvider } from './hooks/useSettings.jsx'
import { ToastProvider } from './hooks/useToast.jsx'
import { CartProvider } from './hooks/CartContext.jsx'
import { markAuthReadyForTests } from './services/cloud.js'
import { seedSampleData } from './services/seed.js'
import { db } from './db/database.js'

// Cabang pratinjau sementara untuk cek tampilan: akun palsu, data contoh, tanpa sinkron.
markAuthReadyForTests({ user: { id: 'pratinjau', email: 'pratinjau@contoh.id' } })
if (!(await db.products.count())) {
  await seedSampleData()
  await db.settings.bulkPut([
    { key: 'setupDone', value: true },
    { key: 'storeName', value: 'Warung Bapak Aben Sejahtera' },
    { key: 'ownerName', value: 'Jujun Rohimah' },
    { key: 'businessKind', value: 'kelontong' },
    { key: 'dailyTarget', value: 500000 },
  ])
}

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
