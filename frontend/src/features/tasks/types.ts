export interface Task {
  id: number
  title: string
  notes: string
  priority: 1 | 2 | 3
  due_at: string | null
  scheduled_start: string | null
  duration_min: number | null
  is_today: boolean
  completed_at: string | null
  created_at: string
  overdue: boolean
}

export interface TaskSummary {
  tasks: Task[]
  completed_today: number
  pending: number
  overdue: number
}
