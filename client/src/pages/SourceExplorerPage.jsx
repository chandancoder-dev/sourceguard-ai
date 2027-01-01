import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpRight,
  FileText,
  GitBranch,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { ProvenanceGraph } from '../components/source-explorer/ProvenanceGraph'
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
  PageHeader,
} from '../components/ui'
import { api } from '../services/api'

const INITIAL_STATE = { loading: true, data: null, error: null }

const formatLabel = (value = '') =>
  value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

const formatDate = (value) => {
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

const getRootStatus = (source, consent) => {
  const permissions = source?.accessPermissions
  if (source?.status === 'withdrawn') {
    return { status: 'withdrawn', label: 'Withdrawn' }
  }
  if (source?.status === 'restricted' || source?.status === 'archived') {
    return { status: 'restricted', label: formatLabel(source.status) }
  }
  if (consent?.status === 'withdrawn') {
    return { status: 'withdrawn', label: 'Withdrawn' }
  }
  if (consent?.status === 'partially_withdrawn') {
    return { status: 'restricted', label: 'Partially withdrawn' }
  }
  if (
    !source ||
    permissions?.publicAccess !== true ||
    (permissions?.consentRequired &&
      (!consent || consent.publicUse !== true || consent.status !== 'active'))
  ) {
    return { status: 'restricted', label: 'Restricted' }
  }
  return {
    status: 'public',
    label: source.isIndependentPublicSource
      ? 'Public · Independent'
      : 'Public',
  }
}

const createGraphData = (sources, lineagesBySourceId) => {
  const sourcesById = new Map(sources.map((source) => [source.id, source]))
  const consentBySourceId = new Map(
    Object.entries(lineagesBySourceId).map(([sourceId, lineage]) => [
      sourceId,
      lineage?.consent || null,
    ]),
  )
  const derivedById = new Map()

  for (const lineage of Object.values(lineagesBySourceId)) {
    for (const document of lineage?.derivedDocuments || []) {
      const current = derivedById.get(document.id)
      if (!current) {
        derivedById.set(document.id, document)
        continue
      }

      const lineageEntries = new Map(
        (current.sourceLineage || []).map((entry) => [entry.sourceId, entry]),
      )
      for (const entry of document.sourceLineage || []) {
        lineageEntries.set(entry.sourceId, entry)
      }
      derivedById.set(document.id, {
        ...current,
        sourceLineage: [...lineageEntries.values()],
      })
    }
  }

  const nodes = sources.map((source) => {
    const rootStatus = getRootStatus(
      source,
      consentBySourceId.get(source.id),
    )
    return {
      id: `source:${source.id}`,
      recordId: source.id,
      slug: source.slug,
      title: source.title,
      kind: source.isIndependentPublicSource
        ? 'Independent source'
        : 'Original source',
      type: source.sourceType,
      classification: source.isIndependentPublicSource
        ? 'independent_public_source'
        : 'original_source',
      status: rootStatus.status,
      statusLabel: rootStatus.label,
      depth: 0,
      source,
      consent: consentBySourceId.get(source.id) || null,
      rootSourceIds: [source.id],
      parentDocumentIds: [],
    }
  })

  for (const document of derivedById.values()) {
    const rootSourceIds = document.sourceIds || []
    const rootStatuses = rootSourceIds.map((sourceId) =>
      getRootStatus(
        sourcesById.get(sourceId),
        consentBySourceId.get(sourceId),
      ),
    )
    const hasMissingRoots = rootSourceIds.some(
      (sourceId) => !sourcesById.has(sourceId),
    )
    const hasWithdrawnRoot = rootStatuses.some(
      (root) => root.status === 'withdrawn',
    )
    const tainted =
      rootSourceIds.length === 0 ||
      hasMissingRoots ||
      rootStatuses.some((root) => root.status !== 'public')
    const depth = Math.max(
      1,
      ...(document.sourceLineage || []).map((entry) => entry.depth || 1),
    )

    nodes.push({
      id: `derived:${document.id}`,
      recordId: document.id,
      slug: document.slug,
      title: document.title,
      kind: `Derived · ${formatLabel(document.documentType)}`,
      type: document.documentType,
      classification: 'derived_content',
      status: tainted ? 'tainted' : 'public',
      statusLabel: tainted
        ? hasWithdrawnRoot
          ? 'Tainted · withdrawn lineage'
          : 'Tainted · restricted lineage'
        : 'Public lineage',
      depth,
      document,
      rootSourceIds,
      parentDocumentIds: document.parentDocumentIds || [],
    })
  }

  const nodeIds = new Set(nodes.map((node) => node.id))
  const edges = []
  const edgeKeys = new Set()
  for (const node of nodes) {
    if (!node.document) continue
    for (const parent of node.parentDocumentIds) {
      const parentId =
        parent.documentModel === 'Source'
          ? `source:${parent.documentId}`
          : `derived:${parent.documentId}`
      const edgeKey = `${parentId}->${node.id}`
      if (!nodeIds.has(parentId) || edgeKeys.has(edgeKey)) continue
      edgeKeys.add(edgeKey)
      edges.push({
        id: edgeKey,
        from: parentId,
        to: node.id,
      })
    }
  }

  return {
    nodes,
    edges,
    sourcesById,
    consentBySourceId,
  }
}

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="flex items-center gap-2 text-xs text-ink-500">
      <span className="whitespace-nowrap">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 max-w-full rounded-lg border border-linen-border bg-white px-2.5 text-xs font-medium text-ink-700 hover:border-linen-strong focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
      >
        {children}
      </select>
    </label>
  )
}

function GraphSkeleton() {
  return (
    <div
      className="min-w-[700px] h-[390px] rounded-xl border border-linen-border/90 bg-ivory-50/60 p-6 animate-pulse"
      aria-label="Loading provenance graph"
      role="status"
    >
      <div className="grid h-full grid-cols-3 items-center gap-14">
        {[0, 1, 2].map((column) => (
          <div key={column} className="space-y-5">
            {[0, 1].map((row) => (
              <div
                key={row}
                className="h-20 rounded-lg border border-linen-border bg-white"
              />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading source and lineage data</span>
    </div>
  )
}

function PermissionDetails({ source, consent }) {
  const permissions = source.accessPermissions || {}
  const permissionRows = [
    ['Public access', permissions.publicAccess],
    ['Staff research', permissions.staffResearch],
    ['Translation allowed', permissions.translationAllowed],
    ['Consent required', permissions.consentRequired],
  ]

  return (
    <div className="space-y-2">
      {permissionRows.map(([label, allowed]) => (
        <div
          key={label}
          className="flex items-center justify-between gap-3 rounded-lg border border-linen-border/70 bg-ivory-50/70 px-3 py-2"
        >
          <span className="text-xs text-ink-700">{label}</span>
          <span
            className={`text-[11px] font-medium ${
              allowed === true
                ? 'text-sage-700'
                : allowed === false
                  ? 'text-[#9A3338]'
                  : 'text-ink-400'
            }`}
          >
            {allowed === true ? 'Allowed' : allowed === false ? 'Not allowed' : 'Not provided'}
          </span>
        </div>
      ))}
      {consent && (
        <div className="rounded-lg border border-linen-border/70 bg-white px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-800">
              Consent v{consent.consentVersion}
            </span>
            <Badge
              variant={
                consent.status === 'active'
                  ? 'success'
                  : consent.status === 'partially_withdrawn'
                    ? 'warning'
                    : 'danger'
              }
            >
              {formatLabel(consent.status)}
            </Badge>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-ink-600">
            <span>Public use: {consent.publicUse ? 'Yes' : 'No'}</span>
            <span>
              Staff research: {consent.staffResearchUse ? 'Yes' : 'No'}
            </span>
            <span>
              Public translation: {consent.publicTranslation ? 'Yes' : 'No'}
            </span>
            <span>Subject: {consent.subjectId || '—'}</span>
          </div>
        </div>
      )}
    </div>
  )
}

function SelectedNodeDetails({ node, graph }) {
  if (!node) {
    return (
      <EmptyState
        icon={<GitBranch className="h-5 w-5" />}
        title="Select a graph node"
        description="Choose a source or derived item to inspect its returned metadata and provenance."
        className="py-10"
      />
    )
  }

  const rootSources = node.rootSourceIds.map((sourceId) =>
    graph.sourcesById.get(sourceId),
  )
  const isSource = Boolean(node.source)
  const document = node.document

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isSource ? 'primary' : 'default'}>
            {node.kind}
          </Badge>
          <Badge
            variant={
              node.status === 'public'
                ? 'success'
                : node.status === 'withdrawn'
                  ? 'danger'
                  : node.status === 'restricted' || node.status === 'tainted'
                    ? 'warning'
                    : 'neutral'
            }
            dot
          >
            {node.statusLabel}
          </Badge>
        </div>
        <h2 className="mt-3 font-serif text-xl font-medium leading-tight text-ink-950">
          {node.title}
        </h2>
        <p className="mt-1 break-all font-mono text-[11px] text-ink-400">
          {node.slug} · {node.recordId}
        </p>
      </div>

      {isSource ? (
        <>
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
              Source information
            </h3>
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-linen-border/70 bg-ivory-50/70 p-3">
                <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                  Owner / contributor
                </dt>
                <dd className="mt-1 text-xs font-medium text-ink-800">
                  {node.source.owner || '—'}
                </dd>
              </div>
              <div className="rounded-lg border border-linen-border/70 bg-ivory-50/70 p-3">
                <dt className="text-[10px] uppercase tracking-wide text-ink-400">
                  Source type
                </dt>
                <dd className="mt-1 text-xs font-medium text-ink-800">
                  {formatLabel(node.source.sourceType)}
                </dd>
              </div>
            </dl>
            <p className="text-xs leading-relaxed text-ink-600">
              {node.source.description || 'No description returned.'}
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
              Permissions returned by the archive
            </h3>
            <PermissionDetails source={node.source} consent={node.consent} />
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linen-border pt-4">
            <span className="text-[11px] text-ink-500">
              {node.source.derivedDocumentCount ?? 0} derived document
              {(node.source.derivedDocumentCount ?? 0) === 1 ? '' : 's'}
            </span>
            <Link
              to={`/archive/source/${node.recordId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-linen-border bg-white px-3 py-2 text-xs font-medium text-accent-700 hover:border-linen-strong hover:bg-ivory-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-600"
              aria-label={`Open ${node.title} in the Museum Archive`}
            >
              Museum Archive
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </>
      ) : (
        <>
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
              Contributing roots
            </h3>
            {rootSources.length > 0 ? (
              <ul className="space-y-2">
                {rootSources.map((source, index) => {
                  const sourceId = node.rootSourceIds[index]
                  const rootStatus = getRootStatus(
                    source,
                    graph.consentBySourceId.get(sourceId),
                  )
                  return (
                    <li
                      key={sourceId}
                      className="flex items-start justify-between gap-2 rounded-lg border border-linen-border/70 bg-ivory-50/70 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        {source ? (
                          <Link
                            to={`/archive/source/${sourceId}`}
                            className="block truncate text-xs font-medium text-accent-700 hover:text-accent-800"
                          >
                            {source.title}
                          </Link>
                        ) : (
                          <div className="truncate text-xs font-medium text-ink-900">
                            Source metadata unavailable
                          </div>
                        )}
                        <div className="break-all font-mono text-[10px] text-ink-400">
                          {sourceId}
                        </div>
                      </div>
                      <Badge
                        variant={
                          rootStatus.status === 'public'
                            ? 'success'
                            : rootStatus.status === 'withdrawn'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {rootStatus.label}
                      </Badge>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-xs text-[#9A3338]">
                The API returned no contributing source identifiers.
              </p>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
              Derived from
            </h3>
            {node.parentDocumentIds.length > 0 ? (
              <ul className="space-y-1.5">
                {node.parentDocumentIds.map((parent) => (
                  <li
                    key={`${parent.documentModel}:${parent.documentId}`}
                    className="rounded-lg border border-linen-border/70 bg-white px-3 py-2"
                  >
                    <div className="text-xs font-medium text-ink-800">
                      {parent.title}
                    </div>
                    <div className="break-all font-mono text-[10px] text-ink-400">
                      {parent.documentModel} · {parent.documentId}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-500">
                No parent references were returned.
              </p>
            )}
          </section>

          {document.sourceLineage?.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                Lineage paths
              </h3>
              <ul className="space-y-1.5">
                {document.sourceLineage.map((entry) => (
                  <li
                    key={`${entry.sourceId}:${entry.path.join('/')}`}
                    className="rounded-lg bg-ivory-50/80 px-3 py-2 font-mono text-[10px] leading-relaxed text-ink-600"
                  >
                    <span className="break-all">{entry.path.join(' → ')}</span>
                    <span className="ml-1 text-ink-400">
                      · depth {entry.depth}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
              Content
            </h3>
            <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-linen-border/70 bg-ivory-50/70 p-3 text-xs leading-relaxed text-ink-700">
              {document.content || 'No content returned.'}
            </p>
          </section>
        </>
      )}

      <div className="flex items-center gap-2 border-t border-linen-border pt-3 text-[10px] text-ink-400">
        <span>Created {formatDate(isSource ? node.source.createdAt : document.createdAt)}</span>
        <span aria-hidden="true">·</span>
        <span>Updated {formatDate(isSource ? node.source.updatedAt : document.updatedAt)}</span>
      </div>
    </div>
  )
}

export function SourceExplorerPage() {
  const [graphState, setGraphState] = useState(INITIAL_STATE)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedNodeId, setSelectedNodeId] = useState(null)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [classificationFilter, setClassificationFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const fetchGraph = useCallback(async () => {
    const sourcesResponse = await api.getSources()
    const sources = sourcesResponse?.sources || []
    const lineageResults = await Promise.all(
      sources.map(async (source) => [
        source.id,
        await api.getSourceLineage(source.id),
      ]),
    )
    return createGraphData(sources, Object.fromEntries(lineageResults))
  }, [])

  useEffect(() => {
    let active = true
    fetchGraph().then(
      (data) => {
        if (active) setGraphState({ loading: false, data, error: null })
      },
      (error) => {
        if (active) {
          setGraphState({
            loading: false,
            data: null,
            error: error?.message || 'Unable to load source lineage.',
          })
        }
      },
    )
    return () => {
      active = false
    }
  }, [fetchGraph])

  const loadGraph = useCallback(async () => {
    setRefreshing(true)
    setGraphState((current) => ({ ...current, loading: true, error: null }))
    try {
      const data = await fetchGraph()
      setGraphState({ loading: false, data, error: null })
    } catch (error) {
      setGraphState({
        loading: false,
        data: null,
        error: error?.message || 'Unable to load source lineage.',
      })
    } finally {
      setRefreshing(false)
    }
  }, [fetchGraph])

  const graph = graphState.data
  const typeOptions = useMemo(() => {
    if (!graph) return []
    return [...new Set(graph.nodes.map((node) => node.type).filter(Boolean))]
      .sort()
      .map((type) => ({ value: type, label: formatLabel(type) }))
  }, [graph])

  const filteredNodes = useMemo(() => {
    if (!graph) return []
    const query = search.trim().toLowerCase()
    return graph.nodes.filter((node) => {
      if (typeFilter !== 'all' && node.type !== typeFilter) return false
      if (
        classificationFilter !== 'all' &&
        node.classification !== classificationFilter
      ) {
        return false
      }
      if (statusFilter !== 'all' && node.status !== statusFilter) return false
      if (!query) return true

      const roots = node.rootSourceIds
        .map((id) => graph.sourcesById.get(id))
        .filter(Boolean)
      const fields = [
        node.title,
        node.slug,
        node.type,
        node.kind,
        node.recordId,
        ...roots.flatMap((source) => [source.title, source.slug, source.owner]),
      ]
      return fields
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query))
    })
  }, [graph, search, typeFilter, classificationFilter, statusFilter])

  const visibleIds = useMemo(
    () => new Set(filteredNodes.map((node) => node.id)),
    [filteredNodes],
  )
  const visibleEdges = useMemo(
    () =>
      (graph?.edges || []).filter(
        (edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to),
      ),
    [graph, visibleIds],
  )
  const selectedNode = filteredNodes.find(
    (node) => node.id === selectedNodeId,
  )

  const clearFilters = () => {
    setSearch('')
    setTypeFilter('all')
    setClassificationFilter('all')
    setStatusFilter('all')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Source Explorer"
        description="Trace how original records contribute to derived materials, and inspect the source lineage and permission information returned by the archive."
        badge={
          graph && (
            <Badge variant="default" dot>
              {graph.nodes.length} graph nodes
            </Badge>
          )
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadGraph}
            loading={refreshing || graphState.loading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent-200 bg-accent-50 text-accent-700">
              <GitBranch className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Provenance graph</CardTitle>
              <CardDescription>
                Edges follow the backend’s recorded parent-document references. Separate source records remain separate roots.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3">
            <label className="relative block min-w-0">
              <span className="sr-only">Search sources and derived documents</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search title, slug, owner, or identifier…"
                className="h-10 w-full rounded-lg border border-linen-border bg-white pl-9 pr-9 text-sm text-ink-800 placeholder:text-ink-400 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <FilterSelect
                label="Type"
                value={typeFilter}
                onChange={setTypeFilter}
              >
                <option value="all">All types</option>
                {typeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Classification"
                value={classificationFilter}
                onChange={setClassificationFilter}
              >
                <option value="all">All classifications</option>
                <option value="original_source">Original source</option>
                <option value="independent_public_source">
                  Independent public source
                </option>
                <option value="derived_content">Derived content</option>
              </FilterSelect>
              <FilterSelect
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
              >
                <option value="all">All statuses</option>
                <option value="public">Public lineage</option>
                <option value="restricted">Restricted</option>
                <option value="withdrawn">Withdrawn</option>
                <option value="tainted">Tainted derived</option>
              </FilterSelect>
              {(search || typeFilter !== 'all' || classificationFilter !== 'all' || statusFilter !== 'all') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  leftIcon={<X className="h-3.5 w-3.5" />}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-linen-border/70 py-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
              Legend
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-600">
              <span className="h-2.5 w-2.5 rounded-sm border border-accent-600 bg-accent-50" />
              Original source
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-600">
              <span className="h-2.5 w-2.5 rounded-sm border border-sage-700 bg-sage-50" />
              Derived content
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-600">
              <span className="h-2 w-2 rounded-full bg-sage-700" />
              Public lineage
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-600">
              <span className="h-2 w-2 rounded-full bg-[#B47A2A]" />
              Restricted / tainted
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-600">
              <span className="h-2 w-2 rounded-full bg-[#B14348]" />
              Withdrawn
            </span>
          </div>

          {graphState.loading ? (
            <GraphSkeleton />
          ) : graphState.error ? (
            <ErrorState
              title="Could not load provenance graph"
              description={graphState.error}
              onRetry={loadGraph}
            />
          ) : graph.nodes.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No source records available"
              description="The archive returned no source records to explore."
            />
          ) : filteredNodes.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No matching graph nodes"
              description="Try a different search or clear one or more filters."
              action={
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
              <div className="min-w-0">
                <ProvenanceGraph
                  nodes={filteredNodes}
                  edges={visibleEdges}
                  selectedNodeId={selectedNode?.id || null}
                  onSelectNode={setSelectedNodeId}
                />
              </div>
              <Card className="min-w-0 overflow-hidden">
                <CardHeader className="flex items-center gap-2 !px-4 !py-3">
                  {selectedNode?.status === 'tainted' ||
                  selectedNode?.status === 'restricted' ||
                  selectedNode?.status === 'withdrawn' ? (
                    <LockKeyhole className="h-4 w-4 shrink-0 text-[#9A3338]" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-sage-700" />
                  )}
                  <div className="min-w-0">
                    <CardTitle className="text-base">Node details</CardTitle>
                    <CardDescription>
                      Returned archive metadata and recorded provenance.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="max-h-[720px] overflow-y-auto p-4">
                  <SelectedNodeDetails node={selectedNode} graph={graph} />
                </CardContent>
              </Card>
            </div>
          )}

          {!graphState.loading && !graphState.error && graph?.nodes.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-ink-500">
              <span>
                Showing {filteredNodes.length} of {graph.nodes.length} nodes ·{' '}
                {visibleEdges.length} recorded relationships
              </span>
              {graph.nodes.some((node) => node.status === 'tainted') && (
                <span className="inline-flex items-center gap-1 text-[#8A5A19]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Restricted lineage is marked tainted
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
