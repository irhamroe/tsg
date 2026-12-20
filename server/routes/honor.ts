import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);
router.use(requireRole("admin"));

function currentYm(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function getHonorRowsForMonth(month: string) {
  const db = getDb();
  return db
    .prepare(
      `SELECT
        c.id as coach_id,
        c.code as coach_code,
        c.name as coach_name,
        c.specialty,
        c.session_rate as default_rate,
        COALESCE(att.hadir_count, 0) as attended_sessions,
        h.id as honor_id,
        COALESCE(h.sessions_count, COALESCE(att.hadir_count, 0)) as sessions_count,
        COALESCE(h.rate_per_session, c.session_rate, 100000) as rate_per_session,
        COALESCE(h.bonus, 0) as bonus,
        COALESCE(h.kord_pemula, 0) as kord_pemula,
        COALESCE(h.kord_prestasi, 0) as kord_prestasi,
        COALESCE(h.pendamping_fisik_prestasi, 0) as pendamping_fisik_prestasi,
        COALESCE(h.konsumsi_sabtu_minggu, 0) as konsumsi_sabtu_minggu,
        COALESCE(h.deduction, 0) as deduction,
        COALESCE(
          h.total_amount,
          (COALESCE(att.hadir_count, 0) * COALESCE(c.session_rate, 100000))
        ) as total_amount,
        COALESCE(h.status, 'draft') as status,
        COALESCE(h.paid_at, '') as paid_at,
        COALESCE(h.notes, '') as notes,
        CASE WHEN h.id IS NOT NULL THEN 1 ELSE 0 END as is_saved
       FROM coaches c
       LEFT JOIN (
         SELECT coach_id, COUNT(*) as hadir_count
         FROM coach_attendance
         WHERE date LIKE ? AND status = 'hadir'
         GROUP BY coach_id
       ) att ON att.coach_id = c.id
       LEFT JOIN coach_honorariums h
         ON h.coach_id = c.id AND h.period_month = ?
       WHERE c.active = 1 OR h.id IS NOT NULL
       ORDER BY c.name ASC`
    )
    .all(`${month}-%`, month);
}

router.get("/", (req, res) => {
  const month = String(req.query.month || currentYm());
  const rows = getHonorRowsForMonth(month);
  res.json({ month, items: rows });
});

router.post("/generate", (req, res) => {
  const month = String((req.body as { month?: string })?.month || currentYm());
  const db = getDb();

  const coaches = db
    .prepare(
      `SELECT c.id, COALESCE(c.session_rate, 100000) as session_rate,
        COALESCE(att.hadir_count, 0) as hadir_count
       FROM coaches c
       LEFT JOIN (
         SELECT coach_id, COUNT(*) as hadir_count
         FROM coach_attendance
         WHERE date LIKE ? AND status = 'hadir'
         GROUP BY coach_id
       ) att ON att.coach_id = c.id
       WHERE c.active = 1`
    )
    .all(`${month}-%`) as Array<{
    id: number;
    session_rate: number;
    hadir_count: number;
  }>;

  db.exec("BEGIN");
  try {
    for (const c of coaches) {
      const existing = db
        .prepare(
          `SELECT id, rate_per_session, bonus, kord_pemula, kord_prestasi,
            pendamping_fisik_prestasi, konsumsi_sabtu_minggu, deduction, status
           FROM coach_honorariums WHERE coach_id = ? AND period_month = ?`
        )
        .get(c.id, month) as
        | {
            id: number;
            rate_per_session: number;
            bonus: number;
            kord_pemula: number;
            kord_prestasi: number;
            pendamping_fisik_prestasi: number;
            konsumsi_sabtu_minggu: number;
            deduction: number;
            status: "draft" | "dibayar";
          }
        | undefined;

      if (!existing) {
        const total = c.hadir_count * c.session_rate;
        db.prepare(
          `INSERT INTO coach_honorariums
            (coach_id, period_month, sessions_count, rate_per_session, bonus,
             kord_pemula, kord_prestasi, pendamping_fisik_prestasi, konsumsi_sabtu_minggu,
             deduction, total_amount, status, recorded_by)
           VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, ?, 'draft', ?)`
        ).run(c.id, month, c.hadir_count, c.session_rate, total, req.user!.id);
      } else if (existing.status !== "dibayar") {
        const total = Math.max(
          0,
          c.hadir_count * existing.rate_per_session +
            existing.bonus +
            (existing.kord_pemula ?? 0) +
            (existing.kord_prestasi ?? 0) +
            (existing.pendamping_fisik_prestasi ?? 0) +
            (existing.konsumsi_sabtu_minggu ?? 0) -
            existing.deduction
        );
        db.prepare(
          `UPDATE coach_honorariums
           SET sessions_count = ?, total_amount = ?, recorded_by = ?
           WHERE id = ?`
        ).run(c.hadir_count, total, req.user!.id, existing.id);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  res.json({ month, items: getHonorRowsForMonth(month) });
});

router.put("/:coachId", (req, res) => {
  const coachId = Number(req.params.coachId);
  const {
    period_month,
    sessions_count,
    rate_per_session,
    bonus,
    kord_pemula,
    kord_prestasi,
    pendamping_fisik_prestasi,
    konsumsi_sabtu_minggu,
    deduction,
    status,
    notes,
    update_default_rate,
  } = req.body as {
    period_month?: string;
    sessions_count?: number;
    rate_per_session?: number;
    bonus?: number;
    kord_pemula?: number;
    kord_prestasi?: number;
    pendamping_fisik_prestasi?: number;
    konsumsi_sabtu_minggu?: number;
    deduction?: number;
    status?: "draft" | "dibayar";
    notes?: string;
    update_default_rate?: boolean;
  };

  const month = String(period_month || currentYm());
  const sessions = Math.max(0, Math.floor(Number(sessions_count ?? 0)));
  const rate = Math.max(0, Math.floor(Number(rate_per_session ?? 100000)));
  const bonusVal = Math.max(0, Math.floor(Number(bonus ?? 0)));
  const kordPemulaVal = Math.max(0, Math.floor(Number(kord_pemula ?? 0)));
  const kordPrestasiVal = Math.max(0, Math.floor(Number(kord_prestasi ?? 0)));
  const pendampingFisikVal = Math.max(
    0,
    Math.floor(Number(pendamping_fisik_prestasi ?? 0))
  );
  const konsumsiSabtuMingguVal = Math.max(
    0,
    Math.floor(Number(konsumsi_sabtu_minggu ?? 0))
  );
  const deductionVal = Math.max(0, Math.floor(Number(deduction ?? 0)));
  const total = Math.max(
    0,
    sessions * rate +
      bonusVal +
      kordPemulaVal +
      kordPrestasiVal +
      pendampingFisikVal +
      konsumsiSabtuMingguVal -
      deductionVal
  );
  const nextStatus = status === "dibayar" ? "dibayar" : "draft";
  const paidAt =
    nextStatus === "dibayar" ? new Date().toISOString().slice(0, 10) : "";

  const db = getDb();
  const coach = db.prepare("SELECT id FROM coaches WHERE id = ?").get(coachId);
  if (!coach) {
    res.status(404).json({ error: "Pelatih tidak ditemukan." });
    return;
  }

  db.exec("BEGIN");
  try {
    if (update_default_rate) {
      db.prepare("UPDATE coaches SET session_rate = ? WHERE id = ?").run(
        rate,
        coachId
      );
    }

    const existing = db
      .prepare(
        "SELECT id, paid_at FROM coach_honorariums WHERE coach_id = ? AND period_month = ?"
      )
      .get(coachId, month) as { id: number; paid_at: string } | undefined;

    if (existing) {
      const finalPaidAt =
        nextStatus === "dibayar" ? existing.paid_at || paidAt : "";
      db.prepare(
        `UPDATE coach_honorariums
         SET sessions_count = ?, rate_per_session = ?, bonus = ?,
             kord_pemula = ?, kord_prestasi = ?, pendamping_fisik_prestasi = ?, konsumsi_sabtu_minggu = ?,
             deduction = ?, total_amount = ?, status = ?, paid_at = ?, notes = ?, recorded_by = ?
         WHERE id = ?`
      ).run(
        sessions,
        rate,
        bonusVal,
        kordPemulaVal,
        kordPrestasiVal,
        pendampingFisikVal,
        konsumsiSabtuMingguVal,
        deductionVal,
        total,
        nextStatus,
        finalPaidAt,
        (notes || "").trim(),
        req.user!.id,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO coach_honorariums
          (coach_id, period_month, sessions_count, rate_per_session, bonus,
           kord_pemula, kord_prestasi, pendamping_fisik_prestasi, konsumsi_sabtu_minggu,
           deduction, total_amount, status, paid_at, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        coachId,
        month,
        sessions,
        rate,
        bonusVal,
        kordPemulaVal,
        kordPrestasiVal,
        pendampingFisikVal,
        konsumsiSabtuMingguVal,
        deductionVal,
        total,
        nextStatus,
        paidAt,
        (notes || "").trim(),
        req.user!.id
      );
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  res.json({ ok: true, items: getHonorRowsForMonth(month) });
});

export default router;
