export interface Progress {
  date: string
  tasks: { done: number; open: number; incomplete: { id: number; title: string }[] }
  focus_minutes: number
  workout: { planned: boolean; done: boolean }
  water: { ml: number; target_ml: number | null }
  protein: { g: number; target_g: number | null }
  meals: { eaten: number; planned: number }
}
