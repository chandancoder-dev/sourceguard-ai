import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  Archive,
  ArrowRight,
  CheckCircle2,
  Database,
  FileStack,
  HardDrive,
  Lock,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import {
  MetricCardSkeleton,
  SectionListSkeleton,
} from '../components/dashboard/DashboardSkeletons'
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
  PageHeader,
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
  if (decision === 'DENIED' || eventType.includes('WITHDRAWN') || eventType.includes('REJECTED')) {
    return 'danger'
  }
  if (eventType.includes('INVALIDATED') || eventType.includes('EXPIRED')) {
    return 'warning'
  }
  if (decision === 'ALLOWED' || eventType.includes('RETAINED') || eventType.includes('INITIALIZED') || eventType.includes('HIT')) {
    return 'success'
  }
  return 'primary'
}

function MetricCard({ label, value, supporting, icon, badge, loading, error }) {
  if (loading) return <MetricCardSkeleton />

  return (
    <Card className="p-5 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-ink-500">{label}</span>
        <span className="h-8 w-8 rounded-lg bg-ivory-100 border border-linen-border flex items-center justify-center text-accent-600 shrink-0">
          {icon}
        </span>
      </div>
      <div className="mt-3">
        {error ? (
          <div className="text-xs text-[#9A3338] font-medium">Unavailable</div>
        ) : (
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-serif text-3xl font-medium text-ink-950 tracking-[-0.02em]">
              {value}
            </span>
            {badge}
          </div>
        )}
        <p className="text-[11px] text-ink-500 mt-1.5 leading-snug">
          {error ? error : supporting}
        </p>
      </div>
    </Card>
  )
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
  const [health, setHealth] = useState(INITIAL_SECTION)
  const [archiveStats, setArchiveStats] = useState(INITIAL_SECTION)
  const [sources, setSources] = useState(INITIAL_SECTION)
  const [consents, setConsents] = useState(INITIAL_SECTION)
  const [cacheStats, setCacheStats] = useState(INITIAL_SECTION)
  const [auditLogs, setAuditLogs] = useState(INITIAL_SECTION)

  const applyResults = useCallback((results) => {
    const setters = [
      setHealth,
      setArchiveStats,
      setSources,
      setConsents,
      setCacheStats,
      setAuditLogs,
    ]

    results.forEach((result, index) => {
      const setter = setters[index]
      if (result.status === 'fulfilled') {
        setter({ loading: false, data: result.value, error: null })
      } else {
        setter({
          loading: false,
          data: null,
          error: result.reason?.message || 'Failed to load data.',
        })
      }
    })
  }, [])

  const fetchAll = useCallback(
    () =>
      Promise.allSettled([
        api.getHealth(),
        api.getArchiveStats(),
        api.getSources(),
        api.getConsents(),
        api.getCacheStats(),
        api.getAuditLogs(8),
      ]),
    [],
  )

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    const results = await fetchAll()
    applyResults(results)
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

  const cacheHealthLabel = cache
    ? cache.total === 0
      ? 'Clean'
      : `${cache.active}/${cache.total}`
    : '—'

  const cacheHealthSupporting = cache
    ? cache.total === 0
      ? 'No cached responses stored yet'
      : `${cache.invalidated} invalidated · ${cache.expired} expired`
    : 'Cache integrity statistics'

  const primaryConsent = consentList[0]?.consent

  const healthBadge = health.loading ? (
    <Badge variant="neutral" dot>
      Checking system health…
    </Badge>
  ) : healthConnected ? (
    <Badge variant="success" dot>
      Healthy · {health.data?.dbName || 'sourceguard'}
    </Badge>
  ) : (
    <Badge variant="danger" dot>
      API Unreachable
    </Badge>
  )

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="System overview for archive health, active consent status, cache integrity, and recent audit activity."
        badge={healthBadge}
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

      {/* Overview Metric Cards */}
      <section aria-label="Overview metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <MetricCard
          label="Total Sources"
          value={stats ? stats.totalSources : '—'}
          supporting={
            stats
              ? `${stats.originalSources} original · ${stats.independentPublicSources} independent public`
              : 'Registered root records'
          }
          icon={<Database className="h-4 w-4" />}
          loading={archiveStats.loading}
          error={archiveStats.error}
        />

        <MetricCard
          label="Derived Artifacts"
          value={stats ? stats.totalDerivedDocuments : '—'}
          supporting="Provenance-tracked copies"
          icon={<FileStack className="h-4 w-4" />}
          loading={archiveStats.loading}
          error={archiveStats.error}
        />

        <MetricCard
          label="Active Consent"
          value={stats ? stats.activeConsents : '—'}
          badge={
            primaryConsent ? (
              <Badge variant={getConsentStatusVariant(primaryConsent.status)}>
                v{primaryConsent.consentVersion}
              </Badge>
            ) : null
          }
          supporting={
            primaryConsent
              ? primaryConsent.status.replace(/_/g, ' ')
              : 'Versioned consent records'
          }
          icon={<ShieldCheck className="h-4 w-4" />}
          loading={archiveStats.loading}
          error={archiveStats.error}
        />

        <MetricCard
          label="Cache Health"
          value={cacheHealthLabel}
          badge={
            cache && cache.invalidated > 0 ? (
              <Badge variant="warning">{cache.invalidated} invalid</Badge>
            ) : null
          }
          supporting={cacheHealthSupporting}
          icon={<HardDrive className="h-4 w-4" />}
          loading={cacheStats.loading}
          error={cacheStats.error}
        />

        <MetricCard
          label="Audit Events"
          value={stats ? stats.auditLogsCount : '—'}
          supporting="Governance & access logs"
          icon={<Activity className="h-4 w-4" />}
          loading={archiveStats.loading}
          error={archiveStats.error}
        />
      </section>

      {/* Archive & Provenance + Consent Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <Card className="lg:col-span-7 flex flex-col">
          <CardHeader className="flex items-start justify-between gap-4">
            <div>
              <CardTitle>Archive &amp; Provenance Overview</CardTitle>
              <CardDescription>
                Original oral histories and independent public records registered in MongoDB.
              </CardDescription>
            </div>
            {stats && (
              <Badge variant="default">
                {stats.totalArchiveRecords} total records
              </Badge>
            )}
          </CardHeader>

          <CardContent className="flex-1">
            {sources.loading ? (
              <SectionListSkeleton rows={3} />
            ) : sources.error ? (
              <ErrorState
                title="Could not load archive sources"
                description={sources.error}
                onRetry={handleRefresh}
              />
            ) : sourceList.length === 0 ? (
              <EmptyState
                icon={<Archive className="h-5 w-5" />}
                title="No source records found"
                description="Seed the museum archive to populate original and independent public sources."
              />
            ) : (
              <div className="space-y-3">
                {sourceList.map((source) => {
                  const isPublic = Boolean(source.accessPermissions?.publicAccess)
                  const isIndependent = Boolean(source.isIndependentPublicSource)

                  return (
                    <div
                      key={source.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-linen-border bg-ivory-50/60 hover:border-linen-strong transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm text-ink-950 truncate">
                            {source.title}
                          </span>
                          <Badge variant={isIndependent ? 'primary' : 'default'}>
                            {isIndependent ? 'Independent Public' : 'Original Source'}
                          </Badge>
                        </div>
                        <p className="text-xs text-ink-500 mt-1 line-clamp-1">
                          Owner: {source.owner} · {source.derivedDocumentCount} derived{' '}
                          {source.derivedDocumentCount === 1 ? 'artifact' : 'artifacts'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isPublic ? (
                          <Badge variant="success" dot>
                            Public
                          </Badge>
                        ) : (
                          <Badge variant="danger" dot>
                            <Lock className="h-3 w-3 -ml-0.5 mr-0.5" />
                            Restricted
                          </Badge>
                        )}
                      </div>
                    </div>
                  )
                })}

                {stats?.provenanceIntegrity?.note && (
                  <p className="text-[11px] text-ink-500 pt-2 leading-relaxed">
                    {stats.provenanceIntegrity.note}
                  </p>
                )}
              </div>
            )}
          </CardContent>

          <CardFooter className="flex items-center justify-between">
            <span className="text-xs text-ink-500">
              {stats
                ? `${stats.totalDerivedDocuments} derived documents linked to root sources`
                : 'Lineage tracking active'}
            </span>
            <Link
              to="/sources"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800 transition-colors"
            >
              Open Source Explorer
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>

        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader>
            <CardTitle>Consent Overview</CardTitle>
            <CardDescription>
              Latest subject consent versions distinguishing public use from authorized staff research.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex-1">
            {consents.loading ? (
              <SectionListSkeleton rows={2} />
            ) : consents.error ? (
              <ErrorState
                title="Could not load consent status"
                description={consents.error}
                onRetry={handleRefresh}
              />
            ) : consentList.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="No consent records"
                description="Subject consent records will appear here once initialized."
              />
            ) : (
              <div className="space-y-4">
                {consentList.map((entry) => {
                  const consent = entry.consent
                  const source = entry.source
                  if (!consent) return null

                  return (
                    <div
                      key={consent.id}
                      className="rounded-xl border border-linen-border bg-white p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink-950 truncate">
                            {source?.title || 'Tracked Source'}
                          </div>
                          <div className="text-[11px] text-ink-500 mt-0.5">
                            Subject: <span className="capitalize">{consent.subjectId}</span> · Version {consent.consentVersion} ({entry.versionCount} stored)
                          </div>
                        </div>
                        <Badge
                          variant={getConsentStatusVariant(consent.status)}
                          dot
                        >
                          {consent.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>

                      <div className="space-y-2">
                        <PermissionRow
                          label="Public Use"
                          allowed={consent.publicUse}
                        />
                        <PermissionRow
                          label="Staff Research"
                          allowed={consent.staffResearchUse}
                        />
                        <PermissionRow
                          label="Public Translation"
                          allowed={consent.publicTranslation}
                        />
                      </div>

                      {consent.withdrawnAt && (
                        <p className="text-[11px] text-[#9A3338]">
                          Public consent updated {formatTimestamp(consent.withdrawnAt)}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>

          <CardFooter className="flex items-center justify-end">
            <Link
              to="/consent"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800 transition-colors"
            >
              Manage Consent
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>
      </div>

      {/* Cache Integrity + Recent Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader>
            <CardTitle>Cache Integrity</CardTitle>
            <CardDescription>
              MongoDB-backed response cache verified against current source consent on every hit.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex-1">
            {cacheStats.loading ? (
              <SectionListSkeleton rows={2} />
            ) : cacheStats.error ? (
              <ErrorState
                title="Could not load cache metrics"
                description={cacheStats.error}
                onRetry={handleRefresh}
              />
            ) : !cache || cache.total === 0 ? (
              <EmptyState
                icon={<HardDrive className="h-5 w-5" />}
                title="Cache is currently empty"
                description="No cached retrieval responses are stored right now. Entries will appear here as queries are served."
              />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-ivory-50/70 border border-linen-border">
                    <div className="text-[11px] text-ink-500">Active</div>
                    <div className="font-serif text-2xl font-medium text-sage-700 mt-1">
                      {cache.active}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-ivory-50/70 border border-linen-border">
                    <div className="text-[11px] text-ink-500">Total Stored</div>
                    <div className="font-serif text-2xl font-medium text-ink-950 mt-1">
                      {cache.total}
                    </div>
                  </div>
                  <div
                    className={`p-3.5 rounded-xl border ${
                      cache.invalidated > 0
                        ? 'bg-[#FBF4E8] border-[#EBD7B7]'
                        : 'bg-ivory-50/70 border-linen-border'
                    }`}
                  >
                    <div className="text-[11px] text-ink-500">Invalidated</div>
                    <div
                      className={`font-serif text-2xl font-medium mt-1 ${
                        cache.invalidated > 0 ? 'text-[#8A5A19]' : 'text-ink-900'
                      }`}
                    >
                      {cache.invalidated}
                    </div>
                  </div>
                  <div
                    className={`p-3.5 rounded-xl border ${
                      cache.expired > 0
                        ? 'bg-[#FBEFEF] border-[#E8CACA]'
                        : 'bg-ivory-50/70 border-linen-border'
                    }`}
                  >
                    <div className="text-[11px] text-ink-500">Expired</div>
                    <div
                      className={`font-serif text-2xl font-medium mt-1 ${
                        cache.expired > 0 ? 'text-[#9A3338]' : 'text-ink-900'
                      }`}
                    >
                      {cache.expired}
                    </div>
                  </div>
                </div>

                {cache.byAudience && Object.keys(cache.byAudience).length > 0 && (
                  <div className="pt-2 border-t border-linen-border/80">
                    <div className="text-[11px] font-medium text-ink-500 mb-2">
                      By Audience
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(cache.byAudience).map(([audience, count]) => (
                        <Badge key={audience} variant="default">
                          {audience}: {count}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>

          <CardFooter className="flex items-center justify-end">
            <Link
              to="/audit"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800 transition-colors"
            >
              Inspect Audit Trail
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>

        <Card className="lg:col-span-7 flex flex-col">
          <CardHeader className="flex items-start justify-between gap-4">
            <div>
              <CardTitle>Recent Audit Activity</CardTitle>
              <CardDescription>
                Latest governance, consent, retrieval, and cache events recorded by the backend.
              </CardDescription>
            </div>
            {auditLogs.data && (
              <Badge variant="neutral">Showing {auditList.length}</Badge>
            )}
          </CardHeader>

          <CardContent className="flex-1">
            {auditLogs.loading ? (
              <SectionListSkeleton rows={4} />
            ) : auditLogs.error ? (
              <ErrorState
                title="Could not load audit activity"
                description={auditLogs.error}
                onRetry={handleRefresh}
              />
            ) : auditList.length === 0 ? (
              <EmptyState
                icon={<ScrollText className="h-5 w-5" />}
                title="No audit events recorded yet"
                description="Archive initialization, consent updates, retrieval checks, and cache invalidations will appear here."
              />
            ) : (
              <div className="divide-y divide-linen-border/70">
                {auditList.map((log) => (
                  <div
                    key={log.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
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
                        {log.accessDecision && (
                          <span className="text-[11px] font-medium text-ink-500">
                            {log.accessDecision}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-700 mt-1.5 leading-snug">
                        {log.action}
                      </p>
                      <div className="text-[11px] text-ink-400 mt-1">
                        Actor: {log.actor} · Audience: {log.audience}
                      </div>
                    </div>

                    <div className="text-[11px] text-ink-500 whitespace-nowrap shrink-0">
                      {formatTimestamp(log.timestamp)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>

          <CardFooter className="flex items-center justify-end">
            <Link
              to="/audit"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800 transition-colors"
            >
              View All Audit Logs
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
