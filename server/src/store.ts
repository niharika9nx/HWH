// Writable application store (users, sessions, decisions, company contact details).
// Separate from the read-only dataset DB so the dataset can be regenerated freely.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "fs";
import path from "path";
import { config } from "./env.js";

export type Store = DatabaseSync;

export function openStore(file = config.appDbPath): Store {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS decisions (
      recommendation_id TEXT PRIMARY KEY,
      decision TEXT NOT NULL CHECK (decision IN ('approved','rejected')),
      note TEXT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      decided_at TEXT NOT NULL DEFAULT (datetime('now')),
      retained INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS company_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT ''
    );
    INSERT OR IGNORE INTO company_profile (id) VALUES (1);
  `);
  return db;
}

export interface User { id: number; email: string; name: string; title: string; phone: string; created_at: string }

export function publicUser(u: any): User {
  return { id: u.id, email: u.email, name: u.name, title: u.title, phone: u.phone, created_at: u.created_at };
}

export function getDecisions(store: Store) {
  return store.prepare(`SELECT d.*, u.name AS decided_by FROM decisions d LEFT JOIN users u ON u.id = d.user_id`).all() as
    { recommendation_id: string; decision: "approved" | "rejected"; note: string | null; decided_by: string | null; decided_at: string }[];
}

export function saveDecision(store: Store, recId: string, decision: string, note: string | null, userId: number, retained: boolean) {
  store.prepare(
    `INSERT INTO decisions (recommendation_id, decision, note, user_id, retained) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(recommendation_id) DO UPDATE SET decision = excluded.decision, note = excluded.note,
       user_id = excluded.user_id, retained = excluded.retained, decided_at = datetime('now')`,
  ).run(recId, decision, note, userId, retained ? 1 : 0);
}

export function markRetained(store: Store, recId: string) {
  try { store.prepare(`UPDATE decisions SET retained = 1 WHERE recommendation_id = ?`).run(recId); } catch { /* store closed */ }
}

export function getProfile(store: Store) {
  return store.prepare(`SELECT email, phone, website, address FROM company_profile WHERE id = 1`).get() as
    { email: string; phone: string; website: string; address: string };
}

export function updateProfile(store: Store, patch: Partial<Record<"email" | "phone" | "website" | "address", string>>) {
  const cur = getProfile(store);
  const next = { ...cur, ...patch };
  store.prepare(`UPDATE company_profile SET email = ?, phone = ?, website = ?, address = ? WHERE id = 1`)
    .run(next.email, next.phone, next.website, next.address);
  return next;
}
