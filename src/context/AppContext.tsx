import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import { admin as defaultAdmin, company as defaultCompany, recommendations as defaultRecs } from "../data/sampleData";
import type { Admin, Company, Recommendation } from "../data/types";

interface AppState {
  isAuthenticated: boolean;
  admin: Admin;
  company: Company;
  recommendations: Recommendation[];
  login: (email: string) => void;
  logout: () => void;
  updateAdmin: (patch: Partial<Admin>) => void;
  updateCompany: (patch: Partial<Company>) => void;
  setRecommendationStatus: (id: string, status: Recommendation["status"]) => void;
}

const AppContext = createContext<AppState | null>(null);

const STORAGE_KEY = "pn_app_state_v1";

export function AppProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try { return localStorage.getItem(STORAGE_KEY + "_auth") === "1"; } catch { return false; }
  });
  const [adminState, setAdminState] = useState<Admin>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY + "_admin");
      return raw ? { ...defaultAdmin, ...JSON.parse(raw) } : defaultAdmin;
    } catch { return defaultAdmin; }
  });
  const [companyState, setCompanyState] = useState<Company>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY + "_company");
      return raw ? { ...defaultCompany, ...JSON.parse(raw) } : defaultCompany;
    } catch { return defaultCompany; }
  });
  const [recs, setRecs] = useState<Recommendation[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY + "_recs");
      return raw ? JSON.parse(raw) : defaultRecs;
    } catch { return defaultRecs; }
  });

  useEffect(() => { try { localStorage.setItem(STORAGE_KEY + "_auth", isAuthenticated ? "1" : "0"); } catch {} }, [isAuthenticated]);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY + "_admin", JSON.stringify(adminState)); } catch {} }, [adminState]);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY + "_company", JSON.stringify(companyState)); } catch {} }, [companyState]);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY + "_recs", JSON.stringify(recs)); } catch {} }, [recs]);

  const value = useMemo<AppState>(() => ({
    isAuthenticated,
    admin: adminState,
    company: companyState,
    recommendations: recs,
    login: (_email: string) => setIsAuthenticated(true),
    logout: () => setIsAuthenticated(false),
    updateAdmin: (patch) => setAdminState((p) => ({ ...p, ...patch })),
    updateCompany: (patch) => setCompanyState((p) => ({ ...p, ...patch })),
    setRecommendationStatus: (id, status) => setRecs((prev) => prev.map((r) => r.id === id ? { ...r, status } : r)),
  }), [isAuthenticated, adminState, companyState, recs]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
