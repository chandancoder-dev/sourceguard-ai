import { useEffect, useRef, useState } from 'react'

export function Dropdown({
  trigger,
  items = [],
  align = 'right',
  header,
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <div onClick={() => setOpen((prev) => !prev)}>{trigger}</div>
      {open && (
        <div
          role="menu"
          className={[
            'absolute z-40 mt-2 w-56 rounded-xl bg-navy-900 border border-slate-700/80 shadow-xl shadow-black/40 py-1.5',
            align === 'left' ? 'left-0' : 'right-0',
          ].join(' ')}
        >
          {header && (
            <div className="px-3.5 py-2 border-b border-slate-800/80 mb-1">
              {header}
            </div>
          )}
          {items.map((item, idx) => {
            if (item.divider) {
              return <div key={`div-${idx}`} className="my-1 border-t border-slate-800/80" />
            }

            return (
              <button
                key={item.label || idx}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  item.onClick?.()
                  setOpen(false)
                }}
                className={[
                  'w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-left transition-colors cursor-pointer',
                  'disabled:opacity-40 disabled:cursor-not-allowed',
                  item.danger
                    ? 'text-rose-400 hover:bg-rose-500/10'
                    : item.active
                      ? 'text-blue-400 bg-blue-500/10'
                      : 'text-slate-300 hover:bg-navy-800 hover:text-white',
                ].join(' ')}
              >
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span className="truncate">{item.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
