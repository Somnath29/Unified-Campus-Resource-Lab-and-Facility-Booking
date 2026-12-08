'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Building2, UserPlus, Trash2, Plus } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<any[]>([]);
  const [approvers, setApprovers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newDept, setNewDept] = useState({ code: '', name: '' });
  const [assignForm, setAssignForm] = useState({ departmentId: '', userId: '' });

  const authHeaders = () => {
    const token = getStoredToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/departments', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load departments');
      setDepartments(data.departments || []);
      setApprovers(data.eligibleApprovers || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/departments', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify(newDept),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create department');
      setFeedback(`Department ${newDept.name} created.`);
      setNewDept({ code: '', name: '' });
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/departments/assignments', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify(assignForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to assign approver');
      setFeedback('Approver assigned to department.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRemoveAssignment = async (assignmentId: string) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/departments/assignments?id=${encodeURIComponent(assignmentId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove assignment');
      setFeedback('Approver assignment removed.');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900">Departments & Approver Assignments</h1>
        <p className="text-sm text-gray-500">
          Manage campus departments and assign authorized Department Approvers.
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleCreateDept} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3 shadow-sm">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#F58220]" /> Add Department
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              required
              placeholder="Code (e.g. MECH)"
              value={newDept.code}
              onChange={(e) => setNewDept({ ...newDept, code: e.target.value })}
              className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
            />
            <input
              required
              placeholder="Department Name"
              value={newDept.name}
              onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
              className="px-3 py-2 border border-gray-200 rounded-xl text-xs sm:col-span-2"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-[#161922] text-white text-xs font-bold rounded-xl"
          >
            Create Department
          </button>
        </form>

        <form onSubmit={handleAssign} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3 shadow-sm">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#F58220]" /> Assign Department Approver
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              required
              value={assignForm.departmentId}
              onChange={(e) => setAssignForm({ ...assignForm, departmentId: e.target.value })}
              className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
            >
              <option value="">Select Department...</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
            <select
              required
              value={assignForm.userId}
              onChange={(e) => setAssignForm({ ...assignForm, userId: e.target.value })}
              className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
            >
              <option value="">Select Approver...</option>
              {approvers.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.email})
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-[#F58220] hover:bg-[#E06D0C] text-white text-xs font-bold rounded-xl"
          >
            Assign Approver
          </button>
        </form>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="text-xs text-gray-400 py-8 text-center">Loading departments...</div>
        ) : (
          departments.map((d) => (
            <div key={d.id} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-[#F58220]" />
                  <div>
                    <div className="font-bold text-sm text-gray-900">{d.name}</div>
                    <div className="text-xs text-gray-500">
                      Code: <span className="font-mono">{d.code}</span> • {d._count?.bookings ?? 0} bookings
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap gap-2">
                {(d.approvers || []).length === 0 ? (
                  <span className="text-xs text-gray-400">No approvers assigned yet.</span>
                ) : (
                  d.approvers.map((a: any) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-800 text-xs font-semibold border border-blue-100"
                    >
                      <span>{a.user?.name || a.user?.email}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAssignment(a.id)}
                        aria-label={`Remove ${a.user?.email}`}
                        className="text-blue-600 hover:text-red-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
