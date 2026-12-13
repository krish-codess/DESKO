import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'progress',
  title: 'Daily Progress',
  description: 'Tasks, focus, workout, water and protein in one line',
  load: () => import('./ProgressSlide'),
  defaultDuration: 12,
  profiles: ['ambient', 'health', 'focus'],
  priority: 80,
})
