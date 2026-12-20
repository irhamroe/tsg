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
    discount_amount?: number;
    paid_amount: number;
    status: string;
  }>;

  const summary = {
    total_bills: rows.length,
    total_amount: 0,
    total_discount: 0,
    total_paid: 0,
    total_outstanding: 0,
    lunas_count: 0,
    sebagian_count: 0,
    belum_lunas_count: 0,
  };

  for (const r of rows) {
    summary.total_amount += r.amount;
    summary.total_discount += Number(r.discount_amount ?? 0);
    summary.total_paid += r.paid_amount;
    summary.total_outstanding += Math.max(0, r.amount - r.paid_amount);
    if (r.status === "lunas") summary.lunas_count++;
    else if (r.status === "sebagian") summary.sebagian_count++;
    else summary.belum_lunas_count++;
  }

  res.json({ month, summary, payments: rows });
});

router.get("/preview", (req, res) => {
  const month = ((req.query.month as string) || currentMonth()).trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: "Format bulan tagihan harus YYYY-MM." });
    return;
  }

  const classId = req.query.class_id as string | undefined;
  const db = getDb();
  const conditions = ["s.active = 1", "s.membership_status IN ('aktif', 'cuti')"];
  const params: Array<number> = [];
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
        s.class_id,
        c.name as class_name,
        s.membership_status,
        c.monthly_fee,
        c.leave_fee,
        p.id as existing_payment_id,
        p.invoice_no as existing_invoice_no,
        p.discount_amount as existing_discount_amount,
        p.amount as existing_amount,
        p.status as existing_status
       FROM students s
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN spp_payments p ON p.student_id = s.id AND p.billing_month = ?
       WHERE ${conditions.join(" AND ")}
       ORDER BY s.name ASC`
    )
    .all(month, ...params) as Array<{
    student_id: number;
    nis: string;
    student_name: string;
    class_id: number;
    class_name: string;
    membership_status: "aktif" | "cuti";
    monthly_fee: number;
    leave_fee: number;
    existing_payment_id: number | null;
    existing_invoice_no: string | null;
    existing_discount_amount: number | null;
    existing_amount: number | null;
    existing_status: string | null;
  }>;

  const items = rows.map((row) => {
    const isCuti = row.membership_status === "cuti";
    return {
      student_id: row.student_id,
      nis: row.nis,
      student_name: row.student_name,
      class_id: row.class_id,
      class_name: row.class_name,
      membership_status: row.membership_status,
      bill_type: isCuti ? ("cuti" as const) : ("reguler" as const),
      base_amount: isCuti ? row.leave_fee : row.monthly_fee,
      already_generated: Boolean(row.existing_payment_id),
      existing_invoice_no: row.existing_invoice_no,
      existing_discount_amount: row.existing_discount_amount ?? 0,
      existing_amount: row.existing_amount,
      existing_status: row.existing_status,
    };
  });

  res.json({ month, items });
});

router.post("/generate", (req, res) => {
  const { billing_month, class_id, items } = req.body as {
    billing_month?: string;
    class_id?: number | "all";
    items?: Array<{
      student_id: number;
      discount_amount?: number;
      notes?: string;
    }>;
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

  const customItemMap = new Map<
    number,
    { discount_amount: number; notes: string }
  >();
  if (Array.isArray(items)) {
    for (const item of items) {
      const sid = Number(item?.student_id);
      if (!Number.isFinite(sid) || sid <= 0) continue;
      customItemMap.set(sid, {
        discount_amount: Math.max(0, Math.round(Number(item.discount_amount ?? 0) || 0)),
        notes: typeof item.notes === "string" ? item.notes.trim() : "",
      });
    }
  }

  const monthCompact = month.replace("-", "");
  const checkExisting = db.prepare(
    "SELECT id FROM spp_payments WHERE student_id = ? AND billing_month = ?"
  );
  const insertStmt = db.prepare(
    `INSERT INTO spp_payments
     (invoice_no, student_id, class_id, billing_month, bill_type, base_amount, discount_amount, amount, paid_amount, status, notes, recorded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
  );

  let createdCount = 0;
  let skippedCount = 0;

  db.exec("BEGIN");
  try {
    const nextSeqStr = nextSequenceForMonth("invoice_no", `INV-${monthCompact}-`);
    let seqNum = Number(nextSeqStr.slice(`INV-${monthCompact}-`.length));

    for (const st of students) {
      if (Array.isArray(items) && !customItemMap.has(st.student_id)) {
        continue;
      }
      const exists = checkExisting.get(st.student_id, month);
      if (exists) {
        skippedCount++;
        continue;
      }
      const invoiceNo = `INV-${monthCompact}-${String(seqNum).padStart(4, "0")}`;
      seqNum++;
      const isCuti = st.membership_status === "cuti";
      const billType = isCuti ? "cuti" : "reguler";
      const baseAmount = isCuti ? st.leave_fee : st.monthly_fee;
      const custom = customItemMap.get(st.student_id);
      const discountAmount = custom
        ? Math.min(baseAmount, Math.max(0, custom.discount_amount))
        : 0;
      const netAmount = Math.max(0, baseAmount - discountAmount);
      const status = netAmount === 0 ? "lunas" : "belum_lunas";
      const noteParts: string[] = [];
      if (isCuti) noteParts.push("Tagihan Charge Cuti sesuai kebijakan kelas");
      if (discountAmount > 0) {
        noteParts.push(
          custom?.notes
            ? `Diskon SPP: ${custom.notes}`
            : "Mendapat potongan/diskon SPP"
        );
      } else if (custom?.notes) {
        noteParts.push(custom.notes);
      }

      insertStmt.run(
        invoiceNo,
        st.student_id,
        st.class_id,
        month,
        billType,
        baseAmount,
        discountAmount,
        netAmount,
        status,
        noteParts.join(" | "),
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

router.put("/:id/discount", (req, res) => {
  const id = Number(req.params.id);
  const { discount_amount, notes } = req.body as {
    discount_amount?: number;
    notes?: string;
  };

  const parsedDiscount = Math.round(Number(discount_amount ?? 0));
  if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
    res.status(400).json({ error: "Nominal diskon tidak valid." });
    return;
  }

  const db = getDb();
  const bill = db
    .prepare("SELECT * FROM spp_payments WHERE id = ?")
    .get(id) as
    | {
        id: number;
        base_amount: number;
        discount_amount: number;
        amount: number;
        paid_amount: number;
        notes: string;
      }
    | undefined;

  if (!bill) {
    res.status(404).json({ error: "Tagihan SPP tidak ditemukan." });
    return;
  }

  const baseAmount =
    bill.base_amount > 0
      ? bill.base_amount
      : bill.amount + (bill.discount_amount || 0);

  if (parsedDiscount > baseAmount) {
    res.status(400).json({
      error: "Nominal diskon tidak boleh melebihi tarif dasar tagihan.",
    });
    return;
  }

  const netAmount = Math.max(0, baseAmount - parsedDiscount);
  if (netAmount < bill.paid_amount) {
    res.status(400).json({
      error:
        "Nominal diskon menyebabkan tagihan lebih kecil dari jumlah yang sudah terbayar.",
    });
    return;
  }

  const newStatus =
    netAmount === 0 || bill.paid_amount >= netAmount
      ? "lunas"
      : bill.paid_amount > 0
      ? "sebagian"
      : "belum_lunas";

  const nextNotes =
    notes !== undefined
      ? notes.trim()
      : parsedDiscount > 0 && !bill.notes
      ? "Mendapat potongan/diskon SPP"
      : bill.notes;

  db.prepare(
    `UPDATE spp_payments
     SET base_amount = ?, discount_amount = ?, amount = ?, status = ?, notes = ?, recorded_by = ?
     WHERE id = ?`
  ).run(
    baseAmount,
    parsedDiscount,
    netAmount,
    newStatus,
    nextNotes,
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
