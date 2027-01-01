import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react'
import { Button } from './Button'

export function LoadingState({
  title = 'Loading...',
  description = 'Please wait while we prepare this view.',
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-16 px-4 ${className}`}
    >
      <div className="h-11 w-11 rounded-xl bg-accent-50 border border-accent-200 flex items-center justify-center mb-4">
        <Loader2 className="h-5 w-5 text-accent-600 animate-spin" />
      </div>
      <h3 className="font-serif text-base font-medium text-ink-900">{title}</h3>
      {description && (
        <p className="text-xs text-ink-500 mt-1 max-w-sm">{description}</p>
      )}
    </div>
  )
}

export function EmptyState({
  icon,
  title = 'Nothing here yet',
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-14 px-6 rounded-xl border border-dashed border-linen-strong bg-ivory-50/70 ${className}`}
    >
      <div className="h-12 w-12 rounded-2xl bg-white border border-linen-border shadow-[0_1px_2px_rgba(28,25,23,0.04)] flex items-center justify-center text-ink-500 mb-4">
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="font-serif text-lg font-medium text-ink-900">{title}</h3>
      {description && (
        <p className="text-xs text-ink-600 mt-1.5 max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'An unexpected error occurred while loading this view.',
  onRetry,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-14 px-6 rounded-xl border border-[#E8CACA] bg-[#FBEFEF]/70 ${className}`}
    >
      <div className="h-12 w-12 rounded-2xl bg-white border border-[#E8CACA] flex items-center justify-center text-[#9A3338] mb-4">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="font-serif text-lg font-medium text-ink-900">{title}</h3>
      {description && (
        <p className="text-xs text-ink-600 mt-1.5 max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          className="mt-5"
        >
          Try again
        </Button>
      )}
    </div>
  )
}
