import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Lock,
  X,
  XCircle,
} from 'lucide-react'
import { api } from '../../services/api'
import { Badge, EmptyState, ErrorState, LoadingState } from '../ui'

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

const formatTypeLabel = (type = '') =>
  type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

function PermissionItem({ label, allowed }) {
  return (
    <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-ivory-50/80 border border-linen-border/70">
      <span className="text-xs text-ink-700 font-medium">{label}</span>
      {allowed ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sage-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Allowed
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

function LineageTreeList({ nodes, depth = 0 }) {
  if (!nodes || nodes.length === 0) return null

  return (
    <ul className={depth === 0 ? 'space-y-2' : 'space-y-1.5 mt-1.5 pl-4 border-l border-linen-border'}>
      {nodes.map((node) => (
        <li key={node.id}>
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-ivory-50/80 border border-linen-border/80">
            <div className="min-w-0">
              <div className="text-xs font-medium text-ink-900 truncate">
                {node.title}
              </div>
              <div className="text-[10.5px] font-mono text-ink-400 truncate">
                {node.slug} · {formatTypeLabel(node.documentType)}
              </div>
            </div>
            <Badge variant="neutral">
              {node.sourceIds?.length || 1}{' '}
              {node.sourceIds?.length === 1 ? 'root' : 'roots'}
            </Badge>
          </div>
          {node.children?.length > 0 && (
            <LineageTreeList nodes={node.children} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  )
}

export function SourceDetailDrawer({ sourceId, onClose }) {
  const [detailState, setDetailState] = useState({
    loading: true,
    data: null,
    error: null,
  })
  const [lineageState, setLineageState] = useState({
    loading: true,
    data: null,
    error: null,
  })

  useEffect(() => {
    if (!sourceId) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', handleKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [sourceId, onClose])

  useEffect(() => {
    if (!sourceId) return undefined
    let active = true

    Promise.allSettled([
      api.getSourceById(sourceId),
      api.getSourceLineage(sourceId),
    ]).then(([detailRes, lineageRes]) => {
      if (!active) return

      setDetailState(
        detailRes.status === 'fulfilled'
          ? { loading: false, data: detailRes.value, error: null }
          : {
              loading: false,
              data: null,
              error: detailRes.reason?.message || 'Failed to load source details.',
            },
      )

      setLineageState(
        lineageRes.status === 'fulfilled'
          ? { loading: false, data: lineageRes.value, error: null }
          : {
              loading: false,
              data: null,
              error: lineageRes.reason?.message || 'Failed to load source lineage.',
            },
      )
    })

    return () => {
      active = false
    }
  }, [sourceId])

  if (!sourceId) return null

  const source = detailState.data?.source
  const consent = detailState.data?.consent
  const lineage = lineageState.data
  const isIndependent = Boolean(source?.isIndependentPublicSource)
  const isPublic = Boolean(source?.accessPermissions?.publicAccess)

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-drawer-title"
    >
      <div
        className="fixed inset-0 bg-ink-950/35 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative w-full max-w-xl bg-white border-l border-linen-border shadow-2xl flex flex-col h-full z-10">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-linen-border bg-ivory-50/70 shrink-0">
          <div className="min-w-0">
            <h2
              id="source-drawer-title"
              className="font-serif text-2xl font-medium text-ink-950 truncate"
            >
              {source?.title || 'Source Record'}
            </h2>
            <p className="text-[11px] font-mono text-ink-400 mt-1 truncate">
              {source ? `${source.slug} · ${source.id}` : sourceId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source details"
            className="p-1.5 rounded-lg text-ink-500 hover:text-ink-950 hover:bg-ivory-200/80 transition-colors cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {detailState.loading ? (
            <LoadingState title="Loading source details…" />
          ) : detailState.error ? (
            <ErrorState
              title="Could not load source record"
              description={detailState.error}
            />
          ) : source ? (
            <>
              {/* Classification & Status Badges */}
              <div className="flex flex-wrap gap-2">
                <Badge variant={isIndependent ? 'primary' : 'default'}>
                  {isIndependent ? 'Independent Public Source' : 'Original Source'}
                </Badge>
                <Badge variant="neutral">
                  {formatTypeLabel(source.sourceType)}
                </Badge>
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

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-ivory-50/70 border border-linen-border">
                  <div className="text-[10.5px] uppercase tracking-wider text-ink-400 font-medium">
                    Owner / Contributor
                  </div>
                  <div className="text-sm font-medium text-ink-900 mt-1">
                    {source.owner || '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-ivory-50/70 border border-linen-border">
                  <div className="text-[10.5px] uppercase tracking-wider text-ink-400 font-medium">
                    Status
                  </div>
                  <div className="text-sm font-medium text-ink-900 mt-1 capitalize">
                    {source.status || '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-ivory-50/70 border border-linen-border">
                  <div className="text-[10.5px] uppercase tracking-wider text-ink-400 font-medium">
                    Created
                  </div>
                  <div className="text-xs font-medium text-ink-800 mt-1">
                    {formatDateTime(source.createdAt)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-ivory-50/70 border border-linen-border">
                  <div className="text-[10.5px] uppercase tracking-wider text-ink-400 font-medium">
                    Updated
                  </div>
                  <div className="text-xs font-medium text-ink-800 mt-1">
                    {formatDateTime(source.updatedAt)}
                  </div>
                </div>
              </div>

              {/* Description & Content */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">
                  Description &amp; Record Text
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  {source.description || 'No description provided.'}
                </p>
                {source.content && (
                  <div className="p-4 rounded-xl bg-ivory-50/80 border border-linen-border text-xs text-ink-800 leading-relaxed">
                    {source.content}
                  </div>
                )}
              </div>

              {/* Visibility & Permissions */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">
                    Current Permissions
                  </h3>
                  {consent && (
                    <Badge
                      variant={
                        consent.status === 'active'
                          ? 'success'
                          : consent.status === 'partially_withdrawn'
                            ? 'warning'
                            : 'danger'
                      }
                      dot
                    >
                      v{consent.consentVersion} · {consent.status.replace(/_/g, ' ')}
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <PermissionItem
                    label="Public Access"
                    allowed={Boolean(source.accessPermissions?.publicAccess)}
                  />
                  <PermissionItem
                    label="Staff Research"
                    allowed={Boolean(source.accessPermissions?.staffResearch)}
                  />
                  <PermissionItem
                    label="Translation Allowed"
                    allowed={Boolean(source.accessPermissions?.translationAllowed)}
                  />
                  <PermissionItem
                    label="Consent Required"
                    allowed={Boolean(source.accessPermissions?.consentRequired)}
                  />
                </div>
              </div>
            </>
          ) : null}

          {/* Provenance & Derived Artifacts */}
          <div className="pt-4 border-t border-linen-border space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-accent-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">
                  Provenance &amp; Derived Artifacts
                </h3>
              </div>
              {lineage?.provenanceSummary && (
                <Badge variant="default">
                  {lineage.provenanceSummary.totalDerivedDocuments} derived
                </Badge>
              )}
            </div>

            {lineageState.loading ? (
              <LoadingState title="Loading lineage…" className="py-8" />
            ) : lineageState.error ? (
              <ErrorState
                title="Could not load provenance"
                description={lineageState.error}
              />
            ) : !lineage?.lineageTree || lineage.lineageTree.length === 0 ? (
              <EmptyState
                icon={<GitBranch className="h-4 w-4" />}
                title="Independent source — no derived artifacts"
                description="This root record has no dependent derived documents linked to it."
                className="py-8"
              />
            ) : (
              <div className="space-y-3">
                <LineageTreeList nodes={lineage.lineageTree} />
                {lineage.provenanceSummary?.note && (
                  <p className="text-[11px] text-ink-500 leading-relaxed">
                    {lineage.provenanceSummary.note}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="px-6 py-4 border-t border-linen-border bg-ivory-50/80 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-ink-500">
            Read-only archive inspection
          </span>
          <Link
            to="/sources"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800"
          >
            Open Source Explorer
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>
    </div>
  )
}
