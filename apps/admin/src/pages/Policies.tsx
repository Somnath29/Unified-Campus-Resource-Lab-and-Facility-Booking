import { useEffect, useState } from 'react';
import { policyAPI } from '../lib/api';
import PageHeader from '../components/PageHeader';
import { Save, AlertCircle, RotateCcw } from 'lucide-react';

interface Policy {
  id: string;
  departmentId: string;
  maxAdvanceDays: number;
  maxBookingHoursPerWeek: number;
  autoApproveStudentHours: number;
  requireFacultyEndorsement: boolean;
  autoReleaseMinutes: number;
  approvalSlaHours: number;
  escalateToRole: string;
  noShowThreshold: number;
  noShowBlockDays: number;
}

export default function Policies() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<Policy>>({});

  useEffect(() => {
    loadPolicies();
  }, []);

  const loadPolicies = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await policyAPI.list(1, 100);
      setPolicies(res.data.data || res.data.policies || []);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load policies');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (policy: Policy) => {
    setEditingId(policy.id);
    setEditForm(policy);
  };

  const handleSave = async (departmentId: string) => {
    try {
      setError('');
      setSuccess('');
      await policyAPI.update(departmentId, editForm);
      setSuccess('Policy updated successfully');
      setEditingId(null);
      await loadPolicies();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update policy');
    }
  };

  const handleReset = async (departmentId: string) => {
    if (!window.confirm('Reset policy to defaults?')) return;
    try {
      setError('');
      setSuccess('');
      await policyAPI.reset(departmentId);
      setSuccess('Policy reset to defaults');
      setEditingId(null);
      await loadPolicies();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to reset policy');
    }
  };

  if (loading) {
    return (
      <div className="loading-state py-24">
        <span className="spinner" />
        Loading policies…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Policies' }]}
        title="Department Policies"
        subtitle="Booking windows, approval SLAs and no-show penalties per department."
      />

      {/* Messages */}
      {error && (
        <div className="alert alert-error">
          <AlertCircle className="alert-icon" size={15} />
          <p className="alert-text">{error}</p>
        </div>
      )}

      {success && (
        <div className="alert alert-success">
          <p className="alert-text">{success}</p>
        </div>
      )}

      {/* Policies */}
      <div className="space-y-4">
        {policies.map((policy) => (
          <div key={policy.id} className="card p-5">
            {editingId === policy.id ? (
              // Edit Mode
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Advance Days */}
                  <div>
                    <label className="field-label">
                      Max Advance Days
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={editForm.maxAdvanceDays || 0}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          maxAdvanceDays: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                  {/* Weekly Quota */}
                  <div>
                    <label className="field-label">
                      Max Booking Hours/Week
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={editForm.maxBookingHoursPerWeek || 0}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          maxBookingHoursPerWeek: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                  {/* Auto-approve */}
                  <div>
                    <label className="field-label">
                      Auto-Approve Student Hours (≤ hours = auto-approved)
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={editForm.autoApproveStudentHours || 0}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          autoApproveStudentHours: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                  {/* Auto-release */}
                  <div>
                    <label className="field-label">
                      Auto-Release Minutes
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={editForm.autoReleaseMinutes || 0}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          autoReleaseMinutes: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                  {/* SLA */}
                  <div>
                    <label className="field-label">
                      Approval SLA Hours
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={editForm.approvalSlaHours || 0}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          approvalSlaHours: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                  {/* Escalate To */}
                  <div>
                    <label className="field-label">
                      Escalate To Role
                    </label>
                    <select
                      className="input"
                      value={editForm.escalateToRole || 'ADMINISTRATOR'}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          escalateToRole: e.target.value,
                        })
                      }
                    >
                      <option value="DEPARTMENT_APPROVER">Approver</option>
                      <option value="ADMINISTRATOR">Admin</option>
                    </select>
                  </div>
                  {/* No-show Threshold */}
                  <div>
                    <label className="field-label">
                      No-Show Threshold (N no-shows = penalty)
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={editForm.noShowThreshold || 3}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          noShowThreshold: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                  {/* No-show Block Days */}
                  <div>
                    <label className="field-label">
                      No-Show Block Days (M days to block)
                    </label>
                    <input
                      type="number"
                      className="input"
                      value={editForm.noShowBlockDays || 7}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          noShowBlockDays: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
                {/* Faculty Endorsement Checkbox */}
                <div className="flex gap-2">
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={editForm.requireFacultyEndorsement || false}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          requireFacultyEndorsement: e.target.checked,
                        })
                      }
                      className="mr-2"
                    />
                    <span className="text-[12px] text-gray-600">
                      Require Faculty Endorsement
                    </span>
                  </label>
                </div>
                {/* Buttons */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleSave(policy.departmentId)}
                    className="btn btn-primary"
                  >
                    <Save size={14} />
                    Save
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="btn btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleReset(policy.departmentId)}
                    className="btn btn-secondary btn-sm"
                  >
                    <RotateCcw size={13} />
                    Reset Defaults
                  </button>
                </div>
              </div>
            ) : (
              // View Mode
              <div>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <p className="stat-label">Department</p>
                    <h3 className="mt-1 text-[15px] font-bold tracking-tight text-ink">
                      {policy.departmentId}
                    </h3>
                  </div>
                  <button
                    onClick={() => handleEdit(policy)}
                    className="btn btn-primary btn-sm"
                  >
                    Edit
                  </button>
                </div>
                <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
                  {/* Booking Rules */}
                  <div>
                    <p className="stat-label">Max Advance</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">{policy.maxAdvanceDays} days</p>
                  </div>
                  <div>
                    <p className="stat-label">Weekly Quota</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">{policy.maxBookingHoursPerWeek}h</p>
                  </div>
                  <div>
                    <p className="stat-label">Auto-Approve (Students)</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">≤ {policy.autoApproveStudentHours}h</p>
                  </div>
                  <div>
                    <p className="stat-label">Faculty Endorsement</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">
                      {policy.requireFacultyEndorsement ? 'Required' : 'Not required'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 border-t border-line pt-4 md:grid-cols-4">
                  {/* Operational Rules */}
                  <div>
                    <p className="stat-label">Auto-Release</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">{policy.autoReleaseMinutes}m</p>
                  </div>
                  <div>
                    <p className="stat-label">Approval SLA</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">{policy.approvalSlaHours}h</p>
                  </div>
                  <div>
                    <p className="stat-label">No-Show Threshold</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">{policy.noShowThreshold} no-shows</p>
                  </div>
                  <div>
                    <p className="stat-label">No-Show Block Period</p>
                    <p className="mt-1 text-[14px] font-bold text-ink">{policy.noShowBlockDays} days</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
