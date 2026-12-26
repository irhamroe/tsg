import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

const VALID_STATUSES = new Set(["hadir", "izin", "sakit", "alpha"]);

function getWibNow(): { ymd: string; hour: number; minute: number; hhmm: string } {
  const now = new Date();
  // Convert to Asia/Jakarta (UTC+7) reliably
  const wibMs = now.getTime() + 7 * 60 * 60 * 1000;
  const wib = new Date(wibMs);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  const hour = wib.getUTCHours();
  const minute = wib.getUTCMinutes();
  const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return { ymd: `${y}-${m}-${d}`, hour, minute, hhmm };
}

function todayDate(): string {
  return getWibNow().ymd;
}

function currentMonth(): string {
  return todayDate().slice(0, 7);
}

// ---------- ABSENSI SISWA ----------
router.get("/students", requireRole("admin", "coach"), (req, res) => {
  const date = (req.query.date as string) || todayDate();
  const classId = req.query.class_id as string | undefined;

  const db = getDb();
  const conditions = ["s.active = 1", "s.membership_status != 'nonaktif'"];
  const params: Array<string | number> = [date];

  if (classId && classId !== "all") {
    conditions.push("s.class_id = ?");
    params.push(Number(classId));
  }

  const rows = db
    .prepare(
      `SELECT
        s.id as student_id,
        s.nis,
        s.name as student_name,
        s.gender,
        s.membership_status,
        s.parent_name,
        s.parent_phone,
        s.class_id,
        c.name as class_name,
        sa.id as attendance_id,
        sa.status,
        sa.notes,
        sa.updated_at,
        u.name as recorded_by_name
       FROM students s
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN student_attendance sa ON sa.student_id = s.id AND sa.date = ?
       LEFT JOIN users u ON u.id = sa.recorded_by
       WHERE ${conditions.join(" AND ")}
       ORDER BY c.name ASC, s.name ASC`
    )
    .all(...params) as Array<{
    student_id: number;
    status: string | null;
  }>;

  const summary = {
    total: rows.length,
    hadir: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
    belum_absen: 0,
  };
  for (const r of rows) {
    if (r.status === "hadir") summary.hadir++;
    else if (r.status === "izin") summary.izin++;
    else if (r.status === "sakit") summary.sakit++;
    else if (r.status === "alpha") summary.alpha++;
    else summary.belum_absen++;
  }

  res.json({ date, summary, records: rows });
});

router.post("/students", requireRole("admin", "coach"), (req, res) => {
  const { date, records } = req.body as {
    date?: string;
    records?: Array<{
      student_id: number;
      status: string | null;
      notes?: string;
    }>;
  };

  const targetDate = date || todayDate();
  if (!Array.isArray(records) || records.length === 0) {
    res.status(400).json({ error: "Data absensi siswa tidak boleh kosong." });
    return;
  }

  for (const item of records) {
    if (
      !item.student_id ||
      (item.status !== null &&
        item.status !== "" &&
        !VALID_STATUSES.has(item.status))
    ) {
      res.status(400).json({
        error: "Status absensi siswa harus salah satu dari: hadir, izin, sakit, alpha.",
      });
      return;
    }
  }

  const db = getDb();
  const findStudent = db.prepare("SELECT id, class_id FROM students WHERE id = ?");
  const delStmt = db.prepare(
    "DELETE FROM student_attendance WHERE student_id = ? AND date = ?"
  );
  const upsert = db.prepare(
    `INSERT INTO student_attendance (student_id, class_id, date, status, notes, recorded_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
     ON CONFLICT(student_id, date) DO UPDATE SET
       class_id = excluded.class_id,
       status = excluded.status,
       notes = excluded.notes,
       recorded_by = excluded.recorded_by,
       updated_at = datetime('now', 'localtime')`
  );

  db.exec("BEGIN");
  try {
    for (const item of records) {
      const stu = findStudent.get(Number(item.student_id)) as
        | { id: number; class_id: number }
        | undefined;
      if (!stu) continue;
      if (item.status === null || item.status === "") {
        delStmt.run(stu.id, targetDate);
        continue;
      }
      upsert.run(
        stu.id,
        stu.class_id,
        targetDate,
        item.status,
        (item.notes || "").trim(),
        req.user!.id
      );
    }
    db.exec("COMMIT");
    res.json({ ok: true, count: records.length, date: targetDate });
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
});

router.get("/students/recap", requireRole("admin", "coach"), (req, res) => {
  const month = (req.query.month as string) || currentMonth();
  const classId = req.query.class_id as string | undefined;

  const db = getDb();
  const conditions = ["s.active = 1"];
  const params: Array<string | number> = [`${month}-%`];

  if (classId && classId !== "all") {
    conditions.push("s.class_id = ?");
    params.push(Number(classId));
  }

  const rows = db
    .prepare(
      `SELECT
        s.id as student_id,
        s.nis,
        s.name as student_name,
        c.name as class_name,
        COALESCE(SUM(CASE WHEN sa.status = 'hadir' THEN 1 ELSE 0 END), 0) as hadir,
        COALESCE(SUM(CASE WHEN sa.status = 'izin' THEN 1 ELSE 0 END), 0) as izin,
        COALESCE(SUM(CASE WHEN sa.status = 'sakit' THEN 1 ELSE 0 END), 0) as sakit,
        COALESCE(SUM(CASE WHEN sa.status = 'alpha' THEN 1 ELSE 0 END), 0) as alpha,
        COUNT(sa.id) as total_recorded
       FROM students s
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN student_attendance sa ON sa.student_id = s.id AND sa.date LIKE ?
       WHERE ${conditions.join(" AND ")}
       GROUP BY s.id
       ORDER BY c.name ASC, s.name ASC`
    )
    .all(...params);

  res.json({ month, recap: rows });
});

router.put("/students/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const { status, notes } = req.body as {
    status?: string;
    notes?: string;
  };
  if (!status || !VALID_STATUSES.has(status)) {
    res.status(400).json({
      error:
        "Status absensi siswa harus salah satu dari: hadir, izin, sakit, alpha.",
    });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM student_attendance WHERE id = ?")
    .get(id) as { id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: "Data absensi atlet tidak ditemukan." });
    return;
  }

  db.prepare(
    `UPDATE student_attendance
     SET status = ?, notes = ?, recorded_by = ?, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(status, (notes || "").trim(), req.user!.id, id);

  const updated = db
    .prepare(
      `SELECT sa.id as attendance_id, sa.student_id, sa.class_id, sa.date,
              sa.status, sa.notes, sa.updated_at, u.name as recorded_by_name
       FROM student_attendance sa
       LEFT JOIN users u ON u.id = sa.recorded_by
       WHERE sa.id = ?`
    )
    .get(id);

  res.json({ ok: true, record: updated });
});

router.delete("/students/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db.prepare("DELETE FROM student_attendance WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Data absensi atlet tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

// ---------- ABSENSI PELATIH ----------
router.get("/coaches", requireRole("admin", "coach"), (req, res) => {
  const date = (req.query.date as string) || todayDate();
  const db = getDb();

  if (req.user!.role === "coach" && !req.user!.coach_id) {
    const wib = getWibNow();
    res.json({
      date,
      server_wib_time: wib.hhmm,
      server_wib_date: wib.ymd,
      cutoff_hour_wib: 21,
      summary: {
        total: 0,
        hadir: 0,
        izin: 0,
        sakit: 0,
        alpha: 0,
        belum_absen: 0,
      },
      records: [],
    });
    return;
  }

  const conditions = ["c.active = 1"];
  const params: Array<string | number> = [date];
  if (req.user!.role === "coach") {
    conditions.push("c.id = ?");
    params.push(req.user!.coach_id!);
  }

  const rows = db
    .prepare(
      `SELECT
        c.id as coach_id,
        c.code,
        c.name as coach_name,
        c.phone,
        c.specialty,
        c.photo_data as coach_photo,
        c.assigned_class_id,
        cl.name as assigned_class_name,
        ca.id as attendance_id,
        ca.class_id as taught_class_id,
        tcl.name as taught_class_name,
        ca.location,
        ca.status,
        ca.check_in_time,
        ca.check_out_time,
        ca.session_topic,
        ca.photo_data,
        ca.check_out_photo_data,
        ca.notes,
        ca.updated_at,
        u.name as recorded_by_name
       FROM coaches c
       LEFT JOIN classes cl ON cl.id = c.assigned_class_id
       LEFT JOIN coach_attendance ca ON ca.coach_id = c.id AND ca.date = ?
       LEFT JOIN classes tcl ON tcl.id = ca.class_id
       LEFT JOIN users u ON u.id = ca.recorded_by
       WHERE ${conditions.join(" AND ")}
       ORDER BY c.name ASC, ca.check_in_time ASC, ca.id ASC`
    )
    .all(...params) as Array<{ coach_id: number; status: string | null }>;

  const coachIds = new Set<number>();
  const coachesWithAttendance = new Set<number>();
  const summary = {
    total: 0,
    total_sessions: 0,
    hadir: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
    belum_absen: 0,
  };
  for (const r of rows) {
    coachIds.add(r.coach_id);
    if (r.status === "hadir") {
      summary.hadir++;
      summary.total_sessions++;
      coachesWithAttendance.add(r.coach_id);
    } else if (r.status === "izin") {
      summary.izin++;
      summary.total_sessions++;
      coachesWithAttendance.add(r.coach_id);
    } else if (r.status === "sakit") {
      summary.sakit++;
      summary.total_sessions++;
      coachesWithAttendance.add(r.coach_id);
    } else if (r.status === "alpha") {
      summary.alpha++;
      summary.total_sessions++;
      coachesWithAttendance.add(r.coach_id);
    }
  }
  summary.total = coachIds.size;
  summary.belum_absen = coachIds.size - coachesWithAttendance.size;

  const wib = getWibNow();
  res.json({
    date,
    server_wib_time: wib.hhmm,
    server_wib_date: wib.ymd,
    cutoff_hour_wib: 21,
    summary,
    records: rows,
  });
});

router.post("/coaches", requireRole("coach"), (req, res) => {
  const { date, records } = req.body as {
    date?: string;
    records?: Array<{
      attendance_id?: number | null;
      coach_id: number;
      class_id?: number | null;
      location?: string;
      status: string;
      attendance_type?: "datang" | "pulang";
      check_in_time?: string;
      check_out_time?: string;
      session_topic?: string;
      photo_data?: string;
      check_out_photo_data?: string;
      notes?: string;
    }>;
  };

  const wib = getWibNow();
  const targetDate = date || wib.ymd;
  if (!Array.isArray(records) || records.length === 0) {
    res.status(400).json({ error: "Data absensi pelatih tidak boleh kosong." });
    return;
  }

  if (req.user!.role === "coach") {
    if (!req.user!.coach_id) {
      res.status(403).json({ error: "Akun pelatih tidak terhubung ke profil pelatih." });
      return;
    }
    const unauthorized = records.some(
      (r) => Number(r.coach_id) !== req.user!.coach_id
    );
    if (unauthorized) {
      res.status(403).json({
        error: "Pelatih hanya dapat mengisi absensi untuk dirinya sendiri.",
      });
      return;
    }
    // Enforce same-day cutoff 21:00 WIB (unless test override env is set)
    const bypassCutoff = process.env.TSG_DISABLE_CUTOFF === "1";
    if (!bypassCutoff) {
      if (targetDate !== wib.ymd) {
        res.status(400).json({
          error: `Pengisian absensi pelatih hanya diperbolehkan pada hari yang sama (${wib.ymd}) hingga pukul 21.00 WIB.`,
        });
        return;
      }
      if (wib.hour >= 21) {
        res.status(400).json({
          error:
            "Batas waktu pengisian absensi pelatih adalah pukul 21.00 WIB pada hari yang sama. Hubungi Admin jika perlu koreksi.",
        });
        return;
      }
    }
    // Foto dokumentasi wajib untuk kehadiran pelatih (Datang maupun Pulang)
    for (const item of records) {
      if (item.status === "hadir") {
        if (item.attendance_type === "pulang") {
          const outPhoto =
            item.check_out_photo_data?.trim() || item.photo_data?.trim();
          if (!outPhoto) {
            res.status(400).json({
              error:
                "Foto dokumentasi wajib diambil saat melakukan presensi Pulang.",
            });
            return;
          }
        } else if (!item.photo_data?.trim()) {
          res.status(400).json({
            error:
              "Foto dokumentasi latihan wajib dilampirkan saat mengisi absensi Hadir.",
          });
          return;
        }
      }
    }
  }

  for (const item of records) {
    if (!item.coach_id || !VALID_STATUSES.has(item.status)) {
      res.status(400).json({
        error: "Status absensi pelatih harus salah satu dari: hadir, izin, sakit, alpha.",
      });
      return;
    }
  }

  const db = getDb();
  const findCoach = db.prepare(
    "SELECT id, assigned_class_id FROM coaches WHERE id = ?"
  );
  const findSessionById = db.prepare(
    "SELECT * FROM coach_attendance WHERE id = ? AND coach_id = ?"
  );
  const findLatestOpenSession = db.prepare(
    `SELECT * FROM coach_attendance
     WHERE coach_id = ? AND date = ? AND status = 'hadir' AND (check_out_time IS NULL OR check_out_time = '')
     ORDER BY id DESC LIMIT 1`
  );
  const findLatestSessionOnDate = db.prepare(
    `SELECT * FROM coach_attendance
     WHERE coach_id = ? AND date = ?
     ORDER BY id DESC LIMIT 1`
  );
  const insertSession = db.prepare(
    `INSERT INTO coach_attendance
     (coach_id, class_id, location, date, status, check_in_time, check_out_time, session_topic, photo_data, check_out_photo_data, notes, recorded_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`
  );
  const updateSession = db.prepare(
    `UPDATE coach_attendance SET
       class_id = ?,
       location = ?,
       status = ?,
       check_in_time = CASE WHEN ? != '' THEN ? ELSE check_in_time END,
       check_out_time = CASE WHEN ? != '' THEN ? ELSE check_out_time END,
       session_topic = CASE WHEN ? != '' THEN ? ELSE session_topic END,
       photo_data = CASE WHEN ? != '' THEN ? ELSE photo_data END,
       check_out_photo_data = CASE WHEN ? != '' THEN ? ELSE check_out_photo_data END,
       notes = ?,
       recorded_by = ?,
       updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  );

  const savedIds: number[] = [];
  db.exec("BEGIN");
  try {
    for (const item of records) {
      const coach = findCoach.get(Number(item.coach_id)) as
        | { id: number; assigned_class_id: number | null }
        | undefined;
      if (!coach) continue;
      const isPulang = item.attendance_type === "pulang";
      const checkInTime = isPulang
        ? ""
        : item.status === "hadir" && !item.check_in_time
        ? wib.hhmm
        : (item.check_in_time || "").trim();
      const checkOutTime = isPulang
        ? (item.check_out_time || wib.hhmm).trim()
        : (item.check_out_time || "").trim();
      const checkInPhoto = isPulang ? "" : (item.photo_data || "").trim();
      const checkOutPhoto = isPulang
        ? (item.check_out_photo_data || item.photo_data || "").trim()
        : (item.check_out_photo_data || "").trim();
      const classIdVal = item.class_id ? Number(item.class_id) : coach.assigned_class_id;
      const locationVal = (item.location || "Kolam Renang Pusdikarhanud").trim();
      const topicVal = (item.session_topic || "").trim();
      const notesVal = (item.notes || "").trim();

      let targetSession: { id: number; class_id: number | null; location: string; notes: string } | undefined;

      if (item.attendance_id) {
        targetSession = findSessionById.get(
          Number(item.attendance_id),
          coach.id
        ) as
          | { id: number; class_id: number | null; location: string; notes: string }
          | undefined;
      } else if (isPulang) {
        targetSession =
          (findLatestOpenSession.get(coach.id, targetDate) as
            | { id: number; class_id: number | null; location: string; notes: string }
            | undefined) ||
          (findLatestSessionOnDate.get(coach.id, targetDate) as
            | { id: number; class_id: number | null; location: string; notes: string }
            | undefined);
      }

      if (targetSession) {
        updateSession.run(
          isPulang && !item.class_id ? targetSession.class_id : classIdVal,
          isPulang && !item.location?.trim() ? targetSession.location : locationVal,
          item.status,
          checkInTime,
          checkInTime,
          checkOutTime,
          checkOutTime,
          topicVal,
          topicVal,
          checkInPhoto,
          checkInPhoto,
          checkOutPhoto,
          checkOutPhoto,
          isPulang && !item.notes ? targetSession.notes : notesVal,
          req.user!.id,
          targetSession.id
        );
        savedIds.push(targetSession.id);
      } else {
        const info = insertSession.run(
          coach.id,
          classIdVal,
          locationVal,
          targetDate,
          item.status,
          checkInTime,
          checkOutTime,
          topicVal,
          checkInPhoto,
          checkOutPhoto,
          notesVal,
          req.user!.id
        );
        savedIds.push(Number(info.lastInsertRowid));
      }
    }
    db.exec("COMMIT");
    res.json({
      ok: true,
      count: records.length,
      date: targetDate,
      ids: savedIds,
    });
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
});

router.put("/coaches/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const {
    status,
    class_id,
    location,
    check_in_time,
    check_out_time,
    session_topic,
    notes,
  } = req.body as {
    status?: string;
    class_id?: number | null;
    location?: string;
    check_in_time?: string;
    check_out_time?: string;
    session_topic?: string;
    notes?: string;
  };

  if (!status || !VALID_STATUSES.has(status)) {
    res.status(400).json({
      error:
        "Status absensi pelatih harus salah satu dari: hadir, izin, sakit, alpha.",
    });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM coach_attendance WHERE id = ?")
    .get(id) as
    | {
        id: number;
        class_id: number | null;
        location: string;
        check_in_time: string;
        check_out_time: string;
        session_topic: string;
        notes: string;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Data absensi pelatih tidak ditemukan." });
    return;
  }

  const nextClassId =
    class_id === undefined
      ? existing.class_id
      : class_id
      ? Number(class_id)
      : null;
  const nextLocation =
    location !== undefined ? location.trim() : existing.location;
  const nextCheckIn =
    check_in_time !== undefined ? check_in_time.trim() : existing.check_in_time;
  const nextCheckOut =
    check_out_time !== undefined
      ? check_out_time.trim()
      : existing.check_out_time;
  const nextTopic =
    session_topic !== undefined ? session_topic.trim() : existing.session_topic;
  const nextNotes = notes !== undefined ? notes.trim() : existing.notes;

  db.prepare(
    `UPDATE coach_attendance
     SET status = ?, class_id = ?, location = ?, check_in_time = ?,
         check_out_time = ?, session_topic = ?, notes = ?,
         recorded_by = ?, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    status,
    nextClassId,
    nextLocation,
    nextCheckIn,
    nextCheckOut,
    nextTopic,
    nextNotes,
    req.user!.id,
    id
  );

  const updated = db
    .prepare(
      `SELECT ca.id as attendance_id, ca.coach_id, ca.class_id as taught_class_id,
              tcl.name as taught_class_name, ca.location, ca.date, ca.status,
              ca.check_in_time, ca.check_out_time, ca.session_topic,
              ca.photo_data, ca.check_out_photo_data, ca.notes, ca.updated_at,
              u.name as recorded_by_name
       FROM coach_attendance ca
       LEFT JOIN classes tcl ON tcl.id = ca.class_id
       LEFT JOIN users u ON u.id = ca.recorded_by
       WHERE ca.id = ?`
    )
    .get(id);

  res.json({ ok: true, record: updated });
});

router.delete("/coaches/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db.prepare("DELETE FROM coach_attendance WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Data absensi pelatih tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

router.get("/coaches/recap", requireRole("admin", "coach"), (req, res) => {
  const month = (req.query.month as string) || currentMonth();
  const db = getDb();

  if (req.user!.role === "coach" && !req.user!.coach_id) {
    res.json({ month, recap: [] });
    return;
  }

  const conditions = ["c.active = 1"];
  const params: Array<string | number> = [`${month}-%`];
  if (req.user!.role === "coach") {
    conditions.push("c.id = ?");
    params.push(req.user!.coach_id!);
  }

  const rows = db
    .prepare(
      `SELECT
        c.id as coach_id,
        c.code,
        c.name as coach_name,
        cl.name as assigned_class_name,
        COALESCE(SUM(CASE WHEN ca.status = 'hadir' THEN 1 ELSE 0 END), 0) as hadir,
        COALESCE(SUM(CASE WHEN ca.status = 'izin' THEN 1 ELSE 0 END), 0) as izin,
        COALESCE(SUM(CASE WHEN ca.status = 'sakit' THEN 1 ELSE 0 END), 0) as sakit,
        COALESCE(SUM(CASE WHEN ca.status = 'alpha' THEN 1 ELSE 0 END), 0) as alpha,
        COUNT(ca.id) as total_recorded
       FROM coaches c
       LEFT JOIN classes cl ON cl.id = c.assigned_class_id
       LEFT JOIN coach_attendance ca ON ca.coach_id = c.id AND ca.date LIKE ?
       WHERE ${conditions.join(" AND ")}
       GROUP BY c.id
       ORDER BY c.name ASC`
    )
    .all(...params);

  res.json({ month, recap: rows });
});

export default router;
