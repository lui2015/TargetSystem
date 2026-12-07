import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../prisma';
import { signToken, authMiddleware, AuthRequest } from '../auth';

const router = Router();

const registerSchema = z.object({
  username: z.string().min(2).max(32).regex(/^[a-zA-Z0-9_\u4e00-\u9fff]+$/, '用户名只能包含字母、数字、下划线或中文'),
  password: z.string().min(6).max(64),
  name: z.string().min(1).max(32),
});

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { username, password, name } = parsed.data;

  const exists = await prisma.user.findUnique({ where: { username } });
  if (exists) return res.status(409).json({ error: '用户名已被注册' });

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { username, passwordHash, name },
    select: { id: true, username: true, name: true, createdAt: true },
  });
  const token = signToken(user.id);
  res.json({ token, user });
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string(),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { username, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) return res.status(401).json({ error: '用户名或密码错误' });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: '用户名或密码错误' });

  const token = signToken(user.id);
  res.json({
    token,
    user: { id: user.id, username: user.username, name: user.name, createdAt: user.createdAt },
  });
});

router.get('/me', authMiddleware, async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { id: true, username: true, name: true, createdAt: true },
  });
  res.json(user);
});

export default router;
