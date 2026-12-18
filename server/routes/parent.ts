import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth, requireRole("parent"));

router.get("/overview", (req, res) => {
  const studentId = req.user?.student_id;
  if (!studentId) {
    res.status(404).json({ error: "Akun orang tua belum terhubung ke data siswa." });
    return;
  }

  const db = getDb();
  const student = db
    .prepare(
      `SELECT s.*, c.name as class_name, c.category as class_category,
        c.monthly_fee, c.leave_fee, c.schedule_info
       FROM students s
       JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?`
    )
    .get(studentId) as { id: number; class_id: number } | undefined;

  if (!student) {
    res.status(404).json({ error: "Data siswa tidak ditemukan." });
    return;
  }

  const schedules = db
    .prepare(
      `SELECT sc.*, cl.name as class_name, co.name as coach_name
       FROM schedules sc
       JOIN classes cl ON cl.id = sc.class_id
       LEFT JOIN coaches co ON co.id = sc.coach_id
       WHERE sc.class_id = ? AND sc.active = 1
       ORDER BY
         CASE sc.day_of_week
           WHEN 'Senin' THEN 1 WHEN 'Selasa' THEN 2 WHEN 'Rabu' THEN 3
           WHEN 'Kamis' THEN 4 WHEN 'Jumat' THEN 5 WHEN 'Sabtu' THEN 6 ELSE 7
         END, sc.start_time ASC`
    )
    .all(student.class_id);

  const attendance = db
    .prepare(
      `SELECT sa.id, sa.date, sa.status, sa.notes, cl.name as class_name
       FROM student_attendance sa
       JOIN classes cl ON cl.id = sa.class_id
       WHERE sa.student_id = ?
       ORDER BY sa.date DESC
       LIMIT 30`
    )
    .all(studentId);

  const attendanceStats = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status = 'hadir' THEN 1 ELSE 0 END), 0) as hadir,
        COALESCE(SUM(CASE WHEN status = 'izin' THEN 1 ELSE 0 END), 0) as izin,
        COALESCE(SUM(CASE WHEN status = 'sakit' THEN 1 ELSE 0 END), 0) as sakit,
        COALESCE(SUM(CASE WHEN status = 'alpha' THEN 1 ELSE 0 END), 0) as alpha
       FROM student_attendance
       WHERE student_id = ?`
    )
    .get(studentId);

  const payments = db
    .prepare(
      `SELECT p.*, s.nis, s.name as student_name, s.parent_name, s.parent_phone,
        c.name as class_name, u.name as recorded_by_name
       FROM spp_payments p
       JOIN students s ON s.id = p.student_id
       JOIN classes c ON c.id = p.class_id
       LEFT JOIN users u ON u.id = p.recorded_by
       WHERE p.student_id = ?
       ORDER BY p.billing_month DESC, p.id DESC`
    )
    .all(studentId);

  const reports = db
    .prepare(
      `SELECT r.*, s.nis, s.name as student_name, s.parent_name,
        cl.name as class_name, co.name as coach_name
       FROM student_reports r
       JOIN students s ON s.id = r.student_id
       JOIN classes cl ON cl.id = r.class_id
       LEFT JOIN coaches co ON co.id = r.coach_id
       WHERE r.student_id = ?
       ORDER BY r.test_date DESC, r.id DESC`
    )
    .all(studentId);

  const competitions = db
    .prepare(
      `SELECT cp.*, s.nis, s.name as student_name, cl.name as class_name
       FROM competitions cp
       JOIN students s ON s.id = cp.student_id
       JOIN classes cl ON cl.id = s.class_id
       WHERE cp.student_id = ?
       ORDER BY cp.competition_date ASC, cp.id ASC`
    )
    .all(studentId);

  const leaves = db
    .prepare(
      "SELECT * FROM student_leaves WHERE student_id = ? ORDER BY id DESC"
    )
    .all(studentId);

  const classHistory = db
    .prepare(
      `SELECT h.*, cf.name as from_class_name, ct.name as to_class_name
       FROM student_class_history h
       LEFT JOIN classes cf ON cf.id = h.from_class_id
       JOIN classes ct ON ct.id = h.to_class_id
       WHERE h.student_id = ?
       ORDER BY h.effective_date DESC, h.id DESC`
    )
    .all(studentId);

  res.json({
    student,
    schedules,
    attendance,
    attendance_stats: attendanceStats,
    payments,
    reports,
    competitions,
    leaves,
    class_history: classHistory,
  });
});

router.put("/profile", (req, res) => {
  const studentId = req.user?.student_id;
  if (!studentId) {
    res.status(404).json({ error: "Akun belum terhubung ke data atlet." });
    return;
  }

  const {
    name,
    nickname,
    gender,
    birth_place,
    birth_date,
    address,
    school_origin,
    school_grade,
    shirt_size,
    has_swimming_course,
    training_location,
    student_photo,
    parent_name,
    parent_phone,
  } = req.body as {
    name?: string;
    nickname?: string;
    gender?: "L" | "P";
    birth_place?: string;
    birth_date?: string;
    address?: string;
    school_origin?: string;
    school_grade?: string;
    shirt_size?: string;
    has_swimming_course?: string;
    training_location?: string;
    student_photo?: string;
    parent_name?: string;
    parent_phone?: string;
  };

  if (!name?.trim()) {
    res.status(400).json({ error: "Nama lengkap atlet wajib diisi." });
    return;
  }
  if (!parent_name?.trim() || !parent_phone?.trim()) {
    res.status(400).json({
      error: "Nama dan nomor WhatsApp Orang Tua / Wali wajib diisi.",
    });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM students WHERE id = ?")
    .get(studentId);
  if (!existing) {
    res.status(404).json({ error: "Data atlet tidak ditemukan." });
    return;
  }

  db.exec("BEGIN");
  try {
    db.prepare(
      `UPDATE students
       SET name = ?, nickname = ?, gender = ?, birth_place = ?, birth_date = ?,
           address = ?, school_origin = ?, school_grade = ?, shirt_size = ?,
           has_swimming_course = ?, training_location = ?, student_photo = ?,
           parent_name = ?, parent_phone = ?
       WHERE id = ?`
    ).run(
      name.trim(),
      (nickname || "").trim(),
      gender === "P" ? "P" : "L",
      (birth_place || "").trim(),
      (birth_date || "").trim(),
      (address || "").trim(),
      (school_origin || "").trim(),
      (school_grade || "").trim(),
      (shirt_size || "").trim(),
      (has_swimming_course || "").trim(),
      (training_location || "").trim(),
      (student_photo || "").trim(),
      parent_name.trim(),
      parent_phone.trim(),
      studentId
    );

    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(
      name.trim(),
      req.user!.id
    );

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const updated = db
    .prepare(
      `SELECT s.*, c.name as class_name, c.category as class_category,
        c.monthly_fee, c.leave_fee, c.schedule_info
       FROM students s
       JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?`
    )
    .get(studentId);

  res.json({ student: updated });
});

export default router;
