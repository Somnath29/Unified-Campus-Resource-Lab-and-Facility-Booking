'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Layers,
  Calendar,
  Building2,
  Sliders,
  BarChart3,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Activity,
  ArrowRight,
} from 'lucide-react';
import { getStoredToken } from '@/lib/api';

interface AdminOverviewData {
  totalUsers: number;
  totalResources: number;
  totalBookings: number;
  pendingApprovals: number;
  confirmedBookings: number;
  utilisation?: { booked: number; available: number; utilisation: number };
  noShowRate?: { noShowRate: number; noShows: number; totalEligible: number };
  idleResourcesCount?: number;
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getStoredToken();
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    Promise.all([
      fetch('/api/admin/analytics', { credentials: 'include', headers }).then((r) => r.json()),
      fetch('/api/admin/audit-logs?limit=8', { credentials: 'include', headers }).then((r) => r.json()),
    ])
      .then(([analyticsRes, logsRes]) => {
        if (analyticsRes.error) throw new Error(analyticsRes.error);
        setData(analyticsRes);
        setAuditLogs(logsRes.logs || logsRes.auditLogs || []);
      })
      .catch((err) => setError(err.message || 'Failed to load admin overview'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-gray-500">Loading Admin Console metrics...</div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        {error}
      </div>
    );
  }

  const statCards = [
    { label: 'Total Users', value: data?.totalUsers ?? 0, icon: Users, href: '/admin/users', color: 'text-blue-600 bg-blue-50' },
    { label: 'Active Resources', value: data?.totalResources ?? 0, icon: Layers, href: '/admin/resources', color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Total Bookings', value: data?.totalBookings ?? 0, icon: Calendar, href: '/admin/bookings', color: 'text-orange-600 bg-orange-50' },
    { label: 'Confirmed / Active', value: data?.confirmedBookings ?? 0, icon: CheckCircle2, href: '/admin/bookings', color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Pending Approvals', value: data?.pendingApprovals ?? 0, icon: AlertTriangle, href: '/admin/bookings', color: 'text-amber-600 bg-amber-50' },
    { label: 'Space Utilisation', value: `${Math.round(data?.utilisation?.utilisation ?? 0)}%`, icon: Activity, href: '/admin/analytics', color: 'text-purple-600 bg-purple-50' },
  ];

  const quickModules = [
    { title: 'Users & Roles', desc: 'Activate/deactivate accounts, assign roles & manage faculty', href: '/admin/users', icon: Users },
    { title: 'Resources & Availability', desc: 'Create/edit rooms, set maintenance & approval requirements', href: '/admin/resources', icon: Layers },
    { title: 'Departments & Approvers', desc: 'Manage campus departments & assign Department Approvers', href: '/admin/departments', icon: Building2 },
    { title: 'System Bookings', desc: 'Inspect and manage all reservations across campus', href: '/admin/bookings', icon: Calendar },
    { title: 'Department Policies', desc: 'Configure advance days, weekly quotas & blackout periods', href: '/admin/policies', icon: Sliders },
    { title: 'Academic Timetable', desc: 'Manage scheduled class blocks that reserve rooms', href: '/admin/timetable', icon: Clock },
    { title: 'System Analytics', desc: 'Utilisation, peak hours, no-show rates & idle rooms', href: '/admin/analytics', icon: BarChart3 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#F58220]">
            Unified System Administration
          </span>
          <h1 className="text-2xl font-extrabold text-gray-900">Admin Console Overview</h1>
          <p className="text-sm text-gray-500">
            Manage users, campus facilities, department approver assignments, policies, and system analytics.
          </p>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition flex flex-col justify-between"
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="mt-3">
                <div className="text-2xl font-black text-gray-900">{card.value}</div>
                <div className="text-xs font-semibold text-gray-500 mt-0.5">{card.label}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Quick Admin Modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.href}
              href={mod.href}
              className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:border-[#F58220]/40 hover:shadow-md transition group flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-[#F58220]" />
                  <h2 className="font-bold text-sm text-gray-900">{mod.title}</h2>
                </div>
                <p className="text-xs text-gray-500">{mod.desc}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-[#F58220] shrink-0 mt-1 transition" />
            </Link>
          );
        })}
      </div>

      {/* Recent Audit Activity */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-sm text-gray-900">Recent System Audit Activity</h2>
          <Link href="/admin/analytics" className="text-xs font-bold text-[#F58220] hover:underline">
            View Full Logs
          </Link>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-gray-400 py-4">No audit events recorded yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-mono font-bold text-gray-800">{log.action}</span>
                  <span className="text-gray-400 mx-2">•</span>
                  <span className="text-gray-600">{log.entityType}</span>
                </div>
                <span className="text-gray-400 shrink-0">
                  {new Date(log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
