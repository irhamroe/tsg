import { Router } from "express";
import { hashPassword, requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();
router.use(requireAuth);

function generateNextCoachCode(): string {
  const db = getDb();
  const last = db
    .prepare("SELECT code FROM coaches ORDER BY id DESC LIMIT 1")
    .get() as { code: string } | undefined;
  let seq = 1;
  if (last?.code) {
    const num = Number(last.code.replace(/\D/g, ""));
    if (Number.isFinite(num)) seq = num + 1;
  }
  return `PLT-${String(seq).padStart(3, "0")}`;
}

router.get("/", (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, cl.name as assigned_class_name,
        u.id as user_id, u.username as login_username, u.active as login_active
       FROM coaches c
       LEFT JOIN classes cl ON cl.id = c.assigned_class_id
       LEFT JOIN users u ON u.coach_id = c.id AND u.role = 'coach'
       ORDER BY c.active DESC, c.name ASC`
    )
    .all();
  res.json({ coaches: rows });
});

router.get("/me", requireRole("coach"), (req, res) => {
  if (!req.user?.coach_id) {
    res.status(404).json({ error: "Profil pelatih tidak terhubung ke akun ini" });
    return;
  }
  const db = getDb();
  const coach = db
    .prepare(
      `SELECT c.*, cl.name as assigned_class_name,
        u.id as user_id, u.username as login_username, u.active as login_active
       FROM coaches c
       LEFT JOIN classes cl ON cl.id = c.assigned_class_id
       LEFT JOIN users u ON u.coach_id = c.id AND u.role = 'coach'
       WHERE c.id = ?`
    )
    .get(req.user.coach_id);
  if (!coach) {
    res.status(404).json({ error: "Data pelatih tidak ditemukan" });
    return;
  }
  res.json({ coach });
});

router.put("/me", requireRole("coach"), (req, res) => {
  if (!req.user?.coach_id) {
    res.status(404).json({ error: "Profil pelatih tidak terhubung ke akun ini" });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM coaches WHERE id = ?")
    .get(req.user.coach_id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Data pelatih tidak ditemukan" });
    return;
  }

  const { name, phone, specialty, gender, birth_place, birth_date, address, photo_data } =
    req.body ?? {};

  const nextName =
    typeof name === "string" && name.trim() ? name.trim() : String(existing.name ?? "");
  if (!nextName) {
    res.status(400).json({ error: "Nama lengkap wajib diisi" });
    return;
  }
  const nextGender =
    gender === "L" || gender === "P" || gender === ""
      ? gender
      : String(existing.gender ?? "");

  db.exec("BEGIN");
  try {
    db.prepare(
      `UPDATE coaches
       SET name = ?, phone = ?, specialty = ?, gender = ?, birth_place = ?, birth_date = ?, address = ?, photo_data = ?
       WHERE id = ?`
    ).run(
      nextName,
      phone !== undefined ? String(phone).trim() : String(existing.phone ?? ""),
      specialty !== undefined ? String(specialty).trim() : String(existing.specialty ?? ""),
      gender !== undefined ? nextGender : String(existing.gender ?? ""),
      birth_place !== undefined ? String(birth_place).trim() : String(existing.birth_place ?? ""),
      birth_date !== undefined ? String(birth_date).trim() : String(existing.birth_date ?? ""),
      address !== undefined ? String(address).trim() : String(existing.address ?? ""),
      photo_data !== undefined ? String(photo_data) : String(existing.photo_data ?? ""),
      req.user.coach_id
    );

    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(nextName, req.user.id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const updated = db
    .prepare(
      `SELECT c.*, cl.name as assigned_class_name,
        u.id as user_id, u.username as login_username, u.active as login_active
       FROM coaches c
       LEFT JOIN classes cl ON cl.id = c.assigned_class_id
       LEFT JOIN users u ON u.coach_id = c.id AND u.role = 'coach'
       WHERE c.id = ?`
    )
    .get(req.user.coach_id);

  res.json({ coach: updated });
});

router.post("/", requireRole("admin"), (req, res) => {
  const {
    code,
    name,
    phone,
    specialty,
    assigned_class_id,
    photo_data,
    login_username,
    login_password,
  } = req.body as {
    code?: string;
    name?: string;
    phone?: string;
    specialty?: string;
    assigned_class_id?: number | null;
    photo_data?: string;
    login_username?: string;
    login_password?: string;
  };

  if (!name?.trim()) {
    res.status(400).json({ error: "Nama pelatih wajib diisi." });
    return;
  }
  if (login_username?.trim() && (!login_password || login_password.length < 6)) {
    res.status(400).json({
      error: "Password akun pelatih minimal 6 karakter jika membuat akun login.",
    });
    return;
  }

  const db = getDb();
  const finalCode = code?.trim() || generateNextCoachCode();

  db.exec("BEGIN");
  try {
    const result = db
      .prepare(
        `INSERT INTO coaches (code, name, phone, specialty, assigned_class_id, photo_data)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        finalCode,
        name.trim(),
        (phone || "").trim(),
        (specialty || "").trim(),
        assigned_class_id ? Number(assigned_class_id) : null,
        (photo_data || "").trim()
      );
    const coachId = Number(result.lastInsertRowid);

    if (login_username?.trim() && login_password) {
      db.prepare(
        `INSERT INTO users (username, password_hash, role, name, coach_id, student_id)
         VALUES (?, ?, 'coach', ?, ?, NULL)`
      ).run(
        login_username.trim().toLowerCase(),
        hashPassword(login_password),
        name.trim(),
        coachId
      );
    }

    db.exec("COMMIT");

    const created = db
      .prepare(
        `SELECT c.*, cl.name as assigned_class_name,
          u.id as user_id, u.username as login_username, u.active as login_active
         FROM coaches c
         LEFT JOIN classes cl ON cl.id = c.assigned_class_id
         LEFT JOIN users u ON u.coach_id = c.id AND u.role = 'coach'
         WHERE c.id = ?`
      )
      .get(coachId);

    res.status(201).json({ coach: created });
  } catch (err) {
    db.exec("ROLLBACK");
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({
        error: "Kode pelatih atau username login sudah digunakan.",
      });
      return;
    }
    throw err;
  }
});

router.put("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const {
    code,
    name,
    phone,
    specialty,
    assigned_class_id,
    photo_data,
    active,
    login_username,
    login_password,
  } = req.body as {
    code?: string;
    name?: string;
    phone?: string;
    specialty?: string;
    assigned_class_id?: number | null;
    photo_data?: string;
    active?: boolean | number;
    login_username?: string;
    login_password?: string;
  };

  if (!name?.trim()) {
    res.status(400).json({ error: "Nama pelatih wajib diisi." });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id, code, photo_data FROM coaches WHERE id = ?")
    .get(id) as { id: number; code: string; photo_data: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: "Pelatih tidak ditemukan." });
    return;
  }

  const isActive = active === undefined ? 1 : active ? 1 : 0;

  db.exec("BEGIN");
  try {
    db.prepare(
      `UPDATE coaches
       SET code = ?, name = ?, phone = ?, specialty = ?, assigned_class_id = ?, photo_data = ?, active = ?
       WHERE id = ?`
    ).run(
      code?.trim() || existing.code,
      name.trim(),
      (phone || "").trim(),
      (specialty || "").trim(),
      assigned_class_id ? Number(assigned_class_id) : null,
      photo_data !== undefined ? photo_data.trim() : existing.photo_data,
      isActive,
      id
    );

    const linkedUser = db
      .prepare("SELECT id FROM users WHERE coach_id = ? AND role = 'coach'")
      .get(id) as { id: number } | undefined;

    if (linkedUser) {
      db.prepare("UPDATE users SET name = ?, active = ? WHERE id = ?").run(
        name.trim(),
        isActive,
        linkedUser.id
      );
      if (login_username?.trim()) {
        db.prepare("UPDATE users SET username = ? WHERE id = ?").run(
          login_username.trim().toLowerCase(),
          linkedUser.id
        );
      }
      if (login_password && login_password.length >= 6) {
        db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
          hashPassword(login_password),
          linkedUser.id
        );
      }
    } else if (login_username?.trim() && login_password && login_password.length >= 6) {
      db.prepare(
        `INSERT INTO users (username, password_hash, role, name, coach_id, student_id, active)
         VALUES (?, ?, 'coach', ?, ?, NULL, ?)`
      ).run(
        login_username.trim().toLowerCase(),
        hashPassword(login_password),
        name.trim(),
        id,
        isActive
      );
    }

    db.exec("COMMIT");

    const updated = db
      .prepare(
        `SELECT c.*, cl.name as assigned_class_name,
          u.id as user_id, u.username as login_username, u.active as login_active
         FROM coaches c
         LEFT JOIN classes cl ON cl.id = c.assigned_class_id
         LEFT JOIN users u ON u.coach_id = c.id AND u.role = 'coach'
         WHERE c.id = ?`
      )
      .get(id);
    res.json({ coach: updated });
  } catch (err) {
    db.exec("ROLLBACK");
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({
        error: "Kode pelatih atau username login sudah digunakan.",
      });
      return;
    }
    throw err;
  }
});

router.delete("/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM users WHERE coach_id = ? AND role = 'coach'").run(id);
    const info = db.prepare("DELETE FROM coaches WHERE id = ?").run(id);
    if (info.changes === 0) {
      db.exec("ROLLBACK");
      res.status(404).json({ error: "Pelatih tidak ditemukan." });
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
