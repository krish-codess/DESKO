import { SlideFrame } from '@/components/shared/SlideFrame'
import { SetupHint, StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { relative } from '@/utils/format'
import { useWeather } from './api'

const deg = (n: number) => `${Math.round(n)}°`

export default function WeatherSlide(_: SlideProps) {
  const res = useWeather()
  const w = res.data
  return (
    <SlideFrame
      label="Weather"
      stale={res.stale && !!w}
      meta={w && <span className="font-mono">{relative(new Date(w.fetched_at * 1000))}</span>}
    >
      <StateView
        resource={res}
        onStatus={{
          409: (
            <SetupHint
              title="Where are you?"
              body="Set a location in Settings to show local weather. Weather comes from Open-Meteo; no account is needed."
              to="/settings#general"
              cta="Set location"
            />
          ),
          502: <SetupHint title="Weather is unavailable." body="The weather provider didn't respond. DESKOS will retry." to="/settings#general" cta="Settings" />,
        }}
      >
        {(w) => (
          <div className="flex h-full flex-col justify-between">
            <p className="text-lg font-light text-muted sm:text-2xl">{w.location}</p>
            <div>
              <div className="flex items-end justify-between gap-6">
                <span className="display text-[clamp(5rem,22vw,13rem)]" data-testid="temperature">
                  {deg(w.temperature)}
                </span>
                <div className="pb-3 text-right">
                  <p className="text-2xl font-light sm:text-4xl">{w.condition}</p>
                  {w.feels_like !== null && <p className="label mt-2">Feels {deg(w.feels_like)}</p>}
                </div>
              </div>
              <dl className="mt-6 grid grid-cols-3 border-t rule pt-4 font-mono text-sm">
                <Stat k="High / Low" v={`${deg(w.high)} / ${deg(w.low)}`} />
                <Stat k="Rain" v={w.rain_probability === null ? '—' : `${w.rain_probability}%`} />
                <Stat k="Wind" v={w.wind === null ? '—' : `${Math.round(w.wind)} ${w.units === 'imperial' ? 'mph' : 'km/h'}`} />
              </dl>
              {w.days.length > 0 && (
                <ol className="mt-4 grid grid-cols-3 gap-4 border-t rule pt-4">
                  {w.days.slice(0, 3).map((d) => (
                    <li key={d.date} className="text-sm">
                      <p className="label">{new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}</p>
                      <p className="mt-1 font-light">{d.condition}</p>
                      <p className="font-mono text-muted">
                        {deg(d.high)} · {deg(d.low)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </StateView>
    </SlideFrame>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="label">{k}</dt>
      <dd className="mt-1">{v}</dd>
    </div>
  )
}
