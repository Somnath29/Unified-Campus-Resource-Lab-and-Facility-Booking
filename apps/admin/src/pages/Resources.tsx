import { useEffect, useState } from 'react';
import { resourceAPI } from '../lib/api';
import {
  INITIAL_RESOURCE_FORM,
  RESOURCE_CATEGORIES,
  ResourceFormState,
  getResourceStatus,
  matchesResourceStatusFilter,
  validateAndBuildResourcePayload,
} from '../lib/resourceForm';
import PageHeader from '../components/PageHeader';
import { Plus, Edit, Trash2, AlertCircle, Wrench, CalendarOff, Upload, Download, Eye } from 'lucide-react';

interface MaintenanceWindow {
  id: string;
  startTime: string;
  endTime: string;
  reason?: string;
}

interface BlackoutPeriod {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  reason?: string;
}

interface Resource {
  id: string;
  code?: string;
  name: string;
  description?: string;
  capacity?: number;
  category?: string;
  status?: string;
  building?: string;
  floor?: string;
  department?: string;
  operatingHours?: string;
  requiresApproval?: boolean;
  amenities?: string[];
  isAvailableNow?: boolean;
  isUnderMaintenance?: boolean;
  maintenanceWindows?: MaintenanceWindow[];
  deletedAt?: string | null;
}

export default function Resources() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [blackouts, setBlackouts] = useState<BlackoutPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<ResourceFormState>(INITIAL_RESOURCE_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedResource, setSelectedResource] = useState<Resource | null>(null);
  const [maintForm, setMaintForm] = useState({ startTime: '2026-11-28T09:00', endTime: '2026-11-28T17:00', reason: '' });
  const [showBlackouts, setShowBlackouts] = useState(false);
  const [blackoutForm, setBlackoutForm] = useState({ name: '', startDate: '2026-12-20', endDate: '2026-12-22', reason: '' });
  const [showImport, setShowImport] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    loadResources();
  }, [page, pageSize]);

  const loadResources = async () => {
    try {
      setLoading(true);
      setError('');
      const [res, blkRes] = await Promise.all([
        resourceAPI.list(page, pageSize),
        resourceAPI.listBlackouts(),
      ]);
      const resList = res.data.data || res.data.resources || [];
      setResources(resList);
      setTotal(res.data.total ?? resList.length);
      setBlackouts(blkRes.data.data || blkRes.data.blackouts || []);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load resources');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateAndBuildResourcePayload(formData);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      setError(validation.message);
      return;
    }

    try {
      setError('');
      setFieldErrors({});
      await resourceAPI.create(validation.data);
      setFormData(INITIAL_RESOURCE_FORM);
      setShowForm(false);
      setEditingId(null);
      setSuccess('Resource created successfully');
      await loadResources();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create resource');
    }
  };

  const handleUpdateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const validation = validateAndBuildResourcePayload(formData);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      setError(validation.message);
      return;
    }

    try {
      setError('');
      setFieldErrors({});
      await resourceAPI.update(editingId, validation.data);
      setFormData(INITIAL_RESOURCE_FORM);
      setShowForm(false);
      setEditingId(null);
      setSuccess('Resource updated successfully');
      await loadResources();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update resource');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this resource?')) return;
    try {
      setError('');
      await resourceAPI.delete(id);
      await loadResources();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete resource');
    }
  };

  const handleInspectResource = async (id: string) => {
    try {
      setError('');
      const res = await resourceAPI.get(id);
      setSelectedResource(res.data.resource || res.data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load resource details');
    }
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResource) return;
    try {
      setError('');
      await resourceAPI.addMaintenance(selectedResource.id, {
        startTime: new Date(maintForm.startTime).toISOString(),
        endTime: new Date(maintForm.endTime).toISOString(),
        reason: maintForm.reason,
      });
      setSuccess('Maintenance window added');
      await handleInspectResource(selectedResource.id);
      await loadResources();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to add maintenance window');
    }
  };

  const handleRemoveMaintenance = async (maintId: string) => {
    if (!selectedResource) return;
    try {
      setError('');
      await resourceAPI.removeMaintenance(maintId);
      setSuccess('Maintenance window removed');
      await handleInspectResource(selectedResource.id);
      await loadResources();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to remove maintenance window');
    }
  };

  const handleAddBlackout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      await resourceAPI.addBlackout({
        name: blackoutForm.name,
        startDate: new Date(blackoutForm.startDate).toISOString(),
        endDate: new Date(blackoutForm.endDate).toISOString(),
        reason: blackoutForm.reason,
      });
      setBlackoutForm({ name: '', startDate: '2026-12-20', endDate: '2026-12-22', reason: '' });
      setSuccess('Blackout period added');
      await loadResources();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to add blackout period');
    }
  };

  const handleRemoveBlackout = async (id: string) => {
    try {
      setError('');
      await resourceAPI.removeBlackout(id);
      setSuccess('Blackout period removed');
      await loadResources();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to remove blackout period');
    }
  };

  const handleCsvPreview = async () => {
    if (!csvFile) return;
    try {
      setError('');
      const res = await resourceAPI.importPreview(csvFile);
      setImportPreview(res.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to preview CSV');
    }
  };

  const handleCsvConfirm = async () => {
    if (!csvFile) return;
    try {
      setError('');
      const res = await resourceAPI.importConfirm(csvFile);
      setSuccess(`Imported ${res.data.created ?? res.data.createdCount ?? 0} resources`);
      setImportPreview(null);
      setCsvFile(null);
      setShowImport(false);
      await loadResources();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to confirm resource CSV import');
    }
  };

  const handleExport = async () => {
    try {
      const res = await resourceAPI.export();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `resources-${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
    } catch {
      setError('Failed to export resources');
    }
  };

  const handleEdit = (resource: Resource) => {
    setFormData({
      code: resource.code || '',
      name: resource.name || '',
      category: resource.category || 'CLASSROOM',
      building: resource.building || '',
      floor: resource.floor || '',
      department: resource.department || '',
      capacity: resource.capacity?.toString() || '30',
      operatingHours: resource.operatingHours || '08:00 AM - 08:00 PM',
      requiresApproval: Boolean(resource.requiresApproval),
      amenities: Array.isArray(resource.amenities) ? resource.amenities.join(', ') : '',
    });
    setFieldErrors({});
    setEditingId(resource.id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredResources = resources.filter((resource) => {
    const matchesSearch =
      resource.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (resource.description && resource.description.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCategory = categoryFilter === '' || resource.category === categoryFilter;
    const matchesStatus = matchesResourceStatusFilter(resource, statusFilter);
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const filteredPages = Math.ceil(filteredResources.length / pageSize);

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Resources' }]}
        title="Campus Resources"
        subtitle="Rooms, labs, equipment and vehicles available for booking."
        actions={
          <>
            <button onClick={() => setShowBlackouts(!showBlackouts)} className="btn btn-secondary">
              <CalendarOff size={14} />
              Blackouts ({blackouts.length})
            </button>
            <button onClick={() => setShowImport(!showImport)} className="btn btn-secondary">
              <Upload size={14} />
              Import CSV
            </button>
            <button onClick={handleExport} className="btn btn-secondary">
              <Download size={14} />
              Export CSV
            </button>
            <button
              onClick={() => {
                setFormData(INITIAL_RESOURCE_FORM);
                setFieldErrors({});
                setError('');
                setEditingId(null);
                setShowForm(true);
              }}
              className="btn btn-primary"
            >
              <Plus size={15} />
              Add Resource
            </button>
          </>
        }
      />

      <div className="space-y-5">
        {/* Search and Filters */}
        <div className="card p-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <input
              type="text"
              placeholder="Search by name or description..."
              className="input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="input"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {RESOURCE_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            <select
              className="input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="available">Available</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>
          {searchTerm || categoryFilter || statusFilter !== 'all' ? (
            <div className="mt-2.5 text-[11.5px] text-gray-500">
              Showing {filteredResources.length} of {total} resources
              <button
                onClick={() => { setSearchTerm(''); setCategoryFilter(''); setStatusFilter('all'); }}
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

      {/* Blackout Periods Manager */}
      {showBlackouts && (
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="section-title">Campus Blackout Periods</h3>
              <p className="section-sub">Dates when the whole campus is unavailable for booking.</p>
            </div>
            <button onClick={() => setShowBlackouts(false)} className="btn btn-secondary btn-sm">Close</button>
          </div>
          <form onSubmit={handleAddBlackout} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Blackout Name"
              className="input"
              value={blackoutForm.name}
              onChange={(e) => setBlackoutForm({ ...blackoutForm, name: e.target.value })}
              required
            />
            <input
              type="date"
              className="input"
              value={blackoutForm.startDate}
              onChange={(e) => setBlackoutForm({ ...blackoutForm, startDate: e.target.value })}
              required
            />
            <input
              type="date"
              className="input"
              value={blackoutForm.endDate}
              onChange={(e) => setBlackoutForm({ ...blackoutForm, endDate: e.target.value })}
              required
            />
            <button type="submit" className="btn btn-primary">Add Blackout</button>
          </form>
          <div className="space-y-2">
            {blackouts.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg border border-line bg-gray-50/70 px-3 py-2.5 text-[12px]">
                <div>
                  <span className="font-semibold">{b.name}</span>
                  <span className="text-gray-600 ml-2">
                    ({new Date(b.startDate).toLocaleDateString()} – {new Date(b.endDate).toLocaleDateString()})
                  </span>
                </div>
                <button onClick={() => handleRemoveBlackout(b.id)} className="text-red-600 hover:underline text-xs">
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Resource Details + Maintenance Windows */}
      {selectedResource && (
        <div className="card border-l-[3px] border-l-primary p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="section-title">{selectedResource.name} — Maintenance Windows</h3>
              <p className="section-sub">{selectedResource.description || 'No description'} • {selectedResource.department || 'General'}</p>
            </div>
            <button onClick={() => setSelectedResource(null)} className="btn btn-secondary btn-sm">Close</button>
          </div>
          <form onSubmit={handleAddMaintenance} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="datetime-local"
              className="input"
              value={maintForm.startTime}
              onChange={(e) => setMaintForm({ ...maintForm, startTime: e.target.value })}
              required
            />
            <input
              type="datetime-local"
              className="input"
              value={maintForm.endTime}
              onChange={(e) => setMaintForm({ ...maintForm, endTime: e.target.value })}
              required
            />
            <input
              type="text"
              placeholder="Reason (e.g., HVAC check)"
              className="input"
              value={maintForm.reason}
              onChange={(e) => setMaintForm({ ...maintForm, reason: e.target.value })}
            />
            <button type="submit" className="btn btn-primary">Add Maintenance</button>
          </form>
          <div className="space-y-2">
            {(selectedResource.maintenanceWindows || []).length === 0 ? (
              <p className="text-[11.5px] text-gray-400">No maintenance windows scheduled.</p>
            ) : (
              selectedResource.maintenanceWindows?.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-cream-line bg-cream px-3 py-2.5 text-[12px] text-[#7A4A11]">
                  <div>
                    <span className="font-semibold">{m.reason || 'Maintenance'}</span>
                    <span className="text-gray-600 ml-2">
                      {new Date(m.startTime).toLocaleString()} – {new Date(m.endTime).toLocaleString()}
                    </span>
                  </div>
                  <button onClick={() => handleRemoveMaintenance(m.id)} className="text-red-600 hover:underline text-xs">
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* CSV Import */}
      {showImport && (
        <div className="card p-5 space-y-4">
          <div>
            <h3 className="section-title">Import Resources from CSV</h3>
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
            {editingId ? 'Edit Resource' : 'Create New Resource'}
          </h3>
          <form onSubmit={editingId ? handleUpdateResource : handleCreateResource} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-code">
                  Resource Code <span className="text-red-500">*</span>
                </label>
                <input
                  id="resource-code"
                  type="text"
                  placeholder="e.g., CSE-CR-204"
                  className="input"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  required
                />
                {fieldErrors.code && <p className="mt-1 text-xs text-red-600">{fieldErrors.code}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-name">
                  Resource Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="resource-name"
                  type="text"
                  placeholder="e.g., CSE Classroom 204"
                  className="input"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
                {fieldErrors.name && <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-category">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  id="resource-category"
                  className="input"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  required
                >
                  {RESOURCE_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.category && <p className="mt-1 text-xs text-red-600">{fieldErrors.category}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-building">
                  Building <span className="text-red-500">*</span>
                </label>
                <input
                  id="resource-building"
                  type="text"
                  placeholder="e.g., CSE Block 34"
                  className="input"
                  value={formData.building}
                  onChange={(e) => setFormData({ ...formData, building: e.target.value })}
                  required
                />
                {fieldErrors.building && <p className="mt-1 text-xs text-red-600">{fieldErrors.building}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-floor">
                  Floor (Optional)
                </label>
                <input
                  id="resource-floor"
                  type="text"
                  placeholder="e.g., 2nd Floor"
                  className="input"
                  value={formData.floor}
                  onChange={(e) => setFormData({ ...formData, floor: e.target.value })}
                />
                {fieldErrors.floor && <p className="mt-1 text-xs text-red-600">{fieldErrors.floor}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-department">
                  Department
                </label>
                <input
                  id="resource-department"
                  type="text"
                  placeholder="e.g., School of Computer Science & Engineering"
                  className="input"
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                />
                {fieldErrors.department && <p className="mt-1 text-xs text-red-600">{fieldErrors.department}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-capacity">
                  Capacity <span className="text-red-500">*</span>
                </label>
                <input
                  id="resource-capacity"
                  type="number"
                  min={1}
                  step={1}
                  placeholder="e.g., 60"
                  className="input"
                  value={formData.capacity}
                  onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                  required
                />
                {fieldErrors.capacity && <p className="mt-1 text-xs text-red-600">{fieldErrors.capacity}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-operating-hours">
                  Operating Hours
                </label>
                <input
                  id="resource-operating-hours"
                  type="text"
                  placeholder="08:00 AM - 08:00 PM"
                  className="input"
                  value={formData.operatingHours}
                  onChange={(e) => setFormData({ ...formData, operatingHours: e.target.value })}
                />
                {fieldErrors.operatingHours && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.operatingHours}</p>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor="resource-amenities">
                  Amenities (Optional, comma-separated)
                </label>
                <input
                  id="resource-amenities"
                  type="text"
                  placeholder="e.g., Projector, Smart Board, AC, Whiteboard"
                  className="input"
                  value={formData.amenities}
                  onChange={(e) => setFormData({ ...formData, amenities: e.target.value })}
                />
              </div>

              <div className="md:col-span-2 flex items-center gap-2 pt-1">
                <input
                  id="resource-requires-approval"
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  checked={formData.requiresApproval}
                  onChange={(e) => setFormData({ ...formData, requiresApproval: e.target.checked })}
                />
                <label htmlFor="resource-requires-approval" className="text-sm text-gray-700">
                  Requires Approval before booking confirmation
                </label>
              </div>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">
                {editingId ? 'Update' : 'Create'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                  setFieldErrors({});
                }}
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
          Loading resources…
        </div>
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Capacity</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredResources.slice((page - 1) * pageSize, page * pageSize).map((resource) => {
                  const status = getResourceStatus(resource);
                  return (
                  <tr key={resource.id} className={resource.deletedAt ? 'opacity-50' : ''}>
                    <td className="table-cell font-medium">{resource.name}</td>
                    <td className="table-cell">
                      <span className="badge badge-info">{resource.category || 'Other'}</span>
                    </td>
                    <td className="table-cell">{resource.capacity || '-'}</td>
                    <td className="table-cell">
                      <span className={`badge ${status === 'AVAILABLE' ? 'badge-success' : 'badge-warning'}`}>
                        {status}
                      </span>
                    </td>
                    <td className="table-cell">
                      {!resource.deletedAt && (
                        <div className="flex gap-0.5">
                          <button
                            onClick={() => handleInspectResource(resource.id)}
                            className="row-action"
                            title="View Details & Maintenance"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            onClick={() => handleEdit(resource)}
                            className="row-action hover:text-primary-dark"
                            title="Edit"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            onClick={() => handleInspectResource(resource.id)}
                            className="row-action"
                            title="Maintenance Windows"
                          >
                            <Wrench size={15} />
                          </button>
                          <button
                            onClick={() => handleDelete(resource.id)}
                            className="row-action hover:bg-[#FDECEC] hover:text-[#B42318]"
                            title="Delete"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredResources.length > 0 && (
            <div className="flex items-center justify-between">
              <div className="text-[11.5px] text-gray-500">
                Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, filteredResources.length)} of{' '}
                {filteredResources.length} resources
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
          {filteredResources.length === 0 && (
            <div className="card px-4 py-10 text-center text-[12px] text-gray-400">
              No resources found matching your filters
            </div>
          )}
        </>
      )}
    </div>
  );
}
