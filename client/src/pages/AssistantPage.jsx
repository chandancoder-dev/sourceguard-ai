import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  Menu,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  RotateCcw,
  X,
} from 'lucide-react'
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
} from '../components/ui'
import { AssistantMessage } from '../components/assistant/AssistantMessage'
import { ConversationSidebar } from '../components/assistant/ConversationSidebar'
import { api } from '../services/api'

const DEMO_CONTEXTS = {
  VISITOR: {
    label: 'Visitor',
    role: 'visitor',
    purpose: 'chatbot_response',
    description: 'Public permissions apply.',
  },
  STAFF_RESEARCHER: {
    label: 'Staff Researcher',
    role: 'staff_researcher',
    purpose: 'research',
    description: 'Authorized staff-research permissions apply.',
  },
  PUBLIC_EXHIBIT_EDITOR: {
    label: 'Public Exhibit Editor',
    role: 'staff_researcher',
    purpose: 'exhibit',
    description: 'Public-output permissions still apply.',
  },
}

const EMPTY_MESSAGES = { loading: false, messages: [], error: null }

const errorMessage = (error) =>
  error?.message || 'The request could not be completed. Please try again.'

const dateLabel = (value) => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function MessageLoading() {
  return (
    <div className="space-y-5 px-4 py-6" role="status" aria-label="Loading messages">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className={`flex gap-3 ${item % 2 ? 'flex-row-reverse' : ''}`}
        >
          <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-ivory-200" />
          <div
            className={`h-16 animate-pulse rounded-2xl bg-ivory-100 ${
              item % 2 ? 'w-2/3' : 'w-4/5'
            }`}
          />
        </div>
      ))}
    </div>
  )
}

export function AssistantPage() {
  const [audience, setAudience] = useState('VISITOR')
  const [sessionsState, setSessionsState] = useState({
    loading: true,
    sessions: [],
    error: null,
  })
  const [sessionsRevision, setSessionsRevision] = useState(0)
  const [selectedSession, setSelectedSession] = useState(null)
  const [messagesState, setMessagesState] = useState(EMPTY_MESSAGES)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [creating, setCreating] = useState(false)
  const [sessionActionLoading, setSessionActionLoading] = useState(false)
  const [composerError, setComposerError] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const sessionRequestRef = useRef(0)
  const messagesEndRef = useRef(null)
  const context = DEMO_CONTEXTS[audience]
  const busy = sending || creating || sessionActionLoading

  useEffect(() => {
    let active = true
    api
      .listChatSessions({ audience })
      .then((response) => {
        if (!active) return
        const sessions = Array.isArray(response?.sessions)
          ? response.sessions
          : []
        setSessionsState({ loading: false, sessions, error: null })
        setSelectedSession((selected) => {
          if (!selected) return selected
          return (
            sessions.find((session) => session.sessionId === selected.sessionId) ||
            selected
          )
        })
      })
      .catch((error) => {
        if (!active) return
        setSessionsState((previous) => ({
          loading: false,
          sessions: previous.sessions,
          error: errorMessage(error),
        }))
      })
    return () => {
      active = false
    }
  }, [audience, sessionsRevision])

  useEffect(() => {
    if (messagesState.messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [messagesState.messages])

  const refreshSessions = useCallback(() => {
    setSessionsState((previous) => ({
      loading: true,
      sessions: previous.sessions,
      error: null,
    }))
    setSessionsRevision((revision) => revision + 1)
  }, [])

  const refreshMessages = useCallback(async (session) => {
    if (!session) return
    const requestId = ++sessionRequestRef.current
    setMessagesState({ loading: true, messages: [], error: null })
    try {
      const response = await api.getChatSessionMessages(
        session.sessionId,
        audience,
      )
      if (requestId !== sessionRequestRef.current) return
      setMessagesState({
        loading: false,
        messages: Array.isArray(response?.messages) ? response.messages : [],
        error: null,
      })
    } catch (error) {
      if (requestId !== sessionRequestRef.current) return
      setMessagesState({
        loading: false,
        messages: [],
        error: errorMessage(error),
      })
    }
  }, [audience])

  const openSession = useCallback(
    async (session) => {
      if (busy) return
      const requestId = ++sessionRequestRef.current
      setSelectedSession(session)
      setMessagesState({ loading: true, messages: [], error: null })
      setInput('')
      setComposerError(null)
      setActionError(null)
      setMobileSidebarOpen(false)

      try {
        const detail = await api.getChatSession(session.sessionId, audience)
        const currentSession = detail?.session
        if (!currentSession || currentSession.audience !== audience) {
          throw new Error(
            'This conversation is not available in the selected audience context.',
          )
        }
        const history = await api.getChatSessionMessages(
          session.sessionId,
          audience,
        )
        if (requestId !== sessionRequestRef.current) return
        setSelectedSession(currentSession)
        setMessagesState({
          loading: false,
          messages: Array.isArray(history?.messages) ? history.messages : [],
          error: null,
        })
      } catch (error) {
        if (requestId !== sessionRequestRef.current) return
        setMessagesState({
          loading: false,
          messages: [],
          error: errorMessage(error),
        })
      }
    },
    [audience, busy],
  )

  const createConversation = useCallback(async () => {
    if (busy) return
    const selectedContext = DEMO_CONTEXTS[audience]
    setCreating(true)
    setActionError(null)
    try {
      const response = await api.createChatSession({
        audience,
        requestingRole: selectedContext.role,
        purpose: selectedContext.purpose,
      })
      if (!response?.session) {
        throw new Error('The backend did not return a created conversation.')
      }
      sessionRequestRef.current += 1
      setSelectedSession(response.session)
      setMessagesState(EMPTY_MESSAGES)
      setInput('')
      setComposerError(null)
      setMobileSidebarOpen(false)
      refreshSessions()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setCreating(false)
    }
  }, [audience, busy, refreshSessions])

  const changeAudience = (event) => {
    const nextAudience = event.target.value
    if (nextAudience === audience || busy) return
    sessionRequestRef.current += 1
    setAudience(nextAudience)
    setSelectedSession(null)
    setMessagesState(EMPTY_MESSAGES)
    setInput('')
    setComposerError(null)
    setActionError(null)
    setSessionsState({ loading: true, sessions: [], error: null })
    setMobileSidebarOpen(false)
  }

  const sendMessage = useCallback(async () => {
    const question = input.trim()
    if (
      !question ||
      !selectedSession ||
      busy ||
      messagesState.loading ||
      messagesState.error
    ) {
      return
    }
    if (selectedSession.status !== 'active') {
      setComposerError('This conversation is not active. Start a new conversation to continue.')
      return
    }

    const requestId = ++sessionRequestRef.current
    setSending(true)
    setComposerError(null)
    setActionError(null)
    try {
      await api.sendChatMessage(
        selectedSession.sessionId,
        {
          question,
          requestingRole: selectedSession.requestingRole,
        },
        audience,
      )
    } catch (error) {
      if (requestId === sessionRequestRef.current) {
        setComposerError(errorMessage(error))
      }
      setSending(false)
      return
    }

    setInput('')
    setMessagesState({ loading: true, messages: [], error: null })
    try {
      const history = await api.getChatSessionMessages(
        selectedSession.sessionId,
        audience,
      )
      if (requestId !== sessionRequestRef.current) return
      setMessagesState({
        loading: false,
        messages: Array.isArray(history?.messages) ? history.messages : [],
        error: null,
      })
      refreshSessions()
    } catch (error) {
      if (requestId !== sessionRequestRef.current) return
      setMessagesState({
        loading: false,
        messages: [],
        error: `Your message was accepted, but conversation history could not be refreshed. ${errorMessage(error)}`,
      })
    } finally {
      if (requestId === sessionRequestRef.current) setSending(false)
    }
  }, [audience, busy, input, messagesState.error, messagesState.loading, refreshSessions, selectedSession])

  const handleComposerKeyDown = (event) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      sendMessage()
    }
  }

  const confirmSessionAction = useCallback(async () => {
    if (!confirmation || !selectedSession || sessionActionLoading) return
    const action = confirmation
    const requestId = ++sessionRequestRef.current
    setSessionActionLoading(true)
    setActionError(null)
    try {
      if (action === 'reset') {
        await api.resetChatSession(selectedSession.sessionId, audience)
        setSelectedSession((session) =>
          session ? { ...session, status: 'active' } : session,
        )
        setConfirmation(null)
        refreshSessions()
        setMessagesState({ loading: true, messages: [], error: null })
        try {
          const history = await api.getChatSessionMessages(
            selectedSession.sessionId,
            audience,
          )
          if (requestId === sessionRequestRef.current) {
            setMessagesState({
              loading: false,
              messages: Array.isArray(history?.messages) ? history.messages : [],
              error: null,
            })
          }
        } catch (error) {
          if (requestId === sessionRequestRef.current) {
            setMessagesState({
              loading: false,
              messages: [],
              error: `Conversation reset successfully, but history could not be refreshed. ${errorMessage(error)}`,
            })
          }
        }
      } else {
        await api.deleteChatSession(selectedSession.sessionId, audience)
        if (requestId === sessionRequestRef.current) {
          setSelectedSession(null)
          setMessagesState(EMPTY_MESSAGES)
          setInput('')
        }
        setConfirmation(null)
        refreshSessions()
      }
    } catch (error) {
      if (requestId === sessionRequestRef.current) {
        setActionError(errorMessage(error))
      }
    } finally {
      setSessionActionLoading(false)
    }
  }, [audience, confirmation, refreshSessions, selectedSession, sessionActionLoading])

  const retryMessages = () => {
    if (selectedSession) refreshMessages(selectedSession)
  }

  const refreshWorkspace = () => {
    refreshSessions()
    if (selectedSession) refreshMessages(selectedSession)
  }

  const activeTitle = selectedSession?.title || 'New conversation'

  return (
    <div>
      <PageHeader
        title="AI Research Assistant"
        description="Ask questions about museum records and explore evidence through permission-aware AI research."
        badge={<Badge variant="primary">Live API</Badge>}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={refreshWorkspace}
            disabled={sessionsState.loading || busy}
            leftIcon={
              <RefreshCw
                className={`h-3.5 w-3.5 ${sessionsState.loading ? 'animate-spin' : ''}`}
              />
            }
          >
            Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-accent-200 bg-accent-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-700" />
          <div>
            <p className="text-[11px] font-semibold text-ink-800">
              Demo context selector — not authentication
            </p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-ink-600">
              {context.description} The backend permission engine remains
              authoritative; changing context opens a separate conversation list.
            </p>
          </div>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-[10px] font-medium text-ink-600">
          <span className="sr-only">Select demo audience context</span>
          <select
            value={audience}
            onChange={changeAudience}
            disabled={busy}
            className="h-9 min-w-48 rounded-lg border border-accent-200 bg-white px-3 text-xs text-ink-800 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {Object.entries(DEMO_CONTEXTS).map(([value, item]) => (
              <option key={value} value={value}>
                {item.label} · {item.role}
              </option>
            ))}
          </select>
        </label>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-[#E8CACA] bg-[#FBEFEF]/70 px-3.5 py-3 text-xs text-[#8F3237]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{actionError}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setActionError(null)}
            className="rounded p-0.5 hover:bg-[#FBEFEF]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="mb-2 flex items-center justify-between lg:hidden">
        <span className="text-xs font-medium text-ink-700">Research workspace</span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setMobileSidebarOpen((open) => !open)}
          aria-expanded={mobileSidebarOpen}
          aria-controls="assistant-conversations"
          leftIcon={<Menu className="h-3.5 w-3.5" />}
        >
          Conversations
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${
              mobileSidebarOpen ? 'rotate-180' : ''
            }`}
          />
        </Button>
      </div>

      <div className="grid min-h-[680px] grid-cols-1 gap-4 lg:h-[min(760px,calc(100vh-250px))] lg:min-h-[620px] lg:grid-cols-[286px_minmax(0,1fr)]">
        <div
          id="assistant-conversations"
          className={mobileSidebarOpen ? 'block min-h-0' : 'hidden min-h-0 lg:block'}
        >
          <ConversationSidebar
            sessions={sessionsState.sessions}
            loading={sessionsState.loading}
            error={sessionsState.error}
            selectedSessionId={selectedSession?.sessionId}
            onSelect={openSession}
            onNew={createConversation}
            onRefresh={refreshSessions}
            creating={creating}
          />
        </div>

        <section
          aria-label="Research conversation"
          className="flex min-h-[600px] min-w-0 flex-col overflow-hidden rounded-xl border border-linen-border bg-[#FDFCF9] shadow-[0_1px_2px_rgba(28,25,23,0.04)] lg:min-h-0"
        >
          <div className="flex min-h-[60px] items-center justify-between gap-3 border-b border-linen-border/80 bg-white px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h2 className="truncate font-serif text-base font-medium text-ink-950">
                {activeTitle}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9.5px] text-ink-500">
                {selectedSession ? (
                  <>
                    <span>{context.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedSession.purpose}</span>
                    {dateLabel(selectedSession.createdAt) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Started {dateLabel(selectedSession.createdAt)}</span>
                      </>
                    )}
                    <Badge
                      variant={
                        selectedSession.status === 'active' ? 'success' : 'neutral'
                      }
                    >
                      {selectedSession.status}
                    </Badge>
                  </>
                ) : (
                  <span>{context.description}</span>
                )}
              </div>
            </div>
            {selectedSession && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label="Reset conversation"
                  title="Reset conversation"
                  disabled={busy}
                  onClick={() => setConfirmation('reset')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-500 hover:bg-ivory-100 hover:text-ink-800 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Delete conversation"
                  title="Delete conversation"
                  disabled={busy}
                  onClick={() => setConfirmation('delete')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-500 hover:bg-[#FBEFEF] hover:text-[#9A3338] disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
            {!selectedSession ? (
              <div className="flex h-full min-h-[400px] flex-col items-center justify-center px-4">
                <EmptyState
                  icon={<MessageSquarePlus className="h-5 w-5" />}
                  title="Start a research conversation"
                  description="Create a conversation for this audience. The backend will retrieve only material permitted for the selected context and purpose."
                  action={
                    <Button
                      onClick={createConversation}
                      loading={creating}
                      leftIcon={<MessageSquarePlus className="h-4 w-4" />}
                    >
                      New conversation
                    </Button>
                  }
                  className="w-full max-w-lg"
                />
              </div>
            ) : messagesState.loading ? (
              <MessageLoading />
            ) : messagesState.error ? (
              <ErrorState
                title="Could not load this conversation"
                description={messagesState.error}
                onRetry={retryMessages}
                className="my-8"
              />
            ) : messagesState.messages.length === 0 ? (
              <div className="flex h-full min-h-[350px] flex-col items-center justify-center px-4">
                <EmptyState
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title="Ask about the archive"
                  description="Responses, citations, and policy decisions come from the backend. No source material is retrieved directly by this page."
                  className="w-full max-w-lg"
                />
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                {messagesState.messages.map((message, index) => (
                  <AssistantMessage
                    key={message.id || `${message.role}-${message.createdAt}-${index}`}
                    message={message}
                    session={selectedSession}
                  />
                ))}
                {sending && (
                  <div
                    className="flex items-center gap-2 pl-11 text-[11px] text-ink-500"
                    role="status"
                  >
                    <span className="h-2 w-2 animate-pulse rounded-full bg-accent-600" />
                    Checking permitted archive evidence…
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {selectedSession && (
            <div className="border-t border-linen-border/80 bg-white p-3 sm:p-4">
              {composerError && (
                <p
                  role="alert"
                  className="mx-auto mb-2 max-w-3xl rounded-lg border border-[#E8CACA] bg-[#FBEFEF]/70 px-3 py-2 text-[10.5px] text-[#8F3237]"
                >
                  {composerError}
                </p>
              )}
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  sendMessage()
                }}
                className="mx-auto max-w-3xl"
              >
                <label htmlFor="assistant-message" className="sr-only">
                  Ask a question about the archive
                </label>
                <div className="flex items-end gap-2 rounded-xl border border-linen-strong bg-ivory-50/50 p-2 focus-within:border-accent-300 focus-within:ring-2 focus-within:ring-accent-100">
                  <textarea
                    id="assistant-message"
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    disabled={
                      busy ||
                      messagesState.loading ||
                      Boolean(messagesState.error) ||
                      selectedSession.status !== 'active'
                    }
                    rows={2}
                    maxLength={4000}
                    placeholder={
                      selectedSession.status === 'active'
                        ? 'Ask a question about museum sources…'
                        : 'This conversation is not active. Start a new one to ask a question.'
                    }
                    className="max-h-36 min-h-12 flex-1 resize-y bg-transparent px-2 py-2 text-xs leading-relaxed text-ink-900 outline-none placeholder:text-ink-400 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={
                      !input.trim() ||
                      busy ||
                      messagesState.loading ||
                      Boolean(messagesState.error) ||
                      selectedSession.status !== 'active'
                    }
                    loading={sending}
                    aria-label="Send message"
                    title="Send message"
                    className="mb-0.5"
                  >
                    {!sending && <Send className="h-4 w-4" />}
                  </Button>
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-2 px-1 text-[9px] text-ink-400">
                  <span>Enter to send · Shift + Enter for a new line</span>
                  <span>Backend permissions are applied to each request</span>
                </div>
              </form>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(confirmation)}
        onClose={() => setConfirmation(null)}
        onConfirm={confirmSessionAction}
        loading={sessionActionLoading}
        title={
          confirmation === 'reset'
            ? 'Reset this conversation?'
            : 'Delete this conversation?'
        }
        description={
          confirmation === 'reset'
            ? `All messages in “${activeTitle}” will be removed. The conversation remains available and can be used again.`
            : `“${activeTitle}” and its associated messages will be permanently deleted. This cannot be undone.`
        }
        confirmLabel={confirmation === 'reset' ? 'Reset conversation' : 'Delete conversation'}
        variant="danger"
      />
    </div>
  )
}
