const BADGE_VARIANTS = {
  default: 'bg-slate-800/90 text-slate-300 border-slate-700/70',
  primary: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
  success: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  warning: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  danger: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
  neutral: 'bg-navy-800 text-slate-400 border-slate-700/50',
}

const DOT_COLORS = {
  default: 'bg-slate-400',
  primary: 'bg-blue-400',
  success: 'bg-emerald-400',
  warning: 'bg-amber-400',
  danger: 'bg-rose-400',
  neutral: 'bg-slate-500',
}

export function Badge({
  children,
  variant = 'default',
  dot = false,
  className = '',
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default,
        className,
      ].join(' ')}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${DOT_COLORS[variant] || DOT_COLORS.default}`}
        />
      )}
      {children}
    </span>
  )
}
