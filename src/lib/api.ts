import { useCallback, useEffect, useRef, useState } from "react";

/** Dataset "today". Single source of truth for frontend date math. */
export const AS_OF = "2026-12-19";

export const BACKEND_ERROR_HINT =
  "Can't reach the RE-KNEW server. Start it with `npm run server` (or use `npm start`) and try again.";

/** Fired on any 401 so the app can drop the session and show the login page. */
export const UNAUTHORIZED_EVENT = "reknew:unauthorized";
const notifyUnauthorized = (path: string) => {
  if (!path.startsWith("/api/auth/")) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
};

export interface EngineAlert {
  id: string;
  type: "renewal" | "unused" | "price" | "duplicate" | "leaver";
  severity: "critical" | "warning" | "info";
  title: string;
  description: string;
  date: string;
  software: string;
  subscription_id: string;
}
export interface AlertsResponse { as_of: string; alerts: EngineAlert[] }

// ---------------------------------------------------------------------------
// Backend shapes (snake_case, as returned by /api/engine/*)
// ---------------------------------------------------------------------------

export interface EngineSummary {
  as_of: string;
  total_annual_cost: number;
  total_waste_annual: number;
  potential_savings_annual: number;
  tools_count: number;
  renewals_next_60d: number;
  dormant_seats_total: number;
  leaver_licenses: number;
}

export interface ToolMonthly {
  month: string;
  active: number;
  assigned: number;
}

export interface ToolDepartment {
  department: string;
  assigned: number;
  active: number;
}

export type ToolTrend = "rising" | "flat" | "declining";

export interface EngineTool {
  subscription_id: string;
  tool_name: string;
  vendor: string;
  category: string;
  plan: string;
  owner_department: string;
  seats_purchased: number;
  seats_assigned: number;
  seats_active: number;
  utilization_pct: number;
  dormant_seats: number;
  annual_cost: number;
  price_per_seat_month: number;
  list_price_per_seat_month: number;
  waste_annual: number;
  trend: ToolTrend;
  renewal_date: string | null;
  days_to_renewal: number | null;
  notice_period_days: number | null;
  auto_renew: boolean;
  monthly: ToolMonthly[];
  departments: ToolDepartment[];
}

export interface ToolsResponse {
  as_of: string;
  tools: EngineTool[];
}

export interface ToolEvent {
  event_id: string;
  date: string;
  type: string;
  subscription_id: string;
  summary: string;
  tags: string[];
}

/** Tool object plus its events. */
export interface ToolDetail extends EngineTool {
  events: ToolEvent[];
}

export type RecommendationCategory =
  | "keep"
  | "downgrade"
  | "cut"
  | "consolidate"
  | "renegotiate";

export type RecommendationPriority = "high" | "medium" | "low";
export type RecommendationStatus = "pending" | "approved" | "rejected";

export interface EngineRecommendation {
  id: string;
  subscription_id: string;
  tool_name: string;
  category: RecommendationCategory;
  seats_to_remove: number | null;
  annual_savings: number;
  /** 0-1 fraction, percent, or label depending on backend — handle all. */
  confidence: number | string;
  priority: RecommendationPriority;
  evidence: string[];
  status: RecommendationStatus;
}

export interface RecommendationsResponse {
  recommendations: EngineRecommendation[];
}

export type EmployeeStatus = "active" | "left";

export interface EngineEmployee {
  employee_id: string;
  name: string;
  email: string;
  department: string;
  role: string;
  status: EmployeeStatus;
  tools_assigned: number;
  dormant_tools: number;
  monthly_cost: number;
}

export interface EmployeesResponse {
  employees: EngineEmployee[];
}

export interface EmployeeToolUsage {
  subscription_id: string;
  tool_name: string;
  assigned_latest: boolean;
  active_days_latest3: number;
  utilization_pct: number;
  dormant: boolean;
  monthly_cost: number;
}

export interface EmployeeDetail {
  employee: EngineEmployee;
  monthly_cost: number;
  tools: EmployeeToolUsage[];
}

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A 5xx without our JSON error body means the dev proxy could not reach the API server. */
const fallbackMessage = (status: number) =>
  status >= 500 ? BACKEND_ERROR_HINT : `Request failed (HTTP ${status})`;

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch (err) {
    const name = (err as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw err; // caller decides how to report
    throw new ApiError(BACKEND_ERROR_HINT);
  }
  if (!res.ok) {
    if (res.status === 401) notifyUnauthorized(path);
    let detail = "";
    try {
      const body = await res.json();
      detail = body?.error || body?.message || "";
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(detail ? capitalize(detail) : fallbackMessage(res.status), res.status);
  }
  return res.json() as Promise<T>;
}

export interface UseApiResult<T> {
  data: T | null;
  loading: boolean;
  error: ApiError | null;
  refetch: () => void;
}

/**
 * Small data hook: fetch `path` (null skips fetching), re-run on path change.
 * Returns { data, loading, error } plus a refetch trigger.
 */
export function useApi<T>(path: string | null): UseApiResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);
  const pathRef = useRef(path);
  pathRef.current = path;

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (path === null) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    // apiFetch does not take a signal through the wrapper headers merge;
    // cancellation is handled by ignoring stale results below.
    void fetch(path, { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 401) notifyUnauthorized(path);
          let detail = "";
          try {
            const body = await res.json();
            detail = body?.error || body?.message || "";
          } catch {
            /* ignore */
          }
          throw new ApiError(
            detail ? capitalize(detail) : fallbackMessage(res.status),
            res.status
          );
        }
        return res.json() as Promise<T>;
      })
      .then((json) => {
        if (controller.signal.aborted || pathRef.current !== path) return;
        setData(json);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || pathRef.current !== path) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof ApiError ? err : new ApiError(BACKEND_ERROR_HINT));
        setLoading(false);
      });
    return () => controller.abort();
  }, [path, nonce]);

  return { data, loading, error, refetch };
}

// Typed endpoint helpers -----------------------------------------------------

export function fetchSummary(signal?: AbortSignal) {
  return apiFetch<EngineSummary>("/api/engine/summary", { signal });
}

export function fetchTools() {
  return apiFetch<ToolsResponse>("/api/engine/tools");
}

export function fetchTool(subscriptionId: string) {
  return apiFetch<ToolDetail>(`/api/engine/tools/${encodeURIComponent(subscriptionId)}`);
}

export function fetchRecommendations() {
  return apiFetch<RecommendationsResponse>("/api/engine/recommendations");
}

export function fetchEmployees() {
  return apiFetch<EmployeesResponse>("/api/engine/employees");
}

export function fetchEmployee(employeeId: string) {
  return apiFetch<EmployeeDetail>(`/api/engine/employees/${encodeURIComponent(employeeId)}`);
}

export type RecommendationDecision = "approved" | "rejected";

/** POST /api/recommendations/:id/decision — persisted server-side and retained to memory. */
export function postRecommendationDecision(
  id: string,
  decision: RecommendationDecision,
  note?: string
) {
  return apiFetch<{ ok: true }>(`/api/recommendations/${encodeURIComponent(id)}/decision`, {
    method: "POST",
    body: JSON.stringify(note ? { decision, note } : { decision }),
  });
}

// ---------------------------------------------------------------------------
// Small shared helpers (pure, no JSX)
// ---------------------------------------------------------------------------

const TOOL_COLORS = ["#496B57", "#F29A62", "#6A8C77", "#C96F3A", "#3D5A49", "#849087", "#A9BDA9", "#E2A57D"];

/** Deterministic tile colour + initials for a tool name. */
export function toolVisual(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return { initials: initials || "?", color: TOOL_COLORS[hash % TOOL_COLORS.length] };
}

export function formatMoney(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

export function formatMoneyPrecise(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** renewal_date minus notice_period_days (the cancel-by date), ISO yyyy-mm-dd. */
export function noticeDeadline(renewalDate: string | null, noticeDays: number | null): string | null {
  if (!renewalDate || noticeDays === null) return null;
  const d = new Date(renewalDate + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() - noticeDays);
  return d.toISOString().slice(0, 10);
}

export function daysFromAsOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const a = new Date(AS_OF + "T00:00:00").getTime();
  const b = new Date(iso + "T00:00:00").getTime();
  if (Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

export type DerivedRenewalStatus = "healthy" | "upcoming" | "attention" | "expired";

export function derivedRenewalStatus(daysToRenewal: number | null): DerivedRenewalStatus {
  if (daysToRenewal === null) return "healthy";
  if (daysToRenewal < 0) return "expired";
  if (daysToRenewal <= 30) return "attention";
  if (daysToRenewal <= 60) return "upcoming";
  return "healthy";
}

export function formatConfidence(confidence: number | string): string {
  if (typeof confidence === "string") {
    return confidence.charAt(0).toUpperCase() + confidence.slice(1);
  }
  if (confidence <= 1) return `${Math.round(confidence * 100)}%`;
  if (confidence <= 100) return `${Math.round(confidence)}%`;
  return String(confidence);
}
