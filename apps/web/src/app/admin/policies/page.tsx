'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Sliders, RotateCcw } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

export default function AdminPoliciesPage() {
  const [policies, setPolicies] = useState<any[]>([]);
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

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/policies', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load policies');
      setPolicies(data.policies || data.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPolicies();
  }, [loadPolicies]);

  const handleSave = async (p: any) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/policies/${p.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({
          maxAdvanceDays: Number(p.maxAdvanceDays),
          maxBookingHoursPerWeek: Number(p.maxBookingHoursPerWeek),
          autoApproveStudentHours: Number(p.autoApproveStudentHours),
          autoReleaseMinutes: Number(p.autoReleaseMinutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update policy');
      setFeedback(`Updated policy for ${p.department}.`);
      loadPolicies();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReset = async (p: any) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/policies/${p.id}/reset`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset policy');
      setFeedback(`Reset policy for ${p.department} to defaults.`);
      loadPolicies();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const updateLocal = (id: string, field: string, value: number) => {
    setPolicies((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900">Department Policies</h1>
        <p className="text-sm text-gray-500">
          Configure advance booking windows, weekly student hour quotas, and check-in release timers.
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

      {loading ? (
        <div className="text-xs text-gray-400 py-8 text-center">Loading policies...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {policies.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#F58220]" />
                  <h2 className="font-bold text-sm text-gray-900">{p.department}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleReset(p)}
                  className="text-xs text-gray-500 hover:text-gray-800 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-gray-600 block">Max Advance Days</span>
                  <input
                    type="number"
                    min={1}
                    value={p.maxAdvanceDays}
                    onChange={(e) => updateLocal(p.id, 'maxAdvanceDays', Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-xl"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-gray-600 block">Weekly Quota (hrs)</span>
                  <input
                    type="number"
                    min={1}
                    value={p.maxBookingHoursPerWeek}
                    onChange={(e) => updateLocal(p.id, 'maxBookingHoursPerWeek', Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-xl"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-gray-600 block">Student Auto-Approve (hrs)</span>
                  <input
                    type="number"
                    min={0}
                    value={p.autoApproveStudentHours}
                    onChange={(e) => updateLocal(p.id, 'autoApproveStudentHours', Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-xl"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-gray-600 block">Auto-Release (mins)</span>
                  <input
                    type="number"
                    min={5}
                    value={p.autoReleaseMinutes}
                    onChange={(e) => updateLocal(p.id, 'autoReleaseMinutes', Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-xl"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => handleSave(p)}
                className="px-4 py-2 bg-[#F58220] hover:bg-[#E06D0C] text-white text-xs font-bold rounded-xl"
              >
                Save Policy
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
