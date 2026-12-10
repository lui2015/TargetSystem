import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import type { KeyResult, Objective } from '../types';

const categoryLabels: Record<string, string> = {
  career: '💼 职业',
  study: '📚 学习',
  health: '💪 健康',
  finance: '💰 财务',
  relation: '❤️ 关系',
  hobby: '🎨 兴趣',
  other: '⭐ 其他',
};

const YEARLY_CATEGORY_ORDER = ['金融投资', '互联网商业', '基础认知'];

type PlanItem = { id: string; title: string; details: string[] };
type PlanGroup = { id: string; title: string; items: PlanItem[] };
type LongTermPlan = { groups: PlanGroup[] };

const EMPTY_PLAN: LongTermPlan = { groups: [] };

export default function Objectives() {
  const [list, setList] = useState<Objective[]>([]);
  const [plan, setPlan] = useState<LongTermPlan | null>(null);
  const [draftPlan, setDraftPlan] = useState<LongTermPlan>(EMPTY_PLAN);
  const [planEditing, setPlanEditing] = useState(false);
  const [planSaving, setPlanSaving] = useState(false);
  const [planErr, setPlanErr] = useState('');

  async function load() {
    const res = await api.get<Objective[]>('/objectives');
    setList(res);
  }
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    api
      .get<LongTermPlan>('/long-term-plan')
      .then(setPlan)
      .catch(() => setPlan(EMPTY_PLAN));
  }, []);

  // 拆分年度 / 月度
  const yearly = useMemo(
    () =>
      list
        .filter(o => o.cycle === 'year')
        .sort((a, b) => {
          const ai = YEARLY_CATEGORY_ORDER.indexOf(a.category);
          const bi = YEARLY_CATEGORY_ORDER.indexOf(b.category);
          return (ai < 0 ? YEARLY_CATEGORY_ORDER.length : ai) -
            (bi < 0 ? YEARLY_CATEGORY_ORDER.length : bi);
        }),
    [list]
  );
  const monthly = useMemo(() => list.filter(o => o.cycle === 'month'), [list]);
  // 其它历史 cycle（如 quarter）兼容展示
  const others = useMemo(
    () => list.filter(o => o.cycle !== 'year' && o.cycle !== 'month'),
    [list]
  );

  // 月度按承接的年度 OKR 分组（无承接 -> __none__）
  const monthlyGrouped = useMemo(() => {
    const map = new Map<string, Objective[]>();
    monthly.forEach(o => {
      const key = o.parentObjectiveId || '__none__';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(o);
    });
    return map;
  }, [monthly]);

  function newId(prefix: string) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function clonePlan(p: LongTermPlan): LongTermPlan {
    return {
      groups: p.groups.map(g => ({
        ...g,
        items: g.items.map(i => ({ ...i, details: [...i.details] })),
      })),
    };
  }

  function startPlanEdit() {
    setDraftPlan(clonePlan(plan ?? EMPTY_PLAN));
    setPlanErr('');
    setPlanEditing(true);
  }

  function updateDraftGroup(gi: number, patch: Partial<PlanGroup>) {
    setDraftPlan(prev => ({
      groups: prev.groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)),
    }));
  }

  function updateDraftItem(gi: number, ii: number, patch: Partial<PlanItem>) {
    setDraftPlan(prev => ({
      groups: prev.groups.map((g, i) =>
        i === gi
          ? { ...g, items: g.items.map((it, j) => (j === ii ? { ...it, ...patch } : it)) }
          : g
      ),
    }));
  }

  function addGroup() {
    setDraftPlan(prev => ({
      groups: [...prev.groups, { id: newId('group'), title: '', items: [] }],
    }));
  }

  function removeGroup(gi: number) {
    setDraftPlan(prev => ({ groups: prev.groups.filter((_, i) => i !== gi) }));
  }

  function addItem(gi: number) {
    setDraftPlan(prev => ({
      groups: prev.groups.map((g, i) =>
        i === gi ? { ...g, items: [...g.items, { id: newId('item'), title: '', details: [] }] } : g
      ),
    }));
  }

  function removeItem(gi: number, ii: number) {
    setDraftPlan(prev => ({
      groups: prev.groups.map((g, i) =>
        i === gi ? { ...g, items: g.items.filter((_, j) => j !== ii) } : g
      ),
    }));
  }

  function setDetails(gi: number, ii: number, value: string) {
    updateDraftItem(gi, ii, {
      details: value
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean),
    });
  }

  async function savePlan() {
    const invalid = draftPlan.groups.some(
      g => !g.title.trim() || g.items.some(it => !it.title.trim())
    );
    if (invalid) {
      setPlanErr('请填写分组名称和目标名称');
      return;
    }
    setPlanSaving(true);
    setPlanErr('');
    try {
      const saved = await api.put<LongTermPlan>('/long-term-plan', draftPlan);
      setPlan(saved);
      setPlanEditing(false);
    } catch (e: any) {
      setPlanErr(e?.message || '保存失败');
    } finally {
      setPlanSaving(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-6 md:mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-default font-display">我的目标</h1>
          <div className="text-sm md:text-base text-muted mt-1">
            年度定方向 · 月度抓落地，OKR 上下对齐。
          </div>
        </div>
        <Link to="/objectives/new" className="btn-primary w-full md:w-auto">
          + 新建目标
        </Link>
      </div>

      <section className="card mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-lg md:text-xl font-semibold text-default">🌳 长期规划</h2>
            <div className="text-xs text-subtle mt-1">
              底层目标打基础 · 中层目标做贡献 · 上层目标探边界
            </div>
          </div>
          {!planEditing && (
            <button className="btn-secondary w-full md:w-auto" onClick={startPlanEdit}>
              编辑
            </button>
          )}
        </div>

        {!planEditing ? (
          plan ? (
            <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
              {plan.groups.map(g => (
                <div key={g.id} className="rounded-[var(--radius)] border border-border bg-surface-2/40 p-4">
                  <div className="font-semibold text-accent mb-3">{g.title}</div>
                  <div className="space-y-3">
                    {g.items.map(it => (
                      <div key={it.id} className="border-l-2 border-accent/40 pl-3">
                        <div className="text-sm text-default">{it.title}</div>
                        {it.details.length > 0 && (
                          <div className="mt-1 space-y-0.5">
                            {it.details.map((d, i) => (
                              <div key={i} className="text-xs text-muted">↳ {d}</div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    {g.items.length === 0 && (
                      <div className="text-xs text-subtle">暂无目标</div>
                    )}
                  </div>
                </div>
              ))}
              {plan.groups.length === 0 && (
                <div className="md:col-span-3 text-sm text-muted py-6 text-center">
                  还没有长期规划，点击“编辑”开始填写。
                </div>
              )}
            </div>
          ) : (
            <div className="mt-5 text-sm text-subtle py-6 text-center">加载中…</div>
          )
        ) : (
          <div className="mt-5 space-y-4">
            {draftPlan.groups.map((g, gi) => (
              <div key={g.id} className="p-4 rounded-[var(--radius)] border border-border bg-surface-2/40">
                <div className="flex items-center gap-2 mb-3">
                  <input
                    className="input"
                    value={g.title}
                    onChange={e => updateDraftGroup(gi, { title: e.target.value })}
                    placeholder="分组名称，如：底层目标"
                    maxLength={40}
                  />
                  <button
                    type="button"
                    onClick={() => removeGroup(gi)}
                    className="shrink-0 text-xs text-danger px-2 py-1 rounded hover:bg-surface-2"
                  >
                    删除分组
                  </button>
                </div>
                <div className="space-y-3 md:pl-4">
                  {g.items.map((it, ii) => (
                    <div key={it.id} className="p-3 rounded-[var(--radius)] border border-border bg-surface">
                      <div className="flex items-center gap-2 mb-2">
                        <input
                          className="input"
                          value={it.title}
                          onChange={e => updateDraftItem(gi, ii, { title: e.target.value })}
                          placeholder="目标名称"
                          maxLength={80}
                        />
                        <button
                          type="button"
                          onClick={() => removeItem(gi, ii)}
                          className="shrink-0 text-xs text-danger px-2 py-1 rounded hover:bg-surface-2"
                        >
                          删除
                        </button>
                      </div>
                      <textarea
                        className="input h-16"
                        value={it.details.join('\n')}
                        onChange={e => setDetails(gi, ii, e.target.value)}
                        placeholder="细分目标，每行一条"
                      />
                    </div>
                  ))}
                  <button type="button" className="btn-secondary w-full" onClick={() => addItem(gi)}>
                    + 添加目标
                  </button>
                </div>
              </div>
            ))}
            <button type="button" className="btn-secondary w-full" onClick={addGroup}>
              + 添加分组
            </button>
            {planErr && <div className="text-sm text-danger">{planErr}</div>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setPlanEditing(false)}>
                取消
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={planSaving}
                onClick={savePlan}
              >
                {planSaving ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        )}
      </section>

      {list.length === 0 ? (
        <div className="card text-center py-16">
          <div className="text-5xl mb-4">🎯</div>
          <div className="text-lg font-medium mb-2 text-default">还没有目标，开始你的第一个吧</div>
          <div className="text-muted mb-6">建议先建一个年度 OKR，再用月度 OKR 承接它。</div>
          <Link to="/objectives/new" className="btn-primary">立即创建</Link>
        </div>
      ) : (
        <div className="space-y-10">
          {/* 年度 OKR */}
          <Section
            title="🗓️ 年度 OKR"
            desc="一年里要冲击的最高级目标，是月度 OKR 的方向锚点。"
            count={yearly.length}
          >
            {yearly.length === 0 ? (
              <EmptyHint text="还没有年度 OKR。先定一个全年方向？" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {yearly.map(o => (
                  <ObjectiveCard key={o.id} obj={o} childCount={monthlyGrouped.get(o.id)?.length ?? 0} compact />
                ))}
              </div>
            )}
          </Section>

          {/* 月度 OKR */}
          <Section
            title="📅 月度 OKR"
            desc="按月推进，可承接年度 OKR 形成对齐链路。"
            count={monthly.length}
          >
            {monthly.length === 0 ? (
              <EmptyHint text="还没有月度 OKR。给本月定一个聚焦目标吧。" />
            ) : (
              <div className="space-y-6">
                {/* 先按年度父级分组展示 */}
                {yearly.map(parent => {
                  const kids = monthlyGrouped.get(parent.id) || [];
                  if (kids.length === 0) return null;
                  return (
                    <div key={parent.id}>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-xs text-subtle">承接</span>
                        <Link
                          to={`/objectives/${parent.id}`}
                          className="text-sm font-medium text-accent hover:underline"
                        >
                          🗓️ {parent.title}
                        </Link>
                        <span className="text-xs text-subtle">· {kids.length} 个月度</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pl-4 border-l-2 border-accent/30">
                        {kids.map(o => (
                          <ObjectiveCard key={o.id} obj={o} />
                        ))}
                      </div>
                    </div>
                  );
                })}
                {/* 未承接的独立月度 OKR */}
                {(monthlyGrouped.get('__none__') || []).length > 0 && (
                  <div>
                    <div className="text-xs text-subtle mb-3">独立月度 OKR（未承接年度）</div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {(monthlyGrouped.get('__none__') || []).map(o => (
                        <ObjectiveCard key={o.id} obj={o} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Section>

          {/* 历史遗留：季度等其它周期的目标 */}
          {others.length > 0 && (
            <Section title="📦 其它周期" desc="历史目标（如季度 OKR），保留兼容。" count={others.length}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {others.map(o => (
                  <ObjectiveCard key={o.id} obj={o} />
                ))}
              </div>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  desc,
  count,
  children,
}: {
  title: string;
  desc: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-4">
        <div className="flex items-baseline gap-2 flex-wrap">
          <h2 className="text-lg md:text-xl font-semibold text-default">{title}</h2>
          <span className="text-xs px-2 py-0.5 rounded-full bg-surface-2 text-muted">{count}</span>
        </div>
        <div className="text-xs text-subtle mt-1 md:mt-0 md:inline md:ml-2">{desc}</div>
      </div>
      {children}
    </section>
  );
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="card text-sm text-muted py-8 text-center">{text}</div>
  );
}

function ObjectiveCard({
  obj,
  childCount,
  compact = false,
}: {
  obj: Objective;
  childCount?: number;
  compact?: boolean;
}) {
  const [krOpen, setKrOpen] = useState(false);
  const progress = calcProgress(obj);
  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(obj.endDate).getTime() - Date.now()) / 86400000)
  );
  return (
    <div className="card hover:shadow-glow-sm transition">
      <Link to={`/objectives/${obj.id}`} className="block">
        <div className="flex items-center gap-2 text-xs text-subtle mb-3 flex-wrap">
          <span>{categoryLabels[obj.category] || obj.category}</span>
          <span>·</span>
          <span>{cycleLabel(obj.cycle)}</span>
          {obj.parent && (
            <span className="text-accent" title="承接的年度 OKR">
              ↗ {obj.parent.title}
            </span>
          )}
          <span className="ml-auto">剩余 {daysLeft} 天</span>
        </div>
        <div className={`font-semibold text-default ${compact ? 'text-base line-clamp-3 mb-2' : 'text-lg line-clamp-2 mb-3'}`}>
          {obj.title}
        </div>
        <div className="mb-3">
          <div className="flex justify-between text-xs text-muted mb-1">
            <span>整体进度</span>
            <span className="font-medium text-accent">{progress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-2 overflow-hidden">
            <div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </Link>
      <div className="text-xs text-muted flex flex-wrap items-center gap-x-3 gap-y-1">
        {obj.keyResults.length > 0 ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 text-muted hover:text-accent transition"
            aria-expanded={krOpen}
            onClick={() => setKrOpen(open => !open)}
          >
            <span>{obj.keyResults.length} 个关键结果</span>
            <span className="text-accent" aria-hidden="true">{krOpen ? '▴' : '▾'}</span>
          </button>
        ) : (
          <span>0 个关键结果</span>
        )}
        {typeof childCount === 'number' && childCount > 0 && (
          <span className="text-accent">· 已被 {childCount} 个月度 OKR 承接</span>
        )}
      </div>
      {krOpen && obj.keyResults.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {obj.keyResults.map(kr => {
            const krProgressValue = krProgress(kr);
            return (
              <div key={kr.id} className="text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-default leading-snug break-words">{kr.title}</span>
                  <span className="text-accent shrink-0">{krProgressValue}%</span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-surface-2 overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all"
                    style={{ width: `${krProgressValue}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function krProgress(kr: KeyResult): number {
  const total = kr.targetValue - kr.startValue;
  if (total > 0 && kr.targetValue !== 1) {
    return Math.max(0, Math.min(100, ((kr.currentValue - kr.startValue) / total) * 100));
  }
  return Math.max(0, Math.min(100, kr.currentValue));
}

function cycleLabel(cycle: string) {
  if (cycle === 'year') return '年度';
  if (cycle === 'month') return '月度';
  if (cycle === 'quarter') return '季度';
  return cycle;
}

function calcProgress(o: Objective) {
  if (o.keyResults.length === 0) return 0;
  const sum = o.keyResults.reduce((acc, kr) => {
    const total = kr.targetValue - kr.startValue;
    if (total <= 0) return acc + 0;
    const done = kr.currentValue - kr.startValue;
    const p = Math.max(0, Math.min(100, (done / total) * 100));
    return acc + p;
  }, 0);
  return Math.round(sum / o.keyResults.length);
}
