/**
 * One authenticated WebSocket per tab. The server sends small hints ("tasks changed"),
 * live telemetry and reminders; data itself is always re-read over REST.
 */
import { getToken, serverUrl } from '@/services/api/client'

export type LiveMessage =
  | { type: 'invalidate'; resource: string }
  | { type: 'telemetry'; device_id: number; metrics: Record<string, unknown> }
  | { type: 'reminder'; id: number; kind: string; title: string; body: string; sound: boolean }
  | { type: 'ready' | 'pong' }

type Listener = (msg: LiveMessage) => void
type StatusListener = (connected: boolean) => void

const listeners = new Set<Listener>()
const statusListeners = new Set<StatusListener>()
let socket: WebSocket | null = null
let retry = 0
let timer: ReturnType<typeof setTimeout> | undefined
let ping: ReturnType<typeof setInterval> | undefined
let wanted = false
export let connected = false

function setConnected(v: boolean) {
  connected = v
  statusListeners.forEach((l) => l(v))
}

function url() {
  const base = serverUrl() || window.location.origin
  return base.replace(/^http/, 'ws') + '/ws'
}

function open() {
  const token = getToken()
  if (!wanted || !token || typeof WebSocket === 'undefined') return
  const ws = new WebSocket(url())
  socket = ws
  ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token }))
  ws.onmessage = (e) => {
    let msg: LiveMessage
    try {
      msg = JSON.parse(e.data)
    } catch {
      return
    }
    if (msg.type === 'ready') {
      retry = 0
      setConnected(true)
      // Anything may have changed while we were offline.
      listeners.forEach((l) => l({ type: 'invalidate', resource: '*' }))
    }
    listeners.forEach((l) => l(msg))
  }
  ws.onclose = (e) => {
    setConnected(false)
    if (socket === ws) socket = null
    if (!wanted || e.code === 4401) return
    const delay = Math.min(30_000, 1000 * 2 ** retry++) * (0.8 + Math.random() * 0.4)
    timer = setTimeout(open, delay)
  }
}

export function startLive() {
  if (wanted) return
  wanted = true
  open()
  ping = setInterval(() => socket?.readyState === 1 && socket.send('{"type":"ping"}'), 25_000)
  window.addEventListener('online', reconnectNow)
}

export function stopLive() {
  wanted = false
  clearTimeout(timer)
  clearInterval(ping)
  window.removeEventListener('online', reconnectNow)
  socket?.close()
  socket = null
  setConnected(false)
}

function reconnectNow() {
  if (socket) return
  clearTimeout(timer)
  retry = 0
  open()
}

export function onLive(fn: Listener) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

export function onLiveStatus(fn: StatusListener) {
  statusListeners.add(fn)
  return () => void statusListeners.delete(fn)
}

/** Local mutations invalidate immediately rather than waiting for the server echo. */
export function invalidate(...resources: string[]) {
  resources.forEach((resource) => listeners.forEach((l) => l({ type: 'invalidate', resource })))
}
