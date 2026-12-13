import { useState } from 'react'
import { get } from '@/services/api/client'
import type { Preferences } from '@/types/settings'

type Place = NonNullable<Preferences['location']>

/** City search via the backend's geocoder (Open-Meteo); browser geolocation as a shortcut. */
export function LocationSearch({ value, onChange }: { value: Place | null; onChange: (p: Place | null) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [err, setErr] = useState('')

  const search = async () => {
    setErr('')
    try {
      const r = await get<Place[]>(`/api/weather/geocode?q=${encodeURIComponent(q)}`)
      setResults(r)
      if (!r.length) setErr('No matches')
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => onChange({ name: 'Current location', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }),
      () => setErr('Location permission denied or unavailable'),
      { timeout: 10_000 },
    )

  return (
    <div>
      {value && (
        <p className="mb-3 flex items-center gap-3">
          <span className="text-lg">{value.name}</span>
          <button type="button" className="label hover:text-fg" onClick={() => onChange(null)}>
            clear
          </button>
        </p>
      )}
      <div className="flex gap-2">
        <input
          className="field"
          placeholder="Search a city"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void search())}
          aria-label="City"
        />
        <button type="button" className="btn shrink-0" disabled={q.length < 2} onClick={search}>
          Search
        </button>
        {'geolocation' in navigator && (
          <button type="button" className="btn shrink-0" onClick={locate} title="Use device location">
            ◎
          </button>
        )}
      </div>
      {err && <p className="mt-2 text-sm text-muted">{err}</p>}
      {results.length > 0 && (
        <ul className="mt-2">
          {results.map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <button type="button" className="w-full border-b rule py-2 text-left hover:text-accent" onClick={() => (onChange(r), setResults([]), setQ(''))}>
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
