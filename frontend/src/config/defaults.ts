import type { SettingsDoc } from '@/types/settings'

/** Mirrors backend defaults; used before settings load and in tests. No personal data. */
export const DEFAULT_SETTINGS: SettingsDoc = {
  display: {
    theme: 'midnight',
    custom_colors: { bg: '#141416', fg: '#efede8', accent: '#9b8ec4' },
    active_profile: 'ambient',
    auto_rotate: true,
    resume_after_seconds: 30,
    transition: 'fade',
    profiles: {},
    schedule: [],
  },
  preferences: {
    clock_24h: true,
    show_seconds: false,
    units: 'metric',
    location: null,
    workday_start: '09:00',
    workday_end: '21:00',
    focus_minutes: 25,
    break_minutes: 5,
    quiet_hours: { start: '22:30', end: '07:00' },
  },
  health: {
    water_target_ml: null,
    water_step_ml: 250,
    protein_target_g: null,
    track_calories: false,
    calorie_target: null,
    dietary_notes: '',
  },
  privacy: { track_active_apps: false, store_window_titles: false },
}

export const PROFILES = [
  { id: 'ambient', name: 'Ambient', note: 'Calm overview for the desk' },
  { id: 'focus', name: 'Focus', note: 'Tasks, timer, agenda' },
  { id: 'system', name: 'System', note: 'Laptop health and activity' },
  { id: 'health', name: 'Health', note: 'Water, meals, workout' },
  { id: 'career', name: 'Career', note: 'Applications and follow-ups' },
] as const

export const THEMES = ['midnight', 'paper', 'graphite', 'plum', 'custom'] as const
