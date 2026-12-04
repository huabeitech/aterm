import { useEffect, useRef, useState, type DragEvent } from 'react'
import type { ConnectionTreeProps } from './connectionTreeTypes'
import type { ConnectionTreeNode } from './connectionTreeModel'
import { calculateDirectoryDropTarget } from '../../features/directories/model/directoryModel'

type Target = { id: string | null; position: 'before' | 'after' | 'inside' | 'root' }
type DirectoryNode = Extract<ConnectionTreeNode, { kind: 'directory' }>

export function useConnectionTreeDrag(
  props: ConnectionTreeProps,
  reveal: (id: string) => void
) {
  const preview = useRef<HTMLElement | null>(null)
  const scroll = useRef<{ viewport: HTMLElement; speed: number } | null>(null)
  const frame = useRef<number | null>(null)
  const cancelled = useRef(false)
  const suppressUntil = useRef(0)
  const [target, setTarget] = useState<Target | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<string | null>(null)
  const active = !!props.draggingDirectoryID || props.draggingHostIDs.length > 0
  function clearTimer() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    pending.current = null
  }
  function stopScroll() {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    scroll.current = null
  }
  function autoScroll(event: DragEvent<HTMLElement>) {
    const viewport = (event.currentTarget.closest('[data-slot="scroll-area-viewport"]') ??
      event.currentTarget.querySelector('[data-slot="scroll-area-viewport"]')) as HTMLElement | null
    if (!viewport) return
    const bounds = viewport.getBoundingClientRect()
    const edge = Math.min(48, bounds.height / 4)
    const speed =
      event.clientY < bounds.top + edge
        ? -Math.max(0, (bounds.top + edge - event.clientY) / edge) * 12
        : Math.max(0, (event.clientY - bounds.bottom + edge) / edge) * 12
    scroll.current = { viewport, speed }
    if (!speed) {
      stopScroll()
      return
    }
    if (frame.current !== null) return
    const tick = () => {
      const current = scroll.current
      if (!current) return
      const before = current.viewport.scrollTop
      current.viewport.scrollTop += current.speed
      if (before !== current.viewport.scrollTop) {
        setTarget(null)
        clearTimer()
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function clear() {
    stopScroll()
    clearTimer()
    setTarget(null)
  }
  useEffect(() => {
    if (!active) {
      cancelled.current = false
      clear()
    }
    return () => {
      clearTimer()
      stopScroll()
    }
  }, [active])
  useEffect(
    () => () => {
      preview.current?.remove()
    },
    []
  )
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && active) {
        event.preventDefault()
        cancelled.current = true
        end()
      }
    }
    window.addEventListener('keydown', cancel, true)
    return () => {
      window.removeEventListener('keydown', cancel, true)
    }
  }, [active])

  function resolve(event: DragEvent<HTMLElement>, node?: DirectoryNode): Target | null {
    if (cancelled.current || !active || props.busyAction) return null
    if (!node) return { id: null, position: 'root' }
    if (!props.draggingDirectoryID) return { id: node.id, position: 'inside' }
    return calculateDirectoryDropTarget(
      event,
      event.currentTarget.getBoundingClientRect(),
      node.directory,
      node.depth,
      props.draggingDirectoryID,
      props.directoryTree.map((entry) => entry.directory)
    )
  }

  function over(event: DragEvent<HTMLElement>, node?: DirectoryNode) {
    if (!active) return
    event.preventDefault()
    event.stopPropagation()
    if (node) autoScroll(event)
    else stopScroll()
    const next = resolve(event, node)
    event.dataTransfer.dropEffect = next ? 'move' : 'none'
    setTarget(next)
    const expandID =
      next?.position === 'inside' && node && !node.expanded ? node.id : null
    if (expandID !== pending.current) {
      clearTimer()
      if (expandID) {
        pending.current = expandID
        timer.current = setTimeout(() => {
          reveal(expandID)
          clearTimer()
        }, 650)
      }
    }
  }

  function leave(event: DragEvent<HTMLElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))
      return
    clear()
  }

  function start(event: DragEvent<HTMLElement>, node: DirectoryNode) {
    event.stopPropagation()
    if (props.busyAction) {
      event.preventDefault()
      return
    }
    cancelled.current = false
    clear()
    preview.current?.remove()
    const ghost = document.createElement('div')
    ghost.className = 'connection-drag-preview'
    ghost.textContent = node.directory.name
    document.body.append(ghost)
    preview.current = ghost
    event.dataTransfer.setDragImage(ghost, 16, 16)
    props.onDirectoryDragStart(event, node.directory)
  }

  function end() {
    suppressUntil.current = Date.now() + 350
    preview.current?.remove()
    preview.current = null
    clear()
    props.onHostDragEnd()
    props.onDirectoryDragEnd()
  }

  function drop(event: DragEvent<HTMLElement>, node?: DirectoryNode) {
    if (!active) return
    event.preventDefault()
    event.stopPropagation()
    const next = resolve(event, node)
    clear()
    if (!next) {
      end()
      return
    }
    if (props.draggingDirectoryID) {
      suppressUntil.current = Date.now() + 350
      preview.current?.remove()
      props.onDirectoryDrop(event, node?.directory ?? null, node?.depth)
      return
    }
    if (node) reveal(node.id)
    props.onMoveHosts(props.draggingHostIDs, node?.id ?? '')
    end()
  }

  function backgroundOver(event: DragEvent<HTMLElement>) {
    if (!active) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'none'
    setTarget(null)
    clearTimer()
    autoScroll(event)
  }

  return {
    target,
    active,
    start,
    over,
    leave,
    drop,
    end,
    backgroundOver,
    suppressClick: () => active || Date.now() < suppressUntil.current
  }
}
export type ConnectionTreeDrag = ReturnType<typeof useConnectionTreeDrag>
