// Number grounding: every figure in the agent's reply must appear in the tool
// results or memories it was given. Dates, years and small list counts are exempt.

const DATE_RE = /\b\d{4}-\d{2}(-\d{2})?\b/g;
const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
/** Dates written out: "March 15, 2026", "15 March", "Mar 3". */
const WORD_DATE_RE = new RegExp(`\\b${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b`, "gi");
const YEAR_RE = /\b(19|20)\d{2}\b/g;
/** $1,234.5 / $12k / 45% / 33 days / plain numbers */
const FIGURE_RE = /(\$\s?\d[\d,]*(?:\.\d+)?\s?[kKmM]?\b)|(\d[\d,]*(?:\.\d+)?\s?%)|(\d[\d,]*(?:\.\d+)?)/g;

function toNumber(raw: string): number {
  const s = raw.replace(/[$,%\s]/g, "");
  const mult = /k$/i.test(s) ? 1_000 : /m$/i.test(s) ? 1_000_000 : 1;
  return Number(s.replace(/[kKmM]$/, "")) * mult;
}

/** All numbers available in the context, plus the forms they may be quoted in. */
export function contextNumbers(context: string): Set<number> {
  const out = new Set<number>();
  for (const m of context.replace(DATE_RE, " ").matchAll(/-?\d[\d,]*(?:\.\d+)?/g)) {
    const n = Math.abs(Number(m[0].replace(/,/g, "")));
    if (!Number.isFinite(n)) continue;
    out.add(n);
    out.add(Math.round(n));
    out.add(Math.round(n * 10) / 10);
    if (n > 0 && n <= 1) out.add(Math.round(n * 100)); // 0.85 confidence -> 85%
    if (n >= 1000) { out.add(Math.round(n / 100) * 100); out.add(Math.round(n / 1000) * 1000); } // "$11.1k", "~$148,000"
  }
  return out;
}

export interface Figure { text: string; value: number; kind: "money" | "percent" | "number" }

export function extractFigures(text: string): Figure[] {
  const cleaned = text.replace(DATE_RE, " ").replace(WORD_DATE_RE, " ").replace(YEAR_RE, " ");
  const out: Figure[] = [];
  for (const m of cleaned.matchAll(FIGURE_RE)) {
    const raw = m[0].trim();
    const kind = m[1] ? "money" : m[2] ? "percent" : "number";
    const value = toNumber(raw);
    if (!Number.isFinite(value)) continue;
    // Small bare integers are list counts / ordinals ("3 tools", "step 2"): exempt.
    if (kind === "number" && Number.isInteger(value) && value <= 12) continue;
    out.push({ text: raw, value, kind });
  }
  return out;
}

/** Figures in `text` that do not appear in `context`. Empty array = grounded. */
export function ungroundedFigures(text: string, context: string): string[] {
  const ctx = contextNumbers(context);
  const has = (v: number) => ctx.has(v) || ctx.has(Math.round(v)) || ctx.has(Math.round(v * 10) / 10);
  return [...new Set(extractFigures(text).filter((f) => !has(f.value)).map((f) => f.text))];
}
