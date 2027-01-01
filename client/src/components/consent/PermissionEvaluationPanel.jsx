import { useState } from 'react'
import { ArrowRight, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react'
import { api } from '../../services/api'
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
} from '../ui'

const AUDIENCES = [
  { value: 'VISITOR', label: 'Visitor', role: 'visitor', defaultPurpose: 'view' },
  {
    value: 'STAFF_RESEARCHER',
    label: 'Staff Researcher',
    role: 'staff_researcher',
    defaultPurpose: 'research',
  },
  {
    value: 'PUBLIC_EXHIBIT_EDITOR',
    label: 'Public Exhibit Editor',
    role: 'staff_researcher',
    defaultPurpose: 'exhibit',
  },
]

const PURPOSES = [
  { value: 'view', label: 'View' },
  { value: 'research', label: 'Research' },
  { value: 'exhibit', label: 'Exhibition output' },
  { value: 'translate', label: 'Translate' },
  { value: 'chatbot_response', label: 'Chatbot response' },
]

const PERMISSIONS = [
  ['publicUse', 'Public use'],
  ['staffResearchUse', 'Staff research'],
  ['publicTranslation', 'Public translation'],
]

function DecisionPermission({ label, allowed }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-linen-border/70 bg-white px-3 py-2">
      <span className="text-[11px] text-ink-700">{label}</span>
      {allowed ? (
        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-sage-700">
          <CheckCircle2 className="h-3 w-3" />
          Permitted
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#9A3338]">
          <XCircle className="h-3 w-3" />
          Not permitted
        </span>
      )}
    </div>
  )
}

function DecisionResult({ decision }) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        decision.allowed
          ? 'border-sage-200 bg-sage-50/60'
          : 'border-[#E8CACA] bg-[#FBEFEF]/70'
      }`}
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {decision.allowed ? (
            <CheckCircle2 className="h-4 w-4 text-sage-700" />
          ) : (
            <XCircle className="h-4 w-4 text-[#9A3338]" />
          )}
          <span
            className={`text-sm font-semibold ${
              decision.allowed ? 'text-sage-700' : 'text-[#9A3338]'
            }`}
          >
            {decision.allowed ? 'Allowed' : 'Blocked'}
          </span>
        </div>
        <Badge variant={decision.allowed ? 'success' : 'danger'}>
          {decision.audience} · {decision.purpose}
        </Badge>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-ink-800">
        {decision.reason}
      </p>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-linen-border/70 bg-white/80 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-ink-400">
            Source
          </div>
          <div className="mt-0.5 text-xs font-medium text-ink-800">
            {decision.sourceTitle}
          </div>
          <div className="font-mono text-[10px] text-ink-400">
            {decision.sourceSlug} · {decision.sourceId}
          </div>
        </div>
        <div className="rounded-lg border border-linen-border/70 bg-white/80 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-ink-400">
            Evaluated role &amp; consent
          </div>
          <div className="mt-0.5 text-xs text-ink-800">
            {decision.role} ·{' '}
            {decision.consentVersion == null
              ? decision.consentStatus || 'No consent version'
              : `v${decision.consentVersion} · ${decision.consentStatus}`}
          </div>
          <div className="text-[10px] text-ink-500">
            {decision.consentRequired
              ? 'Individual consent required'
              : 'Independent source; individual consent not required'}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {PERMISSIONS.map(([key, label]) => (
          <DecisionPermission
            key={key}
            label={label}
            allowed={Boolean(decision.permissions?.[key])}
          />
        ))}
      </div>
    </div>
  )
}

export function PermissionEvaluationPanel({ sourcesState, onRetrySources }) {
  const [sourceId, setSourceId] = useState('')
  const [audience, setAudience] = useState('VISITOR')
  const [purpose, setPurpose] = useState('view')
  const [evaluationState, setEvaluationState] = useState({
    loading: false,
    data: null,
    error: null,
  })

  const sources = sourcesState.data?.sources || []
  const selectedSourceId = sourceId || sources[0]?.id || ''
  const audienceInfo =
    AUDIENCES.find((option) => option.value === audience) || AUDIENCES[0]

  const clearResult = () =>
    setEvaluationState({ loading: false, data: null, error: null })

  const runEvaluation = async () => {
    if (!selectedSourceId) return
    setEvaluationState({ loading: true, data: null, error: null })
    try {
      const decision = await api.evaluateSourceAccess(selectedSourceId, {
        audience,
        role: audienceInfo.role,
        purpose,
      })
      setEvaluationState({ loading: false, data: decision, error: null })
    } catch (error) {
      setEvaluationState({
        loading: false,
        data: null,
        error: error?.message || 'Unable to evaluate source access.',
      })
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent-200 bg-accent-50 text-accent-700">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <CardTitle>Permission evaluation</CardTitle>
            <CardDescription>
              Ask the backend permission engine for a current source, audience, and purpose decision.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {sourcesState.loading ? (
          <div
            className="h-24 animate-pulse rounded-lg border border-linen-border bg-ivory-50/70"
            role="status"
            aria-label="Loading source choices"
          />
        ) : sourcesState.error ? (
          <ErrorState
            title="Source choices unavailable"
            description={sourcesState.error}
            onRetry={onRetrySources}
          />
        ) : sources.length === 0 ? (
          <EmptyState
            title="No sources available to evaluate"
            description="The archive did not return any sources."
            className="py-8"
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-ink-700">
                  Source record
                </span>
                <select
                  value={selectedSourceId}
                  onChange={(event) => {
                    setSourceId(event.target.value)
                    clearResult()
                  }}
                  className="h-10 w-full rounded-lg border border-linen-border bg-white px-3 text-xs text-ink-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
                >
                  {sources.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.title}
                      {source.isIndependentPublicSource
                        ? ' · Independent public'
                        : source.accessPermissions?.consentRequired
                          ? ' · Consent tracked'
                          : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-ink-700">
                  Audience
                </span>
                <select
                  value={audience}
                  onChange={(event) => {
                    const nextAudience = AUDIENCES.find(
                      (option) => option.value === event.target.value,
                    )
                    setAudience(event.target.value)
                    setPurpose(nextAudience?.defaultPurpose || 'view')
                    clearResult()
                  }}
                  className="h-10 w-full rounded-lg border border-linen-border bg-white px-3 text-xs text-ink-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
                >
                  {AUDIENCES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-ink-700">
                  Requested purpose
                </span>
                <select
                  value={purpose}
                  onChange={(event) => {
                    setPurpose(event.target.value)
                    clearResult()
                  }}
                  className="h-10 w-full rounded-lg border border-linen-border bg-white px-3 text-xs text-ink-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
                >
                  {PURPOSES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-ink-700">
                  Role sent to policy engine
                </span>
                <div className="flex h-10 items-center rounded-lg border border-linen-border bg-ivory-50 px-3 text-xs text-ink-700">
                  {audienceInfo.role}
                </div>
              </div>
            </div>

            {audience === 'PUBLIC_EXHIBIT_EDITOR' && (
              <div className="flex items-start gap-2 rounded-lg border border-[#EBD7B7] bg-[#FBF4E8]/70 p-3 text-[11px] leading-relaxed text-[#765017]">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <p>
                  Public Exhibit Editor is evaluated as public output even with
                  the staff-research role. The backend decides access from the
                  selected audience and purpose; staff credentials do not
                  override public consent.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[10.5px] text-ink-500">
                Independent public records are evaluated using their source permissions,
                not treated as missing-consent failures.
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={runEvaluation}
                loading={evaluationState.loading}
                disabled={!selectedSourceId}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Evaluate access
              </Button>
            </div>
          </>
        )}

        {evaluationState.error && (
          <ErrorState
            title="Permission evaluation failed"
            description={evaluationState.error}
            onRetry={runEvaluation}
            className="py-8"
          />
        )}
        {evaluationState.data && (
          <DecisionResult decision={evaluationState.data} />
        )}
      </CardContent>
    </Card>
  )
}
