/** Mirrors backend/app/schemas/settings.py. */
export type ThemeId = 'midnight' | 'paper' | 'graphite' | 'plum' | 'custom'
export type ProfileId = 'ambient' | 'focus' | 'system' | 'health' | 'career'
export type Density = 'calm' | 'dense'

export interface SlideEntry {
  id: string
  enabled: boolean
  duration: number
}

export interface ProfileConfig {
  slides: SlideEntry[]
  density: Density
}

export interface ScheduleRule {
  start: string
  end: string
  profile: string
}

export interface DisplayConfig {
  theme: ThemeId
  custom_colors: { bg: string; fg: string; accent: string }
  active_profile: string
  auto_rotate: boolean
  resume_after_seconds: number
  transition: 'fade' | 'slide' | 'none'
  profiles: Record<string, ProfileConfig>
  schedule: ScheduleRule[]
}

export interface Preferences {
  clock_24h: boolean
  show_seconds: boolean
  units: 'metric' | 'imperial'
  location: { name: string; lat: number; lon: number } | null
  workday_start: string
  workday_end: string
  focus_minutes: number
  break_minutes: number
  quiet_hours: { start: string; end: string } | null
}

export interface HealthTargets {
  water_target_ml: number | null
  water_step_ml: number
  protein_target_g: number | null
  track_calories: boolean
  calorie_target: number | null
  dietary_notes: string
}

export interface Privacy {
  track_active_apps: boolean
  store_window_titles: boolean
}

export interface SettingsDoc {
  display: DisplayConfig
  preferences: Preferences
  health: HealthTargets
  privacy: Privacy
}

export interface User {
  id: number
  email: string
  display_name: string
  timezone: string
  onboarded: boolean
}
