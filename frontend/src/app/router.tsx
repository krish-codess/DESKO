import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from './providers/AuthProvider'
import { SettingsProvider } from './providers/SettingsProvider'

const Login = lazy(() => import('@/pages/Login'))
const Register = lazy(() => import('@/pages/Register'))
const ResetPassword = lazy(() => import('@/pages/ResetPassword'))
const Onboarding = lazy(() => import('@/pages/Onboarding'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Desk = lazy(() => import('@/pages/Desk'))
const Settings = lazy(() => import('@/pages/settings/SettingsPage'))
const Plan = lazy(() => import('@/pages/Plan'))
const Review = lazy(() => import('@/pages/Review'))

const Page = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<div className="label p-8">Loading…</div>}>{children}</Suspense>
)

function RequireAuth() {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <div className="label p-8">Loading…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (!user.onboarded && loc.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />
  return (
    <SettingsProvider>
      <Outlet />
    </SettingsProvider>
  )
}

export const router = createBrowserRouter([
  { path: '/login', element: <Page><Login /></Page> },
  { path: '/register', element: <Page><Register /></Page> },
  { path: '/reset', element: <Page><ResetPassword /></Page> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/onboarding', element: <Page><Onboarding /></Page> },
      { path: '/desk', element: <Page><Desk /></Page> },
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <Page><Dashboard /></Page> },
          { path: '/plan', element: <Page><Plan /></Page> },
          { path: '/review', element: <Page><Review /></Page> },
          { path: '/settings', element: <Page><Settings /></Page> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
