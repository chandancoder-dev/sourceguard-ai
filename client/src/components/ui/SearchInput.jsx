import { Search, X } from 'lucide-react'
import { Input } from './Input'

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = 'Search...',
  shortcut,
  className = '',
  containerClassName = '',
  ...props
}) {
  const showClear = Boolean(value && value.length > 0 && onClear)

  return (
    <Input
      type="search"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      leftIcon={<Search className="h-4 w-4" />}
      containerClassName={containerClassName}
      className={className}
      rightElement={
        showClear ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search"
            className="p-0.5 text-slate-400 hover:text-slate-200 rounded cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : shortcut ? (
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium text-slate-400 bg-navy-800 border border-slate-700/70 rounded">
            {shortcut}
          </kbd>
        ) : null
      }
      {...props}
    />
  )
}
