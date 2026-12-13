import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'hydration',
  title: 'Hydration',
  description: 'Water against your daily target, with quick-add',
  load: () => import('./HydrationSlide'),
  defaultDuration: 10,
  profiles: ['health', 'ambient'],
  priority: 62,
})
