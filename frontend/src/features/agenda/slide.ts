import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'agenda',
  title: 'Agenda',
  description: "Today's events, what's next and free time",
  load: () => import('./AgendaSlide'),
  defaultDuration: 20,
  profiles: ['ambient', 'focus', 'career'],
  priority: 20,
  requiredIntegrations: ['google_calendar'],
  freshnessSeconds: 600,
})
