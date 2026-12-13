import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'career',
  title: 'Career',
  description: 'Applications, interviews and follow-ups from your job tracker',
  load: () => import('./CareerSlide'),
  defaultDuration: 15,
  profiles: ['career'],
  priority: 70,
  requiredIntegrations: ['career_tracker'],
})
