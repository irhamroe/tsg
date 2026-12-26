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

// Anti Brute-Force Rate Limiter (maks 5 kali gagal per 15 menit per IP+username)
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map<string, { count: number; firstAttemptAt: number }>();

function getClientIp(req: import("express").Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) return fwd.split(",")[0].trim();
  return req.ip || req.socket.remoteAddress || "unknown";
}

function getAttemptKey(req: import("express").Request, username: string): string {
  return `${getClientIp(req)}::${username.trim().toLowerCase()}`;
}

function checkRateLimit(key: string): { blocked: boolean; retryMinutes: number } {
  const rec = loginAttempts.get(key);
  if (!rec) return { blocked: false, retryMinutes: 0 };
  const elapsed = Date.now() - rec.firstAttemptAt;
  if (elapsed > LOCK_WINDOW_MS) {
    loginAttempts.delete(key);
    return { blocked: false, retryMinutes: 0 };
  }
  if (rec.count >= MAX_LOGIN_ATTEMPTS) {
    const retryMinutes = Math.max(1, Math.ceil((LOCK_WINDOW_MS - elapsed) / 60000));
    return { blocked: true, retryMinutes };
  }
  return { blocked: false, retryMinutes: 0 };
}

function recordFailedLogin(key: string): void {
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec || now - rec.firstAttemptAt > LOCK_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAttemptAt: now });
  } else {
    rec.count += 1;
  }
}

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
  const { username, password, portal } = req.body as {
    username?: string;
    password?: string;
    portal?: "admin" | "member";
  };

  if (!username?.trim() || !password) {
    res.status(400).json({ error: "Username dan password wajib diisi." });
    return;
  }

  const attemptKey = getAttemptKey(req, username);
  const limit = checkRateLimit(attemptKey);
  if (limit.blocked) {
    res.status(429).json({
      error: `Terlalu banyak percobaan login gagal. Silakan coba lagi dalam ${limit.retryMinutes} menit.`,
    });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, username, password_hash, role, name, coach_id, student_id, active FROM users WHERE username = ?"
    )
    .get(username.trim().toLowerCase()) as DbUserRow | undefined;

  if (!row || row.active !== 1 || !verifyPassword(password, row.password_hash)) {
    recordFailedLogin(attemptKey);
    res.status(401).json({ error: "Username atau password salah." });
    return;
  }

  if (portal === "admin" && row.role !== "admin") {
    res.status(403).json({
      error:
        "Halaman ini khusus login Admin. Akun Atlet dan Pelatih silakan masuk melalui /portal-tsg.",
    });
    return;
  }

  if (portal === "member" && row.role === "admin") {
    res.status(403).json({
      error:
        "Halaman ini khusus login Atlet dan Pelatih. Akun Admin silakan masuk melalui /tsg-sc.",
    });
    return;
  }

  loginAttempts.delete(attemptKey);

  const user: AuthUser = {
    id: row.id,
    username: row.username,
    role: row.role,
    name: row.name,
    coach_id: row.coach_id ?? null,
    student_id: row.student_id ?? null,
  };

  const token = signToken(user);
  const isHttps =
    req.secure || req.headers["x-forwarded-proto"] === "https";
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/",
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });

  res.json({ user, token });
});

router.post("/logout", (req, res) => {
  const isHttps =
    req.secure || req.headers["x-forwarded-proto"] === "https";
  res.clearCookie(SESSION_COOKIE_NAME, {
    path: "/",
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
  });
  res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => {
  const db = getDb();
  const freshUser = req.user?.id
    ? (db
        .prepare(
          "SELECT id, username, role, name, coach_id, student_id FROM users WHERE id = ?"
        )
        .get(req.user.id) as AuthUser | undefined)
    : undefined;
  const activeUser = freshUser ?? req.user;

  let coach = null;
  let student = null;
  if (activeUser?.coach_id) {
    coach = db
      .prepare(
        `SELECT c.*, cl.name as assigned_class_name
         FROM coaches c
         LEFT JOIN classes cl ON cl.id = c.assigned_class_id
         WHERE c.id = ?`
      )
      .get(activeUser.coach_id);
  }
  if (activeUser?.student_id) {
    student = db
      .prepare(
        `SELECT s.*, cl.name as class_name
         FROM students s
         JOIN classes cl ON cl.id = s.class_id
         WHERE s.id = ?`
      )
      .get(activeUser.student_id);
  }
  res.json({ user: activeUser, coach, student });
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
