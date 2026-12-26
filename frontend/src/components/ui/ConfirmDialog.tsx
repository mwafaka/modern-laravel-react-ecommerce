import type { ReactNode } from 'react'
import { Button } from './Button'
import { Alert } from './Alert'
import { Modal } from './Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description?: ReactNode
  children?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
  isLoading?: boolean
  loadingLabel?: string
  tone?: 'danger' | 'primary'
  error?: string | null
}

export function ConfirmDialog({
  open,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = 'Keep it',
  onConfirm,
  onCancel,
  isLoading = false,
  loadingLabel = 'Working…',
  tone = 'danger',
  error,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isLoading) {
          onCancel()
        }
      }}
      title={title}
      description={description}
      size="sm"
      closeLabel="Close dialog"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onCancel} disabled={isLoading} data-autofocus>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            isLoading={isLoading}
            loadingLabel={loadingLabel}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      {error ? (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      ) : null}
      {children}
    </Modal>
  )
}
