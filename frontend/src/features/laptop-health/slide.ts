import { defineSlide } from '@/types/slide'

export default defineSlide({
  id: 'laptop-health',
  title: 'Laptop Health',
  description: 'CPU, memory, GPU, disk, network and battery from the laptop agent',
  load: () => import('./LaptopHealthSlide'),
  defaultDuration: 15,
  profiles: ['system', 'focus'],
  priority: 50,
  requiredIntegrations: ['laptop_agent'],
  freshnessSeconds: 30,
})
