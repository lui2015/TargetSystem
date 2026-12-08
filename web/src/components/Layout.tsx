import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import ThemeSwitcher from './ThemeSwitcher';

const navs = [
  { to: '/today', label: '今日', icon: '☀️' },
  { to: '/objectives', label: '目标', icon: '🎯' },
  { to: '/habits', label: '习惯', icon: '🔁' },
  { to: '/review', label: '复盘', icon: '📝' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  function handleLogout() {
    logout();
    nav('/login');
  }

  return (
    <div className="min-h-screen flex flex-col scanlines">
      <header className="sticky top-0 z-30 bg-surface/85 backdrop-blur border-b border-border">
        <div className="max-w-7xl mx-auto px-4 flex h-14 items-center gap-4">
          <div className="shrink-0 leading-tight">
            <div className="text-base sm:text-lg font-bold neon-text font-display whitespace-nowrap">
              TargetSystem
            </div>
            <div className="hidden sm:block text-[11px] text-subtle">让目标变成现实</div>
          </div>

          <nav
            aria-label="主导航"
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto"
          >
            {navs.map(n => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius)] text-sm whitespace-nowrap transition ${
                    isActive
                      ? 'bg-accent/10 text-accent font-medium border border-accent/30'
                      : 'text-muted hover:bg-surface-2 hover:text-default'
                  }`
                }
              >
                <span>{n.icon}</span>
                <span>{n.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="shrink-0 flex items-center gap-2 sm:gap-3">
            <ThemeSwitcher compact />
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-accent/15 text-accent flex items-center justify-center text-sm font-semibold">
                {user?.name?.[0]?.toUpperCase() ?? 'U'}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-sm font-medium text-default truncate">{user?.name}</div>
                <div className="text-[11px] text-subtle truncate">@{user?.username}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-muted hover:text-default px-2 py-1 rounded-[var(--radius)] hover:bg-surface-2 transition"
            >
              退出
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
