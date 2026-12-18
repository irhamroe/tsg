import { Router } from "express";
import { hashPassword, requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

type UserRole = "admin" | "coach" | "parent";

const router = Router();
router.use(requireAuth);
router.use(requireRole("admin"));

const VALID_ROLES: UserRole[] = ["admin", "coach", "parent"];

router.get("/", (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.role, u.name, u.coach_id, u.student_id, u.active, u.created_at,
        c.name as coach_name, c.code as coach_code,
        s.name as student_name, s.nis as student_nis
       FROM users u
       LEFT JOIN coaches c ON c.id = u.coach_id
       LEFT JOIN students s ON s.id = u.student_id
       ORDER BY
         CASE u.role WHEN 'admin' THEN 1 WHEN 'coach' THEN 2 ELSE 3 END ASC,
         u.active DESC,
         u.name ASC`
    )
    .all();
  res.json({ users: rows });
});

router.post("/", (req, res) => {
  const { username, password, role, name, coach_id, student_id, active } =
    req.body as {
      username?: string;
      password?: string;
      role?: UserRole;
      name?: string;
      coach_id?: number | null;
      student_id?: number | null;
      active?: number;
    };

  const cleanUsername = (username || "").trim().toLowerCase();
  const cleanName = (name || "").trim();
  if (!cleanUsername || cleanUsername.length < 3) {
    res.status(400).json({ error: "Username minimal 3 karakter." });
    return;
  }
  if (!cleanName) {
    res.status(400).json({ error: "Nama pengguna wajib diisi." });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: "Password minimal 6 karakter." });
    return;
  }
  if (!role || !VALID_ROLES.includes(role)) {
    res.status(400).json({ error: "Role pengguna tidak valid." });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE username = ?")
    .get(cleanUsername);
  if (existing) {
    res.status(409).json({ error: "Username sudah digunakan akun lain." });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, role, name, coach_id, student_id, active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanUsername,
      hashPassword(password),
      role,
      cleanName,
      role === "coach" && coach_id ? Number(coach_id) : null,
      role === "parent" && student_id ? Number(student_id) : null,
      active === 0 ? 0 : 1
    );

  const created = db
    .prepare(
      `SELECT u.id, u.username, u.role, u.name, u.coach_id, u.student_id, u.active, u.created_at,
        c.name as coach_name, c.code as coach_code,
        s.name as student_name, s.nis as student_nis
       FROM users u
       LEFT JOIN coaches c ON c.id = u.coach_id
       LEFT JOIN students s ON s.id = u.student_id
       WHERE u.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ user: created });
});

router.put("/:id", (req, res) => {
  const id = Number(req.params.id);
  const { username, new_password, role, name, coach_id, student_id, active } =
    req.body as {
      username?: string;
      new_password?: string;
      role?: UserRole;
      name?: string;
      coach_id?: number | null;
      student_id?: number | null;
      active?: number;
    };

  const db = getDb();
  const existing = db
    .prepare("SELECT id, username, role, name, coach_id, student_id, active FROM users WHERE id = ?")
    .get(id) as
    | {
        id: number;
        username: string;
        role: UserRole;
        name: string;
        coach_id: number | null;
        student_id: number | null;
        active: number;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: "Pengguna tidak ditemukan." });
    return;
  }

  const nextRole = role && VALID_ROLES.includes(role) ? role : existing.role;
  const nextActive = active !== undefined ? (active ? 1 : 0) : existing.active;

  if (req.user?.id === id && (nextActive === 0 || nextRole !== "admin")) {
    res.status(400).json({
      error: "Tidak dapat menonaktifkan atau mengubah role akun yang sedang login.",
    });
    return;
  }

  const nextUsername = username?.trim()
    ? username.trim().toLowerCase()
    : existing.username;
  if (nextUsername.length < 3) {
    res.status(400).json({ error: "Username minimal 3 karakter." });
    return;
  }

  if (nextUsername !== existing.username) {
    const dup = db
      .prepare("SELECT id FROM users WHERE username = ? AND id != ?")
      .get(nextUsername, id);
    if (dup) {
      res.status(409).json({ error: "Username sudah dipakai pengguna lain." });
      return;
    }
  }

  if (new_password && new_password.length < 6) {
    res.status(400).json({ error: "Password baru minimal 6 karakter." });
    return;
  }

  const nextName = name?.trim() || existing.name;
  const nextCoachId =
    nextRole === "coach"
      ? coach_id !== undefined
        ? coach_id
          ? Number(coach_id)
          : null
        : existing.coach_id
      : null;
  const nextStudentId =
    nextRole === "parent"
      ? student_id !== undefined
        ? student_id
          ? Number(student_id)
          : null
        : existing.student_id
      : null;

  db.prepare(
    `UPDATE users
     SET username = ?, role = ?, name = ?, coach_id = ?, student_id = ?, active = ?
     WHERE id = ?`
  ).run(nextUsername, nextRole, nextName, nextCoachId, nextStudentId, nextActive, id);

  if (new_password) {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hashPassword(new_password),
      id
    );
  }

  const updated = db
    .prepare(
      `SELECT u.id, u.username, u.role, u.name, u.coach_id, u.student_id, u.active, u.created_at,
        c.name as coach_name, c.code as coach_code,
        s.name as student_name, s.nis as student_nis
       FROM users u
       LEFT JOIN coaches c ON c.id = u.coach_id
       LEFT JOIN students s ON s.id = u.student_id
       WHERE u.id = ?`
    )
    .get(id);

  res.json({ user: updated });
});

router.delete("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (req.user?.id === id) {
    res.status(400).json({ error: "Tidak dapat menghapus akun yang sedang digunakan." });
    return;
  }
  const db = getDb();
  const result = db.prepare("DELETE FROM users WHERE id = ?").run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: "Pengguna tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

export default router;
