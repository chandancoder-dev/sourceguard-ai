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
          className="block text-xs font-medium text-ink-700 mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3 text-ink-400 pointer-events-none flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          className={[
            'w-full h-9.5 bg-white border rounded-lg text-sm text-ink-900 placeholder:text-ink-400',
            'transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent-600/20 focus:border-accent-600',
            error
              ? 'border-[#C45E62] focus:border-[#9A3338] focus:ring-[#9A3338]/15'
              : 'border-linen-border hover:border-linen-strong',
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
      {error && <p className="mt-1.5 text-xs text-[#9A3338]">{error}</p>}
      {!error && hint && <p className="mt-1.5 text-xs text-ink-500">{hint}</p>}
    </div>
  )
}
