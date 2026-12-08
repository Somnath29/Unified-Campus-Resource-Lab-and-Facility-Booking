'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import {
  Home,
  Search,
  Calendar,
  CalendarDays,
  Bell,
  User,
  Settings,
  LogOut,
  CheckSquare,
  BarChart3,
  ChevronRight,
  ShieldAlert,
  Building2,
  Sliders,
  Clock,
  Users,
  Layers,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { UserRole } from '@lpu/shared';
import { AVATAR_FALLBACK_IMAGE } from '@/lib/resource-images';

interface SidebarProps {
  pendingApprovalsCount?: number;
  unreadNotificationsCount?: number;
}

export function Sidebar({ pendingApprovalsCount = 0, unreadNotificationsCount }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, demoLogin } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fetchedUnreadCount, setFetchedUnreadCount] = useState<number>(0);

  const loadUnreadCount = useCallback(async () => {
    if (!user || unreadNotificationsCount !== undefined) return;
    try {
      const res = await api.notifications.unreadCount();
      setFetchedUnreadCount(res.unreadCount || 0);
    } catch {
      // Preserve last known count on transient network error
    }
  }, [user, unreadNotificationsCount]);

  useEffect(() => {
    if (!user) {
      setFetchedUnreadCount(0);
      return;
    }
    if (unreadNotificationsCount !== undefined) return;
    loadUnreadCount();

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadUnreadCount();
      }
    }, 30_000);

    const handleUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ unreadCount?: number }>).detail;
      if (typeof detail?.unreadCount === 'number') {
        setFetchedUnreadCount(Math.max(0, detail.unreadCount));
      } else {
        loadUnreadCount();
      }
    };

    window.addEventListener('lpu:notifications-updated', handleUpdated);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('lpu:notifications-updated', handleUpdated);
    };
  }, [user, unreadNotificationsCount, pathname, loadUnreadCount]);

  const effectiveUnreadCount =
    unreadNotificationsCount !== undefined ? unreadNotificationsCount : fetchedUnreadCount;

  useEffect(() => {
    const handler = () => setMobileOpen((prev) => !prev);
    window.addEventListener('toggle-mobile-sidebar', handler);
    return () => window.removeEventListener('toggle-mobile-sidebar', handler);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isAdministrator = user?.role === 'ADMINISTRATOR';
  const isApprover = user?.role === 'DEPARTMENT_APPROVER';

  const handleRoleSwitch = async (role: UserRole) => {
    await demoLogin(role);
    if (role === 'ADMINISTRATOR') {
      router.push('/admin');
    } else if (role === 'DEPARTMENT_APPROVER') {
      router.push('/approvals');
    } else {
      router.push('/');
    }
  };

  const navItems = isAdministrator
    ? [
        { name: 'Admin Overview', href: '/admin', icon: Home },
        { name: 'Users & Roles', href: '/admin/users', icon: Users },
        { name: 'Resources', href: '/admin/resources', icon: Layers },
        { name: 'Departments', href: '/admin/departments', icon: Building2 },
        { name: 'System Bookings', href: '/admin/bookings', icon: Calendar },
        { name: 'Policies', href: '/admin/policies', icon: Sliders },
        { name: 'Timetable', href: '/admin/timetable', icon: Clock },
        { name: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
        {
          name: 'Notifications',
          href: '/notifications',
          icon: Bell,
          badge: effectiveUnreadCount > 0 ? effectiveUnreadCount : undefined,
        },
        { name: 'Profile', href: '/profile', icon: User },
      ]
    : [
        { name: 'Dashboard', href: '/', icon: Home },
        { name: 'Find Resources', href: '/resources', icon: Search },
        { name: 'My Bookings', href: '/my-bookings', icon: Calendar },
        { name: 'Campus Calendar', href: '/calendar', icon: CalendarDays },
        ...(isApprover
          ? [
              {
                name: 'Approvals',
                href: '/approvals',
                icon: CheckSquare,
                badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
              },
              {
                name: 'Insights',
                href: '/approvals/insights',
                icon: BarChart3,
              },
            ]
          : []),
        {
          name: 'Notifications',
          href: '/notifications',
          icon: Bell,
          badge: effectiveUnreadCount > 0 ? effectiveUnreadCount : undefined,
        },
        { name: 'Profile', href: '/profile', icon: User },
      ];

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Primary navigation"
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 flex z-50' : 'hidden lg:flex'
        } w-64 bg-[#161922] text-white flex-col justify-between shrink-0 h-screen lg:sticky top-0 select-none border-r border-[#262B38] z-30 overflow-y-auto`}
      >
        {/* Top Header & Branding */}
        <div>
          <div className="p-5 pb-6 border-b border-[#232734] flex items-center justify-between">
            <Link href="/" className="flex items-center gap-3">
            {/* LPU Sun Rays Emblem */}
            <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#EA580C] to-[#F58220] flex items-center justify-center p-2 shadow-md">
              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-white">
                <circle cx="12" cy="12" r="4" fill="currentColor" />
                <path
                  d="M12 2V4M12 20V22M4 12H2M22 12H20M5.636 5.636L7.05 7.05M16.95 16.95L18.364 18.364M5.636 18.364L7.05 16.95M16.95 7.05L18.364 5.636"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-1.5 leading-tight">
                <span className="font-extrabold text-[15px] tracking-tight text-white">LOVELY</span>
                <span className="bg-[#F58220] text-black text-[10px] font-black px-1 rounded-sm">LPU</span>
              </div>
              <div className="text-[11px] font-bold tracking-wider text-gray-200 uppercase leading-none">
                PROFESSIONAL
              </div>
              <div className="text-[10px] tracking-widest text-[#F58220] font-semibold uppercase leading-tight">
                UNIVERSITY
              </div>
              <div className="text-[8px] tracking-[0.2em] text-gray-400 font-medium uppercase mt-0.5">
                LEARN • GROW • BELONG
              </div>
            </div>
          </Link>
          {mobileOpen && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-gray-300 hover:text-white hover:bg-[#202430]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1.5 mt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;

            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all duration-150 ${
                  isActive
                    ? 'bg-[#C2410C] text-white shadow-sm font-semibold'
                    : 'text-gray-300 hover:text-white hover:bg-[#202430]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-gray-400'}`} />
                  <span>{item.name}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      isActive ? 'bg-white text-[#F58220]' : 'bg-[#F58220] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          {/* Quick Admin Link removed for non-admins; Admins use unified /admin */}
        </nav>
      </div>

      {/* Bottom Section: Role Switcher & User Card */}
      <div className="p-3 border-t border-[#232734] space-y-3">
        {/* Fast Role Switcher (Development / Controlled Demo Only) */}
        {(process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === 'true') && (
        <div className="bg-[#1D212C] p-2 rounded-xl border border-[#2B3040]">
          <div className="text-[10px] font-bold tracking-wider text-gray-400 uppercase mb-1.5 px-1 flex items-center justify-between">
            <span>Quick Role Switch</span>
            <span className="text-[#F58220]">{user?.role?.substring(0, 4)}</span>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[11px]">
            <button
              onClick={() => handleRoleSwitch('STUDENT')}
              className={`py-1 px-1.5 rounded font-medium text-center transition ${
                user?.role === 'STUDENT'
                  ? 'bg-[#C2410C] text-white font-bold'
                  : 'bg-[#262C3A] text-gray-300 hover:text-white'
              }`}
            >
              Student
            </button>
            <button
              onClick={() => handleRoleSwitch('FACULTY')}
              className={`py-1 px-1.5 rounded font-medium text-center transition ${
                user?.role === 'FACULTY'
                  ? 'bg-[#F58220] text-white font-bold'
                  : 'bg-[#262C3A] text-gray-300 hover:text-white'
              }`}
            >
              Faculty
            </button>
            <button
              onClick={() => handleRoleSwitch('DEPARTMENT_APPROVER')}
              className={`py-1 px-1.5 rounded font-medium text-center transition ${
                user?.role === 'DEPARTMENT_APPROVER'
                  ? 'bg-[#F58220] text-white font-bold'
                  : 'bg-[#262C3A] text-gray-300 hover:text-white'
              }`}
            >
              Approver
            </button>
            <button
              onClick={() => handleRoleSwitch('ADMINISTRATOR')}
              className={`py-1 px-1.5 rounded font-medium text-center transition ${
                user?.role === 'ADMINISTRATOR'
                  ? 'bg-[#F58220] text-white font-bold'
                  : 'bg-[#262C3A] text-gray-300 hover:text-white'
              }`}
            >
              Admin
            </button>
          </div>
        </div>
        )}

        {/* User Profile Card */}
        <div className="flex items-center justify-between p-2 rounded-xl bg-[#1D212C] border border-[#2B3040]">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <img
              src={user?.avatarUrl || AVATAR_FALLBACK_IMAGE}
              alt={user?.name || 'User'}
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = 'true';
                  img.src = AVATAR_FALLBACK_IMAGE;
                }
              }}
              className="w-9 h-9 rounded-full object-cover border border-[#F58220]/50"
            />
            <div className="overflow-hidden">
              <div className="text-xs font-bold text-white truncate">{user?.name || 'Ketan Meshram'}</div>
              <div className="text-[10px] text-gray-400 truncate">
                {user?.role === 'STUDENT' ? 'Student • B.Tech CSE' : user?.designation || user?.role}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-1 text-xs text-gray-400">
          <Link href="/profile" className="flex items-center gap-1.5 hover:text-white transition">
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </Link>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 hover:text-red-400 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    </aside>
    </>
  );
}

