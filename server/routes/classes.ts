import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

router.get("/", (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.active = 1) as active_students_count
       FROM classes c
       ORDER BY c.monthly_fee ASC, c.name ASC`
    )
    .all();
  res.json({ classes: rows });
});

router.post("/", requireRole("admin"), (req, res) => {
  const {
    name,
    category,
    description,
    schedule_info,
    sessions_per_week,
    monthly_fee,
    leave_fee,
  } = req.body as {
    name?: string;
    category?: string;
    description?: string;
    schedule_info?: string;
    sessions_per_week?: number;
    monthly_fee?: number;
    leave_fee?: number;
  };

  if (!name?.trim()) {
    res.status(400).json({ error: "Nama kelas wajib diisi." });
    return;
  }
  const fee = Number(monthly_fee);
  const lFee = Number(leave_fee ?? 50000);
  if (!Number.isFinite(fee) || fee < 0 || !Number.isFinite(lFee) || lFee < 0) {
    res.status(400).json({ error: "Tarif SPP dan charge cuti tidak valid." });
    return;
  }

  const db = getDb();
  try {
    const result = db
      .prepare(
        `INSERT INTO classes (name, category, description, schedule_info, sessions_per_week, monthly_fee, leave_fee)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name.trim(),
        (category || "pemula").trim().toLowerCase(),
        (description || "").trim(),
        (schedule_info || "").trim(),
        Math.max(1, Math.round(Number(sessions_per_week) || 3)),
        Math.round(fee),
        Math.round(lFee)
      );
    const created = db
      .prepare("SELECT * FROM classes WHERE id = ?")
      .get(Number(result.lastInsertRowid));
    res.status(201).json({ class: created });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({ error: "Nama kelas sudah ada." });
      return;
    }
    throw err;
  }
});

router.put("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const {
    name,
    category,
    description,
    schedule_info,
    sessions_per_week,
    monthly_fee,
    leave_fee,
    active,
  } = req.body as {
    name?: string;
    category?: string;
    description?: string;
    schedule_info?: string;
    sessions_per_week?: number;
    monthly_fee?: number;
    leave_fee?: number;
    active?: boolean | number;
  };

  if (!name?.trim()) {
    res.status(400).json({ error: "Nama kelas wajib diisi." });
    return;
  }
  const fee = Number(monthly_fee);
  const lFee = Number(leave_fee ?? 50000);
  if (!Number.isFinite(fee) || fee < 0 || !Number.isFinite(lFee) || lFee < 0) {
    res.status(400).json({ error: "Tarif SPP dan charge cuti tidak valid." });
    return;
  }

  const db = getDb();
  const existing = db.prepare("SELECT id FROM classes WHERE id = ?").get(id);
  if (!existing) {
    res.status(404).json({ error: "Kelas tidak ditemukan." });
    return;
  }

  try {
    db.prepare(
      `UPDATE classes
       SET name = ?, category = ?, description = ?, schedule_info = ?,
           sessions_per_week = ?, monthly_fee = ?, leave_fee = ?, active = ?
       WHERE id = ?`
    ).run(
      name.trim(),
      (category || "pemula").trim().toLowerCase(),
      (description || "").trim(),
      (schedule_info || "").trim(),
      Math.max(1, Math.round(Number(sessions_per_week) || 3)),
      Math.round(fee),
      Math.round(lFee),
      active === undefined ? 1 : active ? 1 : 0,
      id
    );
    const updated = db.prepare("SELECT * FROM classes WHERE id = ?").get(id);
    res.json({ class: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({ error: "Nama kelas sudah digunakan." });
      return;
    }
    throw err;
  }
});

router.delete("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const usage = db
    .prepare("SELECT COUNT(*) as cnt FROM students WHERE class_id = ?")
    .get(id) as { cnt: number };

  if (usage.cnt > 0) {
    res.status(409).json({
      error:
        "Kelas masih memiliki siswa terdaftar. Pindahkan siswa terlebih dahulu atau nonaktifkan kelas.",
    });
    return;
  }

  const info = db.prepare("DELETE FROM classes WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Kelas tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

export default router;
