import { ReactNode, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useAuth } from '../lib/auth';

interface LayoutProps {
  children: ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  ADMINISTRATOR: 'Administrator',
  DEPARTMENT_APPROVER: 'Department Approver',
  FACULTY: 'Faculty',
  STUDENT: 'Student',
};

const SECTIONS = [
  {
    label: 'Workspace',
    items: [{ path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Management',
    items: [
      { path: '/users', label: 'Users', icon: Users },
      { path: '/resources', label: 'Resources', icon: Building2 },
      { path: '/policies', label: 'Policies', icon: SlidersHorizontal },
      { path: '/timetable', label: 'Timetable', icon: CalendarDays },
    ],
  },
  {
    label: 'Insights',
    items: [{ path: '/analytics', label: 'Analytics & Reports', icon: BarChart3 }],
  },
];

const ROLE_SWITCH = ['Student', 'Faculty', 'Evaluator', 'Admin'];

export default function Layout({ children }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, logoutAll } = useAuth();

  const isActive = (path: string) => location.pathname === path;
  const displayName = user?.name || user?.email || 'Administrator';
  const initials = displayName
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  const handleLogoutAll = async () => {
    try {
      await logoutAll();
      navigate('/login');
    } catch (error) {
      console.error('Logout all failed:', error);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-surface">
      {/* ── Sidebar ── */}
      <aside
        className={`${
          sidebarOpen ? 'w-[236px]' : 'w-0'
        } shrink-0 overflow-hidden bg-ink text-white transition-[width] duration-300`}
      >
        <div className="flex h-full w-[236px] flex-col">
          {/* Logo */}
          <div className="flex items-center gap-2.5 px-4 py-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 ring-1 ring-primary/40">
              <GraduationCap size={18} className="text-primary" strokeWidth={2} />
            </span>
            <div className="leading-tight">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white">
                Campus Booking
              </p>
              <p className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.2em] text-white/35">
                Administrator Console
              </p>
            </div>
          </div>

          {/* Nav */}
          <nav className="flex-1 overflow-y-auto px-2 pb-4">
            {SECTIONS.map((section) => (
              <div key={section.label}>
                <p className="nav-section">{section.label}</p>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        className={`nav-item ${isActive(item.path) ? 'nav-item-active' : ''}`}
                        title={item.label}
                      >
                        <Icon size={15} strokeWidth={1.9} className="shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="mt-4 border-t border-white/[0.06] px-1 pt-4">
              <div className="flex items-start gap-2.5 rounded-lg bg-white/[0.04] px-3 py-2.5">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-primary" strokeWidth={1.9} />
                <div>
                  <p className="text-[11.5px] font-semibold text-white">Admin Analytics App</p>
                  <p className="mt-0.5 text-[10px] leading-snug text-white/40">
                    Full platform controls enabled
                  </p>
                </div>
              </div>
            </div>
          </nav>

          {/* Role switch */}
          <div className="px-3 pb-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/30">
                Quick role switch
              </span>
              <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-primary">
                Admin
              </span>
            </div>
            <div
              role="group"
              aria-label="Quick role switch (unavailable in the administrator console)"
              className="grid grid-cols-2 gap-1.5"
            >
              {ROLE_SWITCH.map((role) => {
                const active = role === 'Admin';
                return (
                  <button
                    key={role}
                    type="button"
                    disabled
                    aria-disabled="true"
                    aria-current={active ? 'true' : undefined}
                    title={
                      active
                        ? 'Current role: Admin'
                        : `${role} view is available in the campus web app`
                    }
                    className={`rounded-md px-2 py-1.5 text-center text-[10.5px] font-semibold ${
                      active
                        ? 'bg-primary text-white'
                        : 'cursor-not-allowed bg-white/[0.03] text-white/30'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[9px] leading-snug text-white/30">
              This console is administrator only — switch roles in the campus web app.
            </p>
          </div>

          {/* User card */}
          <div className="mx-3 mb-2 flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.04] px-2.5 py-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
              {initials || 'AD'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-white">{displayName}</p>
              <p className="truncate text-[9.5px] text-white/40">
                {ROLE_LABELS[user?.role || ''] || user?.role || 'Administrator'}
              </p>
            </div>
            <ChevronDown size={13} className="shrink-0 text-white/40" />
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2.5">
            <button
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-1.5 text-[10.5px] text-white/40 transition-colors hover:text-white"
            >
              <Settings size={12} />
              Settings
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-[10.5px] text-white/40 transition-colors hover:text-white"
            >
              <LogOut size={12} />
              Log Out
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main column ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center gap-4 border-b border-line bg-white px-5">
          <button
            onClick={() => setSidebarOpen((open) => !open)}
            className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-ink"
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          <div className="relative hidden w-full max-w-[420px] md:block">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="search"
              placeholder="Search users, resources, bookings…"
              className="h-9 w-full rounded-full border border-transparent bg-gray-100 pl-9 pr-4 text-[12.5px] text-ink placeholder:text-gray-400 focus:border-primary/40 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="ml-auto flex items-center gap-2.5">
            <span className="pill hidden border-[#D6E0FF] bg-[#F2F5FF] text-[#2F4BB0] sm:inline-flex">
              {ROLE_LABELS[user?.role || ''] || 'Administrator'}
            </span>
            <span className="pill hidden border-line bg-white text-[#2F4BB0] lg:inline-flex">
              <ShieldCheck size={11} />
              Admin App
            </span>
            <button className="relative rounded-full p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Notifications">
              <Bell size={16} strokeWidth={1.9} />
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-primary ring-2 ring-white" />
            </button>
            <div className="relative">
              <button
                onClick={() => setDropdownOpen((open) => !open)}
                className="flex items-center gap-1.5 rounded-full p-0.5 pr-1 hover:bg-gray-100"
                aria-label="Account menu"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-[10.5px] font-bold text-primary-dark">
                  {initials || 'AD'}
                </span>
                <ChevronDown size={13} className="text-gray-400" />
              </button>
              {dropdownOpen && (
                <div className="absolute right-0 top-11 z-20 min-w-[200px] overflow-hidden rounded-xl border border-line bg-white py-1 shadow-pop">
                  <div className="border-b border-line px-3.5 py-2">
                    <p className="truncate text-[12px] font-semibold text-ink">{displayName}</p>
                    <p className="truncate text-[10.5px] text-gray-400">{user?.email}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full px-3.5 py-2 text-left text-[12px] text-gray-700 hover:bg-gray-50"
                  >
                    Log out
                  </button>
                  <button
                    onClick={handleLogoutAll}
                    className="w-full px-3.5 py-2 text-left text-[12px] text-gray-700 hover:bg-gray-50"
                  >
                    Log out of all devices
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-auto">
          <div className="mx-auto w-full max-w-[1180px] px-6 py-6 lg:px-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
