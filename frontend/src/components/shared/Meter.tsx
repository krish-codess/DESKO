interface BarProps {
  value: number | null | undefined
  max?: number
  tone?: 'fg' | 'accent' | 'accent-2' | 'blue' | 'green' | 'warn'
  label?: string
}

const toneVar = (t: BarProps['tone']) => `var(--${t === 'fg' ? 'fg' : t})`

/** Hairline progress bar. `null` renders as an explicit "unavailable" track, never zero. */
export function Bar({ value, max = 100, tone = 'fg', label }: BarProps) {
  const unavailable = value === null || value === undefined
  const pct = unavailable ? 0 : Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div
      className="relative h-[3px] w-full bg-line"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={unavailable ? undefined : value}
    >
      {!unavailable && (
        <div className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${pct}%`, background: toneVar(tone) }} />
      )}
    </div>
  )
}

interface RingProps {
  value: number
  max: number
  size?: number
  stroke?: number
  tone?: BarProps['tone']
  children?: React.ReactNode
}

export function Ring({ value, max, size = 160, stroke = 3, tone = 'accent', children }: RingProps) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={toneVar(tone)}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}
