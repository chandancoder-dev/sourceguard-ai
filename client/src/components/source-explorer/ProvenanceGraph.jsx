import { useMemo } from 'react'

const NODE_WIDTH = 224
const NODE_HEIGHT = 96
const COLUMN_GAP = 92
const ROW_GAP = 28
const PADDING = 30

const getStatusColor = (status) => {
  if (status === 'withdrawn') return '#B14348'
  if (status === 'restricted' || status === 'tainted') return '#B47A2A'
  return '#2B664B'
}

const getNodeAccent = (node) => {
  if (node.status === 'withdrawn') return '#B14348'
  if (node.status === 'restricted' || node.status === 'tainted') return '#B47A2A'
  return node.classification === 'derived_content' ? '#2B664B' : '#1F5F7A'
}

export function ProvenanceGraph({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
}) {
  const graph = useMemo(() => {
    const columns = new Map()
    for (const node of nodes) {
      const depth = Number.isFinite(node.depth) ? node.depth : 0
      if (!columns.has(depth)) columns.set(depth, [])
      columns.get(depth).push(node)
    }

    const depths = [...columns.keys()].sort((a, b) => a - b)
    const maxRows = Math.max(1, ...[...columns.values()].map((items) => items.length))
    const width =
      PADDING * 2 +
      depths.length * NODE_WIDTH +
      Math.max(0, depths.length - 1) * COLUMN_GAP
    const height =
      PADDING * 2 +
      maxRows * NODE_HEIGHT +
      Math.max(0, maxRows - 1) * ROW_GAP
    const positionedNodes = []
    const positionById = new Map()

    depths.forEach((depth, columnIndex) => {
      const items = columns.get(depth)
      const stackHeight =
        items.length * NODE_HEIGHT +
        Math.max(0, items.length - 1) * ROW_GAP
      const startY = (height - stackHeight) / 2
      items.forEach((node, rowIndex) => {
        const positioned = {
          ...node,
          x: PADDING + columnIndex * (NODE_WIDTH + COLUMN_GAP),
          y: startY + rowIndex * (NODE_HEIGHT + ROW_GAP),
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
        }
        positionedNodes.push(positioned)
        positionById.set(node.id, positioned)
      })
    })

    const positionedEdges = edges
      .map((edge) => {
        const from = positionById.get(edge.from)
        const to = positionById.get(edge.to)
        if (!from || !to) return null
        return {
          ...edge,
          x1: from.x + from.width,
          y1: from.y + from.height / 2,
          x2: to.x,
          y2: to.y + to.height / 2,
        }
      })
      .filter(Boolean)

    return { nodes: positionedNodes, edges: positionedEdges, width, height }
  }, [nodes, edges])

  const connectedNodeIds = useMemo(() => {
    if (!selectedNodeId) return new Set()
    const adjacency = new Map()
    for (const edge of graph.edges) {
      if (!adjacency.has(edge.from)) adjacency.set(edge.from, [])
      if (!adjacency.has(edge.to)) adjacency.set(edge.to, [])
      adjacency.get(edge.from).push(edge.to)
      adjacency.get(edge.to).push(edge.from)
    }

    const connected = new Set([selectedNodeId])
    const pending = [selectedNodeId]
    while (pending.length > 0) {
      const current = pending.pop()
      for (const neighbor of adjacency.get(current) || []) {
        if (connected.has(neighbor)) continue
        connected.add(neighbor)
        pending.push(neighbor)
      }
    }
    return connected
  }, [graph.edges, selectedNodeId])

  return (
    <div
      className="overflow-auto rounded-xl border border-linen-border/90"
      style={{
        backgroundColor: '#fcfbf9',
        backgroundImage: 'radial-gradient(#d8d0c1 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      }}
      aria-label="Interactive source provenance graph"
    >
      <div
        className="relative"
        style={{ width: graph.width, height: graph.height }}
      >
        <svg
          className="pointer-events-none absolute inset-0"
          width={graph.width}
          height={graph.height}
          aria-hidden="true"
        >
          {graph.edges.map((edge) => {
            const midX = (edge.x1 + edge.x2) / 2
            const path = `M ${edge.x1} ${edge.y1} C ${midX} ${edge.y1}, ${midX} ${edge.y2}, ${edge.x2} ${edge.y2}`
            const isConnected =
              !selectedNodeId ||
              (connectedNodeIds.has(edge.from) &&
                connectedNodeIds.has(edge.to))
            return (
              <g key={edge.id} opacity={isConnected ? 1 : 0.16}>
                <path
                  d={path}
                  fill="none"
                  stroke={isConnected ? '#7A756C' : '#B8B1A5'}
                  strokeWidth={isConnected ? 1.8 : 1.2}
                />
                <circle cx={edge.x1} cy={edge.y1} r="2.5" fill="#1F5F7A" />
                <circle cx={edge.x2} cy={edge.y2} r="2.5" fill="#2B664B" />
              </g>
            )
          })}
        </svg>

        {graph.nodes.map((node) => {
          const selected = node.id === selectedNodeId
          const connected =
            !selectedNodeId || connectedNodeIds.has(node.id)
          const accent = getNodeAccent(node)
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node.id)}
              aria-pressed={selected}
              aria-label={`${node.title}, ${node.kind}, ${node.statusLabel}`}
              title={`${node.title} · ${node.statusLabel}`}
              style={{
                left: node.x,
                top: node.y,
                width: node.width,
                height: node.height,
                borderColor: selected ? '#1F5F7A' : '#E4DDD0',
                opacity: connected ? 1 : 0.38,
              }}
              className={[
                'absolute overflow-hidden rounded-lg border bg-white text-left shadow-[0_1px_2px_rgba(28,25,23,0.06)] transition-all',
                'hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(28,25,23,0.10)] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-600',
                selected ? 'z-[1] ring-2 ring-accent-600/20' : '',
              ].join(' ')}
            >
              <span
                className="block h-[3px] w-full"
                style={{ backgroundColor: accent }}
              />
              <span className="flex h-[calc(100%-3px)] flex-col justify-between px-3 py-2">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[9px] uppercase tracking-wider text-ink-400">
                    {node.kind}
                  </span>
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: getStatusColor(node.status) }}
                    aria-hidden="true"
                  />
                </span>
                <span className="truncate text-[12px] font-semibold leading-tight text-ink-950">
                  {node.title}
                </span>
                <span className="truncate text-[10px] font-medium text-ink-600">
                  {node.statusLabel}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
