import { Bar } from '@/components/shared/Meter'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { SetupHint, StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { bytes, rate, relative } from '@/utils/format'
import { useLiveDevices } from './api'
import type { Device } from './types'

const pct = (v: number | null | undefined) => (v === null || v === undefined ? 'n/a' : `${Math.round(v)}%`)
const temp = (v: number | null | undefined) => (v === null || v === undefined ? 'n/a' : `${Math.round(v)}°C`)

function uptime(s: number | null | undefined) {
  if (!s) return 'n/a'
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  return d ? `${d}d ${h}h` : `${h}h ${Math.floor((s % 3600) / 60)}m`
}

export default function LaptopHealthSlide(_: SlideProps) {
  const res = useLiveDevices()
  return (
    <SlideFrame label="Laptop" stale={res.stale && !!res.data}>
      <StateView
        resource={res}
        isEmpty={(d) => d.length === 0}
        empty={
          <SetupHint
            title="No laptop connected."
            body="Install the DESKOS agent on your Windows laptop to see CPU, memory, GPU, disk, network and battery here."
            to="/settings#devices"
            cta="Pair a laptop"
          />
        }
      >
        {() => <DeviceView d={res.devices![0]} others={res.devices!.length - 1} />}
      </StateView>
    </SlideFrame>
  )
}

function DeviceView({ d, others }: { d: Device; others: number }) {
  const t = d.latest
  const status = d.paused ? 'Monitoring paused' : d.online ? 'Live' : d.last_seen_at ? `Last seen ${relative(d.last_seen_at)}` : 'Never connected'
  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex items-baseline justify-between">
        <p className="text-3xl font-light tracking-tight">{d.name}</p>
        <p className={`label flex items-center gap-2 ${d.online && !d.paused ? 'text-green' : ''}`}>
          {d.online && !d.paused && <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-green" />}
          {status}
        </p>
      </div>
      {!t.at ? (
        <p className="text-muted">Waiting for the first report from this laptop.</p>
      ) : (
        <div className={`grid grid-cols-2 gap-x-8 gap-y-5 font-mono text-sm ${d.online ? '' : 'opacity-50'}`}>
          <Metric k="CPU" v={pct(t.cpu?.percent)} bar={t.cpu?.percent} sub={`temp ${temp(t.cpu?.temp_c)}`} />
          <Metric
            k="Memory"
            v={pct(t.memory?.percent)}
            bar={t.memory?.percent}
            sub={t.memory?.used ? `${bytes(t.memory.used)} / ${bytes(t.memory.total)}` : 'n/a'}
          />
          {t.gpus && t.gpus.length > 0 ? (
            t.gpus.slice(0, 2).map((g, i) => (
              <Metric
                key={i}
                k={`GPU ${g.name ? '· ' + g.name.replace(/NVIDIA GeForce /, '') : ''}`}
                v={pct(g.percent)}
                bar={g.percent}
                tone="accent"
                sub={`${g.mem_used !== null ? `${bytes(g.mem_used)} / ${bytes(g.mem_total)}` : 'mem n/a'} · ${temp(g.temp_c)}`}
              />
            ))
          ) : (
            <Metric k="GPU" v="n/a" bar={null} sub="not reported by this hardware" />
          )}
          {t.disks?.slice(0, 2).map((disk) => (
            <Metric key={disk.mount} k={`Disk ${disk.mount}`} v={pct(disk.percent)} bar={disk.percent} tone="blue" sub={`${bytes(disk.used)} / ${bytes(disk.total)}`} />
          ))}
          <div>
            <p className="label">Network</p>
            <p className="mt-1">↓ {rate(t.network?.recv_bps)}</p>
            <p className="text-muted">↑ {rate(t.network?.sent_bps)}</p>
          </div>
          <div>
            <p className="label">Battery · Uptime</p>
            <p className="mt-1">
              {t.battery ? `${pct(t.battery.percent)} ${t.battery.plugged ? '· charging' : ''}` : 'No battery'}
            </p>
            <p className="text-muted">{uptime(t.uptime_s)}</p>
          </div>
        </div>
      )}
      {others > 0 && <p className="label">+{others} more device{others > 1 ? 's' : ''} in Settings</p>}
    </div>
  )
}

function Metric({ k, v, bar, sub, tone = 'fg' }: { k: string; v: string; bar: number | null | undefined; sub: string; tone?: 'fg' | 'accent' | 'blue' }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="label truncate">{k}</p>
        <p className="text-lg">{v}</p>
      </div>
      <div className="my-2">
        <Bar value={bar} tone={(bar ?? 0) > 90 ? 'warn' : tone} label={k} />
      </div>
      <p className="truncate text-xs text-muted">{sub}</p>
    </div>
  )
}
