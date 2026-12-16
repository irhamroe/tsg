import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

router.get("/", (req, res) => {
  const { class_id, category } = req.query as {
    class_id?: string;
    category?: string;
  };
  const db = getDb();
  const conditions = ["sc.active = 1"];
  const params: Array<string | number> = [];

  if (class_id && class_id !== "all") {
    conditions.push("sc.class_id = ?");
    params.push(Number(class_id));
  }
  if (category && category !== "all") {
    conditions.push("cl.category = ?");
    params.push(category);
  }
  // If parent, only show schedules for their child's class
  if (req.user?.role === "parent" && req.user.student_id) {
    conditions.push(
      "sc.class_id = (SELECT class_id FROM students WHERE id = ?)"
    );
    params.push(req.user.student_id);
  }

  const rows = db
    .prepare(
      `SELECT sc.*, cl.name as class_name, cl.category as class_category,
        cl.sessions_per_week, co.name as coach_name
       FROM schedules sc
       JOIN classes cl ON cl.id = sc.class_id
       LEFT JOIN coaches co ON co.id = sc.coach_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY
         CASE sc.day_of_week
           WHEN 'Senin' THEN 1 WHEN 'Selasa' THEN 2 WHEN 'Rabu' THEN 3
           WHEN 'Kamis' THEN 4 WHEN 'Jumat' THEN 5 WHEN 'Sabtu' THEN 6 ELSE 7
         END, sc.start_time ASC`
    )
    .all(...params);

  res.json({ schedules: rows });
});

router.post("/", requireRole("admin"), (req, res) => {
  const { class_id, coach_id, day_of_week, start_time, end_time, location, notes } =
    req.body as {
      class_id?: number;
      coach_id?: number | null;
      day_of_week?: string;
      start_time?: string;
      end_time?: string;
      location?: string;
      notes?: string;
    };

  if (!class_id || !day_of_week?.trim() || !start_time?.trim() || !end_time?.trim()) {
    res.status(400).json({
      error: "Kelas, hari, jam mulai, dan jam selesai wajib diisi.",
    });
    return;
  }

  const db = getDb();
  const info = db
    .prepare(
      `INSERT INTO schedules (class_id, coach_id, day_of_week, start_time, end_time, location, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(class_id),
      coach_id ? Number(coach_id) : null,
      day_of_week.trim(),
      start_time.trim(),
      end_time.trim(),
      (location || "Kolam Renang Tirta Sani").trim(),
      (notes || "").trim()
    );

  const created = db
    .prepare(
      `SELECT sc.*, cl.name as class_name, cl.category as class_category, co.name as coach_name
       FROM schedules sc
       JOIN classes cl ON cl.id = sc.class_id
       LEFT JOIN coaches co ON co.id = sc.coach_id
       WHERE sc.id = ?`
    )
    .get(Number(info.lastInsertRowid));
  res.status(201).json({ schedule: created });
});

router.put("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const { class_id, coach_id, day_of_week, start_time, end_time, location, notes } =
    req.body as {
      class_id?: number;
      coach_id?: number | null;
      day_of_week?: string;
      start_time?: string;
      end_time?: string;
      location?: string;
      notes?: string;
    };

  const db = getDb();
  const existing = db.prepare("SELECT id FROM schedules WHERE id = ?").get(id);
  if (!existing) {
    res.status(404).json({ error: "Jadwal tidak ditemukan." });
    return;
  }

  db.prepare(
    `UPDATE schedules
     SET class_id = ?, coach_id = ?, day_of_week = ?, start_time = ?, end_time = ?, location = ?, notes = ?
     WHERE id = ?`
  ).run(
    Number(class_id),
    coach_id ? Number(coach_id) : null,
    (day_of_week || "").trim(),
    (start_time || "").trim(),
    (end_time || "").trim(),
    (location || "Kolam Renang Tirta Sani").trim(),
    (notes || "").trim(),
    id
  );

  const updated = db
    .prepare(
      `SELECT sc.*, cl.name as class_name, cl.category as class_category, co.name as coach_name
       FROM schedules sc
       JOIN classes cl ON cl.id = sc.class_id
       LEFT JOIN coaches co ON co.id = sc.coach_id
       WHERE sc.id = ?`
    )
    .get(id);
  res.json({ schedule: updated });
});

router.delete("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db.prepare("DELETE FROM schedules WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Jadwal tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

export default router;
