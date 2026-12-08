'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Clock,
  Upload,
  Download,
  CalendarDays,
  Table as TableIcon,
  CheckCircle2,
  AlertTriangle,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { getStoredToken } from '@/lib/api';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKLY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday to Sunday

const SAMPLE_CSV = [
  'Course Code,Course Name,Resource Code,Day,Start Time,End Time,Semester,Section,Faculty',
  'CSE301,Operating Systems (DEMO),CSE-CR-204,Monday,10:00,11:00,Fall 2026,K22PG,Dr. Demo Faculty',
  'ECE204,Digital Electronics (DEMO),ECE-CR-331,Wednesday,14:00,15:00,Fall 2026,E22AB,',
].join('\n');

export default function AdminTimetablePage() {
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // View & Filters
  const [viewMode, setViewMode] = useState<'WEEKLY' | 'TABLE'>('WEEKLY');
  const [dayFilter, setDayFilter] = useState<string>('ALL');
  const [resourceFilter, setResourceFilter] = useState<string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');

  // Upload Modal State
  const [showUpload, setShowUpload] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<any | null>(null);
  const [importResult, setImportResult] = useState<any | null>(null);

  const authHeaders = (includeJson = true): Record<string, string> => {
    const token = getStoredToken();
    return {
      ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const safeJson = async (res: Response) => {
    const text = await res.text();
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      return { error: `Unexpected server response (HTTP ${res.status})` };
    }
  };

  const loadTimetable = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/timetable?limit=200', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await safeJson(res);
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

  const filterOptions = useMemo(() => {
    const resources = Array.from(
      new Set(entries.map((e) => e.resource?.code || e.resource?.name).filter(Boolean))
    ).sort();
    const semesters = Array.from(new Set(entries.map((e) => e.semester).filter(Boolean))).sort();
    const sections = Array.from(new Set(entries.map((e) => e.section).filter(Boolean))).sort();
    return { resources, semesters, sections };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (dayFilter !== 'ALL' && String(e.dayOfWeek) !== dayFilter) return false;
      if (
        resourceFilter !== 'ALL' &&
        e.resource?.code !== resourceFilter &&
        e.resource?.name !== resourceFilter
      ) {
        return false;
      }
      if (semesterFilter !== 'ALL' && e.semester !== semesterFilter) return false;
      if (sectionFilter !== 'ALL' && e.section !== sectionFilter) return false;
      return true;
    });
  }, [entries, dayFilter, resourceFilter, semesterFilter, sectionFilter]);

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lpu-timetable-template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (file: File | null) => {
    setSelectedFile(file);
    setPreviewResult(null);
    setImportResult(null);
    setUploadError(null);
    if (!file) return;

    setIsPreviewing(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('confirm', 'false');
      const res = await fetch('/api/admin/timetable/import', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(false),
        body: fd,
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to parse timetable file');
      setPreviewResult(data);
    } catch (err: any) {
      setUploadError(err.message || 'Unable to parse file.');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile) return;
    setIsImporting(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('confirm', 'true');
      const res = await fetch('/api/admin/timetable/import', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(false),
        body: fd,
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Timetable import failed');
      setImportResult(data);
      setFeedback(
        `Imported ${data.createdCount ?? data.created ?? 0} timetable entries${
          data.rejectedCount ? ` (${data.rejectedCount} rejected)` : ''
        }.`
      );
      loadTimetable();
    } catch (err: any) {
      setUploadError(err.message || 'Timetable import failed.');
    } finally {
      setIsImporting(false);
    }
  };

  const resetModal = () => {
    setShowUpload(false);
    setSelectedFile(null);
    setPreviewResult(null);
    setImportResult(null);
    setUploadError(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Academic Timetable Schedule</h1>
          <p className="text-sm text-gray-500">
            Scheduled university classes that automatically block conflicting room reservations.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('WEEKLY')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 ${
                viewMode === 'WEEKLY' ? 'bg-[#161922] text-white' : 'text-gray-600'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Weekly
            </button>
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 ${
                viewMode === 'TABLE' ? 'bg-[#161922] text-white' : 'text-gray-600'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" /> Table
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="px-4 py-2 bg-[#F58220] hover:bg-[#E06D0C] text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-sm"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Timetable</span>
          </button>
        </div>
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

      {/* Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-3.5 rounded-2xl border border-gray-100 shadow-sm text-xs">
        <select
          aria-label="Filter by day"
          value={dayFilter}
          onChange={(e) => setDayFilter(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-xl bg-gray-50"
        >
          <option value="ALL">All Days (Mon–Sun)</option>
          {WEEKLY_ORDER.map((d) => (
            <option key={d} value={String(d)}>
              {DAYS[d]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by resource"
          value={resourceFilter}
          onChange={(e) => setResourceFilter(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-xl bg-gray-50"
        >
          <option value="ALL">All Classrooms / Resources</option>
          {filterOptions.resources.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by semester"
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-xl bg-gray-50"
        >
          <option value="ALL">All Semesters</option>
          {filterOptions.semesters.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by section"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-xl bg-gray-50"
        >
          <option value="ALL">All Sections</option>
          {filterOptions.sections.map((sec) => (
            <option key={sec} value={sec}>
              Section {sec}
            </option>
          ))}
        </select>
      </div>

      {/* Empty State or Schedule Views */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-xs text-gray-400">
          Loading timetable...
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center space-y-3 shadow-sm">
          <FileSpreadsheet className="w-10 h-10 text-gray-300 mx-auto" />
          <div className="text-sm font-bold text-gray-800">No timetable entries found</div>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Upload a CSV or Excel (.xlsx) academic schedule to automatically block occupied
            classrooms and labs during lecture hours.
          </p>
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="px-4 py-2 bg-[#F58220] hover:bg-[#E06D0C] text-white text-xs font-bold rounded-xl inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Timetable</span>
          </button>
        </div>
      ) : viewMode === 'WEEKLY' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {WEEKLY_ORDER.filter((d) => dayFilter === 'ALL' || String(d) === dayFilter).map((dayIdx) => {
            const dayEntries = filteredEntries
              .filter((e) => e.dayOfWeek === dayIdx)
              .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));

            return (
              <div
                key={dayIdx}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col min-h-[220px]"
              >
                <div className="px-3.5 py-2.5 border-b border-gray-100 bg-gray-50/70 rounded-t-2xl flex items-center justify-between">
                  <span className="font-extrabold text-xs text-gray-900">{DAYS[dayIdx]}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-gray-200/70 text-gray-700">
                    {dayEntries.length}
                  </span>
                </div>
                <div className="p-2.5 space-y-2 flex-1">
                  {dayEntries.length === 0 ? (
                    <p className="text-[11px] text-gray-400 text-center py-6">No classes</p>
                  ) : (
                    dayEntries.map((e) => (
                      <div
                        key={e.id}
                        className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200/70 text-[11px] space-y-1"
                      >
                        <div className="font-mono font-bold text-[#9A3412] flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {e.startTime}–{e.endTime}
                          </span>
                        </div>
                        <div className="font-bold text-gray-900 leading-snug">
                          {e.courseCode} • {e.courseName}
                        </div>
                        <div className="text-gray-600">
                          {e.resource?.code || e.resource?.name || e.resourceId}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          {e.semester} • Sec {e.section}
                          {e.instructorName && e.instructorName !== 'TBA' ? ` • ${e.instructorName}` : ''}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Classroom / Resource</th>
                <th className="px-4 py-3">Day</th>
                <th className="px-4 py-3">Time (IST)</th>
                <th className="px-4 py-3">Semester &amp; Section</th>
                <th className="px-4 py-3">Faculty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredEntries.map((e) => (
                <tr key={e.id} className="hover:bg-gray-50/70">
                  <td className="px-4 py-3">
                    <div className="font-bold text-gray-900">{e.courseCode}</div>
                    <div className="text-gray-500">{e.courseName}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {e.resource?.name || e.resourceId}{' '}
                    {e.resource?.code && (
                      <span className="font-mono text-[10px] text-gray-500">({e.resource.code})</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-gray-700">
                    {DAYS[e.dayOfWeek] ?? e.dayOfWeek}
                  </td>
                  <td className="px-4 py-3 font-mono text-gray-700 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#F58220]" />
                      {e.startTime} - {e.endTime}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {e.semester || 'Current'} • Sec {e.section || 'A'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{e.instructorName || 'TBA'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Upload Timetable Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">Upload Academic Timetable</h2>
                <p className="text-xs text-gray-500">
                  Supports CSV and Excel (.xlsx). Preview &amp; validate rows before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={resetModal}
                aria-label="Close upload modal"
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Step 1 & 2: Template & File Selection */}
              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-gray-900">Accepted Format &amp; Columns</div>
                    <div className="text-[11px] text-gray-600">
                      Required: Course Code, Course Name, Resource Code, Day (Monday–Sunday), Start
                      Time (HH:mm), End Time (HH:mm), Semester, Section. Optional: Faculty.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-100 rounded-xl font-bold text-gray-800 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-[#F58220]" />
                    <span>Download Sample CSV</span>
                  </button>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Choose Timetable File (.csv or .xlsx)
                  </label>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-gray-700 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:font-bold file:bg-[#FFF4EA] file:text-[#9A3412] hover:file:bg-amber-100"
                  />
                </div>
              </div>

              {isPreviewing && (
                <div className="py-6 text-center text-gray-500 font-semibold">
                  Parsing and validating timetable rows...
                </div>
              )}

              {uploadError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 font-semibold">
                  {uploadError}
                </div>
              )}

              {/* Step 3, 4, 5: Summary, Validation Errors & Preview */}
              {previewResult && !importResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-center">
                      <div className="text-[10px] text-gray-500 font-bold uppercase">Total</div>
                      <div className="text-lg font-black text-gray-900">
                        {previewResult.summary?.total ?? 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                      <div className="text-[10px] text-emerald-700 font-bold uppercase">Valid</div>
                      <div className="text-lg font-black text-emerald-800">
                        {previewResult.summary?.valid ?? 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-center">
                      <div className="text-[10px] text-red-700 font-bold uppercase">Invalid</div>
                      <div className="text-lg font-black text-red-800">
                        {previewResult.summary?.invalid ?? 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
                      <div className="text-[10px] text-amber-700 font-bold uppercase">Duplicates</div>
                      <div className="text-lg font-black text-amber-800">
                        {previewResult.summary?.duplicates ?? 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-center">
                      <div className="text-[10px] text-orange-700 font-bold uppercase">Conflicts</div>
                      <div className="text-lg font-black text-orange-800">
                        {previewResult.summary?.conflicts ?? 0}
                      </div>
                    </div>
                  </div>

                  {(previewResult.errors || []).length > 0 && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-1 max-h-36 overflow-y-auto">
                      <div className="font-bold text-red-800 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Validation Issues ({previewResult.errors.length})</span>
                      </div>
                      {previewResult.errors.map((err: any, i: number) => (
                        <div key={i} className="text-[11px] text-red-700">
                          Row {err.rowIndex} [{err.type}]: {err.error}
                        </div>
                      ))}
                    </div>
                  )}

                  {(previewResult.preview || []).length > 0 && (
                    <div className="border border-gray-200 rounded-xl overflow-x-auto max-h-56">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase font-bold">
                          <tr>
                            <th className="px-3 py-2">Course</th>
                            <th className="px-3 py-2">Resource</th>
                            <th className="px-3 py-2">Day</th>
                            <th className="px-3 py-2">Time</th>
                            <th className="px-3 py-2">Sem / Sec</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {previewResult.preview.map((row: any, idx: number) => (
                            <tr key={idx}>
                              <td className="px-3 py-2 font-semibold">
                                {row.courseCode} • {row.courseName}
                              </td>
                              <td className="px-3 py-2 font-mono">{row.roomCode}</td>
                              <td className="px-3 py-2">{DAYS[row.dayOfWeek]}</td>
                              <td className="px-3 py-2 font-mono">
                                {row.startTime}-{row.endTime}
                              </td>
                              <td className="px-3 py-2">
                                {row.semester} / {row.section}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Step 6: Import Results */}
              {importResult && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="font-bold text-emerald-900 flex items-center gap-2 text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>
                      Successfully imported {importResult.createdCount ?? importResult.created} timetable entries!
                    </span>
                  </div>
                  {(importResult.errors || []).length > 0 && (
                    <div className="text-[11px] text-amber-900">
                      {importResult.errors.length} row(s) were skipped due to validation/conflict errors.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetModal}
                className="px-4 py-2 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-700"
              >
                {importResult ? 'Done' : 'Cancel'}
              </button>
              {previewResult && !importResult && (
                <button
                  type="button"
                  disabled={isImporting || (previewResult.summary?.valid ?? 0) === 0}
                  onClick={handleConfirmImport}
                  className="px-4 py-2 rounded-xl bg-[#F58220] hover:bg-[#E06D0C] disabled:opacity-50 text-white text-xs font-bold"
                >
                  {isImporting
                    ? 'Importing...'
                    : `Confirm & Import (${previewResult.summary?.valid ?? 0} Valid)`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
