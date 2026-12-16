import { Router } from "express";
import {
  hashPassword,
  requireAuth,
  SESSION_COOKIE_NAME,
  signToken,
  verifyPassword,
  type AuthUser,
  type UserRole,
} from "../auth.js";
import { getDb } from "../db.js";

const router = Router();

interface DbUserRow {
  id: number;
  username: string;
  password_hash: string;
  role: UserRole;
  name: string;
  coach_id: number | null;
  student_id: number | null;
  active: number;
}

router.post("/login", (req, res) => {
  const { username, password } = req.body as {
    username?: string;
    password?: string;
  };

  if (!username?.trim() || !password) {
    res.status(400).json({ error: "Username dan password wajib diisi." });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, username, password_hash, role, name, coach_id, student_id, active FROM users WHERE username = ?"
    )
    .get(username.trim().toLowerCase()) as DbUserRow | undefined;

  if (!row || row.active !== 1 || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: "Username atau password salah." });
    return;
  }

  const user: AuthUser = {
    id: row.id,
    username: row.username,
    role: row.role,
    name: row.name,
    coach_id: row.coach_id ?? null,
    student_id: row.student_id ?? null,
  };

  const token = signToken(user);
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });

  res.json({ user, token });
});

router.post("/logout", (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, {
    path: "/",
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
  res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => {
  const db = getDb();
  let coach = null;
  let student = null;
  if (req.user?.coach_id) {
    coach = db
      .prepare(
        `SELECT c.*, cl.name as assigned_class_name
         FROM coaches c
         LEFT JOIN classes cl ON cl.id = c.assigned_class_id
         WHERE c.id = ?`
      )
      .get(req.user.coach_id);
  }
  if (req.user?.student_id) {
    student = db
      .prepare(
        `SELECT s.*, cl.name as class_name
         FROM students s
         JOIN classes cl ON cl.id = s.class_id
         WHERE s.id = ?`
      )
      .get(req.user.student_id);
  }
  res.json({ user: req.user, coach, student });
});

router.post("/change-password", requireAuth, (req, res) => {
  const { current_password, new_password } = req.body as {
    current_password?: string;
    new_password?: string;
  };
  if (!current_password || !new_password || new_password.length < 6) {
    res.status(400).json({
      error: "Password lama dan password baru (minimal 6 karakter) wajib diisi.",
    });
    return;
  }

  const db = getDb();
  const row = db
    .prepare("SELECT id, password_hash FROM users WHERE id = ?")
    .get(req.user!.id) as { id: number; password_hash: string } | undefined;

  if (!row || !verifyPassword(current_password, row.password_hash)) {
    res.status(400).json({ error: "Password lama tidak sesuai." });
    return;
  }

  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    hashPassword(new_password),
    row.id
  );
  res.json({ ok: true, message: "Password berhasil diperbarui." });
});

export default router;
