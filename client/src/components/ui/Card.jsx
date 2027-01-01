export function Card({ children, className = '', hoverable = false, ...props }) {
  return (
    <div
      className={[
        'bg-navy-900 border border-slate-800/80 rounded-xl shadow-sm shadow-black/20',
        hoverable ? 'transition-colors duration-150 hover:border-slate-700' : '',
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
    <div className={`px-5 py-4 border-b border-slate-800/80 ${className}`}>
      {children}
    </div>
  )
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3 className={`text-sm font-semibold text-slate-100 tracking-tight ${className}`}>
      {children}
    </h3>
  )
}

export function CardDescription({ children, className = '' }) {
  return (
    <p className={`text-xs text-slate-400 mt-1 leading-relaxed ${className}`}>
      {children}
    </p>
  )
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-5 ${className}`}>{children}</div>
}

export function CardFooter({ children, className = '' }) {
  return (
    <div className={`px-5 py-3.5 border-t border-slate-800/80 bg-navy-950/30 rounded-b-xl ${className}`}>
      {children}
    </div>
  )
}
