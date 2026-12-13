import type { Engine } from './useCarouselEngine'

interface Props {
  engine: Engine
  titles: string[]
  chromeless: boolean
}

/** Segmented progress rail + prev/pause/next. In desk mode it fades until the user touches. */
export function CarouselControls({ engine, titles, chromeless }: Props) {
  const hidden = chromeless && !engine.holding && !engine.paused
  return (
    <div
      className={`flex items-center gap-3 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 transition-opacity duration-500 ${
        hidden ? 'opacity-25' : 'opacity-100'
      }`}
    >
      <div className="flex flex-1 gap-1" role="tablist" aria-label="Slides">
        {titles.map((t, i) => (
          <button
            key={t + i}
            role="tab"
            aria-selected={i === engine.index}
            aria-label={t}
            onClick={() => {
              engine.interact()
              engine.goTo(i)
            }}
            className="group relative h-6 flex-1"
          >
            <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
            {i === engine.index && (
              <span
                key={engine.cycle?.startedAt ?? 'still'}
                className="absolute left-0 top-1/2 h-px -translate-y-1/2 bg-fg"
                style={
                  engine.cycle
                    ? { width: '100%', animation: `deskos-fill ${engine.cycle.length}ms linear both` }
                    : { width: '100%' }
                }
              />
            )}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1 font-mono text-xs text-muted">
        <button className="btn btn-ghost h-9 min-h-0 w-9 px-0" aria-label="Previous slide" onClick={() => (engine.interact(), engine.prev())}>
          ←
        </button>
        <button
          className="btn btn-ghost h-9 min-h-0 px-2"
          aria-label={engine.paused ? 'Resume rotation' : 'Pause rotation'}
          aria-pressed={engine.paused}
          onClick={engine.togglePause}
        >
          {engine.paused ? '▶' : '❙❙'}
        </button>
        <button className="btn btn-ghost h-9 min-h-0 w-9 px-0" aria-label="Next slide" onClick={() => (engine.interact(), engine.next())}>
          →
        </button>
      </div>
      <style>{`@keyframes deskos-fill { from { width: 0 } to { width: 100% } }`}</style>
    </div>
  )
}
