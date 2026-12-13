import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'focus',
  title: 'Focus',
  description: 'Pomodoro timer synced across your screens',
  load: () => import('./FocusSlide'),
  defaultDuration: 15,
  profiles: ['focus', 'ambient'],
  priority: 40,
})
