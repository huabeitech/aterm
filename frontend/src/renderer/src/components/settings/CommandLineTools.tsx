import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cliRequest, type Installation, type Operation } from '../../api/cli'
import { t } from '../../../../shared/i18n'
import { desktop } from '../../api/app'
import { ActionButton } from '../ui/workbench-controls'
import { Switch } from '../ui/switch'
import { SettingsGroup, SettingRow } from './SettingsGroup'

export function CommandLineTools({ version }: { version: string }) {
  useTranslation()
  const [state, setState] = useState<Installation>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState('')
  const [copyError, setCopyError] = useState('')
  async function copy(command: string) {
    setCopyError('')
    try {
      await desktop.library.copyText(command)
      setCopied(command)
    } catch {
      setCopyError(command)
    }
  }
  useEffect(() => {
    let active = true
    void cliRequest('status').then(
      result => { if (active) setState(result) },
      () => { if (active) setFailed(true) }
    )
    return () => { active = false }
  }, [])
  async function update(method: Operation) {
    setBusy(true)
    setFailed(false)
    try {
      setState(await cliRequest(method))
    } catch {
      setFailed(true)
      setState(await cliRequest('status').catch(() => undefined))
    } finally {
      setBusy(false)
    }
  }
  const label = t('native:cli.enable')
  return (
    <>
      <SettingsGroup title={t('native:cli.title')} footer={t('native:cli.access')}>
        <SettingRow label={label} error={failed ? t('native:cli.installError') : undefined}>
          <Switch aria-label={label} checked={state?.enabled ?? false} disabled={busy || !state}
            onCheckedChange={enabled => void update(enabled ? 'enable' : 'disable')} />
        </SettingRow>
      </SettingsGroup>
      {state && (
        <SettingsGroup title={t('settings:version', { version })} footer={t('native:cli.pathHelp')}>
          <SettingRow label={<code dir="ltr">{state.path}</code>}>
            <span className="settings-value">{t(state.installed ? 'native:cli.installed' : 'native:cli.missing')}</span>
          </SettingRow>
          <SettingRow label="aterm">
            {state.installed && (
              <ActionButton disabled={busy} onClick={() => void update('uninstall')}>
                {t('native:cli.uninstall')}
              </ActionButton>
            )}
            <ActionButton disabled={busy} onClick={() => void update('install')}>
              {t(state.installed ? 'native:cli.reinstall' : 'native:nativePlugin.install')}
            </ActionButton>
          </SettingRow>
        </SettingsGroup>
      )}
      <SettingsGroup title={t('native:cli.examples')}>
        {['aterm hosts', 'aterm ssh HOST', "aterm exec HOST -- 'uptime'"].map(command => (
          <SettingRow key={command} label={<code dir="ltr">{command}</code>}
            error={copyError === command ? t('terminal:copyFailed', { label: command }) : undefined}>
            <ActionButton onClick={() => void copy(command)}>
              {t(copied === command ? 'native:cli.copied' : 'native:cli.copy')}
            </ActionButton>
          </SettingRow>
        ))}
      </SettingsGroup>
    </>
  )
}
