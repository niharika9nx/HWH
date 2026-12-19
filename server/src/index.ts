import { createServer, type IncomingMessage, type ServerResponse } from "http";
import { existsSync } from "fs";
import { config } from "./env.js";
import { openDb, datasetSummary } from "./db.js";

const db = openDb();

function send(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
  });
  res.end(payload);
}

function parseLimit(url: URL): number {
  const n = Number(url.searchParams.get("limit") || 50);
  return Number.isFinite(n) ? Math.min(200, Math.max(1, Math.floor(n))) : 50;
}

const server = createServer((req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (req.method === "OPTIONS") return send(res, 204, {});

  if (url.pathname === "/health") {
    return send(res, 200, {
      ok: true,
      db: db ? "connected" : "missing (run: npm run load in data-gen/)",
      groqConfigured: Boolean(config.groqApiKey),
      groqModel: config.groqModel,
      hindsightConfigured: Boolean(config.hindsightApiKey),
    });
  }

  if (!db) return send(res, 503, { error: "database not found at data-gen/out/reknew.db — run: npm run load" });

  try {
    if (url.pathname === "/api/dataset/summary") {
      return send(res, 200, datasetSummary(db));
    }
    if (url.pathname === "/api/subscriptions") {
      const rows = db.prepare(`SELECT * FROM subscriptions ORDER BY annual_cost DESC`).all();
      return send(res, 200, { subscriptions: rows });
    }
    if (url.pathname === "/api/employees") {
      const limit = parseLimit(url);
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0) || 0);
      const rows = db
        .prepare(`SELECT * FROM employees ORDER BY employee_id LIMIT ? OFFSET ?`)
        .all(limit, offset);
      return send(res, 200, { employees: rows, limit, offset });
    }
    return send(res, 404, { error: "not found", path: url.pathname });
  } catch (err) {
    return send(res, 500, { error: String(err) });
  }
});

server.listen(config.port, () => {
  console.log(`re-knew-server listening on http://localhost:${config.port}`);
  console.log(`  database: ${existsSync(config.dbPath) ? config.dbPath : "MISSING — run npm run load in data-gen/"}`);
  console.log(`  groq: ${config.groqApiKey ? "configured" : "NOT configured"} (${config.groqModel})`);
  console.log(`  hindsight: ${config.hindsightApiKey ? "configured" : "NOT configured"}`);
});
