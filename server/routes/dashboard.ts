import { Router } from "express";
import { requireAuth } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

function todayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

router.get("/", (req, res) => {
  const date = (req.query.date as string) || todayStr();
  const month = (req.query.month as string) || date.slice(0, 7);
  const db = getDb();

  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM students WHERE active = 1) as active_students,
        (SELECT COUNT(*) FROM coaches WHERE active = 1) as active_coaches,
        (SELECT COUNT(*) FROM classes WHERE active = 1) as active_classes`
    )
    .get() as {
    active_students: number;
    active_coaches: number;
    active_classes: number;
  };

  const studentAttRows = db
    .prepare(
      `SELECT status, COUNT(*) as cnt
       FROM student_attendance
       WHERE date = ?
       GROUP BY status`
    )
    .all(date) as Array<{ status: string; cnt: number }>;

  const studentAttToday = {
    hadir: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
    total_recorded: 0,
  };
  for (const r of studentAttRows) {
    if (r.status === "hadir") studentAttToday.hadir = r.cnt;
    if (r.status === "izin") studentAttToday.izin = r.cnt;
    if (r.status === "sakit") studentAttToday.sakit = r.cnt;
    if (r.status === "alpha") studentAttToday.alpha = r.cnt;
    studentAttToday.total_recorded += r.cnt;
  }

  const coachAttRows = db
    .prepare(
      `SELECT status, COUNT(*) as cnt
       FROM coach_attendance
       WHERE date = ?
       GROUP BY status`
    )
    .all(date) as Array<{ status: string; cnt: number }>;

  const coachAttToday = {
    hadir: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
    total_recorded: 0,
  };
  for (const r of coachAttRows) {
    if (r.status === "hadir") coachAttToday.hadir = r.cnt;
    if (r.status === "izin") coachAttToday.izin = r.cnt;
    if (r.status === "sakit") coachAttToday.sakit = r.cnt;
    if (r.status === "alpha") coachAttToday.alpha = r.cnt;
    coachAttToday.total_recorded += r.cnt;
  }

  let myCoachAttendanceToday = null;
  if (req.user?.coach_id) {
    myCoachAttendanceToday =
      db
        .prepare("SELECT * FROM coach_attendance WHERE coach_id = ? AND date = ?")
        .get(req.user.coach_id, date) || null;
  }

  const classesBreakdown = db
    .prepare(
      `SELECT c.id, c.name, c.schedule_info, c.monthly_fee,
        COUNT(s.id) as student_count
       FROM classes c
       LEFT JOIN students s ON s.class_id = c.id AND s.active = 1
       WHERE c.active = 1
       GROUP BY c.id
       ORDER BY c.monthly_fee ASC`
    )
    .all();

  let sppSummary = null;
  let recentPayments: unknown[] = [];
  let newRegistrationsCount = 0;
  let newRegistrations: unknown[] = [];

  if (req.user?.role === "admin") {
    const regCountRow = db
      .prepare("SELECT COUNT(*) as cnt FROM registrations WHERE status = 'baru'")
      .get() as { cnt: number };
    newRegistrationsCount = regCountRow.cnt;

    if (newRegistrationsCount > 0) {
      newRegistrations = db
        .prepare(
          `SELECT r.id, r.reg_no, r.full_name, r.training_location, r.created_at,
            c.name as desired_class_name
           FROM registrations r
           LEFT JOIN classes c ON c.id = r.desired_class_id
           WHERE r.status = 'baru'
           ORDER BY r.id DESC
           LIMIT 5`
        )
        .all();
    }

    const sppRows = db
      .prepare(
        `SELECT amount, paid_amount, status
         FROM spp_payments
         WHERE billing_month = ?`
      )
      .all(month) as Array<{ amount: number; paid_amount: number; status: string }>;

    const sSum = {
      month,
      total_bills: sppRows.length,
      total_billed: 0,
      total_collected: 0,
      total_outstanding: 0,
      lunas_count: 0,
      sebagian_count: 0,
      belum_lunas_count: 0,
    };
    for (const r of sppRows) {
      sSum.total_billed += r.amount;
      sSum.total_collected += r.paid_amount;
      sSum.total_outstanding += Math.max(0, r.amount - r.paid_amount);
      if (r.status === "lunas") sSum.lunas_count++;
      else if (r.status === "sebagian") sSum.sebagian_count++;
      else sSum.belum_lunas_count++;
    }
    sppSummary = sSum;

    recentPayments = db
      .prepare(
        `SELECT p.id, p.receipt_no, p.invoice_no, p.billing_month, p.paid_amount,
          p.status, p.payment_method, p.paid_at, s.name as student_name, c.name as class_name
         FROM spp_payments p
         JOIN students s ON s.id = p.student_id
         JOIN classes c ON c.id = p.class_id
         WHERE p.paid_amount > 0
         ORDER BY p.paid_at DESC, p.id DESC
         LIMIT 6`
      )
      .all();
  }

  res.json({
    date,
    month,
    counts,
    student_attendance_today: studentAttToday,
    coach_attendance_today: coachAttToday,
    my_coach_attendance_today: myCoachAttendanceToday,
    classes_breakdown: classesBreakdown,
    spp_summary: sppSummary,
    recent_payments: recentPayments,
    new_registrations_count: newRegistrationsCount,
    new_registrations: newRegistrations,
  });
});

export default router;
