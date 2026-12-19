// Prints Groq rate-limit headers for the configured model (never prints the key).
import { config } from "../src/env.js";

const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.groqApiKey}` },
  body: JSON.stringify({ model: config.groqModel, messages: [{ role: "user", content: "Say ok" }], max_tokens: 5 }),
});
console.log("status", r.status, "model", config.groqModel);
for (const [k, v] of r.headers) if (k.startsWith("x-ratelimit") || k === "retry-after") console.log(k, v);
if (!r.ok) console.log((await r.text()).slice(0, 400));
