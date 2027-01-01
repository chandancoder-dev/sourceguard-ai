export const getAuditOutcome = (log) => {
  if (log?.accessDecision) return log.accessDecision
  if (typeof log?.metadata?.allowed === 'boolean') {
    return log.metadata.allowed ? 'ALLOWED' : 'DENIED'
  }
  return null
}

export const getAuditDecisionVariant = (decision) => {
  if (decision === 'ALLOWED') return 'success'
  if (decision === 'DENIED') return 'danger'
  if (decision === 'INVALIDATED' || decision === 'EXPIRED') return 'warning'
  if (decision === 'CREATED') return 'primary'
  return 'neutral'
}
