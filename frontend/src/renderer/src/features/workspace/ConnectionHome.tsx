import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  ArrowDown, ArrowUp, ClipboardList, Copy, Ellipsis, Eye, Folder, FolderInput, FolderOpen,
  PanelRight, Pencil, Server, Trash2, Zap
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { t } from '../../../../shared/i18n'
import { ActionMenu, BusyIndicator, type MenuAction } from '@/components/ui/workbench-controls'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { IconButton, SearchSelect, Tip } from '@/components/ui/desktop'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { domain } from '../../api/types'
import { getHostDragIDs } from '../../components/hosts/selectionState'
import { formatCommandPaletteShortcut } from '../../components/common/commandPaletteShortcut'
import { SidebarLayout } from '../../components/layout/SidebarLayout'
import { ConnectionTree } from '../../components/sidebar/ConnectionTree'
import { DirectoryEditorDialog } from '../../components/sidebar/DirectoryEditorDialog'
import { RenameConnectionDialog } from '../../components/sidebar/RenameConnectionDialog'
import { HostListAddAction, HostListSearch } from '../hosts/components/HostListToolbar'
import { useHostReordering } from '../hosts/hooks/useHostReordering'
import type { useHostWorkbench } from '../hosts/hooks/useHostWorkbench'
import { timestampValue } from '../hosts/model/hostModel'
import { useSidebarWidth } from './useSidebarWidth'
import './connection-home.css'

type Library = ReturnType<typeof useHostWorkbench>['home']

export function ConnectionHome({
  library,
  active,
  connectionAvailable,
  inspector,
  inspectorOpen,
  onToggleInspector,
  toggleInspectorShortcut
}: {
  library: Library
  active: boolean
  connectionAvailable: boolean
  inspector: ReactNode
  inspectorOpen: boolean
  onToggleInspector: () => void
  toggleInspectorShortcut: string
}) {
  useTranslation()
  const { preferredWidth, commitWidth } = useSidebarWidth('aterm.home.directories.width')
  const { preferredWidth: inspectorWidth, commitWidth: commitInspectorWidth } =
    useSidebarWidth('aterm.hostInspector.width', 320)
  const inspectorLabel = t(inspectorOpen ? 'hosts:hideHostDetails' : 'hosts:showHostDetails')
  return (
    <div
      id="connection-home"
      role="tabpanel"
      aria-labelledby="connection-home-tab"
      className="connection-home h-full min-h-0 min-w-0"
      hidden={!active}
    >
      <SidebarLayout
        side="right"
        sidebarID="host-inspector-sidebar"
        preferredWidth={inspectorWidth}
        hidden={!inspectorOpen}
        minimumContentWidth={640}
        onWidthCommit={commitInspectorWidth}
        sidebar={<aside aria-label={t('hosts:hostDetails')} className="min-h-0 min-w-0">{inspector}</aside>}
      >
        <SidebarLayout
          sidebarID="home-directories"
          preferredWidth={preferredWidth}
          minimumWidth={200}
          maximumWidth={420}
          minimumContentWidth={640}
          keyboardStep={16}
          separatorLabel={t('hosts:resizeDirectories')}
          hidden={false}
          onWidthCommit={commitWidth}
          sidebar={<ConnectionTree {...library} />}
        >
          <ConnectionList
            library={library}
            active={active}
            connectionAvailable={connectionAvailable}
            inspectorToggle={
              <Tip title={`${inspectorLabel} (${formatCommandPaletteShortcut(toggleInspectorShortcut)})`}>
                <IconButton
                  aria-label={inspectorLabel}
                  aria-expanded={inspectorOpen}
                  aria-controls="host-inspector-sidebar"
                  icon={<PanelRight size={16} aria-hidden="true" />}
                  onClick={onToggleInspector}
                />
              </Tip>
            }
          />
        </SidebarLayout>
      </SidebarLayout>
      {active && <DirectoryEditorDialog {...library} />}
    </div>
  )
}

function connectionAddress({ hostName, user, port }: domain.Host) {
  const hostname = hostName.includes(':') && !hostName.startsWith('[')
    ? `[${hostName}]`
    : hostName
  return `${user ? `${user}@` : ''}${hostname}${port && port !== 22 ? `:${port}` : ''}`
}

function ConnectionList({
  library,
  active,
  connectionAvailable,
  inspectorToggle
}: {
  library: Library
  active: boolean
  connectionAvailable: boolean
  inspectorToggle: ReactNode
}) {
  const { i18n } = useTranslation()
  const [renameHost, setRenameHost] = useState<domain.Host | null>(null)
  const [move, setMove] = useState<{ ids: string[]; directoryID: string } | null>(null)
  const rows = useRef(new Map<string, HTMLTableRowElement>())
  const lastLocated = useRef<Library['locatedHost']>(null)
  const formatDate = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }),
    [i18n.language]
  )
  const {
    activeView, activeDirectoryID, directoryTree, homeHosts, loading, busyAction,
    query, setQuery, selectedID, selectedIDs, locatedHost, nameSort, setNameSort
  } = library
  const selected = new Set(selectedIDs)
  const selectedHost = selectedIDs.length === 1
  const canConnect = connectionAvailable && !busyAction
  const title = activeView === 'directory'
    ? directoryTree.find(({ directory }) => directory.id === activeDirectoryID)?.directory.name ?? t('hosts:directories')
    : t(activeView === 'recent' ? 'hosts:recentlyUsed' : activeView === 'uncategorized' ? 'hosts:uncategorized' : 'hosts:allHosts')
  const {
    orderedHosts, draggingHostIDs, hostDropTarget,
    startHostDrag, finishHostDrag, handleHostDragOver, dropHostsToPosition
  } = useHostReordering({
    hosts: homeHosts,
    selectedIDs,
    reorderScope: library.reorderScope,
    onHostDragStart: library.onHostDragStart,
    onHostDragEnd: library.onHostDragEnd,
    onReorderHosts: library.onReorderHosts,
    allowDrag: true
  })
  useLayoutEffect(() => {
    if (!active || !locatedHost || lastLocated.current === locatedHost) return
    const row = rows.current.get(locatedHost.id)
    if (!row) return
    lastLocated.current = locatedHost
    row.scrollIntoView({ block: 'nearest' })
    row.focus({ preventScroll: true })
  }, [active, locatedHost, orderedHosts])

  function selectRow(id: string, options?: { additive?: boolean; range?: boolean }) {
    rows.current.get(id)?.focus({ preventScroll: true })
    library.onSelectHost(id, options)
  }

  function onRowKey(event: KeyboardEvent<HTMLTableRowElement>, host: domain.Host, index: number) {
    if (event.target !== event.currentTarget || event.defaultPrevented || event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      if (canConnect) library.onConnectHost(host.id)
    } else if (event.key === ' ') {
      selectRow(host.id, { additive: event.metaKey || event.ctrlKey, range: event.shiftKey })
    } else {
      const nextIndex = event.key === 'ArrowDown' ? index + 1
        : event.key === 'ArrowUp' ? index - 1
        : event.key === 'Home' ? 0
        : event.key === 'End' ? orderedHosts.length - 1
        : -1
      const next = orderedHosts[nextIndex]
      if (!next) return
      selectRow(next.id, { range: event.shiftKey })
      rows.current.get(next.id)?.scrollIntoView({ block: 'nearest' })
    }
    event.preventDefault()
  }

  function rowActions(host: domain.Host): MenuAction[] {
    const ids = getHostDragIDs(selectedIDs, host.id)
    return [
      ...(ids.length === 1 ? [
        { key: 'connect', label: t('hosts:connect'), icon: <Zap size={14} />, disabled: !canConnect, onClick: () => library.onConnectHost(host.id) },
        { key: 'files', label: t('hosts:openSftp'), icon: <FolderOpen size={14} />, disabled: !canConnect, onClick: () => library.onOpenFiles(host.id) },
        { key: 'details', label: t('hosts:details'), icon: <Eye size={14} />, onClick: () => library.onOpenHost(host.id) },
        { key: 'edit', label: t('hosts:edit'), icon: <Pencil size={14} />, onClick: () => library.onEditHost(host.id) },
        { key: 'rename', label: t('hosts:rename'), onClick: () => setRenameHost(host) },
        { key: 'copy', label: t('hosts:copySshCommand'), icon: <Copy size={14} />, onClick: () => void library.onCopySSHCommand(host.id) }
      ] : []),
      { key: 'move', label: t('hosts:moveToDirectory'), icon: <FolderInput size={14} />, onClick: () => setMove({ ids, directoryID: host.directoryID }) },
      { type: 'divider' },
      { key: 'delete', label: ids.length === 1 ? t('hosts:delete') : t('hosts:deleteHosts', { count: ids.length }),
        icon: <Trash2 size={14} />, danger: true, onClick: () => library.onDeleteHosts(ids) }
    ]
  }

  const sortDirection = nameSort ?? (activeView === 'all' && !query.trim() ? 'ascending' : 'none')
  const nameColumn = (
    <button
      type="button"
      className="inline-flex items-center gap-1 rounded-sm px-1 py-1 hover:bg-[var(--mac-hover-background)]"
      onClick={() => setNameSort(nameSort === 'descending' ? null : sortDirection === 'ascending' ? 'descending' : 'ascending')}
    >
      {t('hosts:hostDisplayName')}
      {sortDirection === 'ascending' && <ArrowUp size={13} aria-hidden="true" />}
      {sortDirection === 'descending' && <ArrowDown size={13} aria-hidden="true" />}
    </button>
  )
  const firstID = selectedIDs.includes(selectedID ?? '') ? selectedID : orderedHosts[0]?.id
  return (
    <section className="connection-list flex h-full min-h-0 min-w-0 flex-col bg-[var(--mac-content)]" aria-label={t('hosts:connections')} aria-busy={loading}>
      <header className="flex min-h-[calc(53px*var(--app-layout-scale))] shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <div className="mr-auto flex min-w-0 items-center gap-2">
          <Folder size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <h1 className="truncate text-sm font-medium" title={title}>{title}</h1>
        </div>
        <HostListSearch
          fixedWidth
          hostListQuery={query}
          searchPlaceholder={t('hosts:filterCurrentList')}
          onHostListQueryChange={setQuery}
        />
        <HostListAddAction
          addDisabled={!!busyAction}
          addMenuItems={[{ key: 'batch-add', icon: <ClipboardList size={14} />, label: t('hosts:batchAdd') }]}
          onAddHost={() => library.onCreateHost()}
          onAddMenuClick={library.onBatchAddHosts}
        />
        {inspectorToggle}
      </header>
      <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:block!">
        <table className="connection-home-table w-full table-fixed border-separate border-spacing-0 text-left text-[length:var(--app-text-13)]" role="grid" aria-multiselectable="true" aria-label={t('hosts:connections')}>
          <colgroup>
            <col className="connection-home-name" />
            <col />
            <col className="connection-home-date" />
            <col className="w-11" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-[var(--mac-content)] text-xs text-muted-foreground">
            <tr>
              <th scope="col" aria-sort={sortDirection} className="pl-2">{nameColumn}</th>
              <th scope="col" className="truncate px-3">{t('hosts:connectionAddress')}</th>
              <th scope="col" aria-sort={activeView === 'recent' && !nameSort ? 'descending' : undefined} className="truncate px-3">{t('hosts:lastConnected')}</th>
              <th scope="col"><span className="sr-only">{t('hosts:hostActions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {orderedHosts.map((host, index) => {
              const actions = rowActions(host)
              const address = connectionAddress(host)
              const timestamp = timestampValue(host.lastUsedAt)
              const dropPlacement = hostDropTarget?.id === host.id ? hostDropTarget.placement : undefined
              return (
                <ActionMenu
                  key={host.id}
                  context
                  actions={actions}
                  onOpenChange={(open) => { if (open && !selected.has(host.id)) selectRow(host.id) }}
                >
                  <tr
                    ref={(node) => {
                      if (node) rows.current.set(host.id, node)
                      else rows.current.delete(host.id)
                    }}
                    tabIndex={firstID === host.id ? 0 : -1}
                    aria-selected={selected.has(host.id)}
                    data-primary-selection={selected.has(host.id) && selectedID === host.id || undefined}
                    data-drop-placement={dropPlacement}
                    data-dragging={draggingHostIDs.includes(host.id) || undefined}
                    draggable={!busyAction}
                    onClick={(event) => selectRow(host.id, { additive: event.metaKey || event.ctrlKey, range: event.shiftKey })}
                    onDoubleClick={() => { if (canConnect) library.onConnectHost(host.id) }}
                    onKeyDown={(event) => onRowKey(event, host, index)}
                    onDragStart={(event) => startHostDrag(event, host)}
                    onDragEnd={finishHostDrag}
                    onDragOver={(event) => handleHostDragOver(event, host)}
                    onDrop={(event) => dropHostsToPosition(event, host)}
                  >
                    <td className="px-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <Server size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="truncate" title={host.name}>{host.name}</span>
                      </div>
                    </td>
                    <td className="truncate px-3 font-mono text-xs text-muted-foreground" title={address}>{address}</td>
                    <td className="truncate px-3 text-xs tabular-nums text-muted-foreground">
                      {timestamp > 0 ? <time dateTime={host.lastUsedAt} title={formatDate.format(timestamp)}>{formatDate.format(timestamp)}</time> : '—'}
                    </td>
                    <td className="text-center" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
                      <ActionMenu actions={actions} onOpenChange={(open) => { if (open && !selected.has(host.id)) library.onSelectHost(host.id) }}>
                        <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label={t('hosts:actionsForHost', { name: host.name })} disabled={!!busyAction}>
                          <Ellipsis size={16} aria-hidden="true" />
                        </Button>
                      </ActionMenu>
                    </td>
                  </tr>
                </ActionMenu>
              )
            })}
          </tbody>
        </table>
        {!orderedHosts.length && (
          <div className="flex flex-col items-center gap-3 px-4 py-16 text-center text-sm text-muted-foreground">
            {loading ? <BusyIndicator /> : (
              <>
                <Server size={28} strokeWidth={1.3} aria-hidden="true" />
                <p>{t(query.trim() || activeView === 'recent' ? 'hosts:noHostsMatchThisView' : activeView === 'directory' ? 'hosts:emptyDirectory' : 'hosts:noHostsYet')}</p>
                {!query.trim() && activeView !== 'recent' && <p>{t('hosts:addAHostToStartAnSshSession')}</p>}
              </>
            )}
          </div>
        )}
      </ScrollArea>
      <footer className="flex min-h-[var(--app-statusbar-height)] shrink-0 items-center justify-between gap-3 border-t border-border px-3 py-1 text-xs text-muted-foreground">
        <span role="status">{t('hosts:hostListCount', { count: orderedHosts.length })}</span>
        {selectedHost && canConnect && <span className="truncate">{t('hosts:connectSelectedHint')}</span>}
      </footer>
      {active && renameHost && (
        <RenameConnectionDialog
          initialName={renameHost.name}
          onClose={() => setRenameHost(null)}
          onSave={(name) => library.onRenameHost(renameHost.id, name)}
        />
      )}
      <Dialog open={active && !!move} onOpenChange={(open) => { if (!open) setMove(null) }}>
        {move && (
          <DialogContent className="sm:max-w-sm" aria-describedby={undefined}>
            <DialogHeader><DialogTitle>{t('hosts:moveToDirectory')}</DialogTitle></DialogHeader>
            <SearchSelect
              label={t('hosts:directory')}
              value={move.directoryID}
              onChange={(directoryID) => setMove({ ...move, directoryID })}
              options={[
                { value: '', label: t('hosts:rootDirectory') },
                ...library.directoryOptions.map(({ id, label }) => ({ value: id, label }))
              ]}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setMove(null)}>{t('hosts:cancel')}</Button>
              <Button disabled={!!busyAction} onClick={() => {
                library.onMoveHosts(move.ids, move.directoryID)
                setMove(null)
              }}>{t('hosts:move')}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
