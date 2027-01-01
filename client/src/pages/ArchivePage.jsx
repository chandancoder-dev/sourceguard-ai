import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  ArrowRight,
  Eye,
  Lock,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { SourceDetailDrawer } from '../components/archive/SourceDetailDrawer'
import { SectionListSkeleton } from '../components/dashboard/DashboardSkeletons'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  EmptyState,
  ErrorState,
  PageHeader,
  SearchInput,
} from '../components/ui'
import { api } from '../services/api'

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

const formatTypeLabel = (type = '') =>
  type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

export function ArchivePage() {
  const [refreshing, setRefreshing] = useState(false)
  const [sourcesState, setSourcesState] = useState({
    loading: true,
    data: null,
    error: null,
  })
  const [statsState, setStatsState] = useState({
    loading: true,
    data: null,
    error: null,
  })

  // Client-side search, filter, and sort state
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [accessFilter, setAccessFilter] = useState('all')
  const [sortBy, setSortBy] = useState('title-asc')
  const [selectedSourceId, setSelectedSourceId] = useState(null)

  const applyResults = useCallback(([srcRes, statsRes]) => {
    setSourcesState(
      srcRes.status === 'fulfilled'
        ? { loading: false, data: srcRes.value, error: null }
        : {
            loading: false,
            data: null,
            error: srcRes.reason?.message || 'Unable to load archive sources.',
          },
    )
    setStatsState(
      statsRes.status === 'fulfilled'
        ? { loading: false, data: statsRes.value, error: null }
        : {
            loading: false,
            data: null,
            error: statsRes.reason?.message || 'Unable to load archive statistics.',
          },
    )
  }, [])

  const fetchArchive = useCallback(
    () => Promise.allSettled([api.getSources(), api.getArchiveStats()]),
    [],
  )

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    const results = await fetchArchive()
    applyResults(results)
    setRefreshing(false)
  }, [fetchArchive, applyResults])

  useEffect(() => {
    let active = true
    fetchArchive().then((results) => {
      if (active) applyResults(results)
    })
    return () => {
      active = false
    }
  }, [fetchArchive, applyResults])

  const sources = useMemo(
    () => sourcesState.data?.sources || [],
    [sourcesState.data],
  )
  const stats = statsState.data?.stats

  const availableTypes = useMemo(() => {
    const set = new Set(sources.map((s) => s.sourceType).filter(Boolean))
    return Array.from(set).sort()
  }, [sources])

  const filteredSources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    const list = sources.filter((source) => {
      if (typeFilter !== 'all' && source.sourceType !== typeFilter) return false

      if (accessFilter === 'independent' && !source.isIndependentPublicSource) {
        return false
      }
      if (accessFilter === 'original' && source.isIndependentPublicSource) {
        return false
      }
      if (accessFilter === 'public' && !source.accessPermissions?.publicAccess) {
        return false
      }
      if (
        accessFilter === 'restricted' &&
        source.accessPermissions?.publicAccess
      ) {
        return false
      }

      if (!q) return true

      return [
        source.title,
        source.slug,
        source.owner,
        source.sourceType,
        source.description,
        source.classification,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'title-desc') return b.title.localeCompare(a.title)
      if (sortBy === 'derived-desc') {
        return (b.derivedDocumentCount || 0) - (a.derivedDocumentCount || 0)
      }
      if (sortBy === 'created-desc') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      }
      return a.title.localeCompare(b.title)
    })
  }, [sources, searchQuery, typeFilter, accessFilter, sortBy])

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    typeFilter !== 'all' ||
    accessFilter !== 'all' ||
    sortBy !== 'title-asc'

  const clearFilters = () => {
    setSearchQuery('')
    setTypeFilter('all')
    setAccessFilter('all')
    setSortBy('title-asc')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Museum Archive"
        description="Explore original records, published materials, and their provenance across the museum archive."
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="default" dot>
              Sources: {stats ? stats.totalSources : sources.length || '—'}
            </Badge>
            <Badge variant="neutral" dot>
              Derived: {stats ? stats.totalDerivedDocuments : '—'}
            </Badge>
          </div>
        }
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

      {/* Search, Filter & Sort Toolbar (client-side over GET /api/sources) */}
      <Card className="p-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder="Search by title, owner, slug, or description…"
            containerClassName="lg:flex-1"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by source type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9.5 px-3 rounded-lg bg-white border border-linen-border text-xs font-medium text-ink-700 hover:border-linen-strong focus:outline-none focus:ring-2 focus:ring-accent-600/20 focus:border-accent-600 cursor-pointer"
            >
              <option value="all">All Types</option>
              {availableTypes.map((type) => (
                <option key={type} value={type}>
                  {formatTypeLabel(type)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by classification or visibility"
              value={accessFilter}
              onChange={(e) => setAccessFilter(e.target.value)}
              className="h-9.5 px-3 rounded-lg bg-white border border-linen-border text-xs font-medium text-ink-700 hover:border-linen-strong focus:outline-none focus:ring-2 focus:ring-accent-600/20 focus:border-accent-600 cursor-pointer"
            >
              <option value="all">All Access &amp; Origins</option>
              <option value="original">Original Sources</option>
              <option value="independent">Independent Public</option>
              <option value="public">Publicly Permitted</option>
              <option value="restricted">Restricted</option>
            </select>

            <select
              aria-label="Sort sources"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9.5 px-3 rounded-lg bg-white border border-linen-border text-xs font-medium text-ink-700 hover:border-linen-strong focus:outline-none focus:ring-2 focus:ring-accent-600/20 focus:border-accent-600 cursor-pointer"
            >
              <option value="title-asc">Title (A–Z)</option>
              <option value="title-desc">Title (Z–A)</option>
              <option value="derived-desc">Most Derived</option>
              <option value="created-desc">Newest First</option>
            </select>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Source Records Collection */}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          {sourcesState.loading ? (
            <div className="p-6">
              <SectionListSkeleton rows={3} />
            </div>
          ) : sourcesState.error ? (
            <div className="p-6">
              <ErrorState
                title="Could not load museum archive"
                description={sourcesState.error}
                onRetry={handleRefresh}
              />
            </div>
          ) : sources.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Archive className="h-5 w-5" />}
                title="No source records in archive"
                description="Run the backend seed script to populate the museum archive sources."
              />
            </div>
          ) : filteredSources.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Archive className="h-5 w-5" />}
                title="No matching sources"
                description="No source records match your current search or filter criteria."
                action={
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-linen-border bg-ivory-50/80 text-[10.5px] font-semibold uppercase tracking-wider text-ink-500">
                      <th className="py-3 px-5">Source</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Classification</th>
                      <th className="py-3 px-4">Owner</th>
                      <th className="py-3 px-4">Visibility</th>
                      <th className="py-3 px-4 text-right">Derived</th>
                      <th className="py-3 px-4">Created</th>
                      <th className="py-3 px-5 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linen-border/70">
                    {filteredSources.map((source) => {
                      const isPublic = Boolean(
                        source.accessPermissions?.publicAccess,
                      )
                      const isIndependent = Boolean(
                        source.isIndependentPublicSource,
                      )
                      return (
                        <tr
                          key={source.id}
                          onClick={() => setSelectedSourceId(source.id)}
                          className="hover:bg-ivory-50/80 transition-colors cursor-pointer"
                        >
                          <td className="py-4 px-5 min-w-[220px]">
                            <div className="text-sm font-medium text-ink-950">
                              {source.title}
                            </div>
                            <div className="text-[11px] font-mono text-ink-400 mt-0.5">
                              {source.slug}
                            </div>
                          </td>
                          <td className="py-4 px-4 text-xs text-ink-700 whitespace-nowrap">
                            {formatTypeLabel(source.sourceType)}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <Badge variant={isIndependent ? 'primary' : 'default'}>
                              {isIndependent ? 'Independent Public' : 'Original Source'}
                            </Badge>
                          </td>
                          <td className="py-4 px-4 text-xs text-ink-700 whitespace-nowrap">
                            {source.owner || '—'}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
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
                          </td>
                          <td className="py-4 px-4 text-xs font-medium text-ink-900 text-right tabular-nums">
                            {source.derivedDocumentCount ?? 0}
                          </td>
                          <td className="py-4 px-4 text-xs text-ink-500 whitespace-nowrap">
                            {formatDate(source.createdAt)}
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedSourceId(source.id)
                              }}
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                            >
                              Inspect
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile / tablet cards */}
              <div className="md:hidden divide-y divide-linen-border/70">
                {filteredSources.map((source) => {
                  const isPublic = Boolean(
                    source.accessPermissions?.publicAccess,
                  )
                  const isIndependent = Boolean(
                    source.isIndependentPublicSource,
                  )
                  return (
                    <button
                      key={source.id}
                      type="button"
                      onClick={() => setSelectedSourceId(source.id)}
                      className="w-full text-left p-5 hover:bg-ivory-50/80 transition-colors cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink-950 truncate">
                            {source.title}
                          </div>
                          <div className="text-[11px] font-mono text-ink-400">
                            {source.slug} · {source.owner}
                          </div>
                        </div>
                        {isPublic ? (
                          <Badge variant="success" dot>
                            Public
                          </Badge>
                        ) : (
                          <Badge variant="danger" dot>
                            Restricted
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
                        <Badge variant={isIndependent ? 'primary' : 'default'}>
                          {isIndependent ? 'Independent Public' : 'Original Source'}
                        </Badge>
                        <span>{formatTypeLabel(source.sourceType)}</span>
                        <span>· {source.derivedDocumentCount ?? 0} derived</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </CardContent>

        <CardFooter className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs text-ink-500">
            Showing {filteredSources.length} of {sources.length} source record
            {sources.length === 1 ? '' : 's'}
            {stats?.provenanceIntegrity?.note
              ? ' · Derived copies are not counted as independent sources.'
              : ''}
          </span>
          <Link
            to="/sources"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800 whitespace-nowrap"
          >
            Open Source Explorer
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardFooter>
      </Card>

      {/* Source Detail & Provenance Drawer */}
      <SourceDetailDrawer
        key={selectedSourceId || 'closed'}
        sourceId={selectedSourceId}
        onClose={() => setSelectedSourceId(null)}
      />
    </div>
  )
}
