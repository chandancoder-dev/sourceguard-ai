import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock3,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { ConsentRecordDetail } from '../components/consent/ConsentRecordDetail'
import { PermissionEvaluationPanel } from '../components/consent/PermissionEvaluationPanel'
import { api } from '../services/api'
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
  Modal,
  PageHeader,
} from '../components/ui'

const INITIAL_STATE = { loading: true, data: null, error: null }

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

function SummaryCard({ label, value, detail, icon, variant = 'default', loading }) {
  return (
    <Card className="min-w-0">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-ink-500">{label}</p>
            {loading ? (
              <div
                className="mt-2 h-7 w-16 animate-pulse rounded bg-ivory-200"
                aria-label={`Loading ${label.toLowerCase()}`}
              />
            ) : (
              <p
                className={`mt-1 font-serif text-2xl font-medium ${
                  variant === 'success'
                    ? 'text-sage-700'
                    : variant === 'warning'
                      ? 'text-[#8A5A19]'
                      : variant === 'danger'
                        ? 'text-[#9A3338]'
                        : 'text-ink-950'
                }`}
              >
                {value}
              </p>
            )}
            {detail && (
              <p className="mt-1 truncate text-[10px] text-ink-400" title={detail}>
                {detail}
              </p>
            )}
          </div>
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              variant === 'success'
                ? 'border-sage-200 bg-sage-50 text-sage-700'
                : variant === 'warning'
                  ? 'border-[#EBD7B7] bg-[#FBF4E8] text-[#8A5A19]'
                  : variant === 'danger'
                    ? 'border-[#E8CACA] bg-[#FBEFEF] text-[#9A3338]'
                    : 'border-accent-200 bg-accent-50 text-accent-700'
            }`}
          >
            {icon}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function PermissionBadge({ value }) {
  if (value === true) {
    return (
      <Badge variant="success" dot>
        Allowed
      </Badge>
    )
  }
  if (value === false) {
    return (
      <Badge variant="danger" dot>
        Not allowed
      </Badge>
    )
  }
  return <Badge variant="neutral">Not provided</Badge>
}

function ConsentRecords({ state, selectedSourceId, onSelect, onRetry }) {
  const records = state.data?.consents || []
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <CardTitle>Consent records</CardTitle>
            <CardDescription>
              Latest consent version for each source with an individual consent record.
            </CardDescription>
          </div>
          {state.data && (
            <Badge variant="default" dot>
              {state.data.count ?? records.length} tracked source
              {(state.data.count ?? records.length) === 1 ? '' : 's'}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {state.loading && !state.data ? (
          <div className="space-y-3 p-5" role="status" aria-label="Loading consent records">
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-4 rounded-lg border border-linen-border/70 bg-ivory-50/50 p-3"
              >
                <div className="w-full space-y-2">
                  <div className="h-3.5 w-40 animate-pulse rounded bg-ivory-200" />
                  <div className="h-3 w-56 max-w-full animate-pulse rounded bg-ivory-200" />
                </div>
                <div className="h-5 w-20 animate-pulse rounded-full bg-ivory-200" />
              </div>
            ))}
          </div>
        ) : state.error ? (
          <div className="p-5">
            <ErrorState
              title="Consent records unavailable"
              description={state.error}
              onRetry={onRetry}
            />
          </div>
        ) : records.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<FileCheck2 className="h-5 w-5" />}
              title="No consent-tracked sources"
              description="The consent API returned no individual consent records. Independent public sources remain available in permission evaluation without being treated as consent-restricted."
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-linen-border bg-ivory-50/80 text-[9.5px] font-semibold uppercase tracking-wider text-ink-500">
                    <th className="px-4 py-3">Source / Subject</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Version</th>
                    <th className="px-3 py-3">Public use</th>
                    <th className="px-3 py-3">Staff research</th>
                    <th className="px-3 py-3">Public translation</th>
                    <th className="px-4 py-3">Withdrawn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linen-border/70">
                  {records.map((entry) => {
                    const consent = entry.consent
                    const source = entry.source
                    const sourceId = source?.id || consent?.sourceId
                    const selected = sourceId === selectedSourceId
                    return (
                      <tr
                        key={sourceId || consent.id}
                        className={
                          selected
                            ? 'bg-accent-50/60'
                            : 'transition-colors hover:bg-ivory-50/70'
                        }
                      >
                        <td className="min-w-[180px] px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onSelect(sourceId)}
                            className="text-left focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-600"
                          >
                            <span className="block truncate text-xs font-semibold text-ink-900">
                              {source?.title || 'Source record unavailable'}
                            </span>
                            <span className="mt-0.5 block text-[10px] text-ink-500">
                              {consent.subjectId}
                              {source?.owner ? ` · ${source.owner}` : ''}
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant={getStatusVariant(consent.status)} dot>
                            {formatLabel(consent.status)}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs font-medium text-ink-800">
                          v{consent.consentVersion}
                        </td>
                        <td className="px-3 py-3">
                          <PermissionBadge value={permissionValue(consent, 'publicUse')} />
                        </td>
                        <td className="px-3 py-3">
                          <PermissionBadge
                            value={permissionValue(consent, 'staffResearchUse')}
                          />
                        </td>
                        <td className="px-3 py-3">
                          <PermissionBadge
                            value={permissionValue(consent, 'publicTranslation')}
                          />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[10.5px] text-ink-500">
                          {formatDateTime(consent.withdrawnAt)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-linen-border/70 lg:hidden">
              {records.map((entry) => {
                const consent = entry.consent
                const source = entry.source
                const sourceId = source?.id || consent?.sourceId
                const selected = sourceId === selectedSourceId
                return (
                  <button
                    key={sourceId || consent.id}
                    type="button"
                    onClick={() => onSelect(sourceId)}
                    aria-pressed={selected}
                    className={`w-full space-y-3 p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-600 ${
                      selected ? 'bg-accent-50/60' : 'hover:bg-ivory-50/70'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink-950">
                          {source?.title || 'Source record unavailable'}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-ink-500">
                          Subject: {consent.subjectId}
                          {source?.owner ? ` · ${source.owner}` : ''}
                        </span>
                      </span>
                      <Badge variant={getStatusVariant(consent.status)} dot>
                        {formatLabel(consent.status)}
                      </Badge>
                    </span>
                    <span className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <span className="rounded-lg border border-linen-border/70 bg-white px-2.5 py-2">
                        <span className="block text-[9px] uppercase tracking-wide text-ink-400">
                          Public use
                        </span>
                        <PermissionBadge value={permissionValue(consent, 'publicUse')} />
                      </span>
                      <span className="rounded-lg border border-linen-border/70 bg-white px-2.5 py-2">
                        <span className="block text-[9px] uppercase tracking-wide text-ink-400">
                          Staff research
                        </span>
                        <PermissionBadge
                          value={permissionValue(consent, 'staffResearchUse')}
                        />
                      </span>
                      <span className="rounded-lg border border-linen-border/70 bg-white px-2.5 py-2">
                        <span className="block text-[9px] uppercase tracking-wide text-ink-400">
                          Public translation
                        </span>
                        <PermissionBadge
                          value={permissionValue(consent, 'publicTranslation')}
                        />
                      </span>
                    </span>
                    <span className="flex items-center justify-between text-[10.5px] text-ink-500">
                      <span>Consent version {consent.consentVersion}</span>
                      <span>
                        Withdrawn: {formatDateTime(consent.withdrawnAt)}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

export function ConsentManagementPage() {
  const [recordsState, setRecordsState] = useState(INITIAL_STATE)
  const [sourcesState, setSourcesState] = useState(INITIAL_STATE)
  const [selectedSourceId, setSelectedSourceId] = useState(null)
  const [detailState, setDetailState] = useState(INITIAL_STATE)
  const [historyState, setHistoryState] = useState(INITIAL_STATE)
  const [refreshing, setRefreshing] = useState(false)
  const [withdrawalOpen, setWithdrawalOpen] = useState(false)
  const [withdrawalLoading, setWithdrawalLoading] = useState(false)
  const [withdrawalError, setWithdrawalError] = useState(null)
  const [notice, setNotice] = useState(null)
  const selectionRequestId = useRef(0)

  const requestRecords = useCallback(() => api.getConsents(), [])
  const requestSources = useCallback(() => api.getSources(), [])

  useEffect(() => {
    let active = true
    requestRecords().then(
      (data) => {
        if (active) setRecordsState({ loading: false, data, error: null })
      },
      (error) => {
        if (active) {
          setRecordsState({
            loading: false,
            data: null,
            error: error?.message || 'Unable to load consent records.',
          })
        }
      },
    )
    requestSources().then(
      (data) => {
        if (active) setSourcesState({ loading: false, data, error: null })
      },
      (error) => {
        if (active) {
          setSourcesState({
            loading: false,
            data: null,
            error: error?.message || 'Unable to load source records.',
          })
        }
      },
    )
    return () => {
      active = false
      selectionRequestId.current += 1
    }
  }, [requestRecords, requestSources])

  const loadRecords = useCallback(async () => {
    setRecordsState((current) => ({ ...current, loading: true, error: null }))
    try {
      const data = await requestRecords()
      setRecordsState({ loading: false, data, error: null })
      return true
    } catch (error) {
      setRecordsState({
        loading: false,
        data: null,
        error: error?.message || 'Unable to load consent records.',
      })
      return false
    }
  }, [requestRecords])

  const loadSources = useCallback(async () => {
    setSourcesState((current) => ({ ...current, loading: true, error: null }))
    try {
      const data = await requestSources()
      setSourcesState({ loading: false, data, error: null })
      return true
    } catch (error) {
      setSourcesState({
        loading: false,
        data: null,
        error: error?.message || 'Unable to load source records.',
      })
      return false
    }
  }, [requestSources])

  const loadSelectedDetail = useCallback(async (sourceId, requestId) => {
    try {
      const data = await api.getConsentBySourceId(sourceId)
      if (requestId !== selectionRequestId.current) return false
      setDetailState({ loading: false, data, error: null })
      return true
    } catch (error) {
      if (requestId === selectionRequestId.current) {
        setDetailState({
          loading: false,
          data: null,
          error: error?.message || 'Unable to load the current consent record.',
        })
      }
      return false
    }
  }, [])

  const loadSelectedHistory = useCallback(async (sourceId, requestId) => {
    try {
      const data = await api.getConsentHistory(sourceId)
      if (requestId !== selectionRequestId.current) return false
      setHistoryState({ loading: false, data, error: null })
      return true
    } catch (error) {
      if (requestId === selectionRequestId.current) {
        setHistoryState({
          loading: false,
          data: null,
          error: error?.message || 'Unable to load consent history.',
        })
      }
      return false
    }
  }, [])

  const loadSelection = useCallback(
    async (sourceId) => {
      const requestId = ++selectionRequestId.current
      setDetailState({ loading: true, data: null, error: null })
      setHistoryState({ loading: true, data: null, error: null })
      const results = await Promise.all([
        loadSelectedDetail(sourceId, requestId),
        loadSelectedHistory(sourceId, requestId),
      ])
      return results.every(Boolean)
    },
    [loadSelectedDetail, loadSelectedHistory],
  )

  const retrySelectedDetail = () => {
    if (!selectedSourceId) return
    setDetailState({ loading: true, data: null, error: null })
    loadSelectedDetail(selectedSourceId, selectionRequestId.current)
  }

  const retrySelectedHistory = () => {
    if (!selectedSourceId) return
    setHistoryState({ loading: true, data: null, error: null })
    loadSelectedHistory(selectedSourceId, selectionRequestId.current)
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    const refreshTasks = [loadRecords(), loadSources()]
    if (selectedSourceId) refreshTasks.push(loadSelection(selectedSourceId))
    await Promise.all(refreshTasks)
    setRefreshing(false)
  }

  const handleSelectRecord = (sourceId) => {
    if (!sourceId) return
    setNotice(null)
    setSelectedSourceId(sourceId)
    loadSelection(sourceId)
  }

  const handleWithdraw = async () => {
    const current = detailState.data?.consent
    if (!selectedSourceId || !current?.subjectId) return

    setWithdrawalLoading(true)
    setWithdrawalError(null)
    try {
      const result = await api.withdrawPublicConsent(selectedSourceId, {
        subjectId: current.subjectId,
        actor: current.subjectId,
        reason:
          'Public consent withdrawn by the subject through Consent Management.',
      })
      if (result?.status !== 'ok' || !result.consent) {
        throw new Error('The API did not confirm a completed consent withdrawal.')
      }

      setWithdrawalOpen(false)
      const [recordsRefreshed, selectionRefreshed] = await Promise.all([
        loadRecords(),
        loadSelection(selectedSourceId),
      ])
      const newVersion = result.consent.consentVersion
      const cacheDetail =
        typeof result.invalidatedCacheCount === 'number'
          ? ` ${result.invalidatedCacheCount} related cache entr${result.invalidatedCacheCount === 1 ? 'y was' : 'ies were'} invalidated.`
          : ''
      setNotice({
        type: 'success',
        message: result.alreadyWithdrawn
          ? `Public use and translation were already withdrawn at version ${newVersion}.${cacheDetail}`
          : `Public use and public translation withdrawn. Current consent is version ${newVersion} (${formatLabel(result.consent.status)}).${cacheDetail}`,
        refreshWarning:
          !recordsRefreshed || !selectionRefreshed
            ? 'The withdrawal was confirmed by the backend, but some refreshed details could not be loaded. Use the section retry actions.'
            : null,
      })
    } catch (error) {
      setWithdrawalError(
        error?.message || 'The public consent withdrawal request failed.',
      )
    } finally {
      setWithdrawalLoading(false)
    }
  }

  const records = useMemo(
    () => recordsState.data?.consents || [],
    [recordsState.data],
  )
  const trackedCount =
    recordsState.data?.count ?? (recordsState.data ? records.length : '—')
  const activeCount = records.filter(
    (entry) => entry.consent?.status === 'active',
  ).length
  const partialCount = records.filter(
    (entry) => entry.consent?.status === 'partially_withdrawn',
  ).length
  const withdrawnCount = records.filter(
    (entry) => entry.consent?.status === 'withdrawn',
  ).length
  const latestEntry = useMemo(
    () =>
      records.reduce((latest, entry) =>
        !latest ||
        (entry.consent?.consentVersion || 0) >
          (latest.consent?.consentVersion || 0)
          ? entry
          : latest,
      null),
    [records],
  )
  const selectedConsent = detailState.data?.consent

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consent Management"
        description="Manage consent permissions, review access history, and protect the rights associated with archived materials."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            loading={refreshing}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      {notice && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${
            notice.type === 'success'
              ? 'border-sage-200 bg-sage-50/70 text-sage-700'
              : 'border-[#E8CACA] bg-[#FBEFEF]/70 text-[#9A3338]'
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="text-xs font-medium">{notice.message}</p>
              {notice.refreshWarning && (
                <p className="mt-1 text-[11px] leading-relaxed text-ink-700">
                  {notice.refreshWarning}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss confirmation"
            className="rounded p-0.5 text-current opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <section
        aria-label="Consent overview"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <SummaryCard
          label="Consent-tracked sources"
          value={trackedCount}
          detail="Current records from the consent API"
          icon={<Users className="h-4 w-4" />}
          loading={recordsState.loading && !recordsState.data}
        />
        <SummaryCard
          label="Active"
          value={recordsState.data ? activeCount : '—'}
          detail="Latest active versions"
          icon={<CheckCircle2 className="h-4 w-4" />}
          variant="success"
          loading={recordsState.loading && !recordsState.data}
        />
        <SummaryCard
          label="Partially withdrawn"
          value={recordsState.data ? partialCount : '—'}
          detail="Some permissions withdrawn"
          icon={<Clock3 className="h-4 w-4" />}
          variant="warning"
          loading={recordsState.loading && !recordsState.data}
        />
        <SummaryCard
          label="Fully withdrawn"
          value={recordsState.data ? withdrawnCount : '—'}
          detail="Latest versions with withdrawn status"
          icon={<ShieldCheck className="h-4 w-4" />}
          variant="danger"
          loading={recordsState.loading && !recordsState.data}
        />
      </section>

      {latestEntry?.consent && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-linen-border/80 bg-white px-4 py-3">
          <Badge variant="primary">Latest current consent version</Badge>
          <span className="text-xs font-medium text-ink-800">
            v{latestEntry.consent.consentVersion}
          </span>
          <span className="text-xs text-ink-500">
            {latestEntry.source?.title || latestEntry.consent.sourceId}
          </span>
        </div>
      )}

      <ConsentRecords
        state={recordsState}
        selectedSourceId={selectedSourceId}
        onSelect={handleSelectRecord}
        onRetry={loadRecords}
      />

      {recordsState.error && recordsState.data && (
        <p className="text-[11px] text-[#9A3338]" role="alert">
          The latest records refresh failed; the table may show the last successful response.
        </p>
      )}

      <ConsentRecordDetail
        sourceId={selectedSourceId}
        detailState={detailState}
        historyState={historyState}
        onRetryDetail={retrySelectedDetail}
        onRetryHistory={retrySelectedHistory}
        onWithdraw={() => {
          setWithdrawalError(null)
          setWithdrawalOpen(true)
        }}
        withdrawalLoading={withdrawalLoading}
      />

      <PermissionEvaluationPanel
        sourcesState={sourcesState}
        onRetrySources={loadSources}
      />

      <Modal
        open={withdrawalOpen}
        onClose={withdrawalLoading ? undefined : () => setWithdrawalOpen(false)}
        title="Withdraw public permissions?"
        description="This is a critical, versioned consent change and cannot be reversed from this screen."
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setWithdrawalOpen(false)}
              disabled={withdrawalLoading}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleWithdraw}
              loading={withdrawalLoading}
            >
              Confirm withdrawal
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm font-medium text-ink-900">
            {detailState.data?.source?.title || 'Selected source'}
          </p>
          <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed text-ink-700">
            <li>
              Public-use permission and public-translation permission will be
              withdrawn in a new consent version.
            </li>
            <li>
              Related public, public-exhibit, and translation cached responses
              will be invalidated by the backend.
            </li>
            <li>
              {selectedConsent?.staffResearchUse
                ? 'Staff research permission is currently allowed. The backend retains it and preserves eligible staff research cache entries.'
                : 'Staff research permission is not currently allowed, so it will not be retained; the backend may invalidate staff research cache entries as well.'}
            </li>
          </ul>
          <p className="rounded-lg border border-[#EBD7B7] bg-[#FBF4E8]/70 p-3 text-[10.5px] leading-relaxed text-[#765017]">
            The backend uses demo subject verification for this project. The
            request will identify the consent subject returned for this source;
            the backend remains authoritative and may reject the request.
          </p>
          {withdrawalError && (
            <div
              className="rounded-lg border border-[#E8CACA] bg-[#FBEFEF]/70 p-3 text-xs text-[#9A3338]"
              role="alert"
            >
              {withdrawalError}
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}
