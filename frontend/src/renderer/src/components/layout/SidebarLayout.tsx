import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { t } from '../../../../shared/i18n'
import { sidebarLayout } from '../../features/workspace/sidebarLayout'
import { useSidebarDrawerAnimation } from './useSidebarDrawerAnimation'

type Props = {
  side?: 'left' | 'right'
  sidebarID?: string
  preferredWidth: number
  minimumWidth?: number
  maximumWidth?: number
  minimumContentWidth?: number
  keyboardStep?: number
  separatorLabel?: string
  hidden: boolean
  onWidthCommit: (width: number) => void
  sidebar: ReactNode
  children: ReactNode
}

// Preferences flow into layout. Only explicit pointer/keyboard actions flow back out.
export function SidebarLayout({
  side = 'left',
  sidebarID,
  preferredWidth,
  hidden,
  onWidthCommit,
  sidebar,
  children,
  minimumWidth,
  maximumWidth = sidebarLayout.maxWidth,
  minimumContentWidth = side === 'right' ? 440 : sidebarLayout.minimumContentWidth,
  keyboardStep = 10,
  separatorLabel
}: Props) {
  useTranslation()
  const right = side === 'right'
  const minimum = minimumWidth ?? (right ? sidebarLayout.inspectorMinWidth : sidebarLayout.minWidth)
  const direction = right ? -1 : 1
  const root = useRef<HTMLDivElement>(null)
  const drawer = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)
  const [availableWidth, setAvailableWidth] = useState<number | null>(null)
  const [dragWidth, setDragWidth] = useState<number | null>(null)
  const maximum =
    availableWidth === null
      ? maximumWidth
      : Math.max(minimum, Math.min(maximumWidth, availableWidth - minimumContentWidth - 1))
  const clampWidth = (value: number) => Math.max(minimum, Math.min(value, maximum))
  const width = clampWidth(dragWidth ?? preferredWidth)
  useLayoutEffect(() => {
    const element = root.current!
    const observer = new ResizeObserver(() => setAvailableWidth(element.clientWidth))
    setAvailableWidth(element.clientWidth)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (hidden) {
      drag.current = null
      setDragWidth(null)
    }
    drawer.current!.inert = hidden
  }, [hidden])
  useSidebarDrawerAnimation(root, drawer, hidden, width, right)

  function commit(value: number) {
    onWidthCommit(clampWidth(value))
  }

  return (
    <div ref={root} className="workspace-body h-full min-w-0 min-h-0 overflow-hidden">
      <div
        className="workspace-splitter grid h-full min-w-0 min-h-0"
        style={{
          gridTemplateColumns: right
            ? `minmax(0, 1fr) ${hidden ? 0 : 1}px ${hidden ? 0 : width}px`
            : `${hidden ? 0 : width}px ${hidden ? 0 : 1}px minmax(0, 1fr)`
        }}
      >
        <div
          ref={drawer}
          id={sidebarID}
          className={`row-start-1 ${right ? 'col-start-3 justify-self-end' : 'col-start-1'} relative z-[1] grid grid-rows-[minmax(0,_1fr)_auto] min-w-0 min-h-0 overflow-hidden bg-[var(--hosts-background)] [-webkit-app-region:no-drag]`}
          style={{ width, display: hidden ? 'none' : undefined }}
        >
          {sidebar}
        </div>
        {!hidden ? (
          <div
            role="separator"
            aria-controls={sidebarID}
            aria-orientation="vertical"
            aria-label={separatorLabel ?? t('common:resizePanels')}
            aria-valuemin={minimum}
            aria-valuemax={maximum}
            aria-valuenow={Math.round(width)}
            tabIndex={0}
            className="split-handle row-start-1 col-start-2 relative flex items-center justify-center bg-border outline-none focus-visible:ring-1 focus-visible:ring-ring after:absolute after:inset-y-0 after:left-1/2 after:-translate-x-1/2 touch-none [-webkit-app-region:no-drag]"
            data-resizing={dragWidth !== null || undefined}
            onPointerDown={(event) => {
              if (event.button !== 0 || root.current?.hasAttribute('data-sidebar-animating')) return
              event.preventDefault()
              event.currentTarget.focus({ preventScroll: true })
              event.currentTarget.setPointerCapture(event.pointerId)
              drag.current = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startWidth: width
              }
            }}
            onPointerMove={(event) => {
              const current = drag.current
              if (!current || current.pointerId !== event.pointerId) return
              setDragWidth(clampWidth(current.startWidth + direction * (event.clientX - current.startX)))
            }}
            onPointerUp={(event) => {
              const current = drag.current
              if (!current || current.pointerId !== event.pointerId) return
              if (event.clientX !== current.startX)
                commit(current.startWidth + direction * (event.clientX - current.startX))
              drag.current = null
              setDragWidth(null)
              event.currentTarget.releasePointerCapture(event.pointerId)
            }}
            onLostPointerCapture={() => {
              drag.current = null
              setDragWidth(null)
            }}
            onKeyDown={(event) => {
              const next =
                event.key === 'Home'
                  ? minimum
                  : event.key === 'End'
                    ? maximum
                    : event.key === 'ArrowLeft'
                      ? width - direction * keyboardStep
                      : event.key === 'ArrowRight'
                        ? width + direction * keyboardStep
                        : null
              if (next === null) return
              event.preventDefault()
              commit(next)
            }}
          >
            <div />
          </div>
        ) : (
          <div className="row-start-1 col-start-2" />
        )}
        <div
          className={`workspace-content row-start-1 ${right ? 'col-start-1' : 'col-start-3'} min-w-0 min-h-0 relative overflow-hidden`}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
