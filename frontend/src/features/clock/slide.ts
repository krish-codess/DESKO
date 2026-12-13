import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'clock',
  title: 'Clock',
  description: 'Large time, date and greeting',
  load: () => import('./ClockSlide'),
  defaultDuration: 20,
  profiles: ['ambient', 'focus', 'system', 'health', 'career'],
  priority: 0,
})
