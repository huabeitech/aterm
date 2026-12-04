import { t } from '../../../../shared/i18n'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { DIRECTORY_NAME_MAX_LENGTH, validateDirectoryName } from '../common/directoryValidation'
import type { BusyAction, DirectoryEditorState } from '../common/types'

type Props = {
  busyAction: BusyAction
  directoryEditor: DirectoryEditorState
  onDirectoryEditorChange: (next: DirectoryEditorState) => void
  onSaveDirectory: () => void
  onCancelDirectoryEditor: () => void
}

export function DirectoryEditorDialog({
  busyAction,
  directoryEditor: activeDirectoryEditor,
  onDirectoryEditorChange,
  onSaveDirectory,
  onCancelDirectoryEditor
}: Props) {
  useTranslation()
  const creatingDirectory = activeDirectoryEditor?.mode === 'create' ? activeDirectoryEditor : null
  const renamingDirectory = activeDirectoryEditor?.mode === 'rename'
  const activeDirectoryError = activeDirectoryEditor ? validateDirectoryName(activeDirectoryEditor.name) : ''
  return (
    <Dialog
      open={Boolean(activeDirectoryEditor)}
      onOpenChange={(open) => {
        if (!open && busyAction !== 'directory') onCancelDirectoryEditor()
      }}
    >
      <DialogContent
        className="sm:max-w-[420px]"
        aria-describedby={undefined}
        showCloseButton={busyAction !== 'directory'}
        onPointerDownOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (busyAction === 'directory') event.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {renamingDirectory
              ? t('hosts:renameDirectory')
              : creatingDirectory?.parentID
                ? t('hosts:newSubdirectory')
                : t('hosts:newDirectory')}
          </DialogTitle>
        </DialogHeader>
        {activeDirectoryEditor && (
          <Input
            autoFocus
            value={activeDirectoryEditor.name}
            onChange={(event) =>
              onDirectoryEditorChange({ ...activeDirectoryEditor, name: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !validateDirectoryName(activeDirectoryEditor.name))
                onSaveDirectory()
            }}
            placeholder={t('hosts:directoryName')}
            maxLength={DIRECTORY_NAME_MAX_LENGTH}
            aria-invalid={!!activeDirectoryError}
            aria-label={t('hosts:directoryName')}
            disabled={busyAction === 'directory'}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
        )}
        {activeDirectoryError && (
          <p role="alert" className="text-xs text-destructive">
            {activeDirectoryError}
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busyAction === 'directory'}
            onClick={onCancelDirectoryEditor}
          >
            {t('hosts:cancel')}
          </Button>
          <Button
            disabled={
              !activeDirectoryEditor || !!activeDirectoryError || busyAction === 'directory'
            }
            onClick={onSaveDirectory}
          >
            {renamingDirectory ? t('hosts:save') : t('hosts:create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
