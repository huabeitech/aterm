import { cn } from '@/lib/utils'
import type { MouseEvent, ReactNode } from 'react'
import { WindowToggleMaximise } from '../../api/runtime'

export type WorkspaceMode = 'home' | 'terminal' | 'files' | 'settings'

type AppShellProps = {
  style: React.CSSProperties
  mode: WorkspaceMode
  platform: string
  header: ReactNode
  content: ReactNode
}

export function AppShell({
  style,
  mode,
  platform,
  header,
  content,
}: AppShellProps) {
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
        {header}
      </header>
      <div className="relative min-h-0 min-w-0 overflow-hidden">{content}</div>
    </main>
  )
}
