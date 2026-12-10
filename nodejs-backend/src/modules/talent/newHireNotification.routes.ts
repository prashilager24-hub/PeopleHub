import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../../config/db';
import type mysql from 'mysql2/promise';

const router = Router();

const CreateSchema = z.object({
  hire: z.string().trim().min(1).max(200),
  role: z.string().trim().min(1).max(200),
  doj: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  teams: z.enum(['IT + Admin + Finance + Team', 'IT only', 'Admin only', 'Team only']),
});

router.get('/', async (_req: Request, res: Response) => {
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    'SELECT * FROM NewHireNotifications ORDER BY created_at DESC LIMIT 100'
  );
  const data = (rows as mysql.RowDataPacket[]).map((r) => ({
    id: `NH-${r.id}`,
    hire: r.hire_name,
    role: r.role,
    doj: r.doj,
    teams: r.teams,
    status: r.status,
    createdBy: r.created_by,
    createdAt: r.created_at,
  }));
  res.json({ success: true, data, total: data.length });
});

router.post('/', async (req: Request, res: Response) => {
  const parsed = CreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, errors: parsed.error.flatten() });
    return;
  }
  const actor = (req as any).user?.username ?? 'Admin';
  try {
    const [result] = await pool.query<mysql.ResultSetHeader>(
      `INSERT INTO NewHireNotifications (hire_name, role, doj, teams, status, created_by)
       VALUES (?, ?, ?, ?, 'Delivered', ?)`,
      [parsed.data.hire, parsed.data.role, parsed.data.doj, parsed.data.teams, actor]
    );
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT * FROM NewHireNotifications WHERE id = ?', [result.insertId]
    );
    const r = (rows as mysql.RowDataPacket[])[0];
    res.status(201).json({
      success: true,
      data: {
        id: `NH-${r.id}`,
        hire: r.hire_name,
        role: r.role,
        doj: r.doj,
        teams: r.teams,
        status: r.status,
        createdBy: r.created_by,
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    console.error('[new-hire-notification] DB error:', (err as Error).message);
    res.status(500).json({ success: false, message: 'Failed to save notification.' });
  }
});

export { router as newHireNotificationRouter };
