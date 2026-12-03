import { useEffect, useState } from 'react';
import { timetableAPI } from '../lib/api';
import PageHeader from '../components/PageHeader';
import { Upload, AlertCircle, CheckCircle } from 'lucide-react';

interface TimetableSlot {
  id: string;
  courseCode: string;
  courseName: string;
  resourceId: string;
  resource?: { id: string; name: string };
  semester?: string;
  startTime: string;
  endTime: string;
  dayOfWeek: number;
}

export default function Timetable() {
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [semesters, setSemesters] = useState<string[]>([]);
  const [selectedSemester, setSelectedSemester] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const [replaceSemester, setReplaceSemester] = useState('');

  useEffect(() => {
    loadTimetable();
  }, [selectedSemester]);

  const loadTimetable = async () => {
    try {
      setLoading(true);
      const [res, semRes] = await Promise.all([
        timetableAPI.list(1, 50, selectedSemester ? { semester: selectedSemester } : {}),
        timetableAPI.semesters(),
      ]);
      setSlots(res.data.data || res.data.entries || []);
      setSemesters(semRes.data.semesters || semRes.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load timetable');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
    }
  };

  const handlePreview = async () => {
    if (!file) {
      setError('Please select a file');
      return;
    }

    try {
      setImportLoading(true);
      setError('');
      const res = await timetableAPI.import(file, replaceSemester || undefined);
      setPreviewData(res.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to preview import');
    } finally {
      setImportLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!file) return;

    try {
      setImportLoading(true);
      setError('');
      const res = await timetableAPI.confirmImport(file, replaceSemester || undefined);
      const created = res.data.created ?? res.data.createdCount ?? 0;
      setSuccess(`Successfully imported ${created} timetable entries`);
      setFile(null);
      setPreviewData(null);
      setReplaceSemester('');
      await loadTimetable();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to import timetable');
    } finally {
      setImportLoading(false);
    }
  };

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Timetable' }]}
        title="Timetable Management"
        subtitle="Imported academic slots that automatically reserve campus resources."
        actions={
          <select
            aria-label="Filter by semester"
            className="input max-w-[200px]"
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
          >
            <option value="">All Semesters</option>
            {semesters.map((sem) => (
              <option key={sem} value={sem}>{sem}</option>
            ))}
          </select>
        }
      />

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#F5C9C9] bg-[#FDECEC] px-4 py-3">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-[#B42318]" />
          <p className="text-[12px] font-medium text-[#8A1C13]">{error}</p>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#BFE5CF] bg-[#E9F6EF] px-4 py-3">
          <CheckCircle size={15} className="mt-0.5 shrink-0 text-[#137A45]" />
          <p className="text-[12px] font-medium text-[#0F5C34]">{success}</p>
        </div>
      )}

      <div className="card px-5 py-4">
        <div className="mb-3">
          <h2 className="section-title">Import Timetable</h2>
          <p className="section-sub mt-0.5">
            Upload the semester schedule to reserve rooms automatically.
          </p>
        </div>

        <div className="space-y-3">
          <label className="block cursor-pointer rounded-lg border border-dashed border-line bg-gray-50/70 px-4 py-5 text-center transition-colors hover:border-primary/40 hover:bg-primary/[0.03]">
            <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary-dark">
              <Upload size={16} strokeWidth={2} />
            </span>
            <span className="mt-2 block text-[12.5px] font-semibold text-ink">
              Choose a CSV or XLSX file
            </span>
            <span className="mt-0.5 block text-[11px] text-gray-500">
              {file ? file.name : 'No file selected'}
            </span>
            <input type="file" accept=".csv,.xlsx" onChange={handleFileSelect} className="hidden" />
          </label>

          <div className="flex flex-wrap items-end gap-3">
            <div className="w-full max-w-[240px]">
              <label htmlFor="replace-semester" className="field-label">
                Replace Semester (optional)
              </label>
              <input
                id="replace-semester"
                type="text"
                placeholder="e.g., Fall2026"
                className="input"
                value={replaceSemester}
                onChange={(e) => setReplaceSemester(e.target.value)}
              />
            </div>
            <button
              onClick={handlePreview}
              disabled={!file || importLoading}
              className="btn btn-primary disabled:opacity-50"
            >
              {importLoading ? 'Processing…' : 'Preview Import'}
            </button>
          </div>
        </div>
      </div>

      {previewData && (
        <div className="card px-5 py-4">
          <h2 className="section-title mb-3">Import Preview</h2>
          {previewData.errors && previewData.errors.length > 0 && (
            <div className="alert alert-warning mb-4 flex-col gap-1.5">
              <p className="alert-text">Errors found:</p>
              <ul className="alert-text list-inside list-disc space-y-0.5 opacity-90">
                {previewData.errors.slice(0, 5).map((err: any, i: number) => (
                  <li key={i}>Row {err.rowIndex + 1}: {err.error}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="mb-4 text-[11.5px] text-gray-500">
            Total valid entries: {previewData.summary?.valid ?? previewData.totalRows ?? previewData.preview?.length ?? 0}
          </p>

          <div className="overflow-x-auto mb-4">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Course</th>
                  <th>Day</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {previewData.preview?.slice(0, 5).map((slot: any, i: number) => (
                  <tr key={i} className="border-b">
                    <td className="px-4 py-2">{slot.roomCode}</td>
                    <td className="px-4 py-2">{slot.courseCode}</td>
                    <td className="px-4 py-2">{dayNames[slot.dayOfWeekNum || 0]}</td>
                    <td className="px-4 py-2">{slot.startTime}-{slot.endTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            onClick={handleConfirmImport}
            disabled={importLoading}
            className="btn btn-primary disabled:opacity-50"
          >
            {importLoading ? 'Importing...' : 'Confirm Import'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="loading-state">
          <span className="spinner" />
          Loading timetable…
        </div>
      ) : (
        <div className="card px-5 py-4">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="section-title">Current Timetable</h2>
              <p className="section-sub mt-0.5">Showing the most recent imported slots.</p>
            </div>
            <span className="chip">{slots.length} slots</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Room</th>
                  <th>Semester</th>
                  <th>Day</th>
                  <th>Start Time</th>
                  <th>End Time</th>
                </tr>
              </thead>
              <tbody>
                {slots.slice(0, 10).map((slot) => (
                  <tr key={slot.id}>
                    <td className="table-cell">{slot.courseCode}</td>
                    <td className="table-cell">{slot.resource?.name || slot.resourceId}</td>
                    <td className="table-cell">{slot.semester || '-'}</td>
                    <td className="table-cell">{dayNames[slot.dayOfWeek || 0]}</td>
                    <td className="table-cell">{new Date(slot.startTime).toLocaleTimeString()}</td>
                    <td className="table-cell">{new Date(slot.endTime).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {slots.length === 0 && (
            <p className="text-center text-gray-600 py-8">No timetable entries yet</p>
          )}
        </div>
      )}
    </div>
  );
}
