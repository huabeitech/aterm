import { CloudUpload, Ellipsis, Settings, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { t } from '../../../../shared/i18n'
import { platformFeatures } from '../../../../shared/platformFeatures'
import { ActionMenu, type MenuAction } from '@/components/ui/workbench-controls'
import { IconButton, Tip } from '@/components/ui/desktop'
import { PluginIcon, pluginTitle, type OpenNativePlugin } from '../plugins/NativeWorkspace'
import { usePluginCatalog } from '../plugins/pluginCatalog'

export function WorkspaceApplicationActions({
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
      .map((view) => ({ plugin, view, key: `${plugin.manifest.id}:${view.id}` })))
  const tunnel = pluginActions.find(({ key }) => key === 'huabei.ssh-tunnels:tunnels.workspace')
  const otherPluginActions = pluginActions
    .filter((entry) => entry !== tunnel)
    .map(({ plugin, view, key }) => ({
      key,
      label: pluginTitle(plugin, view.title, i18n.resolvedLanguage ?? i18n.language),
      icon: <PluginIcon view={view} />,
      onClick: () => onOpenPlugin(plugin.manifest.id, view.id)
    }))
  const dataActions: MenuAction[] = [
    ...(features.cloudBackup ? [
      { key: 'backup', label: t('hosts:icloudBackup'), icon: <CloudUpload size={16} />, disabled: busy, onClick: onBackUp }
    ] : []),
    ...(features.openSSHExport ? [
      { key: 'export', label: t('hosts:exportHostsToOpenssh'), icon: <Upload size={16} />, disabled: busy, onClick: onExport }
    ] : [])
  ]
  const actions: MenuAction[] = [
    ...otherPluginActions,
    ...(otherPluginActions.length && dataActions.length ? [{ type: 'divider' as const }] : []),
    ...dataActions
  ]
  const tunnelLabel = t('hosts:tunnelSettings')
  const settingsLabel = t('hosts:settings')
  const label = t('hosts:moreActions')
  const buttonClassName =
    'size-7 min-w-7 rounded-[7px] border border-transparent text-[var(--mac-secondary-text)] hover:border-[var(--workspace-tab-hover-border)] hover:bg-[var(--workspace-tab-hover-background)] hover:text-[var(--mac-text)] data-[state=open]:bg-[var(--workspace-tab-active-background)]'
  return (
    <>
      {tunnel && (
        <Tip title={tunnelLabel}>
          <IconButton
            icon={<PluginIcon view={tunnel.view} />}
            aria-label={tunnelLabel}
            className={buttonClassName}
            onClick={() => onOpenPlugin(tunnel.plugin.manifest.id, tunnel.view.id)}
          />
        </Tip>
      )}
      <Tip title={settingsLabel}>
        <IconButton
          icon={<Settings size={16} aria-hidden="true" />}
          aria-label={settingsLabel}
          className={buttonClassName}
          onClick={onOpenSettings}
        />
      </Tip>
      {actions.length > 0 && (
        <ActionMenu actions={actions}>
          <IconButton
            icon={<Ellipsis size={16} aria-hidden="true" />}
            aria-label={label}
            title={label}
            className={buttonClassName}
          />
        </ActionMenu>
      )}
    </>
  )
}
