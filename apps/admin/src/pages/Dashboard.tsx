import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { analyticsAPI } from '../lib/api';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import { AlertCircle, ArrowUpRight, BarChart3, CalendarCheck2, Package, RefreshCw, ShieldAlert, TrendingUp } from 'lucide-react';

interface IdleResource {
  id: string;
  name: string;
  category?: string;
  department?: string;
}

interface Analytics {
  utilisation: { booked: number; available: number; utilisation: number };
  noShowRate: { total: number; noShows: number; rate: number };
  idleResourcesCount: number;
  quotaUsage: Record<string, number>;
  idleResources?: IdleResource[];
}

const QUOTA_COLORS = ['#F58220', '#FBBF77', '#FDDFC0', '#C2410C'];

const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  faculty: 'Faculty',
  administrator: 'Administrator',
  department_approver: 'Dept. Approver',
};

export default function Dashboard() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await analyticsAPI.get();
      setAnalytics(res.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  const quotaEntries = Object.entries(analytics?.quotaUsage ?? {}).map(([role, hours]) => ({
    role,
    label: ROLE_LABELS[role] || role,
    hours,
  }));
  const quotaTotal = quotaEntries.reduce((sum, entry) => sum + entry.hours, 0);

  let quotaCursor = 0;
  const quotaGradient = quotaEntries.length
    ? `conic-gradient(${quotaEntries
        .map((entry, index) => {
          const start = quotaCursor;
          quotaCursor += (entry.hours / (quotaTotal || 1)) * 100;
          return `${QUOTA_COLORS[index % QUOTA_COLORS.length]} ${start}% ${quotaCursor}%`;
        })
        .join(', ')})`
    : 'conic-gradient(#E8E8E8 0% 100%)';

  const idleResources = analytics?.idleResources ?? [];
  const utilisation = analytics?.utilisation;
  const bookedShare = utilisation?.available
    ? Math.round((utilisation.booked / utilisation.available) * 100)
    : 0;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-[12.5px] text-gray-500">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-primary" />
        Loading dashboard…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-[#F5C9C9] bg-[#FDECEC] px-4 py-3">
        <AlertCircle size={16} className="mt-0.5 shrink-0 text-[#B42318]" />
        <div>
          <p className="text-[12.5px] font-medium text-[#8A1C13]">{error}</p>
          <button onClick={loadAnalytics} className="mt-1 text-[11.5px] font-semibold text-[#B42318] underline">
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: 'Dashboard' }]}
        title="Platform Overview"
        subtitle="Aggregated utilisation, demand and policy signals across every department."
        actions={
          <button onClick={loadAnalytics} className="btn btn-secondary">
            <RefreshCw size={14} />
            Refresh
          </button>
        }
      />

      {/* Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Bookings"
          value={analytics?.noShowRate.total ?? 0}
          meta={`${utilisation?.available ?? 0} available slots tracked`}
          icon={CalendarCheck2}
        />
        <StatCard
          label="No-Show Rate"
          value={`${(analytics?.noShowRate.rate ?? 0).toFixed(1)}%`}
          meta={`${analytics?.noShowRate.noShows ?? 0} unattended reservations`}
          icon={ShieldAlert}
        />
        <StatCard
          label="Utilisation"
          value={`${(utilisation?.utilisation ?? 0).toFixed(1)}%`}
          meta={`${utilisation?.booked ?? 0} booked of ${utilisation?.available ?? 0} slots`}
          icon={TrendingUp}
        />
        <StatCard
          label="Idle Resources"
          value={analytics?.idleResourcesCount ?? 0}
          meta="No activity in the last 31 days"
          icon={Package}
        />
      </div>

      {/* Advisories */}
      <div className="panel-cream px-5 py-4">
        <div className="mb-3 flex items-center gap-2">
          <ShieldAlert size={15} className="text-[#B45309]" strokeWidth={2} />
          <h2 className="text-[13px] font-bold tracking-tight text-ink">Suggested Operational &amp; Policy Actions</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {idleResources.length === 0 ? (
            <div className="rounded-lg border border-cream-line bg-white px-4 py-3.5">
              <p className="text-[12px] font-bold text-ink">No low-utilisation alerts</p>
              <p className="mt-1 text-[11px] leading-relaxed text-gray-500">
                Every resource recorded activity in the selected reporting window.
              </p>
            </div>
          ) : (
            idleResources.slice(0, 4).map((resource) => (
              <div
                key={resource.id}
                className="flex flex-col rounded-lg border border-cream-line bg-white px-4 py-3.5"
              >
                <p className="text-[12px] font-bold text-ink">Low Utilisation Alert: {resource.name}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-gray-500">
                  {resource.name}
                  {resource.category ? ` (${resource.category})` : ''}
                  {resource.department ? ` in ${resource.department}` : ''} has no recorded bookings in the
                  last 31 days.
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
                  <span className="font-semibold text-gray-700">Proposed Adjustment:</span> open the resource
                  for student self-study or reduce the approval requirement to increase availability.
                </p>
                <div className="mt-3 flex justify-end">
                  <Link to="/resources" className="btn btn-primary btn-sm">
                    Review Resource
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Quota donut */}
        <div className="card px-5 py-4">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="section-title">Quota Consumption by Role</h2>
              <p className="section-sub mt-0.5">Booked hours share across user classifications</p>
            </div>
            <span className="chip">
              {quotaTotal.toFixed(1)} hrs
            </span>
          </div>

          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
            <div className="relative h-[132px] w-[132px] shrink-0">
              <div className="h-full w-full rounded-full" style={{ background: quotaGradient }} />
              <div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full bg-white">
                <span className="text-[18px] font-bold leading-none text-ink">{quotaTotal.toFixed(0)}</span>
                <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-gray-400">
                  Total hrs
                </span>
              </div>
            </div>

            <div className="w-full space-y-2.5">
              {quotaEntries.map((entry, index) => (
                <div key={entry.role} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[11.5px] text-gray-600">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: QUOTA_COLORS[index % QUOTA_COLORS.length] }}
                    />
                    {entry.label}
                  </span>
                  <span className="text-[11.5px] font-semibold text-ink">
                    {entry.hours.toFixed(1)} hrs
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Utilisation bars */}
        <div className="card px-5 py-4">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="section-title">Utilisation Snapshot</h2>
              <p className="section-sub mt-0.5">Capacity booked against capacity available</p>
            </div>
            <span className="chip chip-active">
              <BarChart3 size={12} />
              {bookedShare}% booked
            </span>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                <span className="text-gray-600">Booked hours</span>
                <span className="font-semibold text-ink">{utilisation?.booked ?? 0}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-100">
                <div
                  className="h-2 rounded-full bg-primary"
                  style={{ width: `${Math.min(bookedShare, 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                <span className="text-gray-600">Available hours</span>
                <span className="font-semibold text-ink">{utilisation?.available ?? 0}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-100">
                <div className="h-2 rounded-full bg-[#FBBF77]" style={{ width: '100%' }} />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                <span className="text-gray-600">No-show reservations</span>
                <span className="font-semibold text-ink">{analytics?.noShowRate.noShows ?? 0}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-100">
                <div
                  className="h-2 rounded-full bg-[#D96E10]"
                  style={{ width: `${Math.min(analytics?.noShowRate.rate ?? 0, 100)}%` }}
                />
              </div>
            </div>
          </div>

          <Link
            to="/analytics"
            className="mt-5 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary-dark hover:text-primary"
          >
            Open full analytics
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
}
