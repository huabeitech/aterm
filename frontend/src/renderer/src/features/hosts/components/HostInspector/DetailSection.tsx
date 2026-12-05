import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

export function DetailSection({
  title,
  children,
  grouped,
  headerAction
}: {
  title: string
  children: ReactNode
  grouped?: boolean
  headerAction?: ReactNode
}) {
  return (
    <section
      className={cn(
        'detail-section min-w-0',
        grouped && 'rounded-lg border border-border px-4 pb-3 [&_[data-slot=field]]:gap-2'
      )}
    >
      {grouped ? (
        <div className="-mx-4 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-t-[inherit] border-b border-border bg-card px-4 py-2.5">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {headerAction}
        </div>
      ) : (
        <h3
          className={cn(
            'section-label [:root[data-theme=dark]_&]:text-[var(--mac-secondary-text)] mt-0 mr-0 mb-1.5 ml-0 py-0 px-[9px] text-[rgba(60,_60,_67,_0.52)]',
            'text-xs font-bold leading-[calc(1rem*var(--app-font-scale))] [letter-spacing:0] uppercase [.collection-heading_&]:p-0 [.detail-section_&]:p-0 [.detail-section_&]:text-[length:var(--app-text-13)]',
            '[.detail-section_&]:leading-[calc(1.125rem*var(--app-font-scale))] [.host-editor_.detail-section_>_&]:mb-2.5'
          )}
        >
          {title}
        </h3>
      )}
      {children}
    </section>
  )
}
