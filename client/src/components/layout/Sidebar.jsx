import { NavLink } from 'react-router-dom'
import { Shield, X } from 'lucide-react'
import { NAV_ITEMS } from '../../config/navigation'

export function Sidebar({ mobileOpen, onClose }) {
  const sidebarContent = (
    <div className="flex flex-col h-full bg-navy-900 border-r border-slate-800/80">
      {/* Brand header */}
      <div className="flex items-center justify-between h-16 px-5 border-b border-slate-800/80 shrink-0">
        <NavLink
          to="/dashboard"
          onClick={onClose}
          className="flex items-center gap-3 min-w-0"
        >
          <div className="h-9 w-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-950/60 shrink-0">
            <Shield className="h-5 w-5 text-white" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white tracking-tight truncate">
              SourceGuard AI
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Consent-Aware Archive
            </div>
          </div>
        </NavLink>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-800 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Navigation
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
                  'group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-blue-600/15 text-blue-400 border border-blue-500/25'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-navy-800/70 border border-transparent',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      {/* Footer note */}
      <div className="px-4 py-3.5 border-t border-slate-800/80 shrink-0">
        <div className="px-3 py-2.5 rounded-lg bg-navy-950/70 border border-slate-800/70">
          <div className="text-[11px] font-medium text-slate-300">
            HackOrbit 2027 · PS 02
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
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
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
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
