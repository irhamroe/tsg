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

router.post("/", requireRole("admin"), (req, res) => {
  const {
    code,
    name,
    phone,
    specialty,
    assigned_class_id,
    login_username,
    login_password,
  } = req.body as {
    code?: string;
    name?: string;
    phone?: string;
    specialty?: string;
    assigned_class_id?: number | null;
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
        `INSERT INTO coaches (code, name, phone, specialty, assigned_class_id)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        finalCode,
        name.trim(),
        (phone || "").trim(),
        (specialty || "").trim(),
        assigned_class_id ? Number(assigned_class_id) : null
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
    active,
    login_username,
    login_password,
  } = req.body as {
    code?: string;
    name?: string;
    phone?: string;
    specialty?: string;
    assigned_class_id?: number | null;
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
    .prepare("SELECT id, code FROM coaches WHERE id = ?")
    .get(id) as { id: number; code: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: "Pelatih tidak ditemukan." });
    return;
  }

  const isActive = active === undefined ? 1 : active ? 1 : 0;

  db.exec("BEGIN");
  try {
    db.prepare(
      `UPDATE coaches
       SET code = ?, name = ?, phone = ?, specialty = ?, assigned_class_id = ?, active = ?
       WHERE id = ?`
    ).run(
      code?.trim() || existing.code,
      name.trim(),
      (phone || "").trim(),
      (specialty || "").trim(),
      assigned_class_id ? Number(assigned_class_id) : null,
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
