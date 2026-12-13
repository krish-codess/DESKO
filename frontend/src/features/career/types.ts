export type CareerStatus = 'saved' | 'applied' | 'screening' | 'interview' | 'offer' | 'shortlisted' | 'rejected' | 'withdrawn' | 'ghosted'

export interface Application {
  id: number
  external_id: string | null
  company: string
  role: string
  applied_on: string | null
  status: CareerStatus
  recruiter_name: string
  recruiter_contact: string
  interview_at: string | null
  last_interaction_at: string | null
  next_follow_up: string | null
  notes: string
  source: 'manual' | 'webhook'
  updated_at: string
}

export interface CareerSummary {
  total: number
  counts: Partial<Record<CareerStatus, number>>
  pending_responses: number
  interviews: Application[]
  follow_ups: Application[]
  recent: Application[]
}
