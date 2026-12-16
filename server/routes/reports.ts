import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

router.get("/", (req, res) => {
  const { student_id, report_type } = req.query as {
    student_id?: string;
    report_type?: string;
  };
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user?.role === "parent") {
    if (!req.user.student_id) {
      res.json({ reports: [] });
      return;
    }
    conditions.push("r.student_id = ?");
    params.push(req.user.student_id);
  } else if (student_id && student_id !== "all") {
    conditions.push("r.student_id = ?");
    params.push(Number(student_id));
  }

  if (report_type && report_type !== "all") {
    conditions.push("r.report_type = ?");
    params.push(report_type);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT r.*, s.nis, s.name as student_name, s.parent_name,
        cl.name as class_name, co.name as coach_name
       FROM student_reports r
       JOIN students s ON s.id = r.student_id
       JOIN classes cl ON cl.id = r.class_id
       LEFT JOIN coaches co ON co.id = r.coach_id
       ${where}
       ORDER BY r.test_date DESC, r.id DESC`
    )
    .all(...params);

  res.json({ reports: rows });
});

router.post("/", requireRole("admin", "coach"), (req, res) => {
  const {
    student_id,
    report_type,
    period,
    test_date,
    current_level,
    target_level,
    score_breathing,
    score_kick,
    score_stroke,
    score_endurance,
    score_discipline,
    result,
    coach_notes,
  } = req.body as {
    student_id?: number;
    report_type?: "kenaikan_level" | "perpindahan_prestasi";
    period?: string;
    test_date?: string;
    current_level?: string;
    target_level?: string;
    score_breathing?: number;
    score_kick?: number;
    score_stroke?: number;
    score_endurance?: number;
    score_discipline?: number;
    result?: "lulus" | "belum_lulus" | "rekomendasi_prestasi";
    coach_notes?: string;
  };

  if (!student_id || !period?.trim() || !test_date?.trim()) {
    res.status(400).json({
      error: "Siswa, periode pembelajaran, dan tanggal tes wajib diisi.",
    });
    return;
  }

  const db = getDb();
  const stu = db
    .prepare("SELECT id, class_id, level_name FROM students WHERE id = ?")
    .get(Number(student_id)) as
    | { id: number; class_id: number; level_name: string }
    | undefined;
  if (!stu) {
    res.status(404).json({ error: "Siswa tidak ditemukan." });
    return;
  }

  const validType =
    report_type === "perpindahan_prestasi"
      ? "perpindahan_prestasi"
      : "kenaikan_level";
  const validResult =
    result === "belum_lulus" || result === "rekomendasi_prestasi"
      ? result
      : "lulus";

  const clamp = (n: unknown) =>
    Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  const info = db
    .prepare(
      `INSERT INTO student_reports
       (student_id, class_id, coach_id, report_type, period, test_date,
        current_level, target_level, score_breathing, score_kick, score_stroke,
        score_endurance, score_discipline, result, coach_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      stu.id,
      stu.class_id,
      req.user?.coach_id ?? null,
      validType,
      period.trim(),
      test_date.trim(),
      (current_level || stu.level_name || "").trim(),
      (target_level || "").trim(),
      clamp(score_breathing),
      clamp(score_kick),
      clamp(score_stroke),
      clamp(score_endurance),
      clamp(score_discipline),
      validResult,
      (coach_notes || "").trim()
    );

  const created = db
    .prepare(
      `SELECT r.*, s.nis, s.name as student_name, s.parent_name,
        cl.name as class_name, co.name as coach_name
       FROM student_reports r
       JOIN students s ON s.id = r.student_id
       JOIN classes cl ON cl.id = r.class_id
       LEFT JOIN coaches co ON co.id = r.coach_id
       WHERE r.id = ?`
    )
    .get(Number(info.lastInsertRowid));

  res.status(201).json({ report: created });
});

router.delete("/:id", requireRole("admin", "coach"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db.prepare("DELETE FROM student_reports WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Rapor tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

export default router;
