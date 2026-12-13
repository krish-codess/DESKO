import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'workout',
  title: 'Workout',
  description: "Today's plan, exercises and weekly consistency",
  load: () => import('./WorkoutSlide'),
  defaultDuration: 12,
  profiles: ['health', 'ambient'],
  priority: 60,
})
