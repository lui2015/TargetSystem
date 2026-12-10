import { Router } from 'express';
import { prisma } from '../prisma';
import { authMiddleware } from '../auth';

type PlanItem = { id: string; title: string; details: string[] };
type PlanGroup = { id: string; title: string; items: PlanItem[] };
type PlanData = { groups: PlanGroup[] };

const router = Router();
router.use(authMiddleware);

const PLAN_ID = 'default';

const DEFAULT_PLAN: PlanData = {
  groups: [
    {
      id: 'foundation',
      title: '底层目标',
      items: [
        { id: 'health', title: '身体健康', details: ['到80岁仍能跑能跳'] },
        { id: 'family', title: '家庭和睦', details: ['有温柔体贴的爱人', '有可爱聪明的孩子'] },
        { id: 'finance', title: '财务自由', details: ['资产3亿'] },
      ],
    },
    {
      id: 'middle',
      title: '中层目标',
      items: [
        { id: 'product', title: '做一款影响世界的产品', details: [] },
        { id: 'thought', title: '形成一种影响后世的思想', details: [] },
      ],
    },
    {
      id: 'upper',
      title: '上层目标',
      items: [
        { id: 'universe', title: '探索宇宙大小之谜', details: [] },
        { id: 'life-death', title: '探索生死之谜', details: [] },
      ],
    },
  ],
};

function normalizePlan(input: any): PlanData {
  const groups = Array.isArray(input?.groups) ? input.groups : [];
  return {
    groups: groups.slice(0, 12).map((g: any, gi: number) => ({
      id: typeof g?.id === 'string' && g.id.trim() ? g.id.trim().slice(0, 64) : `group-${gi + 1}`,
      title: String(g?.title ?? '').trim().slice(0, 40),
      items: (Array.isArray(g?.items) ? g.items : []).slice(0, 12).map((it: any, ii: number) => ({
        id:
          typeof it?.id === 'string' && it.id.trim()
            ? it.id.trim().slice(0, 64)
            : `item-${gi + 1}-${ii + 1}`,
        title: String(it?.title ?? '').trim().slice(0, 80),
        details: (Array.isArray(it?.details) ? it.details : [])
          .slice(0, 8)
          .map((d: any) => String(d ?? '').trim().slice(0, 120))
          .filter(Boolean),
      })),
    })),
  };
}

router.get('/', async (_req, res) => {
  const row = await prisma.longTermPlan.findUnique({ where: { id: PLAN_ID } });
  if (!row) return res.json(DEFAULT_PLAN);
  try {
    return res.json(normalizePlan(JSON.parse(row.data)));
  } catch {
    return res.json(DEFAULT_PLAN);
  }
});

router.put('/', async (req, res) => {
  const data = normalizePlan(req.body);
  await prisma.longTermPlan.upsert({
    where: { id: PLAN_ID },
    create: { id: PLAN_ID, data: JSON.stringify(data) },
    update: { data: JSON.stringify(data) },
  });
  res.json(data);
});

export default router;
