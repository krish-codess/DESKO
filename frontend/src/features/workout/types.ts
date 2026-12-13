export interface Exercise {
  name: string
  sets: number | null
  reps: string
  minutes: number | null
}

export interface WorkoutPlan {
  id: number
  name: string
  weekdays: number[]
  exercises: Exercise[]
  est_minutes: number
}

export interface WorkoutToday {
  plan: WorkoutPlan | null
  completed: boolean
  log_id: number | null
  this_week: number
  history: { day: string; name: string }[]
}
