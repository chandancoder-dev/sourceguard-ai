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
      <div className="h-11 w-11 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mb-4">
        <Loader2 className="h-5 w-5 text-blue-400 animate-spin" />
      </div>
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      {description && (
        <p className="text-xs text-slate-400 mt-1 max-w-sm">{description}</p>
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
      className={`flex flex-col items-center justify-center text-center py-14 px-4 rounded-xl border border-dashed border-slate-700/80 bg-navy-900/40 ${className}`}
    >
      <div className="h-12 w-12 rounded-2xl bg-navy-800 border border-slate-700/70 flex items-center justify-center text-slate-400 mb-4">
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      {description && (
        <p className="text-xs text-slate-400 mt-1.5 max-w-md leading-relaxed">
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
      className={`flex flex-col items-center justify-center text-center py-14 px-4 rounded-xl border border-rose-500/20 bg-rose-500/5 ${className}`}
    >
      <div className="h-12 w-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mb-4">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
      {description && (
        <p className="text-xs text-slate-400 mt-1.5 max-w-md leading-relaxed">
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
