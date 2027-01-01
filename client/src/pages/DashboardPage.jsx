import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  HardDrive,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { SectionListSkeleton } from '../components/dashboard/DashboardSkeletons'
import { LineageCanvas } from '../components/dashboard/LineageCanvas'
import { ResponsePanel } from '../components/dashboard/ResponsePanel'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
} from '../components/ui'
import { api } from '../services/api'

const INITIAL_SECTION = { loading: true, data: null, error: null }

const formatTimestamp = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const formatEventLabel = (eventType = '') =>
  eventType
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())

const getConsentStatusVariant = (status) => {
  if (status === 'active') return 'success'
  if (status === 'partially_withdrawn') return 'warning'
  if (status === 'withdrawn') return 'danger'
  return 'default'
}

const getAuditBadgeVariant = (eventType = '', decision = '') => {
  if (
    decision === 'DENIED' ||
    eventType.includes('WITHDRAWN') ||
    eventType.includes('REJECTED')
  ) {
    return 'danger'
  }
  if (eventType.includes('INVALIDATED') || eventType.includes('EXPIRED')) {
    return 'warning'
  }
  if (
    decision === 'ALLOWED' ||
    eventType.includes('RETAINED') ||
    eventType.includes('INITIALIZED') ||
    eventType.includes('HIT')
  ) {
    return 'success'
  }
  return 'primary'
}

function PermissionRow({ label, allowed }) {
  return (
    <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-ivory-50/80 border border-linen-border/70">
      <span className="text-xs text-ink-700 font-medium">{label}</span>
      {allowed ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sage-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Permitted
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9A3338]">
          <XCircle className="h-3.5 w-3.5" />
          Restricted
        </span>
      )}
    </div>
  )
}

export function DashboardPage() {
  const [refreshing, setRefreshing] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)
  const [selectedNodeId, setSelectedNodeId] = useState(null)

  const [health, setHealth] = useState(INITIAL_SECTION)
  const [archiveStats, setArchiveStats] = useState(INITIAL_SECTION)
  const [sources, setSources] = useState(INITIAL_SECTION)
  const [lineages, setLineages] = useState({ loading: true, data: {}, error: null })
  const [consents, setConsents] = useState(INITIAL_SECTION)
  const [cacheStats, setCacheStats] = useState(INITIAL_SECTION)
  const [auditLogs, setAuditLogs] = useState(INITIAL_SECTION)

  const loadLineagesForSources = useCallback(async (sourceList) => {
    if (!Array.isArray(sourceList) || sourceList.length === 0) {
      return { loading: false, data: {}, error: null }
    }

    const entries = await Promise.allSettled(
      sourceList.map((source) =>
        api.getSourceLineage(source.id).then((res) => [source.id, res]),
      ),
    )

    const map = {}
    let firstError = null
    for (const entry of entries) {
      if (entry.status === 'fulfilled') {
        const [id, payload] = entry.value
        map[id] = payload
      } else if (!firstError) {
        firstError = entry.reason?.message || 'Failed to load lineage details.'
      }
    }

    return {
      loading: false,
      data: map,
      error: Object.keys(map).length === 0 ? firstError : null,
    }
  }, [])

  const applyResults = useCallback(
    async (results) => {
      const [hRes, aRes, sRes, cRes, caRes, auRes] = results

      setHealth(
        hRes.status === 'fulfilled'
          ? { loading: false, data: hRes.value, error: null }
          : { loading: false, data: null, error: hRes.reason?.message || 'Unavailable' },
      )
      setArchiveStats(
        aRes.status === 'fulfilled'
          ? { loading: false, data: aRes.value, error: null }
          : { loading: false, data: null, error: aRes.reason?.message || 'Unavailable' },
      )
      setSources(
        sRes.status === 'fulfilled'
          ? { loading: false, data: sRes.value, error: null }
          : { loading: false, data: null, error: sRes.reason?.message || 'Unavailable' },
      )
      setConsents(
        cRes.status === 'fulfilled'
          ? { loading: false, data: cRes.value, error: null }
          : { loading: false, data: null, error: cRes.reason?.message || 'Unavailable' },
      )
      setCacheStats(
        caRes.status === 'fulfilled'
          ? { loading: false, data: caRes.value, error: null }
          : { loading: false, data: null, error: caRes.reason?.message || 'Unavailable' },
      )
      setAuditLogs(
        auRes.status === 'fulfilled'
          ? { loading: false, data: auRes.value, error: null }
          : { loading: false, data: null, error: auRes.reason?.message || 'Unavailable' },
      )

      if (sRes.status === 'fulfilled') {
        const lineageState = await loadLineagesForSources(sRes.value?.sources || [])
        setLineages(lineageState)
      } else {
        setLineages({
          loading: false,
          data: {},
          error: sRes.reason?.message || 'Unable to load source list for lineage.',
        })
      }
    },
    [loadLineagesForSources],
  )

  const fetchAll = useCallback(
    () =>
      Promise.allSettled([
        api.getHealth(),
        api.getArchiveStats(),
        api.getSources(),
        api.getConsents(),
        api.getCacheStats(),
        api.getAuditLogs(6),
      ]),
    [],
  )

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    const results = await fetchAll()
    await applyResults(results)
    setRefreshToken((prev) => prev + 1)
    setRefreshing(false)
  }, [fetchAll, applyResults])

  useEffect(() => {
    let active = true
    fetchAll().then((results) => {
      if (active) applyResults(results)
    })
    return () => {
      active = false
    }
  }, [fetchAll, applyResults])

  const healthConnected =
    health.data?.status === 'ok' && health.data?.database === 'connected'

  const stats = archiveStats.data?.stats
  const cache = cacheStats.data?.stats
  const sourceList = sources.data?.sources || []
  const consentList = consents.data?.consents || []
  const auditList = auditLogs.data?.logs || []
  const primaryConsent = consentList[0]?.consent

  const restrictedSourceCount = sourceList.filter(
    (s) => s.accessPermissions?.consentRequired && s.accessPermissions?.publicAccess === false,
  ).length

  return (
    <div className="space-y-6">
      {/* Compact Editorial Header + Live Status Strip */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-5 border-b border-linen-border/80">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl sm:text-[34px] font-medium text-ink-950 tracking-[-0.02em] leading-tight">
            Live Consent &amp; Provenance Stage
          </h1>
          <p className="text-sm text-ink-600 mt-1">
            Monitor source lineage, active consent versions, cache integrity, and live permission-aware responses.
          </p>
        </div>

        {/* Inline compact live telemetry pills */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Badge variant={primaryConsent ? getConsentStatusVariant(primaryConsent.status) : 'default'} dot>
            Policy {primaryConsent ? `v${primaryConsent.consentVersion}` : '—'}
          </Badge>
          <Badge variant="default" dot>
            Sources: {stats ? stats.totalSources : '—'}
          </Badge>
          <Badge variant="default" dot>
            Derived: {stats ? stats.totalDerivedDocuments : '—'}
          </Badge>
          <Badge variant={restrictedSourceCount > 0 ? 'warning' : 'success'} dot>
            Restricted: {sources.loading ? '—' : restrictedSourceCount}
          </Badge>
          <Badge
            variant={
              cache && cache.invalidated > 0
                ? 'warning'
                : healthConnected
                  ? 'success'
                  : health.loading
                    ? 'neutral'
                    : 'danger'
            }
            dot
          >
            {health.loading
              ? 'Checking…'
              : healthConnected
                ? `DB: ${health.data?.dbName || 'connected'}`
                : 'API Offline'}
          </Badge>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            loading={refreshing}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Prominent 2-Column Stage Workspace */}
      <section
        aria-label="Provenance and live response workspace"
        className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
      >
        <div className="xl:col-span-7 min-w-0">
          <LineageCanvas
            sources={sourceList}
            lineagesBySourceId={lineages.data}
            loading={sources.loading || lineages.loading}
            error={sources.error || lineages.error}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onRetry={handleRefresh}
          />
        </div>

        <div className="xl:col-span-5 min-w-0">
          <ResponsePanel refreshToken={refreshToken} />
        </div>
      </section>

      {/* Secondary Live Governance Row: Consent + Cache Integrity + Recent Audit */}
      <section
        aria-label="Consent, cache, and audit overview"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5"
      >
        {/* Consent Overview */}
        <Card className="lg:col-span-4 flex flex-col">
          <CardHeader>
            <CardTitle>Consent Overview</CardTitle>
            <CardDescription>
              Public-use permission vs authorized staff research access.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            {consents.loading ? (
              <SectionListSkeleton rows={2} />
            ) : consents.error ? (
              <ErrorState
                title="Consent unavailable"
                description={consents.error}
                onRetry={handleRefresh}
              />
            ) : consentList.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="No consent records"
                description="Subject consent records will appear once initialized."
              />
            ) : (
              <div className="space-y-3">
                {consentList.map((entry) => {
                  const consent = entry.consent
                  if (!consent) return null
                  return (
                    <div key={consent.id} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink-950 truncate">
                            {entry.source?.title || 'Tracked Source'}
                          </div>
                          <div className="text-[11px] text-ink-500">
                            <span className="capitalize">{consent.subjectId}</span> · v{consent.consentVersion} ({entry.versionCount} stored)
                          </div>
                        </div>
                        <Badge
                          variant={getConsentStatusVariant(consent.status)}
                          dot
                        >
                          {consent.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <PermissionRow label="Public Use" allowed={consent.publicUse} />
                      <PermissionRow
                        label="Staff Research"
                        allowed={consent.staffResearchUse}
                      />
                      <PermissionRow
                        label="Public Translation"
                        allowed={consent.publicTranslation}
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-end">
            <Link
              to="/consent"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800"
            >
              Manage Consent
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>

        {/* Cache Integrity */}
        <Card className="lg:col-span-3 flex flex-col">
          <CardHeader>
            <CardTitle>Cache Integrity</CardTitle>
            <CardDescription>
              Validated against live source consent.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            {cacheStats.loading ? (
              <SectionListSkeleton rows={2} />
            ) : cacheStats.error ? (
              <ErrorState
                title="Cache unavailable"
                description={cacheStats.error}
                onRetry={handleRefresh}
              />
            ) : !cache || cache.total === 0 ? (
              <EmptyState
                icon={<HardDrive className="h-5 w-5" />}
                title="Cache empty"
                description="No stored entries yet."
              />
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-lg bg-ivory-50/80 border border-linen-border">
                  <div className="text-[10.5px] text-ink-500">Active</div>
                  <div className="font-serif text-2xl font-medium text-sage-700 mt-0.5">
                    {cache.active}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-ivory-50/80 border border-linen-border">
                  <div className="text-[10.5px] text-ink-500">Total</div>
                  <div className="font-serif text-2xl font-medium text-ink-950 mt-0.5">
                    {cache.total}
                  </div>
                </div>
                <div
                  className={`p-3 rounded-lg border ${
                    cache.invalidated > 0
                      ? 'bg-[#FBF4E8] border-[#EBD7B7]'
                      : 'bg-ivory-50/80 border-linen-border'
                  }`}
                >
                  <div className="text-[10.5px] text-ink-500">Invalidated</div>
                  <div
                    className={`font-serif text-2xl font-medium mt-0.5 ${
                      cache.invalidated > 0 ? 'text-[#8A5A19]' : 'text-ink-900'
                    }`}
                  >
                    {cache.invalidated}
                  </div>
                </div>
                <div
                  className={`p-3 rounded-lg border ${
                    cache.expired > 0
                      ? 'bg-[#FBEFEF] border-[#E8CACA]'
                      : 'bg-ivory-50/80 border-linen-border'
                  }`}
                >
                  <div className="text-[10.5px] text-ink-500">Expired</div>
                  <div
                    className={`font-serif text-2xl font-medium mt-0.5 ${
                      cache.expired > 0 ? 'text-[#9A3338]' : 'text-ink-900'
                    }`}
                  >
                    {cache.expired}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-end">
            <Link
              to="/audit"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800"
            >
              Audit Trail
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>

        {/* Recent Audit Activity */}
        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader className="flex items-start justify-between gap-3">
            <div>
              <CardTitle>Recent Audit Activity</CardTitle>
              <CardDescription>
                Latest governance and access events ({stats ? `${stats.auditLogsCount} total` : 'live'}).
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex-1">
            {auditLogs.loading ? (
              <SectionListSkeleton rows={3} />
            ) : auditLogs.error ? (
              <ErrorState
                title="Audit log unavailable"
                description={auditLogs.error}
                onRetry={handleRefresh}
              />
            ) : auditList.length === 0 ? (
              <EmptyState
                icon={<ScrollText className="h-5 w-5" />}
                title="No audit events yet"
                description="Events will appear as the archive is queried or updated."
              />
            ) : (
              <div className="divide-y divide-linen-border/70">
                {auditList.map((log) => (
                  <div
                    key={log.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant={getAuditBadgeVariant(
                            log.eventType,
                            log.accessDecision,
                          )}
                        >
                          {formatEventLabel(log.eventType)}
                        </Badge>
                        <span className="text-[10.5px] text-ink-400">
                          {log.audience}
                        </span>
                      </div>
                      <p className="text-xs text-ink-700 mt-1 leading-snug line-clamp-1">
                        {log.action}
                      </p>
                    </div>
                    <span className="text-[10.5px] text-ink-500 whitespace-nowrap shrink-0 pt-0.5">
                      {formatTimestamp(log.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-end">
            <Link
              to="/audit"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800"
            >
              View All Audit Logs
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>
      </section>
    </div>
  )
}
