import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'active-apps',
  title: 'Active Apps',
  description: 'Foreground application and time per app today (opt-in)',
  load: () => import('./ActiveAppsSlide'),
  defaultDuration: 12,
  profiles: ['system'],
  priority: 55,
  requiredIntegrations: ['laptop_agent'],
})
