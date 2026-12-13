import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Code2, Home, Sun, Target, Trees, User } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useTheme } from '../../hooks/useTheme';
import { useTutor } from '../../hooks/useTutor';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/learn', label: 'Learn', icon: BookOpen, end: false },
  { to: '/practice', label: 'Practice', icon: Target, end: false },
  { to: '/lab', label: 'Python Lab', icon: Code2, end: false },
  { to: '/profile', label: 'Profile', icon: User, end: false },
];

export function AppShell({ children }: { children: ReactNode }) {
  const isOnline = useOnlineStatus();
  const { openTutor } = useTutor();
  const { isForest, toggleTheme } = useTheme();

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-5">
          <NavLink to="/" className="flex items-center gap-2">
            <img
              src="/favicon.png"
              alt=""
              className="h-6 w-6 rounded-md border border-[var(--border-subtle)] object-contain"
            />
            <span className="font-serif text-[21px] font-semibold tracking-[-0.02em] leading-[1.2] text-[var(--text-primary)]">
              Neural Lab
            </span>
          </NavLink>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--accent-amber)]" />
                Offline
              </span>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              title={isForest ? 'Switch to Warm Cream theme' : 'Switch to Warm Forest theme'}
              aria-label={isForest ? 'Switch to Warm Cream theme' : 'Switch to Warm Forest theme'}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[var(--card-shadow)] transition hover:bg-[var(--bg-subtle)] active:scale-95"
            >
              {isForest ? (
                <Sun className="h-4 w-4 text-[var(--accent-primary)]" />
              ) : (
                <Trees className="h-4 w-4 text-[var(--accent-sage)]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openTutor()}
              className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] shadow-[var(--card-shadow)] transition hover:bg-[var(--bg-subtle)] active:scale-95"
            >
              AI Tutor
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl px-5 pb-28 pt-6">
        {children}
      </main>

      {/* Bottom Navigation */}
      <nav
        aria-label="Primary Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/92 backdrop-blur-md pb-safe"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 h-[2px] w-7 rounded-full bg-[var(--text-primary)]" />
                  )}
                  <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.1 : 1.65} />
                  <span className="truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
