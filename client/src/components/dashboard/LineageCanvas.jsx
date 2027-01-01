import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, GitBranch } from 'lucide-react'
import { Badge, Card, CardContent, EmptyState, ErrorState } from '../ui'
import { SectionListSkeleton } from './DashboardSkeletons'

const buildGraphFromLineages = (sources, lineagesBySourceId) => {
  const nodesMap = new Map()
  const edges = []
  const edgeKeys = new Set()

  // Layer 0: root sources
  for (const source of sources) {
    const lineage = lineagesBySourceId[source.id]
    const consent = lineage?.consent
    const isRestricted =
      Boolean(source.accessPermissions?.consentRequired) &&
      source.accessPermissions?.publicAccess === false

    nodesMap.set(source.id, {
      id: source.id,
      slug: source.slug,
      title: source.title,
      kind: source.isIndependentPublicSource ? 'Independent Source' : 'Source',
      subtitle: source.isIndependentPublicSource
        ? 'Public Record'
        : source.owner
          ? `Owner: ${source.owner}`
          : 'Original Source',
      depth: 0,
      status: isRestricted ? 'restricted' : 'permitted',
      statusLabel: isRestricted
        ? 'PUBLIC REVOKED'
        : source.isIndependentPublicSource
          ? 'PUBLIC'
          : consent
            ? 'PUBLIC & STAFF'
            : 'ACTIVE',
      meta: consent ? `v${consent.consentVersion} · ${consent.status.replace(/_/g, ' ')}` : 'No consent required',
      raw: source,
    })
  }

  // Layers 1..N: derived documents from real lineage API responses
  for (const source of sources) {
    const lineage = lineagesBySourceId[source.id]
    const derivedDocs = lineage?.derivedDocuments || []
    const rootIsRestricted =
      Boolean(source.accessPermissions?.consentRequired) &&
      source.accessPermissions?.publicAccess === false

    for (const doc of derivedDocs) {
      const existing = nodesMap.get(doc.id)
      const maxDepth = (doc.sourceLineage || []).reduce(
        (acc, entry) => Math.max(acc, entry.depth || 1),
        1,
      )

      if (!existing) {
        nodesMap.set(doc.id, {
          id: doc.id,
          slug: doc.slug,
          title: doc.title,
          kind: doc.documentType.replace(/_/g, ' '),
          subtitle: `${doc.sourceIds.length} root source${doc.sourceIds.length === 1 ? '' : 's'}`,
          depth: maxDepth,
          status: rootIsRestricted ? 'restricted' : 'synced',
          statusLabel: rootIsRestricted ? 'TAINTED' : 'SYNCED',
          meta: (doc.sourceLineage || [])
            .map((entry) => entry.path.join(' → '))
            .join(' | '),
          sourceIds: doc.sourceIds,
          raw: doc,
        })
      } else if (rootIsRestricted) {
        existing.status = 'restricted'
        existing.statusLabel = 'TAINTED'
      }

      for (const parent of doc.parentDocumentIds || []) {
        const edgeKey = `${parent.documentId}->${doc.id}`
        if (!edgeKeys.has(edgeKey)) {
          edgeKeys.add(edgeKey)
          edges.push({
            from: parent.documentId,
            to: doc.id,
            tainted: rootIsRestricted,
          })
        }
      }
    }
  }

  // Group into columns by depth and assign deterministic layout coordinates
  const columns = new Map()
  for (const node of nodesMap.values()) {
    if (!columns.has(node.depth)) columns.set(node.depth, [])
    columns.get(node.depth).push(node)
  }

  const sortedDepths = Array.from(columns.keys()).sort((a, b) => a - b)
  const NODE_W = 196
  const NODE_H = 82
  const COL_GAP = 64
  const ROW_GAP = 28
  const PAD_X = 28
  const PAD_Y = 26

  let maxRows = 1
  for (const list of columns.values()) {
    maxRows = Math.max(maxRows, list.length)
  }

  const canvasW =
    PAD_X * 2 + sortedDepths.length * NODE_W + Math.max(0, sortedDepths.length - 1) * COL_GAP
  const canvasH = PAD_Y * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP

  const positionedNodes = []
  const posById = new Map()

  sortedDepths.forEach((depth, colIdx) => {
    const colNodes = columns.get(depth)
    const colTotalH = colNodes.length * NODE_H + Math.max(0, colNodes.length - 1) * ROW_GAP
    const startY = (canvasH - colTotalH) / 2
    const x = PAD_X + colIdx * (NODE_W + COL_GAP)

    colNodes.forEach((node, rowIdx) => {
      const y = startY + rowIdx * (NODE_H + ROW_GAP)
      const positioned = { ...node, x, y, w: NODE_W, h: NODE_H }
      positionedNodes.push(positioned)
      posById.set(node.id, positioned)
    })
  })

  const positionedEdges = edges
    .map((edge) => {
      const from = posById.get(edge.from)
      const to = posById.get(edge.to)
      if (!from || !to) return null
      return {
        ...edge,
        x1: from.x + from.w,
        y1: from.y + from.h / 2,
        x2: to.x,
        y2: to.y + to.h / 2,
      }
    })
    .filter(Boolean)

  return { nodes: positionedNodes, edges: positionedEdges, width: canvasW, height: canvasH }
}

export function LineageCanvas({
  sources,
  lineagesBySourceId,
  loading,
  error,
  selectedNodeId,
  onSelectNode,
  onRetry,
}) {
  const graph = useMemo(
    () => buildGraphFromLineages(sources, lineagesBySourceId),
    [sources, lineagesBySourceId],
  )

  const selectedNode =
    graph.nodes.find((node) => node.id === selectedNodeId) ||
    graph.nodes.find((node) => node.slug === 'tour-caption') ||
    graph.nodes[0] ||
    null

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-linen-border/80 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <GitBranch className="h-4 w-4 text-accent-600 shrink-0" />
            <span className="text-[13px] font-medium text-ink-900 truncate">
              Interactive Provenance Lineage
            </span>
            <span className="hidden sm:inline text-xs text-ink-400">
              (Click any node to inspect)
            </span>
          </div>
          <Link
            to="/sources"
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-700 hover:text-accent-800 shrink-0"
          >
            Source Explorer
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <CardContent className="p-4 sm:p-5 bg-white">
          {loading ? (
            <SectionListSkeleton rows={3} />
          ) : error ? (
            <ErrorState
              title="Could not load provenance lineage"
              description={error}
              onRetry={onRetry}
            />
          ) : graph.nodes.length === 0 ? (
            <EmptyState
              title="No lineage records available"
              description="Seed the museum archive to inspect source provenance relationships."
            />
          ) : (
            <div
              className="rounded-xl border border-linen-border/90 overflow-x-auto"
              style={{
                backgroundColor: '#fcfbf9',
                backgroundImage:
                  'radial-gradient(#d8d0c1 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            >
              <div
                className="relative mx-auto"
                style={{ width: graph.width, minHeight: graph.height }}
              >
                <svg
                  className="absolute inset-0 pointer-events-none"
                  width={graph.width}
                  height={graph.height}
                  aria-hidden="true"
                >
                  {graph.edges.map((edge, idx) => {
                    const midX = (edge.x1 + edge.x2) / 2
                    const path = `M ${edge.x1} ${edge.y1} C ${midX} ${edge.y1}, ${midX} ${edge.y2}, ${edge.x2} ${edge.y2}`
                    return (
                      <g key={idx}>
                        <path
                          d={path}
                          fill="none"
                          stroke={edge.tainted ? '#c45e62' : '#7a756c'}
                          strokeWidth="1.4"
                          strokeDasharray={edge.tainted ? '4 3' : undefined}
                        />
                        <circle
                          cx={edge.x1}
                          cy={edge.y1}
                          r="2.5"
                          fill={edge.tainted ? '#9a3338' : '#1f5f7a'}
                        />
                        <circle
                          cx={edge.x2}
                          cy={edge.y2}
                          r="2.5"
                          fill={edge.tainted ? '#9a3338' : '#1f5f7a'}
                        />
                      </g>
                    )
                  })}
                </svg>

                {graph.nodes.map((node) => {
                  const isSelected = selectedNode?.id === node.id
                  const isRestricted = node.status === 'restricted'
                  const topBarClass = isRestricted
                    ? 'bg-[#b14348]'
                    : node.depth === 0
                      ? 'bg-accent-600'
                      : 'bg-sage-700'

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onSelectNode(node.id)}
                      style={{
                        left: node.x,
                        top: node.y,
                        width: node.w,
                        height: node.h,
                      }}
                      className={[
                        'absolute text-left rounded-lg bg-white overflow-hidden transition-all duration-150 cursor-pointer border',
                        'shadow-[0_1px_2px_rgba(28,25,23,0.06)] hover:shadow-[0_4px_12px_rgba(28,25,23,0.09)]',
                        isSelected
                          ? 'border-accent-600 ring-2 ring-accent-600/20'
                          : isRestricted
                            ? 'border-[#d8a3a6]'
                            : 'border-linen-strong',
                      ].join(' ')}
                    >
                      <div className={`h-[3px] w-full ${topBarClass}`} />
                      <div className="px-3 py-2 flex flex-col justify-between h-[calc(100%-3px)]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9.5px] font-mono uppercase tracking-wider text-ink-400 truncate">
                            {node.kind}
                          </span>
                        </div>
                        <div className="text-[12.5px] font-semibold text-ink-950 truncate leading-tight">
                          {node.title}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              isRestricted ? 'bg-[#b14348]' : 'bg-sage-700'
                            }`}
                          />
                          <span
                            className={`text-[10px] font-medium truncate ${
                              isRestricted ? 'text-[#9a3338]' : 'text-sage-700'
                            }`}
                          >
                            {node.statusLabel}
                          </span>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected node compact inspector card */}
      {selectedNode && (
        <Card className="px-5 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] font-mono text-ink-400">
                  {selectedNode.slug}
                </span>
                <span className="text-sm font-semibold text-ink-950">
                  {selectedNode.title}
                </span>
                <Badge
                  variant={selectedNode.status === 'restricted' ? 'danger' : 'success'}
                  dot
                >
                  {selectedNode.statusLabel}
                </Badge>
              </div>
              <p className="text-[11px] font-mono text-ink-500 mt-1.5 truncate">
                {selectedNode.meta}
              </p>
            </div>
            <Link
              to="/sources"
              className="text-xs font-medium text-accent-700 hover:text-accent-800 whitespace-nowrap shrink-0"
            >
              Inspect lineage →
            </Link>
          </div>
        </Card>
      )}
    </div>
  )
}
