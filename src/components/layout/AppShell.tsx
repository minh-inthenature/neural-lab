import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Code2, Home, Target, User } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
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

  return (
    <div className="min-h-dvh bg-[#F6F4EF] text-[#191918]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E6E2D8] bg-[#F6F4EF]/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-5">
          <NavLink to="/" className="flex items-baseline gap-2">
            <span className="font-serif text-[21px] font-medium tracking-tight text-[#191918]">
              Neural Lab
            </span>
          </NavLink>

          <div className="flex items-center gap-2.5">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E2D8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#68655E]">
                <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                Offline
              </span>
            )}
            <button
              type="button"
              onClick={() => openTutor()}
              className="inline-flex min-h-[36px] items-center rounded-full border border-[#DCD7CD] bg-white px-3.5 text-xs font-medium text-[#191918] shadow-[0_1px_2px_rgba(24,24,23,0.04)] transition hover:bg-[#FAF8F4] active:scale-95"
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
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E6E2D8] bg-white/90 backdrop-blur-md pb-safe"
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
                    ? 'text-[#191918]'
                    : 'text-[#9C988E] hover:text-[#68655E]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 h-[2px] w-7 rounded-full bg-[#191918]" />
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
