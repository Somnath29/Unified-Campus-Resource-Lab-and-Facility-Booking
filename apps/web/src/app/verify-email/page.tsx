'use client';

import React, { useEffect, useState, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your university email...');
  const [resendEmail, setResendEmail] = useState('');
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const hasTriggeredRef = useRef(false);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail.trim()) return;
    setIsResending(true);
    setResendStatus(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resendEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      setResendStatus(
        data.message ||
          data.error ||
          'If an unverified @lpu.in account exists for this email, a new verification link has been sent.'
      );
    } catch {
      setResendStatus('Unable to resend verification email right now.');
    } finally {
      setIsResending(false);
    }
  };

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token.');
      return;
    }
    if (hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;

    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Verification failed.');
        }
        setStatus('success');
        setMessage(data.message || 'Email verified successfully! Redirecting to Sign In...');
        setTimeout(() => {
          router.replace('/login');
        }, 1500);
      })
      .catch((err: any) => {
        setStatus('error');
        setMessage(err.message || 'Verification link is invalid or has expired.');
      });
  }, [token]);

  return (
    <main className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-8 shadow-lg border border-gray-100 text-center space-y-4">
        {status === 'loading' && (
          <>
            <RefreshCw className="w-10 h-10 text-[#F58220] animate-spin mx-auto" />
            <h1 className="text-lg font-extrabold text-[#292929]">Verifying Email</h1>
            <p className="text-sm text-gray-500">{message}</p>
          </>
        )}
        {status === 'success' && (
          <>
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h1 className="text-xl font-extrabold text-[#292929]">Account Activated</h1>
            <p className="text-sm text-gray-600">{message}</p>
            <Link
              href="/login"
              className="inline-block w-full py-3 bg-[#F58220] hover:bg-[#E06D0C] text-white font-bold rounded-xl text-sm transition"
            >
              Proceed to Sign In
            </Link>
          </>
        )}
        {status === 'error' && (
          <>
            <AlertTriangle className="w-12 h-12 text-red-600 mx-auto" />
            <h1 className="text-xl font-extrabold text-[#292929]">Verification Failed</h1>
            <p className="text-sm text-red-700">{message}</p>
            <form onSubmit={handleResend} className="pt-2 space-y-2 text-left">
              <label className="block text-xs font-bold text-gray-700">
                Request a new verification link
              </label>
              <input
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="yourname@lpu.in"
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-[#F58220]"
              />
              <button
                type="submit"
                disabled={isResending}
                className="w-full py-2.5 bg-[#F58220] hover:bg-[#E06D0C] disabled:opacity-50 text-white font-bold rounded-xl text-sm transition"
              >
                {isResending ? 'Sending...' : 'Resend Verification Email'}
              </button>
              {resendStatus && (
                <p className="text-xs text-emerald-700 font-medium">{resendStatus}</p>
              )}
            </form>
            <Link
              href="/login"
              className="inline-block w-full py-3 bg-[#292929] hover:bg-black text-white font-bold rounded-xl text-sm transition"
            >
              Back to Sign In
            </Link>
          </>
        )}
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F5F5]" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
