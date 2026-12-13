export interface Hydration {
  target_ml: number | null
  consumed_ml: number
  remaining_ml: number | null
  step_ml: number
  entries: { id: number; amount_ml: number; at: string }[]
  history: { date: string; ml: number }[]
}
