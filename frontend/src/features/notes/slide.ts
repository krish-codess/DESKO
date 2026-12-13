import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'notes',
  title: 'Notes',
  description: 'Quick capture by text or voice; turn notes into tasks',
  load: () => import('./NotesSlide'),
  defaultDuration: 12,
  profiles: ['focus'],
  priority: 90,
})
