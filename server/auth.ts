import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export type UserRole = "admin" | "coach" | "parent";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  name: string;
  coach_id: number | null;
  student_id: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const DEFAULT_DEV_SECRET = "tirta-sani-gemilang-local-secret-2026";
const SESSION_SECRET = process.env.TSG_SESSION_SECRET || DEFAULT_DEV_SECRET;
if (
  process.env.NODE_ENV === "production" &&
  SESSION_SECRET === DEFAULT_DEV_SECRET
) {
  console.warn(
    "[SECURITY WARNING] TSG_SESSION_SECRET belum diset di environment production! Harap isi nilai acak di file .env."
  );
}
export const SESSION_COOKIE_NAME = "tsg_session";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHash, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

interface TokenPayload {
  uid: number;
  username: string;
  role: UserRole;
  name: string;
  coach_id: number | null;
  student_id: number | null;
  exp: number;
}

export function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    uid: user.id,
    username: user.username,
    role: user.role,
    name: user.name,
    coach_id: user.coach_id,
    student_id: user.student_id,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifyToken(token: string): AuthUser | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(data)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as TokenPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return {
      id: parsed.uid,
      username: parsed.username,
      role: parsed.role,
      name: parsed.name,
      coach_id: parsed.coach_id ?? null,
      student_id: parsed.student_id ?? null,
    };
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const bearer = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7)
    : undefined;
  const token = bearer || cookies[SESSION_COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: "Silakan login terlebih dahulu." });
    return;
  }
  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: "Sesi login telah berakhir. Silakan login ulang." });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Silakan login terlebih dahulu." });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: "Anda tidak memiliki izin untuk aksi ini." });
      return;
    }
    next();
  };
}
