import { Bar } from '@/components/shared/Meter'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { SetupHint, StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { duration, relative } from '@/utils/format'
import { appLabel, useActiveApps } from './api'

export default function ActiveAppsSlide(_: SlideProps) {
  const res = useActiveApps()
  return (
    <SlideFrame label="Activity" stale={res.stale && !!res.data}>
      <StateView resource={res}>
        {(a) => {
          if (!a.enabled)
            return (
              <SetupHint
                title="Application tracking is off."
                body="When enabled, the laptop agent reports which application is in the foreground. Window titles are only stored if you also allow it. You can clear history any time."
                to="/settings#privacy"
                cta="Privacy settings"
              />
            )
          const top = a.today[0]?.seconds ?? 1
          return (
            <div className="flex h-full flex-col gap-6">
              {a.current.length ? (
                a.current.map((c) => (
                  <div key={c.device}>
                    <p className="label">Now on {c.device} · {relative(c.since)}</p>
                    <p className="mt-2 text-4xl font-light tracking-tight sm:text-5xl">{appLabel(c.app)}</p>
                    {c.title && <p className="mt-1 truncate text-sm text-muted">{c.title}</p>}
                  </div>
                ))
              ) : (
                <p className="text-3xl font-light text-muted">No active laptop right now.</p>
              )}
              <div className="min-h-0 flex-1 border-t rule pt-4">
                <p className="label mb-3">Today</p>
                {a.today.length === 0 && <p className="text-sm text-muted">No activity recorded yet today.</p>}
                <ul className="space-y-3">
                  {a.today.slice(0, 6).map((t) => (
                    <li key={t.app}>
                      <div className="flex justify-between text-sm">
                        <span>{appLabel(t.app)}</span>
                        <span className="font-mono text-muted">{duration(t.seconds / 60)}</span>
                      </div>
                      <div className="mt-1.5">
                        <Bar value={t.seconds} max={top} tone="accent" label={t.app} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )
        }}
      </StateView>
    </SlideFrame>
  )
}
