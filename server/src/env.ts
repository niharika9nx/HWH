import { existsSync, readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Minimal .env loader: reads the repo-root .env (one directory above server/).
// Values are never logged. Existing process.env values take precedence.
const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT_ENV = path.join(SERVER_ROOT, "..", ".env");

if (existsSync(ROOT_ENV)) {
  for (const line of readFileSync(ROOT_ENV, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const key = t.slice(0, eq).trim();
    const val = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (key && process.env[key] === undefined) process.env[key] = val;
  }
}

export const config = {
  port: Number(process.env.PORT || 3001),
  groqApiKey: process.env.GROQ_API_KEY || "",
  groqModel: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  hindsightApiKey: process.env.HINDSIGHT_API_KEY || "",
  hindsightBank: process.env.HINDSIGHT_BANK || "northwind-v2",
  hindsightBaseUrl: process.env.HINDSIGHT_BASE_URL || "https://api.hindsight.ai",
  dbPath: process.env.DATASET_DB_PATH || path.join(SERVER_ROOT, "..", "data-gen", "out", "reknew.db"),
  appDbPath: process.env.APP_DB_PATH || path.join(SERVER_ROOT, "data", "app.db"),
  distPath: path.join(SERVER_ROOT, "..", "dist"),
  production: process.env.NODE_ENV === "production" || process.argv.includes("--production"),
  /** Comma-separated origins allowed to call the API cross-origin (default: same-origin only). */
  /** Signup is open only until the first admin exists, unless ALLOW_SIGNUP=true. */
  allowSignup: process.env.ALLOW_SIGNUP === "true",
  /** Built-in testing account. Set DEMO_ACCOUNT=false to disable it in a real deployment. */
  demoAccount: process.env.DEMO_ACCOUNT !== "false",
  corsOrigins: (process.env.CORS_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
};
