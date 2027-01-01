import { useState } from 'react'

const POSITION_CLASSES = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
}

export function Tooltip({ content, children, position = 'top' }) {
  const [visible, setVisible] = useState(false)

  if (!content) return children

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className={[
            'absolute z-50 px-2.5 py-1 text-[11px] font-medium text-slate-100 bg-navy-800 border border-slate-700/80 rounded-lg shadow-lg whitespace-nowrap pointer-events-none',
            POSITION_CLASSES[position] || POSITION_CLASSES.top,
          ].join(' ')}
        >
          {content}
        </span>
      )}
    </span>
  )
}
