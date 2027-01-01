import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Database,
  FilterX,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ScrollText,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { AuditEventDetails } from '../components/audit/AuditEventDetails'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SearchInput,
} from '../components/ui'
import {
  getAuditDecisionVariant,
  getAuditOutcome,
} from '../components/audit/auditUtils'
import { api } from '../services/api'

const AUDIT_FETCH_LIMIT = 200
const NO_DECISION_FILTER = '__no_decision__'

const formatLabel = (value = '') =>
  String(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())

const formatTimestamp = (value, options = {}) => {
  if (!value) return 'Time unavailable'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...options,
  }).format(date)
}

const sourceIdsFor = (log) =>
  [
    ...new Set(
      [log.sourceId, ...(Array.isArray(log.sourceIds) ? log.sourceIds : [])]
        .filter(Boolean)
        .map(String),
    ),
  ]

const flattenSearchValue = (value) => {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map(flattenSearchValue).join(' ')
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, child]) => `${key} ${flattenSearchValue(child)}`)
      .join(' ')
  }
  return String(value)
}

const searchableText = (log) =>
  [
    log.eventType,
    log.action,
    log.actor,
    log.audience,
    log.purpose,
    log.sourceId,
    ...(Array.isArray(log.sourceIds) ? log.sourceIds : []),
    log.cacheId,
    log.accessDecision,
    log.decisionReason,
    flattenSearchValue(log.metadata),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

const isConsentEvent = (log) => {
  const eventType = String(log.eventType || '').toUpperCase()
  return (
    eventType.includes('CONSENT') ||
    eventType === 'STAFF_RESEARCH_RETAINED'
  )
}

const isCacheEvent = (log) =>
  String(log.eventType || '').toUpperCase().startsWith('CACHE_')

const eventCategory = (log) => {
  const eventType = String(log.eventType || '').toUpperCase()
  if (eventType === 'CONSENT_ACCESS_CHECKED') return 'Permission checks'
  if (eventType.startsWith('RETRIEVAL_')) return 'Retrieval'
  if (eventType.startsWith('CACHE_')) return 'Cache'
  if (eventType.startsWith('CHAT') || eventType.includes('CHATBOT')) return 'Chatbot'
  if (isConsentEvent(log)) return 'Consent'
  if (
    ['ARCHIVE_SEEDED', 'SOURCE_CREATED', 'SOURCE_ACCESSED', 'LINEAGE_INSPECTED']
      .includes(eventType)
  ) {
    return 'Archive activity'
  }
  return 'Other'
}

const getEventVariant = (log) => {
  const decision = String(getAuditOutcome(log) || '').toUpperCase()
  const eventType = String(log.eventType || '').toUpperCase()
  if (
    decision === 'DENIED' ||
    eventType.includes('WITHDRAWN') ||
    eventType.includes('REJECTED') ||
    eventType.includes('DENIED')
  ) {
    return 'danger'
  }
  if (
    decision === 'INVALIDATED' ||
    decision === 'EXPIRED' ||
    eventType.includes('INVALIDATED') ||
    eventType.includes('EXPIRED')
  ) {
    return 'warning'
  }
  if (
    decision === 'ALLOWED' ||
    eventType.includes('RETAINED') ||
    eventType.includes('INITIALIZED') ||
    eventType.includes('HIT') ||
    eventType.includes('CREATED') ||
    eventType === 'ARCHIVE_SEEDED' ||
    eventType === 'SOURCE_ACCESSED'
  ) {
    return 'success'
  }
  return 'primary'
}

function AuditMetric({ icon: Icon, label, value, tone = 'default' }) {
  const tones = {
    default: 'bg-ivory-50/80 text-ink-700 border-linen-border',
    success: 'bg-sage-50/70 text-sage-700 border-sage-200',
    warning: 'bg-[#FBF4E8] text-[#8A5A19] border-[#EBD7B7]',
    danger: 'bg-[#FBEFEF] text-[#9A3338] border-[#E8CACA]',
    accent: 'bg-accent-50 text-accent-700 border-accent-200',
  }
  return (
    <Card className="p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-ink-500">
          {label}
        </span>
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${tones[tone]}`}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="mt-2 font-serif text-2xl font-medium leading-none text-ink-950">
        {value}
      </div>
      <p className="mt-1.5 text-[9px] text-ink-400">In fetched events</p>
    </Card>
  )
}

function MetricSkeleton() {
  return (
    <Card className="space-y-3 p-4" aria-hidden="true">
      <div className="h-3 w-2/3 animate-pulse rounded bg-ivory-200" />
      <div className="h-7 w-1/3 animate-pulse rounded bg-ivory-200" />
      <div className="h-2.5 w-1/2 animate-pulse rounded bg-ivory-200" />
    </Card>
  )
}

function GovernanceBreakdown({ logs }) {
  const categories = useMemo(() => {
    const counts = new Map()
    for (const log of logs) {
      const category = eventCategory(log)
      counts.set(category, (counts.get(category) || 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [logs])

  const maxCount = Math.max(0, ...categories.map(([, count]) => count))

  return (
    <Card className="mb-5 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-medium text-ink-950">
            Governance activity
          </h2>
          <p className="mt-1 text-[10px] leading-relaxed text-ink-500">
            Grouped from event types in the fetched records; categories only
            appear when represented in this set.
          </p>
        </div>
        <Badge variant="neutral">
          {logs.length} {logs.length === 1 ? 'event' : 'events'} analyzed
        </Badge>
      </div>

      {categories.length === 0 ? (
        <p className="rounded-lg border border-dashed border-linen-strong bg-ivory-50/60 px-3 py-5 text-center text-xs text-ink-500">
          No event categories are available in the fetched records.
        </p>
      ) : (
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(([category, count]) => (
            <div key={category} className="min-w-0">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
                <span className="truncate font-medium text-ink-700">{category}</span>
                <span className="shrink-0 tabular-nums text-ink-500">{count}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-ivory-200">
                <div
                  className="h-full rounded-full bg-accent-600 transition-[width]"
                  style={{ width: `${(count / maxCount) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

function SourceReferences({ log, compact = false }) {
  const sourceIds = sourceIdsFor(log)
  if (sourceIds.length === 0) {
    return <span className="text-[10px] text-ink-400">No source reference</span>
  }

  const visibleIds = compact ? sourceIds.slice(0, 1) : sourceIds
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      {visibleIds.map((sourceId) => (
        <Link
          key={sourceId}
          to={`/archive/source/${encodeURIComponent(sourceId)}`}
          title={`Open archive record ${sourceId}`}
          className="max-w-full truncate font-mono text-[10px] text-accent-700 underline decoration-accent-200 underline-offset-2 hover:text-accent-900"
        >
          {sourceId}
        </Link>
      ))}
      {compact && sourceIds.length > 1 && (
        <span className="text-[9px] text-ink-400">
          +{sourceIds.length - 1} more source{sourceIds.length === 2 ? '' : 's'}
        </span>
      )}
    </div>
  )
}

function AuditEventRow({ log, onOpen, index }) {
  const formattedDate = formatTimestamp(log.timestamp)
  const outcome = getAuditOutcome(log)
  return (
    <tr className="border-b border-linen-border/70 last:border-0 hover:bg-ivory-50/60">
      <td className="whitespace-nowrap px-4 py-3 align-top text-[10.5px] text-ink-600">
        <time dateTime={log.timestamp || undefined} title={formattedDate}>
          {formattedDate}
        </time>
      </td>
      <td className="min-w-[220px] px-4 py-3 align-top">
        <button
          type="button"
          onClick={() => log.id && onOpen(log)}
          disabled={!log.id}
          aria-label={`View details for ${formatLabel(log.eventType || 'audit event')} ${index + 1}`}
          className="block max-w-[360px] text-left disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Badge variant={getEventVariant(log)}>
            {formatLabel(log.eventType || 'Unknown event')}
          </Badge>
          <span className="mt-1.5 block truncate text-[11px] font-medium text-ink-800 hover:text-accent-700">
            {log.action || 'Action not recorded'}
          </span>
        </button>
      </td>
      <td className="max-w-[140px] truncate px-4 py-3 align-top text-[10.5px] text-ink-600">
        {log.actor || 'Not recorded'}
      </td>
      <td className="whitespace-nowrap px-4 py-3 align-top text-[10px] text-ink-600">
        {log.audience || 'Not recorded'}
      </td>
      <td className="max-w-[200px] px-4 py-3 align-top">
        <SourceReferences log={log} compact />
        {log.cacheId && (
          <span
            className="mt-1 block max-w-[180px] truncate font-mono text-[9px] text-ink-400"
            title={`Cache ${log.cacheId}`}
          >
            Cache {log.cacheId}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3 align-top">
        {outcome ? (
          <Badge variant={getAuditDecisionVariant(outcome)}>
            {formatLabel(outcome)}
          </Badge>
        ) : (
          <span className="text-[10px] text-ink-400">—</span>
        )}
      </td>
    </tr>
  )
}

function AuditEventCard({ log, onOpen, index }) {
  const outcome = getAuditOutcome(log)
  return (
    <article className="rounded-xl border border-linen-border bg-white p-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Badge variant={getEventVariant(log)}>
            {formatLabel(log.eventType || 'Unknown event')}
          </Badge>
          <time
            dateTime={log.timestamp || undefined}
            className="mt-1.5 block text-[10px] text-ink-500"
          >
            {formatTimestamp(log.timestamp)}
          </time>
        </div>
        {outcome && (
          <Badge variant={getAuditDecisionVariant(outcome)}>
            {formatLabel(outcome)}
          </Badge>
        )}
      </div>
      <p className="mt-3 break-words text-xs font-medium leading-relaxed text-ink-900">
        {log.action || 'Action not recorded'}
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-linen-border/70 pt-3 text-[10px]">
        <div className="min-w-0">
          <dt className="text-ink-400">Actor</dt>
          <dd className="mt-0.5 truncate text-ink-700">{log.actor || 'Not recorded'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-ink-400">Audience</dt>
          <dd className="mt-0.5 truncate text-ink-700">{log.audience || 'Not recorded'}</dd>
        </div>
        <div className="col-span-2 min-w-0">
          <dt className="mb-0.5 text-ink-400">Source reference</dt>
          <dd><SourceReferences log={log} compact /></dd>
        </div>
      </dl>
      <Button
        variant="secondary"
        size="sm"
        disabled={!log.id}
        onClick={() => log.id && onOpen(log)}
        className="mt-3 w-full"
      >
        View event details
      </Button>
      <span className="sr-only">Event {index + 1}</span>
    </article>
  )
}

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="min-w-0">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={onChange}
        aria-label={label}
        className="h-9 w-full min-w-0 rounded-lg border border-linen-border bg-white px-2.5 text-[10.5px] text-ink-700 outline-none hover:border-linen-strong focus:border-accent-500 focus:ring-2 focus:ring-accent-100 sm:text-xs"
      >
        {children}
      </select>
    </label>
  )
}

function TableSkeleton() {
  return (
    <div className="space-y-3 p-4" role="status" aria-label="Loading audit events">
      {[0, 1, 2, 3, 4].map((item) => (
        <div key={item} className="flex gap-4 border-b border-linen-border/50 pb-3">
          <div className="h-4 w-28 animate-pulse rounded bg-ivory-200" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-ivory-200" />
          <div className="h-4 w-20 animate-pulse rounded bg-ivory-200" />
          <div className="h-4 w-16 animate-pulse rounded bg-ivory-200" />
        </div>
      ))}
    </div>
  )
}

export function AuditLogsPage() {
  const [listState, setListState] = useState({
    loading: true,
    logs: [],
    error: null,
  })
  const [refreshRevision, setRefreshRevision] = useState(0)
  const [search, setSearch] = useState('')
  const [eventTypeFilter, setEventTypeFilter] = useState('')
  const [audienceFilter, setAudienceFilter] = useState('')
  const [decisionFilter, setDecisionFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortDirection, setSortDirection] = useState('desc')
  const [selectedEvent, setSelectedEvent] = useState(null)

  useEffect(() => {
    let active = true
    api
      .getAuditLogs(AUDIT_FETCH_LIMIT)
      .then((response) => {
        if (!Array.isArray(response?.logs)) {
          throw new Error('The audit API returned an unexpected event list.')
        }
        if (active) {
          setListState({ loading: false, logs: response.logs, error: null })
        }
      })
      .catch((error) => {
        if (active) {
          setListState((previous) => ({
            ...previous,
            loading: false,
            error: error?.message || 'Could not load audit events.',
          }))
        }
      })
    return () => {
      active = false
    }
  }, [refreshRevision])

  const refresh = () => {
    setListState((previous) => ({ ...previous, loading: true, error: null }))
    setRefreshRevision((revision) => revision + 1)
  }

  const clearFilters = () => {
    setSearch('')
    setEventTypeFilter('')
    setAudienceFilter('')
    setDecisionFilter('')
    setDateFrom('')
    setDateTo('')
    setSortDirection('desc')
  }

  const filteredLogs = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    const start = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null
    const end = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null

    return [...listState.logs]
      .filter((log) => {
        if (normalizedSearch && !searchableText(log).includes(normalizedSearch)) {
          return false
        }
        if (eventTypeFilter && log.eventType !== eventTypeFilter) return false
        if (audienceFilter && log.audience !== audienceFilter) return false
        const outcome = getAuditOutcome(log)
        if (decisionFilter === NO_DECISION_FILTER && outcome) return false
        if (
          decisionFilter &&
          decisionFilter !== NO_DECISION_FILTER &&
          outcome !== decisionFilter
        ) {
          return false
        }
        if (start !== null || end !== null) {
          const timestamp = new Date(log.timestamp).getTime()
          if (!Number.isFinite(timestamp)) return false
          if (start !== null && timestamp < start) return false
          if (end !== null && timestamp > end) return false
        }
        return true
      })
      .sort((left, right) => {
        const leftTime = new Date(left.timestamp).getTime()
        const rightTime = new Date(right.timestamp).getTime()
        const validLeft = Number.isFinite(leftTime) ? leftTime : null
        const validRight = Number.isFinite(rightTime) ? rightTime : null
        if (validLeft === null && validRight === null) return 0
        if (validLeft === null) return 1
        if (validRight === null) return -1
        return sortDirection === 'asc'
          ? validLeft - validRight
          : validRight - validLeft
      })
  }, [
    audienceFilter,
    dateFrom,
    dateTo,
    decisionFilter,
    eventTypeFilter,
    listState.logs,
    search,
    sortDirection,
  ])

  const eventTypes = useMemo(
    () => [...new Set(listState.logs.map((log) => log.eventType).filter(Boolean))].sort(),
    [listState.logs],
  )
  const audiences = useMemo(
    () => [...new Set(listState.logs.map((log) => log.audience).filter(Boolean))].sort(),
    [listState.logs],
  )
  const decisions = useMemo(
    () =>
      [...new Set(listState.logs.map(getAuditOutcome).filter(Boolean))].sort(),
    [listState.logs],
  )

  const logs = listState.logs
  const consentCount = logs.filter(isConsentEvent).length
  const cacheCount = logs.filter(isCacheEvent).length
  const allowedCount = logs.filter((log) => getAuditOutcome(log) === 'ALLOWED').length
  const deniedCount = logs.filter((log) => getAuditOutcome(log) === 'DENIED').length
  const hasActiveFilters = Boolean(
    search ||
      eventTypeFilter ||
      audienceFilter ||
      decisionFilter ||
      dateFrom ||
      dateTo
  )

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Monitor archive activity, consent changes, permission decisions and system governance events."
        badge={<Badge variant="primary">Read only</Badge>}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={refresh}
            disabled={listState.loading}
            leftIcon={
              <RefreshCw
                className={`h-3.5 w-3.5 ${listState.loading ? 'animate-spin' : ''}`}
              />
            }
          >
            Refresh events
          </Button>
        }
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-accent-200 bg-accent-50/50 px-3.5 py-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-700" />
        <p className="text-[10.5px] leading-relaxed text-ink-600">
          This view is read-only. Counts, filters and the breakdown below apply
          only to the events fetched from the API, not necessarily every stored
          audit record.
        </p>
      </div>

      {listState.loading ? (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((item) => <MetricSkeleton key={item} />)}
        </div>
      ) : listState.error && logs.length === 0 ? (
        <ErrorState
          title="Audit events unavailable"
          description={listState.error}
          onRetry={refresh}
          className="mb-5"
        />
      ) : (
        <>
          {listState.error && (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8CACA] bg-[#FBEFEF]/70 px-3 py-2.5 text-[10.5px] text-[#8F3237]"
            >
              <span>Refresh failed. Showing the previously fetched events. {listState.error}</span>
              <Button variant="secondary" size="sm" onClick={refresh}>
                Retry
              </Button>
            </div>
          )}
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <AuditMetric icon={ScrollText} label="Fetched events" value={logs.length} tone="accent" />
            <AuditMetric icon={CheckCircle2} label="Allowed decisions" value={allowedCount} tone="success" />
            <AuditMetric icon={ShieldAlert} label="Blocked decisions" value={deniedCount} tone="danger" />
            <AuditMetric icon={Activity} label="Consent events" value={consentCount} tone="warning" />
            <AuditMetric icon={Database} label="Cache events" value={cacheCount} tone="default" />
          </div>

          <GovernanceBreakdown logs={logs} />

          <Card className="overflow-hidden">
            <div className="border-b border-linen-border/80 px-4 py-4 sm:px-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-medium text-ink-950">
                    Event timeline
                  </h2>
                  <p className="mt-1 text-[10px] text-ink-500">
                    {filteredLogs.length} matching of {logs.length} fetched
                    {logs.length === AUDIT_FETCH_LIMIT ? ' · endpoint limit reached' : ''}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSortDirection((direction) => direction === 'desc' ? 'asc' : 'desc')}
                  aria-label={`Sort by timestamp, currently ${sortDirection === 'desc' ? 'newest first' : 'oldest first'}`}
                  leftIcon={sortDirection === 'desc' ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />}
                >
                  {sortDirection === 'desc' ? 'Newest first' : 'Oldest first'}
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-6">
                <SearchInput
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onClear={() => setSearch('')}
                  placeholder="Search events, actors, IDs…"
                  aria-label="Search audit events"
                  containerClassName="sm:col-span-2 xl:col-span-2"
                />
                <FilterSelect
                  label="Filter by event type"
                  value={eventTypeFilter}
                  onChange={(event) => setEventTypeFilter(event.target.value)}
                >
                  <option value="">All event types</option>
                  {eventTypes.map((eventType) => (
                    <option key={eventType} value={eventType}>{formatLabel(eventType)}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Filter by audience"
                  value={audienceFilter}
                  onChange={(event) => setAudienceFilter(event.target.value)}
                >
                  <option value="">All audiences</option>
                  {audiences.map((audience) => (
                    <option key={audience} value={audience}>{formatLabel(audience)}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Filter by decision"
                  value={decisionFilter}
                  onChange={(event) => setDecisionFilter(event.target.value)}
                >
                  <option value="">All outcomes</option>
                  {decisions.map((decision) => (
                    <option key={decision} value={decision}>{formatLabel(decision)}</option>
                  ))}
                  {logs.some((log) => !getAuditOutcome(log)) && (
                    <option value={NO_DECISION_FILTER}>No decision recorded</option>
                  )}
                </FilterSelect>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters && sortDirection === 'desc'}
                  leftIcon={<FilterX className="h-3.5 w-3.5" />}
                >
                  Clear filters
                </Button>
                <label className="text-[9.5px] font-medium text-ink-500 sm:col-span-1">
                  From
                  <input
                    type="date"
                    value={dateFrom}
                    max={dateTo || undefined}
                    onChange={(event) => setDateFrom(event.target.value)}
                    aria-label="Filter from date"
                    className="mt-1 h-9 w-full rounded-lg border border-linen-border bg-white px-2 text-[10px] text-ink-700 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-100"
                  />
                </label>
                <label className="text-[9.5px] font-medium text-ink-500 sm:col-span-1">
                  To
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(event) => setDateTo(event.target.value)}
                    aria-label="Filter to date"
                    className="mt-1 h-9 w-full rounded-lg border border-linen-border bg-white px-2 text-[10px] text-ink-700 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-100"
                  />
                </label>
              </div>
            </div>

            {listState.loading ? (
              <TableSkeleton />
            ) : logs.length === 0 ? (
              <EmptyState
                icon={<ScrollText className="h-5 w-5" />}
                title="No audit events returned"
                description="The audit endpoint did not return any stored event records."
                className="m-4"
              />
            ) : filteredLogs.length === 0 ? (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="No events match these filters"
                description="Try a different search or clear the current filters."
                action={
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
                className="m-4"
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[920px] border-collapse text-left">
                    <caption className="sr-only">
                      Audit events returned by the backend, sorted by timestamp
                    </caption>
                    <thead>
                      <tr className="bg-ivory-50/70 text-[9px] font-semibold uppercase tracking-wide text-ink-500">
                        <th scope="col" className="px-4 py-2.5">Timestamp</th>
                        <th scope="col" className="px-4 py-2.5">Event / action</th>
                        <th scope="col" className="px-4 py-2.5">Actor</th>
                        <th scope="col" className="px-4 py-2.5">Audience</th>
                        <th scope="col" className="px-4 py-2.5">Source / entity</th>
                        <th scope="col" className="px-4 py-2.5">Outcome</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.map((log, index) => (
                        <AuditEventRow
                          key={log.id || `${log.eventType || 'event'}-${index}`}
                          log={log}
                          index={index}
                          onOpen={setSelectedEvent}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-2.5 p-3 md:hidden">
                  {filteredLogs.map((log, index) => (
                    <AuditEventCard
                      key={log.id || `${log.eventType || 'event'}-${index}`}
                      log={log}
                      index={index}
                      onOpen={setSelectedEvent}
                    />
                  ))}
                </div>
              </>
            )}

            <div className="flex flex-col gap-1.5 border-t border-linen-border/70 bg-ivory-50/60 px-4 py-3 text-[9.5px] leading-relaxed text-ink-500 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span>
                Search, filters and metrics apply to the {logs.length} records loaded here.
              </span>
              <span>
                API limit: {AUDIT_FETCH_LIMIT} recent records; no total count or pagination is provided.
              </span>
            </div>
          </Card>
        </>
      )}

      {selectedEvent?.id && (
        <AuditEventDetails
          eventId={selectedEvent.id}
          preview={selectedEvent}
          onClose={() => setSelectedEvent(null)}
        />
      )}
    </div>
  )
}
