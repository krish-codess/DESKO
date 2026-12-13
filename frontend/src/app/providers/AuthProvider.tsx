import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { clearResourceCache } from '@/hooks/useResource'
import { get, getToken, patch, post, setToken, setUnauthorizedHandler } from '@/services/api/client'
import { startLive, stopLive } from '@/services/websocket/live'
import type { User } from '@/types/settings'

interface AuthState {
  user: User | null
  ready: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, displayName: string) => Promise<void>
  logout: () => Promise<void>
  updateUser: (p: Partial<Pick<User, 'display_name' | 'timezone' | 'onboarded'>>) => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)
const USER_KEY = 'deskos.user'

function cachedUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) ?? 'null')
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Start from the cached user so an offline desk phone still renders its last-known dashboard.
  const [user, setUser] = useState<User | null>(() => (getToken() ? cachedUser() : null))
  const [ready, setReady] = useState(!getToken() || !!cachedUser())

  const remember = (u: User | null) => {
    setUser(u)
    try {
      if (u) localStorage.setItem(USER_KEY, JSON.stringify(u))
      else localStorage.removeItem(USER_KEY)
    } catch {
      /* ignore */
    }
  }

  const reset = useCallback(() => {
    setToken(null)
    remember(null)
    clearResourceCache()
    stopLive()
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(reset)
    if (!getToken()) return
    get<User>('/api/auth/me')
      .then(remember)
      .catch(() => {
        /* offline: keep cached user; 401 is handled by the unauthorized handler */
      })
      .finally(() => setReady(true))
  }, [reset])

  useEffect(() => {
    if (user) startLive()
  }, [user])

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      async login(email, password) {
        const r = await post<{ token: string; user: User }>('/api/auth/login', { email, password })
        clearResourceCache()
        setToken(r.token)
        remember(r.user)
      },
      async register(email, password, displayName) {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        const r = await post<{ token: string; user: User }>('/api/auth/register', {
          email,
          password,
          display_name: displayName,
          timezone,
        })
        clearResourceCache()
        setToken(r.token)
        remember(r.user)
      },
      async logout() {
        await post('/api/auth/logout').catch(() => {})
        reset()
      },
      async updateUser(p) {
        remember(await patch<User>('/api/auth/me', p))
      },
    }),
    [user, ready, reset],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}
