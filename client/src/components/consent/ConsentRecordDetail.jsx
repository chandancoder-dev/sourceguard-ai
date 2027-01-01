import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  History,
  LockKeyhole,
  XCircle,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../ui'

const PERMISSIONS = [
  {
    key: 'publicUse',
    label: 'Public use',
    explanation: 'Whether this source may be used in public-facing material.',
  },
  {
    key: 'staffResearchUse',
    label: 'Staff research',
    explanation: 'Whether authorized staff may use this source for research.',
  },
  {
    key: 'publicTranslation',
    label: 'Public translation',
    explanation: 'Whether this source may be translated for public output.',
  },
]

const formatLabel = (value = '') =>
  value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const permissionValue = (consent, key) =>
  consent?.permissions?.[key] ?? consent?.[key] ?? null

const getStatusVariant = (status) => {
  if (status === 'active') return 'success'
  if (status === 'partially_withdrawn') return 'warning'
  if (status === 'withdrawn') return 'danger'
  return 'neutral'
}

function PermissionValue({ value }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sage-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Permitted
      </span>
    )
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9A3338]">
        <XCircle className="h-3.5 w-3.5" />
        Not permitted
      </span>
    )
  }
  return <span className="text-[11px] text-ink-400">Not provided</span>
}

function PermissionList({ consent, compact = false }) {
  return (
    <div className="space-y-2">
      {PERMISSIONS.map((permission) => (
        <div
          key={permission.key}
          className="flex items-start justify-between gap-3 rounded-lg border border-linen-border/70 bg-ivory-50/70 px-3 py-2.5"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-ink-800">
              {permission.label}
            </div>
            {!compact && (
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-500">
                {permission.explanation}
              </p>
            )}
          </div>
          <PermissionValue value={permissionValue(consent, permission.key)} />
        </div>
      ))}
    </div>
  )
}

const describeChange = (current, previous, key) => {
  const previousValue = permissionValue(previous, key)
  const currentValue = permissionValue(current, key)
  if (previousValue === currentValue) return null
  const label = PERMISSIONS.find((permission) => permission.key === key)?.label
  const describe = (value) =>
    value === true ? 'permitted' : value === false ? 'not permitted' : 'not provided'
  return `${label}: ${describe(previousValue)} → ${describe(currentValue)}`
}

function ConsentHistoryTimeline({ history }) {
  const chronological = [...history].sort(
    (a, b) => a.consentVersion - b.consentVersion,
  )

  return (
    <ol className="space-y-0">
      {chronological.map((consent, index) => {
        const previous = chronological[index - 1]
        const changes = previous
          ? PERMISSIONS.map((permission) =>
              describeChange(consent, previous, permission.key),
            ).filter(Boolean)
          : []

        return (
          <li
            key={consent.id || consent.consentVersion}
            className="relative flex gap-3 pb-5 last:pb-0"
          >
            {index < chronological.length - 1 && (
              <span
                className="absolute left-[8px] top-5 h-full w-px bg-linen-border"
                aria-hidden="true"
              />
            )}
            <span
              className={`relative mt-1 h-[17px] w-[17px] shrink-0 rounded-full border-2 bg-white ${
                index === chronological.length - 1
                  ? 'border-accent-600'
                  : 'border-linen-strong'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 rounded-lg border border-linen-border/70 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-ink-900">
                    Version {consent.consentVersion}
                  </span>
                  {index === chronological.length - 1 && (
                    <Badge variant="primary">Current</Badge>
                  )}
                  <Badge variant={getStatusVariant(consent.status)}>
                    {formatLabel(consent.status)}
                  </Badge>
                </div>
                <time
                  className="text-[10px] text-ink-400"
                  dateTime={consent.createdAt || consent.updatedAt}
                >
                  {formatDateTime(consent.createdAt || consent.updatedAt)}
                </time>
              </div>

              <p className="mt-1 text-[10.5px] text-ink-500">
                {previous
                  ? `Version recorded after v${consent.previousVersion ?? previous.consentVersion}`
                  : 'Initial consent version'}
                {consent.changedBy ? ` · changed by ${consent.changedBy}` : ''}
              </p>

              {changes.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {changes.map((change) => (
                    <li
                      key={change}
                      className="text-[11px] font-medium text-ink-700"
                    >
                      {change}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[10.5px] text-ink-500">
                  {previous
                    ? 'No permission changes between these returned versions.'
                    : 'Permission values recorded for this starting version.'}
                </p>
              )}
              {consent.reason && (
                <p className="mt-2 border-l-2 border-linen-strong pl-2 text-[10.5px] leading-relaxed text-ink-600">
                  {consent.reason}
                </p>
              )}
              {consent.withdrawnAt && (
                <p className="mt-2 inline-flex items-center gap-1 text-[10.5px] text-[#9A3338]">
                  <Clock3 className="h-3 w-3" />
                  Withdrawn {formatDateTime(consent.withdrawnAt)}
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function ConsentRecordDetail({
  sourceId,
  detailState,
  historyState,
  onRetryDetail,
  onRetryHistory,
  onWithdraw,
  withdrawalLoading,
}) {
  if (!sourceId) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="Select a consent record"
            description="Choose a source from the records list to review its current consent, permissions, and version history."
            className="py-10"
          />
        </CardContent>
      </Card>
    )
  }

  const detail = detailState.data
  const source = detail?.source
  const consent = detail?.consent
  const canWithdraw =
    source?.consentRequired &&
    consent &&
    (permissionValue(consent, 'publicUse') !== false ||
      permissionValue(consent, 'publicTranslation') !== false)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle>Current consent</CardTitle>
            <CardDescription>
              Current permission state returned by the consent service.
            </CardDescription>
          </div>
          {consent && (
            <Badge variant={getStatusVariant(consent.status)} dot>
              {formatLabel(consent.status)}
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          {detailState.loading ? (
            <LoadingState
              title="Loading consent details…"
              description="Fetching the source’s current consent record."
              className="py-10"
            />
          ) : detailState.error ? (
            <ErrorState
              title="Consent details unavailable"
              description={detailState.error}
              onRetry={onRetryDetail}
            />
          ) : !source ? (
            <EmptyState
              title="Source details not returned"
              description="The consent endpoint did not return source identity information."
            />
          ) : !consent ? (
            <div className="space-y-4">
              <div>
                <h3 className="font-serif text-xl font-medium text-ink-950">
                  {source.title}
                </h3>
                <p className="mt-1 text-xs text-ink-500">
                  {source.owner || 'Contributor not provided'} · {source.id}
                </p>
              </div>
              <div className="rounded-lg border border-accent-200 bg-accent-50/70 p-3 text-xs leading-relaxed text-accent-800">
                {detail.message ||
                  (source.consentRequired
                    ? 'No consent record exists for this source.'
                    : 'This independent public source does not require individual consent.')}
              </div>
              <Link
                to={`/archive/source/${source.id}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800"
              >
                Open source record
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-serif text-xl font-medium text-ink-950">
                    {source.title}
                  </h3>
                  <p className="mt-1 break-all font-mono text-[10.5px] text-ink-400">
                    {source.slug} · {source.id}
                  </p>
                  <p className="mt-1 text-xs text-ink-600">
                    Subject: <span className="font-medium">{consent.subjectId}</span>
                    {source.owner ? ` · Contributor: ${source.owner}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="default">Version {consent.consentVersion}</Badge>
                  <Badge
                    variant={source.consentRequired ? 'primary' : 'neutral'}
                  >
                    {source.consentRequired
                      ? 'Consent required'
                      : 'Consent not required'}
                  </Badge>
                </div>
              </div>

              <PermissionList consent={consent} />

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-linen-border/70 bg-ivory-50/70 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-ink-400">
                    Previous version
                  </div>
                  <div className="mt-1 text-xs font-medium text-ink-800">
                    {consent.previousVersion ?? 'No previous version'}
                  </div>
                </div>
                <div className="rounded-lg border border-linen-border/70 bg-ivory-50/70 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-ink-400">
                    Changed by
                  </div>
                  <div className="mt-1 text-xs font-medium text-ink-800">
                    {consent.changedBy || 'Not provided'}
                  </div>
                </div>
              </div>

              {consent.withdrawnAt && (
                <div className="rounded-lg border border-[#E8CACA] bg-[#FBEFEF]/70 p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#9A3338]">
                    <LockKeyhole className="h-3.5 w-3.5" />
                    Public permission withdrawal recorded
                  </div>
                  <p className="mt-1 text-[11px] text-ink-700">
                    {formatDateTime(consent.withdrawnAt)}
                    {consent.reason ? ` · ${consent.reason}` : ''}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linen-border pt-4">
                <Link
                  to={`/archive/source/${source.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800"
                >
                  Open Museum Archive record
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                {canWithdraw ? (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={onWithdraw}
                    loading={withdrawalLoading}
                    leftIcon={<LockKeyhole className="h-3.5 w-3.5" />}
                  >
                    Withdraw public permissions
                  </Button>
                ) : (
                  <span className="text-[11px] text-ink-500">
                    Public-use and translation permissions are already withdrawn.
                  </span>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Consent history</CardTitle>
            <CardDescription>
              Historical versions are shown chronologically. Current permissions above remain authoritative.
            </CardDescription>
          </div>
          {historyState.data && (
            <Badge variant="neutral">
              {historyState.data.versionCount ?? historyState.data.history?.length ?? 0}{' '}
              versions
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          {historyState.loading ? (
            <LoadingState
              title="Loading consent history…"
              description="Fetching prior consent versions."
              className="py-10"
            />
          ) : historyState.error ? (
            <ErrorState
              title="Consent history unavailable"
              description={historyState.error}
              onRetry={onRetryHistory}
            />
          ) : !historyState.data?.history?.length ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No consent history"
              description="The history endpoint returned no consent versions for this source."
              className="py-8"
            />
          ) : (
            <ConsentHistoryTimeline history={historyState.data.history} />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
