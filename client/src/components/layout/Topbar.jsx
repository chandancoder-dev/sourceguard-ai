import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronRight,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react'
import { NAV_BY_PATH, NAV_ITEMS } from '../../config/navigation'
import { Dropdown, Modal, SearchInput, Tooltip } from '../ui'

export function Topbar({ onOpenMenu }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const currentItem = NAV_BY_PATH[pathname] || NAV_ITEMS[0]

  const filteredNav = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  )

  return (
    <>
      <header className="sticky top-0 z-20 h-16 bg-navy-950/85 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Left: menu button + title/breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-navy-800 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500">
              <span>{currentItem.breadcrumb[0]}</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-slate-300">{currentItem.breadcrumb[1]}</span>
            </div>
            <div className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              {currentItem.label}
            </div>
          </div>
        </div>

        {/* Right: search, notifications, profile */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-navy-900 border border-slate-800 text-xs text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-colors cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Quick search...</span>
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] text-slate-500 bg-navy-950 border border-slate-800 rounded">
              Ctrl K
            </kbd>
          </button>

          <Tooltip content="Notifications" position="bottom">
            <Dropdown
              trigger={
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative h-9 w-9 rounded-lg bg-navy-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-100 hover:border-slate-700 transition-colors cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                </button>
              }
              header={
                <div className="text-xs font-semibold text-slate-200">
                  Notifications
                </div>
              }
              items={[
                {
                  label: 'No unread notifications',
                  icon: <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />,
                  disabled: true,
                },
              ]}
            />
          </Tooltip>

          <Dropdown
            trigger={
              <button
                type="button"
                aria-label="User menu"
                className="flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-lg bg-navy-900 border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
              >
                <span className="h-6 w-6 rounded-md bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  <User className="h-3.5 w-3.5" />
                </span>
                <span className="hidden sm:inline text-xs font-medium text-slate-200">
                  Workspace
                </span>
              </button>
            }
            header={
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  SourceGuard Workspace
                </div>
                <div className="text-[11px] text-slate-500">
                  Foundation shell
                </div>
              </div>
            }
            items={[
              {
                label: 'Consent Management',
                icon: <ShieldCheck className="h-3.5 w-3.5" />,
                onClick: () => navigate('/consent'),
              },
              {
                label: 'Audit Logs',
                icon: <Settings className="h-3.5 w-3.5" />,
                onClick: () => navigate('/audit'),
              },
            ]}
          />
        </div>
      </header>

      {/* Quick navigation search dialog */}
      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false)
          setSearchQuery('')
        }}
        title="Quick Search"
        description="Jump to a section in SourceGuard AI."
        size="md"
      >
        <SearchInput
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onClear={() => setSearchQuery('')}
          placeholder="Search pages..."
          autoFocus
        />
        <div className="mt-3 space-y-1 max-h-64 overflow-y-auto">
          {filteredNav.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              No matching sections found.
            </p>
          ) : (
            filteredNav.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    navigate(item.path)
                    setSearchOpen(false)
                    setSearchQuery('')
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm text-slate-300 hover:bg-navy-800 hover:text-white transition-colors cursor-pointer"
                >
                  <Icon className="h-4 w-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.label}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {item.path}
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </Modal>
    </>
  )
}
