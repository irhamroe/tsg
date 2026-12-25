import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth, requireRole("parent"));

const DAY_NAMES_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function getWibToday(): { ymd: string; ym: string; dayIndex: number; dayName: string } {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  const dayIndex = wib.getUTCDay();
  return {
    ymd: `${y}-${m}-${d}`,
    ym: `${y}-${m}`,
    dayIndex,
    dayName: DAY_NAMES_ID[dayIndex] || "Senin",
  };
}

function getLatestDateForWeekday(refYmd: string, targetDayName: string): string {
  const targetIdx = DAY_NAMES_ID.indexOf(targetDayName);
  if (targetIdx < 0) return refYmd;
  const [y, m, d] = refYmd.split("-").map(Number);
  const refUtc = new Date(Date.UTC(y, m - 1, d));
  const refDay = refUtc.getUTCDay();
  const diff = (refDay - targetIdx + 7) % 7;
  const matched = new Date(refUtc.getTime() - diff * 24 * 60 * 60 * 1000);
  return `${matched.getUTCFullYear()}-${String(matched.getUTCMonth() + 1).padStart(2, "0")}-${String(
    matched.getUTCDate()
  ).padStart(2, "0")}`;
}

function getWeekdayNameFromYmd(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd || "").slice(0, 10));
  if (!match) return "";
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return DAY_NAMES_ID[dt.getUTCDay()] || "";
}

router.get("/overview", (req, res) => {
  const studentId = req.user?.student_id;
  if (!studentId) {
    res.status(404).json({ error: "Akun orang tua belum terhubung ke data siswa." });
    return;
  }

  const db = getDb();
  const wibToday = getWibToday();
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
    .all(student.class_id) as Array<{
    id: number;
    class_id: number;
    coach_id: number | null;
    day_of_week: string;
    start_time: string;
    end_time: string;
    location: string;
    class_name: string;
    coach_name: string | null;
  }>;

  const allAttendance = db
    .prepare(
      `SELECT sa.id, sa.date, sa.status, sa.notes, sa.updated_at, cl.name as class_name
       FROM student_attendance sa
       JOIN classes cl ON cl.id = sa.class_id
       WHERE sa.student_id = ?
       ORDER BY sa.date DESC`
    )
    .all(studentId) as Array<{
    id: number;
    date: string;
    status: "hadir" | "izin" | "sakit" | "alpha";
    notes: string;
    updated_at: string;
    class_name: string;
  }>;

  const attendanceByDate = new Map(allAttendance.map((a) => [a.date, a]));
  const scheduleByDay = new Map<string, (typeof schedules)[number]>();
  for (const sc of schedules) {
    if (!scheduleByDay.has(sc.day_of_week)) {
      scheduleByDay.set(sc.day_of_week, sc);
    }
  }

  const scheduleAttendance = schedules.map((sc) => {
    const scheduledDate = getLatestDateForWeekday(wibToday.ymd, sc.day_of_week);
    const matchedAtt = attendanceByDate.get(scheduledDate);
    return {
      schedule_id: sc.id,
      day_of_week: sc.day_of_week,
      start_time: sc.start_time,
      end_time: sc.end_time,
      location: sc.location,
      coach_name: sc.coach_name,
      scheduled_date: scheduledDate,
      is_today: sc.day_of_week === wibToday.dayName,
      attendance_status: matchedAtt?.status ?? null,
      attendance_notes: matchedAtt?.notes ?? "",
    };
  });

  const attendance = allAttendance.slice(0, 60).map((a) => {
    const dayName = getWeekdayNameFromYmd(a.date);
    const matchedSchedule = scheduleByDay.get(dayName);
    return {
      ...a,
      day_of_week: dayName,
      schedule_time: matchedSchedule
        ? `${matchedSchedule.start_time} - ${matchedSchedule.end_time} WIB`
        : "",
      schedule_location: matchedSchedule?.location || "",
      coach_name: matchedSchedule?.coach_name || "",
    };
  });

  const attendanceStats = {
    hadir: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
    total_recorded: allAttendance.length,
  };
  const monthlyRecapMap = new Map<
    string,
    { month: string; hadir: number; izin: number; sakit: number; alpha: number; total: number }
  >();
  for (const a of allAttendance) {
    if (a.status === "hadir") attendanceStats.hadir++;
    else if (a.status === "izin") attendanceStats.izin++;
    else if (a.status === "sakit") attendanceStats.sakit++;
    else if (a.status === "alpha") attendanceStats.alpha++;

    const ym = a.date.slice(0, 7);
    const mRecap = monthlyRecapMap.get(ym) ?? {
      month: ym,
      hadir: 0,
      izin: 0,
      sakit: 0,
      alpha: 0,
      total: 0,
    };
    mRecap[a.status]++;
    mRecap.total++;
    monthlyRecapMap.set(ym, mRecap);
  }
  const attendanceMonthlyRecap = Array.from(monthlyRecapMap.values()).sort((a, b) =>
    b.month.localeCompare(a.month)
  );

  const paymentsRaw = db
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
    .all(studentId) as Array<{
    id: number;
    invoice_no: string;
    receipt_no: string | null;
    billing_month: string;
    bill_type: "reguler" | "cuti";
    base_amount: number;
    discount_amount: number;
    amount: number;
    paid_amount: number;
    status: "belum_lunas" | "sebagian" | "lunas";
    payment_method: string;
    paid_at: string;
    notes: string;
  }>;

  const payments = paymentsRaw.map((p) => {
    const dueDate = `${p.billing_month}-10`;
    const remaining = Math.max(0, p.amount - p.paid_amount);
    const isUnpaid = p.status !== "lunas" && remaining > 0;
    const isOverdue = isUnpaid && wibToday.ymd >= dueDate;
    return {
      ...p,
      due_date: dueDate,
      remaining_amount: remaining,
      is_overdue: isOverdue,
    };
  });

  const paymentSummary = {
    total_bills: payments.length,
    total_billed: payments.reduce((sum, p) => sum + p.amount, 0),
    total_discount: payments.reduce((sum, p) => sum + (p.discount_amount || 0), 0),
    total_paid: payments.reduce((sum, p) => sum + p.paid_amount, 0),
    total_outstanding: payments.reduce((sum, p) => sum + p.remaining_amount, 0),
    lunas_count: payments.filter((p) => p.status === "lunas").length,
    unpaid_count: payments.filter((p) => p.status !== "lunas").length,
    overdue_count: payments.filter((p) => p.is_overdue).length,
    due_alerts: payments
      .filter((p) => p.status !== "lunas" && p.remaining_amount > 0)
      .map((p) => ({
        id: p.id,
        invoice_no: p.invoice_no,
        billing_month: p.billing_month,
        due_date: p.due_date,
        remaining_amount: p.remaining_amount,
        status: p.status,
        is_overdue: p.is_overdue,
      })),
  };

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
    today: wibToday.ymd,
    today_day_name: wibToday.dayName,
    student,
    schedules,
    schedule_attendance: scheduleAttendance,
    attendance,
    attendance_stats: attendanceStats,
    attendance_monthly_recap: attendanceMonthlyRecap,
    payments,
    payment_summary: paymentSummary,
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
