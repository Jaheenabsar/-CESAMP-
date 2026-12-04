import { Bell, LogOut } from 'lucide-react';
import { useState } from 'react';
import { NotificationItem, User } from '../types';

export type AppView =
  | 'home'
  | 'events'
  | 'detail'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'notifications';

interface NavbarProps {
  view: AppView;
  user: User | null;
  notifications: NotificationItem[];
  unreadCount: number;
  onNavigate: (view: AppView) => void;
  onMarkAllRead: () => void;
  onLogout: () => void;
}

export function Navbar({
  view,
  user,
  notifications,
  unreadCount,
  onNavigate,
  onMarkAllRead,
  onLogout,
}: NavbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);

  const linkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors ${
      active
        ? 'text-white border-indigo-400'
        : 'text-slate-400 border-transparent hover:text-slate-100'
    }`;

  return (
    <header className="no-print sticky top-0 z-50 bg-[#0B0F19]/95 backdrop-blur border-b border-slate-800/80">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src="/assets/aistudio/saasclogo_e436ed28.png"
            alt="CESAMP logo"
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-md object-cover bg-slate-800"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <span>CESAMP</span>
        </button>

        {/* Zone 2: concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6">
          <button type="button" onClick={() => onNavigate('home')} className={linkClass(view === 'home')}>
            Home
          </button>
          <button type="button" onClick={() => onNavigate('events')} className={linkClass(view === 'events' || view === 'detail')}>
            Events
          </button>
          {user && (
            <button type="button" onClick={() => onNavigate('dashboard')} className={linkClass(view === 'dashboard')}>
              Workspace
            </button>
          )}
        </nav>

        {/* Zone 3: Primary action / user controls */}
        <div className="flex items-center gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          ) : (
            <>
              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative w-9 h-9 rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="font-mono-num absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-[10px] font-semibold text-white flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-[#121826] border border-slate-800 rounded-xl shadow-2xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">Notifications</span>
                      <button
                        type="button"
                        onClick={() => {
                          onMarkAllRead();
                          setNotifOpen(false);
                        }}
                        className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/70">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-6 text-sm text-slate-400 text-center">No notifications yet</div>
                      ) : (
                        notifications.slice(0, 5).map((n) => (
                          <div key={n.id} className="px-4 py-3 text-sm">
                            <div className="font-medium text-slate-100">{n.title}</div>
                            <p className="text-xs text-slate-400 mt-0.5">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('notifications');
                      }}
                      className="w-full px-4 py-2.5 text-xs font-medium text-indigo-400 hover:bg-slate-900 border-t border-slate-800 text-left cursor-pointer"
                    >
                      View all notifications
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="hidden sm:flex items-center gap-2 text-left cursor-pointer px-2 py-1 rounded-lg hover:bg-slate-900"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 flex items-center justify-center text-xs font-bold">
                  {user.fullName.charAt(0).toUpperCase()}
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-semibold text-white truncate max-w-[120px]">{user.fullName}</div>
                  <div className="text-[11px] text-emerald-400 capitalize">{user.role}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="w-9 h-9 rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
