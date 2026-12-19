import { Router } from "express";
import { hashPassword, requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

function generateNextNis(): string {
  const db = getDb();
  const year = new Date().getFullYear();
  const prefix = `TSG-${year}-`;
  const last = db
    .prepare("SELECT nis FROM students WHERE nis LIKE ? ORDER BY id DESC LIMIT 1")
    .get(`${prefix}%`) as { nis: string } | undefined;

  let nextSeq = 1;
  if (last?.nis) {
    const tail = Number(last.nis.slice(prefix.length));
    if (Number.isFinite(tail)) nextSeq = tail + 1;
  }
  return `${prefix}${String(nextSeq).padStart(3, "0")}`;
}

router.get("/", (req, res) => {
  const { class_id, active, membership_status, training_location, q } =
    req.query as {
      class_id?: string;
      active?: string;
      membership_status?: string;
      training_location?: string;
      q?: string;
    };
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user?.role === "parent" && req.user.student_id) {
    conditions.push("s.id = ?");
    params.push(req.user.student_id);
  }
  if (class_id && class_id !== "all") {
    conditions.push("s.class_id = ?");
    params.push(Number(class_id));
  }
  if (active === "1" || active === "0") {
    conditions.push("s.active = ?");
    params.push(Number(active));
  }
  if (membership_status && membership_status !== "all") {
    conditions.push("s.membership_status = ?");
    params.push(membership_status);
  }
  if (training_location && training_location !== "all") {
    conditions.push("s.training_location = ?");
    params.push(training_location);
  }
  if (q?.trim()) {
    conditions.push("(s.name LIKE ? OR s.nis LIKE ? OR s.parent_name LIKE ?)");
    const like = `%${q.trim()}%`;
    params.push(like, like, like);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT s.*, c.name as class_name, c.category as class_category,
        c.monthly_fee, c.leave_fee,
        u.username as parent_username
       FROM students s
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN users u ON u.student_id = s.id AND u.role = 'parent'
       ${where}
       ORDER BY s.active DESC, s.name ASC`
    )
    .all(...params);

  res.json({ students: rows });
});

router.get("/:id/history", (req, res) => {
  const id = Number(req.params.id);
  if (req.user?.role === "parent" && req.user.student_id !== id) {
    res.status(403).json({ error: "Akses ditolak." });
    return;
  }
  const db = getDb();
  const leaves = db
    .prepare("SELECT * FROM student_leaves WHERE student_id = ? ORDER BY id DESC")
    .all(id);
  const classHistory = db
    .prepare(
      `SELECT h.*, cf.name as from_class_name, ct.name as to_class_name,
        u.name as recorded_by_name
       FROM student_class_history h
       LEFT JOIN classes cf ON cf.id = h.from_class_id
       JOIN classes ct ON ct.id = h.to_class_id
       LEFT JOIN users u ON u.id = h.recorded_by
       WHERE h.student_id = ?
       ORDER BY h.effective_date DESC, h.id DESC`
    )
    .all(id);

  res.json({ leaves, class_history: classHistory });
});

router.post("/", requireRole("admin"), (req, res) => {
  const {
    nis,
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
    student_photo,
    parent_name,
    parent_phone,
    class_id,
    learning_period,
    level_name,
    training_location,
    membership_status,
    join_date,
    notes,
    parent_username,
    parent_password,
  } = req.body as {
    nis?: string;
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
    student_photo?: string;
    parent_name?: string;
    parent_phone?: string;
    class_id?: number;
    learning_period?: string;
    level_name?: string;
    training_location?: string;
    membership_status?: "aktif" | "cuti" | "nonaktif";
    join_date?: string;
    notes?: string;
    parent_username?: string;
    parent_password?: string;
  };

  if (!name?.trim() || !class_id) {
    res.status(400).json({ error: "Nama siswa dan kategori kelas wajib diisi." });
    return;
  }
  if (parent_username?.trim() && (!parent_password || parent_password.length < 6)) {
    res.status(400).json({
      error: "Password akun orang tua minimal 6 karakter.",
    });
    return;
  }

  const db = getDb();
  const classExists = db
    .prepare("SELECT id FROM classes WHERE id = ?")
    .get(Number(class_id));
  if (!classExists) {
    res.status(400).json({ error: "Kategori kelas tidak ditemukan." });
    return;
  }

  const finalNis = nis?.trim() || generateNextNis();
  const finalGender = gender === "P" ? "P" : "L";
  const finalJoinDate = join_date?.trim() || new Date().toISOString().slice(0, 10);
  const memStatus =
    membership_status === "cuti" || membership_status === "nonaktif"
      ? membership_status
      : "aktif";
  const isActive = memStatus === "nonaktif" ? 0 : 1;

  db.exec("BEGIN");
  try {
    const result = db
      .prepare(
        `INSERT INTO students
         (nis, name, nickname, gender, birth_place, birth_date, address, school_origin, school_grade,
          shirt_size, has_swimming_course, student_photo, parent_name, parent_phone, class_id,
          learning_period, level_name, training_location, membership_status, join_date, active, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        finalNis,
        name.trim(),
        (nickname || "").trim(),
        finalGender,
        (birth_place || "").trim(),
        (birth_date || "").trim(),
        (address || "").trim(),
        (school_origin || "").trim(),
        (school_grade || "").trim(),
        (shirt_size || "").trim(),
        (has_swimming_course || "").trim(),
        (student_photo || "").trim(),
        (parent_name || "").trim(),
        (parent_phone || "").trim(),
        Number(class_id),
        (learning_period || "Periode 2027").trim(),
        (level_name || "Pemula").trim(),
        (training_location || "").trim(),
        memStatus,
        finalJoinDate,
        isActive,
        (notes || "").trim()
      );
    const sid = Number(result.lastInsertRowid);

    if (parent_username?.trim() && parent_password) {
      db.prepare(
        `INSERT INTO users (username, password_hash, role, name, coach_id, student_id)
         VALUES (?, ?, 'parent', ?, NULL, ?)`
      ).run(
        parent_username.trim().toLowerCase(),
        hashPassword(parent_password),
        `${(parent_name || "Wali").trim()} (Wali ${name.trim().split(" ")[0]})`,
        sid
      );
    }

    db.exec("COMMIT");

    const created = db
      .prepare(
        `SELECT s.*, c.name as class_name, c.monthly_fee, c.leave_fee,
          u.username as parent_username
         FROM students s
         JOIN classes c ON c.id = s.class_id
         LEFT JOIN users u ON u.student_id = s.id AND u.role = 'parent'
         WHERE s.id = ?`
      )
      .get(sid);
    res.status(201).json({ student: created });
  } catch (err) {
    db.exec("ROLLBACK");
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({
        error: "NIA atau username akun orang tua sudah digunakan.",
      });
      return;
    }
    throw err;
  }
});

router.put("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const {
    nis,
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
    student_photo,
    parent_name,
    parent_phone,
    class_id,
    learning_period,
    level_name,
    training_location,
    membership_status,
    join_date,
    active,
    notes,
    parent_username,
    parent_password,
  } = req.body as {
    nis?: string;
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
    student_photo?: string;
    parent_name?: string;
    parent_phone?: string;
    class_id?: number;
    learning_period?: string;
    level_name?: string;
    training_location?: string;
    membership_status?: "aktif" | "cuti" | "nonaktif";
    join_date?: string;
    active?: boolean | number;
    notes?: string;
    parent_username?: string;
    parent_password?: string;
  };

  if (!name?.trim() || !class_id) {
    res.status(400).json({ error: "Nama siswa dan kategori kelas wajib diisi." });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id, nis, membership_status FROM students WHERE id = ?")
    .get(id) as { id: number; nis: string; membership_status: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: "Siswa tidak ditemukan." });
    return;
  }

  const memStatus =
    membership_status === "cuti" || membership_status === "nonaktif" || membership_status === "aktif"
      ? membership_status
      : existing.membership_status;
  const isActive =
    memStatus === "nonaktif"
      ? 0
      : active === undefined
      ? 1
      : active
      ? 1
      : 0;

  db.exec("BEGIN");
  try {
    db.prepare(
      `UPDATE students
       SET nis = ?, name = ?, nickname = ?, gender = ?, birth_place = ?, birth_date = ?,
           address = ?, school_origin = ?, school_grade = ?, shirt_size = ?,
           has_swimming_course = ?, student_photo = ?, parent_name = ?,
           parent_phone = ?, class_id = ?, learning_period = ?, level_name = ?,
           training_location = ?, membership_status = ?, join_date = ?, active = ?, notes = ?
       WHERE id = ?`
    ).run(
      nis?.trim() || existing.nis,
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
      (student_photo || "").trim(),
      (parent_name || "").trim(),
      (parent_phone || "").trim(),
      Number(class_id),
      (learning_period || "Periode 2027").trim(),
      (level_name || "Pemula").trim(),
      (training_location || "").trim(),
      memStatus,
      (join_date || "").trim(),
      isActive,
      (notes || "").trim(),
      id
    );

    const linkedParent = db
      .prepare("SELECT id FROM users WHERE student_id = ? AND role = 'parent'")
      .get(id) as { id: number } | undefined;

    if (linkedParent) {
      if (parent_username?.trim()) {
        db.prepare("UPDATE users SET username = ? WHERE id = ?").run(
          parent_username.trim().toLowerCase(),
          linkedParent.id
        );
      }
      if (parent_password && parent_password.length >= 6) {
        db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
          hashPassword(parent_password),
          linkedParent.id
        );
      }
    } else if (parent_username?.trim() && parent_password && parent_password.length >= 6) {
      db.prepare(
        `INSERT INTO users (username, password_hash, role, name, coach_id, student_id)
         VALUES (?, ?, 'parent', ?, NULL, ?)`
      ).run(
        parent_username.trim().toLowerCase(),
        hashPassword(parent_password),
        `${(parent_name || "Wali").trim()} (Wali ${name.trim().split(" ")[0]})`,
        id
      );
    }

    db.exec("COMMIT");

    const updated = db
      .prepare(
        `SELECT s.*, c.name as class_name, c.monthly_fee, c.leave_fee,
          u.username as parent_username
         FROM students s
         JOIN classes c ON c.id = s.class_id
         LEFT JOIN users u ON u.student_id = s.id AND u.role = 'parent'
         WHERE s.id = ?`
      )
      .get(id);
    res.json({ student: updated });
  } catch (err) {
    db.exec("ROLLBACK");
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({
        error: "NIA atau username akun orang tua sudah digunakan.",
      });
      return;
    }
    throw err;
  }
});

// Catat Cuti Siswa
router.post("/:id/leave", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const { start_month, end_month, reason } = req.body as {
    start_month?: string;
    end_month?: string;
    reason?: string;
  };
  if (!start_month?.trim() || !end_month?.trim()) {
    res.status(400).json({ error: "Bulan mulai dan bulan selesai cuti wajib diisi." });
    return;
  }
  const db = getDb();
  const stu = db
    .prepare(
      `SELECT s.id, c.leave_fee
       FROM students s
       JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?`
    )
    .get(id) as { id: number; leave_fee: number } | undefined;
  if (!stu) {
    res.status(404).json({ error: "Siswa tidak ditemukan." });
    return;
  }

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO student_leaves (student_id, start_month, end_month, reason, leave_fee, status)
       VALUES (?, ?, ?, ?, ?, 'aktif')`
    ).run(id, start_month.trim(), end_month.trim(), (reason || "").trim(), stu.leave_fee);

    db.prepare(
      "UPDATE students SET membership_status = 'cuti', active = 1 WHERE id = ?"
    ).run(id);
    db.exec("COMMIT");
    res.status(201).json({ ok: true, leave_fee: stu.leave_fee });
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
});

// Kenaikan Level / Perpindahan Kelas
router.post("/:id/promote", requireRole("admin", "coach"), (req, res) => {
  const id = Number(req.params.id);
  const { to_class_id, to_level, effective_date, reason } = req.body as {
    to_class_id?: number;
    to_level?: string;
    effective_date?: string;
    reason?: string;
  };

  if (!to_class_id || !to_level?.trim()) {
    res.status(400).json({ error: "Kelas tujuan dan level tujuan wajib diisi." });
    return;
  }

  const db = getDb();
  const stu = db
    .prepare("SELECT id, class_id, level_name FROM students WHERE id = ?")
    .get(id) as { id: number; class_id: number; level_name: string } | undefined;
  if (!stu) {
    res.status(404).json({ error: "Siswa tidak ditemukan." });
    return;
  }

  const effDate = effective_date?.trim() || new Date().toISOString().slice(0, 10);

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO student_class_history
       (student_id, from_class_id, to_class_id, from_level, to_level, effective_date, reason, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      stu.class_id,
      Number(to_class_id),
      stu.level_name || "",
      to_level.trim(),
      effDate,
      (reason || "").trim(),
      req.user!.id
    );

    db.prepare(
      "UPDATE students SET class_id = ?, level_name = ? WHERE id = ?"
    ).run(Number(to_class_id), to_level.trim(), id);
    db.exec("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
});

router.delete("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM users WHERE student_id = ? AND role = 'parent'").run(id);
    const info = db.prepare("DELETE FROM students WHERE id = ?").run(id);
    if (info.changes === 0) {
      db.exec("ROLLBACK");
      res.status(404).json({ error: "Siswa tidak ditemukan." });
      return;
    }
    db.exec("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
});

export default router;
