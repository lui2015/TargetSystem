import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { api } from '../lib/api';
import ThemeSwitcher from './ThemeSwitcher';

const navs = [
  { to: '/objectives', label: '目标', icon: '🎯' },
  { to: '/today', label: '今日', icon: '☀️' },
  { to: '/review', label: '复盘', icon: '📝' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  useEffect(() => {
    const onOpenSettings = () => setSettingsOpen(true);
    window.addEventListener('targetsystem:open-settings', onOpenSettings);
    return () => window.removeEventListener('targetsystem:open-settings', onOpenSettings);
  }, []);

  function handleLogout() {
    logout();
    nav('/login');
  }

  async function handleExport() {
    setExporting(true);
    try {
      const blob = await api.download('/export/excel');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TargetSystem-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (e: any) {
      window.alert(`导出失败：${e?.message || '请稍后重试'}`);
    } finally {
      setExporting(false);
      setSettingsOpen(false);
    }
  }

  function handleNewObjective() {
    nav('/objectives/new');
    setSettingsOpen(false);
  }

  function handleEditPlan() {
    window.dispatchEvent(new Event('targetsystem:edit-long-term-plan'));
    setSettingsOpen(false);
  }

  function handleOpenHabits() {
    nav('/habits');
    setSettingsOpen(false);
  }

  function handleNewHabit() {
    nav('/habits?new=1');
    setSettingsOpen(false);
  }

  function handleEditHabit() {
    window.dispatchEvent(new Event('targetsystem:edit-habit'));
    setSettingsOpen(false);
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

          <div className="shrink-0">
            <div className="relative" ref={settingsRef}>
              <button
                type="button"
                aria-label="设置"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen(v => !v)}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius)] text-sm text-muted hover:bg-surface-2 hover:text-default transition"
              >
                <span className="text-base leading-none">⚙️</span>
                <span className="hidden sm:inline">设置</span>
              </button>

              {settingsOpen && (
                <div className="absolute right-0 top-full mt-2 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-[var(--radius)] border border-border bg-surface p-2 shadow-xl">
                  <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-subtle">
                    账号
                  </div>
                  <div className="flex items-center gap-3 px-2 py-1.5">
                    <div className="w-9 h-9 shrink-0 rounded-full bg-accent/15 text-accent flex items-center justify-center text-sm font-semibold">
                      {user?.name?.[0]?.toUpperCase() ?? 'U'}
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="text-sm font-medium text-default truncate">{user?.name}</div>
                      <div className="text-[11px] text-subtle truncate">@{user?.username}</div>
                    </div>
                  </div>

                  <div className="my-1 border-t border-border" />

                  <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-subtle">
                    目标快捷操作
                  </div>
                  <button
                    type="button"
                    onClick={handleNewObjective}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-[var(--radius)] text-left transition hover:bg-surface-2"
                  >
                    <span className="text-lg leading-none">➕</span>
                    <span className="text-sm font-medium text-default">新建目标</span>
                  </button>
                  {location.pathname === '/objectives' && (
                    <button
                      type="button"
                      onClick={handleEditPlan}
                      className="w-full flex items-center gap-3 px-2 py-2 rounded-[var(--radius)] text-left transition hover:bg-surface-2"
                    >
                      <span className="text-lg leading-none">🌳</span>
                      <span className="text-sm font-medium text-default">编辑长期规划</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-border" />

                  <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-subtle">
                    习惯
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenHabits}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-[var(--radius)] text-left transition hover:bg-surface-2"
                  >
                    <span className="text-lg leading-none">🔁</span>
                    <span className="text-sm font-medium text-default">习惯管理</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNewHabit}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-[var(--radius)] text-left transition hover:bg-surface-2"
                  >
                    <span className="text-lg leading-none">➕</span>
                    <span className="text-sm font-medium text-default">新建习惯</span>
                  </button>
                  {location.pathname === '/habits' && (
                    <button
                      type="button"
                      onClick={handleEditHabit}
                      className="w-full flex items-center gap-3 px-2 py-2 rounded-[var(--radius)] text-left transition hover:bg-surface-2"
                    >
                      <span className="text-lg leading-none">✏️</span>
                      <span className="text-sm font-medium text-default">编辑习惯</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-border" />

                  <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-subtle">
                    外观
                  </div>
                  <div className="px-2 pb-1.5">
                    <ThemeSwitcher />
                  </div>

                  <div className="my-1 border-t border-border" />

                  <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-subtle">
                    数据与设置
                  </div>
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExport}
                    className="w-full flex items-start gap-3 px-2 py-2 rounded-[var(--radius)] text-left transition hover:bg-surface-2 disabled:opacity-60"
                  >
                    <span className="text-lg leading-none">📊</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-default">
                        {exporting ? '导出中…' : '导出数据（Excel）'}
                      </span>
                      <span className="block text-[11px] text-subtle mt-0.5">
                        目标、关键结果、习惯、打卡、任务、复盘
                      </span>
                    </span>
                  </button>

                  <div className="my-1 border-t border-border" />

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-[var(--radius)] text-left transition hover:bg-surface-2"
                  >
                    <span className="text-lg leading-none">🚪</span>
                    <span className="text-sm font-medium text-default">退出登录</span>
                  </button>
                </div>
              )}
            </div>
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
