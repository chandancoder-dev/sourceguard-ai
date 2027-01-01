import { Loader2 } from 'lucide-react'

const VARIANT_CLASSES = {
  primary:
    'bg-accent-600 text-white hover:bg-accent-700 active:bg-accent-800 border border-accent-700/20 shadow-[0_1px_2px_rgba(19,60,77,0.18)]',
  secondary:
    'bg-white text-ink-900 hover:bg-ivory-100 active:bg-ivory-200 border border-linen-border shadow-[0_1px_2px_rgba(28,25,23,0.04)]',
  outline:
    'bg-transparent text-ink-700 hover:bg-ivory-100 hover:text-ink-950 border border-linen-strong',
  ghost:
    'bg-transparent text-ink-600 hover:bg-ivory-100 hover:text-ink-900 border border-transparent',
  danger:
    'bg-[#9A3338] text-white hover:bg-[#82292D] active:bg-[#6E2225] border border-[#82292D]/20 shadow-[0_1px_2px_rgba(110,34,37,0.16)]',
}

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-9.5 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
  icon: 'h-9 w-9 p-0 rounded-lg justify-center',
}

export function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  className = '',
  ...props
}) {
  const isDisabled = disabled || loading

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      ].join(' ')}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
      ) : (
        leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
      )}
      {children}
      {!loading && rightIcon && (
        <span className="shrink-0 flex items-center">{rightIcon}</span>
      )}
    </button>
  )
}
