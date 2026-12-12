import api from './axios.js';

// Incident API functions. The backend envelope is { success, data }, so each
// function unwraps and returns `data` only. Errors reach callers already
// normalized by the interceptor in axios.js (message / errors /
// isNetworkError).

// GET /api/incidents?status=&severity=&service=&page=&limit=
// Returns { incidents, pagination: { page, limit, total, totalPages } }
export async function listIncidents({ status, severity, service, page, limit } = {}) {
  const params = {};
  if (status) params.status = status;
  if (severity) params.severity = severity;
  if (service) params.service = service;
  if (page) params.page = page;
  if (limit) params.limit = limit;

  const res = await api.get('/incidents', { params });
  return res.data.data;
}

// GET /api/incidents/:id
export async function getIncident(id) {
  const res = await api.get(`/incidents/${id}`);
  return res.data.data;
}

// POST /api/incidents
export async function createIncident(payload) {
  const res = await api.post('/incidents', payload);
  return res.data.data;
}

// PATCH /api/incidents/:id  (title / description / service / severity)
export async function editIncident(id, payload) {
  const res = await api.patch(`/incidents/${id}`, payload);
  return res.data.data;
}

// PATCH /api/incidents/:id/status  ({ status, resolutionNote? })
export async function changeIncidentStatus(id, payload) {
  const res = await api.patch(`/incidents/${id}/status`, payload);
  return res.data.data;
}

// POST /api/incidents/:id/updates  ({ message, statusChange? })
export async function addIncidentUpdate(id, payload) {
  const res = await api.post(`/incidents/${id}/updates`, payload);
  return res.data.data;
}

// DELETE /api/incidents/:id
export async function deleteIncident(id) {
  const res = await api.delete(`/incidents/${id}`);
  return res.data.data;
}

// GET /api/stats
export async function getStats() {
  const res = await api.get('/stats');
  return res.data.data;
}
