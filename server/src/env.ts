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
  dbPath: path.join(SERVER_ROOT, "..", "data-gen", "out", "reknew.db"),
};
