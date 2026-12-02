import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { AlertCircle, GraduationCap, Lock, Mail } from 'lucide-react';

const DEMO_ENABLED = import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

export default function Login() {
  const [email, setEmail] = useState(DEMO_ENABLED ? 'admin@uni.edu' : '');
  const [password, setPassword] = useState(DEMO_ENABLED ? 'SecureAdmin123!' : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
      setPassword('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-[404px]">
        {/* Brand */}
        <div className="mb-7 flex items-center justify-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 ring-1 ring-primary/40">
            <GraduationCap size={20} className="text-primary" />
          </span>
          <div className="text-left leading-tight">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-ink">
              Campus Booking
            </p>
            <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-gray-400">
              Administrator Console
            </p>
          </div>
        </div>

        <div className="card px-7 py-7">
          <h1 className="text-[19px] font-bold tracking-tight text-ink">Sign in</h1>
          <p className="mt-1 text-[12px] text-gray-500">
            Use your administrator account to manage the platform.
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#F5C9C9] bg-[#FDECEC] px-3.5 py-2.5">
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-[#B42318]" />
              <p className="text-[11.5px] leading-snug text-[#8A1C13]">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="field-label" htmlFor="email">
                Email address
              </label>
              <div className="relative">
                <Mail
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input pl-9"
                  placeholder="admin@uni.edu"
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input pl-9"
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary btn-lg mt-1 w-full">
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          {DEMO_ENABLED && (
            <div className="mt-5 rounded-lg border border-cream-line bg-cream px-3.5 py-2.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#B45309]">
                Demo credentials
              </p>
              <p className="mt-1 text-[11px] text-gray-600">
                admin@uni.edu · SecureAdmin123!
              </p>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-[10.5px] text-gray-400">
          Campus Booking Platform · Administrator access only
        </p>
      </div>
    </div>
  );
}
