import { t } from '../../../../../shared/i18n'
import { directoryScopeIDs } from '../../../../../shared/directoryScope'
import { isValidHostAlias } from '../../../../../shared/hostAlias'
import { domain } from '../../../api/types'
import type { FormState, HostSortScope, ViewID } from '../../../components/common/types'
import { searchHosts } from '../../../components/hosts/hostSearch'

export function formFromHost(host: domain.Host): FormState {
  return {
    directoryID: host.directoryID,
    name: host.name,
    alias: host.alias,
    hostName: host.hostName,
    user: host.user,
    port: String(host.port || 22),
    identityFile: host.identityFile,
    keySource: host.identityFile.startsWith('aterm-key://') ? 'managed' : 'system',
    passwordAuth: host.passwordAuth,
    password: '',
    passwordState: host.passwordAuth ? 'saved' : 'none',
    proxyJump: host.proxyJump,
    jumpHostID: host.jumpHostID,
    forwardAgent: host.forwardAgent,
    compression: host.compression,
    serverAliveInterval: optionalNumberToString(host.serverAliveInterval),
    serverAliveCountMax: optionalNumberToString(host.serverAliveCountMax),
    connectTimeout: optionalNumberToString(host.connectTimeout),
    remark: host.remark,
  }
}

export function formToInput(form: FormState): domain.HostInput {
  return {
    directoryID: form.directoryID,
    name: form.name,
    alias: form.alias,
    hostName: form.hostName,
    user: form.user,
    port: parseOptionalNumber(form.port, 22),
    identityFile: form.identityFile,
    passwordAuth: form.passwordAuth,
    password: form.password,
    proxyJump: form.proxyJump,
    jumpHostID: form.jumpHostID,
    forwardAgent: form.forwardAgent,
    compression: form.compression,
    serverAliveInterval: parseOptionalNumber(form.serverAliveInterval, 0),
    serverAliveCountMax: parseOptionalNumber(form.serverAliveCountMax, 0),
    connectTimeout: parseOptionalNumber(form.connectTimeout, 0),
    remark: form.remark,
  }
}

export function hostToInput(host: domain.Host): domain.HostInput {
  const {
    id: _id,
    lastUsedAt: _lastUsedAt,
    sortOrders: _sortOrders,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...input
  } = host
  return { ...input, password: '' }
}

export function hostSortScope(
  activeView: ViewID,
  activeDirectoryID: string | null
): HostSortScope | null {
  if (activeView === 'all') return null
  if (activeView === 'uncategorized') return { type: 'uncategorized', id: '' }
  if (activeView === 'directory' && activeDirectoryID)
    return { type: 'directory', id: activeDirectoryID }
  return null
}

export function compareHostsInScope(a: domain.Host, b: domain.Host, scope: HostSortScope) {
  const key = hostSortScopeKey(scope)
  const aOrder = a.sortOrders?.[key] ?? Number.MAX_SAFE_INTEGER
  const bOrder = b.sortOrders?.[key] ?? Number.MAX_SAFE_INTEGER
  return aOrder - bOrder || a.name.localeCompare(b.name)
}

export function hostSortScopeKey(scope: HostSortScope): string {
  return `${scope.type}:${scope.id}`
}

export function compareAllHosts(a: domain.Host, b: domain.Host) {
  const recentDifference = timestampValue(b.lastUsedAt) - timestampValue(a.lastUsedAt)
  return recentDifference || a.name.localeCompare(b.name)
}

export function listHomeHosts(
  hosts: domain.Host[],
  directories: domain.Directory[],
  activeView: ViewID,
  activeDirectoryID: string | null,
  query: string,
  nameSort: 'ascending' | 'descending' | null,
  language: string
) {
  const scope = hostSortScope(activeView, activeDirectoryID)
  const directoryIDs = scope?.type === 'directory' ? directoryScopeIDs(directories, scope.id) : null
  let visible: domain.Host[]
  if (directoryIDs) visible = hosts.filter((host) => directoryIDs.has(host.directoryID))
  else if (scope) visible = hosts.filter((host) => host.directoryID === scope.id)
  else if (activeView === 'recent')
    visible = hosts.filter((host) => timestampValue(host.lastUsedAt) > 0)
  else visible = [...hosts]

  const searching = Boolean(query.trim())
  if (searching) visible = searchHosts(visible, query).map(({ host }) => host)

  const collator = new Intl.Collator(language, { numeric: true })
  const direction = nameSort === 'descending' ? -1 : 1
  return visible.sort((a, b) => {
    const aIsDirect = a.directoryID === scope?.id
    const bIsDirect = b.directoryID === scope?.id
    if (directoryIDs && aIsDirect !== bIsDirect) return aIsDirect ? -1 : 1
    if (nameSort) return direction * collator.compare(a.name, b.name)
    if (activeView === 'recent') return compareAllHosts(a, b)
    if (searching) return 0
    if (scope && aIsDirect && bIsDirect) return compareHostsInScope(a, b, scope)
    return collator.compare(a.name, b.name)
  })
}

export function validateForm(form: FormState): Partial<Record<keyof FormState, string>> {
  const errors: Partial<Record<keyof FormState, string>> = {}
  const alias = form.alias.trim()
  const hostName = form.hostName.trim()
  const port = Number(form.port.trim() || '22')
  if (!form.name.trim()) errors.name = t('errors:hostDisplayNameRequired')
  else if (/[\p{Cc}]/u.test(form.name.trim())) errors.name = t('errors:hostDisplayNameInvalid')
  if (alias && !isValidHostAlias(alias)) errors.alias = t('errors:hostAliasFormat')
  if (!hostName) errors.hostName = t('hosts:hostnameOrIpAddressIsRequired')
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    errors.port = t('hosts:portMustBeBetween1And65535')
  if (!form.passwordAuth && form.keySource === 'managed' && !form.identityFile)
    errors.identityFile = t('hosts:managedSshKeyIsRequired')
  return errors
}

function parseOptionalNumber(value: string, fallback: number) {
  const trimmed = value.trim()
  if (!trimmed) return fallback
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function timestampValue(value: string) {
  if (!value) return 0
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : 0
}

function optionalNumberToString(value: number) {
  return value > 0 ? String(value) : ''
}
