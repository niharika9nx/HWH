// HTTP application: JSON API (session-protected) + static frontend in production.
import { createServer, type IncomingMessage, type ServerResponse } from "http";
import { createReadStream, existsSync, statSync } from "fs";
import path from "path";
import { config } from "./env.js";
import type { Db } from "./db.js";
import {
  alerts, companyProfile, employeeDetail, employees, recommendations, summary, toolEvents, toolFacts, AS_OF,
} from "./engine.js";
import { chat, retainDecision, type HistoryItem } from "./chat.js";
import {
  DEMO_EMAIL, DEMO_PASSWORD, clearCookie, createSession, destroySession, hashPassword, rateLimiter, readCookie, sessionCookie,
  sessionUser, validEmail, verifyPassword,
} from "./auth.js";
import { getDecisions, getProfile, markRetained, publicUser, saveDecision, updateProfile, type Store, type User } from "./store.js";

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
};

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json",
  ".woff2": "font/woff2", ".woff": "font/woff", ".txt": "text/plain; charset=utf-8",
};

export interface AppDeps { db: Db | null; store: Store; serveStatic?: boolean; log?: boolean }

export function createApp({ db, store, serveStatic = config.production, log = true }: AppDeps) {
  const loginLimit = rateLimiter(10, 60_000);
  const chatLimit = rateLimiter(20, 60_000);
  const secure = config.production;

  function send(req: IncomingMessage, res: ServerResponse, status: number, body: unknown, extra: Record<string, string | string[]> = {}) {
    const origin = req.headers.origin;
    const cors: Record<string, string> = origin && config.corsOrigins.includes(origin)
      ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true", Vary: "Origin",
          "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" }
      : {};
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...SECURITY_HEADERS, ...cors, ...extra });
    res.end(status === 204 ? undefined : JSON.stringify(body));
  }

  async function readJson(req: IncomingMessage): Promise<any> {
    if (!(req.headers["content-type"] || "").includes("application/json")) throw new HttpError(415, "Content-Type must be application/json");
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 64_000) throw new HttpError(413, "request body too large");
    }
    try { return raw ? JSON.parse(raw) : {}; } catch { throw new HttpError(400, "invalid JSON"); }
  }

  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const ip = (req: IncomingMessage) => req.socket.remoteAddress || "unknown";

  function requireDb(): Db {
    if (!db) throw new HttpError(503, "dataset database not found — run `npm run load` at the repo root");
    return db;
  }

  function serveFile(req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
    if (!serveStatic || !existsSync(config.distPath)) return false;
    const rel = path.normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, "");
    let file = path.join(config.distPath, rel);
    if (!file.startsWith(config.distPath)) return false;
    if (!existsSync(file) || statSync(file).isDirectory()) file = path.join(config.distPath, "index.html"); // SPA fallback
    const ext = path.extname(file);
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": rel.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      ...SECURITY_HEADERS,
    });
    createReadStream(file).pipe(res);
    return true;
  }

  async function route(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url || "/", "http://localhost");
    const method = req.method || "GET";
    const seg = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);

    if (method === "OPTIONS") return send(req, res, 204, null);

    if (url.pathname === "/health") {
      return send(req, res, 200, {
        ok: true, db: db ? "connected" : "missing", as_of: AS_OF,
        groqConfigured: Boolean(config.groqApiKey), hindsightConfigured: Boolean(config.hindsightApiKey),
      });
    }

    if (seg[0] !== "api") {
      if (method === "GET" && serveFile(req, res, url.pathname)) return;
      throw new HttpError(404, "not found");
    }

    // ---- auth (public) ----
    if (seg[1] === "auth") {
      if (method === "POST" && seg[2] === "signup") {
        if (!loginLimit(ip(req))) throw new HttpError(429, "too many attempts — try again in a minute");
        const hasUsers = Boolean(store.prepare(`SELECT 1 FROM users LIMIT 1`).get());
        if (hasUsers && !config.allowSignup) throw new HttpError(403, "registration is closed — ask your workspace admin for an account");
        const b = await readJson(req);
        const email = str(b.email, 254).toLowerCase(), name = str(b.name, 120), password = typeof b.password === "string" ? b.password : "";
        if (!validEmail(email)) throw new HttpError(400, "enter a valid email address");
        if (name.length < 2) throw new HttpError(400, "enter your full name");
        if (password.length < 8 || password.length > 200) throw new HttpError(400, "password must be at least 8 characters");
        if (store.prepare(`SELECT 1 FROM users WHERE email = ?`).get(email)) throw new HttpError(409, "an account with this email already exists");
        const r = store.prepare(`INSERT INTO users (email, name, title, phone, password_hash) VALUES (?, ?, ?, ?, ?)`)
          .run(email, name, str(b.title, 120), str(b.phone, 40), hashPassword(password));
        const user = publicUser(store.prepare(`SELECT * FROM users WHERE id = ?`).get(r.lastInsertRowid));
        const s = createSession(store, user.id);
        return send(req, res, 201, { user }, { "Set-Cookie": sessionCookie(s.token, s.maxAgeSec, secure) });
      }
      if (method === "POST" && seg[2] === "login") {
        if (!loginLimit(ip(req))) throw new HttpError(429, "too many attempts — try again in a minute");
        const b = await readJson(req);
        const row = store.prepare(`SELECT * FROM users WHERE email = ?`).get(str(b.email, 254).toLowerCase()) as any;
        if (!row || typeof b.password !== "string" || !verifyPassword(b.password, row.password_hash)) {
          throw new HttpError(401, "incorrect email or password");
        }
        const s = createSession(store, row.id);
        return send(req, res, 200, { user: publicUser(row) }, { "Set-Cookie": sessionCookie(s.token, s.maxAgeSec, secure) });
      }
      if (method === "POST" && seg[2] === "logout") {
        const t = readCookie(req);
        if (t) destroySession(store, t);
        return send(req, res, 200, { ok: true }, { "Set-Cookie": clearCookie(secure) });
      }
      if (method === "GET" && seg[2] === "config") {
        const hasUsers = Boolean(store.prepare(`SELECT 1 FROM users LIMIT 1`).get());
        return send(req, res, 200, {
          signup_open: !hasUsers || config.allowSignup,
          demo_account: config.demoAccount ? { email: DEMO_EMAIL, password: DEMO_PASSWORD } : null,
        });
      }
      if (method === "GET" && seg[2] === "me") {
        const user = sessionUser(store, req);
        if (!user) throw new HttpError(401, "not signed in");
        return send(req, res, 200, { user });
      }
      throw new HttpError(404, "not found");
    }

    // ---- everything else needs a session ----
    const user = sessionUser(store, req);
    if (!user) throw new HttpError(401, "not signed in");
    return protectedRoute(req, res, method, seg, user);
  }

  async function protectedRoute(req: IncomingMessage, res: ServerResponse, method: string, seg: string[], user: User) {
    const ok = (body: unknown, status = 200) => send(req, res, status, body);

    if (seg[1] === "me" && seg.length === 2) {
      if (method !== "PATCH") throw new HttpError(405, "method not allowed");
      const b = await readJson(req);
      const name = b.name !== undefined ? str(b.name, 120) : user.name;
      const email = b.email !== undefined ? str(b.email, 254).toLowerCase() : user.email;
      if (name.length < 2) throw new HttpError(400, "enter your full name");
      if (!validEmail(email)) throw new HttpError(400, "enter a valid email address");
      if (email !== user.email && store.prepare(`SELECT 1 FROM users WHERE email = ? AND id <> ?`).get(email, user.id)) {
        throw new HttpError(409, "that email is already in use");
      }
      store.prepare(`UPDATE users SET name = ?, email = ?, title = ?, phone = ? WHERE id = ?`).run(
        name, email, b.title !== undefined ? str(b.title, 120) : user.title, b.phone !== undefined ? str(b.phone, 40) : user.phone, user.id);
      if (typeof b.new_password === "string" && b.new_password) {
        const row = store.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(user.id) as any;
        if (typeof b.current_password !== "string" || !verifyPassword(b.current_password, row.password_hash)) throw new HttpError(400, "current password is incorrect");
        if (b.new_password.length < 8) throw new HttpError(400, "new password must be at least 8 characters");
        store.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashPassword(b.new_password), user.id);
      }
      return ok({ user: publicUser(store.prepare(`SELECT * FROM users WHERE id = ?`).get(user.id)) });
    }

    if (seg[1] === "company" && seg.length === 2) {
      const d = requireDb();
      if (method === "PATCH") {
        const b = await readJson(req);
        const patch: Record<string, string> = {};
        for (const k of ["email", "phone", "website", "address"] as const) if (b[k] !== undefined) patch[k] = str(b[k], 300);
        if (patch.email && !validEmail(patch.email)) throw new HttpError(400, "enter a valid company email");
        if (patch.website && !/^https?:\/\/\S+$/i.test(patch.website)) throw new HttpError(400, "website must start with http:// or https://");
        updateProfile(store, patch);
      } else if (method !== "GET") throw new HttpError(405, "method not allowed");
      return ok({ ...companyProfile(d), contact: getProfile(store) });
    }

    if (method === "GET" && seg[1] === "engine") {
      const d = requireDb();
      if (seg[2] === "summary" && seg.length === 3) return ok(summary(d));
      if (seg[2] === "alerts" && seg.length === 3) return ok({ as_of: AS_OF, alerts: alerts(d) });
      if (seg[2] === "tools" && seg.length === 3) return ok({ as_of: AS_OF, tools: toolFacts(d) });
      if (seg[2] === "tools" && seg.length === 4) {
        const t = toolFacts(d).find((x) => x.subscription_id === seg[3]);
        if (!t) throw new HttpError(404, "unknown tool");
        return ok({ ...t, events: toolEvents(d, t.subscription_id) });
      }
      if (seg[2] === "recommendations" && seg.length === 3) {
        const dec = new Map(getDecisions(store).map((x) => [x.recommendation_id, x]));
        return ok({
          recommendations: recommendations(d).map((r) => {
            const x = dec.get(r.id);
            return { ...r, status: x?.decision ?? r.status, decided_by: x?.decided_by ?? null, decided_at: x?.decided_at ?? null, decision_note: x?.note ?? null };
          }),
        });
      }
      if (seg[2] === "employees" && seg.length === 3) return ok({ employees: employees(d) });
      if (seg[2] === "employees" && seg.length === 4) {
        const e = employeeDetail(d, seg[3]);
        if (!e) throw new HttpError(404, "unknown employee");
        return ok(e);
      }
    }

    if (method === "POST" && seg[1] === "chat" && seg.length === 2) {
      const d = requireDb();
      if (!chatLimit(`u${user.id}`)) throw new HttpError(429, "too many messages — wait a minute");
      const b = await readJson(req);
      const message = str(b.message, 2000);
      if (!message) throw new HttpError(400, "message is required");
      const history: HistoryItem[] = (Array.isArray(b.history) ? b.history : [])
        .filter((h: any) => h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
        .slice(-8)
        .map((h: any) => ({
          role: h.role,
          content: h.content.slice(0, 2000),
          tools: Array.isArray(h.tools) ? h.tools.filter((t: unknown) => typeof t === "string").slice(0, 29) : undefined,
        }));
      return ok(await chat(d, message, history));
    }

    if (method === "POST" && seg[1] === "recommendations" && seg[3] === "decision" && seg.length === 4) {
      const d = requireDb();
      const b = await readJson(req);
      if (b.decision !== "approved" && b.decision !== "rejected") throw new HttpError(400, "decision must be approved or rejected");
      const note = str(b.note, 500) || null;
      const out = retainDecision(d, seg[2], b.decision, user.name, note ?? undefined);
      if (!out) throw new HttpError(404, "unknown recommendation");
      saveDecision(store, seg[2], b.decision, note, user.id, false);
      // Memory write happens in the background; the decision is already durable locally.
      void out.retained.then((ok) => { if (ok) markRetained(store, seg[2]); });
      return ok({ ok: true, recommendation: seg[2], decision: b.decision });
    }

    throw new HttpError(404, "not found");
  }

  return createServer(async (req, res) => {
    const started = Date.now();
    if (log && req.url?.startsWith("/api")) {
      res.on("finish", () => console.log(`${req.method} ${req.url?.split("?")[0]} ${res.statusCode} ${Date.now() - started}ms`));
    }
    try {
      await route(req, res);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(`[error] ${req.method} ${req.url}:`, err);
      if (!res.headersSent) send(req, res, status, { error: status === 500 ? "internal server error" : (err as Error).message });
      else res.end();
    }
  });
}
