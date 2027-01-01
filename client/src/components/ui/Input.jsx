import { useId } from 'react'

export function Input({
  label,
  hint,
  error,
  leftIcon,
  rightElement,
  className = '',
  containerClassName = '',
  id,
  ...props
}) {
  const generatedId = useId()
  const inputId = id || generatedId

  return (
    <div className={`w-full ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-slate-300 mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3 text-slate-400 pointer-events-none flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          className={[
            'w-full h-9.5 bg-navy-950 border rounded-lg text-sm text-slate-100 placeholder:text-slate-500',
            'transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/70',
            error ? 'border-rose-500/60 focus:border-rose-500' : 'border-slate-700/80 hover:border-slate-600',
            leftIcon ? 'pl-9' : 'pl-3',
            rightElement ? 'pr-9' : 'pr-3',
            className,
          ].join(' ')}
          {...props}
        />
        {rightElement && (
          <span className="absolute right-2.5 flex items-center">{rightElement}</span>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-rose-400">{error}</p>}
      {!error && hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}
