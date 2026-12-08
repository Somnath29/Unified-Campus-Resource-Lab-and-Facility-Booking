'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Sidebar } from '@/components/layout/Sidebar';
import { Navbar } from '@/components/layout/Navbar';

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#F58220] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-gray-500">Verifying administrator session...</p>
        </div>
      </div>
    );
  }

  if (user.role !== 'ADMINISTRATOR') {
    const fallbackHref = user.role === 'DEPARTMENT_APPROVER' ? '/approvals' : '/';
    return (
      <div className="min-h-screen flex bg-[#F8FAFC]">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Navbar />
          <main className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-white rounded-2xl border border-red-200 shadow-sm p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-extrabold text-gray-900">403 — Administrator Access Required</h1>
              <p className="text-sm text-gray-600">
                Your current role (
                <span className="font-bold text-gray-800">{user.role.replace(/_/g, ' ')}</span>)
                does not have permission to access the unified Admin Console.
              </p>
              <Link
                href={fallbackHref}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F58220] hover:bg-[#E06D0C] text-white text-sm font-bold rounded-xl transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Your Dashboard
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
