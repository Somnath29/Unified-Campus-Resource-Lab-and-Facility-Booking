const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const app = express();

app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(cookieParser());

// ─── In-memory test data ───
const mockAdmin = {
  id: '1',
  email: 'admin@uni.edu',
  name: 'Admin User',
  fullName: 'Admin User',
  role: 'ADMINISTRATOR',
  department: 'IT',
  createdAt: new Date().toISOString(),
};

const mockToken = 'mock-jwt-token-' + Date.now();

let usersData = [
  { id: '1', email: 'admin@uni.edu', name: 'Admin User', fullName: 'Admin User', role: 'ADMINISTRATOR', department: 'IT', isActive: true, createdAt: '2026-11-01T09:00:00.000Z' },
  { id: '2', email: 'john@uni.edu', name: 'John Doe', fullName: 'John Doe', role: 'FACULTY', department: 'CS', isActive: true, createdAt: '2026-11-02T09:00:00.000Z' },
  { id: '3', email: 'jane@uni.edu', name: 'Jane Smith', fullName: 'Jane Smith', role: 'STUDENT', department: 'EE', isActive: true, createdAt: '2026-11-03T09:00:00.000Z' },
];

let resourcesData = [
  { id: '1', name: 'Conference Room A', category: 'CLASSROOM', capacity: 20, status: 'AVAILABLE', department: 'CS', description: 'Main seminar room', maintenanceWindows: [], createdAt: '2026-11-01T10:00:00.000Z' },
  { id: '2', name: 'Lab 101', category: 'LAB', capacity: 30, status: 'AVAILABLE', department: 'EE', description: 'Electronics lab', maintenanceWindows: [], createdAt: '2026-11-02T10:00:00.000Z' },
  { id: '3', name: 'Projector #5', category: 'EQUIPMENT', capacity: 1, status: 'MAINTENANCE', department: 'IT', description: '4K portable projector', maintenanceWindows: [{ id: 'm1', startTime: '2026-11-25T08:00:00.000Z', endTime: '2026-11-27T18:00:00.000Z', reason: 'Lamp replacement' }], createdAt: '2026-11-03T10:00:00.000Z' },
];

let blackoutPeriodsData = [
  { id: 'b1', name: 'Winter Break', startDate: '2026-12-24T00:00:00.000Z', endDate: '2027-01-02T23:59:59.000Z', reason: 'Campus closed' },
];

const defaultPolicyTemplate = {
  maxAdvanceDays: 30,
  maxBookingHoursPerWeek: 20,
  autoApproveStudentHours: 2,
  requireFacultyEndorsement: false,
  autoReleaseMinutes: 15,
  approvalSlaHours: 24,
  escalateToRole: 'ADMINISTRATOR',
  noShowThreshold: 3,
  noShowBlockDays: 7,
};

let policiesData = [
  { id: '1', departmentId: 'CS', department: 'CS', ...defaultPolicyTemplate },
  { id: '2', departmentId: 'EE', department: 'EE', maxAdvanceDays: 14, maxBookingHoursPerWeek: 15, autoApproveStudentHours: 1, requireFacultyEndorsement: true, autoReleaseMinutes: 10, approvalSlaHours: 48, escalateToRole: 'DEPARTMENT_APPROVER', noShowThreshold: 2, noShowBlockDays: 14 },
];

let timetableSlotsData = [
  { id: '1', courseCode: 'CS101', courseName: 'Intro to CS', resourceId: 'Room-A', semester: 'Fall2026', startTime: '2026-11-15T09:00:00.000Z', endTime: '2026-11-15T10:30:00.000Z', dayOfWeek: 1 },
  { id: '2', courseCode: 'EE201', courseName: 'Circuits', resourceId: 'Lab-101', semester: 'Fall2026', startTime: '2026-11-15T14:00:00.000Z', endTime: '2026-11-15T16:00:00.000Z', dayOfWeek: 2 },
];

let auditLogsData = [
  { id: '1', action: 'USER_CREATE', actorId: '1', actor: { email: 'admin@uni.edu', name: 'Admin User' }, entityType: 'User', entityId: '2', createdAt: '2026-11-20T10:00:00.000Z' },
  { id: '2', action: 'RESOURCE_UPDATE', actorId: '1', actor: { email: 'admin@uni.edu', name: 'Admin User' }, entityType: 'Resource', entityId: '1', createdAt: '2026-11-22T12:00:00.000Z' },
  { id: '3', action: 'POLICY_UPDATE', actorId: '1', actor: { email: 'admin@uni.edu', name: 'Admin User' }, entityType: 'Policy', entityId: '1', createdAt: '2026-11-25T15:00:00.000Z' },
];

let analyticsCache = { clearedAt: null, hits: 0 };

function recordAudit(action, entityType, entityId) {
  auditLogsData.unshift({
    id: String(Date.now() + Math.random()),
    action,
    actorId: mockAdmin.id,
    actor: { email: mockAdmin.email, name: mockAdmin.name },
    entityType,
    entityId: String(entityId),
    createdAt: new Date().toISOString(),
  });
}

// ─── Auth endpoints (4 APIs) ───
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  if (email === 'admin@uni.edu' && password === 'SecureAdmin123!') {
    res.cookie('refreshToken', mockToken, { httpOnly: true });
    return res.json({ user: mockAdmin, accessToken: mockToken });
  }
  return res.status(401).json({ error: 'Invalid credentials' });
});

app.post('/api/auth/refresh', (req, res) => {
  res.json({ accessToken: mockToken });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('refreshToken');
  res.sendStatus(204);
});

app.post('/api/auth/logout-all', (req, res) => {
  res.clearCookie('refreshToken');
  recordAudit('AUTH_LOGOUT_ALL', 'Session', mockAdmin.id);
  res.sendStatus(204);
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: mockAdmin });
});

// ─── User Management endpoints - A5 (8 APIs) ───
app.get('/api/admin/users', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.max(1, parseInt(req.query.pageSize, 10) || 10);
  const search = (req.query.search || '').toString().toLowerCase().trim();
  const role = (req.query.role || '').toString().trim();
  const isActiveParam = req.query.isActive;

  let filtered = usersData.filter((u) => {
    const matchesSearch = !search || u.email.toLowerCase().includes(search) || (u.name || '').toLowerCase().includes(search);
    const matchesRole = !role || u.role === role;
    const matchesStatus = isActiveParam === undefined || isActiveParam === '' || String(u.isActive) === String(isActiveParam);
    return matchesSearch && matchesRole && matchesStatus;
  });

  const start = (page - 1) * pageSize;
  res.json({ data: filtered.slice(start, start + pageSize), total: filtered.length, page, pageSize });
});

app.post('/api/admin/users', (req, res) => {
  const { email, name, role, department } = req.body;
  if (!email || !String(email).includes('@')) {
    return res.status(400).json({ error: 'Valid email is required' });
  }
  if (usersData.some((u) => u.email.toLowerCase() === String(email).toLowerCase())) {
    return res.status(409).json({ error: 'User with this email already exists' });
  }
  const newUser = {
    id: String(Date.now()),
    email,
    name: name || '',
    fullName: name || '',
    role: role || 'STUDENT',
    department: department || 'CS',
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  usersData.push(newUser);
  recordAudit('USER_CREATE', 'User', newUser.id);
  res.status(201).json({ user: newUser });
});

app.put('/api/admin/users/:id', (req, res) => {
  const index = usersData.findIndex((u) => u.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'User not found' });
  const updated = {
    ...usersData[index],
    ...req.body,
    fullName: req.body.name ?? usersData[index].fullName,
    updatedAt: new Date().toISOString(),
  };
  usersData[index] = updated;
  recordAudit('USER_UPDATE', 'User', updated.id);
  res.json({ user: updated });
});

app.put('/api/admin/users/:id/role', (req, res) => {
  const index = usersData.findIndex((u) => u.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'User not found' });
  if (!['STUDENT', 'FACULTY', 'DEPARTMENT_APPROVER', 'ADMINISTRATOR'].includes(req.body.role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  usersData[index] = { ...usersData[index], role: req.body.role };
  recordAudit('USER_ROLE_UPDATE', 'User', req.params.id);
  res.json({ user: usersData[index] });
});

app.put('/api/admin/users/:id/status', (req, res) => {
  const index = usersData.findIndex((u) => u.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'User not found' });
  usersData[index] = { ...usersData[index], isActive: Boolean(req.body.isActive) };
  recordAudit('USER_STATUS_UPDATE', 'User', req.params.id);
  res.json({ user: usersData[index] });
});

app.post('/api/admin/users/:id/reset-password', (req, res) => {
  const index = usersData.findIndex((u) => u.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'User not found' });
  recordAudit('USER_PASSWORD_RESET', 'User', req.params.id);
  res.json({ success: true, message: 'Password reset email sent' });
});

app.post('/api/admin/users/import', (req, res) => {
  const isConfirm = req.query.confirm === 'true';
  if (isConfirm) {
    const imported = [
      { id: String(Date.now() + 1), email: 'csv1@uni.edu', name: 'CSV Student', fullName: 'CSV Student', role: 'STUDENT', department: 'CS', isActive: true, createdAt: new Date().toISOString() },
      { id: String(Date.now() + 2), email: 'csv2@uni.edu', name: 'CSV Faculty', fullName: 'CSV Faculty', role: 'FACULTY', department: 'EE', isActive: true, createdAt: new Date().toISOString() },
    ];
    for (const u of imported) {
      if (!usersData.some((existing) => existing.email === u.email)) {
        usersData.push(u);
      }
    }
    recordAudit('USER_CSV_IMPORT', 'User', 'bulk');
    return res.json({ createdCount: 2, skippedCount: 0, errors: [] });
  }
  return res.json({
    totalRows: 2,
    errors: [],
    preview: [
      { email: 'csv1@uni.edu', name: 'CSV Student', role: 'STUDENT', department: 'CS' },
      { email: 'csv2@uni.edu', name: 'CSV Faculty', role: 'FACULTY', department: 'EE' },
    ],
  });
});

// ─── Resource Management endpoints - A6 (11 APIs) ───
app.get('/api/admin/resources', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.max(1, parseInt(req.query.pageSize, 10) || 10);
  const start = (page - 1) * pageSize;
  res.json({ data: resourcesData.slice(start, start + pageSize), total: resourcesData.length, page, pageSize, blackoutPeriods: blackoutPeriodsData });
});

app.get('/api/admin/resources/export', (req, res) => {
  const rows = resourcesData.map((r) => `${r.id},${r.name},${r.category},${r.capacity || 0},${r.status},${r.department || ''}`);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=resources.csv');
  res.send(['id,name,category,capacity,status,department', ...rows].join('\n'));
});

app.get('/api/admin/resources/:id', (req, res) => {
  const resource = resourcesData.find((r) => r.id === req.params.id);
  if (!resource) return res.status(404).json({ error: 'Resource not found' });
  res.json({ resource, blackoutPeriods: blackoutPeriodsData });
});

app.post('/api/admin/resources', (req, res) => {
  if (!req.body.name || !String(req.body.name).trim()) {
    return res.status(400).json({ error: 'Resource name is required' });
  }
  const newResource = {
    id: String(Date.now()),
    ...req.body,
    maintenanceWindows: [],
    createdAt: new Date().toISOString(),
  };
  resourcesData.push(newResource);
  recordAudit('RESOURCE_CREATE', 'Resource', newResource.id);
  res.status(201).json({ resource: newResource });
});

app.patch('/api/admin/resources/:id', (req, res) => {
  const index = resourcesData.findIndex((r) => r.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Resource not found' });
  resourcesData[index] = { ...resourcesData[index], ...req.body, updatedAt: new Date().toISOString() };
  recordAudit('RESOURCE_UPDATE', 'Resource', req.params.id);
  res.json({ resource: resourcesData[index] });
});

app.delete('/api/admin/resources/:id', (req, res) => {
  const index = resourcesData.findIndex((r) => r.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Resource not found' });
  resourcesData[index] = { ...resourcesData[index], deletedAt: new Date().toISOString() };
  recordAudit('RESOURCE_DELETE', 'Resource', req.params.id);
  res.json({ resource: resourcesData[index] });
});

app.post('/api/admin/resources/:id/maintenance', (req, res) => {
  const index = resourcesData.findIndex((r) => r.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Resource not found' });
  const { startTime, endTime, reason } = req.body;
  if (!startTime || !endTime) {
    return res.status(400).json({ error: 'startTime and endTime are required' });
  }
  const win = { id: 'm-' + Date.now(), startTime, endTime, reason: reason || 'Scheduled maintenance' };
  resourcesData[index].maintenanceWindows = [...(resourcesData[index].maintenanceWindows || []), win];
  recordAudit('RESOURCE_MAINTENANCE_ADD', 'Resource', req.params.id);
  res.status(201).json({ maintenance: win });
});

app.delete('/api/admin/maintenance/:id', (req, res) => {
  let removed = false;
  resourcesData = resourcesData.map((r) => {
    const beforeLen = (r.maintenanceWindows || []).length;
    const filtered = (r.maintenanceWindows || []).filter((m) => m.id !== req.params.id);
    if (filtered.length < beforeLen) removed = true;
    return { ...r, maintenanceWindows: filtered };
  });
  if (!removed) return res.status(404).json({ error: 'Maintenance window not found' });
  recordAudit('RESOURCE_MAINTENANCE_REMOVE', 'Resource', req.params.id);
  res.json({ success: true });
});

app.get('/api/admin/blackout-periods', (req, res) => {
  res.json({ data: blackoutPeriodsData });
});

app.post('/api/admin/blackout-periods', (req, res) => {
  const { name, startDate, endDate, reason } = req.body;
  if (!name || !startDate || !endDate) {
    return res.status(400).json({ error: 'name, startDate, and endDate are required' });
  }
  const period = { id: 'b-' + Date.now(), name, startDate, endDate, reason: reason || '' };
  blackoutPeriodsData.push(period);
  recordAudit('BLACKOUT_ADD', 'BlackoutPeriod', period.id);
  res.status(201).json({ blackoutPeriod: period });
});

app.delete('/api/admin/blackout-periods/:id', (req, res) => {
  const before = blackoutPeriodsData.length;
  blackoutPeriodsData = blackoutPeriodsData.filter((b) => b.id !== req.params.id);
  if (blackoutPeriodsData.length === before) {
    return res.status(404).json({ error: 'Blackout period not found' });
  }
  recordAudit('BLACKOUT_REMOVE', 'BlackoutPeriod', req.params.id);
  res.json({ success: true });
});

app.post('/api/admin/resources/import', (req, res) => {
  const isConfirm = req.query.confirm === 'true';
  if (isConfirm) {
    const newRes = { id: String(Date.now()), name: 'Imported Lab 302', category: 'LAB', capacity: 24, status: 'AVAILABLE', department: 'CS', maintenanceWindows: [], createdAt: new Date().toISOString() };
    resourcesData.push(newRes);
    recordAudit('RESOURCE_CSV_IMPORT', 'Resource', 'bulk');
    return res.json({ createdCount: 1, errors: [] });
  }
  return res.json({
    totalRows: 1,
    errors: [],
    preview: [{ name: 'Imported Lab 302', category: 'LAB', capacity: 24, status: 'AVAILABLE', department: 'CS' }],
  });
});

// ─── Policy Management endpoints - A7 (4 APIs) ───
app.get('/api/admin/policies', (req, res) => {
  res.json({ data: policiesData, total: policiesData.length });
});

app.get('/api/admin/policies/:departmentId', (req, res) => {
  const policy = policiesData.find((p) => p.departmentId === req.params.departmentId);
  if (!policy) return res.status(404).json({ error: 'Policy not found' });
  res.json(policy);
});

function handlePolicyUpdate(req, res) {
  const index = policiesData.findIndex((p) => p.departmentId === req.params.departmentId);
  if (index === -1) return res.status(404).json({ error: 'Policy not found' });
  if (req.body.maxAdvanceDays !== undefined && Number(req.body.maxAdvanceDays) <= 0) {
    return res.status(400).json({ error: 'maxAdvanceDays must be positive' });
  }
  policiesData[index] = { ...policiesData[index], ...req.body };
  recordAudit('POLICY_UPDATE', 'Policy', policiesData[index].id);
  res.json({ policy: policiesData[index] });
}

app.put('/api/admin/policies/:departmentId', handlePolicyUpdate);
app.post('/api/admin/policies/:departmentId', handlePolicyUpdate);

app.post('/api/admin/policies/:departmentId/reset', (req, res) => {
  const index = policiesData.findIndex((p) => p.departmentId === req.params.departmentId);
  if (index === -1) return res.status(404).json({ error: 'Policy not found' });
  policiesData[index] = {
    ...policiesData[index],
    ...defaultPolicyTemplate,
  };
  recordAudit('POLICY_RESET', 'Policy', policiesData[index].id);
  res.json({ policy: policiesData[index] });
});

// ─── Timetable Management endpoints - A8 (4 APIs) ───
app.get('/api/admin/timetable', (req, res) => {
  const semester = (req.query.semester || '').toString().trim();
  const filtered = semester ? timetableSlotsData.filter((s) => s.semester === semester) : timetableSlotsData;
  res.json({ data: filtered, total: filtered.length });
});

app.get('/api/admin/timetable/semesters', (req, res) => {
  const semesters = Array.from(new Set(timetableSlotsData.map((s) => s.semester).filter(Boolean)));
  res.json({ data: semesters });
});

app.post('/api/admin/timetable/import', (req, res) => {
  const isConfirm = req.query.confirm === 'true';
  if (isConfirm) {
    const newSlot = {
      id: String(Date.now()),
      courseCode: 'CS301',
      courseName: 'Algorithms',
      resourceId: 'A101',
      semester: req.body?.replaceSemester || 'Spring2027',
      startTime: '2026-11-16T09:00:00.000Z',
      endTime: '2026-11-16T10:30:00.000Z',
      dayOfWeek: 1,
    };
    timetableSlotsData.push(newSlot);
    recordAudit('TIMETABLE_IMPORT', 'Timetable', newSlot.id);
    return res.json({ createdCount: 2, updatedCount: 0, errors: [] });
  }
  return res.json({
    totalRows: 2,
    errors: [],
    preview: [
      { roomCode: 'A101', courseCode: 'CS101', dayOfWeekNum: 1, startTime: '09:00', endTime: '10:30' },
      { roomCode: 'B202', courseCode: 'EE201', dayOfWeekNum: 2, startTime: '14:00', endTime: '16:00' },
    ],
  });
});

// ─── Analytics & Reporting - A9 (8 + 2 exports + 1 cache + 1 audit logs = 12 APIs) ───
function computeAnalytics(query) {
  analyticsCache.hits += 1;
  const dept = (query.departmentId || '').toString().toUpperCase().trim();
  const cat = (query.category || '').toString().toUpperCase().trim();
  const startDate = query.startDate ? new Date(query.startDate) : null;
  const endDate = query.endDate ? new Date(query.endDate) : null;

  // Adjust numbers deterministically when filters are applied so multi-field AND filtering is testable
  let factor = 1;
  if (dept) factor *= 0.6;
  if (cat) factor *= 0.7;
  if (startDate || endDate) factor *= 0.8;

  const booked = Math.round(150 * factor);
  const available = Math.round(200 * factor);
  const utilisation = available > 0 ? Math.round((booked / available) * 1000) / 10 : 0;
  const noShows = Math.round(15 * factor);
  const noShowRate = booked > 0 ? Math.round((noShows / booked) * 1000) / 10 : 0;

  return {
    utilisation: { booked, available, utilisation },
    noShowRate: { total: booked, noShows, rate: noShowRate },
    idleResourcesCount: resourcesData.filter((r) => !r.deletedAt && (!dept || r.department === dept) && (!cat || r.category === cat)).length,
    quotaUsage: {
      student: Math.round(15.5 * factor * 10) / 10,
      faculty: Math.round(42.3 * factor * 10) / 10,
      administrator: Math.round(8.2 * factor * 10) / 10,
    },
    peakHours: [
      { hour: 9, day: 'Monday', bookings: Math.round(28 * factor) },
      { hour: 11, day: 'Wednesday', bookings: Math.round(35 * factor) },
      { hour: 14, day: 'Thursday', bookings: Math.round(24 * factor) },
    ],
    idleResources: resourcesData
      .filter((r) => !r.deletedAt && (!dept || r.department === dept) && (!cat || r.category === cat))
      .map((r) => ({ id: r.id, name: r.name, category: r.category, department: r.department })),
    topResources: [
      { id: '1', name: 'Conference Room A', bookings: Math.round(64 * factor), utilisation: 85 },
      { id: '2', name: 'Lab 101', bookings: Math.round(52 * factor), utilisation: 72 },
    ],
    bottomResources: [
      { id: '3', name: 'Projector #5', bookings: Math.round(4 * factor), utilisation: 12 },
    ],
    cacheInfo: { ...analyticsCache },
  };
}

app.get('/api/admin/analytics', (req, res) => {
  res.json(computeAnalytics(req.query));
});

app.get('/api/admin/analytics/utilisation', (req, res) => {
  res.json(computeAnalytics(req.query).utilisation);
});

app.get('/api/admin/analytics/no-show-rate', (req, res) => {
  res.json(computeAnalytics(req.query).noShowRate);
});

app.get('/api/admin/analytics/peak-hours', (req, res) => {
  res.json({ data: computeAnalytics(req.query).peakHours });
});

app.get('/api/admin/analytics/idle-resources', (req, res) => {
  const idle = computeAnalytics(req.query).idleResources;
  res.json({ data: idle, count: idle.length });
});

app.get('/api/admin/analytics/top-resources', (req, res) => {
  res.json({ data: computeAnalytics(req.query).topResources });
});

app.get('/api/admin/analytics/bottom-resources', (req, res) => {
  res.json({ data: computeAnalytics(req.query).bottomResources });
});

app.get('/api/admin/analytics/quota-usage', (req, res) => {
  res.json({ data: computeAnalytics(req.query).quotaUsage });
});

app.get('/api/admin/analytics/csv', (req, res) => {
  const summary = computeAnalytics(req.query);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=analytics_report.csv');
  res.send(
    `metric,value\nutilisation_percent,${summary.utilisation.utilisation}\nno_show_rate_percent,${summary.noShowRate.rate}\ntotal_bookings,${summary.noShowRate.total}\nidle_resources,${summary.idleResourcesCount}`
  );
});

app.post('/api/admin/analytics/cache/clear', (req, res) => {
  analyticsCache = { clearedAt: new Date().toISOString(), hits: 0 };
  recordAudit('ANALYTICS_CACHE_CLEAR', 'Cache', 'analytics');
  res.json({ success: true, clearedAt: analyticsCache.clearedAt });
});

function filterAuditLogs(query) {
  const actionQ = (query.action || '').toString().toLowerCase().trim();
  const actorQ = (query.actor || '').toString().toLowerCase().trim();
  const entityQ = (query.entity || '').toString().toLowerCase().trim();
  const startDate = query.startDate ? new Date(query.startDate) : null;
  const endDate = query.endDate ? new Date(query.endDate) : null;

  return auditLogsData.filter((log) => {
    const matchesAction = !actionQ || log.action.toLowerCase().includes(actionQ);
    const matchesActor =
      !actorQ ||
      (log.actor?.email || '').toLowerCase().includes(actorQ) ||
      (log.actor?.name || '').toLowerCase().includes(actorQ);
    const matchesEntity = !entityQ || log.entityType.toLowerCase().includes(entityQ);
    const logTime = new Date(log.createdAt).getTime();
    const matchesStart = !startDate || logTime >= startDate.getTime();
    const matchesEnd = !endDate || logTime <= endDate.getTime();
    return matchesAction && matchesActor && matchesEntity && matchesStart && matchesEnd;
  });
}

app.get('/api/admin/analytics/audit-logs', (req, res) => {
  const filtered = filterAuditLogs(req.query);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.max(1, parseInt(req.query.pageSize, 10) || 20);
  const start = (page - 1) * pageSize;
  res.json({ data: filtered.slice(start, start + pageSize), total: filtered.length, page, pageSize });
});

app.get('/api/admin/analytics/audit-logs/csv', (req, res) => {
  const filtered = filterAuditLogs(req.query);
  const rows = filtered.map(
    (l) => `${l.id},${l.action},${l.actorId},${l.actor?.email || ''},${l.entityType},${l.entityId},${l.createdAt}`
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=audit_log.csv');
  res.send(['id,action,actorId,actorEmail,entityType,entityId,timestamp', ...rows].join('\n'));
});

// Health endpoint
app.get('/api/health', (req, res) => {
  res.sendStatus(200);
});

const PORT = 5001;
app.listen(PORT, () => {
  console.log(`🎭 Mock backend listening on http://localhost:${PORT}`);
  console.log(`📝 Test credentials: admin@uni.edu / SecureAdmin123!`);
});
