const BADGE_VARIANTS = {
  default: 'bg-ivory-100 text-ink-700 border-linen-border',
  primary: 'bg-accent-50 text-accent-700 border-accent-200',
  success: 'bg-sage-50 text-sage-700 border-sage-200',
  warning: 'bg-[#FBF4E8] text-[#8A5A19] border-[#EBD7B7]',
  danger: 'bg-[#FBEFEF] text-[#9A3338] border-[#E8CACA]',
  neutral: 'bg-ivory-50 text-ink-500 border-linen-border',
}

const DOT_COLORS = {
  default: 'bg-ink-500',
  primary: 'bg-accent-600',
  success: 'bg-sage-700',
  warning: 'bg-[#B47A2A]',
  danger: 'bg-[#B14348]',
  neutral: 'bg-ink-400',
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
