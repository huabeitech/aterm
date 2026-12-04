import { CloudUpload, Ellipsis, Settings, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { t } from '../../../../shared/i18n'
import { platformFeatures } from '../../../../shared/platformFeatures'
import { ActionMenu, type MenuAction } from '@/components/ui/workbench-controls'
import { IconButton } from '@/components/ui/desktop'
import { PluginIcon, pluginTitle, type OpenNativePlugin } from '../plugins/NativeWorkspace'
import { usePluginCatalog } from '../plugins/pluginCatalog'

export function WorkspaceApplicationMenu({
  platform,
  busy,
  onOpenSettings,
  onOpenPlugin,
  onBackUp,
  onExport
}: {
  platform: string
  busy: boolean
  onOpenSettings: () => void
  onOpenPlugin: OpenNativePlugin
  onBackUp: () => void
  onExport: () => void
}) {
  const { i18n } = useTranslation()
  const plugins = usePluginCatalog()
  const features = platformFeatures(platform)
  const pluginActions = plugins
    .filter((plugin) => plugin.enabled && plugin.manifest.runtime === 'native')
    .flatMap((plugin) => (plugin.manifest.contributes.views ?? [])
      // Existing plugin manifests use this location for app-wide launchers.
      .filter((view) => view.locations?.includes('sidebar'))
      .map((view) => ({
        key: `${plugin.manifest.id}:${view.id}`,
        label: pluginTitle(plugin, view.title, i18n.resolvedLanguage ?? i18n.language),
        icon: <PluginIcon view={view} />,
        onClick: () => onOpenPlugin(plugin.manifest.id, view.id)
      })))
  const dataActions: MenuAction[] = [
    ...(features.cloudBackup ? [
      { key: 'backup', label: t('hosts:icloudBackup'), icon: <CloudUpload size={16} />, disabled: busy, onClick: onBackUp }
    ] : []),
    ...(features.openSSHExport ? [
      { key: 'export', label: t('hosts:exportHostsToOpenssh'), icon: <Upload size={16} />, disabled: busy, onClick: onExport }
    ] : [])
  ]
  const actions: MenuAction[] = [
    { key: 'settings', label: t('hosts:settings'), icon: <Settings size={16} />, onClick: onOpenSettings },
    ...(pluginActions.length ? [{ type: 'divider' as const }, ...pluginActions] : []),
    ...(dataActions.length ? [{ type: 'divider' as const }, ...dataActions] : [])
  ]
  const label = t('hosts:moreActions')
  return (
    <ActionMenu actions={actions}>
      <IconButton
        icon={<Ellipsis size={16} aria-hidden="true" />}
        aria-label={label}
        title={label}
        className="size-7 min-w-7 rounded-[7px] border border-transparent text-[var(--mac-secondary-text)] hover:border-[var(--workspace-tab-hover-border)] hover:bg-[var(--workspace-tab-hover-background)] hover:text-[var(--mac-text)] data-[state=open]:bg-[var(--workspace-tab-active-background)]"
      />
    </ActionMenu>
  )
}
