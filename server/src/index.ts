import { existsSync } from "fs";
import { config } from "./env.js";
import { openDb } from "./db.js";
import { openStore } from "./store.js";
import { createApp } from "./app.js";
import { DEMO_EMAIL, seedDemoAccount } from "./auth.js";

const db = openDb();
const store = openStore();
if (config.demoAccount && seedDemoAccount(store)) console.log(`  created testing account ${DEMO_EMAIL}`);
const server = createApp({ db, store });

server.listen(config.port, () => {
  console.log(`re-knew-server listening on http://localhost:${config.port} (${config.production ? "production" : "development"})`);
  console.log(`  dataset: ${existsSync(config.dbPath) ? "ok" : "MISSING — run `npm run load` at the repo root"}`);
  console.log(`  frontend: ${config.production ? (existsSync(config.distPath) ? "serving dist/" : "dist/ missing — run `npm run build`") : "use Vite dev server"}`);
  console.log(`  groq: ${config.groqApiKey ? "configured" : "NOT configured"} (${config.groqModel})`);
  console.log(`  hindsight: ${config.hindsightApiKey ? "configured" : "NOT configured"}`);
});

const shutdown = () => { server.close(() => { db?.close(); store.close(); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); };
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
