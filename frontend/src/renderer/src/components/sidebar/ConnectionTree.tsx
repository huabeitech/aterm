import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronDown, ChevronRight, Clock3, Folder, FolderOpen, FolderPlus, Pencil, Plus, Server, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { t } from '../../../../shared/i18n'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/common/ScrollArea'
import { cn } from '@/lib/utils'
import { TreeMenu } from './TreeMenu'
import { buildConnectionTree } from './connectionTreeModel'
import type { ConnectionTreeProps } from './connectionTreeTypes'
import { useConnectionTreeDrag } from './useConnectionTreeDrag'
import './connectionTreeDrag.css'

const COLLAPSED_DIRECTORIES_KEY = 'aterm.connectionTree.collapsedDirectories'

function readCollapsedDirectories(): Set<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(COLLAPSED_DIRECTORIES_KEY) ?? '[]')
    if (Array.isArray(stored)) return new Set(stored.filter((id) => typeof id === 'string'))
  } catch {
    // Directory disclosure remains usable without local storage.
  }
  return new Set()
}

export function ConnectionTree(props: ConnectionTreeProps) {
  useTranslation()
  const [collapsed, setCollapsed] = useState(readCollapsedDirectories)
  const [focusedID, setFocusedID] = useState<string | null>(null)
  const treeRef = useRef<HTMLDivElement>(null)
  const { directoryTree, activeDirectoryID } = props
  const directoriesByID = useMemo(
    () => new Map(directoryTree.map(({ directory }) => [directory.id, directory])),
    [directoryTree]
  )
  const parents = useMemo(() => new Set(directoryTree.map(({ directory }) => directory.parentID)), [directoryTree])
  const rows = useMemo(
    () => buildConnectionTree(directoryTree, [], collapsed, '').filter((node) => node.kind === 'directory'),
    [directoryTree, collapsed]
  )
  // A directory selected from a session, or just moved or created, may be inside a collapsed branch.
  useEffect(() => {
    if (!activeDirectoryID) return
    setCollapsed((current) => {
      const next = new Set(current)
      const seen = new Set<string>()
      let parent = directoriesByID.get(activeDirectoryID)?.parentID
      while (parent && !seen.has(parent)) {
        seen.add(parent)
        next.delete(parent)
        parent = directoriesByID.get(parent)?.parentID
      }
      return next.size === current.size ? current : next
    })
  }, [activeDirectoryID, directoriesByID])
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_DIRECTORIES_KEY, JSON.stringify([...collapsed]))
    } catch {
      // Directory disclosure remains usable without local storage.
    }
  }, [collapsed])

  function setExpanded(id: string, expanded: boolean) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (expanded) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const drag = useConnectionTreeDrag(props, (id) => setExpanded(id, true))
  const disabled = !!props.busyAction
  const tabStop = rows.find((row) => row.id === focusedID)?.id ??
    rows.find((row) => row.id === activeDirectoryID)?.id ?? rows[0]?.id

  function navigateTree(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.target !== document.activeElement) return
    const elements = Array.from(treeRef.current?.querySelectorAll<HTMLElement>('[role=treeitem]') ?? [])
    const index = elements.indexOf(event.target as HTMLElement)
    const row = rows[index]
    if (!row) return
    let target: string | undefined
    if (event.key === 'ArrowUp') target = rows[Math.max(0, index - 1)]?.id
    else if (event.key === 'ArrowDown') target = rows[Math.min(rows.length - 1, index + 1)]?.id
    else if (event.key === 'Home') target = rows[0]?.id
    else if (event.key === 'End') target = rows.at(-1)?.id
    else if (event.key === 'ArrowRight' && parents.has(row.id)) {
      if (!row.expanded) setExpanded(row.id, true)
      else target = rows[index + 1]?.id
    } else if (event.key === 'ArrowLeft') {
      if (row.expanded && parents.has(row.id)) setExpanded(row.id, false)
      else target = row.directory.parentID
    } else if (event.key === 'Enter' || event.key === ' ') props.onSelectDirectory(row.id)
    else return
    event.preventDefault()
    elements.find((element) => element.dataset.nodeId === target)?.focus()
  }

  const shortcuts = [
    { view: 'all', label: t('hosts:allHosts'), icon: Server },
    { view: 'recent', label: t('hosts:recentlyUsed'), icon: Clock3 }
  ] as const

  return (
    <section className="relative flex min-h-0 min-w-0 flex-col overflow-hidden" aria-label={t('hosts:directories')}>
      <header className="flex h-[calc(53px*var(--app-layout-scale))] shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <h2 className="truncate text-sm font-medium">{t('hosts:directories')}</h2>
        <TreeMenu
          dropdown
          disabled={disabled}
          actions={[
            { label: t('hosts:addHost'), icon: <Server size={14} aria-hidden="true" />, run: () => props.onCreateHost(), afterClose: true },
            { label: t('hosts:addDirectory'), icon: <FolderPlus size={14} aria-hidden="true" />, run: () => props.onStartCreateDirectory(), afterClose: true }
          ]}
        >
          <Button
            variant="outline"
            size="icon"
            className="size-[30px] shrink-0"
            disabled={disabled}
            aria-label={t('hosts:addOptions')}
            title={t('hosts:addOptions')}
          >
            <Plus size={16} aria-hidden="true" />
          </Button>
        </TreeMenu>
      </header>
      <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:flex! [&_[data-slot=scroll-area-viewport]>div]:min-h-full [&_[data-slot=scroll-area-viewport]>div]:flex-col">
        <div className="shrink-0 px-2 pt-2">
          {shortcuts.map(({ view, label, icon: Icon }) => (
            <button
              key={view}
              type="button"
              className="flex min-h-8 w-full items-center gap-2 rounded-md py-1 pr-2 pl-6 text-left text-sm hover:bg-[var(--theme-tab-hover)] aria-pressed:bg-[var(--theme-tab-active)]"
              aria-pressed={props.activeView === view}
              onClick={() => props.onSelectView(view)}
            >
              <Icon size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate" title={label}>{label}</span>
            </button>
          ))}
        </div>
        <div className="mx-3 my-2 border-t border-border" />
        <TreeMenu
          disabled={disabled}
          actions={[
            {
              label: t('hosts:newDirectory'),
              icon: <FolderPlus size={14} />,
              run: () => props.onStartCreateDirectory(),
              afterClose: true
            }
          ]}
        >
          <div className="flex-1">
            {!props.loading && directoryTree.length === 0 && (
              <div className="space-y-1 px-6 py-2 text-xs text-muted-foreground">
                <p className="font-medium">{t('hosts:noDirectoriesYet')}</p>
                <p>{t('hosts:createFirstDirectoryHint')}</p>
              </div>
            )}
            <div
              ref={treeRef}
              className="px-2 pb-3"
              role="tree"
              aria-label={t('hosts:directories')}
              aria-busy={props.loading}
              onKeyDown={navigateTree}
              onDragOver={drag.backgroundOver}
            >
              {rows.map((node) => {
                const { directory, depth, id, expanded } = node
                const hasChildren = parents.has(id)
                const selected = activeDirectoryID === id
                const dropPosition = drag.target?.id === id ? drag.target.position : undefined
                const Disclosure = expanded ? ChevronDown : ChevronRight
                const DirectoryIcon = expanded && hasChildren ? FolderOpen : Folder
                return (
                  <TreeMenu
                    key={id}
                    disabled={disabled}
                    actions={[
                      { label: t('hosts:addHost'), icon: <Plus size={14} />, run: () => props.onCreateHost(id), afterClose: true },
                      { label: t('hosts:newSubdirectory'), icon: <FolderPlus size={14} />, run: () => props.onStartCreateDirectory(id), afterClose: true },
                      { label: t('hosts:renameDirectory'), icon: <Pencil size={14} />, run: () => props.onStartRenameDirectory(directory), afterClose: true },
                      { label: t('hosts:delete'), icon: <Trash2 size={14} />, run: () => props.onDeleteDirectory(directory), danger: true, afterClose: true }
                    ]}
                  >
                    <div
                      role="treeitem"
                      aria-level={depth + 1}
                      aria-selected={selected}
                      aria-expanded={hasChildren ? expanded : undefined}
                      tabIndex={id === tabStop ? 0 : -1}
                      onFocus={() => setFocusedID(id)}
                      title={directory.name}
                      draggable={!disabled}
                      data-node-id={id}
                      data-dragging={props.draggingDirectoryID === id || undefined}
                      data-drop-position={dropPosition}
                      className={cn(
                        'connection-tree-row flex min-h-8 min-w-0 select-none items-center gap-2 rounded-md pr-2 text-sm hover:bg-[var(--theme-tab-hover)] aria-selected:bg-[var(--theme-tab-active)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                        dropPosition === 'inside' && 'ring-1 ring-inset ring-primary'
                      )}
                      style={{ paddingLeft: Math.min(depth * 16, 112) }}
                      onClick={() => {
                        if (!drag.suppressClick()) props.onSelectDirectory(id)
                      }}
                      onDragStart={(event) => drag.start(event, node)}
                      onDragOver={(event) => drag.over(event, node)}
                      onDragLeave={drag.leave}
                      onDrop={(event) => drag.drop(event, node)}
                      onDragEnd={drag.end}
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-4 shrink-0 place-items-center text-muted-foreground"
                        onClick={hasChildren ? (event) => {
                          event.stopPropagation()
                          if (!drag.suppressClick()) setExpanded(id, !expanded)
                        } : undefined}
                      >
                        {hasChildren && <Disclosure size={13} />}
                      </span>
                      <DirectoryIcon size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="truncate">{directory.name}</span>
                    </div>
                  </TreeMenu>
                )
              })}
            </div>
          </div>
        </TreeMenu>
      </ScrollArea>
      {drag.active && (
        <div
          className={cn(
            'absolute inset-x-2 bottom-2 z-10 rounded-md border border-dashed bg-background p-2 text-center text-xs text-muted-foreground',
            drag.target?.position === 'root' && 'ring-1 ring-primary'
          )}
          onDragOver={(event) => drag.over(event)}
          onDragLeave={drag.leave}
          onDrop={(event) => drag.drop(event)}
        >
          {t('hosts:moveToRoot')}
        </div>
      )}
    </section>
  )
}
