import { useEffect, useState } from 'react'

type BIPEvent = Event & { prompt: () => Promise<void> }

export function InstallSection() {
  const [prompt, setPrompt] = useState<BIPEvent | null>(null)
  const installed = window.matchMedia?.('(display-mode: standalone)').matches
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault()
      setPrompt(e as BIPEvent)
    }
    window.addEventListener('beforeinstallprompt', on)
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])
  return (
    <div className="grid max-w-xl gap-4 text-sm">
      {installed ? (
        <p className="text-green">DESKOS is installed on this device.</p>
      ) : prompt ? (
        <button className="btn btn-primary self-start" onClick={() => prompt.prompt()}>
          Install DESKOS
        </button>
      ) : (
        <p className="text-muted">
          To install: Chrome on Android → menu ⋮ → <em>Install app</em> or <em>Add to Home screen</em>. Safari on iPhone → Share → <em>Add to Home Screen</em>.
          {!window.isSecureContext && ' This page is not on HTTPS, so the browser will only add a shortcut and offline mode and screen wake lock are unavailable. See docs/phone-setup.md for HTTPS options.'}
        </p>
      )}
      <p className="text-muted">
        For an old phone on your desk: open <strong>Desk mode</strong> (⛶ in the top bar), keep it on a charger, and set the phone's screen timeout to the longest value. Full steps in docs/phone-setup.md.
      </p>
      <p className="text-muted">This phone is only a display. Replacing it means signing in on the new phone — nothing to migrate.</p>
    </div>
  )
}
