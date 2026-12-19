/**
 * Thin fetch wrapper. The phone is a client only: every call goes to the configured backend,
 * which is the same origin by default or a URL chosen on the login screen.
 */

const SERVER_KEY = 'deskos.server'
const TOKEN_KEY = 'deskos.token'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* storage unavailable (private mode) — session-only */
  }
}

export const serverUrl = () => (read(SERVER_KEY) ?? '').replace(/\/$/, '')
export const setServerUrl = (url: string) => write(SERVER_KEY, url.trim() || null)
export const getToken = () => read(TOKEN_KEY)
export const setToken = (token: string | null) => write(TOKEN_KEY, token)

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

type Unauthorized = () => void
let onUnauthorized: Unauthorized = () => {}
export const setUnauthorizedHandler = (fn: Unauthorized) => {
  onUnauthorized = fn
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let body = init.body
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(init.json)
  }
  let res: Response
  try {
    res = await fetch(serverUrl() + path, { ...init, headers, body })
  } catch {
    throw new ApiError(0, 'Server unreachable')
  }
  if (res.status === 401 && token) onUnauthorized()
  if (!res.ok) {
    let msg = res.statusText
    try {
      const data = await res.json()
      const d = Array.isArray(data.detail) ? data.detail[0] : null
      // Validation errors name the field, e.g. "water target ml: Input should be greater than or equal to 250"
      msg = typeof data.detail === 'string' ? data.detail : d ? `${String(d.loc?.at(-1) ?? '').replace(/_/g, ' ')}: ${d.msg}` : msg
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, msg)
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

export const get = <T>(path: string) => api<T>(path)
export const post = <T>(path: string, json?: unknown) => api<T>(path, { method: 'POST', json: json ?? {} })
export const patch = <T>(path: string, json: unknown) => api<T>(path, { method: 'PATCH', json })
export const put = <T>(path: string, json: unknown) => api<T>(path, { method: 'PUT', json })
export const del = <T = void>(path: string) => api<T>(path, { method: 'DELETE' })
