import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'tasks',
  title: 'Tasks',
  description: "Today's priorities with one-tap completion",
  load: () => import('./TasksSlide'),
  defaultDuration: 20,
  profiles: ['ambient', 'focus'],
  priority: 30,
})
