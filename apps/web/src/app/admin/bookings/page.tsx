'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Search, XCircle } from 'lucide-react';
import { getStoredToken } from '@/lib/api';
import { formatKolkataDateTime } from '@/lib/timezone';

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authHeaders = () => {
    const token = getStoredToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== 'ALL' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await fetch(`/api/bookings${qs}`, {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load bookings');
      setBookings(data.bookings || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancel = async (b: any) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${b.id}/cancel`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ reason: 'Cancelled by Administrator' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel booking');
      setFeedback(`Booking ${b.bookingNumber} cancelled.`);
      loadBookings();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const filtered = bookings.filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      b.bookingNumber?.toLowerCase().includes(q) ||
      b.resource?.name?.toLowerCase().includes(q) ||
      b.user?.name?.toLowerCase().includes(q) ||
      b.user?.email?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900">System-Wide Bookings</h1>
        <p className="text-sm text-gray-500">
          Inspect all reservations across every department and facility.
        </p>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search booking #, facility, or user..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold"
        >
          {['ALL', 'PENDING', 'CONFIRMED', 'APPROVED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'REJECTED'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 uppercase text-[10px] font-bold">
            <tr>
              <th className="px-4 py-3">Booking #</th>
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3">Requester</th>
              <th className="px-4 py-3">Schedule (IST)</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  Loading bookings...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  No bookings match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((b) => (
                <tr key={b.id} className="hover:bg-gray-50/70">
                  <td className="px-4 py-3 font-mono font-bold text-gray-800">{b.bookingNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{b.resource?.name}</div>
                    <div className="text-[11px] text-gray-400">{b.departmentId}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-800">{b.user?.name}</div>
                    <div className="text-[11px] text-gray-400">{b.user?.email}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{formatKolkataDateTime(b.startTime)}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-800">
                      {b.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {['PENDING', 'APPROVED', 'CONFIRMED'].includes(b.status) && (
                      <button
                        type="button"
                        onClick={() => handleCancel(b)}
                        className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-semibold text-[11px] inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3 h-3" /> Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
