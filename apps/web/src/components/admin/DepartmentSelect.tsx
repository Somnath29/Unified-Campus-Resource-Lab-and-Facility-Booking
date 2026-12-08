'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Building2, AlertCircle } from 'lucide-react';
import { getStoredToken } from '@/lib/api';

export interface DepartmentOption {
  id: string;
  code: string;
  name: string;
}

interface DepartmentSelectProps {
  value: string;
  onChange: (departmentId: string, option?: DepartmentOption) => void;
  departments?: DepartmentOption[];
  loading?: boolean;
  error?: string | null;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  allowCampusWide?: boolean;
  ariaLabel?: string;
  compact?: boolean;
}

export function DepartmentSelect({
  value,
  onChange,
  departments: externalDepartments,
  loading: externalLoading,
  error: externalError,
  placeholder = 'Select department...',
  required = false,
  disabled = false,
  allowCampusWide = false,
  ariaLabel = 'Department',
  compact = false,
}: DepartmentSelectProps) {
  const [internalDepts, setInternalDepts] = useState<DepartmentOption[]>([]);
  const [internalLoading, setInternalLoading] = useState(false);
  const [internalError, setInternalError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const shouldFetch = externalDepartments === undefined;

  useEffect(() => {
    if (!shouldFetch) return;
    let active = true;
    setInternalLoading(true);
    setInternalError(null);
    const token = getStoredToken();
    fetch('/api/admin/departments', {
      credentials: 'include',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load departments');
        if (active) {
          setInternalDepts(data.departments || []);
        }
      })
      .catch((err: any) => {
        if (active) setInternalError(err.message || 'Failed to load departments');
      })
      .finally(() => {
        if (active) setInternalLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shouldFetch]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const departments = externalDepartments ?? internalDepts;
  const isLoading = externalLoading ?? internalLoading;
  const loadError = externalError ?? internalError;

  const sortedDepartments = useMemo(() => {
    return [...departments].sort((a, b) => a.name.localeCompare(b.name));
  }, [departments]);

  const filteredDepartments = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedDepartments;
    return sortedDepartments.filter(
      (d) => d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q)
    );
  }, [sortedDepartments, query]);

  const selectedOption = useMemo(() => {
    if (value === 'CAMPUS_WIDE') {
      return { id: 'CAMPUS_WIDE', code: 'CAMPUS_WIDE', name: 'Generic Campus Approver (Campus-Wide)' };
    }
    return sortedDepartments.find((d) => d.id === value || d.name === value || d.code === value);
  }, [sortedDepartments, value]);

  return (
    <div ref={containerRef} className="relative">
      {/* Hidden input for native HTML required validation when needed */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
        />
      )}

      <button
        type="button"
        disabled={disabled || isLoading}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery('');
        }}
        className={`w-full flex items-center justify-between gap-2 border border-gray-200 bg-white text-left transition focus:outline-none focus:ring-2 focus:ring-[#F58220]/30 focus:border-[#F58220] disabled:opacity-60 ${
          compact ? 'px-2.5 py-1.5 rounded-lg text-xs' : 'px-3 py-2 rounded-xl text-xs'
        }`}
      >
        <span className={`truncate ${selectedOption ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>
          {isLoading
            ? 'Loading departments...'
            : selectedOption
            ? `${selectedOption.name} (${selectedOption.code})`
            : placeholder}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
      </button>

      {loadError && (
        <p className="mt-1 text-[11px] text-red-600 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{loadError}</span>
        </p>
      )}

      {open && !isLoading && (
        <div className="absolute z-50 mt-1 w-full min-w-[260px] bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-100 bg-gray-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by department name or code..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F58220]/30"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {allowCampusWide && (
              <button
                type="button"
                onClick={() => {
                  onChange('CAMPUS_WIDE', {
                    id: 'CAMPUS_WIDE',
                    code: 'CAMPUS_WIDE',
                    name: 'Generic Campus Approver (Campus-Wide)',
                  });
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs hover:bg-amber-50 flex items-center justify-between gap-2 border-b border-gray-100 ${
                  value === 'CAMPUS_WIDE' ? 'bg-amber-50 font-bold text-[#9A3412]' : 'text-gray-800'
                }`}
              >
                <span>Generic Campus Approver (Campus-Wide)</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                  CAMPUS_WIDE
                </span>
              </button>
            )}

            {filteredDepartments.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-gray-400">
                No matching departments found.
              </div>
            ) : (
              filteredDepartments.map((dept) => {
                const isSelected = value === dept.id || value === dept.name;
                return (
                  <button
                    key={dept.id}
                    type="button"
                    onClick={() => {
                      onChange(dept.id, dept);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs hover:bg-gray-50 flex items-center justify-between gap-2 ${
                      isSelected ? 'bg-[#FFF4EA] font-bold text-[#9A3412]' : 'text-gray-700'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="truncate">{dept.name}</span>
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 shrink-0">
                      {dept.code}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
