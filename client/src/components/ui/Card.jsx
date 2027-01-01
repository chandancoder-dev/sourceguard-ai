export function Card({ children, className = '', hoverable = false, ...props }) {
  return (
    <div
      className={[
        'bg-white border border-linen-border rounded-xl shadow-[0_1px_2px_rgba(28,25,23,0.04)]',
        hoverable
          ? 'transition-colors duration-150 hover:border-linen-strong'
          : '',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ children, className = '' }) {
  return (
    <div className={`px-6 py-4.5 border-b border-linen-border/80 ${className}`}>
      {children}
    </div>
  )
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3
      className={`font-serif text-lg font-medium text-ink-950 tracking-[-0.01em] ${className}`}
    >
      {children}
    </h3>
  )
}

export function CardDescription({ children, className = '' }) {
  return (
    <p className={`text-xs text-ink-500 mt-1 leading-relaxed ${className}`}>
      {children}
    </p>
  )
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-6 ${className}`}>{children}</div>
}

export function CardFooter({ children, className = '' }) {
  return (
    <div
      className={`px-6 py-3.5 border-t border-linen-border/80 bg-ivory-50/70 rounded-b-xl ${className}`}
    >
      {children}
    </div>
  )
}
