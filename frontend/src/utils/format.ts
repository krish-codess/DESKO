export const pad = (n: number) => String(n).padStart(2, '0')

export function clock(d: Date, h24: boolean, seconds = false) {
  const s = seconds ? `:${pad(d.getSeconds())}` : ''
  if (h24) return { time: `${pad(d.getHours())}:${pad(d.getMinutes())}${s}`, suffix: '' }
  const h = d.getHours() % 12 || 12
  return { time: `${h}:${pad(d.getMinutes())}${s}`, suffix: d.getHours() < 12 ? 'AM' : 'PM' }
}

export const timeOf = (iso: string | Date, h24: boolean) => {
  const c = clock(new Date(iso), h24)
  return c.suffix ? `${c.time} ${c.suffix}` : c.time
}

export function duration(minutes: number) {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m}m`
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`
}

export function relative(target: Date | string, now = new Date()) {
  const diff = Math.round((new Date(target).getTime() - now.getTime()) / 60000)
  if (Math.abs(diff) < 1) return 'now'
  return diff > 0 ? `in ${duration(diff)}` : `${duration(-diff)} ago`
}

export function bytes(n: number | null | undefined) {
  if (n === null || n === undefined) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = n
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${units[i]}`
}

export const rate = (bps: number | null | undefined) => (bps === null || bps === undefined ? '—' : `${bytes(bps)}/s`)

export function greeting(d: Date) {
  const h = d.getHours()
  if (h < 5) return 'Good night'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  if (h < 22) return 'Good evening'
  return 'Good night'
}

export const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()

export const ml = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 2 : 1).replace(/\.?0+$/, '')} L` : `${v} ml`)
