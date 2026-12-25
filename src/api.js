export const API_BASE = '/api/v1'

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) {
    const msg = data?.error || data?.message || `Erro HTTP ${res.status}`
    throw new Error(msg)
  }
  return data
}

export function createAlarm(payload) {
  return request('/alarms', { method: 'POST', body: JSON.stringify(payload) })
}

export function listAlarms(userId) {
  return request(`/alarms?userId=${encodeURIComponent(userId)}`)
}

export function reportLocation(payload) {
  return request('/location-reports', { method: 'POST', body: JSON.stringify(payload) })
}

export function getServiceState() {
  return request('/service-state')
}
