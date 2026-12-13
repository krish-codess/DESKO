/** Every metric is optional: the agent reports only what the hardware exposes. */
export interface Telemetry {
  hostname?: string
  os?: string
  uptime_s?: number | null
  cpu?: { percent: number | null; cores: number | null; freq_mhz: number | null; temp_c: number | null } | null
  memory?: { percent: number | null; used: number | null; total: number | null } | null
  gpus?: { name: string; percent: number | null; mem_used: number | null; mem_total: number | null; temp_c: number | null }[]
  disks?: { mount: string; percent: number; used: number; total: number }[]
  network?: { sent_bps: number | null; recv_bps: number | null; connected: boolean | null } | null
  battery?: { percent: number | null; plugged: boolean | null; secs_left: number | null } | null
  active_app?: { app: string; title: string } | null
  at?: string
}

export interface Device {
  id: number
  name: string
  online: boolean
  paused: boolean
  created_at: string
  last_seen_at: string | null
  latest: Telemetry
}
