import axios, { AxiosInstance } from 'axios';

// Same-origin by default: Vite proxies /api in development and the backend
// serves the built admin app in production. Set VITE_API_URL only when the
// API lives on a different host.
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '/api';

const client: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Track if we're currently refreshing to prevent multiple refresh attempts
let isRefreshing = false;
let failedQueue: Array<{ resolve: (value?: any) => void; reject: (reason?: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Response interceptor for handling 401 and refreshing token
client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Don't retry for /auth/refresh, /auth/login, or /auth/me endpoints
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/refresh') &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/me')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(() => {
            return client(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        await client.post('/auth/refresh');
        processQueue(null, null);
        return client(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Don't redirect here - let the auth context handle it
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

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
