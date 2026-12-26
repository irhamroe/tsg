import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { createStudentLoginIfMissing, getDb } from "../db.js";

const router = Router();

function getSetting(key: string, fallback = ""): string {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM site_settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

function generateNextRegNo(): string {
  const db = getDb();
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const yy = String(wib.getUTCFullYear()).slice(-2);
  const mm = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const prefix = `REG-${yy}${mm}${dd}-`;
  const rows = db
    .prepare("SELECT reg_no FROM registrations WHERE reg_no LIKE ?")
    .all(`${prefix}%`) as Array<{ reg_no: string }>;

  let maxSeq = 0;
  for (const row of rows) {
    const tail = Number(row.reg_no.slice(prefix.length));
    if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

function generateNextNis(): string {
  const db = getDb();
  const year = new Date().getFullYear();
  const prefix = `${year}-`;
  const rows = db
    .prepare("SELECT nis FROM students WHERE nis LIKE ?")
    .all(`${prefix}%`) as Array<{ nis: string }>;

  let maxSeq = 0;
  for (const row of rows) {
    const tail = Number(row.nis.slice(prefix.length));
    if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}

function calculateAgeWib(birthDateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateStr.trim());
  if (!match) return null;
  const birthYear = Number(match[1]);
  const birthMonth = Number(match[2]);
  const birthDay = Number(match[3]);
  if (birthMonth < 1 || birthMonth > 12 || birthDay < 1 || birthDay > 31) {
    return null;
  }

  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const nowYear = wib.getUTCFullYear();
  const nowMonth = wib.getUTCMonth() + 1;
  const nowDay = wib.getUTCDate();

  let age = nowYear - birthYear;
  if (nowMonth < birthMonth || (nowMonth === birthMonth && nowDay < birthDay)) {
    age -= 1;
  }
  return age;
}

// PUBLIC: Submit Formulir Pendaftaran (no auth required)
router.post("/public/registrations", (req, res) => {
  if (getSetting("registration_open", "1") !== "1") {
    res.status(403).json({
      error: getSetting(
        "registration_closed_message",
        "Mohon maaf, pendaftaran belum dibuka. Silakan hubungi Admin melalui WhatsApp."
      ),
    });
    return;
  }

  const {
    full_name,
    nickname,
    gender,
    birth_place,
    birth_date,
    address,
    phone,
    school_origin,
    school_grade,
    shirt_size,
    has_swimming_course,
    training_location,
    student_photo,
    desired_class_id,
    parent_name,
    parent_phone,
  } = req.body as {
    full_name?: string;
    nickname?: string;
    gender?: "L" | "P";
    birth_place?: string;
    birth_date?: string;
    address?: string;
    phone?: string;
    school_origin?: string;
    school_grade?: string;
    shirt_size?: string;
    has_swimming_course?: string;
    training_location?: string;
    student_photo?: string;
    desired_class_id?: number | null;
    parent_name?: string;
    parent_phone?: string;
  };

  if (!full_name?.trim() || !parent_name?.trim() || !parent_phone?.trim()) {
    res.status(400).json({
      error:
        "Nama Lengkap peserta, Nama Ortu/Wali, dan No. Telp/WA Ortu/Wali wajib diisi.",
    });
    return;
  }

  if (!birth_date?.trim()) {
    res.status(400).json({
      error: "Tanggal lahir peserta wajib diisi.",
    });
    return;
  }

  const age = calculateAgeWib(birth_date);
  if (age === null) {
    res.status(400).json({
      error: "Format tanggal lahir tidak valid.",
    });
    return;
  }

  const minAgeRaw = Number(getSetting("registration_min_age", "15"));
  const maxAgeRaw = Number(getSetting("registration_max_age", ""));
  const minAge = Number.isFinite(minAgeRaw) && minAgeRaw > 0 ? Math.floor(minAgeRaw) : 0;
  const maxAge = Number.isFinite(maxAgeRaw) && maxAgeRaw > 0 ? Math.floor(maxAgeRaw) : 0;

  if (minAge > 0 && age < minAge) {
    res.status(400).json({
      error: `Usia Anda kurang dari ${minAge} tahun, kembali lagi jika usia Anda sudah ${minAge} tahun.`,
    });
    return;
  }
  if (maxAge > 0 && age > maxAge) {
    res.status(400).json({
      error: `Mohon maaf, usia Anda melebihi batas maksimal pendaftaran (${maxAge} tahun).`,
    });
    return;
  }

  if (!has_swimming_course?.trim()) {
    res.status(400).json({
      error: "Pertanyaan 'Sudah pernah kursus renang ?' wajib diisi.",
    });
    return;
  }

  const db = getDb();
  const activeLocs = db
    .prepare("SELECT * FROM registration_locations WHERE active = 1")
    .all() as Array<{ id: number; name: string; quota: number | null }>;

  let finalLocation = (training_location || "").trim();
  if (activeLocs.length > 0) {
    if (!finalLocation) {
      res.status(400).json({
        error: "Pilihan lokasi latihan wajib diisi.",
      });
      return;
    }
    const matchedLoc = activeLocs.find((l) => l.name === finalLocation);
    if (!matchedLoc) {
      res.status(400).json({
        error: "Lokasi latihan yang dipilih tidak tersedia.",
      });
      return;
    }
    if (matchedLoc.quota !== null) {
      const cntRow = db
        .prepare(
          "SELECT COUNT(*) as cnt FROM registrations WHERE training_location = ? AND status != 'ditolak'"
        )
        .get(matchedLoc.name) as { cnt: number };
      if (cntRow.cnt >= matchedLoc.quota) {
        res.status(400).json({
          error: `Mohon maaf, kuota pendaftar untuk lokasi ${matchedLoc.name} sudah penuh.`,
        });
        return;
      }
    }
  }

  const regNo = generateNextRegNo();
  const finalGender = gender === "P" ? "P" : "L";

  const info = db
    .prepare(
      `INSERT INTO registrations
       (reg_no, full_name, nickname, gender, birth_place, birth_date, address, phone,
        school_origin, school_grade, shirt_size, has_swimming_course, training_location, student_photo, desired_class_id, parent_name, parent_phone, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'baru')`
    )
    .run(
      regNo,
      full_name.trim(),
      (nickname || "").trim(),
      finalGender,
      (birth_place || "").trim(),
      birth_date.trim(),
      (address || "").trim(),
      (phone || "").trim(),
      (school_origin || "").trim(),
      (school_grade || "").trim(),
      (shirt_size || "").trim(),
      has_swimming_course.trim(),
      finalLocation,
      (student_photo || "").trim(),
      desired_class_id ? Number(desired_class_id) : null,
      parent_name.trim(),
      parent_phone.trim()
    );

  const created = db
    .prepare(
      `SELECT r.*, c.name as desired_class_name, c.monthly_fee as desired_class_monthly_fee
       FROM registrations r
       LEFT JOIN classes c ON c.id = r.desired_class_id
       WHERE r.id = ?`
    )
    .get(Number(info.lastInsertRowid));

  res.status(201).json({
    registration: created,
    message: getSetting(
      "registration_success_message",
      "Formulir pendaftaran berhasil dikirim."
    ),
  });
});

// ADMIN: List Registrations + Summary + Registration Settings
router.get("/registrations", requireAuth, requireRole("admin"), (req, res) => {
  const { status, q } = req.query as { status?: string; q?: string };
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string> = [];

  if (status && status !== "all") {
    conditions.push("r.status = ?");
    params.push(status);
  }
  if (q?.trim()) {
    conditions.push(
      "(r.full_name LIKE ? OR r.nickname LIKE ? OR r.reg_no LIKE ? OR r.parent_name LIKE ? OR r.school_origin LIKE ?)"
    );
    const like = `%${q.trim()}%`;
    params.push(like, like, like, like, like);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT r.*, c.name as desired_class_name, s.nis as converted_nis,
              (SELECT u.username FROM users u
               WHERE u.student_id = r.converted_student_id AND u.role = 'parent'
               LIMIT 1) as login_username
       FROM registrations r
       LEFT JOIN classes c ON c.id = r.desired_class_id
       LEFT JOIN students s ON s.id = r.converted_student_id
       ${where}
       ORDER BY r.id DESC`
    )
    .all(...params);

  const summaryRows = db
    .prepare("SELECT status, COUNT(*) as cnt FROM registrations GROUP BY status")
    .all() as Array<{ status: string; cnt: number }>;

  const summary = {
    total: 0,
    baru: 0,
    diproses: 0,
    diterima: 0,
    ditolak: 0,
  };
  for (const r of summaryRows) {
    summary.total += r.cnt;
    if (r.status === "baru") summary.baru = r.cnt;
    if (r.status === "diproses") summary.diproses = r.cnt;
    if (r.status === "diterima") summary.diterima = r.cnt;
    if (r.status === "ditolak") summary.ditolak = r.cnt;
  }

  const settings = {
    registration_open: getSetting("registration_open", "1"),
    registration_min_age: getSetting("registration_min_age", "15"),
    registration_max_age: getSetting("registration_max_age", ""),
    announcement_banner_enabled: getSetting("announcement_banner_enabled", "1"),
    announcement_banner: getSetting(
      "announcement_banner",
      "Pendaftaran Siswa Baru Periode 2026/2027 Dibuka! Tersedia Kelas Pemula & Kelas Prestasi."
    ),
    announcement_banner_closed: getSetting(
      "announcement_banner_closed",
      "Pendaftaran Siswa Baru Saat Ini Belum Dibuka. Nantikan informasi pembukaan periode berikutnya!"
    ),
    registration_title: getSetting("registration_title", "Formulir Pendaftaran"),
    registration_subtitle: getSetting("registration_subtitle", ""),
    registration_shirt_sizes: getSetting(
      "registration_shirt_sizes",
      "XS Anak,S Anak,M Anak,L Anak,XL Anak,S Dewasa,M Dewasa,L Dewasa,XL Dewasa"
    ),
    registration_success_message: getSetting("registration_success_message", ""),
    registration_closed_message: getSetting(
      "registration_closed_message",
      "Pendaftaran siswa baru saat ini belum dibuka. Silakan pantau pengumuman di website atau hubungi Admin melalui WhatsApp untuk informasi jadwal gelombang berikutnya."
    ),
    registration_payment_instruction: getSetting(
      "registration_payment_instruction",
      "Silahkan melakukan pembayaran biaya pendaftaran ke :"
    ),
    registration_payment_bank_name: getSetting(
      "registration_payment_bank_name",
      "Bank BNI"
    ),
    registration_payment_bank_logo: getSetting(
      "registration_payment_bank_logo",
      "/logo-bni.png"
    ),
    registration_payment_account_number: getSetting(
      "registration_payment_account_number",
      "0584903201"
    ),
    registration_payment_account_holder: getSetting(
      "registration_payment_account_holder",
      "Ahmad Muhajir"
    ),
    registration_payment_accounts: getSetting(
      "registration_payment_accounts",
      JSON.stringify([
        {
          bank_name: getSetting("registration_payment_bank_name", "Bank BNI"),
          bank_logo: getSetting("registration_payment_bank_logo", "/logo-bni.png"),
          account_number: getSetting(
            "registration_payment_account_number",
            "0584903201"
          ),
          account_holder: getSetting(
            "registration_payment_account_holder",
            "Ahmad Muhajir"
          ),
        },
      ])
    ),
    registration_payment_fee_amount: getSetting(
      "registration_payment_fee_amount",
      "150000"
    ),
    registration_payment_shirt_fee: getSetting(
      "registration_payment_shirt_fee",
      "0"
    ),
    registration_payment_whatsapp: getSetting("registration_payment_whatsapp", ""),
  };

  const locations = db
    .prepare(
      `SELECT l.id, l.name, l.address, l.quota, l.active,
        (SELECT COUNT(*) FROM registrations r
         WHERE r.training_location = l.name AND r.status != 'ditolak') as registered_count
       FROM registration_locations l
       ORDER BY l.id ASC`
    )
    .all()
    .map((row: Record<string, unknown>) => {
      const quota = row.quota === null || row.quota === undefined ? null : Number(row.quota);
      const registered = Number(row.registered_count || 0);
      return {
        ...row,
        quota,
        registered_count: registered,
        remaining_quota: quota === null ? null : Math.max(0, quota - registered),
      };
    });

  res.json({ registrations: rows, summary, settings, locations });
});

// ADMIN: Manage Training Locations & Quotas
router.post(
  "/registrations/locations",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const { name, address, quota } = req.body as {
      name?: string;
      address?: string;
      quota?: number | string | null;
    };
    if (!name?.trim()) {
      res.status(400).json({ error: "Nama lokasi latihan wajib diisi." });
      return;
    }
    const parsedQuota =
      quota === "" || quota === null || quota === undefined
        ? null
        : Math.max(0, Math.floor(Number(quota)));
    if (parsedQuota !== null && !Number.isFinite(parsedQuota)) {
      res.status(400).json({ error: "Kuota harus berupa angka." });
      return;
    }

    const db = getDb();
    try {
      const info = db
        .prepare(
          "INSERT INTO registration_locations (name, address, quota, active) VALUES (?, ?, ?, 1)"
        )
        .run(name.trim(), (address || "").trim(), parsedQuota);
      const created = db
        .prepare("SELECT * FROM registration_locations WHERE id = ?")
        .get(Number(info.lastInsertRowid));
      res.status(201).json({ location: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("UNIQUE")) {
        res.status(409).json({ error: "Nama lokasi latihan sudah ada." });
        return;
      }
      throw err;
    }
  }
);

router.put(
  "/registrations/locations/:id",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const id = Number(req.params.id);
    const { name, address, quota, active } = req.body as {
      name?: string;
      address?: string;
      quota?: number | string | null;
      active?: boolean | number;
    };
    if (!name?.trim()) {
      res.status(400).json({ error: "Nama lokasi latihan wajib diisi." });
      return;
    }
    const parsedQuota =
      quota === "" || quota === null || quota === undefined
        ? null
        : Math.max(0, Math.floor(Number(quota)));
    if (parsedQuota !== null && !Number.isFinite(parsedQuota)) {
      res.status(400).json({ error: "Kuota harus berupa angka." });
      return;
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT id, name FROM registration_locations WHERE id = ?")
      .get(id) as { id: number; name: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: "Lokasi latihan tidak ditemukan." });
      return;
    }

    db.exec("BEGIN");
    try {
      db.prepare(
        `UPDATE registration_locations
         SET name = ?, address = ?, quota = ?, active = ?
         WHERE id = ?`
      ).run(
        name.trim(),
        (address || "").trim(),
        parsedQuota,
        active === undefined ? 1 : active ? 1 : 0,
        id
      );

      if (existing.name !== name.trim()) {
        db.prepare(
          "UPDATE registrations SET training_location = ? WHERE training_location = ?"
        ).run(name.trim(), existing.name);
      }
      db.exec("COMMIT");
      const updated = db
        .prepare("SELECT * FROM registration_locations WHERE id = ?")
        .get(id);
      res.json({ location: updated });
    } catch (err) {
      db.exec("ROLLBACK");
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("UNIQUE")) {
        res.status(409).json({ error: "Nama lokasi latihan sudah digunakan." });
        return;
      }
      throw err;
    }
  }
);

router.delete(
  "/registrations/locations/:id",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const info = db
      .prepare("DELETE FROM registration_locations WHERE id = ?")
      .run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: "Lokasi latihan tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  }
);

// ADMIN: Update Registration Settings
router.put(
  "/registrations/settings",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const allowedKeys = [
      "registration_open",
      "registration_min_age",
      "registration_max_age",
      "announcement_banner_enabled",
      "announcement_banner",
      "announcement_banner_closed",
      "registration_title",
      "registration_subtitle",
      "registration_shirt_sizes",
      "registration_success_message",
      "registration_closed_message",
      "registration_payment_instruction",
      "registration_payment_bank_name",
      "registration_payment_bank_logo",
      "registration_payment_account_number",
      "registration_payment_account_holder",
      "registration_payment_accounts",
      "registration_payment_fee_amount",
      "registration_payment_shirt_fee",
      "registration_payment_whatsapp",
    ];
    const body = req.body as Record<string, string>;

    for (const feeKey of [
      "registration_payment_fee_amount",
      "registration_payment_shirt_fee",
    ]) {
      const raw = body[feeKey];
      if (raw !== undefined && raw.trim() !== "") {
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) {
          res.status(400).json({
            error: "Nominal biaya pendaftaran dan kaos club harus berupa angka positif atau 0.",
          });
          return;
        }
      }
    }

    if (body.registration_payment_accounts !== undefined) {
      try {
        const parsed = JSON.parse(body.registration_payment_accounts);
        if (!Array.isArray(parsed)) {
          res.status(400).json({
            error: "Format daftar rekening pembayaran tidak valid.",
          });
          return;
        }
      } catch {
        res.status(400).json({
          error: "Format JSON daftar rekening pembayaran tidak valid.",
        });
        return;
      }
    }

    const minVal = body.registration_min_age?.trim()
      ? Number(body.registration_min_age)
      : 0;
    const maxVal = body.registration_max_age?.trim()
      ? Number(body.registration_max_age)
      : 0;
    if (
      (body.registration_min_age !== undefined &&
        body.registration_min_age.trim() !== "" &&
        (!Number.isFinite(minVal) || minVal < 0)) ||
      (body.registration_max_age !== undefined &&
        body.registration_max_age.trim() !== "" &&
        (!Number.isFinite(maxVal) || maxVal < 0))
    ) {
      res.status(400).json({
        error: "Usia minimal dan maksimal harus berupa angka positif.",
      });
      return;
    }
    if (minVal > 0 && maxVal > 0 && minVal > maxVal) {
      res.status(400).json({
        error: "Usia minimal tidak boleh lebih besar dari usia maksimal.",
      });
      return;
    }
    const db = getDb();
    const upsert = db.prepare(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES (?, ?, datetime('now', 'localtime'))
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = datetime('now', 'localtime')`
    );

    db.exec("BEGIN");
    try {
      for (const k of allowedKeys) {
        if (typeof body[k] === "string") {
          upsert.run(k, body[k].trim());
        }
      }
      db.exec("COMMIT");
      res.json({ ok: true });
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
);

// ADMIN: Update Status / Notes
router.put(
  "/registrations/:id",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const id = Number(req.params.id);
    const { status, admin_notes } = req.body as {
      status?: string;
      admin_notes?: string;
    };
    const valid = new Set(["baru", "diproses", "diterima", "ditolak"]);
    if (!status || !valid.has(status)) {
      res.status(400).json({ error: "Status pendaftaran tidak valid." });
      return;
    }

    const db = getDb();
    const info = db
      .prepare(
        "UPDATE registrations SET status = ?, admin_notes = ? WHERE id = ?"
      )
      .run(status, (admin_notes || "").trim(), id);
    if (info.changes === 0) {
      res.status(404).json({ error: "Data pendaftaran tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  }
);

// ADMIN: Approve & Convert Registration into Active Student
router.post(
  "/registrations/:id/approve",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const id = Number(req.params.id);
    const { class_id, level_name, admin_notes } = req.body as {
      class_id?: number;
      level_name?: string;
      admin_notes?: string;
    };

    const db = getDb();
    const reg = db
      .prepare("SELECT * FROM registrations WHERE id = ?")
      .get(id) as
      | {
          id: number;
          reg_no: string;
          full_name: string;
          nickname: string;
          gender: "L" | "P";
          birth_place: string;
          birth_date: string;
          address: string;
          phone: string;
          school_origin: string;
          school_grade: string;
          shirt_size: string;
          has_swimming_course: string;
          training_location: string;
          student_photo: string;
          desired_class_id: number | null;
          parent_name: string;
          parent_phone: string;
          converted_student_id: number | null;
        }
      | undefined;

    if (!reg) {
      res.status(404).json({ error: "Data pendaftaran tidak ditemukan." });
      return;
    }
    if (reg.converted_student_id) {
      res.status(409).json({
        error: "Pendaftar ini sudah dikonversi menjadi siswa aktif.",
      });
      return;
    }

    const fallbackClass = db
      .prepare("SELECT id FROM classes WHERE active = 1 ORDER BY id ASC LIMIT 1")
      .get() as { id: number } | undefined;

    const targetClassId = Number(
      class_id || reg.desired_class_id || fallbackClass?.id
    );
    if (!targetClassId) {
      res.status(400).json({ error: "Pilih kategori kelas renang terlebih dahulu." });
      return;
    }

    const niaFromRegNo = reg.reg_no.replace(/^REG-?/i, "").trim();
    const existingWithRegNo = db
      .prepare("SELECT id FROM students WHERE nis = ?")
      .get(niaFromRegNo) as { id: number } | undefined;
    const nis =
      existingWithRegNo || !niaFromRegNo ? generateNextNis() : niaFromRegNo;
    const noteParts = [
      reg.nickname ? `Panggilan: ${reg.nickname}` : "",
      reg.birth_place ? `Tempat Lahir: ${reg.birth_place}` : "",
      reg.school_origin ? `Sekolah: ${reg.school_origin} (${reg.school_grade || "-"})` : "",
      reg.shirt_size ? `Ukuran Kaos: ${reg.shirt_size}` : "",
      reg.has_swimming_course ? `Sudah Pernah Kursus Renang: ${reg.has_swimming_course}` : "",
      reg.training_location ? `Lokasi Latihan: ${reg.training_location}` : "",
      reg.address ? `Alamat: ${reg.address}` : "",
    ].filter(Boolean);

    db.exec("BEGIN");
    try {
      const stuInfo = db
        .prepare(
          `INSERT INTO students
           (nis, name, nickname, gender, birth_place, birth_date, address, school_origin, school_grade,
            shirt_size, has_swimming_course, student_photo, parent_name, parent_phone, class_id,
            learning_period, level_name, training_location, membership_status, join_date, active, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Periode 2027', ?, ?, 'aktif', date('now', 'localtime'), 1, ?)`
        )
        .run(
          nis,
          reg.full_name,
          reg.nickname || "",
          reg.gender,
          reg.birth_place || "",
          reg.birth_date || "",
          reg.address || "",
          reg.school_origin || "",
          reg.school_grade || "",
          reg.shirt_size || "",
          reg.has_swimming_course || "",
          reg.student_photo || "",
          reg.parent_name,
          reg.parent_phone || reg.phone,
          targetClassId,
          (level_name || "Pemula").trim(),
          reg.training_location || "",
          noteParts.join(" | ")
        );
      const studentId = Number(stuInfo.lastInsertRowid);
      const login = createStudentLoginIfMissing(
        db,
        studentId,
        nis,
        reg.full_name,
        "123456"
      );

      db.prepare(
        `UPDATE registrations
         SET status = 'diterima', converted_student_id = ?, admin_notes = ?
         WHERE id = ?`
      ).run(
        studentId,
        (
          admin_notes ||
          `Diterima dengan NIA ${nis} (Login: ${login.username})`
        ).trim(),
        id
      );

      db.exec("COMMIT");
      res.json({
        ok: true,
        student_id: studentId,
        nis,
        username: login.username,
        account_created: login.created,
        default_password: login.created ? "123456" : undefined,
      });
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
);

// ADMIN: Delete Registration
router.delete(
  "/registrations/:id",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const info = db.prepare("DELETE FROM registrations WHERE id = ?").run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: "Data pendaftaran tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  }
);

export default router;
