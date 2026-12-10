import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthRequest } from '../auth';
import {
  formatDate,
  getISOWeekKey,
  getMonthKey,
  getMonthRange,
  getWeekRange,
} from '../utils/date';

const router = Router();
router.use(authMiddleware);

type ReviewPeriod = 'weekly' | 'monthly';
type KrLike = { startValue: number; targetValue: number; currentValue: number };

function krProgress(kr: KrLike): number {
  const total = kr.targetValue - kr.startValue;
  if (total > 0 && kr.targetValue !== 1) {
    return Math.max(0, Math.min(100, ((kr.currentValue - kr.startValue) / total) * 100));
  }
  return Math.max(0, Math.min(100, kr.currentValue));
}

function getPeriodKey(period: ReviewPeriod): string {
  return period === 'weekly' ? getISOWeekKey() : getMonthKey();
}

// 周/月复盘共用的数据聚合
async function buildSummary(req: AuthRequest, period: ReviewPeriod) {
  const now = new Date();
  const { start, end } = period === 'weekly' ? getWeekRange(now) : getMonthRange(now);
  const startStr = formatDate(start);
  const endStr = formatDate(end);
  const daysInPeriod = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;

  const habits = await prisma.habit.findMany({
    where: { userId: req.userId, archivedAt: null },
  });
  const checkIns = await prisma.checkIn.findMany({
    where: {
      userId: req.userId,
      checkDate: { gte: startStr, lte: endStr },
    },
  });
  const tasks = await prisma.task.findMany({
    where: {
      userId: req.userId,
      dueDate: { gte: startStr, lte: endStr },
    },
  });

  // 累计维度：用户全部历史
  const allCheckIns = await prisma.checkIn.findMany({
    where: { userId: req.userId },
    select: { habitId: true, checkDate: true },
  });
  const allDoneTasksCount = await prisma.task.count({
    where: { userId: req.userId, done: true },
  });

  // OKR：取与当前周期有交集的未归档目标，按当前 KR 进度快照统计
  const objectives = await prisma.objective.findMany({
    where: {
      userId: req.userId,
      status: { not: 'archived' },
      startDate: { lte: end },
      endDate: { gte: start },
    },
    include: { keyResults: true },
  });
  const objectiveProgresses = objectives.map(o => {
    if (o.keyResults.length === 0) return 0;
    const sum = o.keyResults.reduce((acc, kr) => acc + krProgress(kr), 0);
    return Math.round(sum / o.keyResults.length);
  });
  const okrCount = objectives.length;
  const okrCompletionRate =
    okrCount === 0
      ? 0
      : Math.round(objectiveProgresses.reduce((acc, p) => acc + p, 0) / okrCount);
  const completedObjectivesCount = objectives.filter(
    (o, i) => o.status === 'completed' || (o.keyResults.length > 0 && objectiveProgresses[i] >= 100)
  ).length;
  const allKeyResults = objectives.flatMap(o => o.keyResults);
  const completedKrCount = allKeyResults.filter(kr => krProgress(kr) >= 100).length;

  // 习惯完成率：已打卡次数 / (习惯数 * 周期内天数)
  const expected = habits.length * daysInPeriod;
  const habitCompletionRate = expected === 0 ? 0 : (checkIns.length / expected) * 100;

  const taskCompletionRate =
    tasks.length === 0 ? 0 : (tasks.filter(t => t.done).length / tasks.length) * 100;

  const checkedHabitIds = new Set(checkIns.map(c => c.habitId));
  const totalCheckedHabitIds = new Set(allCheckIns.map(c => c.habitId));
  const totalCheckedDays = new Set(allCheckIns.map(c => c.checkDate)).size;
  const periodRange = { start: startStr, end: endStr };

  return {
    periodKey: getPeriodKey(period),
    periodRange,
    weekRange: periodRange, // 兼容旧前端
    habitsCount: habits.length,
    checkInsCount: checkIns.length,
    habitCompletionRate: Math.round(habitCompletionRate),
    tasksCount: tasks.length,
    tasksDoneCount: tasks.filter(t => t.done).length,
    taskCompletionRate: Math.round(taskCompletionRate),
    weeklyCheckedHabitsCount: checkedHabitIds.size,
    totalCheckedHabitsCount: totalCheckedHabitIds.size,
    totalCheckedDays,
    weeklyTasksDoneCount: tasks.filter(t => t.done).length,
    totalTasksDoneCount: allDoneTasksCount,
    okrCount,
    okrCompletionRate,
    completedObjectivesCount,
    krCount: allKeyResults.length,
    completedKrCount,
  };
}

router.get('/weekly/summary', async (req: AuthRequest, res) => {
  res.json(await buildSummary(req, 'weekly'));
});

router.get('/monthly/summary', async (req: AuthRequest, res) => {
  res.json(await buildSummary(req, 'monthly'));
});

const reviewSchema = z.object({
  type: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']),
  periodKey: z.string(),
  keep: z.string().optional(),
  problem: z.string().optional(),
  tryNext: z.string().optional(),
  summary: z.string().optional(), // JSON string
});

router.post('/', async (req: AuthRequest, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const data = parsed.data;

  const review = await prisma.review.upsert({
    where: {
      userId_type_periodKey: {
        userId: req.userId!,
        type: data.type,
        periodKey: data.periodKey,
      },
    },
    create: {
      userId: req.userId!,
      type: data.type,
      periodKey: data.periodKey,
      keep: data.keep,
      problem: data.problem,
      tryNext: data.tryNext,
      summary: data.summary,
    },
    update: {
      keep: data.keep,
      problem: data.problem,
      tryNext: data.tryNext,
      summary: data.summary,
    },
  });
  res.json(review);
});

router.get('/', async (req: AuthRequest, res) => {
  const list = await prisma.review.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(list);
});

router.get('/current/weekly', async (req: AuthRequest, res) => {
  const r = await prisma.review.findUnique({
    where: {
      userId_type_periodKey: {
        userId: req.userId!,
        type: 'weekly',
        periodKey: getPeriodKey('weekly'),
      },
    },
  });
  res.json(r);
});

router.get('/current/monthly', async (req: AuthRequest, res) => {
  const r = await prisma.review.findUnique({
    where: {
      userId_type_periodKey: {
        userId: req.userId!,
        type: 'monthly',
        periodKey: getPeriodKey('monthly'),
      },
    },
  });
  res.json(r);
});

export default router;
