import { useAuth } from '@/app/providers/AuthProvider'
import { useSettings } from '@/app/providers/SettingsProvider'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { useNow } from '@/hooks/useNow'
import type { SlideProps } from '@/types/slide'
import { clock, greeting } from '@/utils/format'

export default function ClockSlide({ active }: SlideProps) {
  const { preferences: p } = useSettings().settings
  const { user } = useAuth()
  // Tick every second only while visible; inactive slides tick per minute.
  const now = useNow(active && p.show_seconds ? 1000 : 15_000)
  const c = clock(now, p.clock_24h, p.show_seconds)
  const name = user?.display_name?.split(' ')[0]
  return (
    <SlideFrame label="Now" meta={<span className="font-mono">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>}>
      <div className="flex h-full flex-col justify-between">
        <p className="text-lg font-light text-muted sm:text-2xl">
          {greeting(now)}
          {name ? `, ${name}` : ''}.
        </p>
        <div>
          <div className="flex items-start gap-3">
            <time
              dateTime={now.toISOString()}
              className="display text-[clamp(5rem,24vw,16rem)] tabular-nums"
              data-testid="clock-time"
            >
              {c.time}
            </time>
            {c.suffix && <span className="label mt-4 text-base">{c.suffix}</span>}
          </div>
          <div className="mt-6 flex flex-wrap items-baseline gap-x-6 gap-y-1 border-t rule pt-4">
            <span className="text-2xl font-light sm:text-3xl">
              {now.toLocaleDateString(undefined, { weekday: 'long' })}
            </span>
            <span className="text-2xl font-light text-muted sm:text-3xl">
              {now.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>
        </div>
      </div>
    </SlideFrame>
  )
}
