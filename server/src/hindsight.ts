import { HindsightClient, HindsightError } from "@vectorize-io/hindsight-client";
import { config } from "./env.js";

/** "Today" for the RE-KNEW dataset (single source of truth). */
export const AS_OF = "2026-12-19";

/** Default per-request timeout for Hindsight Cloud calls. */
export const HINDSIGHT_TIMEOUT_MS = 10_000;

export interface RetainItem {
  content: string;
  timestamp?: string | Date;
  context?: string;
  metadata?: Record<string, string | number | boolean>;
  tags?: string[];
}

export interface RetainOptions {
  bankId?: string;
  /** Per-request timeout in milliseconds (default: 10s). */
  timeoutMs?: number;
  /** Submit asynchronously on the server (default: false — synchronous extraction). */
  async?: boolean;
  signal?: AbortSignal;
}

export interface RecallResultItem {
  id?: string;
  text: string;
  /** Occurred/mentioned date of the memory, when the API provides one. */
  timestamp?: string;
  occurredStart?: string | null;
  occurredEnd?: string | null;
  mentionedAt?: string | null;
  context?: string | null;
  type?: string | null;
  metadata?: Record<string, string> | null;
  tags?: string[] | null;
  score?: number;
}

export interface RecallOptions {
  bankId?: string;
  /** Per-request timeout in milliseconds (default: 10s). */
  timeoutMs?: number;
  budget?: "low" | "mid" | "high";
  maxTokens?: number;
  types?: string[];
  tags?: string[];
  queryTimestamp?: string;
  signal?: AbortSignal;
}

export interface ReflectOptions {
  bankId?: string;
  timeoutMs?: number;
  budget?: "low" | "mid" | "high";
  context?: string;
  tags?: string[];
  signal?: AbortSignal;
}

let client: HindsightClient | null = null;

function getClient(): HindsightClient {
  if (!config.hindsightApiKey) {
    throw new Error(
      "Hindsight is not configured: HINDSIGHT_API_KEY is missing (set it in the repo-root .env).",
    );
  }
  if (!client) {
    client = new HindsightClient({
      baseUrl: config.hindsightBaseUrl.replace(/\/+$/, ""),
      apiKey: config.hindsightApiKey,
      userAgent: "re-knew-server/0.1.0",
    });
  }
  return client;
}

function bankIdFrom(opts?: { bankId?: string }): string {
  return opts?.bankId ?? config.hindsightBank;
}

/** Strip the API key from any message before it can be thrown or logged. */
function sanitize(message: string): string {
  const key = config.hindsightApiKey;
  return key ? message.split(key).join("[redacted]") : message;
}

function describeError(operation: string, err: unknown, timeoutMs: number): Error {
  const isAbort =
    err instanceof Error &&
    (err.name === "AbortError" || err.name === "TimeoutError" ||
      (err.cause instanceof Error && err.cause.name === "AbortError"));
  if (isAbort) {
    return new Error(`Hindsight ${operation} timed out after ${timeoutMs}ms.`);
  }
  if (err instanceof HindsightError) {
    const status = err.statusCode ? ` (HTTP ${err.statusCode})` : "";
    return new Error(sanitize(`Hindsight ${operation} failed${status}: ${err.message}`));
  }
  const message = err instanceof Error ? err.message : String(err);
  return new Error(sanitize(`Hindsight ${operation} failed: ${message}`));
}

/**
 * Run `fn` with an abort signal that fires after `timeoutMs` (default 10s),
 * chained with any caller-supplied signal. The timer is always cleared.
 */
async function withTimeout<T>(
  operation: string,
  timeoutMs: number,
  externalSignal: AbortSignal | undefined,
  fn: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  try {
    return await fn(controller.signal);
  } catch (err) {
    throw describeError(operation, err, timeoutMs);
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

function toMetadata(
  metadata?: Record<string, string | number | boolean>,
): Record<string, string> | undefined {
  if (!metadata) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (v !== undefined && v !== null) out[k] = String(v);
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Store memories in the configured bank (default: config.hindsightBank).
 * Synchronous by default, so a recall issued right after sees the facts.
 */
export async function retain(items: RetainItem[], opts: RetainOptions = {}) {
  if (!items.length) return { success: true, bank_id: bankIdFrom(opts), items_count: 0, async: false };
  const timeoutMs = opts.timeoutMs ?? HINDSIGHT_TIMEOUT_MS;
  const c = getClient();
  return withTimeout("retain", timeoutMs, opts.signal, (signal) =>
    c.retainBatch(
      bankIdFrom(opts),
      items.map((item) => ({
        content: item.content,
        timestamp: item.timestamp,
        context: item.context,
        metadata: toMetadata(item.metadata),
        tags: item.tags,
      })),
      { async: opts.async ?? false, signal },
    ),
  );
}

/** Search the configured bank for memories matching a natural-language query. */
export async function recall(query: string, opts: RecallOptions = {}): Promise<RecallResultItem[]> {
  const timeoutMs = opts.timeoutMs ?? HINDSIGHT_TIMEOUT_MS;
  const c = getClient();
  const response = await withTimeout("recall", timeoutMs, opts.signal, (signal) =>
    c.recall(bankIdFrom(opts), query, {
      budget: opts.budget ?? "mid",
      maxTokens: opts.maxTokens,
      types: opts.types,
      tags: opts.tags,
      queryTimestamp: opts.queryTimestamp,
      signal,
    }),
  );
  return (response.results ?? []).map((r) => ({
    id: r.id,
    text: r.text,
    timestamp: r.occurred_start ?? r.mentioned_at ?? undefined,
    occurredStart: r.occurred_start ?? null,
    occurredEnd: r.occurred_end ?? null,
    mentionedAt: r.mentioned_at ?? null,
    context: r.context ?? null,
    type: r.type ?? null,
    metadata: r.metadata ?? null,
    tags: r.tags ?? null,
    score: r.scores?.final,
  }));
}

/** Optional: generate a contextual answer from the bank's memories. */
export async function reflect(query: string, opts: ReflectOptions = {}) {
  const timeoutMs = opts.timeoutMs ?? HINDSIGHT_TIMEOUT_MS;
  const c = getClient();
  return withTimeout("reflect", timeoutMs, opts.signal, (signal) =>
    c.reflect(bankIdFrom(opts), query, {
      budget: opts.budget ?? "low",
      context: opts.context,
      tags: opts.tags,
      signal,
    }),
  );
}

/** Create (or update) the configured bank. Retained memories are not touched. */
export async function ensureBank(opts: { name?: string; reflectMission?: string; timeoutMs?: number } = {}) {
  const timeoutMs = opts.timeoutMs ?? HINDSIGHT_TIMEOUT_MS;
  const c = getClient();
  return withTimeout("createBank", timeoutMs, undefined, (signal) =>
    c.createBank(config.hindsightBank, {
      name: opts.name ?? "Northwind Technologies",
      reflectMission:
        opts.reflectMission ??
        "You are the long-term memory for Northwind Technologies' software subscription management. " +
          "Answer from stored company, subscription, contract and event facts; numbers are owned by the analysis engine.",
      signal,
    }),
  );
}

export { HindsightError };
