import assert from 'node:assert/strict'
import test from 'node:test'
import { listHomeHosts, validateForm } from '../src/renderer/src/features/hosts/model/hostModel'
import type { FormState } from '../src/renderer/src/components/common/types'
import type { domain } from '../src/shared/contracts/domain'

const form = (overrides: Partial<FormState> = {}): FormState => ({
  directoryID: '',
  name: 'production',
  alias: 'production',
  hostName: 'server.example',
  user: 'deploy',
  port: '22',
  identityFile: '',
  keySource: 'system',
  passwordAuth: false,
  password: '',
  passwordState: 'none',
  proxyJump: '',
  jumpHostID: '',
  forwardAgent: false,
  compression: false,
  serverAliveInterval: '',
  serverAliveCountMax: '',
  connectTimeout: '',
  remark: '',
  ...overrides
})

test('requires a managed SSH key when that source is selected', () => {
  assert.equal(
    validateForm(form({ keySource: 'managed' })).identityFile,
    'Managed SSH Key is required.'
  )
  assert.equal(
    validateForm(form({ keySource: 'managed', identityFile: 'aterm-key://managed-key-id' }))
      .identityFile,
    undefined
  )
})

test('directory scope and counts include all descendants without leaking siblings or uncategorized hosts', async () => {
  const { directoryScopeIDs } = await import('../src/shared/directoryScope')
  const { buildDirectoryHostCounts } =
    await import('../src/renderer/src/features/directories/model/directoryModel')
  const directories = [
    { id: 'leaf', parentID: 'child' },
    { id: 'other', parentID: '' },
    { id: 'parent', parentID: '' },
    { id: 'child', parentID: 'parent' }
  ]
  assert.deepEqual([...directoryScopeIDs(directories, 'parent')].sort(), [
    'child',
    'leaf',
    'parent'
  ])
  const counts = buildDirectoryHostCounts(
    directories as import('../src/shared/contracts/domain').domain.Directory[],
    ['parent', 'child', 'leaf', 'leaf', 'other', ''].map((directoryID) => ({
      directoryID
    })) as import('../src/shared/contracts/domain').domain.Host[]
  )
  assert.equal(counts.get('parent'), 4)
  assert.equal(counts.get('child'), 3)
  assert.equal(counts.get('leaf'), 2)
  assert.equal(counts.get('other'), 1)
  assert.equal(
    directoryScopeIDs(
      [
        { id: 'a', parentID: 'b' },
        { id: 'b', parentID: 'a' }
      ],
      'a'
    ).size,
    2
  )
})

test('host names are required and optional aliases use the exportable character set', () => {
  assert.equal(validateForm(form({ name: '  ' })).name, 'Enter a name.')
  assert.equal(validateForm(form({ alias: '  ' })).alias, undefined)
  for (const alias of ['prod-api', 'dev_01', 'api.example', 'Prod2', ' prod-api ']) {
    assert.equal(validateForm(form({ alias })).alias, undefined, alias)
  }
  for (const alias of ['prod api', 'prod\tapi', '生产', '*', 'api?', '!api', 'a#b', 'a"b', 'a/b']) {
    assert.equal(
      validateForm(form({ alias })).alias,
      'Host Alias can only contain letters, numbers, dots, underscores, or hyphens.',
      alias
    )
  }
})

test('the host list puts direct hosts before matches from any descendant directory', () => {
  const directories = [
    { id: 'leaf', parentID: 'child' },
    { id: 'other', parentID: '' },
    { id: 'parent', parentID: '' },
    { id: 'child', parentID: 'parent' }
  ] as domain.Directory[]
  const host = (name: string, directoryID: string, order?: number) =>
    ({
      name,
      directoryID,
      alias: '',
      hostName: '',
      remark: '',
      sortOrders: order === undefined ? {} : { 'directory:parent': order }
    }) as domain.Host
  const hosts = [
    host('Alpha API', 'leaf'),
    host('Other API', 'other'),
    host('Zulu API', 'parent', 1),
    host('No directory API', ''),
    host('Bravo API', 'child'),
    host('Yankee', 'parent', 0)
  ]
  const list = (
    directoryID: string,
    query = '',
    sort: 'ascending' | 'descending' | null = null
  ) => listHomeHosts(hosts, directories, 'directory', directoryID, query, sort, 'en')
    .map(({ name }) => name)
  assert.deepEqual(list('parent'), ['Yankee', 'Zulu API', 'Alpha API', 'Bravo API'])
  assert.deepEqual(list('parent', 'API'), ['Zulu API', 'Alpha API', 'Bravo API'])
  assert.deepEqual(list('parent', '', 'descending'), ['Zulu API', 'Yankee', 'Bravo API', 'Alpha API'])
  assert.deepEqual(list('child'), ['Bravo API', 'Alpha API'])
  assert.deepEqual(list('leaf'), ['Alpha API'])
})

test('the host editor name and export hint follow the selected language', async () => {
  const { i18n, t } = await import('../src/shared/i18n')
  try {
    const input = form({ name: ' ', alias: '' })
    assert.equal(t('hosts:hostDisplayName'), 'Name')
    assert.equal(validateForm(input).name, 'Enter a name.')
    assert.match(t('hosts:hostAliasHelp'), /Hosts without an alias are skipped/)
    await i18n.changeLanguage('zh-CN')
    assert.equal(t('hosts:hostDisplayName'), '名称')
    assert.equal(validateForm(input).name, '请输入名称。')
    assert.match(t('hosts:hostAliasHelp'), /跳过未填写别名的主机/)
    assert.deepEqual(validateForm(form({ name: '生产环境 · API', alias: '' })), {})
  } finally {
    await i18n.changeLanguage('en')
  }
})
