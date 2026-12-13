import { Component, Suspense, type ReactNode } from 'react'
import { SlideFrame } from '@/components/shared/SlideFrame'

interface Props {
  title: string
  children: ReactNode
}
interface State {
  error: Error | null
}

/** Isolates each slide: a crash or a failed chunk load affects that slide only. */
export class SlideBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error(`[deskos] slide "${this.props.title}" crashed`, error)
  }

  render() {
    if (this.state.error) {
      return (
        <SlideFrame label={this.props.title}>
          <div className="flex h-full flex-col justify-end gap-4">
            <p className="text-2xl font-light">This view couldn't load.</p>
            <p className="label">{this.state.error.message.slice(0, 120)}</p>
            <button className="btn self-start" onClick={() => this.setState({ error: null })}>
              Try again
            </button>
          </div>
        </SlideFrame>
      )
    }
    return (
      <Suspense
        fallback={
          <SlideFrame label={this.props.title}>
            <div className="label">Loading…</div>
          </SlideFrame>
        }
      >
        {this.props.children}
      </Suspense>
    )
  }
}
