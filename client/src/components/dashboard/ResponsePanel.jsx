import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Lock, ShieldAlert } from 'lucide-react'
import { api } from '../../services/api'
import { Badge, Card, ErrorState } from '../ui'
import { SkeletonBlock } from './DashboardSkeletons'

const AUDIENCE_TABS = [
  { key: 'VISITOR', label: 'Visitor', role: 'visitor', purpose: 'view' },
  {
    key: 'STAFF_RESEARCHER',
    label: 'Researcher',
    role: 'staff_researcher',
    purpose: 'research',
  },
  {
    key: 'PUBLIC_EXHIBIT_EDITOR',
    label: 'Exhibit Editor',
    role: 'staff_researcher',
    purpose: 'exhibit',
  },
]

const SAMPLE_QUESTION =
  'Was there a ferry at six, and why did people carry blue ribbons?'

export function ResponsePanel({ refreshToken }) {
  const [activeAudience, setActiveAudience] = useState('VISITOR')
  const [traceOpen, setTraceOpen] = useState(true)
  const [state, setState] = useState({ loading: true, data: null, error: null })

  const activeTab =
    AUDIENCE_TABS.find((tab) => tab.key === activeAudience) || AUDIENCE_TABS[0]

  useEffect(() => {
    let active = true

    api
      .queryRetrieval({
        query: SAMPLE_QUESTION,
        audience: activeTab.key,
        role: activeTab.role,
        purpose: activeTab.purpose,
      })
      .then((data) => {
        if (active) setState({ loading: false, data, error: null })
      })
      .catch((error) => {
        if (active) {
          setState({
            loading: false,
            data: null,
            error: error?.message || 'Unable to run live retrieval query.',
          })
        }
      })

    return () => {
      active = false
    }
  }, [activeTab.key, activeTab.role, activeTab.purpose, refreshToken])

  const responseData = state.data
  const restrictedCount = responseData?.restrictedSourceIds?.length || 0
  const references = responseData?.references || []
  const facts = responseData?.facts || []

  return (
    <Card className="flex flex-col h-full overflow-hidden">
      {/* Audience segmented tabs + context pill */}
      <div className="px-5 pt-4 pb-3 border-b border-linen-border/80 flex flex-wrap items-center justify-between gap-2.5 bg-white">
        <div
          className="inline-flex items-center p-0.5 rounded-lg bg-ivory-100 border border-linen-border"
          role="tablist"
          aria-label="Output audience"
        >
          {AUDIENCE_TABS.map((tab) => {
            const isActive = tab.key === activeAudience
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setState({ loading: true, data: null, error: null })
                  setActiveAudience(tab.key)
                }}
                className={[
                  'px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                  isActive
                    ? 'bg-white text-ink-950 border border-linen-border shadow-[0_1px_2px_rgba(28,25,23,0.05)]'
                    : 'text-ink-500 hover:text-ink-900 border border-transparent',
                ].join(' ')}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <Badge variant="default" dot>
          {activeTab.label} → {activeTab.purpose}
        </Badge>
      </div>

      {/* Rendered response body */}
      <div className="p-5 flex-1 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-400">
            Rendered Response
          </span>

          {!state.loading && responseData && (
            <Badge
              variant={restrictedCount > 0 ? 'warning' : 'success'}
              dot
            >
              {restrictedCount > 0
                ? `${restrictedCount} Restricted Excluded`
                : `Permitted · ${references.length} Source${references.length === 1 ? '' : 's'}`}
            </Badge>
          )}
        </div>

        {state.loading ? (
          <div className="rounded-xl border border-linen-border bg-ivory-50/60 p-4 space-y-2.5">
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-4 w-11/12" />
            <SkeletonBlock className="h-4 w-2/3" />
          </div>
        ) : state.error ? (
          <ErrorState
            title="Live retrieval unavailable"
            description={state.error}
          />
        ) : (
          <div className="rounded-xl border border-linen-border bg-ivory-50/70 p-4">
            <p className="text-[13.5px] leading-[1.65] text-ink-900">
              {responseData?.answer}
            </p>
            {references.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-linen-border/70">
                {references.map((ref) => (
                  <span
                    key={ref.sourceId}
                    className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-linen-border font-mono text-[10.5px] text-ink-600"
                  >
                    {ref.title}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Internal Policy Trace */}
        <div className="rounded-xl border border-linen-border overflow-hidden bg-white">
          <button
            type="button"
            onClick={() => setTraceOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-ivory-50/80 border-b border-linen-border/80 text-left cursor-pointer hover:bg-ivory-100/80 transition-colors"
          >
            <span className="inline-flex items-center gap-2 text-xs font-medium text-ink-700">
              <Lock className="h-3.5 w-3.5 text-ink-500" />
              Internal Policy Trace
            </span>
            <span className="text-[11px] font-medium text-ink-500">
              {traceOpen ? 'Hide' : 'Show'}
            </span>
          </button>

          {traceOpen && (
            <div className="divide-y divide-linen-border/70">
              {state.loading ? (
                <div className="p-3.5 space-y-2">
                  <SkeletonBlock className="h-3.5 w-full" />
                  <SkeletonBlock className="h-3.5 w-4/5" />
                </div>
              ) : responseData ? (
                <>
                  {facts.map((item, idx) => (
                    <div
                      key={`${item.sourceId}-${idx}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-[11.5px]"
                    >
                      <span className="font-mono text-ink-700 truncate">
                        {item.sourceSlug}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-sage-700 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="h-3 w-3" />
                        PASS · {item.classification === 'independent_public_source' ? 'public' : 'consent'}
                      </span>
                    </div>
                  ))}
                  {restrictedCount > 0 && (
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-[11.5px] bg-[#FBEFEF]/50">
                      <span className="font-mono text-[#9A3338] truncate">
                        restricted_sources
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[#9A3338] whitespace-nowrap shrink-0">
                        <ShieldAlert className="h-3 w-3" />
                        BLOCKED ({restrictedCount})
                      </span>
                    </div>
                  )}
                  <div className="px-4 py-2.5 text-[11px] text-ink-500 leading-relaxed bg-ivory-50/40">
                    {responseData.explanation}
                  </div>
                </>
              ) : (
                <div className="px-4 py-3 text-xs text-ink-400">
                  Run a query to inspect live policy decisions.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3 border-t border-linen-border/80 bg-ivory-50/60 flex items-center justify-between gap-3">
        <span className="text-[11px] text-ink-500 truncate">
          {responseData?.cacheHit ? 'Served from validated cache' : 'Live permission check active'}
        </span>
        <Link
          to="/assistant"
          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-700 hover:text-accent-800 whitespace-nowrap shrink-0"
        >
          Open AI Assistant
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </Card>
  )
}
