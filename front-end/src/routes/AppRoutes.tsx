import { useState, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminDashboard } from '@/modules/admin/pages/AdminDashboard'
import { homeOf, useAuth, type Account } from '@/modules/auth/authContext'
import { AuthLayout } from '@/modules/auth/components/AuthLayout'
import { LandingPage } from '@/modules/auth/pages/LandingPage'
import { RegisterPage } from '@/modules/auth/pages/RegisterPage'
import { ClientDashboard } from '@/modules/client/pages/ClientDashboard'
import { ReservationFormPage } from '@/modules/reservation/pages/ReservationFormPage'
import type { ActionError, Reservation } from '@/shared/types'
import { useRestaurant, type ReservationOwner } from '@/store/useRestaurant'
import { LoadingScreen, RequireRole } from './RequireRole'
import { useAnimatedNavigate } from './useAnimatedNavigate'

const ownerOf = (account: Account): ReservationOwner => ({ id: String(account.id), name: account.name })

export function AppRoutes() {
  const navigate = useAnimatedNavigate()
  const auth = useAuth()
  const restaurant = useRestaurant()
  const [editing, setEditing] = useState<Reservation | null>(null)

  const goToClientOnSuccess = (error: ActionError) => {
    if (!error) navigate('/client')
    return error
  }

  if (auth.state.status === 'loading') return <LoadingScreen />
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
                reservations={restaurant.reservations.filter(r => r.clientId === String(client.id))}
                onNewReservation={() => navigate('/client/new-reservation')}
                onEditReservation={r => {
                  setEditing(r)
                  navigate('/client/edit-reservation')
                }}
                onCancelReservation={restaurant.cancelReservation}
                onProfileSaved={auth.rename}
                onAccountDeleted={() => {
                  restaurant.deleteClient(String(client.id))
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
            {client => (
              <ReservationFormPage
                onSubmit={data => goToClientOnSuccess(restaurant.createReservation(ownerOf(client), data))}
                onBack={() => navigate('/client')}
              />
            )}
          </RequireRole>
        }
      />

      <Route
        path="/client/edit-reservation"
        element={
          <RequireRole role="client">
            {client =>
              editing ? (
                <ReservationFormPage
                  initial={editing}
                  onSubmit={data => goToClientOnSuccess(restaurant.editReservation(ownerOf(client), editing.id, data))}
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
        element={
          <RequireRole role="admin">
            {() => (
              <AdminDashboard
                clients={restaurant.clients}
                reservations={restaurant.reservations}
                onConfirm={restaurant.confirmReservation}
                onCancel={restaurant.cancelReservation}
                onDeleteClient={restaurant.deleteClient}
                onLogout={() => void auth.logout()}
              />
            )}
          </RequireRole>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
