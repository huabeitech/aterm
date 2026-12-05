import {getCommandDefinitions, workspaceTabNumbers, type Command} from '../../../shared/contracts/commands'
import type {Bootstrap} from '../../../shared/contracts/app'
import type {Preferences} from '../../../shared/contracts/preferences'

export type InputMode = 'normal' | 'editable' | 'recorder' | 'terminal'
const globalCommands = new Set<Command>(['search', 'command-palette', 'toggle-sidebar', 'toggle-inspector', 'next-connection-view'])
const tabNavigationCommands = new Set<Command>(['previous-tab', 'next-tab', 'move-left', 'move-right'])
type Key = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'isComposing'> &
  Partial<Pick<KeyboardEvent, 'code'>>

export function workspaceKeyCommand(event: Key, mode: InputMode, preferences: Preferences, platform: string, editor = false): Command | undefined {
  if (mode === 'recorder') return
  const composing = event.isComposing || event.key === 'Process'
  // An active terminal IME can mark Command chords as composing too.
  if (composing && (editor || mode !== 'terminal' || platform !== 'darwin' || !event.metaKey || event.ctrlKey)) return
  const key = event.key === 'Process'
    ? event.code?.match(/^(?:Digit|Numpad)([1-9])$/)?.[1] ?? event.code?.toLowerCase()
    : event.key.toLowerCase()
  if (!key) return
  // Native text-edit actions take precedence over configurable workspace keys.
  const modifier = platform === 'darwin' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
  if (mode === 'editable' && modifier && !event.altKey &&
    (event.shiftKey ? ['z', 'v'] : ['a', 'c', 'x', 'v', 'z', ...(platform === 'darwin' ? [] : ['y'])]).includes(key)) return
  if (!editor && modifier && !event.altKey && !event.shiftKey && key === '1') return 'tab-1'
  const command = getCommandDefinitions(preferences, platform).find(command => {
    if (editor ? command.id !== 'find' && command.id !== 'close-tab' : mode === 'editable' && !globalCommands.has(command.id as Command) && !command.id.startsWith('tab-')) return false
    const parts = command.shortcut.split('+')
    return parts.at(-1) === key && event.metaKey === parts.includes('meta') &&
      event.ctrlKey === parts.includes('ctrl') && event.shiftKey === parts.includes('shift') && event.altKey === parts.includes('alt')
  })?.id as Command | undefined
  if (composing && command && !tabNavigationCommands.has(command) && !command.startsWith('tab-')) return
  return command
}

export function createWailsKeyboard(dispatch: (command: Command) => void, closeEditor: () => void) {
  const editor = location.hash === '#file-editor'
  let mode: InputMode = editor ? 'editable' : 'normal'
  let bootstrap: Bootstrap | undefined
  let commandHeld = false
  let tabHintTimer: number | undefined
  const noHints: readonly number[] = []
  let tabHints = noHints
  const hintListeners = new Set<() => void>()

  function updateTabHints() {
    const config = bootstrap
    const nextHints = commandHeld && tabHintTimer === undefined && config?.info.platform === 'darwin' && mode !== 'recorder'
      ? workspaceTabNumbers.filter(number =>
        workspaceKeyCommand({
          key: String(number), metaKey: true, ctrlKey: false, shiftKey: false,
          altKey: false, isComposing: false
        }, mode, config.preferences, config.info.platform, editor) === `tab-${number}`
      )
      : noHints
    if (nextHints.length === tabHints.length && nextHints.every((number, index) => number === tabHints[index])) return
    tabHints = nextHints
    for (const listener of hintListeners) listener()
  }

  function setCommandHeld(held: boolean) {
    if (commandHeld === held) return
    commandHeld = held
    if (held) {
      tabHintTimer = window.setTimeout(() => {
        tabHintTimer = undefined
        updateTabHints()
      }, 1000)
      return
    }
    window.clearTimeout(tabHintTimer)
    tabHintTimer = undefined
    updateTabHints()
  }

  if (!editor) {
    window.addEventListener('keydown', event => {
      if (bootstrap?.info.platform === 'darwin' && event.key === 'Meta' && event.metaKey) {
        setCommandHeld(true)
      }
    }, true)
    window.addEventListener('keyup', event => {
      if (!event.metaKey) setCommandHeld(false)
    }, true)
    window.addEventListener('blur', () => setCommandHeld(false))
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) setCommandHeld(false)
    })
  }
  window.addEventListener('keydown', event => {
    if (!bootstrap) return
    const command = workspaceKeyCommand(event, mode, bootstrap.preferences, bootstrap.info.platform, editor)
    if (!command) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (!event.repeat) {
      if (editor && command === 'close-tab') closeEditor()
      else dispatch(command)
    }
  }, true)
  return {
    setMode(value: InputMode) {
      if (mode === value) return
      mode = value
      updateTabHints()
    },
    bootstrap(value: Bootstrap) {
      bootstrap = value
      updateTabHints()
    },
    preferences(value: Preferences) {
      if (bootstrap) {
        bootstrap = {...bootstrap, preferences: value}
        updateTabHints()
      }
    },
    tabShortcutHints: {
      getSnapshot: () => tabHints,
      subscribe(listener: () => void) {
        hintListeners.add(listener)
        return () => { hintListeners.delete(listener) }
      }
    }
  }
}
