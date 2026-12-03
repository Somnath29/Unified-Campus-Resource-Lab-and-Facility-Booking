import { useEffect, useState } from 'react';
import { userAPI } from '../lib/api';
import PageHeader from '../components/PageHeader';
import { Plus, Edit, Trash2, Lock, AlertCircle, Upload } from 'lucide-react';

interface User {
  id: string;
  email: string;
  name?: string;
  fullName?: string;
  department?: string;
  role: string;
  isActive: boolean;
}

export default function Users() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ email: '', name: '', role: 'STUDENT', department: '' });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showImport, setShowImport] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<any>(null);

  useEffect(() => {
    loadUsers();
  }, [page, pageSize]);

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await userAPI.list(page, pageSize);
      const userList = res.data.data || res.data.users || [];
      setUsers(userList);
      setTotal(res.data.total ?? userList.length);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      await userAPI.create(formData);
      setFormData({ email: '', name: '', role: 'STUDENT', department: '' });
      setShowForm(false);
      setEditingUserId(null);
      setSuccess('User created successfully');
      await loadUsers();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create user');
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUserId) return;
    try {
      setError('');
      await userAPI.update(editingUserId, formData);
      setFormData({ email: '', name: '', role: 'STUDENT', department: '' });
      setShowForm(false);
      setEditingUserId(null);
      setSuccess('User updated successfully');
      await loadUsers();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update user');
    }
  };

  const handleDeactivate = async (id: string) => {
    try {
      setError('');
      await userAPI.updateStatus(id, false);
      await loadUsers();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to deactivate user');
    }
  };

  const handleActivate = async (id: string) => {
    try {
      setError('');
      await userAPI.updateStatus(id, true);
      await loadUsers();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to activate user');
    }
  };

  const handleRoleChange = async (id: string, role: string) => {
    try {
      setError('');
      await userAPI.updateRole(id, role);
      setSuccess('User role updated');
      await loadUsers();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update role');
    }
  };

  const handleResetPassword = async (id: string) => {
    try {
      setError('');
      await userAPI.resetPassword(id);
      setSuccess('Password reset email sent');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to send reset email');
    }
  };

  const handleCsvPreview = async () => {
    if (!csvFile) return;
    try {
      setError('');
      const res = await userAPI.importPreview(csvFile);
      setImportPreview(res.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to preview CSV');
    }
  };

  const handleCsvConfirm = async () => {
    if (!csvFile) return;
    try {
      setError('');
      const res = await userAPI.importConfirm(csvFile);
      setSuccess(`Imported ${res.data.created ?? res.data.createdCount ?? 0} users`);
      setImportPreview(null);
      setCsvFile(null);
      setShowImport(false);
      await loadUsers();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to confirm CSV import');
    }
  };

  const handleEdit = (user: User) => {
    setFormData({
      email: user.email,
      name: user.name || user.fullName || '',
      role: user.role,
      department: user.department || '',
    });
    setEditingUserId(user.id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredUsers = users.filter((user) => {
    const displayName = user.name || user.fullName || '';
    const matchesSearch =
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      displayName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === '' || user.role === roleFilter;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && user.isActive) ||
      (statusFilter === 'inactive' && !user.isActive);
    return matchesSearch && matchesRole && matchesStatus;
  });

  const filteredPages = Math.ceil(filteredUsers.length / pageSize);

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Users' }]}
        title="User Management"
        subtitle="Accounts, roles and access status across the campus."
        actions={
          <>
            <button onClick={() => setShowImport(!showImport)} className="btn btn-secondary">
              <Upload size={14} />
              Import CSV
            </button>
            <button onClick={() => { setShowForm(true); setEditingUserId(null); }} className="btn btn-primary">
              <Plus size={15} />
              Add User
            </button>
          </>
        }
      />

      <div className="space-y-5">
        {/* Search and Filters */}
        <div className="card p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <input
              type="text"
              placeholder="Search by email or name..."
              className="input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="input"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="">All Roles</option>
              <option value="STUDENT">Student</option>
              <option value="FACULTY">Faculty</option>
              <option value="DEPARTMENT_APPROVER">Approver</option>
              <option value="ADMINISTRATOR">Admin</option>
            </select>
            <select
              className="input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          {searchTerm || roleFilter || statusFilter !== 'all' ? (
            <div className="mt-2.5 text-[11.5px] text-gray-500">
              Showing {filteredUsers.length} of {total} users
              <button
                onClick={() => { setSearchTerm(''); setRoleFilter(''); setStatusFilter('all'); }}
                className="ml-2 text-primary hover:underline"
              >
                Clear filters
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Messages */}
      {success && (
        <div className="alert alert-success">
          <p className="alert-text">{success}</p>
        </div>
      )}

      {error && (
        <div className="alert alert-error">
          <AlertCircle className="alert-icon" size={15} />
          <p className="alert-text">{error}</p>
        </div>
      )}

      {/* CSV Import */}
      {showImport && (
        <div className="card p-5 space-y-4">
          <div>
            <h3 className="section-title">Import Users from CSV</h3>
            <p className="section-sub">Upload a CSV, preview the parsed rows, then confirm.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              className="text-sm"
            />
            <button onClick={handleCsvPreview} disabled={!csvFile} className="btn btn-secondary btn-sm disabled:opacity-50">
              Preview Import
            </button>
            <button onClick={() => { setShowImport(false); setImportPreview(null); }} className="btn btn-secondary btn-sm">
              Close
            </button>
          </div>
          {importPreview && (
            <div className="space-y-3">
              <p className="text-[11.5px] text-gray-500">Valid rows: {importPreview.totalRows}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Name</th>
                      <th>Role</th>
                      <th>Department</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.preview?.map((row: any, idx: number) => (
                      <tr key={idx} className="border-b">
                        <td className="px-3 py-2">{row.email}</td>
                        <td className="px-3 py-2">{row.name}</td>
                        <td className="px-3 py-2">{row.role}</td>
                        <td className="px-3 py-2">{row.department}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button onClick={handleCsvConfirm} className="btn btn-primary btn-sm">
                Confirm Import
              </button>
            </div>
          )}
        </div>
      )}

      {/* Form */}
      {showForm && (
        <div className="card p-5">
          <h3 className="section-title mb-4">
            {editingUserId ? 'Edit User' : 'Create New User'}
          </h3>
          <form onSubmit={editingUserId ? handleUpdateUser : handleCreateUser} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <input
                type="email"
                placeholder="Email"
                className="input"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
              <input
                type="text"
                placeholder="Name"
                className="input"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
              <input
                type="text"
                placeholder="Department (e.g., CS)"
                className="input"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              />
              <select
                className="input"
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              >
                <option value="STUDENT">Student</option>
                <option value="FACULTY">Faculty</option>
                <option value="DEPARTMENT_APPROVER">Approver</option>
                <option value="ADMINISTRATOR">Admin</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">
                {editingUserId ? 'Update' : 'Create'}
              </button>
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditingUserId(null); }}
                className="btn btn-secondary"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="loading-state">
          <span className="spinner" />
          Loading users…
        </div>
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.slice((page - 1) * pageSize, page * pageSize).map((user) => (
                  <tr key={user.id}>
                    <td className="table-cell">{user.email}</td>
                    <td className="table-cell">{user.name || user.fullName || '-'}</td>
                    <td className="table-cell">{user.department || '-'}</td>
                    <td className="table-cell">
                      <select
                        aria-label={`Role for ${user.email}`}
                        className="select-sm"
                        value={user.role}
                        onChange={(e) => handleRoleChange(user.id, e.target.value)}
                      >
                        <option value="STUDENT">Student</option>
                        <option value="FACULTY">Faculty</option>
                        <option value="DEPARTMENT_APPROVER">Approver</option>
                        <option value="ADMINISTRATOR">Admin</option>
                      </select>
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${user.isActive ? 'badge-success' : 'badge-error'}`}>
                        {user.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="table-cell">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEdit(user)}
                          className="row-action hover:text-primary-dark"
                          title="Edit"
                        >
                          <Edit size={15} />
                        </button>
                        {user.isActive ? (
                          <button
                            onClick={() => handleDeactivate(user.id)}
                            className="row-action hover:bg-[#FDECEC] hover:text-[#B42318]"
                            title="Deactivate"
                          >
                            <Trash2 size={15} />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleActivate(user.id)}
                            className="row-action hover:bg-[#E9F6EF] hover:text-[#137A45]"
                            title="Activate"
                          >
                            <Plus size={15} />
                          </button>
                        )}
                        <button
                          onClick={() => handleResetPassword(user.id)}
                          className="row-action"
                          title="Reset Password"
                        >
                          <Lock size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredUsers.length > 0 && (
            <div className="flex items-center justify-between">
              <div className="text-[11.5px] text-gray-500">
                Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, filteredUsers.length)} of{' '}
                {filteredUsers.length} users
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="btn btn-secondary btn-sm disabled:opacity-50"
                >
                  Previous
                </button>
                {Array.from({ length: Math.min(filteredPages, 5) }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`btn btn-sm ${page === p ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => setPage(Math.min(filteredPages, page + 1))}
                  disabled={page === filteredPages || filteredPages === 0}
                  className="btn btn-secondary btn-sm disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
          {filteredUsers.length === 0 && (
            <div className="card px-4 py-10 text-center text-[12px] text-gray-400">
              No users found matching your filters
            </div>
          )}
        </>
      )}
    </div>
  );
}
