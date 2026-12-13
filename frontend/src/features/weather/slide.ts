import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'weather',
  title: 'Weather',
  description: 'Current conditions and a short forecast',
  load: () => import('./WeatherSlide'),
  defaultDuration: 15,
  profiles: ['ambient', 'health'],
  priority: 10,
  freshnessSeconds: 1800,
})
