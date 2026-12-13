export interface ActiveApps {
  enabled: boolean
  current: { device: string; app: string; title: string; since: string }[]
  today: { app: string; seconds: number }[]
}
