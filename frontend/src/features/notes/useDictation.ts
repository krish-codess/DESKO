import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Browser speech-to-text (Web Speech API). Chrome on Android/desktop supports it; many browsers
 * don't — `supported` is false there and the UI falls back to typing or OS dictation
 * (Gboard voice, Windows Win+H, Wispr Flow) straight into the text field.
 */
interface SpeechRec {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

function ctor(): (new () => SpeechRec) | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export function useDictation(onText: (finalText: string) => void) {
  const Rec = ctor()
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const rec = useRef<SpeechRec | null>(null)
  const cb = useRef(onText)
  cb.current = onText

  const stop = useCallback(() => rec.current?.stop(), [])

  const start = useCallback(() => {
    if (!Rec) return
    setError('')
    const r = new Rec()
    r.lang = navigator.language || 'en-US'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) cb.current(res[0].transcript.trim())
        else live += res[0].transcript
      }
      setInterim(live)
    }
    r.onerror = (e) => setError(e.error === 'not-allowed' ? 'Microphone permission denied.' : `Dictation error: ${e.error}`)
    r.onend = () => {
      setListening(false)
      setInterim('')
    }
    rec.current = r
    r.start()
    setListening(true)
  }, [Rec])

  useEffect(() => () => rec.current?.stop(), [])

  return { supported: !!Rec, listening, interim, error, start, stop }
}
