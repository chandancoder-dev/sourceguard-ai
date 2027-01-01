const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status = 0, code = 'NETWORK_ERROR') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const chatHeaders = (audience, subjectId) => ({
  ...(audience ? { 'x-demo-audience': audience } : {}),
  ...(subjectId ? { 'x-demo-subject': subjectId } : {}),
})

async function request(path, options = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || 10000)

  try {
    const requestOptions = { ...options }
    delete requestOptions.timeoutMs
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...requestOptions,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
      signal: options.signal || controller.signal,
    })

    const contentType = response.headers.get('content-type') || ''
    const payload = contentType.includes('application/json')
      ? await response.json()
      : null

    if (!response.ok) {
      throw new ApiError(
        payload?.message || `Request failed with status ${response.status}.`,
        response.status,
        payload?.code || 'HTTP_ERROR',
      )
    }

    return payload
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }
    if (error?.name === 'AbortError') {
      throw new ApiError('Request timed out. Please try again.', 408, 'TIMEOUT')
    }
    throw new ApiError(
      'Unable to reach the SourceGuard API. Make sure the backend server is running on port 5000.',
      0,
      'NETWORK_ERROR',
    )
  } finally {
    clearTimeout(timeoutId)
  }
}

export const api = {
  getHealth: () => request('/api/health'),
  getArchiveStats: () => request('/api/archive/stats'),
  getSources: () => request('/api/sources'),
  getSourceById: (id) => request(`/api/sources/${encodeURIComponent(id)}`),
  getSourceLineage: (id) => request(`/api/sources/${encodeURIComponent(id)}/lineage`),
  getConsents: () => request('/api/consent'),
  getConsentBySourceId: (sourceId) =>
    request(`/api/consent/${encodeURIComponent(sourceId)}`),
  getConsentHistory: (sourceId) =>
    request(`/api/consent/${encodeURIComponent(sourceId)}/history`),
  withdrawPublicConsent: (sourceId, payload) =>
    request(`/api/consent/${encodeURIComponent(sourceId)}/withdraw-public`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  evaluateSourceAccess: (sourceId, payload) =>
    request(`/api/consent/${encodeURIComponent(sourceId)}/evaluate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createChatSession: (payload) =>
    request('/api/chat/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listChatSessions: ({ audience, subjectId } = {}) => {
    const query = new URLSearchParams()
    if (audience) query.set('audience', audience)
    if (subjectId) query.set('subjectId', subjectId)
    const suffix = query.toString()
    return request(`/api/chat/sessions${suffix ? `?${suffix}` : ''}`)
  },
  getChatSession: (sessionId, audience, subjectId) =>
    request(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
      headers: chatHeaders(audience, subjectId),
    }),
  sendChatMessage: (sessionId, payload, audience, subjectId) =>
    request(`/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`, {
      method: 'POST',
      headers: chatHeaders(audience, subjectId),
      body: JSON.stringify(payload),
    }),
  getChatSessionMessages: (sessionId, audience, subjectId) =>
    request(`/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`, {
      headers: chatHeaders(audience, subjectId),
    }),
  resetChatSession: (sessionId, audience, subjectId) =>
    request(`/api/chat/sessions/${encodeURIComponent(sessionId)}/reset`, {
      method: 'POST',
      headers: chatHeaders(audience, subjectId),
    }),
  deleteChatSession: (sessionId, audience, subjectId) =>
    request(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      headers: chatHeaders(audience, subjectId),
    }),
  getCacheStats: () => request('/api/cache/stats'),
  getAuditLogs: (limit = 8) => request(`/api/audit?limit=${encodeURIComponent(limit)}`),
  getAuditLogById: (id) =>
    request(`/api/audit/${encodeURIComponent(id)}`),
  queryRetrieval: (payload) =>
    request('/api/retrieval/query', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}
