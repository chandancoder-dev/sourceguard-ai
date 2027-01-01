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
              ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
              : 'bg-blue-500/10 text-blue-400 border-blue-500/20',
          ].join(' ')}
        >
          {isDanger ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <Info className="h-5 w-5" />
          )}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
          {description && (
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}
