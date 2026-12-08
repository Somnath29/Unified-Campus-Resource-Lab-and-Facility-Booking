'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { BarChart3, Activity, AlertTriangle, Calendar } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

type PeriodOption = 'month' | '7d' | '30d' | 'custom';

export default function AdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [topResources, setTopResources] = useState<any[]>([]);
  const [period, setPeriod] = useState<PeriodOption>('month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = getStoredToken();
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const params = new URLSearchParams({ period });
    if (period === 'custom') {
      if (customStart) params.set('startDate', customStart);
      if (customEnd) params.set('endDate', customEnd);
    }
    const qs = params.toString();

    try {
      const [aRes, topRes] = await Promise.all([
        fetch(`/api/admin/analytics?${qs}`, { credentials: 'include', headers }),
        fetch(`/api/admin/analytics/top-resources?${qs}`, { credentials: 'include', headers }),
      ]);
      const [a, top] = await Promise.all([aRes.json(), topRes.json()]);
      if (!aRes.ok || a.error) throw new Error(a.error || 'Failed to load analytics');
      if (!topRes.ok) throw new Error(top.error || 'Failed to load top resources');
      setAnalytics(a);
      setTopResources(Array.isArray(top) ? top : top.resources || top.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [period, customStart, customEnd]);

  useEffect(() => {
    if (period === 'custom' && (!customStart || !customEnd)) return;
    loadAnalytics();
  }, [loadAnalytics, period, customStart, customEnd]);

  const periodRangeText =
    analytics?.startDate && analytics?.endDate
      ? `${new Date(analytics.startDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} – ${new Date(
          analytics.endDate
        ).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} (IST)`
      : 'Selected period';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">System Analytics &amp; Utilisation</h1>
          <p className="text-sm text-gray-500">
            Campus-wide facility utilisation, no-show metrics, and booking demand • {periodRangeText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Reporting period"
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodOption)}
            className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs font-semibold"
          >
            <option value="month">Current Month (IST)</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="custom">Custom Date Range</option>
          </select>

          {period === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                aria-label="Start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 border border-gray-200 rounded-xl bg-white"
              />
              <span className="text-gray-400">to</span>
              <input
                type="date"
                aria-label="End date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 border border-gray-200 rounded-xl bg-white"
              />
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-gray-500">Loading analytics...</div>
      ) : error ? (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          {error}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                <Activity className="w-4 h-4 text-[#F58220]" /> Overall Utilisation
              </div>
              <div className="text-3xl font-black text-gray-900 mt-2">
                {Math.round(analytics?.utilisation?.utilisation ?? 0)}%
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {analytics?.utilisation?.booked ?? 0}h booked / {analytics?.utilisation?.available ?? 0}h available
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                <AlertTriangle className="w-4 h-4 text-amber-600" /> No-Show Rate
              </div>
              <div className="text-3xl font-black text-gray-900 mt-2">
                {Number(analytics?.noShowRate?.rate ?? 0).toFixed(1)}%
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {analytics?.noShowRate?.noShows ?? 0} no-shows across {analytics?.noShowRate?.total ?? 0} completed/evaluated
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                <BarChart3 className="w-4 h-4 text-blue-600" /> Idle Resources
              </div>
              <div className="text-3xl font-black text-gray-900 mt-2">
                {analytics?.idleResourcesCount ?? 0}
              </div>
              <div className="text-xs text-gray-500 mt-1">
                of {analytics?.totalResources ?? 0} active facilities with 0 bookings
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                <Calendar className="w-4 h-4 text-emerald-600" /> Period Bookings
              </div>
              <div className="text-3xl font-black text-gray-900 mt-2">
                {analytics?.totalBookings ?? 0}
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {analytics?.confirmedBookings ?? 0} confirmed • {analytics?.pendingApprovals ?? 0} pending
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <h2 className="font-bold text-sm text-gray-900 mb-3">Top Booked Facilities</h2>
            {topResources.length === 0 ? (
              <p className="text-xs text-gray-500 py-4">
                No qualifying confirmed or completed bookings found for {periodRangeText}.
              </p>
            ) : (
              <div className="divide-y divide-gray-100">
                {topResources.map((r: any, idx: number) => (
                  <div key={r.id || idx} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-gray-800">{r.name || r.resourceName}</span>
                      {r.code && <span className="ml-2 font-mono text-[10px] text-gray-400">{r.code}</span>}
                    </div>
                    <span className="font-mono font-bold text-[#F58220]">
                      {r.bookings ?? r.bookingCount ?? r.count ?? 0} bookings ({r.bookedHours ?? 0}h)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
