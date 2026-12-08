import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminDashboard } from '@/modules/admin/pages/AdminDashboard'
import { AuthLayout } from '@/modules/auth/components/AuthLayout'
import { LandingPage } from '@/modules/auth/pages/LandingPage'
import { RegisterPage } from '@/modules/auth/pages/RegisterPage'
import { ClientDashboard } from '@/modules/client/pages/ClientDashboard'
import { ReservationFormPage } from '@/modules/reservation/pages/ReservationFormPage'
import type { ActionError, Reservation } from '@/shared/types'
import { useRestaurant } from '@/store/useRestaurant'
import { useAnimatedNavigate } from './useAnimatedNavigate'

export function AppRoutes() {
  const navigate = useAnimatedNavigate()
  const restaurant = useRestaurant()
  const { currentUser, isAdmin, reservations } = restaurant
  const [editing, setEditing] = useState<Reservation | null>(null)

  const goToClientOnSuccess = (error: ActionError) => {
    if (!error) navigate('/client')
    return error
  }

  const home = isAdmin ? '/admin' : '/client'
  const isLoggedIn = isAdmin || Boolean(currentUser)

  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route
          path="/"
          element={
            isLoggedIn ? (
              <Navigate to={home} replace />
            ) : (
              <LandingPage onLogin={restaurant.login} onRegister={() => navigate('/register')} />
            )
          }
        />
        <Route
          path="/register"
          element={
            <RegisterPage
              onRegister={data => goToClientOnSuccess(restaurant.registerClient(data))}
              onBack={() => navigate('/')}
            />
          }
        />
      </Route>

      <Route
        path="/client"
        element={
          currentUser ? (
            <ClientDashboard
              client={currentUser}
              reservations={reservations.filter(r => r.clientId === currentUser.id)}
              onNewReservation={() => navigate('/client/new-reservation')}
              onEditReservation={r => {
                setEditing(r)
                navigate('/client/edit-reservation')
              }}
              onCancelReservation={restaurant.cancelReservation}
              onUpdateProfile={data => restaurant.updateClient(currentUser.id, data)}
              onDeleteAccount={() => restaurant.deleteClient(currentUser.id)}
              onLogout={restaurant.logout}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      <Route
        path="/client/new-reservation"
        element={
          currentUser ? (
            <ReservationFormPage
              onSubmit={data => goToClientOnSuccess(restaurant.createReservation(data))}
              onBack={() => navigate('/client')}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      <Route
        path="/client/edit-reservation"
        element={
          currentUser && editing ? (
            <ReservationFormPage
              initial={editing}
              onSubmit={data => goToClientOnSuccess(restaurant.editReservation(editing.id, data))}
              onBack={() => navigate('/client')}
            />
          ) : (
            <Navigate to="/client" replace />
          )
        }
      />

      <Route
        path="/admin"
        element={
          isAdmin ? (
            <AdminDashboard
              clients={restaurant.clients}
              reservations={reservations}
              onConfirm={restaurant.confirmReservation}
              onCancel={restaurant.cancelReservation}
              onDeleteClient={restaurant.deleteClient}
              onLogout={restaurant.logout}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
