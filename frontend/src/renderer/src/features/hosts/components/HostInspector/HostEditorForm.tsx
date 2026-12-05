import { t } from '../../../../../../shared/i18n'
import { useTranslation } from 'react-i18next'
import { useEffect, useState, type Ref } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Field, PasswordInput, SearchSelect } from '@/components/ui/desktop'
import { domain } from '../../../../api/types'
import { desktop } from '../../../../api/app'
import type { BusyAction, FormState } from '../../../../components/common/types'
import { useSecureData } from '../../hooks/useSecureData'
import { useAppUI } from '@/components/ui/confirm-provider'
import { validateForm } from '../../model/hostModel'
import { DetailSection } from './DetailSection'
import { RadioGroup, RadioGroupItem } from '../../../../components/ui/radio-group'

const literalTextInput = {
  autoCapitalize: 'off',
  autoCorrect: 'off',
  autoComplete: 'off',
  spellCheck: false,
  // React 18 forwards this HTML attribute in lowercase to WebKit.
  writingsuggestions: 'false'
} as const

const advancedFields: (keyof FormState)[] = [
  'jumpHostID',
  'proxyJump',
  'forwardAgent',
  'compression',
  'serverAliveInterval',
  'serverAliveCountMax',
  'connectTimeout'
]

export function HostEditorForm({
  mode,
  form,
  directories,
  hosts,
  errors,
  nameInputRef,
  hostID,
  onChange
}: {
  mode: 'create' | 'edit'
  form: FormState
  directories: { id: string; label: string }[]
  hosts: domain.Host[]
  errors: Partial<Record<keyof FormState, string>>
  nameInputRef?: Ref<HTMLInputElement>
  hostID?: string
  onChange: (next: FormState) => void
}) {
  useTranslation()
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    onChange({ ...form, [key]: value })
  const [activeTab, setActiveTab] = useState('basic')
  const [managedKeys, setManagedKeys] = useState<domain.ManagedKey[]>([])
  const [keysLocked, setKeysLocked] = useState(true)
  const [keysBusy, setKeysBusy] = useState<BusyAction>(null)
  const { ensureSecureDataUnlocked } = useSecureData(setKeysBusy)
  const { message } = useAppUI()
  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const status = await desktop.library.vaultStatus()
        if (!active) return
        setKeysLocked(!status.unlocked)
        if (status.unlocked) {
          const keys = await desktop.library.listManagedKeys()
          if (active) setManagedKeys(keys)
        }
      } catch {
        if (active) message.error(t('settings:unableToLoadSshKeys'))
      }
    })()
    return () => {
      active = false
    }
  }, [message])
  async function unlockManagedKeys() {
    try {
      if (!(await ensureSecureDataUnlocked())) return
      const keys = await desktop.library.listManagedKeys()
      setManagedKeys(keys)
      setKeysLocked(false)
    } catch {
      message.error(t('settings:unableToLoadSshKeys'))
    }
  }
  useEffect(() => {
    if (Object.keys(errors).length) {
      setActiveTab(advancedFields.some((key) => !!errors[key]) ? 'advanced' : 'basic')
    }
  }, [errors])
  const validation = errors.name || errors.alias ? validateForm(form) : {}
  const passwordMode = form.passwordAuth
  const managedIdentity = form.keySource === 'managed'
  const legacyIdentity = !!form.identityFile && !form.identityFile.startsWith('aterm-key://')
  function selectAuthentication(value: string | number) {
    const usePassword = value === 'password'
    onChange({
      ...form,
      passwordAuth: usePassword,
      password: '',
      passwordState:
        usePassword && form.passwordState === 'saved'
          ? 'saved'
          : usePassword
            ? 'editing'
            : form.passwordState
    })
  }
  function removePassword() {
    onChange({
      ...form,
      passwordAuth: false,
      password: '',
      passwordState: 'none'
    })
  }
  return (
    <div className="flex min-h-0 flex-col">
      <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
        <DialogTitle>{mode === 'create' ? t('hosts:addHost') : t('hosts:editHost')}</DialogTitle>
      </DialogHeader>
      <Tabs value={activeTab} onValueChange={setActiveTab} className="min-h-0 gap-0">
        <div className="shrink-0 border-b border-border bg-muted/30 px-5">
          <TabsList aria-label={t('hosts:hostSettings')} variant="line" className="h-10">
            <TabsTrigger value="basic">{t('hosts:basicInformation')}</TabsTrigger>
            <TabsTrigger value="advanced">{t('hosts:advancedSettings')}</TabsTrigger>
          </TabsList>
        </div>
        <ScrollArea key={activeTab} type="auto" className="h-[min(72vh,640px)] min-h-0">
          <TabsContent value="basic">
            <div className="host-editor grid gap-3 p-3">
              <DetailSection title={t('hosts:connection')} grouped>
                <div className="@container grid gap-2.5">
                  <div className="grid gap-[10px_16px] @min-[28rem]:grid-cols-2">
                    <Field
                      label={t('hosts:hostDisplayName')}
                      required
                      help={errors.name && validation.name}
                    >
                      <Input
                        ref={nameInputRef}
                        {...literalTextInput}
                        aria-required
                        aria-label={t('hosts:hostDisplayName')}
                        aria-invalid={!!errors.name}
                        value={form.name}
                        onChange={(event) => update('name', event.target.value)}
                      />
                    </Field>
                    <Field label={t('hosts:directory')}>
                      <SearchSelect
                        label={t('hosts:directory')}
                        value={form.directoryID}
                        onChange={(value) => update('directoryID', value)}
                        options={[
                          { value: '', label: t('hosts:rootDirectory') },
                          ...directories.map((directory) => ({
                            value: directory.id,
                            label: directory.label
                          }))
                        ]}
                      />
                    </Field>
                  </div>
                  <div className="grid gap-[10px_16px] @min-[28rem]:grid-cols-[minmax(0,1fr)_6rem]">
                    <Field
                      label={t('hosts:hostnameOrIpAddress')}
                      tooltip={t('hosts:hostnameOrIpAddressOfTheRemoteHost')}
                      required
                      help={errors.hostName}
                    >
                      <Input
                        aria-required
                        aria-label={t('hosts:hostnameOrIpAddress')}
                        aria-invalid={!!errors.hostName}
                        value={form.hostName}
                        onChange={(event) => update('hostName', event.target.value)}
                        placeholder="10.12.4.18"
                        {...literalTextInput}
                      />
                    </Field>
                    <Field label={t('hosts:port')} help={errors.port}>
                      <Input
                        type="number"
                        min={1}
                        max={65535}
                        aria-label={t('hosts:port')}
                        aria-invalid={!!errors.port}
                        value={form.port}
                        onChange={(event) => update('port', event.target.value)}
                        className="full-width w-full"
                      />
                    </Field>
                  </div>
                  <div className="grid gap-[10px_16px] @min-[28rem]:grid-cols-2">
                    <Field label={t('hosts:username')}>
                      <Input
                        aria-label={t('hosts:username')}
                        value={form.user}
                        onChange={(event) => update('user', event.target.value)}
                        placeholder="ubuntu"
                        {...literalTextInput}
                      />
                    </Field>
                    <Field
                      label={t('hosts:hostAlias')}
                      tooltip={t('hosts:hostAliasHelp')}
                      help={errors.alias && (validation.alias ?? t('errors:hostAliasAlreadyExists'))}
                    >
                      <Input
                        aria-label={t('hosts:hostAlias')}
                        aria-invalid={!!errors.alias}
                        value={form.alias}
                        onChange={(event) => update('alias', event.target.value)}
                        placeholder="prod-api"
                        {...literalTextInput}
                      />
                    </Field>
                  </div>
                </div>
              </DetailSection>
              <DetailSection
                title={t('hosts:authentication')}
                grouped
                headerAction={
                  <Tabs
                    value={passwordMode ? 'password' : 'publicKey'}
                    onValueChange={selectAuthentication}
                    className="-my-1 ml-auto"
                  >
                    <TabsList
                      aria-label={t('hosts:authentication')}
                      variant="line"
                      className="gap-2 p-0 group-data-[orientation=horizontal]/tabs:h-auto"
                    >
                      <TabsTrigger
                        value="publicKey"
                        className="h-auto border-0 transition-colors group-data-[orientation=horizontal]/tabs:after:bottom-0"
                      >
                        {t('hosts:publicKey')}
                      </TabsTrigger>
                      <TabsTrigger
                        value="password"
                        className="h-auto border-0 transition-colors group-data-[orientation=horizontal]/tabs:after:bottom-0"
                      >
                        {t('hosts:password')}
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                }
              >
                {passwordMode ? (
                  <>
                    {mode === 'edit' && form.passwordState === 'saved' ? (
                      <Field label="" extra={t('hosts:savedPasswordHelp')}>
                        <div className="flex flex-wrap items-center gap-1">
                          <span>{t('hosts:passwordSaved')}</span>
                          <Button
                            variant="link"
                            size="sm"
                            onClick={() => update('passwordState', 'editing')}
                          >
                            {t('hosts:changePassword')}
                          </Button>
                          <Button
                            variant="link"
                            className="text-destructive"
                            size="sm"
                            onClick={removePassword}
                          >
                            {t('hosts:removeSavedPassword')}
                          </Button>
                        </div>
                      </Field>
                    ) : (
                      <Field label={t('hosts:password')}>
                        <PasswordInput
                          aria-label={t('hosts:password')}
                          value={form.password}
                          onChange={(event) => update('password', event.target.value)}
                          placeholder={t('hosts:enterPassword')}
                          autoComplete="new-password"
                        />
                      </Field>
                    )}
                  </>
                ) : (
                  <div className="grid gap-4">
                    <Field
                      label={t('hosts:keySource')}
                      // extra="Choose a key managed by aTerm, or let SSH use your system default keys and ssh-agent."
                    >
                      <RadioGroup
                        aria-label={t('hosts:sshKeySource')}
                        value={managedIdentity ? 'managed' : 'system'}
                        className="grid-cols-[repeat(auto-fit,minmax(min(100%,16em),1fr))]"
                        onValueChange={(value) => {
                          if (value === 'system')
                            onChange({ ...form, keySource: 'system', identityFile: '' })
                          else onChange({ ...form, keySource: 'managed', identityFile: '' })
                        }}
                      >
                        <label
                          className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors hover:bg-accent/50 ${!managedIdentity ? 'border-primary bg-primary/5' : 'border-border'}`}
                        >
                          <RadioGroupItem value="system" />
                          <span className="grid gap-0.5">
                            <span className="text-sm font-medium">{t('hosts:systemDefaultKey')}</span>
                            <span className="text-xs text-muted-foreground">
                              {t('hosts:useSshKeysAndSshAgent')}
                            </span>
                          </span>
                        </label>
                        <label
                          className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors hover:bg-accent/50 ${managedIdentity ? 'border-primary bg-primary/5' : 'border-border'}`}
                        >
                          <RadioGroupItem value="managed" />
                          <span className="grid gap-0.5">
                            <span className="text-sm font-medium">{t('hosts:managedSshKey')}</span>
                            <span className="text-xs text-muted-foreground">
                              {t('hosts:chooseAKeyEncryptedByAterm')}
                            </span>
                          </span>
                        </label>
                      </RadioGroup>
                    </Field>
                    {legacyIdentity && (
                      <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                        {t('hosts:legacyKeyMigrationHelp')}
                      </p>
                    )}
                    {managedIdentity && (
                      <Field
                        label={t('hosts:managedSshKey')}
                        required
                        help={errors.identityFile}
                      >
                        {keysLocked ? (
                          <Button size="sm" disabled={!!keysBusy} onClick={() => void unlockManagedKeys()}>
                            {t('security:unlockAction')}
                          </Button>
                        ) : (
                          <SearchSelect
                            label={t('hosts:managedSshKey')}
                            value={form.identityFile}
                            placeholder={t('hosts:selectAManagedKey')}
                            options={managedKeys.map((key) => ({
                              value: `aterm-key://${key.id}`,
                              label: `${key.name} · Ed25519`
                            }))}
                            onChange={(value) => update('identityFile', value)}
                          />
                        )}
                      </Field>
                    )}
                  </div>
                )}
              </DetailSection>
              <DetailSection title={t('hosts:notes')} grouped>
                <Textarea
                  aria-label={t('hosts:notes')}
                  value={form.remark}
                  onChange={(event) => update('remark', event.target.value)}
                  placeholder={t('hosts:primaryApiGateway')}
                  rows={3}
                />
              </DetailSection>
            </div>
          </TabsContent>
          <TabsContent value="advanced">
            <div className="host-editor grid gap-3 p-3">
              <DetailSection title={t('hosts:connectionOptions')} grouped>
                <Field label={t('hosts:jumpHost')}>
                  <SearchSelect
                    label={t('hosts:jumpHost')}
                    value={form.jumpHostID || undefined}
                    clearable
                    placeholder=""
                    onChange={(value) => {
                      const jump = hosts.find((host) => host.id === value)
                      onChange({
                        ...form,
                        jumpHostID: value || '',
                        proxyJump: jump?.alias || ''
                      })
                    }}
                    options={hosts
                      .filter((host) => host.id !== hostID)
                      .map((host) => ({
                        value: host.id,
                        label: `${host.name} — ${host.user ? `${host.user}@` : ''}${host.hostName}`
                      }))}
                  />
                </Field>
                <div className="host-editor-switches mt-3 grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,16em),1fr))]">
                  <Field label={t('hosts:agentForwarding')}>
                    <Switch
                      aria-label={t('hosts:agentForwarding')}
                      checked={form.forwardAgent}
                      onCheckedChange={(checked) => update('forwardAgent', checked)}
                    />
                  </Field>
                  <Field label={t('hosts:compression')}>
                    <Switch
                      aria-label={t('hosts:compression')}
                      checked={form.compression}
                      onCheckedChange={(checked) => update('compression', checked)}
                    />
                  </Field>
                </div>
              </DetailSection>
              <DetailSection title={t('hosts:reliability')} grouped>
                <div className="@container">
                  <div className="host-editor-reliability-grid grid gap-3 @min-[32rem]:grid-cols-3 @min-[32rem]:[&>[data-slot=field]]:row-span-2 @min-[32rem]:[&>[data-slot=field]]:grid @min-[32rem]:[&>[data-slot=field]]:grid-rows-subgrid">
                    <Field
                      label={t('hosts:keepaliveInterval')}
                      tooltip={t('hosts:timeBetweenSshKeepaliveMessagesInSeconds')}
                    >
                      <Input
                        type="number"
                        min={0}
                        aria-label={t('hosts:keepaliveInterval')}
                        value={numberOrEmpty(form.serverAliveInterval)}
                        onChange={(event) => update('serverAliveInterval', event.target.value)}
                        className="full-width w-full"
                        placeholder={t('hosts:default')}
                      />
                    </Field>
                    <Field
                      label={t('hosts:maxUnansweredKeepalives')}
                      tooltip={t('hosts:keepaliveCountHelp')}
                    >
                      <Input
                        type="number"
                        min={0}
                        aria-label={t('hosts:maxUnansweredKeepalives')}
                        value={numberOrEmpty(form.serverAliveCountMax)}
                        onChange={(event) => update('serverAliveCountMax', event.target.value)}
                        className="full-width w-full"
                        placeholder={t('hosts:default')}
                      />
                    </Field>
                    <Field
                      label={t('hosts:connectionTimeout')}
                      tooltip={t('hosts:maximumTimeToEstablishTheSshConnectionInSeconds')}
                    >
                      <Input
                        type="number"
                        min={0}
                        aria-label={t('hosts:connectionTimeout')}
                        value={numberOrEmpty(form.connectTimeout)}
                        onChange={(event) => update('connectTimeout', event.target.value)}
                        className="full-width w-full"
                        placeholder={t('hosts:default')}
                      />
                    </Field>
                  </div>
                </div>
              </DetailSection>
            </div>
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </div>
  )
}

function numberOrEmpty(value: string) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && value !== '' ? parsed : ''
}
