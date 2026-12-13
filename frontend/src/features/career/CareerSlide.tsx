import { useSettings } from '@/app/providers/SettingsProvider'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { SetupHint, StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { relative, timeOf } from '@/utils/format'
import { STATUS_TONE, useCareerSummary } from './api'

const ORDER = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'rejected'] as const

export default function CareerSlide(_: SlideProps) {
  const res = useCareerSummary()
  const h24 = useSettings().settings.preferences.clock_24h
  return (
    <SlideFrame label="Career" stale={res.stale && !!res.data} meta={res.data && <span className="font-mono">{res.data.total} tracked</span>}>
      <StateView
        resource={res}
        isEmpty={(s) => s.total === 0}
        empty={
          <SetupHint
            title="No applications yet."
            body="Connect your job-tracking system via the career webhook, or add applications manually."
            to="/settings#integrations"
            cta="Connect tracker"
          />
        }
      >
        {(s) => (
          <div className="flex h-full flex-col gap-5">
            <dl className="grid grid-cols-3 gap-y-4 border-b rule pb-4 sm:grid-cols-6">
              {ORDER.map((k) => (
                <div key={k}>
                  <dt className="label">{k}</dt>
                  <dd className={`mt-1 text-3xl font-light ${STATUS_TONE[k] ?? ''}`}>{s.counts[k] ?? 0}</dd>
                </div>
              ))}
            </dl>
            <div className="grid min-h-0 flex-1 gap-6 sm:grid-cols-2">
              <section>
                <h3 className="label mb-2">Interviews</h3>
                {s.interviews.length === 0 && <p className="text-sm text-muted">None scheduled.</p>}
                {s.interviews.slice(0, 3).map((a) => (
                  <div key={a.id} className="border-b rule py-2">
                    <p className="text-lg font-light">{a.company}</p>
                    <p className="font-mono text-xs text-muted">
                      {a.role} · {new Date(a.interview_at!).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} {timeOf(a.interview_at!, h24)}
                    </p>
                  </div>
                ))}
                {s.follow_ups.length > 0 && <h3 className="label mb-2 mt-4">Follow up</h3>}
                {s.follow_ups.slice(0, 3).map((a) => (
                  <p key={a.id} className="flex justify-between border-b rule py-1.5 text-sm">
                    <span>{a.company}</span>
                    <span className="font-mono text-xs text-warn">{a.next_follow_up}</span>
                  </p>
                ))}
              </section>
              <section className="min-h-0 overflow-hidden">
                <h3 className="label mb-2">Recent · {s.pending_responses} awaiting response</h3>
                {s.recent.slice(0, 5).map((a) => (
                  <div key={a.id} className="grid grid-cols-[1fr_auto] gap-2 border-b rule py-1.5 text-sm">
                    <span className="truncate">
                      {a.company} <span className="text-muted">· {a.role}</span>
                    </span>
                    <span className={`font-mono text-xs ${STATUS_TONE[a.status] ?? 'text-muted'}`} title={relative(a.updated_at)}>
                      {a.status}
                    </span>
                  </div>
                ))}
              </section>
            </div>
          </div>
        )}
      </StateView>
    </SlideFrame>
  )
}
