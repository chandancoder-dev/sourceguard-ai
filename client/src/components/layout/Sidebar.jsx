import { NavLink } from 'react-router-dom'
import { Shield, X } from 'lucide-react'
import { NAV_ITEMS } from '../../config/navigation'

export function Sidebar({ mobileOpen, onClose }) {
  const sidebarContent = (
    <div className="flex flex-col h-full bg-ivory-100 border-r border-linen-border">
      {/* Brand header */}
      <div className="flex items-center justify-between h-16 px-5 border-b border-linen-border shrink-0">
        <NavLink
          to="/dashboard"
          onClick={onClose}
          className="flex items-center gap-3 min-w-0"
        >
          <div className="h-9 w-9 rounded-xl bg-accent-600 flex items-center justify-center shadow-[0_1px_2px_rgba(19,60,77,0.22)] shrink-0">
            <Shield className="h-4.5 w-4.5 text-white" strokeWidth={2.1} />
          </div>
          <div className="min-w-0">
            <div className="font-serif text-[16px] font-semibold text-ink-950 tracking-[-0.01em] leading-tight truncate">
              SourceGuard AI
            </div>
            <div className="text-[10.5px] text-ink-500 truncate mt-0.5">
              Consent-Aware Archive
            </div>
          </div>
        </NavLink>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-ink-500 hover:text-ink-950 hover:bg-ivory-200 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation links */}
      <nav
        className="flex-1 overflow-y-auto px-3 py-5 space-y-1"
        aria-label="Main navigation"
      >
        <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-400">
          Archive &amp; Governance
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.key}
              to={item.path}
              onClick={onClose}
              className={({ isActive }) =>
                [
                  'group flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors duration-150 border',
                  isActive
                    ? 'bg-white text-accent-700 border-linen-border shadow-[0_1px_2px_rgba(28,25,23,0.05)]'
                    : 'text-ink-600 hover:text-ink-950 hover:bg-ivory-200/70 border-transparent',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-accent-600' : 'text-ink-500 group-hover:text-ink-800'}`}
                    strokeWidth={1.9}
                  />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Footer note */}
      <div className="px-4 py-4 border-t border-linen-border shrink-0">
        <div className="px-3.5 py-2.5 rounded-lg bg-ivory-50 border border-linen-border">
          <div className="text-[11px] font-medium text-ink-700">
            HackOrbit 2027 · PS 02
          </div>
          <div className="text-[10.5px] text-ink-500 mt-0.5">
            The Interview That Lived On
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink-950/35 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[85vw] h-full z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  )
}
