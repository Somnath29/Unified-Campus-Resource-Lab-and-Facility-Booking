'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Search, UserPlus, CheckCircle, XCircle } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: 'STUDENT' | 'FACULTY' | 'DEPARTMENT_APPROVER' | 'ADMINISTRATOR';
  regNo?: string | null;
  department: string;
  isActive: boolean;
  createdAt: string;
}

const ROLES: AdminUserRow['role'][] = ['STUDENT', 'FACULTY', 'DEPARTMENT_APPROVER', 'ADMINISTRATOR'];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'STUDENT' as AdminUserRow['role'],
    department: 'School of Computer Science & Engineering',
    regNo: '',
  });

  const authHeaders = () => {
    const token = getStoredToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users?limit=200', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load users');
      setUsers(data.users || data.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleStatus = async (u: AdminUserRow) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/status`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      setFeedback(`${u.name} is now ${!u.isActive ? 'active' : 'deactivated'}.`);
      loadUsers();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRoleChange = async (u: AdminUserRow, role: AdminUserRow['role']) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/role`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update role');
      setFeedback(`Updated role for ${u.name} to ${role}.`);
      loadUsers();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify(newUser),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create user');
      setFeedback(`Created user ${newUser.email}.`);
      setShowCreate(false);
      setNewUser({
        name: '',
        email: '',
        password: '',
        role: 'STUDENT',
        department: 'School of Computer Science & Engineering',
        regNo: '',
      });
      loadUsers();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Users & Role Management</h1>
          <p className="text-sm text-gray-500">
            View campus accounts, activate/deactivate access, and assign roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((p) => !p)}
          className="px-4 py-2 bg-[#F58220] hover:bg-[#E06D0C] text-white text-xs font-bold rounded-xl flex items-center gap-2 self-start"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add User</span>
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

      {showCreate && (
        <form onSubmit={handleCreateUser} className="bg-white rounded-2xl border border-gray-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            placeholder="Full Name"
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <input
            required
            type="password"
            minLength={6}
            placeholder="Initial Password"
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <select
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value as AdminUserRow['role'] })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            placeholder="Department"
            value={newUser.department}
            onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-[#161922] text-white text-xs font-bold rounded-xl"
          >
            Create Account
          </button>
        </form>
      )}

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, role, or department..."
          className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs"
        />
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 uppercase text-[10px] font-bold">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  Loading users...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  No users found.
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/70">
                  <td className="px-4 py-3">
                    <div className="font-bold text-gray-900">{u.name}</div>
                    <div className="text-gray-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.department}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Role for ${u.email}`}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u, e.target.value as AdminUserRow['role'])}
                      className="px-2 py-1 border border-gray-200 rounded-lg bg-white font-semibold"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {u.isActive ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {u.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(u)}
                      className={`px-3 py-1 rounded-lg font-bold text-[11px] border transition ${
                        u.isActive
                          ? 'border-red-200 text-red-700 hover:bg-red-50'
                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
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
