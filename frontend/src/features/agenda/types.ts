export interface CalendarEvent {
  id: string
  title: string
  start: string
  end: string
  all_day: boolean
  location: string
  calendar: string
  provider: 'google' | 'local' | string
}

export interface Agenda {
  events: CalendarEvent[]
  free: { start: string; end: string }[]
  warnings: { provider: string; message: string; needs_reconnect: boolean }[]
  google_connected: boolean
}
