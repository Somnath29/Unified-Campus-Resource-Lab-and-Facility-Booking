const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '/api';

interface RequestConfig {
  params?: Record<string, any>;
  headers?: Record<string, string>;
  responseType?: 'json' | 'blob';
  _retry?: boolean;
}

interface ApiResponse<T = any> {
  data: T;
  status: number;
}

let isRefreshing = false;
let failedQueue: Array<{ resolve: (value?: any) => void; reject: (reason?: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  failedQueue = [];
};

async function request<T = any>(
  method: string,
  url: string,
  body?: any,
  config: RequestConfig = {}
): Promise<ApiResponse<T>> {
  let fullUrl = `${API_BASE_URL}${url}`;
  if (config.params) {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(config.params)) {
      if (v !== undefined && v !== null && v !== '') {
        search.set(k, String(v));
      }
    }
    const qs = search.toString();
    if (qs) fullUrl += (fullUrl.includes('?') ? '&' : '?') + qs;
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = { ...(config.headers || {}) };
  if (isFormData) {
    delete headers['Content-Type'];
  } else if (body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(fullUrl, {
    method,
    credentials: 'include',
    headers,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (
    res.status === 401 &&
    !config._retry &&
    !url.includes('/auth/refresh') &&
    !url.includes('/auth/login') &&
    !url.includes('/auth/me')
  ) {
    if (isRefreshing) {
      await new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      });
      return request<T>(method, url, body, { ...config, _retry: true });
    }
    isRefreshing = true;
    try {
      const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!refreshRes.ok) throw new Error('Refresh failed');
      processQueue(null, null);
      return request<T>(method, url, body, { ...config, _retry: true });
    } catch (refreshError) {
      processQueue(refreshError, null);
      throw refreshError;
    } finally {
      isRefreshing = false;
    }
  }

  let data: any;
  if (config.responseType === 'blob') {
    data = await res.blob();
  } else {
    const text = await res.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed with status ${res.status}`);
    err.response = { status: res.status, data };
    throw err;
  }

  return { data, status: res.status };
}

const client = {
  get: <T = any>(url: string, config?: RequestConfig) => request<T>('GET', url, undefined, config),
  post: <T = any>(url: string, body?: any, config?: RequestConfig) => request<T>('POST', url, body, config),
  put: <T = any>(url: string, body?: any, config?: RequestConfig) => request<T>('PUT', url, body, config),
  patch: <T = any>(url: string, body?: any, config?: RequestConfig) => request<T>('PATCH', url, body, config),
  delete: <T = any>(url: string, config?: RequestConfig) => request<T>('DELETE', url, undefined, config),
};

export default client;

// Auth API
export const authAPI = {
  login: (email: string, password: string) =>
    client.post('/auth/login', { email, password }),
  logout: () => client.post('/auth/logout'),
  logoutAll: () => client.post('/auth/logout-all'),
  me: () => client.get('/auth/me'),
};

// User Management API
export const userAPI = {
  list: (page = 1, limit = 20, filters = {}) =>
    client.get('/admin/users', { params: { page, limit, ...filters } }),
  create: (data: any) => client.post('/admin/users', data),
  update: (id: string, data: any) => client.put(`/admin/users/${id}`, data),
  updateRole: (id: string, role: string) =>
    client.put(`/admin/users/${id}/role`, { role }),
  updateStatus: (id: string, isActive: boolean) =>
    client.put(`/admin/users/${id}/status`, { isActive }),
  resetPassword: (id: string) => client.post(`/admin/users/${id}/reset-password`),
  importPreview: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return client.post('/admin/users/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      params: { confirm: false },
    });
  },
  importConfirm: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return client.post('/admin/users/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      params: { confirm: true },
    });
  },
};

// Resource Management API
export const resourceAPI = {
  list: (page = 1, limit = 20, filters = {}) =>
    client.get('/admin/resources', { params: { page, limit, ...filters } }),
  create: (data: any) => client.post('/admin/resources', data),
  update: (id: string, data: any) => client.patch(`/admin/resources/${id}`, data),
  delete: (id: string) => client.delete(`/admin/resources/${id}`),
  get: (id: string) => client.get(`/admin/resources/${id}`),
  
  // Maintenance windows
  addMaintenance: (id: string, data: any) =>
    client.post(`/admin/resources/${id}/maintenance`, data),
  removeMaintenance: (id: string) =>
    client.delete(`/admin/maintenance/${id}`),
  
  // Blackout periods
  listBlackouts: () =>
    client.get(`/admin/blackout-periods`),
  addBlackout: (data: any) =>
    client.post(`/admin/blackout-periods`, data),
  removeBlackout: (id: string) =>
    client.delete(`/admin/blackout-periods/${id}`),
  
  // Import/Export
  importPreview: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return client.post('/admin/resources/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      params: { confirm: false },
    });
  },
  importConfirm: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return client.post('/admin/resources/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      params: { confirm: true },
    });
  },
  export: () => client.get('/admin/resources/export', { responseType: 'blob' }),
};

// Policy API
export const policyAPI = {
  get: (departmentId: string) =>
    client.get(`/admin/policies/${departmentId}`),
  list: (page = 1, pageSize = 20) =>
    client.get('/admin/policies', { params: { page, pageSize } }),
  update: (departmentId: string, data: any) =>
    client.put(`/admin/policies/${departmentId}`, data),
  reset: (departmentId: string) =>
    client.post(`/admin/policies/${departmentId}/reset`),
};

// Timetable API
export const timetableAPI = {
  list: (page = 1, pageSize = 50, filters = {}) =>
    client.get('/admin/timetable', { params: { page, pageSize, ...filters } }),
  semesters: () =>
    client.get('/admin/timetable/semesters'),
  import: (file: File, replaceSemester?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (replaceSemester) formData.append('replaceSemester', replaceSemester);
    return client.post('/admin/timetable/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      params: { confirm: false },
    });
  },
  confirmImport: (file: File, replaceSemester?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (replaceSemester) formData.append('replaceSemester', replaceSemester);
    // The API reads `confirm` from the multipart body; the query flag is kept for
    // the local mock server.
    formData.append('confirm', 'true');
    return client.post('/admin/timetable/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      params: { confirm: true },
    });
  },
};

// Analytics API
export const analyticsAPI = {
  get: (filters = {}) =>
    client.get('/admin/analytics', { params: filters }),
  utilisation: (filters = {}) =>
    client.get('/admin/analytics/utilisation', { params: filters }),
  noShowRate: (filters = {}) =>
    client.get('/admin/analytics/no-show-rate', { params: filters }),
  peakHours: (filters = {}) =>
    client.get('/admin/analytics/peak-hours', { params: filters }),
  idleResources: (filters = {}) =>
    client.get('/admin/analytics/idle-resources', { params: filters }),
  topResources: (filters = {}) =>
    client.get('/admin/analytics/top-resources', { params: filters }),
  bottomResources: (filters = {}) =>
    client.get('/admin/analytics/bottom-resources', { params: filters }),
  quotaUsage: (filters = {}) =>
    client.get('/admin/analytics/quota-usage', { params: filters }),
  exportCSV: (filters = {}) =>
    client.get('/admin/analytics/csv', { params: filters, responseType: 'blob' }),
  auditLogs: (page = 1, pageSize = 50, filters = {}) =>
    client.get('/admin/analytics/audit-logs', { params: { page, pageSize, ...filters } }),
  auditLogsCSV: (filters = {}) =>
    client.get('/admin/analytics/audit-logs/csv', { params: filters, responseType: 'blob' }),
  clearCache: () =>
    client.post('/admin/analytics/cache/clear'),
};
