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
      status: string;
      notes?: string;
    }>;
  };

  const targetDate = date || todayDate();
  if (!Array.isArray(records) || records.length === 0) {
    res.status(400).json({ error: "Data absensi siswa tidak boleh kosong." });
    return;
  }

  for (const item of records) {
    if (!item.student_id || !VALID_STATUSES.has(item.status)) {
      res.status(400).json({
        error: "Status absensi siswa harus salah satu dari: hadir, izin, sakit, alpha.",
      });
      return;
    }
  }

  const db = getDb();
  const findStudent = db.prepare("SELECT id, class_id FROM students WHERE id = ?");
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
       ORDER BY c.name ASC`
    )
    .all(...params) as Array<{ coach_id: number; status: string | null }>;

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
  const upsert = db.prepare(
    `INSERT INTO coach_attendance
     (coach_id, class_id, location, date, status, check_in_time, check_out_time, session_topic, photo_data, check_out_photo_data, notes, recorded_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
     ON CONFLICT(coach_id, date) DO UPDATE SET
       class_id = excluded.class_id,
       location = excluded.location,
       status = excluded.status,
       check_in_time = CASE WHEN excluded.check_in_time != '' THEN excluded.check_in_time ELSE coach_attendance.check_in_time END,
       check_out_time = CASE WHEN excluded.check_out_time != '' THEN excluded.check_out_time ELSE coach_attendance.check_out_time END,
       session_topic = excluded.session_topic,
       photo_data = CASE WHEN excluded.photo_data != '' THEN excluded.photo_data ELSE coach_attendance.photo_data END,
       check_out_photo_data = CASE WHEN excluded.check_out_photo_data != '' THEN excluded.check_out_photo_data ELSE coach_attendance.check_out_photo_data END,
       notes = excluded.notes,
       recorded_by = excluded.recorded_by,
       updated_at = datetime('now', 'localtime')`
  );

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

      upsert.run(
        coach.id,
        item.class_id ? Number(item.class_id) : coach.assigned_class_id,
        (item.location || "Kolam Renang Pusdikarhanud").trim(),
        targetDate,
        item.status,
        checkInTime,
        checkOutTime,
        (item.session_topic || "").trim(),
        checkInPhoto,
        checkOutPhoto,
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
