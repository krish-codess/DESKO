import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'reminders',
  title: 'Reminders',
  description: 'Due and upcoming reminders with snooze and dismiss',
  load: () => import('./RemindersSlide'),
  defaultDuration: 12,
  profiles: ['ambient', 'health', 'career'],
  priority: 45,
})
