'use client';

import React, { useEffect, useState } from 'react';
import { BarChart3, Activity, AlertTriangle } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

export default function AdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [topResources, setTopResources] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getStoredToken();
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    Promise.all([
      fetch('/api/admin/analytics', { credentials: 'include', headers }).then((r) => r.json()),
      fetch('/api/admin/analytics/top-resources', { credentials: 'include', headers }).then((r) => r.json()),
    ])
      .then(([a, top]) => {
        if (a.error) throw new Error(a.error);
        setAnalytics(a);
        setTopResources(top.resources || top.data || []);
      })
      .catch((err) => setError(err.message || 'Failed to load analytics'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-12 text-center text-sm text-gray-500">Loading analytics...</div>;
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900">System Analytics & Utilisation</h1>
        <p className="text-sm text-gray-500">
          Campus-wide facility utilisation, no-show metrics, and booking demand.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            {Number(analytics?.noShowRate?.noShowRate ?? 0).toFixed(1)}%
          </div>
          <div className="text-xs text-gray-500 mt-1">
            {analytics?.noShowRate?.noShows ?? 0} no-shows across {analytics?.noShowRate?.totalEligible ?? 0} bookings
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
            <BarChart3 className="w-4 h-4 text-blue-600" /> Idle Resources
          </div>
          <div className="text-3xl font-black text-gray-900 mt-2">
            {analytics?.idleResourcesCount ?? 0}
          </div>
          <div className="text-xs text-gray-500 mt-1">Facilities with zero bookings in window</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
        <h2 className="font-bold text-sm text-gray-900 mb-3">Top Booked Facilities</h2>
        {topResources.length === 0 ? (
          <p className="text-xs text-gray-400">No resource demand data yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {topResources.map((r: any, idx: number) => (
              <div key={r.id || idx} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-gray-800">{r.name || r.resourceName}</span>
                <span className="font-mono font-bold text-[#F58220]">
                  {r.bookingCount ?? r.count ?? 0} bookings
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
