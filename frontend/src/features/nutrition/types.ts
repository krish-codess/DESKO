export interface Meal {
  id: number
  name: string
  planned_time: string
  protein_g: number | null
  calories: number | null
  eaten_at: string | null
  day: string
}

export interface MealsToday {
  meals: Meal[]
  protein_target_g: number | null
  protein_g: number
  track_calories: boolean
  calorie_target: number | null
  calories: number | null
  dietary_notes: string
}
