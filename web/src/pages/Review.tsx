import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import type { Review, ReviewSummary } from '../types';

type ReviewPeriod = 'weekly' | 'monthly';

const PERIOD_META: Record<ReviewPeriod, { title: string; current: string; next: string }> = {
  weekly: { title: '周复盘', current: '本周', next: '下周' },
  monthly: { title: '月复盘', current: '本月', next: '下月' },
};

export default function ReviewPage() {
  const [period, setPeriod] = useState<ReviewPeriod>('weekly');
  const requestIdRef = useRef(0);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [current, setCurrent] = useState<Review | null>(null);
  const [history, setHistory] = useState<Review[]>([]);
  const [keep, setKeep] = useState('');
  const [problem, setProblem] = useState('');
  const [tryNext, setTryNext] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  async function load() {
    const requestId = ++requestIdRef.current;
    const [s, c, list] = await Promise.all([
      api.get<ReviewSummary>(`/reviews/${period}/summary`),
      api.get<Review | null>(`/reviews/current/${period}`),
      api.get<Review[]>('/reviews'),
    ]);
    if (requestId !== requestIdRef.current) return;
    setSummary(s);
    setCurrent(c);
    setKeep(c?.keep || '');
    setProblem(c?.problem || '');
    setTryNext(c?.tryNext || '');
    setHistory(list);
  }
  useEffect(() => {
    setSummary(null);
    load();
  }, [period]);

  async function save() {
    if (!summary) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await api.post('/reviews', {
        type: period,
        periodKey: summary.periodKey,
        keep,
        problem,
        tryNext,
        summary: JSON.stringify(summary),
      });
      setSavedMsg(`✅ 已保存，${PERIOD_META[period].next}继续加油！`);
      load();
    } catch (e: any) {
      setSavedMsg(e?.message || '保存失败');
    } finally {
      setSaving(false);
      setTimeout(() => setSavedMsg(''), 3000);
    }
  }

  if (!summary) return <div className="p-8 text-subtle">加载中…</div>;

  const meta = PERIOD_META[period];

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8">
      <div className="flex items-center gap-2 mb-4">
        {(['weekly', 'monthly'] as ReviewPeriod[]).map(p => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`px-3 py-1.5 rounded-[var(--radius)] text-sm transition border ${
              period === p
                ? 'bg-accent/15 text-accent border-accent/30 font-medium'
                : 'text-muted border-transparent hover:bg-surface-2 hover:text-default'
            }`}
          >
            {PERIOD_META[p].title}
          </button>
        ))}
      </div>
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-bold text-default font-display">{meta.title}</h1>
        <div className="text-sm md:text-base text-muted mt-1 break-all">
          {summary.periodRange.start} → {summary.periodRange.end} · {summary.periodKey}
        </div>
      </div>

      {/* 周期数据 */}
      <div className="mb-2 text-xs md:text-sm text-subtle">{meta.current}</div>
      <div className="grid grid-cols-3 gap-2 md:gap-4 mb-4">
        <DataCard label="习惯打卡次数" value={summary.checkInsCount} hint={`${summary.habitsCount} 个习惯`} />
        <DataCard
          label="习惯完成率"
          value={`${summary.habitCompletionRate}%`}
          hint="基于每日期望"
        />
        <DataCard
          label="任务完成率"
          value={`${summary.taskCompletionRate}%`}
          hint={`${summary.tasksDoneCount} / ${summary.tasksCount}`}
        />
        <DataCard
          label={`${meta.current}打卡习惯数`}
          value={summary.weeklyCheckedHabitsCount}
          hint={`共 ${summary.habitsCount} 个`}
        />
        <DataCard
          label={`${meta.current}完成任务数`}
          value={summary.weeklyTasksDoneCount}
          hint={`共 ${summary.tasksCount} 个`}
        />
        <DataCard label={`${meta.current}打卡次数`} value={summary.checkInsCount} hint="按周期累计" />
      </div>

      {/* 累计数据 */}
      <div className="mb-2 text-xs md:text-sm text-subtle">累计</div>
      <div className="grid grid-cols-3 gap-2 md:gap-4 mb-6">
        <DataCard
          label="累计打卡习惯数"
          value={summary.totalCheckedHabitsCount}
          hint="不重复习惯"
        />
        <DataCard
          label="坚持打卡天数"
          value={summary.totalCheckedDays}
          hint="累计有打卡的天数"
        />
        <DataCard
          label="累计完成任务数"
          value={summary.totalTasksDoneCount}
          hint="历史已完成"
        />
      </div>

      {/* OKR 完成情况 */}
      <div className="mb-2 text-xs md:text-sm text-subtle">OKR 完成情况</div>
      <div className="grid grid-cols-3 gap-2 md:gap-4 mb-6">
        <DataCard
          label="OKR 平均完成率"
          value={`${summary.okrCompletionRate}%`}
          hint={`共 ${summary.okrCount} 个 OKR`}
        />
        <DataCard
          label="已完成 OKR"
          value={summary.completedObjectivesCount}
          hint={`共 ${summary.okrCount} 个`}
        />
        <DataCard
          label="已完成关键结果"
          value={summary.completedKrCount}
          hint={`共 ${summary.krCount} 个 KR`}
        />
      </div>

      {/* KPT 模板 */}
      <div className="card">
        <h2 className="font-semibold mb-4 text-default">✍️ {meta.current} KPT 复盘</h2>
        <KptField
          label={`Keep · ${meta.current}做得好的事`}
          placeholder="有哪些值得保持的做法、行为、心态？"
          value={keep}
          onChange={setKeep}
        />
        <KptField
          label="Problem · 遇到的障碍"
          placeholder="最大的卡点是什么？内在（情绪/拖延）还是外在（时间/环境）？"
          value={problem}
          onChange={setProblem}
        />
        <KptField
          label={`Try · ${meta.next}的小改变`}
          placeholder={`${meta.next}最想尝试的一个 If-Then 策略是？`}
          value={tryNext}
          onChange={setTryNext}
        />
        <div className="flex items-center gap-3 mt-4">
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? '保存中…' : current ? '更新复盘' : '保存复盘'}
          </button>
          {savedMsg && <div className="text-sm text-muted">{savedMsg}</div>}
        </div>
      </div>

      {/* 历史复盘入口（默认折叠） */}
      <div className="mt-8">
        <button
          type="button"
          onClick={() => setHistoryOpen(v => !v)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-[var(--radius)] border border-border bg-surface hover:bg-surface-2 transition"
          aria-expanded={historyOpen}
        >
          <div className="flex items-center gap-2">
            <span className="text-default font-semibold">历史复盘</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-accent/10 text-accent">
              {history.length}
            </span>
          </div>
          <span
            className={`text-muted text-sm transition-transform ${historyOpen ? 'rotate-180' : ''}`}
            aria-hidden
          >
            ▾
          </span>
        </button>

        {historyOpen && (
          <div className="space-y-3 mt-3">
            {history.length === 0 ? (
              <div className="card text-center text-sm text-subtle py-8">
                暂无历史复盘记录
              </div>
            ) : (
              history.map(r => (
                <div key={r.id} className="card">
                  <div className="flex items-center gap-2 text-xs text-subtle mb-2">
                    <span className="px-2 py-0.5 bg-accent/10 text-accent rounded">
                      {r.type}
                    </span>
                    <span>{r.periodKey}</span>
                    <span className="ml-auto">
                      {new Date(r.createdAt).toLocaleDateString('zh-CN')}
                    </span>
                  </div>
                  <ReviewLine label="Keep" value={r.keep} />
                  <ReviewLine label="Problem" value={r.problem} />
                  <ReviewLine label="Try" value={r.tryNext} />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function DataCard({ label, value, hint }: { label: string; value: any; hint?: string }) {
  return (
    <div className="rounded-[var(--radius)] bg-surface border border-border p-3 md:p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div className="text-[11px] md:text-xs text-muted leading-tight">{label}</div>
      <div className="text-xl md:text-3xl font-bold mt-1 text-accent font-display leading-tight">
        {value}
      </div>
      {hint && <div className="text-[10px] md:text-xs text-subtle mt-1 truncate">{hint}</div>}
    </div>
  );
}

function KptField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="mb-4">
      <label className="label">{label}</label>
      <textarea
        className="input h-24"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
      />
    </div>
  );
}

function ReviewLine({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="text-sm mb-1">
      <span className="font-medium text-muted mr-2">{label}：</span>
      <span className="text-default whitespace-pre-wrap">{value}</span>
    </div>
  );
}
