import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { AccountSection } from './AccountSection'
import { DevicesSection } from './DevicesSection'
import { DisplaySection } from './DisplaySection'
import { GeneralSection } from './GeneralSection'
import { HealthSection } from './HealthSection'
import { InstallSection } from './InstallSection'
import { IntegrationsSection } from './IntegrationsSection'
import { PrivacySection } from './PrivacySection'
import { RemindersSection } from './RemindersSection'

const SECTIONS = [
  ['general', 'General', GeneralSection],
  ['display', 'Display', DisplaySection],
  ['health', 'Health', HealthSection],
  ['reminders', 'Reminders', RemindersSection],
  ['devices', 'Devices', DevicesSection],
  ['privacy', 'Privacy', PrivacySection],
  ['integrations', 'Integrations', IntegrationsSection],
  ['install', 'Phone & install', InstallSection],
  ['account', 'Account', AccountSection],
] as const

export default function SettingsPage() {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash])
  return (
    <div className="mx-auto flex h-full max-w-5xl">
      <nav className="hidden w-48 shrink-0 flex-col gap-1 border-r rule px-6 py-8 md:flex" aria-label="Settings sections">
        {SECTIONS.map(([id, name]) => (
          <a key={id} href={`#${id}`} className="label py-1 hover:text-fg">
            {name}
          </a>
        ))}
      </nav>
      <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-10">
        {SECTIONS.map(([id, name, C]) => (
          <section key={id} id={id} className="mb-16 scroll-mt-6">
            <h2 className="display mb-6 text-3xl">{name}</h2>
            <C />
          </section>
        ))}
      </div>
    </div>
  )
}
