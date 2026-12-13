import { Link } from 'react-router-dom'
import { useSettings } from '@/app/providers/SettingsProvider'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import { useNow } from '@/hooks/useNow'
import type { SlideProps } from '@/types/slide'
import { duration, relative, timeOf } from '@/utils/format'
import { useAgenda } from './api'
import type { CalendarEvent } from './types'

const mins = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 60000

export default function AgendaSlide({ density }: SlideProps) {
  const res = useAgenda()
  const now = useNow(30_000)
  const h24 = useSettings().settings.preferences.clock_24h
  return (
    <SlideFrame label="Today" stale={res.stale && !!res.data} meta={<span className="font-mono">{now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>}>
      <StateView resource={res}>
        {(a) => {
          const timed = a.events.filter((e) => !e.all_day && new Date(e.end) > now)
          const allDay = a.events.filter((e) => e.all_day)
          const current = timed.find((e) => new Date(e.start) <= now)
          const next = timed.find((e) => new Date(e.start) > now)
          const freeNow = a.free.find((f) => new Date(f.start) <= now && new Date(f.end) > now)
          return (
            <div className="flex h-full flex-col gap-5">
              {a.warnings.map((w) => (
                <p key={w.provider} className="text-sm text-warn">
                  {w.message}{' '}
                  {w.needs_reconnect && (
                    <Link to="/settings#integrations" className="underline">
                      Reconnect
                    </Link>
                  )}
                </p>
              ))}
              <div>
                {current ? (
                  <>
                    <p className="label text-accent">Now · until {timeOf(current.end, h24)}</p>
                    <p className="mt-2 text-4xl font-light tracking-tight sm:text-5xl">{current.title}</p>
                  </>
                ) : next ? (
                  <>
                    <p className="label">Next · {relative(next.start, now)}</p>
                    <p className="mt-2 text-4xl font-light tracking-tight sm:text-5xl">{next.title}</p>
                    <p className="mt-1 font-mono text-sm text-muted">
                      {timeOf(next.start, h24)} · {duration(mins(next.start, next.end))}
                      {next.location && ` · ${next.location}`}
                    </p>
                  </>
                ) : (
                  <p className="text-4xl font-light tracking-tight text-muted sm:text-5xl">Nothing else scheduled.</p>
                )}
                {freeNow && !current && (
                  <p className="mt-3 text-sm text-green">Free until {timeOf(freeNow.end, h24)} · {duration(mins(now.toISOString(), freeNow.end))}</p>
                )}
              </div>
              <ol className="min-h-0 flex-1 overflow-hidden border-t rule">
                {allDay.map((e) => (
                  <Row key={e.id} e={e} label="All day" muted={false} />
                ))}
                {a.events
                  .filter((e) => !e.all_day)
                  .slice(0, density === 'dense' ? 10 : 6)
                  .map((e) => (
                    <Row key={e.id} e={e} label={`${timeOf(e.start, h24)}`} sub={duration(mins(e.start, e.end))} muted={new Date(e.end) <= now} />
                  ))}
              </ol>
              {!a.google_connected && (
                <p className="label normal-case tracking-normal">
                  Showing DESKOS events only.{' '}
                  <Link to="/settings#integrations" className="underline">
                    Connect Google Calendar
                  </Link>
                </p>
              )}
            </div>
          )
        }}
      </StateView>
    </SlideFrame>
  )
}

function Row({ e, label, sub, muted }: { e: CalendarEvent; label: string; sub?: string; muted: boolean }) {
  return (
    <li className={`grid grid-cols-[5.5rem_1fr_auto] items-baseline gap-3 border-b rule py-2.5 ${muted ? 'opacity-40' : ''}`}>
      <span className="font-mono text-sm text-muted">{label}</span>
      <span className="truncate">{e.title}</span>
      <span className="font-mono text-xs text-muted">{sub}</span>
    </li>
  )
}
