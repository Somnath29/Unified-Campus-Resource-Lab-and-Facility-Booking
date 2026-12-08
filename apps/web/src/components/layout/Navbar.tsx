'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Bell, Check, ExternalLink, Menu, User, LogOut, ChevronDown, CheckSquare, Calendar, BarChart3 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { formatKolkataTime } from '@/lib/timezone';
import { AVATAR_FALLBACK_IMAGE } from '@/lib/resource-images';

export function Navbar() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);

  const loadNotifications = useCallback(async () => {
    if (!user || isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const res = await api.notifications.list({ page: 1, limit: 10 });
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Handle transient network/auth errors gracefully
    } finally {
      isFetchingRef.current = false;
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    loadNotifications();

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadNotifications();
      }
    }, 30_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadNotifications();
      }
    };

    const handleNotificationsUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ unreadCount?: number }>).detail;
      if (typeof detail?.unreadCount === 'number') {
        setUnreadCount(Math.max(0, detail.unreadCount));
      }
      loadNotifications();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('lpu:notifications-updated', handleNotificationsUpdated);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('lpu:notifications-updated', handleNotificationsUpdated);
    };
  }, [user, loadNotifications]);

  const handleNotificationClick = async (n: any) => {
    if (!n.read) {
      try {
        await api.notifications.markRead(n.id);
        setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
        setUnreadCount((c) => {
          const next = Math.max(0, c - 1);
          window.dispatchEvent(
            new CustomEvent('lpu:notifications-updated', { detail: { unreadCount: next } })
          );
          return next;
        });
      } catch {}
    }
    setIsDropdownOpen(false);
    if (n.link) {
      router.push(n.link);
    }
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (isProfileOpen) {
          setIsProfileOpen(false);
          profileButtonRef.current?.focus();
        }
        if (isDropdownOpen) {
          setIsDropdownOpen(false);
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProfileOpen, isDropdownOpen]);

  const handleProfileMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = profileMenuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    if (!items || items.length === 0) return;
    const activeIndex = Array.from(items).findIndex((el) => el === document.activeElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIndex = activeIndex < items.length - 1 ? activeIndex + 1 : 0;
      items[nextIndex].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prevIndex = activeIndex > 0 ? activeIndex - 1 : items.length - 1;
      items[prevIndex].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    }
  };

  useEffect(() => {
    if (isProfileOpen) {
      const firstItem = profileMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
      firstItem?.focus();
    }
  }, [isProfileOpen]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/resources?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      window.dispatchEvent(
        new CustomEvent('lpu:notifications-updated', { detail: { unreadCount: 0 } })
      );
    } catch (err) {
      console.error(err);
    }
  };

  const getRoleBadgeColor = (role?: string) => {
    switch (role) {
      case 'ADMINISTRATOR':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'DEPARTMENT_APPROVER':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'FACULTY':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default:
        return 'bg-orange-100 text-orange-800 border-orange-200';
    }
  };

  return (
    <header className="h-16 bg-white border-b border-gray-200 sticky top-0 z-20 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 shadow-sm">
      <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('toggle-mobile-sidebar'))}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-1 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Search Input */}
        <form onSubmit={handleSearch} className="w-full max-w-xl min-w-0">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search campus resources"
              placeholder="Search rooms, labs, halls..."
              className="w-full pl-10 pr-4 py-2 bg-[#F8F9FA] border border-gray-200 rounded-full text-sm text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#F58220]/30 focus:border-[#F58220] transition"
            />
          </div>
        </form>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        {/* Role Pill */}
        {user?.role && (
          <span
            className={`hidden sm:inline-flex text-[11px] font-bold px-2.5 py-1 rounded-full uppercase border ${getRoleBadgeColor(
              user.role
            )}`}
          >
            {user.role.replace('_', ' ')}
          </span>
        )}

        {/* Admin App Quick Link (Admins only) */}
        {user?.role === 'ADMINISTRATOR' &&
          (process.env.NEXT_PUBLIC_ADMIN_URL || process.env.NODE_ENV !== 'production') && (
          <a
            href={process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:5173'}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200 transition"
          >
            <span>Admin App</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}

        {/* Notifications Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="relative p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-full transition"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-[#F58220] rounded-full ring-2 ring-white" />
            )}
          </button>

          {isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-gray-100 py-3 z-50">
              <div className="px-4 pb-2 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-900 text-sm">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="text-[11px] bg-[#F58220] text-white px-2 py-0.5 rounded-full font-bold">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-xs text-[#F58220] hover:text-[#E06D0C] font-semibold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-gray-50">
                {notifications.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400">
                    No notifications right now
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleNotificationClick(n)}
                      className={`p-3.5 hover:bg-gray-50 transition cursor-pointer ${
                        !n.read ? 'bg-orange-50/40' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-gray-900">{n.title}</div>
                        {!n.read && (
                          <span className="w-2 h-2 rounded-full bg-[#F58220] shrink-0 mt-1" />
                        )}
                      </div>
                      <div className="text-xs text-gray-600 mt-0.5 line-clamp-2">{n.message}</div>
                      <div className="text-[10px] text-gray-400 mt-1.5">
                        {formatKolkataTime(n.createdAt)} IST
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="px-4 pt-2 border-t border-gray-100 text-center">
                <Link
                  href="/notifications"
                  onClick={() => setIsDropdownOpen(false)}
                  className="text-xs font-bold text-[#1976B9] hover:underline"
                >
                  View all notifications
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* User Avatar & Accessible Profile Menu */}
        <div className="relative pl-2 border-l border-gray-200" ref={profileDropdownRef}>
          <button
            ref={profileButtonRef}
            type="button"
            onClick={() => {
              setIsDropdownOpen(false);
              setIsProfileOpen((prev) => !prev);
            }}
            aria-expanded={isProfileOpen}
            aria-haspopup="menu"
            aria-label="Open user profile menu"
            className="flex items-center gap-2 rounded-full p-0.5 pr-1.5 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-[#F58220] transition"
          >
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
              className="w-8 h-8 rounded-full object-cover border border-[#F58220]/40"
            />
            <ChevronDown
              className={`w-3.5 h-3.5 text-gray-500 transition-transform ${
                isProfileOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isProfileOpen && (
            <div
              ref={profileMenuRef}
              role="menu"
              aria-label="User profile menu"
              onKeyDown={handleProfileMenuKeyDown}
              className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 z-50"
            >
              {/* User Summary Header */}
              <div className="px-4 py-2.5 border-b border-gray-100">
                <div className="text-sm font-bold text-gray-900 truncate">
                  {user?.name || 'Campus User'}
                </div>
                <div className="text-xs text-gray-500 truncate">{user?.email || ''}</div>
                <span
                  className={`inline-block mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wide ${getRoleBadgeColor(
                    user?.role
                  )}`}
                >
                  {user?.role?.replace(/_/g, ' ') || 'USER'}
                </span>
              </div>

              <div className="py-1">
                <Link
                  href="/profile"
                  role="menuitem"
                  onClick={() => setIsProfileOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                >
                  <User className="w-4 h-4 text-gray-400" />
                  <span>View Profile</span>
                </Link>

                {user?.role === 'ADMINISTRATOR' ? (
                  <>
                    <Link
                      href="/admin"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                    >
                      <CheckSquare className="w-4 h-4 text-gray-400" />
                      <span>Admin Console</span>
                    </Link>
                    <Link
                      href="/admin/analytics"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                    >
                      <BarChart3 className="w-4 h-4 text-gray-400" />
                      <span>System Analytics</span>
                    </Link>
                  </>
                ) : user?.role === 'DEPARTMENT_APPROVER' ? (
                  <>
                    <Link
                      href="/approvals"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                    >
                      <CheckSquare className="w-4 h-4 text-gray-400" />
                      <span>Approval Queue</span>
                    </Link>
                    <Link
                      href="/approvals/insights"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                    >
                      <BarChart3 className="w-4 h-4 text-gray-400" />
                      <span>Approval Insights</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/my-bookings"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                    >
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>My Bookings</span>
                    </Link>
                    <Link
                      href="/resources"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                    >
                      <Search className="w-4 h-4 text-gray-400" />
                      <span>Find Resources</span>
                    </Link>
                  </>
                )}

                <Link
                  href="/notifications"
                  role="menuitem"
                  onClick={() => setIsProfileOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-[#C2410C] focus:bg-orange-50 focus:text-[#C2410C] focus:outline-none transition"
                >
                  <Bell className="w-4 h-4 text-gray-400" />
                  <span>Notifications</span>
                </Link>
              </div>

              <div className="border-t border-gray-100 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsProfileOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 focus:bg-red-50 focus:outline-none transition text-left"
                >
                  <LogOut className="w-4 h-4 text-red-500" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

