import { useId, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Clock3,
  LockKeyhole,
  UserRound,
  XCircle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../ui'

const formatDateTime = (value) => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

const formatLabel = (value = '') =>
  value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

const getDecisionVariant = (decision) => {
  if (decision === 'ALLOWED') return 'success'
  if (decision === 'PARTIAL') return 'warning'
  if (decision === 'DENIED' || decision === 'SUPPRESSED') return 'danger'
  return 'neutral'
}

function PolicyTrace({ message, session }) {
  const [open, setOpen] = useState(false)
  const contentId = useId()
  const metadata = message.metadata || {}
  const consentSnapshot = message.consentSnapshot || {}
  const sourcesWithVersions = Object.entries(consentSnapshot)

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-linen-border/80 bg-white">
      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex w-full items-center justify-between gap-3 bg-ivory-50/70 px-3 py-2.5 text-left hover:bg-ivory-100/70"
      >
        <span className="inline-flex items-center gap-2 text-[11px] font-medium text-ink-700">
          <LockKeyhole className="h-3.5 w-3.5 text-ink-500" />
          Internal Policy Trace
          {message.accessDecision && (
            <Badge variant={getDecisionVariant(message.accessDecision)}>
              {message.accessDecision}
            </Badge>
          )}
        </span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 text-ink-400" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-ink-400" />
        )}
      </button>

      {open && (
        <div
          id={contentId}
          className="space-y-3 border-t border-linen-border/70 p-3.5"
        >
          <dl className="grid grid-cols-1 gap-2 text-[10.5px] sm:grid-cols-3">
            <div>
              <dt className="text-ink-400">Audience</dt>
              <dd className="mt-0.5 font-medium text-ink-800">
                {session.audience}
              </dd>
            </div>
            <div>
              <dt className="text-ink-400">Requested purpose</dt>
              <dd className="mt-0.5 font-medium text-ink-800">
                {formatLabel(metadata.purposeUsed || session.purpose)}
              </dd>
            </div>
            <div>
              <dt className="text-ink-400">Requesting role</dt>
              <dd className="mt-0.5 font-medium text-ink-800">
                {session.requestingRole}
              </dd>
            </div>
          </dl>

          {message.decisionReason && (
            <div className="rounded-lg border border-linen-border/70 bg-ivory-50/70 p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-ink-500">
                <CircleHelp className="h-3 w-3" />
                Backend explanation
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-700">
                {message.decisionReason}
              </p>
            </div>
          )}

          {Number(metadata.restrictedSourceCount) > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-[#EBD7B7] bg-[#FBF4E8]/60 p-3">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5A19]" />
              <div className="text-[11px] leading-relaxed text-[#765017]">
                {metadata.restrictedSourceCount} restricted source
                {metadata.restrictedSourceCount === 1 ? ' was' : 's were'} excluded
                from this response according to the stored backend decision.
              </div>
            </div>
          )}

          {sourcesWithVersions.length > 0 && (
            <div>
              <h4 className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">
                Consent versions for cited sources
              </h4>
              <ul className="mt-1.5 space-y-1">
                {sourcesWithVersions.map(([sourceId, version]) => (
                  <li
                    key={sourceId}
                    className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]"
                  >
                    <span className="break-all font-mono text-ink-600">
                      {sourceId}
                    </span>
                    <span className="text-ink-500">
                      {version == null
                        ? 'No individual consent version'
                        : `Consent v${version}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {metadata.generationMode && (
            <div className="flex flex-wrap items-center gap-2 border-t border-linen-border/70 pt-2.5 text-[10px] text-ink-500">
              <span>
                Response mode: {formatLabel(metadata.generationMode)}
              </span>
              {metadata.provider && <span>· Provider: {metadata.provider}</span>}
              {metadata.cacheHit && <span>· Validated cache hit</span>}
              {metadata.fallbackReason && (
                <span className="basis-full leading-relaxed">
                  {metadata.fallbackReason}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function SourceCitations({ references }) {
  if (!references?.length) return null
  return (
    <section className="mt-3 border-t border-linen-border/70 pt-3">
      <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
        Evidence cited by backend
      </h4>
      <ul className="space-y-2">
        {references.map((reference) => (
          <li
            key={reference.sourceId}
            className="rounded-lg border border-linen-border/70 bg-white p-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <Link
                to={`/archive/source/${encodeURIComponent(reference.sourceId)}`}
                className="min-w-0 text-xs font-medium text-accent-700 hover:text-accent-800"
              >
                {reference.sourceTitle}
              </Link>
              <Badge
                variant={
                  reference.classification === 'independent_public_source'
                    ? 'success'
                    : 'default'
                }
              >
                {formatLabel(reference.classification || 'source')}
              </Badge>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-[9.5px] text-ink-500">
              {reference.sourceType && (
                <span>{formatLabel(reference.sourceType)}</span>
              )}
              {reference.slug && (
                <span className="font-mono">{reference.slug}</span>
              )}
              <span className="font-mono">{reference.archiveId || reference.sourceId}</span>
              {reference.owner && <span>Contributor: {reference.owner}</span>}
              {reference.consentVersion != null && (
                <span>Consent v{reference.consentVersion}</span>
              )}
            </div>
            {reference.evidenceSummary && (
              <p className="mt-2 text-[10.5px] leading-relaxed text-ink-700">
                {reference.evidenceSummary}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function AssistantMessage({ message, session }) {
  const isUser = message.role === 'user'
  const createdAt = formatDateTime(message.createdAt)

  return (
    <article
      className={`flex gap-2.5 sm:gap-3 ${
        isUser ? 'flex-row-reverse' : 'flex-row'
      }`}
      aria-label={isUser ? 'Your message' : 'Assistant response'}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
          isUser
            ? 'border-accent-200 bg-accent-50 text-accent-700'
            : message.suppressed
              ? 'border-[#E8CACA] bg-[#FBEFEF] text-[#9A3338]'
              : 'border-sage-200 bg-sage-50 text-sage-700'
        }`}
        aria-hidden="true"
      >
        {isUser ? (
          <UserRound className="h-4 w-4" />
        ) : message.suppressed ? (
          <LockKeyhole className="h-4 w-4" />
        ) : (
          <CheckCircle2 className="h-4 w-4" />
        )}
      </span>

      <div className={`min-w-0 max-w-[88%] ${isUser ? 'text-right' : ''}`}>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          {!isUser && <span className="text-[11px] font-semibold text-ink-700">SourceGuard</span>}
          {isUser && <span className="ml-auto text-[11px] font-semibold text-ink-700">You</span>}
          {createdAt && (
            <time
              className="inline-flex items-center gap-1 text-[9.5px] text-ink-400"
              dateTime={message.createdAt}
            >
              <Clock3 className="h-3 w-3" />
              {createdAt}
            </time>
          )}
        </div>

        <div
          className={`inline-block whitespace-pre-wrap break-words rounded-2xl px-3.5 py-3 text-left text-[13px] leading-relaxed shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:px-4 ${
            isUser
              ? 'rounded-tr-md border border-accent-200 bg-accent-50 text-ink-900'
              : message.suppressed
                ? 'rounded-tl-md border border-[#E8CACA] bg-[#FBEFEF]/70 text-[#7F2F34]'
                : 'rounded-tl-md border border-linen-border bg-white text-ink-900'
          }`}
        >
          {message.suppressed && (
            <span className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#9A3338]">
              <LockKeyhole className="h-3 w-3" />
              Historical response suppressed
            </span>
          )}
          {message.content}
        </div>

        {!isUser && !message.suppressed && (
          <>
            <SourceCitations references={message.sourceReferences} />
            <PolicyTrace message={message} session={session} />
          </>
        )}

        {!isUser && message.suppressed && message.decisionReason && (
          <p className="mt-1 text-[10px] leading-relaxed text-[#9A3338]">
            {message.decisionReason}
          </p>
        )}

        {!isUser &&
          !message.suppressed &&
          message.accessDecision === 'DENIED' && (
            <p className="mt-2 flex items-center gap-1 text-[10px] text-[#9A3338]">
              <XCircle className="h-3 w-3" />
              No source references were permitted for this response.
            </p>
          )}
      </div>
    </article>
  )
}
