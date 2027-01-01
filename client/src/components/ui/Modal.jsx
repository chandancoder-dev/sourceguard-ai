import { useEffect } from 'react'
import { X } from 'lucide-react'

const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}) {
  useEffect(() => {
    if (!open) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }

    document.addEventListener('keydown', handleKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'modal-title' : undefined}
    >
      <div
        className="fixed inset-0 bg-ink-950/35 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={[
          'relative w-full bg-white border border-linen-border rounded-2xl shadow-[0_18px_48px_rgba(28,25,23,0.14)] overflow-hidden',
          SIZE_CLASSES[size] || SIZE_CLASSES.md,
        ].join(' ')}
      >
        {(title || onClose) && (
          <div className="flex items-start justify-between gap-4 px-6 py-4.5 border-b border-linen-border/80">
            <div>
              {title && (
                <h2
                  id="modal-title"
                  className="font-serif text-xl font-medium text-ink-950 tracking-[-0.01em]"
                >
                  {title}
                </h2>
              )}
              {description && (
                <p className="text-xs text-ink-500 mt-1">{description}</p>
              )}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="p-1.5 text-ink-400 hover:text-ink-900 hover:bg-ivory-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        <div className="p-6">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-linen-border/80 bg-ivory-50/80">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
