import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'nutrition',
  title: 'Nutrition',
  description: 'Planned meals, protein and optional calories against your own targets',
  load: () => import('./NutritionSlide'),
  defaultDuration: 12,
  profiles: ['health'],
  priority: 65,
})
