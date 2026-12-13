export interface FocusState {
  id: number | null
  kind: 'focus' | 'break'
  state: 'idle' | 'running' | 'paused'
  planned_seconds: number
  elapsed_seconds: number
  task_title: string | null
  task_id: number | null
  server_time: string
  completed_today: number
  focus_seconds_today: number
  focus_minutes: number
  break_minutes: number
}
