import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function nextSequenceForMonth(
  tableCol: "invoice_no" | "receipt_no",
  prefix: string
): string {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT ${tableCol} as val FROM spp_payments WHERE ${tableCol} LIKE ? ORDER BY ${tableCol} DESC LIMIT 1`
    )
    .get(`${prefix}%`) as { val: string } | undefined;

  let seq = 1;
  if (row?.val) {
    const tail = Number(row.val.slice(prefix.length));
    if (Number.isFinite(tail)) seq = tail + 1;
  }
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

router.get("/", (req, res) => {
  const month = (req.query.month as string) || currentMonth();
  const status = req.query.status as string | undefined;
  const classId = req.query.class_id as string | undefined;
  const q = req.query.q as string | undefined;

  const db = getDb();
  const conditions = ["p.billing_month = ?"];
  const params: Array<string | number> = [month];

  if (status && status !== "all") {
    conditions.push("p.status = ?");
    params.push(status);
  }
  if (classId && classId !== "all") {
    conditions.push("p.class_id = ?");
    params.push(Number(classId));
  }
  if (q?.trim()) {
    conditions.push(
      "(s.name LIKE ? OR s.nis LIKE ? OR p.invoice_no LIKE ? OR p.receipt_no LIKE ?)"
    );
    const like = `%${q.trim()}%`;
    params.push(like, like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT
        p.*,
        s.nis,
        s.name as student_name,
        s.membership_status,
        s.parent_name,
        s.parent_phone,
        c.name as class_name,
        u.name as recorded_by_name
       FROM spp_payments p
       JOIN students s ON s.id = p.student_id
       JOIN classes c ON c.id = p.class_id
       LEFT JOIN users u ON u.id = p.recorded_by
       WHERE ${conditions.join(" AND ")}
       ORDER BY
         CASE p.status WHEN 'belum_lunas' THEN 0 WHEN 'sebagian' THEN 1 ELSE 2 END,
         s.name ASC`
    )
    .all(...params) as Array<{
    amount: number;
    paid_amount: number;
    status: string;
  }>;

  const summary = {
    total_bills: rows.length,
    total_amount: 0,
    total_paid: 0,
    total_outstanding: 0,
    lunas_count: 0,
    sebagian_count: 0,
    belum_lunas_count: 0,
  };

  for (const r of rows) {
    summary.total_amount += r.amount;
    summary.total_paid += r.paid_amount;
    summary.total_outstanding += Math.max(0, r.amount - r.paid_amount);
    if (r.status === "lunas") summary.lunas_count++;
    else if (r.status === "sebagian") summary.sebagian_count++;
    else summary.belum_lunas_count++;
  }

  res.json({ month, summary, payments: rows });
});

router.post("/generate", (req, res) => {
  const { billing_month, class_id } = req.body as {
    billing_month?: string;
    class_id?: number | "all";
  };

  const month = billing_month?.trim() || currentMonth();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: "Format bulan tagihan harus YYYY-MM." });
    return;
  }

  const db = getDb();
  const conditions = ["s.active = 1", "s.membership_status IN ('aktif', 'cuti')"];
  const params: Array<number> = [];
  if (class_id && class_id !== "all") {
    conditions.push("s.class_id = ?");
    params.push(Number(class_id));
  }

  const students = db
    .prepare(
      `SELECT s.id as student_id, s.class_id, s.membership_status,
        c.monthly_fee, c.leave_fee
       FROM students s
       JOIN classes c ON c.id = s.class_id
       WHERE ${conditions.join(" AND ")}`
    )
    .all(...params) as Array<{
    student_id: number;
    class_id: number;
    membership_status: "aktif" | "cuti";
    monthly_fee: number;
    leave_fee: number;
  }>;

  const monthCompact = month.replace("-", "");
  const checkExisting = db.prepare(
    "SELECT id FROM spp_payments WHERE student_id = ? AND billing_month = ?"
  );
  const insertStmt = db.prepare(
    `INSERT INTO spp_payments
     (invoice_no, student_id, class_id, billing_month, bill_type, amount, paid_amount, status, notes, recorded_by)
     VALUES (?, ?, ?, ?, ?, ?, 0, 'belum_lunas', ?, ?)`
  );

  let createdCount = 0;
  let skippedCount = 0;

  db.exec("BEGIN");
  try {
    const nextSeqStr = nextSequenceForMonth("invoice_no", `INV-${monthCompact}-`);
    let seqNum = Number(nextSeqStr.slice(`INV-${monthCompact}-`.length));

    for (const st of students) {
      const exists = checkExisting.get(st.student_id, month);
      if (exists) {
        skippedCount++;
        continue;
      }
      const invoiceNo = `INV-${monthCompact}-${String(seqNum).padStart(4, "0")}`;
      seqNum++;
      const isCuti = st.membership_status === "cuti";
      const billType = isCuti ? "cuti" : "reguler";
      const amount = isCuti ? st.leave_fee : st.monthly_fee;
      const note = isCuti ? "Tagihan Charge Cuti sesuai kebijakan kelas" : "";

      insertStmt.run(
        invoiceNo,
        st.student_id,
        st.class_id,
        month,
        billType,
        amount,
        note,
        req.user!.id
      );
      createdCount++;
    }
    db.exec("COMMIT");
    res.json({
      ok: true,
      month,
      created_count: createdCount,
      skipped_count: skippedCount,
    });
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
});

router.post("/:id/pay", (req, res) => {
  const id = Number(req.params.id);
  const { pay_amount, payment_method, notes, paid_at } = req.body as {
    pay_amount?: number;
    payment_method?: string;
    notes?: string;
    paid_at?: string;
  };

  const amountToAdd = Number(pay_amount);
  if (!Number.isFinite(amountToAdd) || amountToAdd <= 0) {
    res.status(400).json({ error: "Nominal pembayaran harus lebih dari Rp 0." });
    return;
  }

  const validMethods = new Set(["tunai", "transfer", "qris"]);
  const method = (payment_method || "tunai").toLowerCase();
  if (!validMethods.has(method)) {
    res.status(400).json({ error: "Metode pembayaran harus tunai, transfer, atau qris." });
    return;
  }

  const db = getDb();
  const bill = db
    .prepare("SELECT * FROM spp_payments WHERE id = ?")
    .get(id) as
    | {
        id: number;
        billing_month: string;
        amount: number;
        paid_amount: number;
        receipt_no: string | null;
      }
    | undefined;

  if (!bill) {
    res.status(404).json({ error: "Tagihan SPP tidak ditemukan." });
    return;
  }

  const newPaid = Math.min(bill.amount, bill.paid_amount + Math.round(amountToAdd));
  const newStatus =
    newPaid >= bill.amount ? "lunas" : newPaid > 0 ? "sebagian" : "belum_lunas";
  const monthCompact = bill.billing_month.replace("-", "");
  const receiptNo =
    bill.receipt_no || nextSequenceForMonth("receipt_no", `KW-${monthCompact}-`);

  const now = new Date();
  const timestamp =
    paid_at?.trim() ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")} ${now.toTimeString().slice(0, 8)}`;

  db.prepare(
    `UPDATE spp_payments
     SET paid_amount = ?, status = ?, payment_method = ?, paid_at = ?,
         receipt_no = ?, notes = ?, recorded_by = ?
     WHERE id = ?`
  ).run(
    newPaid,
    newStatus,
    method,
    timestamp,
    receiptNo,
    (notes || "").trim(),
    req.user!.id,
    id
  );

  const updated = db
    .prepare(
      `SELECT p.*, s.nis, s.name as student_name, s.membership_status,
        s.parent_name, s.parent_phone, c.name as class_name, u.name as recorded_by_name
       FROM spp_payments p
       JOIN students s ON s.id = p.student_id
       JOIN classes c ON c.id = p.class_id
       LEFT JOIN users u ON u.id = p.recorded_by
       WHERE p.id = ?`
    )
    .get(id);

  res.json({ payment: updated });
});

router.post("/:id/reset", (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db
    .prepare(
      `UPDATE spp_payments
       SET paid_amount = 0, status = 'belum_lunas', payment_method = '', paid_at = '', receipt_no = NULL, notes = ''
       WHERE id = ?`
    )
    .run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Tagihan tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

router.delete("/:id", (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const bill = db
    .prepare("SELECT paid_amount FROM spp_payments WHERE id = ?")
    .get(id) as { paid_amount: number } | undefined;
  if (!bill) {
    res.status(404).json({ error: "Tagihan tidak ditemukan." });
    return;
  }
  if (bill.paid_amount > 0) {
    res.status(409).json({
      error: "Tagihan yang sudah memiliki pembayaran tidak bisa dihapus. Gunakan Reset jika ingin membatalkan.",
    });
    return;
  }
  db.prepare("DELETE FROM spp_payments WHERE id = ?").run(id);
  res.json({ ok: true });
});

export default router;
