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

  const currentItem =
    NAV_BY_PATH[pathname] ||
    (pathname.startsWith('/archive/source/') ? NAV_BY_PATH['/archive'] : null) ||
    NAV_ITEMS[0]

  const filteredNav = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  )

  return (
    <>
      <header className="sticky top-0 z-20 h-16 bg-ivory-50/90 backdrop-blur-md border-b border-linen-border px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Left: menu button + breadcrumb/title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 rounded-lg text-ink-600 hover:text-ink-950 hover:bg-ivory-200/70 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-ink-400">
              <span>{currentItem.breadcrumb[0]}</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-ink-600">{currentItem.breadcrumb[1]}</span>
            </div>
            <div className="font-serif text-base sm:text-lg font-medium text-ink-950 truncate leading-tight">
              {currentItem.label}
            </div>
          </div>
        </div>

        {/* Right: search, notifications, profile */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-white border border-linen-border text-xs text-ink-500 hover:text-ink-800 hover:border-linen-strong shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition-colors cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Quick search...</span>
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] text-ink-400 bg-ivory-100 border border-linen-border rounded">
              Ctrl K
            </kbd>
          </button>

          <Tooltip content="Notifications" position="bottom">
            <Dropdown
              trigger={
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative h-9 w-9 rounded-lg bg-white border border-linen-border flex items-center justify-center text-ink-500 hover:text-ink-900 hover:border-linen-strong shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition-colors cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                </button>
              }
              header={
                <div className="text-xs font-semibold text-ink-900">
                  Notifications
                </div>
              }
              items={[
                {
                  label: 'No unread notifications',
                  icon: <ShieldCheck className="h-3.5 w-3.5 text-sage-700" />,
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
                className="flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-lg bg-white border border-linen-border hover:border-linen-strong shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition-colors cursor-pointer"
              >
                <span className="h-6 w-6 rounded-md bg-accent-50 border border-accent-200 flex items-center justify-center text-accent-700">
                  <User className="h-3.5 w-3.5" />
                </span>
                <span className="hidden sm:inline text-xs font-medium text-ink-800">
                  Workspace
                </span>
              </button>
            }
            header={
              <div>
                <div className="text-xs font-semibold text-ink-900">
                  SourceGuard Workspace
                </div>
                <div className="text-[11px] text-ink-500">
                  Editorial design shell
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
            <p className="text-xs text-ink-500 text-center py-6">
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
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm text-ink-700 hover:bg-ivory-100 hover:text-ink-950 transition-colors cursor-pointer"
                >
                  <Icon className="h-4 w-4 text-ink-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.label}</div>
                    <div className="text-[11px] text-ink-400 truncate">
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
