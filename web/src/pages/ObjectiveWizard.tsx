import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import type { Objective } from '../types';

type KRDraft = {
  title: string;
  parentKrId?: string;
};

type AnnualKrOption = {
  id: string;
  title: string;
  objectiveTitle: string;
  objectiveId: string;
};

const categories = [
  { id: 'career', label: '💼 职业' },
  { id: 'study', label: '📚 学习' },
  { id: 'health', label: '💪 健康' },
  { id: 'finance', label: '💰 财务' },
  { id: 'relation', label: '❤️ 关系' },
  { id: 'hobby', label: '🎨 兴趣' },
  { id: 'other', label: '⭐ 其他' },
  { id: 'custom', label: '✏️ 自定义' },
];

const cycles = [
  { id: 'year', label: '🗓️ 年度 OKR', desc: '一整年要冲击的最高目标' },
  { id: 'month', label: '📅 月度 TODO', desc: '直接录入本月 TODO，无需写 Objective' },
] as const;

const templateByCategory: Record<string, { title: string; kr: KRDraft[] }[]> = {
  health: [
    {
      title: '本月养成稳定的运动习惯，提升身体素质',
      kr: [
        { title: '完成 12 次力量训练' },
        { title: '累计跑步 30 公里' },
      ],
    },
  ],
  study: [
    {
      title: '本月系统性提升专业能力，输出学习成果',
      kr: [
        { title: '读完 1 本专业书籍' },
        { title: '完成 4 篇学习笔记' },
      ],
    },
  ],
};

export default function ObjectiveWizard() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);

  const [category, setCategory] = useState('career');
  const [customCategory, setCustomCategory] = useState('');
  const [cycle, setCycle] = useState<'year' | 'month'>('month');
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(toISODate(monthStart(new Date())));
  const [endDate, setEndDate] = useState(toISODate(monthEnd(new Date())));

  const [krs, setKRs] = useState<KRDraft[]>([{ title: '' }]);
  const [annualKrOptions, setAnnualKrOptions] = useState<AnnualKrOption[]>([]);

  useEffect(() => {
    api
      .get<Objective[]>('/objectives')
      .then(list =>
        setAnnualKrOptions(
          list
            .filter(o => o.cycle === 'year' && o.status === 'active')
            .flatMap(o =>
              o.keyResults.map(kr => ({
                id: kr.id,
                title: kr.title,
                objectiveTitle: o.title,
                objectiveId: o.id,
              }))
            )
        )
      )
      .catch(() => setAnnualKrOptions([]));
  }, []);

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');

  const resolvedCategory = category === 'custom' ? customCategory.trim() : category;

  // 切换周期 -> 自动调整默认时间范围
  function changeCycle(c: 'year' | 'month') {
    setCycle(c);
    if (c === 'year') {
      const today = new Date();
      const y = today.getFullYear();
      const ys = toISODate(new Date(y, 0, 1));
      const ye = toISODate(new Date(y, 11, 31));
      setStartDate(ys);
      setEndDate(ye);
    } else {
      const ms = toISODate(monthStart(new Date()));
      const me = toISODate(monthEnd(new Date()));
      setStartDate(ms);
      setEndDate(me);
    }
  }

  const isMonthlyTodo = cycle === 'month';
  const confirmStep = isMonthlyTodo ? 2 : 3;
  const stepLabels = isMonthlyTodo
    ? ['选择类型', '录入 TODO', '确认创建']
    : ['选择类型', '描述目标', '拆解关键结果', '确认创建'];

  function useTemplate(tpl: { title: string; kr: KRDraft[] }) {
    if (!isMonthlyTodo) setTitle(tpl.title);
    setKRs(tpl.kr.map(k => ({ ...k })));
  }

  function validateTitle(): string | null {
    if (title.length < 10) return '目标描述至少 10 字，让它更清晰';
    if (title.length > 60) return '目标描述最多 60 字，保持聚焦';
    return null;
  }

  function validateKRs(): string | null {
    if (krs.length === 0) return isMonthlyTodo ? '至少添加一个 TODO' : '至少添加一个 KR';
    for (const kr of krs) {
      if (!kr.title.trim()) return isMonthlyTodo ? 'TODO 内容不能为空' : 'KR 标题不能为空';
    }
    if (isMonthlyTodo) {
      const objectiveIds = new Set(
        krs
          .map(k => (k.parentKrId ? annualKrOptions.find(o => o.id === k.parentKrId)?.objectiveId : undefined))
          .filter((id): id is string => !!id)
      );
      if (objectiveIds.size > 1) return '同一批 TODO 只能关联同一个年度 OKR 下的 KR';
    }
    return null;
  }

  async function submit() {
    const titleErr = isMonthlyTodo ? null : validateTitle();
    const krErr = validateKRs();
    if (titleErr || krErr) {
      setErr(titleErr || krErr || '');
      return;
    }
    setSubmitting(true);
    setErr('');
    try {
      const linkedOption = krs
        .map(k => (k.parentKrId ? annualKrOptions.find(o => o.id === k.parentKrId) : undefined))
        .find((o): o is AnnualKrOption => !!o);
      await api.post('/objectives', {
        title: isMonthlyTodo ? `${startDate.slice(0, 7)} 月度 TODO` : title,
        category: resolvedCategory,
        cycle,
        startDate,
        endDate,
        parentObjectiveId: linkedOption?.objectiveId || null,
        keyResults: krs.map(k => ({
          title: k.title,
          parentKrId: isMonthlyTodo && k.parentKrId ? k.parentKrId : null,
          // 以下字段产品已下线，给后端默认值占位即可
          metric: '-',
          startValue: 0,
          targetValue: 1,
          currentValue: 0,
          dueDate: endDate,
        })),
      });
      nav('/objectives');
    } catch (e: any) {
      setErr(e?.message || '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  function goNext() {
    setErr('');
    if (step === 0 && category === 'custom' && !customCategory.trim()) {
      setErr('请填写自定义类型');
      return;
    }
    if (step === 1) {
      const e = isMonthlyTodo ? validateKRs() : validateTitle();
      if (e) return setErr(e);
    }
    if (step === 2 && !isMonthlyTodo) {
      const e = validateKRs();
      if (e) return setErr(e);
    }
    setStep(s => Math.min(confirmStep, s + 1));
  }

  return (
    <div className="max-w-3xl mx-auto p-4 md:p-8">
      <h1 className="text-2xl font-bold mb-1 text-default font-display">
        {isMonthlyTodo ? '新建月度 TODO' : '新建目标'}
      </h1>
      <div className="text-muted mb-6 text-sm">
        {isMonthlyTodo ? (
          '直接录入本月 TODO 项，完成后即可在月度 TODO 卡片查看。'
        ) : (
          <>
            我们会用 <b className="text-accent">OKR + SMART</b> 帮你把目标"立得住、拆得清"。
          </>
        )}
      </div>

      {/* 步骤指示 */}
      <div className="flex items-center mb-8">
        {stepLabels.map((lbl, i) => (
          <div key={i} className="flex items-center flex-1 last:flex-none">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                i <= step ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-subtle'
              }`}
            >
              {i + 1}
            </div>
            <div className="ml-2 text-xs text-muted hidden md:block">{lbl}</div>
            {i < stepLabels.length - 1 && (
              <div className={`flex-1 h-0.5 mx-3 ${i < step ? 'bg-accent' : 'bg-surface-2'}`} />
            )}
          </div>
        ))}
      </div>

      <div className="card">
        {step === 0 && (
          <div>
            <h2 className="font-semibold mb-4 text-default">1. 这是一个什么类型的目标？</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              {categories.map(c => (
                <button
                  key={c.id}
                  onClick={() => setCategory(c.id)}
                  className={`py-3 rounded-[var(--radius)] border transition ${
                    category === c.id
                      ? 'border-accent bg-accent/10 text-accent font-medium'
                      : 'border-border text-default hover:border-accent/50'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {category === 'custom' && (
              <div className="mb-6">
                <label className="label">自定义类型名称</label>
                <input
                  className="input"
                  value={customCategory}
                  onChange={e => setCustomCategory(e.target.value)}
                  placeholder="例如：旅行、创作、公益"
                  maxLength={20}
                  autoFocus
                />
                <div className="text-xs text-subtle mt-1">
                  最多 20 个字，创建后会显示在目标卡片上。
                </div>
              </div>
            )}

            <h2 className="font-semibold mb-3 text-default">选择周期</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {cycles.map(c => (
                <button
                  key={c.id}
                  onClick={() => changeCycle(c.id)}
                  className={`py-4 px-4 rounded-[var(--radius)] border text-left transition ${
                    cycle === c.id
                      ? 'border-accent bg-accent/10 text-accent font-medium'
                      : 'border-border text-default hover:border-accent/50'
                  }`}
                >
                  <div className="font-semibold mb-1">{c.label}</div>
                  <div className="text-xs text-muted">{c.desc}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">开始日期</label>
                <input
                  className="input"
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="label">结束日期</label>
                <input
                  className="input"
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {step === 1 && !isMonthlyTodo && (
          <div>
            <h2 className="font-semibold mb-2 text-default">2. 用一句话描述你的目标（Objective）</h2>
            <div className="text-xs text-muted mb-3">
              好目标 = 方向清晰 + 有感染力 + 有时间感。
            </div>
            <textarea
              className="input h-28"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder={cycle === 'year' ? '今年我希望……' : '本月我希望……'}
              maxLength={80}
            />
            <div className="text-right text-xs text-subtle mt-1">{title.length} / 60+</div>

            {templateByCategory[category] && (
              <div className="mt-6 p-4 bg-accent/10 border border-accent/30 rounded-[var(--radius)]">
                <div className="text-xs text-accent font-medium mb-2">💡 可参考模板</div>
                {templateByCategory[category].map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => useTemplate(t)}
                    className="block text-left text-sm text-default hover:text-accent"
                  >
                    · {t.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {(step === 2 && !isMonthlyTodo) || (step === 1 && isMonthlyTodo) ? (
          <div>
            <h2 className="font-semibold mb-2 text-default">
              {isMonthlyTodo ? '2. 录入本月 TODO' : '3. 拆解 2–5 个 Key Results'}
            </h2>
            <div className="text-xs text-muted mb-4">
              {isMonthlyTodo
                ? '每行一个 TODO，写清楚要做什么；创建后会直接显示在月度 TODO 卡片中。'
                : '用一句话描述每条关键结果，让它"看一眼就知道做什么"。'}
            </div>
            <div className="space-y-3">
              {krs.map((kr, idx) => (
                <div key={idx} className="p-3 border border-border rounded-[var(--radius)] bg-surface-2/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-subtle">
                      {isMonthlyTodo ? `TODO ${idx + 1}` : `KR ${idx + 1}`}
                    </span>
                    {krs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setKRs(list => list.filter((_, i) => i !== idx))}
                        className="text-xs text-danger"
                      >
                        移除
                      </button>
                    )}
                  </div>
                  <input
                    className="input"
                    placeholder={isMonthlyTodo ? 'TODO 项，如：完成智能体应用工程师证书' : '关键结果标题，如：完成 30 次 5 公里跑步'}
                    value={kr.title}
                    onChange={e =>
                      setKRs(list => list.map((k, i) => (i === idx ? { ...k, title: e.target.value } : k)))
                    }
                  />
                  {isMonthlyTodo && (
                    <div className="mt-2">
                      <label className="label">关联年度 KR（可选）</label>
                      <select
                        className="input"
                        value={kr.parentKrId || ''}
                        onChange={e =>
                          setKRs(list =>
                            list.map((k, i) =>
                              i === idx ? { ...k, parentKrId: e.target.value || undefined } : k
                            )
                          )
                        }
                      >
                        <option value="">不关联年度 KR</option>
                        {annualKrOptions.map(option => (
                          <option key={option.id} value={option.id}>
                            {option.objectiveTitle} · {option.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ))}
              {krs.length < 5 && (
                <button
                  type="button"
                  className="btn-secondary w-full"
                  onClick={() => setKRs(list => [...list, { title: '' }])}
                >
                  {isMonthlyTodo ? '+ 添加 TODO' : '+ 添加 KR'}
                </button>
              )}
            </div>
          </div>
        ) : null}

        {(step === 3 && !isMonthlyTodo) || (step === 2 && isMonthlyTodo) ? (
          <div>
            <h2 className="font-semibold mb-4 text-default">
              {isMonthlyTodo ? '3. 确认创建' : '4. 确认创建'}
            </h2>
            <div className="space-y-3 text-sm text-default">
              <Row
                k="类型 / 周期"
                v={`${categoryLabel(category, customCategory)} · ${isMonthlyTodo ? '月度 TODO' : '年度 OKR'}`}
              />
              {!isMonthlyTodo && <Row k="Objective" v={title} />}
              <Row k="时间范围" v={`${startDate} → ${endDate}`} />
              <div className="pt-2 border-t border-border">
                <div className="text-muted mb-2">{isMonthlyTodo ? 'TODO 清单' : 'Key Results'}</div>
                <ul className="space-y-1">
                  {krs.map((kr, i) => (
                    <li key={i}>
                      · {kr.title}
                      {isMonthlyTodo && kr.parentKrId && (
                        <span className="ml-2 text-xs text-accent">
                          ↗ {annualKrOptions.find(o => o.id === kr.parentKrId)?.title || '年度 KR'}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : null}

        {err && <div className="mt-4 text-sm text-danger">{err}</div>}

        <div className="flex justify-between mt-8">
          <button className="btn-ghost" onClick={() => (step === 0 ? nav(-1) : setStep(s => s - 1))}>
            {step === 0 ? '取消' : '← 上一步'}
          </button>
          {step < confirmStep ? (
            <button className="btn-primary" onClick={goNext}>
              下一步 →
            </button>
          ) : (
            <button className="btn-primary" onClick={submit} disabled={submitting}>
              {submitting ? '保存中…' : isMonthlyTodo ? '🎯 创建 TODO' : '🎯 创建目标'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function categoryLabel(id: string, custom: string) {
  if (id === 'custom') return custom.trim() || '自定义';
  return categories.find(c => c.id === id)?.label ?? id;
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-col sm:flex-row sm:gap-4">
      <div className="w-full sm:w-28 text-muted text-xs sm:text-sm shrink-0">{k}</div>
      <div className="flex-1 text-default break-all">{v}</div>
    </div>
  );
}

function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function monthStart(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function monthEnd(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}
