// Password hashing (scrypt) and cookie sessions. Tokens are random; only their
// SHA-256 hash is stored, so a leaked app.db does not leak live sessions.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import type { IncomingMessage } from "http";
import { publicUser, type Store, type User } from "./store.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const COOKIE = "reknew_session";

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = scryptSync(pw, Buffer.from(saltB64, "base64"), expected.length, { N: 16384, r: 8, p: 1 });
  return timingSafeEqual(actual, expected);
}

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export function createSession(store: Store, userId: number): { token: string; maxAgeSec: number } {
  const token = randomBytes(32).toString("base64url");
  store.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(Date.now());
  store.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`)
    .run(sha(token), userId, Date.now() + SESSION_TTL_MS);
  return { token, maxAgeSec: SESSION_TTL_MS / 1000 };
}

export function destroySession(store: Store, token: string) {
  store.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(sha(token));
}

export function readCookie(req: IncomingMessage, name = COOKIE): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export function sessionUser(store: Store, req: IncomingMessage): User | null {
  const token = readCookie(req);
  if (!token) return null;
  const row = store.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).get(sha(token), Date.now());
  return row ? publicUser(row) : null;
}

export function sessionCookie(token: string, maxAgeSec: number, secure: boolean): string {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? "; Secure" : ""}`;
}
export function clearCookie(secure: boolean): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function validEmail(e: unknown): e is string {
  return typeof e === "string" && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

/** Fixed-window rate limiter keyed by caller (IP or user). */
export function rateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return true; }
    h.n++;
    return h.n <= limit;
  };
}

/** Testing account so the app can be tried without signing up. */
export const DEMO_EMAIL = "admin@gmail.com";
export const DEMO_PASSWORD = "admin123";

/** Creates the testing account if it is missing (never overwrites an existing one). */
export function seedDemoAccount(store: Store): boolean {
  if (store.prepare(`SELECT 1 FROM users WHERE email = ?`).get(DEMO_EMAIL)) return false;
  store.prepare(`INSERT INTO users (email, name, title, phone, password_hash) VALUES (?, ?, ?, ?, ?)`)
    .run(DEMO_EMAIL, "Demo Admin", "IT & Operations Administrator", "", hashPassword(DEMO_PASSWORD));
  return true;
}
