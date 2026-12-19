import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import type { Admin, Company, Recommendation } from "../data/types";
import { apiFetch, ApiError, UNAUTHORIZED_EVENT } from "../lib/api";

export type RecommendationDecisionStatus = Recommendation["status"];

export interface Department { name: string; employees: number; active: number; tools_owned: number; annual_cost_owned: number }
export interface CompanyInfo extends Company {
  id: string;
  size: number;
  active_employees: number;
  fiscal_year_start: string;
  departmentDetails: Department[];
}

interface ApiUser { id: number; email: string; name: string; title: string; phone: string }

interface AppState {
  /** null while the session check is in flight. */
  isAuthenticated: boolean;
  authChecked: boolean;
  admin: Admin;
  company: CompanyInfo | null;
  /** Optimistic decision overlay, so the UI updates before the refetch. */
  recommendationDecisions: Record<string, RecommendationDecisionStatus>;
  /** Re-validates the session against the server; true if a user is signed in. */
  refreshSession: () => Promise<boolean>;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: { name: string; email: string; password: string; title?: string }) => Promise<void>;
  logout: () => Promise<void>;
  updateAdmin: (patch: Partial<Admin> & { current_password?: string; new_password?: string }) => Promise<void>;
  updateCompany: (patch: Partial<Pick<Company, "email" | "phone" | "website" | "address">>) => Promise<void>;
  refreshCompany: () => Promise<void>;
  setRecommendationStatus: (id: string, status: RecommendationDecisionStatus) => void;
}

const AppContext = createContext<AppState | null>(null);

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
/** The seeded demo account was stored as "Demo Admin"; display it as "User" (existing DBs are not re-seeded). */
const displayName = (name: string) => (name.trim().toLowerCase() === "demo admin" ? "User" : name);
const toAdmin = (u: ApiUser | null): Admin => {
  const name = displayName(u?.name ?? "");
  return {
    name, email: u?.email ?? "", phone: u?.phone ?? "", title: u?.title ?? "", avatar: initials(name),
  };
};

function toCompany(c: any): CompanyInfo {
  return {
    id: c.id, name: c.name, industry: c.industry, size: c.size, fiscal_year_start: c.fiscal_year_start,
    email: c.contact?.email ?? "", phone: c.contact?.phone ?? "", website: c.contact?.website ?? "", address: c.contact?.address ?? "",
    employees: c.departments.reduce((t: number, d: Department) => t + d.employees, 0),
    active_employees: c.active_employees,
    departments: c.departments.map((d: Department) => d.name),
    departmentDetails: c.departments,
  };
}

const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [decisions, setDecisions] = useState<Record<string, RecommendationDecisionStatus>>({});

  const refreshCompany = useCallback(async () => {
    setCompany(toCompany(await apiFetch<any>("/api/company")));
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const r = await apiFetch<{ user: ApiUser }>("/api/auth/me");
      setUser(r.user);
      return true;
    } catch {
      setUser(null);
      return false;
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [refreshSession]);

  useEffect(() => {
    if (user) refreshCompany().catch(() => setCompany(null));
    else { setCompany(null); setDecisions({}); }
  }, [user, refreshCompany]);

  const value = useMemo<AppState>(() => ({
    isAuthenticated: user !== null,
    authChecked,
    admin: toAdmin(user),
    company,
    recommendationDecisions: decisions,
    refreshSession,
    login: async (email, password) => {
      const r = await apiFetch<{ user: ApiUser }>("/api/auth/login", json({ email, password }));
      setUser(r.user);
    },
    signup: async (input) => {
      const r = await apiFetch<{ user: ApiUser }>("/api/auth/signup", json(input));
      setUser(r.user);
    },
    logout: async () => {
      try { await apiFetch("/api/auth/logout", { method: "POST" }); } finally { setUser(null); }
    },
    updateAdmin: async (patch) => {
      const body: Record<string, string> = {};
      for (const k of ["name", "email", "phone", "title", "current_password", "new_password"] as const) {
        const v = (patch as Record<string, string | undefined>)[k];
        if (v !== undefined) body[k] = v;
      }
      const r = await apiFetch<{ user: ApiUser }>("/api/me", { method: "PATCH", body: JSON.stringify(body) });
      setUser(r.user);
    },
    updateCompany: async (patch) => {
      setCompany(toCompany(await apiFetch<any>("/api/company", { method: "PATCH", body: JSON.stringify(patch) })));
    },
    refreshCompany,
    setRecommendationStatus: (id, status) => setDecisions((prev) => ({ ...prev, [id]: status })),
  }), [user, authChecked, company, decisions, refreshCompany, refreshSession]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}

export { ApiError };
