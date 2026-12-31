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

type ObjectiveSectionKey = 'longTerm' | 'yearly' | 'monthly' | 'others';
type SectionExpandedState = Partial<Record<ObjectiveSectionKey, boolean>>;
const SECTION_STATE_STORAGE_KEY = 'objectives.sectionExpanded';
const OBJECTIVE_SECTION_KEYS: ObjectiveSectionKey[] = ['longTerm', 'yearly', 'monthly', 'others'];

function readSectionExpanded(): SectionExpandedState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SECTION_STATE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SectionExpandedState;
    if (!parsed || typeof parsed !== 'object') return {};
    return OBJECTIVE_SECTION_KEYS.reduce<SectionExpandedState>((acc, key) => {
      if (typeof parsed[key] === 'boolean') acc[key] = parsed[key];
      return acc;
    }, {});
  } catch {
    return {};
  }
}

type ObjectiveFilterState = { year?: string; month?: string };
const FILTER_STATE_STORAGE_KEY = 'objectives.filters';

function readFilterState(): ObjectiveFilterState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FILTER_STATE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ObjectiveFilterState;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: ObjectiveFilterState = {};
    if (typeof parsed.year === 'string') out.year = parsed.year;
    if (typeof parsed.month === 'string') out.month = parsed.month;
    return out;
  } catch {
    return {};
  }
}

export default function Objectives() {
  const [list, setList] = useState<Objective[]>([]);
  const [plan, setPlan] = useState<LongTermPlan | null>(null);
  const [draftPlan, setDraftPlan] = useState<LongTermPlan>(EMPTY_PLAN);
  const [planEditing, setPlanEditing] = useState(false);
  const [planSaving, setPlanSaving] = useState(false);
  const [planErr, setPlanErr] = useState('');
  const [krEdit, setKrEdit] = useState<{ objective: Objective; kr: KeyResult } | null>(null);
  const [krDraft, setKrDraft] = useState({ title: '', progress: 0 });
  const [krSaving, setKrSaving] = useState(false);
  const [krErr, setKrErr] = useState('');
  const [sectionExpanded, setSectionExpanded] = useState<SectionExpandedState>(readSectionExpanded);
  const [filterState, setFilterState] = useState<ObjectiveFilterState>(readFilterState);

  useEffect(() => {
    try {
      window.localStorage.setItem(SECTION_STATE_STORAGE_KEY, JSON.stringify(sectionExpanded));
    } catch {
      /* ignore */
    }
  }, [sectionExpanded]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FILTER_STATE_STORAGE_KEY, JSON.stringify(filterState));
    } catch {
      /* ignore */
    }
  }, [filterState]);

  function isSectionExpanded(key: ObjectiveSectionKey) {
    return sectionExpanded[key] !== false;
  }

  function toggleSection(key: ObjectiveSectionKey) {
    setSectionExpanded(prev => ({ ...prev, [key]: prev[key] === false }));
  }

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

  function openKrEditor(objective: Objective, kr: KeyResult) {
    setKrEdit({ objective, kr });
    setKrDraft({ title: kr.title, progress: krProgress(kr) });
    setKrErr('');
  }

  function krValueFromProgress(kr: KeyResult, progress: number) {
    const total = kr.targetValue - kr.startValue;
    if (total > 0 && kr.targetValue !== 1) {
      return kr.startValue + (Math.max(0, Math.min(100, progress)) / 100) * total;
    }
    return Math.max(0, Math.min(100, progress));
  }

  async function saveKrEdit() {
    if (!krEdit) return;
    const title = krDraft.title.trim();
    if (!title) {
      setKrErr('TODO 内容不能为空');
      return;
    }
    setKrSaving(true);
    setKrErr('');
    try {
      const { objective, kr } = krEdit;
      const updated = await api.put<Objective>(`/objectives/${objective.id}`, {
        title: objective.title,
        category: objective.category,
        cycle: objective.cycle,
        startDate: objective.startDate,
        endDate: objective.endDate,
        parentObjectiveId: objective.parentObjectiveId || null,
        wish: objective.wish || '',
        outcome: objective.outcome || '',
        obstacle: objective.obstacle || '',
        plan: objective.plan || '',
        keyResults: objective.keyResults.map(item => ({
          id: item.id,
          title: item.id === kr.id ? title : item.title,
          metric: item.metric || '-',
          startValue: item.startValue,
          targetValue: item.targetValue,
          currentValue: item.currentValue,
          dueDate: item.dueDate,
          parentKrId: item.parentKrId || null,
        })),
      });
      const targetKr = updated.keyResults.find(item => item.id === kr.id) || kr;
      await api.patch(`/objectives/kr/${targetKr.id}`, {
        currentValue: krValueFromProgress(targetKr, krDraft.progress),
      });
      setKrEdit(null);
      await load();
    } catch (e: any) {
      setKrErr(e?.message || '保存失败');
    } finally {
      setKrSaving(false);
    }
  }

  // 拆分年度 / 月度（全量用于生成筛选选项与承接统计）
  const yearlyAll = useMemo(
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
  const monthlyAll = useMemo(() => list.filter(o => o.cycle === 'month'), [list]);
  // 其它历史 cycle（如 quarter）兼容展示
  const others = useMemo(
    () => list.filter(o => o.cycle !== 'year' && o.cycle !== 'month'),
    [list]
  );

  const yearOptions = useMemo(
    () => [...new Set(yearlyAll.map(o => o.startDate.slice(0, 4)))].sort((a, b) => b.localeCompare(a)),
    [yearlyAll]
  );
  const monthOptions = useMemo(
    () => [...new Set(monthlyAll.map(o => o.startDate.slice(0, 7)))].sort((a, b) => b.localeCompare(a)),
    [monthlyAll]
  );
  const now = new Date();
  const currentYear = String(now.getFullYear());
  const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const fallbackYear = yearOptions.includes(currentYear) ? currentYear : yearOptions[0] ?? 'all';
  const fallbackMonth = monthOptions.includes(currentMonth) ? currentMonth : monthOptions[0] ?? 'all';
  const selectedYear =
    filterState.year === 'all' || (filterState.year && yearOptions.includes(filterState.year))
      ? filterState.year!
      : fallbackYear;
  const selectedMonth =
    filterState.month === 'all' || (filterState.month && monthOptions.includes(filterState.month))
      ? filterState.month!
      : fallbackMonth;

  const yearly = useMemo(
    () => yearlyAll.filter(o => selectedYear === 'all' || o.startDate.slice(0, 4) === selectedYear),
    [yearlyAll, selectedYear]
  );
  const monthly = useMemo(
    () => monthlyAll.filter(o => selectedMonth === 'all' || o.startDate.slice(0, 7) === selectedMonth),
    [monthlyAll, selectedMonth]
  );

  // 月度按承接的年度 OKR 分组（无承接 -> __none__）
  const monthlyGrouped = useMemo(() => {
    const map = new Map<string, Objective[]>();
    monthlyAll.forEach(o => {
      const key = o.parentObjectiveId || '__none__';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(o);
    });
    return map;
  }, [monthlyAll]);
  const filteredMonthlyGrouped = useMemo(() => {
    const map = new Map<string, Objective[]>();
    monthly.forEach(o => {
      const key = o.parentObjectiveId || '__none__';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(o);
    });
    return map;
  }, [monthly]);

  // 并排展示前按年度父级顺序展开，独立目标排在最后
  const orderedMonthly = useMemo(() => {
    const ordered: Objective[] = [];
    yearlyAll.forEach(parent => {
      ordered.push(...(filteredMonthlyGrouped.get(parent.id) || []));
    });
    ordered.push(...(filteredMonthlyGrouped.get('__none__') || []));
    filteredMonthlyGrouped.forEach((group, key) => {
      if (key !== '__none__' && !yearlyAll.some(parent => parent.id === key)) {
        ordered.push(...group);
      }
    });
    return ordered;
  }, [yearlyAll, filteredMonthlyGrouped]);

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
    setSectionExpanded(prev => ({ ...prev, longTerm: true }));
    setPlanEditing(true);
  }

  useEffect(() => {
    const onEditPlan = () => startPlanEdit();
    window.addEventListener('targetsystem:edit-long-term-plan', onEditPlan);
    return () => window.removeEventListener('targetsystem:edit-long-term-plan', onEditPlan);
  }, [startPlanEdit]);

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
        <CollapseButton
          expanded={isSectionExpanded('longTerm')}
          onClick={() => toggleSection('longTerm')}
        />
      </div>

      <section className="card mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-lg md:text-xl font-semibold text-default">🌳 长期规划</h2>
            <div className="text-xs text-subtle mt-1">
              底层目标打基础 · 中层目标做贡献 · 上层目标探边界
            </div>
          </div>
        </div>

        {!planEditing ? (
          plan ? (
            <div className={`mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 ${isSectionExpanded('longTerm') ? '' : 'hidden'}`}>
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
                  还没有长期规划，可在右上角设置中点击“编辑长期规划”开始填写。
                </div>
              )}
            </div>
          ) : (
            <div className={`mt-5 text-sm text-subtle py-6 text-center ${isSectionExpanded('longTerm') ? '' : 'hidden'}`}>加载中…</div>
          )
        ) : (
          <div className={`mt-5 space-y-4 ${isSectionExpanded('longTerm') ? '' : 'hidden'}`}>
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
            expanded={isSectionExpanded('yearly')}
            onToggle={() => toggleSection('yearly')}
            filter={
              <select
                aria-label="按年份筛选年度 OKR"
                className="input py-1 px-2 text-xs" style={{ width: 'auto' }}
                value={selectedYear}
                onChange={e => setFilterState(prev => ({ ...prev, year: e.target.value }))}
              >
                <option value="all">全部年份</option>
                {yearOptions.map(y => (
                  <option key={y} value={y}>{y} 年</option>
                ))}
              </select>
            }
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

          {/* 月度 TODO */}
          <Section
            title="📅 月度 TODO"
            desc="关键结果直接作为本月 TODO 展示。"
            count={monthly.length}
            expanded={isSectionExpanded('monthly')}
            onToggle={() => toggleSection('monthly')}
            filter={
              <select
                aria-label="按月份筛选月度 TODO"
                className="input py-1 px-2 text-xs" style={{ width: 'auto' }}
                value={selectedMonth}
                onChange={e => setFilterState(prev => ({ ...prev, month: e.target.value }))}
              >
                <option value="all">全部月份</option>
                {monthOptions.map(m => {
                  const [y, mo] = m.split('-');
                  return <option key={m} value={m}>{y}年{Number(mo)}月</option>;
                })}
              </select>
            }
          >
            {monthly.length === 0 ? (
              <EmptyHint text="还没有月度 TODO。给本月添加一个关键结果吧。" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {orderedMonthly.map(o => (
                  <ObjectiveCard key={o.id} obj={o} compact onEditKr={openKrEditor} />
                ))}
              </div>
            )}
          </Section>

          {/* 历史遗留：季度等其它周期的目标 */}
          {others.length > 0 && (
            <Section
              title="📦 其它周期"
              desc="历史目标（如季度 OKR），保留兼容。"
              count={others.length}
              expanded={isSectionExpanded('others')}
              onToggle={() => toggleSection('others')}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {others.map(o => (
                  <ObjectiveCard key={o.id} obj={o} />
                ))}
              </div>
            </Section>
          )}
        </div>
      )}

      {krEdit && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={e => {
            if (e.target === e.currentTarget && !krSaving) setKrEdit(null);
          }}
        >
          <div className="bg-surface rounded-[var(--radius)] w-full max-w-md max-h-[90vh] overflow-auto border border-border shadow-xl">
            <div className="p-5 border-b border-border flex justify-between items-center">
              <h2 className="font-semibold text-default">✏️ 编辑 TODO</h2>
              <button
                className="text-subtle hover:text-default"
                onClick={() => setKrEdit(null)}
                disabled={krSaving}
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label">TODO 内容</label>
                <textarea
                  className="input h-24"
                  value={krDraft.title}
                  onChange={e => setKrDraft(d => ({ ...d, title: e.target.value }))}
                  maxLength={200}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="label mb-0">完成进度</label>
                  <span className="text-sm font-semibold text-accent">{krDraft.progress}%</span>
                </div>
                <input
                  className="w-full"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={krDraft.progress}
                  onChange={e => setKrDraft(d => ({ ...d, progress: Number(e.target.value) }))}
                />
              </div>
              {krErr && <div className="text-sm text-danger">{krErr}</div>}
            </div>
            <div className="p-5 border-t border-border flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setKrEdit(null)} disabled={krSaving}>取消</button>
              <button className="btn-primary" onClick={saveKrEdit} disabled={krSaving}>
                {krSaving ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  desc,
  count,
  filter,
  children,
  expanded = true,
  onToggle,
}: {
  title: string;
  desc: string;
  count: number;
  filter?: React.ReactNode;
  children: React.ReactNode;
  expanded?: boolean;
  onToggle?: () => void;
}) {
  return (
    <section>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg md:text-xl font-semibold text-default">{title}</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-surface-2 text-muted">{count}</span>
            {filter}
          </div>
          <div className="text-xs text-subtle mt-1 md:mt-0 md:inline md:ml-2">{desc}</div>
        </div>
        {onToggle && <CollapseButton expanded={expanded} onClick={onToggle} />}
      </div>
      {expanded && children}
    </section>
  );
}

function CollapseButton({ expanded, onClick }: { expanded: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius)] border border-border bg-surface-2/60 px-2.5 py-1 text-xs text-muted transition hover:border-accent/60 hover:text-accent"
    >
      <span>{expanded ? '收起' : '展开'}</span>
      <span aria-hidden="true" className="text-accent">{expanded ? '▴' : '▾'}</span>
    </button>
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
  onEditKr,
}: {
  obj: Objective;
  childCount?: number;
  compact?: boolean;
  onEditKr?: (objective: Objective, kr: KeyResult) => void;
}) {
  const emphasizeKr = obj.cycle === 'month';
  const [krOpen, setKrOpen] = useState(true);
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
          <span className="ml-auto">剩余 {daysLeft} 天</span>
        </div>
        {!emphasizeKr && (
          <>
            <div className={`font-semibold text-default ${compact ? 'text-base line-clamp-4 mb-2' : 'text-lg line-clamp-2 mb-3'}`}>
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
          </>
        )}
      </Link>
      <div className="text-xs text-muted flex flex-wrap items-center gap-x-3 gap-y-1">
        {obj.keyResults.length > 0 ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 text-muted hover:text-accent transition"
            aria-expanded={krOpen}
            onClick={() => setKrOpen(open => !open)}
          >
            <span>{emphasizeKr ? `${obj.keyResults.length} 项 TODO` : `${obj.keyResults.length} 个关键结果`}</span>
            <span className="text-accent" aria-hidden="true">{krOpen ? '▴' : '▾'}</span>
          </button>
        ) : (
          <span>{emphasizeKr ? '0 项 TODO' : '0 个关键结果'}</span>
        )}
        {typeof childCount === 'number' && childCount > 0 && (
          <span className="text-accent">· 已被 {childCount} 个月度 OKR 承接</span>
        )}
      </div>
      {krOpen && obj.keyResults.length > 0 && (
        <div className={`mt-3 border-t border-border pt-3 ${emphasizeKr ? 'space-y-3' : 'space-y-2'}`}>
          {obj.keyResults.map(kr => {
            const krProgressValue = krProgress(kr);
            if (emphasizeKr) {
              return (
                <button
                  key={kr.id}
                  type="button"
                  className="w-full text-left group"
                  title="点击编辑 TODO"
                  onClick={() => onEditKr?.(obj, kr)}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-default leading-snug break-words group-hover:text-accent transition">
                      {kr.title}
                    </span>
                    <span className="flex items-center gap-1 shrink-0 self-center">
                      <span className="text-xs text-subtle group-hover:text-accent" aria-hidden="true">✎</span>
                      <span className="text-sm font-semibold text-accent">{krProgressValue}%</span>
                    </span>
                  </span>
                  <span className="mt-1 block rounded-full bg-surface-2 overflow-hidden h-1.5">
                    <span
                      className="block h-full bg-accent transition-all"
                      style={{ width: `${krProgressValue}%` }}
                    />
                  </span>
                </button>
              );
            }
            return (
              <div key={kr.id} className="text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-default leading-snug break-words">{kr.title}</span>
                  <span className="text-accent shrink-0">{krProgressValue}%</span>
                </div>
                <div className="mt-1 rounded-full bg-surface-2 overflow-hidden h-1">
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
