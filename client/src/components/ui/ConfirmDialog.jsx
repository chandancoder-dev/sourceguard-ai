import { AlertTriangle, Info } from 'lucide-react'
import { Button } from './Button'
import { Modal } from './Modal'

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Confirm action',
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
}) {
  const isDanger = variant === 'danger'

  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={isDanger ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3.5">
        <div
          className={[
            'h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border',
            isDanger
              ? 'bg-[#FBEFEF] text-[#9A3338] border-[#E8CACA]'
              : 'bg-accent-50 text-accent-600 border-accent-200',
          ].join(' ')}
        >
          {isDanger ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <Info className="h-5 w-5" />
          )}
        </div>
        <div>
          <h3 className="font-serif text-base font-medium text-ink-950">{title}</h3>
          {description && (
            <p className="text-xs text-ink-600 mt-1.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}
