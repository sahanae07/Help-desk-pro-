const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getToken() {
  return localStorage.getItem('hd_token');
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('hd_token', token);
  } else {
    localStorage.removeItem('hd_token');
  }
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest(path, { method = 'GET', body, headers = {}, isFormData = false } = {}) {
  const token = getToken();
  const reqHeaders = { ...headers };

  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  let reqBody = body;
  if (body && !isFormData && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json';
    reqBody = JSON.stringify(body);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: reqHeaders,
    body: reqBody,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message = (data && typeof data === 'object' && data.error) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data);
  }

  return data;
}

export async function downloadAttachment(ticketId, attachmentId, originalName, inline = false) {
  const token = getToken();
  const query = inline ? '?inline=1' : '';
  const res = await fetch(`${API_BASE}/tickets/${ticketId}/attachments/${attachmentId}/download${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const json = await res.json();
      if (json.error) message = json.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);

  if (inline) {
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = originalName || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  }
}

export const api = {
  // Auth
  login: (email, password) => apiRequest('/auth/login', { method: 'POST', body: { email, password } }),
  register: (name, email, password) => apiRequest('/auth/register', { method: 'POST', body: { name, email, password } }),
  me: () => apiRequest('/auth/me'),

  // Categories
  getCategories: (includeInactive = false) =>
    apiRequest(`/categories${includeInactive ? '?includeInactive=true' : ''}`),
  createCategory: (payload) => apiRequest('/categories', { method: 'POST', body: payload }),
  updateCategory: (id, payload) => apiRequest(`/categories/${id}`, { method: 'PATCH', body: payload }),
  deleteCategory: (id) => apiRequest(`/categories/${id}`, { method: 'DELETE' }),

  // Users
  getAgents: () => apiRequest('/users/agents'),
  getUsers: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return apiRequest(`/users${qs ? `?${qs}` : ''}`);
  },
  createUser: (payload) => apiRequest('/users', { method: 'POST', body: payload }),
  updateUser: (id, payload) => apiRequest(`/users/${id}`, { method: 'PATCH', body: payload }),

  // Tickets
  getTickets: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return apiRequest(`/tickets${qs ? `?${qs}` : ''}`);
  },
  getTicket: (id) => apiRequest(`/tickets/${encodeURIComponent(id)}`),
  createTicket: (formData) =>
    apiRequest('/tickets', { method: 'POST', body: formData, isFormData: true }),
  takeTicket: (id) => apiRequest(`/tickets/${id}/take`, { method: 'POST' }),
  assignTicket: (id, agentId, note) =>
    apiRequest(`/tickets/${id}/assign`, { method: 'POST', body: { agentId, note } }),
  updatePriority: (id, priority, note) =>
    apiRequest(`/tickets/${id}/priority`, { method: 'PATCH', body: { priority, note } }),
  updateStatus: (id, status, note) =>
    apiRequest(`/tickets/${id}/status`, { method: 'PATCH', body: { status, note } }),
  addMessage: (id, formData) =>
    apiRequest(`/tickets/${id}/messages`, { method: 'POST', body: formData, isFormData: true }),
  uploadAttachment: (id, formData) =>
    apiRequest(`/tickets/${id}/attachments`, { method: 'POST', body: formData, isFormData: true }),

  // Dashboard & Audit
  getDashboard: () => apiRequest('/dashboard'),
  getAuditLogs: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return apiRequest(`/audit${qs ? `?${qs}` : ''}`);
  },
};
