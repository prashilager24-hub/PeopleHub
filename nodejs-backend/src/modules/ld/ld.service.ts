import { pool } from '../../config/db';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';

// ── Helpers ───────────────────────────────────────────────────────────────────
const q = pool.query.bind(pool);

// ── Modules ───────────────────────────────────────────────────────────────────
export async function listModules(filters: { status?: string; categoryId?: number }) {
  let sql = `
    SELECT m.id, m.title, m.description, m.duration_hours, m.status,
           m.created_at, m.updated_at,
           c.name AS category, s.name AS subcategory,
           u.UserName AS created_by_name,
           COUNT(DISTINCT mat.id) AS material_count,
           COUNT(DISTINCT tm.trainee_id) AS trainee_count
    FROM LdModules m
    LEFT JOIN LdCategories c ON c.id = m.category_id
    LEFT JOIN LdSubCategories s ON s.id = m.subcategory_id
    LEFT JOIN Users u ON u.UserID = m.created_by
    LEFT JOIN LdMaterials mat ON mat.module_id = m.id
    LEFT JOIN LdTraineeModules tm ON tm.module_id = m.id
    WHERE 1=1`;
  const params: unknown[] = [];
  if (filters.status) { sql += ' AND m.status = ?'; params.push(filters.status); }
  if (filters.categoryId) { sql += ' AND m.category_id = ?'; params.push(filters.categoryId); }
  sql += ' GROUP BY m.id ORDER BY m.created_at DESC';
  const [rows] = await q<RowDataPacket[]>(sql, params);
  return rows;
}

export async function getModule(id: number) {
  const [[mod]] = await q<RowDataPacket[]>(`
    SELECT m.*, c.name AS category, s.name AS subcategory, u.UserName AS created_by_name
    FROM LdModules m
    LEFT JOIN LdCategories c ON c.id = m.category_id
    LEFT JOIN LdSubCategories s ON s.id = m.subcategory_id
    LEFT JOIN Users u ON u.UserID = m.created_by
    WHERE m.id = ?`, [id]);
  if (!mod) return null;

  const [materials] = await q<RowDataPacket[]>(
    'SELECT * FROM LdMaterials WHERE module_id = ? ORDER BY created_at', [id]);
  const [trainees] = await q<RowDataPacket[]>(`
    SELECT tm.*, t.user_id, u.UserName AS employee_name, u.Designation,
           tm.status AS module_status
    FROM LdTraineeModules tm
    JOIN LdTrainees t ON t.id = tm.trainee_id
    JOIN Users u ON u.UserID = t.user_id
    WHERE tm.module_id = ?`, [id]);

  return { ...mod, materials, trainees };
}

export async function createModule(data: {
  title: string; categoryId?: number; subcategoryId?: number;
  description?: string; durationHours?: number; status?: string; createdBy: number;
}) {
  const [r] = await q<ResultSetHeader>(`
    INSERT INTO LdModules (title, category_id, subcategory_id, description, duration_hours, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [data.title, data.categoryId ?? null, data.subcategoryId ?? null,
     data.description ?? null, data.durationHours ?? null, data.status ?? 'Draft', data.createdBy]);
  return r.insertId;
}

export async function updateModule(id: number, data: Partial<{
  title: string; categoryId: number; subcategoryId: number;
  description: string; durationHours: number; status: string;
}>) {
  const cols: string[] = [];
  const params: unknown[] = [];
  if (data.title !== undefined) { cols.push('title = ?'); params.push(data.title); }
  if (data.categoryId !== undefined) { cols.push('category_id = ?'); params.push(data.categoryId); }
  if (data.subcategoryId !== undefined) { cols.push('subcategory_id = ?'); params.push(data.subcategoryId); }
  if (data.description !== undefined) { cols.push('description = ?'); params.push(data.description); }
  if (data.durationHours !== undefined) { cols.push('duration_hours = ?'); params.push(data.durationHours); }
  if (data.status !== undefined) { cols.push('status = ?'); params.push(data.status); }
  if (!cols.length) return;
  params.push(id);
  await q(`UPDATE LdModules SET ${cols.join(', ')} WHERE id = ?`, params);
}

export async function deleteModule(id: number) {
  await q('DELETE FROM LdModules WHERE id = ?', [id]);
}

// ── Materials ─────────────────────────────────────────────────────────────────
export async function addMaterial(data: {
  moduleId: number; type: string; fileName: string; fileUrl?: string;
  storagePath?: string; uploadedBy: number;
}) {
  const [r] = await q<ResultSetHeader>(`
    INSERT INTO LdMaterials (module_id, type, file_name, file_url, storage_path, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)`,
    [data.moduleId, data.type, data.fileName, data.fileUrl ?? null, data.storagePath ?? null, data.uploadedBy]);
  return r.insertId;
}

export async function deleteMaterial(id: number) {
  await q('DELETE FROM LdMaterials WHERE id = ?', [id]);
}

// ── Trainees ──────────────────────────────────────────────────────────────────
export async function listTrainees(filters: { status?: string; trainerId?: number }) {
  let sql = `
    SELECT t.id, t.user_id, t.joining_date, t.department, t.status,
           t.trainer_user_id, t.rm_user_id, t.assigned_at,
           u.UserName AS employee_name, u.Designation,
           tr.UserName AS trainer_name,
           rm.UserName AS rm_name,
           DATEDIFF(CURDATE(), t.joining_date) AS days_since_joining,
           COUNT(DISTINCT fb.id) AS feedback_count,
           MAX(CASE WHEN fb.is_at_risk = 1 THEN 1 ELSE 0 END) AS is_at_risk,
           conf.status AS confirmation_status
    FROM LdTrainees t
    JOIN Users u ON u.UserID = t.user_id
    LEFT JOIN Users tr ON tr.UserID = t.trainer_user_id
    LEFT JOIN Users rm ON rm.UserID = t.rm_user_id
    LEFT JOIN LdFeedback fb ON fb.trainee_id = t.id
    LEFT JOIN LdConfirmation conf ON conf.trainee_id = t.id
    WHERE 1=1`;
  const params: unknown[] = [];
  if (filters.status) { sql += ' AND t.status = ?'; params.push(filters.status); }
  if (filters.trainerId) { sql += ' AND t.trainer_user_id = ?'; params.push(filters.trainerId); }
  sql += ' GROUP BY t.id ORDER BY t.joining_date DESC';
  const [rows] = await q<RowDataPacket[]>(sql, params);
  return rows;
}

export async function getTrainee(id: number) {
  const [[trainee]] = await q<RowDataPacket[]>(`
    SELECT t.*, u.UserName AS employee_name, u.Designation, u.UserEmail AS email,
           tr.UserName AS trainer_name, rm.UserName AS rm_name,
           DATEDIFF(CURDATE(), t.joining_date) AS days_since_joining
    FROM LdTrainees t
    JOIN Users u ON u.UserID = t.user_id
    LEFT JOIN Users tr ON tr.UserID = t.trainer_user_id
    LEFT JOIN Users rm ON rm.UserID = t.rm_user_id
    WHERE t.id = ?`, [id]);
  if (!trainee) return null;

  const [feedback] = await q<RowDataPacket[]>(
    'SELECT * FROM LdFeedback WHERE trainee_id = ? ORDER BY milestone', [id]);
  const [confirmation] = await q<RowDataPacket[]>(
    'SELECT * FROM LdConfirmation WHERE trainee_id = ?', [id]);

  return { ...trainee, feedback, confirmation: confirmation[0] ?? null };
}

export async function createTrainee(data: {
  userId: number; trainerUserId?: number; rmUserId?: number;
  joiningDate: string; department?: string; assignedBy: number;
}) {
  const [r] = await q<ResultSetHeader>(`
    INSERT INTO LdTrainees (user_id, trainer_user_id, rm_user_id, joining_date, department, assigned_by)
    VALUES (?, ?, ?, ?, ?, ?)`,
    [data.userId, data.trainerUserId ?? null, data.rmUserId ?? null,
     data.joiningDate, data.department ?? null, data.assignedBy]);
  // auto-create confirmation record
  await q('INSERT INTO LdConfirmation (trainee_id) VALUES (?)', [r.insertId]);
  return r.insertId;
}

export async function updateTrainee(id: number, data: Partial<{
  trainerUserId: number; rmUserId: number; status: string; department: string;
}>) {
  const cols: string[] = [];
  const params: unknown[] = [];
  if (data.trainerUserId !== undefined) { cols.push('trainer_user_id = ?'); params.push(data.trainerUserId); }
  if (data.rmUserId !== undefined) { cols.push('rm_user_id = ?'); params.push(data.rmUserId); }
  if (data.status !== undefined) { cols.push('status = ?'); params.push(data.status); }
  if (data.department !== undefined) { cols.push('department = ?'); params.push(data.department); }
  if (!cols.length) return;
  params.push(id);
  await q(`UPDATE LdTrainees SET ${cols.join(', ')} WHERE id = ?`, params);
}

export async function assignModulesToTrainee(traineeId: number, moduleIds: number[]) {
  if (!moduleIds.length) return;
  const values = moduleIds.map(() => '(?, ?)').join(', ');
  const params = moduleIds.flatMap((mid) => [traineeId, mid]);
  await q(`INSERT IGNORE INTO LdTraineeModules (trainee_id, module_id) VALUES ${values}`, params);
}

// ── Feedback ──────────────────────────────────────────────────────────────────
export async function listFeedback(filters: { traineeId?: number; milestone?: string; type?: string }) {
  let sql = `
    SELECT fb.*, u.UserName AS submitted_by_name,
           t.user_id, emp.UserName AS employee_name
    FROM LdFeedback fb
    LEFT JOIN Users u ON u.UserID = fb.submitted_by
    JOIN LdTrainees t ON t.id = fb.trainee_id
    JOIN Users emp ON emp.UserID = t.user_id
    WHERE 1=1`;
  const params: unknown[] = [];
  if (filters.traineeId) { sql += ' AND fb.trainee_id = ?'; params.push(filters.traineeId); }
  if (filters.milestone) { sql += ' AND fb.milestone = ?'; params.push(filters.milestone); }
  if (filters.type) { sql += ' AND fb.type = ?'; params.push(filters.type); }
  sql += ' ORDER BY fb.trainee_id, fb.milestone';
  const [rows] = await q<RowDataPacket[]>(sql, params);
  return rows;
}

export async function upsertFeedback(data: {
  traineeId: number; milestone: string; type: string; submittedBy: number;
  techSkill?: number; learningPace?: number; attitude?: number; attendance?: number; communication?: number;
  trainerSupport?: number; managerAccessibility?: number; managerExpectations?: number;
  strengths?: string; areasToImprove?: string; roleClear?: string; recommendation?: string;
}) {
  const isAtRisk = data.recommendation === 'At risk' ? 1 : 0;
  await q(`
    INSERT INTO LdFeedback
      (trainee_id, milestone, type, submitted_by,
       tech_skill, learning_pace, attitude, attendance, communication,
       trainer_support, manager_accessibility, manager_expectations,
       strengths, areas_to_improve, role_clear, recommendation, is_at_risk, submitted_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    ON DUPLICATE KEY UPDATE
      submitted_by = VALUES(submitted_by),
      tech_skill = VALUES(tech_skill), learning_pace = VALUES(learning_pace),
      attitude = VALUES(attitude), attendance = VALUES(attendance), communication = VALUES(communication),
      trainer_support = VALUES(trainer_support), manager_accessibility = VALUES(manager_accessibility),
      manager_expectations = VALUES(manager_expectations),
      strengths = VALUES(strengths), areas_to_improve = VALUES(areas_to_improve),
      role_clear = VALUES(role_clear), recommendation = VALUES(recommendation),
      is_at_risk = VALUES(is_at_risk), submitted_at = NOW()`,
    [data.traineeId, data.milestone, data.type, data.submittedBy,
     data.techSkill ?? null, data.learningPace ?? null, data.attitude ?? null,
     data.attendance ?? null, data.communication ?? null,
     data.trainerSupport ?? null, data.managerAccessibility ?? null, data.managerExpectations ?? null,
     data.strengths ?? null, data.areasToImprove ?? null, data.roleClear ?? null,
     data.recommendation ?? null, isAtRisk]);
}

// ── Confirmation Report ───────────────────────────────────────────────────────
export async function listConfirmations() {
  const [rows] = await q<RowDataPacket[]>(`
    SELECT c.*, t.joining_date, t.department,
           emp.UserName AS employee_name, emp.Designation,
           tr.UserName AS trainer_name, rm.UserName AS rm_name,
           rmd.UserName AS rm_decided_by_name, hrd.UserName AS hr_decided_by_name,
           DATEDIFF(CURDATE(), t.joining_date) AS days_since_joining,
           (SELECT GROUP_CONCAT(fb.milestone ORDER BY fb.milestone SEPARATOR ',')
            FROM LdFeedback fb WHERE fb.trainee_id = t.id AND fb.type = 'trainer'
           ) AS completed_milestones,
           (SELECT MAX(fb.is_at_risk) FROM LdFeedback fb WHERE fb.trainee_id = t.id) AS is_at_risk
    FROM LdConfirmation c
    JOIN LdTrainees t ON t.id = c.trainee_id
    JOIN Users emp ON emp.UserID = t.user_id
    LEFT JOIN Users tr ON tr.UserID = t.trainer_user_id
    LEFT JOIN Users rm ON rm.UserID = t.rm_user_id
    LEFT JOIN Users rmd ON rmd.UserID = c.rm_decided_by
    LEFT JOIN Users hrd ON hrd.UserID = c.hr_decided_by
    ORDER BY t.joining_date DESC`);
  return rows;
}

export async function saveRmDecision(traineeId: number, data: {
  decision: string; notes?: string; decidedBy: number;
}) {
  const newStatus = data.decision === 'PIP' ? 'PIP'
    : data.decision === 'Extend' ? 'Extended' : 'RM Done';
  await q(`
    UPDATE LdConfirmation SET
      rm_decision = ?, rm_notes = ?, rm_decided_by = ?, rm_decided_at = NOW(), status = ?
    WHERE trainee_id = ?`,
    [data.decision, data.notes ?? null, data.decidedBy, newStatus, traineeId]);
}

export async function saveHrDecision(traineeId: number, data: {
  decision: string; notes?: string; decidedBy: number;
}) {
  const newStatus = data.decision === 'PIP' ? 'PIP'
    : data.decision === 'Extend' ? 'Extended' : 'Confirmed';
  await q(`
    UPDATE LdConfirmation SET
      hr_decision = ?, hr_notes = ?, hr_decided_by = ?, hr_decided_at = NOW(), status = ?
    WHERE trainee_id = ?`,
    [data.decision, data.notes ?? null, data.decidedBy, newStatus, traineeId]);
}

// ── Settings — categories ─────────────────────────────────────────────────────
export async function listCategories() {
  const [cats] = await q<RowDataPacket[]>('SELECT * FROM LdCategories ORDER BY name');
  const [subs] = await q<RowDataPacket[]>('SELECT * FROM LdSubCategories ORDER BY name');
  return cats.map((c) => ({
    ...c,
    subcategories: subs.filter((s) => s.category_id === c.id),
  }));
}

export async function createCategory(name: string) {
  const [r] = await q<ResultSetHeader>('INSERT INTO LdCategories (name) VALUES (?)', [name]);
  return r.insertId;
}

export async function deleteCategory(id: number) {
  await q('DELETE FROM LdCategories WHERE id = ?', [id]);
}

export async function createSubCategory(categoryId: number, name: string) {
  const [r] = await q<ResultSetHeader>(
    'INSERT INTO LdSubCategories (category_id, name) VALUES (?, ?)', [categoryId, name]);
  return r.insertId;
}

export async function deleteSubCategory(id: number) {
  await q('DELETE FROM LdSubCategories WHERE id = ?', [id]);
}

// ── Settings — templates ──────────────────────────────────────────────────────
export async function listTemplates() {
  const [rows] = await q<RowDataPacket[]>('SELECT * FROM LdTemplates ORDER BY name');
  return rows.map((r) => ({ ...r, questions: typeof r.questions === 'string' ? JSON.parse(r.questions) : r.questions }));
}

export async function upsertTemplate(data: {
  id?: number; name: string; appliesTo?: string; questions: unknown[];
}) {
  if (data.id) {
    await q('UPDATE LdTemplates SET name = ?, applies_to = ?, questions = ? WHERE id = ?',
      [data.name, data.appliesTo ?? null, JSON.stringify(data.questions), data.id]);
    return data.id;
  }
  const [r] = await q<ResultSetHeader>(
    'INSERT INTO LdTemplates (name, applies_to, questions) VALUES (?, ?, ?)',
    [data.name, data.appliesTo ?? null, JSON.stringify(data.questions)]);
  return r.insertId;
}

export async function deleteTemplate(id: number) {
  await q('DELETE FROM LdTemplates WHERE id = ?', [id]);
}

// ── Settings — schedule rules ─────────────────────────────────────────────────
export async function listScheduleRules() {
  const [rows] = await q<RowDataPacket[]>('SELECT * FROM LdScheduleRules ORDER BY trigger_day');
  return rows;
}

export async function updateScheduleRule(id: number, triggerDay: number) {
  await q('UPDATE LdScheduleRules SET trigger_day = ? WHERE id = ?', [triggerDay, id]);
}

// ── Settings — escalation rules ───────────────────────────────────────────────
export async function listEscalationRules() {
  const [rows] = await q<RowDataPacket[]>('SELECT * FROM LdEscalationRules ORDER BY event, overdue_days');
  return rows;
}

export async function upsertEscalationRule(data: {
  id?: number; event: string; overdueDays: number; notifyRole: string; enabled: boolean;
}) {
  if (data.id) {
    await q('UPDATE LdEscalationRules SET event = ?, overdue_days = ?, notify_role = ?, enabled = ? WHERE id = ?',
      [data.event, data.overdueDays, data.notifyRole, data.enabled ? 1 : 0, data.id]);
    return data.id;
  }
  const [r] = await q<ResultSetHeader>(
    'INSERT INTO LdEscalationRules (event, overdue_days, notify_role, enabled) VALUES (?, ?, ?, ?)',
    [data.event, data.overdueDays, data.notifyRole, data.enabled ? 1 : 0]);
  return r.insertId;
}

export async function deleteEscalationRule(id: number) {
  await q('DELETE FROM LdEscalationRules WHERE id = ?', [id]);
}

export async function toggleEscalationRule(id: number, enabled: boolean) {
  await q('UPDATE LdEscalationRules SET enabled = ? WHERE id = ?', [enabled ? 1 : 0, id]);
}
