import { type DragEvent, useEffect, useRef, useState } from 'react'
import { domain } from '../../../api/types'
import type { HostSortScope } from '../../../components/common/types'
import { getHostDragIDs } from '../../../components/hosts/selectionState'

type Placement = 'before' | 'after'

export function useHostReordering({
  hosts,
  selectedIDs,
  reorderScope,
  onHostDragStart,
  onHostDragEnd,
  onReorderHosts,
  allowDrag = false
}: {
  allowDrag?: boolean
  hosts: domain.Host[]
  selectedIDs: string[]
  reorderScope: HostSortScope | null
  onHostDragStart: (ids: string[]) => void
  onHostDragEnd: () => void
  onReorderHosts: (scope: HostSortScope, ids: string[]) => void
}) {
  const [reordered, setReordered] = useState<{ source: domain.Host[]; hosts: domain.Host[] } | null>(null)
  const orderedHosts = reordered?.source === hosts ? reordered.hosts : hosts
  const [draggingHostIDs, setDraggingHostIDs] = useState<string[]>([])
  const [hostDropTarget, setHostDropTarget] = useState<{ id: string; placement: Placement } | null>(
    null
  )
  const drag = useRef<{ ids: string[]; listeners: AbortController } | null>(null)
  const canReorder = reorderScope !== null

  useEffect(() => () => drag.current?.listeners.abort(), [])

  function startHostDrag(event: DragEvent<HTMLTableRowElement>, host: domain.Host) {
    if (!canReorder && !allowDrag) {
      event.preventDefault()
      return
    }
    const dragIDs = getHostDragIDs(selectedIDs, host.id)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-ssh-connect-hosts', JSON.stringify(dragIDs))
    event.dataTransfer.setData('text/plain', dragIDs.join(','))
    drag.current?.listeners.abort()
    const listeners = new AbortController()
    const { signal } = listeners
    drag.current = { ids: dragIDs, listeners }
    event.currentTarget.addEventListener('dragend', finishHostDrag, { signal })
    window.addEventListener('drop', () => {
      // Let the drop target use the drag state before clearing it.
      window.setTimeout(() => {
        if (!signal.aborted) finishHostDrag()
      }, 0)
    }, { capture: true, signal })
    setDraggingHostIDs(dragIDs)
    onHostDragStart(dragIDs)
  }

  function finishHostDrag() {
    drag.current?.listeners.abort()
    drag.current = null
    setDraggingHostIDs([])
    setHostDropTarget(null)
    onHostDragEnd()
  }

  const placement = (event: DragEvent<HTMLTableRowElement>): Placement => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return event.clientY > bounds.top + bounds.height / 2 ? 'after' : 'before'
  }

  function handleHostDragOver(event: DragEvent<HTMLTableRowElement>, targetHost: domain.Host) {
    const draggedIDs = drag.current?.ids
    if (!canReorder || !draggedIDs?.length || draggedIDs.includes(targetHost.id)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const nextPlacement = placement(event)
    setHostDropTarget((current) =>
      current?.id === targetHost.id && current.placement === nextPlacement
        ? current
        : { id: targetHost.id, placement: nextPlacement }
    )
  }

  function dropHostsToPosition(event: DragEvent<HTMLTableRowElement>, targetHost: domain.Host) {
    if (!canReorder || !reorderScope) return
    event.preventDefault()
    const draggedIDs = new Set(drag.current?.ids)
    if (!draggedIDs.size || draggedIDs.has(targetHost.id)) return
    const draggedHosts = orderedHosts.filter((host) => draggedIDs.has(host.id))
    const remainingHosts = orderedHosts.filter((host) => !draggedIDs.has(host.id))
    const targetIndex = remainingHosts.findIndex((host) => host.id === targetHost.id)
    if (targetIndex < 0) return
    const insertIndex = targetIndex + (placement(event) === 'after' ? 1 : 0)
    const nextHosts = [
      ...remainingHosts.slice(0, insertIndex),
      ...draggedHosts,
      ...remainingHosts.slice(insertIndex)
    ]
    if (nextHosts.every((host, index) => host.id === orderedHosts[index].id)) return
    setReordered({ source: hosts, hosts: nextHosts })
    onReorderHosts(
      reorderScope,
      nextHosts.map((host) => host.id)
    )
  }

  return {
    orderedHosts,
    draggingHostIDs,
    hostDropTarget,
    canReorder,
    startHostDrag,
    handleHostDragOver,
    dropHostsToPosition
  }
}
