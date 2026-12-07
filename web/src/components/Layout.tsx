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

  return (
    <div className="min-h-screen flex flex-col scanlines">
      <header className="bg-surface/80 backdrop-blur border-b border-border sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 flex items-center h-14 gap-6">
          {/* Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-lg font-bold neon-text font-display">TargetSystem</span>
          </div>

          {/* 导航 */}
          <nav className="flex items-center gap-1">
            {navs.map(n => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius)] text-sm transition ${
                    isActive
                      ? 'bg-accent/10 text-accent font-medium border border-accent/30'
                      : 'text-muted hover:bg-surface-2'
                  }`
                }
              >
                <span>{n.icon}</span>
                <span>{n.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* 右侧：主题 + 用户 */}
          <div className="ml-auto flex items-center gap-3">
            <ThemeSwitcher compact />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-accent/15 text-accent flex items-center justify-center text-sm font-semibold">
                {user?.name?.[0]?.toUpperCase() ?? 'U'}
              </div>
              <div className="hidden sm:block min-w-0">
                <div className="text-sm font-medium truncate text-default leading-tight">{user?.name}</div>
                <div className="text-[11px] text-subtle truncate leading-tight">@{user?.username}</div>
              </div>
            </div>
            <button
              onClick={() => { logout(); nav('/login'); }}
              className="text-xs text-muted hover:text-default px-2 py-1 rounded-[var(--radius)] hover:bg-surface-2 transition"
            >
              退出
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
