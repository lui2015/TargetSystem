import { Router, NextFunction } from 'express';
import * as XLSX from 'xlsx';
import { prisma } from '../prisma';
import { authMiddleware, AuthRequest } from '../auth';

const router = Router();

function fmt(value: Date | string | null | undefined): string {
  if (!value) return '';
  return value instanceof Date ? value.toISOString() : value;
}

function addSheet(
  workbook: XLSX.WorkBook,
  name: string,
  rows: Record<string, unknown>[],
  widths: number[]
) {
  const sheet = XLSX.utils.json_to_sheet(rows, { cellDates: true });
  sheet['!cols'] = widths.map(wch => ({ wch }));
  XLSX.utils.book_append_sheet(workbook, sheet, name);
}

router.get('/excel', authMiddleware, async (req: AuthRequest, res, next: NextFunction) => {
  try {
    const userId = req.userId!;
    const [objectives, keyResults, habits, checkIns, tasks, reviews] = await Promise.all([
      prisma.objective.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      prisma.keyResult.findMany({
        where: { objective: { userId } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.habit.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      prisma.checkIn.findMany({ where: { userId }, orderBy: { checkDate: 'desc' } }),
      prisma.task.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      prisma.review.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    ]);

    const workbook = XLSX.utils.book_new();
    addSheet(
      workbook,
      '说明',
      [
        { 项目: '导出时间', 内容: new Date().toLocaleString('zh-CN', { hour12: false }) },
        { 项目: '目标数', 内容: objectives.length },
        { 项目: '关键结果数', 内容: keyResults.length },
        { 项目: '习惯数', 内容: habits.length },
        { 项目: '打卡记录数', 内容: checkIns.length },
        { 项目: '任务数', 内容: tasks.length },
        { 项目: '复盘数', 内容: reviews.length },
      ],
      [18, 32]
    );

    addSheet(
      workbook,
      '目标',
      objectives.map(o => ({
        ID: o.id,
        标题: o.title,
        分类: o.category,
        周期: o.cycle,
        开始日期: fmt(o.startDate),
        结束日期: fmt(o.endDate),
        状态: o.status,
        愿望: o.wish ?? '',
        结果: o.outcome ?? '',
        障碍: o.obstacle ?? '',
        计划: o.plan ?? '',
        创建时间: fmt(o.createdAt),
      })),
      [24, 30, 12, 10, 22, 22, 12, 30, 30, 30, 30, 22]
    );

    addSheet(
      workbook,
      '关键结果',
      keyResults.map(k => ({
        ID: k.id,
        目标ID: k.objectiveId,
        标题: k.title,
        指标: k.metric,
        起始值: k.startValue,
        目标值: k.targetValue,
        当前值: k.currentValue,
        截止日期: fmt(k.dueDate),
        创建时间: fmt(k.createdAt),
      })),
      [24, 24, 30, 12, 10, 10, 10, 22, 22]
    );

    addSheet(
      workbook,
      '习惯',
      habits.map(h => ({
        ID: h.id,
        名称: h.name,
        图标: h.icon,
        颜色: h.color,
        关联目标ID: h.objectiveId ?? '',
        频率类型: h.frequencyType,
        频率值: h.frequencyValue,
        类型: h.type,
        目标值: h.targetValue,
        单位: h.unit,
        难度: h.difficulty,
        提醒时间: h.reminderTime ?? '',
        习惯堆叠: h.stackAfter ?? '',
        奖励: h.reward ?? '',
        归档时间: fmt(h.archivedAt),
        创建时间: fmt(h.createdAt),
      })),
      [24, 24, 8, 12, 24, 14, 14, 10, 10, 10, 10, 12, 24, 24, 22, 22]
    );

    addSheet(
      workbook,
      '打卡',
      checkIns.map(c => ({
        ID: c.id,
        习惯ID: c.habitId,
        日期: c.checkDate,
        数值: c.value,
        心情: c.mood ?? '',
        备注: c.note ?? '',
        是否补卡: c.isMakeUp ? '是' : '否',
        创建时间: fmt(c.createdAt),
      })),
      [24, 24, 14, 10, 12, 40, 10, 22]
    );

    addSheet(
      workbook,
      '任务',
      tasks.map(t => ({
        ID: t.id,
        标题: t.title,
        是否完成: t.done ? '是' : '否',
        截止日期: t.dueDate ?? '',
        关键结果ID: t.keyResultId ?? '',
        创建时间: fmt(t.createdAt),
      })),
      [24, 40, 10, 14, 24, 22]
    );

    addSheet(
      workbook,
      '复盘',
      reviews.map(r => ({
        ID: r.id,
        类型: r.type,
        周期: r.periodKey,
        保持: r.keep ?? '',
        问题: r.problem ?? '',
        下一步: r.tryNext ?? '',
        总结: r.summary ?? '',
        创建时间: fmt(r.createdAt),
      })),
      [24, 12, 16, 40, 40, 40, 60, 22]
    );

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const filename = `targetsystem-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

export default router;
