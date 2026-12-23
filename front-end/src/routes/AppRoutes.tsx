import { useState, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminDashboard } from '@/modules/admin/pages/AdminDashboard'
import { homeOf, useAuth } from '@/modules/auth/authContext'
import { AuthLayout } from '@/modules/auth/components/AuthLayout'
import { LandingPage } from '@/modules/auth/pages/LandingPage'
import { RegisterPage } from '@/modules/auth/pages/RegisterPage'
import { ClientDashboard } from '@/modules/client/pages/ClientDashboard'
import { ReservationFormPage } from '@/modules/reservation/pages/ReservationFormPage'
import type { Reservation } from '@/shared/types'
import { useToast } from '@/shared/components/toastContext'
import { LoadingScreen, RequireRole, UnreachableScreen } from './RequireRole'
import { useAnimatedNavigate } from './useAnimatedNavigate'

export function AppRoutes() {
  const navigate = useAnimatedNavigate()
  const auth = useAuth()
  const notify = useToast()
  const [editing, setEditing] = useState<Reservation | null>(null)

  if (auth.state.status === 'loading') return <LoadingScreen />
  if (auth.state.status === 'unreachable')
    return <UnreachableScreen message={auth.state.message} onRetry={auth.retry} />
  const account = auth.state.status === 'authenticated' ? auth.state.account : null
  // Quem já entrou não vê o login nem o cadastro: vai para a própria área.
  const guestOnly = (page: ReactNode) => (account ? <Navigate to={homeOf(account.role)} replace /> : page)

  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route
          path="/"
          element={guestOnly(
            <LandingPage
              onLogin={auth.login}
              onRegister={() => navigate('/register')}
              notice={auth.state.status === 'anonymous' ? auth.state.notice : undefined}
            />,
          )}
        />
        <Route
          path="/register"
          element={guestOnly(<RegisterPage onRegister={auth.register} onBack={() => navigate('/')} />)}
        />
      </Route>

      <Route
        path="/client"
        element={
          <RequireRole role="client">
            {client => (
              <ClientDashboard
                userId={client.id}
                userName={client.name}
                onNewReservation={() => navigate('/client/new-reservation')}
                onEditReservation={r => {
                  setEditing(r)
                  navigate('/client/edit-reservation')
                }}
                onProfileSaved={auth.rename}
                onAccountDeleted={() => {
                  notify('Sua conta foi excluída.')
                  void auth.logout()
                }}
                onLogout={() => void auth.logout()}
              />
            )}
          </RequireRole>
        }
      />

      <Route
        path="/client/new-reservation"
        element={
          <RequireRole role="client">
            {() => <ReservationFormPage onSaved={() => navigate('/client')} onBack={() => navigate('/client')} />}
          </RequireRole>
        }
      />

      <Route
        path="/client/edit-reservation"
        element={
          <RequireRole role="client">
            {() =>
              editing ? (
                <ReservationFormPage
                  initial={editing}
                  onSaved={() => navigate('/client')}
                  onBack={() => navigate('/client')}
                />
              ) : (
                <Navigate to="/client" replace />
              )
            }
          </RequireRole>
        }
      />

      <Route
        path="/admin"
        element={<RequireRole role="admin">{() => <AdminDashboard onLogout={() => void auth.logout()} />}</RequireRole>}
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
