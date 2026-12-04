import { t } from '../../../../shared/i18n'
import { House, PanelRight } from 'lucide-react'
import { IconButton, Tip } from '@/components/ui/desktop'
import { formatCommandPaletteShortcut } from '../common/commandPaletteShortcut'
import { cn } from '@/lib/utils'
import type { MouseEvent, ReactNode } from 'react'
import { SidebarLayout } from './SidebarLayout'
import { WindowToggleMaximise } from '../../api/runtime'

export type WorkspaceMode = 'home' | 'terminal' | 'files' | 'settings'

type AppShellProps = {
  style: React.CSSProperties
  onOpenHome: () => void
  homeShortcut: string
  mode: WorkspaceMode
  platform: string
  header: ReactNode
  content: ReactNode
  inspector: ReactNode
  inspectorWidth: number
  toggleInspectorShortcut: string
  inspectorOpen: boolean
  onToggleInspector: () => void
  onInspectorWidthCommit: (width: number) => void
}

export function AppShell({
  style,
  onOpenHome,
  homeShortcut,
  mode,
  platform,
  header,
  content,
  inspector,
  inspectorWidth,
  toggleInspectorShortcut,
  inspectorOpen,
  onToggleInspector,
  onInspectorWidthCommit
}: AppShellProps) {
  const inspectorAvailable = mode !== 'settings'
  const homeLabel = t('native:connectionHome')
  const inspectorLabel = t(inspectorOpen ? 'hosts:hideHostDetails' : 'hosts:showHostDetails')
  const toggleWindowMaximise = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    const isEmptyTabStrip = target === target.closest('.workspace-tabs')
    if (
      target === event.currentTarget ||
      isEmptyTabStrip ||
      target.closest('.workspace-window-drag-region')
    ) {
      WindowToggleMaximise()
    }
  }

  return (
    <main
      className={cn(
        'app-workspace [:root[data-theme=dark]_&]:bg-[var(--workspace-background)] w-screen h-screen min-w-275 min-h-170 overflow-hidden',
        'text-[var(--mac-text)] grid grid-rows-[40px_minmax(0,_1fr)] bg-[var(--workspace-background)]',
        `workspace-${mode}`,
        `platform-${platform}`
      )}
      style={style}
    >
      <header
        className={cn(
          'workspace-tab-bar flex items-center min-w-0 pt-0 pr-3 pb-0 pl-22 text-[var(--mac-text)] [-webkit-app-region:drag]',
          '[.app-workspace:not(.platform-darwin)_&]:pl-3'
        )}
        onDoubleClick={toggleWindowMaximise}
      >
        <Tip title={`${homeLabel} (${formatCommandPaletteShortcut(homeShortcut)})`}>
          <IconButton
            className="mr-2 h-7 shrink-0 rounded-[7px] border border-transparent text-[var(--mac-secondary-text)] hover:bg-[var(--workspace-tab-hover-background)] hover:border-[var(--workspace-tab-hover-border)] hover:text-[var(--mac-text)] aria-[current=page]:bg-[var(--workspace-tab-active-background)] aria-[current=page]:border-[var(--workspace-tab-active-border)] aria-[current=page]:text-[var(--workspace-tab-active-text)] aria-[current=page]:shadow-[var(--workspace-tab-active-shadow)] [-webkit-app-region:no-drag]"
            aria-label={homeLabel}
            aria-current={mode === 'home' ? 'page' : undefined}
            icon={<House size={16} />}
            onClick={onOpenHome}
          />
        </Tip>
        {header}
        {inspectorAvailable && (
          <Tip title={`${inspectorLabel} (${formatCommandPaletteShortcut(toggleInspectorShortcut)})`}>
            <IconButton
              className="ml-2 h-7 shrink-0 rounded-[7px] border border-transparent text-[var(--mac-secondary-text)] hover:bg-[var(--workspace-tab-hover-background)] aria-pressed:bg-[var(--workspace-tab-active-background)] aria-pressed:border-[var(--workspace-tab-active-border)] [-webkit-app-region:no-drag]"
              aria-label={inspectorLabel}
              aria-expanded={inspectorOpen}
              aria-pressed={inspectorOpen}
              aria-controls="host-inspector-sidebar"
              icon={<PanelRight size={16} />}
              onClick={onToggleInspector}
            />
          </Tip>
        )}
      </header>
      <SidebarLayout
        side="right"
        sidebarID="host-inspector-sidebar"
        preferredWidth={inspectorWidth}
        hidden={!inspectorAvailable || !inspectorOpen}
        minimumContentWidth={mode === 'home' ? 640 : 440}
        onWidthCommit={onInspectorWidthCommit}
        sidebar={
          <aside aria-label={t('hosts:hostDetails')} className="min-w-0 min-h-0">
            {inspector}
          </aside>
        }
      >
        {content}
      </SidebarLayout>
    </main>
  )
}
