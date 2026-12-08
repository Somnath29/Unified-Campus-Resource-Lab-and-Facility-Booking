'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Wrench, Trash2, CheckCircle, ShieldAlert } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

const CATEGORIES = ['CLASSROOM', 'LAB', 'SEMINAR_HALL', 'AUDITORIUM', 'SPORTS', 'EQUIPMENT', 'TRANSPORT'] as const;

export default function AdminResourcesPage() {
  const [resources, setResources] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    name: '',
    code: '',
    category: 'CLASSROOM',
    building: '',
    floor: '1st Floor',
    capacity: 40,
    department: 'School of Computer Science & Engineering',
    requiresApproval: false,
    operatingHours: '08:00 AM - 08:00 PM',
  });

  const authHeaders = () => {
    const token = getStoredToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadResources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/resources?limit=200', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load resources');
      setResources(data.resources || data.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/resources', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ ...form, capacity: Number(form.capacity) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create resource');
      setFeedback(`Created resource ${form.name} (${form.code}).`);
      setShowForm(false);
      setForm({ ...form, name: '', code: '', building: '' });
      loadResources();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleApproval = async (r: any) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/resources/${r.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ requiresApproval: !r.requiresApproval }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update approval policy');
      setFeedback(`${r.name} now ${!r.requiresApproval ? 'requires approval' : 'allows direct booking'}.`);
      loadResources();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const safeParseJson = async (res: Response) => {
    const text = await res.text();
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      return { error: `Unexpected server response (HTTP ${res.status})` };
    }
  };

  const handleToggleMaintenance = async (r: any) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/resources/${r.id}/maintenance`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({
          isUnderMaintenance: !r.isUnderMaintenance,
          maintenanceReason: !r.isUnderMaintenance ? 'Scheduled maintenance by Admin' : null,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || `Failed to update maintenance status (HTTP ${res.status})`);
      setFeedback(data.message || `${r.name} maintenance mode ${!r.isUnderMaintenance ? 'enabled' : 'cleared'}.`);
      loadResources();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSoftDelete = async (r: any) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/resources/${r.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to deactivate resource');
      setFeedback(`Deactivated resource ${r.name}.`);
      loadResources();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Resource Management</h1>
          <p className="text-sm text-gray-500">
            Create facilities, configure approval requirements, and manage maintenance availability.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="px-4 py-2 bg-[#F58220] hover:bg-[#E06D0C] text-white text-xs font-bold rounded-xl flex items-center gap-2 self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Add Resource</span>
        </button>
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

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-gray-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            placeholder="Resource Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <input
            required
            placeholder="Code (e.g. CSE-LAB-09)"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            required
            placeholder="Building (e.g. Block 34)"
            value={form.building}
            onChange={(e) => setForm({ ...form, building: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <input
            required
            type="number"
            min={1}
            placeholder="Capacity"
            value={form.capacity}
            onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <input
            required
            placeholder="Department"
            value={form.department}
            onChange={(e) => setForm({ ...form, department: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
            <input
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(e) => setForm({ ...form, requiresApproval: e.target.checked })}
            />
            Requires Approver Endorsement
          </label>
          <button
            type="submit"
            className="px-4 py-2 bg-[#161922] text-white text-xs font-bold rounded-xl sm:col-span-2"
          >
            Save Resource
          </button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 uppercase text-[10px] font-bold">
            <tr>
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Approval</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  Loading resources...
                </td>
              </tr>
            ) : (
              resources.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50/70">
                  <td className="px-4 py-3">
                    <div className="font-bold text-gray-900">{r.name}</div>
                    <div className="text-gray-500">
                      {r.code} • {r.category} • Cap {r.capacity}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{r.department}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleApproval(r)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        r.requiresApproval
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {r.requiresApproval ? 'Needs Approval' : 'Direct Booking'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    {r.isUnderMaintenance ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        <ShieldAlert className="w-3 h-3" /> Maintenance
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle className="w-3 h-3" /> Operational
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => handleToggleMaintenance(r)}
                      className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 font-semibold text-[11px] inline-flex items-center gap-1"
                    >
                      <Wrench className="w-3 h-3" />
                      {r.isUnderMaintenance ? 'Restore' : 'Maintenance'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSoftDelete(r)}
                      className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-semibold text-[11px] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Deactivate
                    </button>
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
