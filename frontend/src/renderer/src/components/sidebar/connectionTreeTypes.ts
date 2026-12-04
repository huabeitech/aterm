import type { DragEvent } from 'react'
import type { domain } from '../../api/types'
import type { BusyAction, DirectoryTreeItem, ViewID } from '../common/types'

export interface ConnectionTreeProps {
  loading: boolean
  directoryTree: DirectoryTreeItem[]
  activeView: ViewID
  activeDirectoryID: string | null
  busyAction: BusyAction
  draggingDirectoryID: string | null
  draggingHostIDs: string[]
  onSelectView: (view: ViewID) => void
  onSelectDirectory: (id: string) => void
  onCreateHost: (directoryID?: string) => void
  onMoveHosts: (ids: string[], directoryID: string) => void
  onHostDragEnd: () => void
  onStartCreateDirectory: (parentID?: string) => void
  onStartRenameDirectory: (directory: domain.Directory) => void
  onDeleteDirectory: (directory: domain.Directory) => void
  onDirectoryDragStart: (event: DragEvent<HTMLElement>, directory: domain.Directory) => void
  onDirectoryDrop: (
    event: DragEvent<HTMLElement>,
    directory: domain.Directory | null,
    depth?: number
  ) => void
  onDirectoryDragEnd: () => void
}
