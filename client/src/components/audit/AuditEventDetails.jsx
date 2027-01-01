import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { Badge, Button, ErrorState, LoadingState } from '../ui'
import {
  getAuditDecisionVariant,
  getAuditOutcome,
} from './auditUtils'
import { api } from '../../services/api'

const formatLabel = (value = '') =>
  String(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

const formatTimestamp = (value) => {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Timestamp unavailable'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

function SourceLinks({ log }) {
  const sourceIds = [
    ...new Set(
      [log.sourceId, ...(Array.isArray(log.sourceIds) ? log.sourceIds : [])]
        .filter(Boolean)
        .map(String),
    ),
  ]

  if (sourceIds.length === 0) return <span className="text-ink-400">Not recorded</span>

  return (
    <ul className="space-y-1.5">
      {sourceIds.map((sourceId) => (
        <li key={sourceId}>
          <Link
            to={`/archive/source/${encodeURIComponent(sourceId)}`}
            className="break-all font-mono text-[11px] text-accent-700 underline decoration-accent-200 underline-offset-2 hover:text-accent-900"
          >
            {sourceId}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function MetadataValue({ value, depth = 0 }) {
  if (value === null || value === undefined) {
    return <span className="text-ink-400">Not recorded</span>
  }
  if (typeof value === 'boolean') {
    return <span className="font-medium text-ink-700">{value ? 'Yes' : 'No'}</span>
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return (
      <span className="break-words text-ink-700">
        {String(value) || '—'}
      </span>
    )
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-ink-400">None</span>
    return (
      <ul className="space-y-1.5">
        {value.map((item, index) => (
          <li
            key={`${depth}-${index}`}
            className="border-l border-linen-border pl-2.5"
          >
            <MetadataValue value={item} depth={depth + 1} />
          </li>
        ))}
      </ul>
    )
  }

  const entries = Object.entries(value)
  if (entries.length === 0) return <span className="text-ink-400">No details</span>
  if (depth >= 5) {
    return <span className="text-ink-400">Further nested details omitted</span>
  }

  return (
    <dl className="space-y-2">
      {entries.map(([key, child]) => (
        <div
          key={key}
          className="grid gap-1 sm:grid-cols-[minmax(120px,0.7fr)_minmax(0,1.3fr)] sm:gap-3"
        >
          <dt className="break-words text-[10px] font-medium text-ink-500">
            {formatLabel(key)}
          </dt>
          <dd className="min-w-0 text-[11px]">
            <MetadataValue value={child} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

function DetailField({ label, children }) {
  return (
    <div className="grid gap-1 border-b border-linen-border/60 py-3 last:border-0 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">
        {label}
      </dt>
      <dd className="min-w-0 text-xs text-ink-800">{children}</dd>
    </div>
  )
}

function AuditProperties({ log }) {
  const outcome = getAuditOutcome(log)
  return (
    <dl>
      <DetailField label="Audit event ID">
        <span className="break-all font-mono text-[10px]">{log.id || 'Not recorded'}</span>
      </DetailField>
      <DetailField label="Event type">
        <Badge variant="primary">{formatLabel(log.eventType || '') || 'Not recorded'}</Badge>
      </DetailField>
      <DetailField label="Action">
        <span className="break-words leading-relaxed">{log.action || 'Not recorded'}</span>
      </DetailField>
      <DetailField label="Timestamp">
        <time dateTime={log.timestamp || undefined}>
          {formatTimestamp(log.timestamp)}
        </time>
      </DetailField>
      <DetailField label="Actor">{log.actor || 'Not recorded'}</DetailField>
      <DetailField label="Audience">{log.audience || 'Not recorded'}</DetailField>
      <DetailField label="Purpose">{log.purpose || 'Not recorded'}</DetailField>
      <DetailField label="Source reference">
        <SourceLinks log={log} />
      </DetailField>
      <DetailField label="Cache reference">
        {log.cacheId ? (
          <span className="break-all font-mono text-[10px]">{log.cacheId}</span>
        ) : (
          <span className="text-ink-400">Not recorded</span>
        )}
      </DetailField>
      <DetailField label="Decision / outcome">
        {outcome ? (
          <Badge variant={getAuditDecisionVariant(outcome)}>
            {formatLabel(outcome)}
          </Badge>
        ) : (
          <span className="text-ink-400">Not recorded</span>
        )}
      </DetailField>
      <DetailField label="Decision explanation">
        <span className="break-words leading-relaxed">
          {log.decisionReason || log.metadata?.decisionExplanation || 'Not recorded'}
        </span>
      </DetailField>
      <DetailField label="Metadata">
        {log.metadata && Object.keys(log.metadata).length > 0 ? (
          <MetadataValue value={log.metadata} />
        ) : (
          <span className="text-ink-400">No metadata recorded</span>
        )}
      </DetailField>
    </dl>
  )
}

export function AuditEventDetails({ eventId, preview, onClose }) {
  const closeButtonRef = useRef(null)
  const dialogRef = useRef(null)
  const [detailState, setDetailState] = useState({
    loading: true,
    log: null,
    error: null,
  })
  const [retryRevision, setRetryRevision] = useState(0)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previouslyFocused = document.activeElement
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }

      if (event.key !== 'Tab') return
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || [],
      ).filter((element) => element.getClientRects().length > 0)
      if (focusable.length === 0) {
        event.preventDefault()
        dialogRef.current?.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const activeElement = document.activeElement
      if (event.shiftKey && (activeElement === first || !dialogRef.current?.contains(activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    closeButtonRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus?.()
    }
  }, [onClose])

  useEffect(() => {
    let active = true
    api
      .getAuditLogById(eventId)
      .then((response) => {
        if (!response?.log) {
          throw new Error('The audit API returned no event details.')
        }
        if (active) {
          setDetailState({ loading: false, log: response.log, error: null })
        }
      })
      .catch((error) => {
        if (active) {
          setDetailState({
            loading: false,
            log: null,
            error: error?.message || 'Could not load this audit event.',
          })
        }
      })

    return () => {
      active = false
    }
  }, [eventId, retryRevision])

  const retry = () => {
    setDetailState({ loading: true, log: null, error: null })
    setRetryRevision((revision) => revision + 1)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="absolute inset-0 bg-ink-950/35 backdrop-blur-[2px]" aria-hidden="true" />
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="audit-event-dialog-title"
        aria-describedby="audit-event-dialog-description"
        style={{ maxHeight: 'calc(100vh - 1rem)' }}
        className="relative flex max-h-[calc(100vh_-_1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-linen-border bg-white shadow-[0_18px_48px_rgba(28,25,23,0.14)]"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-linen-border/80 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="audit-event-dialog-title"
              className="font-serif text-xl font-medium tracking-[-0.01em] text-ink-950"
            >
              Audit event details
            </h2>
            <p
              id="audit-event-dialog-description"
              className="mt-1 truncate text-xs text-ink-500"
            >
              {preview?.eventType ? formatLabel(preview.eventType) : eventId}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="shrink-0 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ivory-100 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {detailState.loading ? (
            <LoadingState
              title="Loading event details"
              description="Fetching the audit record from the backend."
              className="py-10"
            />
          ) : detailState.error ? (
            <div className="space-y-4">
              <ErrorState
                title="Detailed record unavailable"
                description={detailState.error}
                onRetry={retry}
                className="py-8"
              />
              {preview && (
                <section className="rounded-lg border border-linen-border bg-ivory-50/60 p-4">
                  <h3 className="mb-2 font-serif text-sm font-medium text-ink-900">
                    Information available from the event list
                  </h3>
                  <AuditProperties log={preview} />
                </section>
              )}
            </div>
          ) : (
            <AuditProperties log={detailState.log} />
          )}
        </div>
        <footer className="flex shrink-0 justify-end border-t border-linen-border/80 bg-ivory-50/70 px-4 py-3 sm:px-6">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close details
          </Button>
        </footer>
      </section>
    </div>
  )
}
