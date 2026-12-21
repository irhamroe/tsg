import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

router.get("/", (req, res) => {
  const { student_id, stroke, distance_m, gender } = req.query as {
    student_id?: string;
    stroke?: string;
    distance_m?: string;
    gender?: string;
  };
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user?.role === "parent") {
    if (!req.user.student_id) {
      res.json({ competitions: [] });
      return;
    }
    conditions.push("cp.student_id = ?");
    params.push(req.user.student_id);
  } else if (student_id && student_id !== "all") {
    conditions.push("cp.student_id = ?");
    params.push(Number(student_id));
  }

  if (gender === "L" || gender === "P") {
    conditions.push("s.gender = ?");
    params.push(gender);
  }
  if (stroke && stroke !== "all") {
    conditions.push("cp.stroke = ?");
    params.push(stroke);
  }
  if (distance_m && distance_m !== "all") {
    conditions.push("cp.distance_m = ?");
    params.push(Number(distance_m));
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT cp.*, s.nis, s.name as student_name, s.gender as student_gender, cl.name as class_name
       FROM competitions cp
       JOIN students s ON s.id = cp.student_id
       JOIN classes cl ON cl.id = s.class_id
       ${where}
       ORDER BY cp.competition_date ASC, cp.id ASC`
    )
    .all(...params);

  res.json({ competitions: rows });
});

router.post("/", requireRole("admin", "coach"), (req, res) => {
  const {
    student_id,
    competition_name,
    competition_date,
    stroke,
    distance_m,
    pool_length_m,
    time_seconds,
    limit_seconds,
    placement,
    notes,
  } = req.body as {
    student_id?: number;
    competition_name?: string;
    competition_date?: string;
    stroke?: string;
    distance_m?: number;
    pool_length_m?: number;
    time_seconds?: number;
    limit_seconds?: number | null;
    placement?: string;
    notes?: string;
  };

  const tSec = Number(time_seconds);
  const dist = Number(distance_m);
  if (
    !student_id ||
    !competition_name?.trim() ||
    !competition_date?.trim() ||
    !stroke?.trim() ||
    !Number.isFinite(dist) ||
    dist <= 0 ||
    !Number.isFinite(tSec) ||
    tSec <= 0
  ) {
    res.status(400).json({
      error:
        "Siswa, nama & tanggal kejuaraan, gaya renang, jarak, dan catatan waktu (detik) wajib diisi.",
    });
    return;
  }

  const limitVal =
    limit_seconds !== undefined &&
    limit_seconds !== null &&
    String(limit_seconds).trim() !== ""
      ? Number(limit_seconds)
      : null;

  const db = getDb();
  const info = db
    .prepare(
      `INSERT INTO competitions
       (student_id, competition_name, competition_date, stroke, distance_m, pool_length_m,
        time_seconds, limit_seconds, placement, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(student_id),
      competition_name.trim(),
      competition_date.trim(),
      stroke.trim(),
      Math.round(dist),
      Number(pool_length_m) === 50 ? 50 : 25,
      tSec,
      limitVal !== null && Number.isFinite(limitVal) && limitVal > 0
        ? limitVal
        : null,
      (placement || "").trim(),
      (notes || "").trim(),
      req.user!.id
    );

  const created = db
    .prepare(
      `SELECT cp.*, s.nis, s.name as student_name, s.gender as student_gender, cl.name as class_name
       FROM competitions cp
       JOIN students s ON s.id = cp.student_id
       JOIN classes cl ON cl.id = s.class_id
       WHERE cp.id = ?`
    )
    .get(Number(info.lastInsertRowid));

  res.status(201).json({ competition: created });
});

router.delete("/:id", requireRole("admin", "coach"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db.prepare("DELETE FROM competitions WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Data kejuaraan tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

export default router;
