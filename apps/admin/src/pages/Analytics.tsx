import { useEffect, useState } from 'react';
import { analyticsAPI } from '../lib/api';
import { Activity, AlertCircle, Clock3, Download, Layers, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import { format } from 'date-fns';

interface AuditLog {
  id: string;
  actorId: string;
  actor: { email: string; firstName?: string; lastName?: string; name?: string };
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}

function actorName(log: AuditLog) {
  const fullName = [log.actor?.firstName, log.actor?.lastName].filter(Boolean).join(' ').trim();
  return fullName || log.actor?.name || log.actor?.email || 'Unknown';
}

export default function Analytics() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ action: '', actor: '', entity: '', startDate: '', endDate: '' });
  const [reportFilters, setReportFilters] = useState({ departmentId: '', category: '', startDate: '', endDate: '' });
  const [reports, setReports] = useState<any>(null);

  useEffect(() => {
    loadReports();
  }, [reportFilters]);

  useEffect(() => {
    loadLogs();
  }, [page, pageSize, filters]);

  // The report endpoints reject date-only strings; they require ISO datetimes.
  const reportParams = () => {
    const params: any = {};
    if (reportFilters.departmentId) params.departmentId = reportFilters.departmentId;
    if (reportFilters.category) params.category = reportFilters.category;
    if (reportFilters.startDate) params.startDate = new Date(reportFilters.startDate).toISOString();
    if (reportFilters.endDate) params.endDate = new Date(reportFilters.endDate).toISOString();
    return params;
  };

  const loadReports = async () => {
    try {
      const params = reportParams();

      const [summary, util, noShow, peak, idle, top, bottom, quota] = await Promise.all([
        analyticsAPI.get(params),
        analyticsAPI.utilisation(params),
        analyticsAPI.noShowRate(params),
        analyticsAPI.peakHours(params),
        analyticsAPI.idleResources(params),
        analyticsAPI.topResources(params),
        analyticsAPI.bottomResources(params),
        analyticsAPI.quotaUsage(params),
      ]);

      setReports({
        summary: summary.data,
        utilisation: util.data,
        noShowRate: noShow.data,
        peakHours: peak.data.data || [],
        idleResources: idle.data.data || [],
        topResources: top.data.data || [],
        bottomResources: bottom.data.data || [],
        quotaUsage: quota.data.data || {},
      });
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load analytics reports');
    }
  };

  const loadLogs = async () => {
    try {
      setLoading(true);
      setError('');
      const params: any = { ...filters };
      if (filters.startDate) params.startDate = new Date(filters.startDate).toISOString();
      if (filters.endDate) params.endDate = new Date(filters.endDate).toISOString();
      const res = await analyticsAPI.auditLogs(page, pageSize, params);
      const logList = res.data.data || res.data.logs || [];
      setLogs(logList);
      setTotal(res.data.total ?? logList.length);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  const handleExportAnalyticsCSV = async () => {
    try {
      const res = await analyticsAPI.exportCSV(reportParams());
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `analytics-report-${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
    } catch {
      setError('Failed to export analytics CSV');
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await analyticsAPI.auditLogsCSV(filters);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `audit-logs-${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
    } catch {
      setError('Failed to export CSV');
    }
  };

  const handleClearCache = async () => {
    try {
      setError('');
      const res = await analyticsAPI.clearCache();
      setSuccess(
        res.data.message ||
          (res.data.clearedAt
            ? `Analytics cache cleared at ${new Date(res.data.clearedAt).toLocaleTimeString()}`
            : 'Analytics cache cleared')
      );
      await loadReports();
      await loadLogs();
      setTimeout(() => setSuccess(''), 3000);
    } catch {
      setError('Failed to clear analytics cache');
    }
  };

  const pages = Math.ceil(total / pageSize);

  const actionColors: Record<string, string> = {
    USER_CREATE: 'badge-info',
    USER_UPDATE: 'badge-warning',
    USER_DELETE: 'badge-error',
    RESOURCE_CREATE: 'badge-info',
    RESOURCE_UPDATE: 'badge-warning',
    RESOURCE_DELETE: 'badge-error',
    POLICY_UPDATE: 'badge-warning',
    TIMETABLE_IMPORT: 'badge-info',
  };

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Insights' }, { label: 'Analytics & Reports' }]}
        title="Utilisation & Operations Insights"
        subtitle="Capacity, peak demand, policy signals and the full audit trail."
        actions={
          <>
            <button onClick={handleClearCache} className="btn btn-secondary">
              <RefreshCw size={14} />
              Clear Cache
            </button>
            <button onClick={handleExportAnalyticsCSV} className="btn btn-primary">
              <Download size={14} />
              Export CSV
            </button>
          </>
        }
      />

      {success && (
        <div className="alert alert-success">
          <p className="alert-text">{success}</p>
        </div>
      )}

      {error && (
        <div className="alert alert-error">
          <AlertCircle className="alert-icon" size={15} />
          <p className="alert-text">{error}</p>
        </div>
      )}

      {/* Multi-field AND-logic & Date Range Filters for Analytics */}
      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <select
            aria-label="Filter analytics by department"
            className="input"
            value={reportFilters.departmentId}
            onChange={(e) => setReportFilters({ ...reportFilters, departmentId: e.target.value })}
          >
            <option value="">All Departments</option>
            <option value="CS">CS</option>
            <option value="EE">EE</option>
            <option value="IT">IT</option>
          </select>
          <select
            aria-label="Filter analytics by category"
            className="input"
            value={reportFilters.category}
            onChange={(e) => setReportFilters({ ...reportFilters, category: e.target.value })}
          >
            <option value="">All Categories</option>
            <option value="CLASSROOM">Classroom</option>
            <option value="LAB">Lab</option>
            <option value="EQUIPMENT">Equipment</option>
            <option value="VEHICLE">Vehicle</option>
          </select>
          <input
            aria-label="Analytics start date"
            type="date"
            className="input"
            value={reportFilters.startDate}
            onChange={(e) => setReportFilters({ ...reportFilters, startDate: e.target.value })}
          />
          <input
            aria-label="Analytics end date"
            type="date"
            className="input"
            value={reportFilters.endDate}
            onChange={(e) => setReportFilters({ ...reportFilters, endDate: e.target.value })}
          />
        </div>
      </div>

      {/* Analytics Summary Cards */}
      {reports && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Utilisation"
            value={`${reports.utilisation?.utilisation ?? 0}%`}
            meta={`${reports.utilisation?.bookedHours ?? reports.utilisation?.booked ?? 0} of ${reports.utilisation?.availableHours ?? reports.utilisation?.available ?? 0} hours booked`}
            icon={Activity}
          />
          <StatCard
            label="No-Show Rate"
            value={`${reports.noShowRate?.rate ?? 0}%`}
            meta={`${reports.noShowRate?.noShows ?? 0} of ${reports.noShowRate?.total ?? 0} reservations`}
            icon={AlertCircle}
          />
          <StatCard
            label="Peak Demand"
            value={reports.peakHours?.[0] ? `${reports.peakHours[0].hour}:00` : 'N/A'}
            meta={reports.peakHours?.[0]
              ? `${reports.peakHours[0].day ? `${reports.peakHours[0].day} · ` : ''}${reports.peakHours[0].bookings} bookings`
              : 'No peak data for this range'}
            icon={Clock3}
          />
          <StatCard
            label="Idle Resources"
            value={reports.idleResources?.length ?? 0}
            meta={`Top: ${reports.topResources?.[0]?.resourceName || reports.topResources?.[0]?.name || '—'}`}
            icon={Layers}
          />
        </div>
      )}

      {/* Audit Logs Header */}
      <div className="flex items-center justify-between border-t border-line pt-4">
        <div>
          <h3 className="section-title">Audit Logs</h3>
          <p className="section-sub">Every privileged action recorded by the platform.</p>
        </div>
        <button onClick={handleExportCSV} className="btn btn-secondary btn-sm">
          <Download size={14} />
          Export Audit Logs CSV
        </button>
      </div>

      {/* Audit Log Filters (AND logic + Date Range) */}
      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder="Filter by action..."
            className="input"
            value={filters.action}
            onChange={(e) => { setPage(1); setFilters({ ...filters, action: e.target.value }); }}
          />
          <input
            type="text"
            placeholder="Filter by actor..."
            className="input"
            value={filters.actor}
            onChange={(e) => { setPage(1); setFilters({ ...filters, actor: e.target.value }); }}
          />
          <input
            type="text"
            placeholder="Filter by entity..."
            className="input"
            value={filters.entity}
            onChange={(e) => { setPage(1); setFilters({ ...filters, entity: e.target.value }); }}
          />
          <input
            aria-label="Audit log start date"
            type="date"
            className="input"
            value={filters.startDate}
            onChange={(e) => { setPage(1); setFilters({ ...filters, startDate: e.target.value }); }}
          />
          <input
            aria-label="Audit log end date"
            type="date"
            className="input"
            value={filters.endDate}
            onChange={(e) => { setPage(1); setFilters({ ...filters, endDate: e.target.value }); }}
          />
        </div>
      </div>

      {/* Audit Logs Table */}
      {loading ? (
        <div className="loading-state">
          <span className="spinner" />
          Loading audit logs…
        </div>
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Entity</th>
                  <th>Entity ID</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="table-cell">
                      <span className={`badge ${actionColors[log.action] || 'badge-info'}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="table-cell">
                      <div className="flex flex-col">
                        <span className="font-medium text-gray-900">{actorName(log)}</span>
                        <span className="text-[11px] text-gray-400">{log.actor?.email}</span>
                      </div>
                    </td>
                    <td className="table-cell">
                      <span className="text-sm font-medium text-gray-900">{log.entityType}</span>
                    </td>
                    <td className="table-cell text-gray-500">{log.entityId.substring(0, 8)}…</td>
                    <td className="table-cell text-gray-500">
                      {format(new Date(log.createdAt), 'MMM dd, yyyy HH:mm:ss')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-[11.5px] text-gray-500">
              Showing {total === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total} logs
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="btn btn-secondary btn-sm disabled:opacity-50"
              >
                Previous
              </button>
              {Array.from({ length: Math.min(pages, 5) }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`btn btn-sm ${page === p ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage(Math.min(pages, page + 1))}
                disabled={page >= pages}
                className="btn btn-secondary btn-sm disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
