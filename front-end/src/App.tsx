import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './modules/auth/AuthProvider'
import { AppRoutes } from './routes/AppRoutes'
import { createQueryClient } from './shared/api/queryClient'
import { Toaster } from './shared/components/Toaster'
import { forgetOldLocalData } from './shared/utils'

export default function App() {
  const [queryClient] = useState(createQueryClient)
  // Reservas e clientes de exemplo, de versões anteriores, não ficam no navegador.
  useEffect(forgetOldLocalData, [])
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster>
        <BrowserRouter>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </Toaster>
    </QueryClientProvider>
  )
}
