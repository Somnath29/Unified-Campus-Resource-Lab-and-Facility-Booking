'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Clock } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AdminTimetablePage() {
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const authHeaders = () => {
    const token = getStoredToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadTimetable = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/timetable', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load timetable');
      setEntries(data.entries || data.timetable || data.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTimetable();
  }, [loadTimetable]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900">Academic Timetable Schedule</h1>
        <p className="text-sm text-gray-500">
          Scheduled university classes that automatically block ad-hoc room reservations.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 uppercase text-[10px] font-bold">
            <tr>
              <th className="px-4 py-3">Course</th>
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3">Day</th>
              <th className="px-4 py-3">Time (IST)</th>
              <th className="px-4 py-3">Semester</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  Loading timetable...
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  No timetable entries found.
                </td>
              </tr>
            ) : (
              entries.map((e) => (
                <tr key={e.id} className="hover:bg-gray-50/70">
                  <td className="px-4 py-3">
                    <div className="font-bold text-gray-900">{e.courseCode}</div>
                    <div className="text-gray-500">{e.courseName}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-700">{e.resource?.name || e.resourceId}</td>
                  <td className="px-4 py-3 font-semibold text-gray-700">
                    {DAYS[e.dayOfWeek] ?? e.dayOfWeek}
                  </td>
                  <td className="px-4 py-3 font-mono text-gray-700 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#F58220]" />
                    {e.startTime} - {e.endTime}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{e.semester || 'Active'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
