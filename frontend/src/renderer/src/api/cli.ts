import { DesktopRequest } from '../../../../bindings/ssh-connect/internal/app/app'
import { Events } from '@wailsio/runtime'

export type Installation = { enabled: boolean; installed: boolean; path: string }
export type Operation = 'status' | 'enable' | 'disable' | 'install' | 'uninstall'

export function cliRequest(method: Operation) {
  return DesktopRequest('cli:request', [method]) as Promise<Installation>
}

export function onVaultChanged(reload: () => void) {
  return Events.On('vault:changed', reload)
}
