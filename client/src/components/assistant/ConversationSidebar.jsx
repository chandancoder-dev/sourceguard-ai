import { MessageSquare, Plus, RefreshCw } from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
} from '../ui'

const formatDate = (value) => {
  if (!value) return 'No messages yet'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

const getStatusVariant = (status) => {
  if (status === 'active') return 'success'
  if (status === 'closed') return 'neutral'
  return 'default'
}

export function ConversationSidebar({
  sessions,
  loading,
  error,
  selectedSessionId,
  onSelect,
  onNew,
  onRefresh,
  creating,
}) {
  return (
    <aside className="flex min-h-[360px] min-w-0 flex-col overflow-hidden rounded-xl border border-linen-border bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)] lg:min-h-0">
      <div className="flex items-center justify-between gap-2 border-b border-linen-border/80 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="font-serif text-base font-medium text-ink-950">
            Conversations
          </h2>
          <p className="mt-0.5 text-[10px] text-ink-500">
            Sessions in the selected audience
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh conversations"
            disabled={loading}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-500 hover:bg-ivory-100 hover:text-ink-900 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Button
            variant="primary"
            size="icon"
            onClick={onNew}
            loading={creating}
            aria-label="New conversation"
            title="New conversation"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {loading && sessions.length === 0 ? (
          <div
            className="space-y-2.5 p-1"
            role="status"
            aria-label="Loading conversations"
          >
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="space-y-2 rounded-lg border border-linen-border/70 p-3"
              >
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-ivory-200" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-ivory-200" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-lg border border-[#E8CACA] bg-[#FBEFEF]/60 p-3">
            <p className="text-xs font-medium text-[#9A3338]">
              Could not load conversations
            </p>
            <p className="mt-1 break-words text-[10.5px] leading-relaxed text-ink-600">
              {error}
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={onRefresh}
              className="mt-3"
            >
              Try again
            </Button>
          </div>
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-4 w-4" />}
            title="No conversations yet"
            description="Start a conversation for this audience. Other audience histories remain separate."
            className="px-3 py-8"
          />
        ) : (
          <ul className="space-y-1.5">
            {sessions.map((session) => {
              const selected = session.sessionId === selectedSessionId
              return (
                <li key={session.sessionId}>
                  <button
                    type="button"
                    onClick={() => onSelect(session)}
                    aria-pressed={selected}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-600 ${
                      selected
                        ? 'border-accent-200 bg-accent-50/70'
                        : 'border-transparent hover:border-linen-border/80 hover:bg-ivory-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-ink-900">
                          {session.title || 'Untitled conversation'}
                        </span>
                        <span className="mt-1 block truncate text-[10px] text-ink-500">
                          {formatDate(session.lastMessageAt || session.updatedAt)}
                        </span>
                      </span>
                      <Badge variant={getStatusVariant(session.status)}>
                        {session.status}
                      </Badge>
                    </span>
                    <span className="mt-1.5 block truncate text-[9.5px] text-ink-400">
                      {session.purpose} · {session.requestingRole}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-linen-border/80 bg-ivory-50/60 px-3.5 py-3 text-[10px] leading-relaxed text-ink-500">
        The list is filtered by audience. Message history is loaded separately
        through the backend’s current-permission checks.
      </div>
    </aside>
  )
}
