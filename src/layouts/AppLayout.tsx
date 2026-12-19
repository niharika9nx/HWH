import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Bot, Building2, Users, AppWindow, BellRing, Sparkles, FileText, Settings,
  Search, Bell, ChevronDown, LogOut, Menu, X, UserCircle
} from "lucide-react";
import { useState, useMemo, useLayoutEffect } from "react";
import { Logo } from "../components/Logo";
import { Avatar, cn } from "../components/ui";
import { useApp } from "../context/AppContext";
import { AS_OF, useApi, type AlertsResponse } from "../lib/api";

const nav = [
  { to: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/app/assistant", label: "AI Assistant", icon: Bot },
  { to: "/app/company", label: "Company Profile", icon: Building2 },
  { to: "/app/employees", label: "Employees", icon: Users },
  { to: "/app/tools", label: "Software Tools", icon: AppWindow },
  { to: "/app/renewals", label: "Renewals & Alerts", icon: BellRing },
  { to: "/app/recommendations", label: "AI Recommendations", icon: Sparkles },
  { to: "/app/reports", label: "Reports", icon: FileText },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

export default function AppLayout() {
  const { admin, logout } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const isAssistantPage = location.pathname === "/app/assistant";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [search, setSearch] = useState("");

  useLayoutEffect(() => {
    if (location.pathname !== "/app/assistant") {
      window.scrollTo(0, 0);
    }
  }, [location.pathname]);

  const pageTitle = useMemo(() => {
    const found = nav.find(n => location.pathname.startsWith(n.to));
    if (found) return found.label;
    if (location.pathname.startsWith("/app/tools/")) return "Software Details";
    return "Dashboard";
  }, [location.pathname]);

  const today = new Date(AS_OF + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const alertsRes = useApi<AlertsResponse>("/api/engine/alerts");
  const health = useApi<{ db: string; groqConfigured: boolean; hindsightConfigured: boolean }>("/health");
  const healthOk = !!health.data && health.data.db === "connected" && health.data.groqConfigured && health.data.hindsightConfigured;
  const alerts = alertsRes.data?.alerts ?? [];
  const unread = alerts.filter(a => a.severity !== "info").length;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    if (q.includes("renew")) navigate("/app/renewals");
    else if (q.includes("report")) navigate("/app/reports");
    else if (q.includes("recommend")) navigate("/app/recommendations");
    else if (q.includes("company") || q.includes("profile")) navigate("/app/company");
    else if (q.includes("employee") || q.includes("people") || q.includes("staff")) navigate("/app/employees");
    else if (q.includes("setting")) navigate("/app/settings");
    else if (q.includes("assistant") || q.includes("chat")) navigate("/app/assistant");
    else navigate("/app/tools?q=" + encodeURIComponent(search.trim()));
    setSearch("");
    setMobileOpen(false);
  };

  const NavItems = ({ onClick }: { onClick?: () => void }) => (
    <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
      {nav.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onClick}
            className={({ isActive }) =>
              cn(
                "group flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[13px] font-medium transition-all duration-200",
                isActive
                  ? "bg-[#D7E3D5]/80 text-[#263B31] shadow-[inset_0_0_0_1px_rgba(73,107,87,0.12)]"
                  : "text-[#5F6F66] hover:bg-white/70 hover:text-[#263B31]"
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={18} strokeWidth={1.8} className={cn("transition-colors duration-200", isActive ? "text-[#496B57]" : "text-[#849087] group-hover:text-[#496B57]")} />
                <span className="flex-1 truncate">{item.label}</span>
                {item.label === "Employees" && (
                  <span className="inline-flex items-center rounded-full bg-[#FBE8D8] text-[#C96F3A] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ring-1 ring-inset ring-[#F6D3BC]">Admin</span>
                )}
                {item.label === "Renewals & Alerts" && unread > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F29A62] px-1.5 text-[10px] font-semibold text-white">{unread}</span>
                )}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex h-full flex-col bg-white/75 backdrop-blur-xl border-r border-[#DFE7DE]">
      <div className="flex h-[72px] items-center gap-3 px-6 border-b border-[#DFE7DE]">
        <Logo size="sm" />
      </div>
      <NavItems onClick={onNavigate} />
      <div className="border-t border-[#DFE7DE] p-4">
        <div className="rounded-[16px] bg-white/65 border border-[#DFE7DE] p-3.5 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <Avatar name={admin.name} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900 truncate">{admin.name}</p>
              <p className="text-[11px] text-slate-500 truncate">Administrator</p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => { navigate("/app/settings"); onNavigate?.(); }} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-slate-200/70 bg-white/70 px-2 py-2 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-slate-900 transition-colors duration-200">
              <UserCircle size={14} strokeWidth={1.8} /> Account
            </button>
            <button onClick={() => { void logout().finally(() => navigate("/")); }} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-slate-200/70 bg-white/70 px-2 py-2 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-slate-900 transition-colors duration-200">
              <LogOut size={14} strokeWidth={1.8} /> Logout
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className={cn("bg-[#F3F6F1] text-slate-900", isAssistantPage ? "h-dvh min-h-0 overflow-hidden" : "min-h-screen")}>
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-[280px] lg:flex-col z-30">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/25 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[292px] shadow-2xl animate-fade-in">
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-[-44px] p-2 text-white/90 hover:text-white transition-colors" aria-label="Close menu">
              <X size={22} />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Main */}
      <div className={cn("lg:pl-[280px] flex flex-col", isAssistantPage ? "h-full min-h-0" : "min-h-screen")}>
        {/* Header */}
        <header className={cn("sticky top-0 z-20 bg-white/70 backdrop-blur-xl border-b border-[#DFE7DE]", isAssistantPage && "shrink-0")}>
          <div className="flex h-[72px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-2 -ml-2 text-slate-500 hover:text-slate-900 hover:bg-white/70 rounded-[10px] transition-colors duration-200" aria-label="Open menu">
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">Welcome back{admin.name ? `, ${admin.name.split(" ")[0]}` : ""}</p>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">{today}</p>
            </div>

            <div className="flex-1" />

            <form onSubmit={handleSearch} className="hidden md:block w-full max-w-sm">
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tools, pages, renewals..."
                  className="w-full rounded-[12px] border border-slate-200/70 bg-white/60 pl-10 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#496B57]/15 focus:border-[#496B57] focus:bg-white/90 transition-all duration-200"
                />
              </div>
            </form>

            <div className="relative">
              <button onClick={() => { setNotifOpen(v => !v); setProfileOpen(false); }} className="relative p-2.5 text-slate-500 hover:text-slate-900 hover:bg-white/70 rounded-[12px] transition-colors duration-200" aria-label="Notifications">
                <Bell size={20} strokeWidth={1.8} />
                {unread > 0 && <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#F29A62] ring-2 ring-white/80" />}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 card p-2 z-30 animate-fade-in">
                  <div className="px-3 py-2.5 flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900">Notifications</p>
                    <span className="text-xs text-slate-500">{unread} active</span>
                  </div>
                  <div className="max-h-80 overflow-auto">
                    {alertsRes.loading && <p className="px-3 py-3 text-xs text-slate-500">Loading alerts…</p>}
                    {alertsRes.error && <p className="px-3 py-3 text-xs text-rose-600">{alertsRes.error.message}</p>}
                    {!alertsRes.loading && !alertsRes.error && alerts.length === 0 && <p className="px-3 py-3 text-xs text-slate-500">No active alerts.</p>}
                    {alerts.slice(0, 6).map(a => (
                      <button key={a.id} onClick={() => { navigate(`/app/tools/${a.subscription_id}`); setNotifOpen(false); }} className="w-full text-left px-3 py-3 rounded-[12px] hover:bg-slate-50/80 transition-colors duration-200">
                        <div className="flex items-start gap-3">
                          <span className={cn("mt-1.5 h-1.5 w-1.5 rounded-full flex-shrink-0", a.severity === "critical" ? "bg-rose-500" : a.severity === "warning" ? "bg-[#F29A62]" : "bg-sky-500")} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{a.title}</p>
                            <p className="text-xs text-slate-500 line-clamp-2 mt-0.5 leading-relaxed">{a.description}</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <button onClick={() => { navigate("/app/renewals"); setNotifOpen(false); }} className="w-full mt-1 px-3 py-2.5 text-sm font-medium text-[#496B57] hover:bg-[#EDF3EE] rounded-[12px] transition-colors duration-200">View all alerts</button>
                </div>
              )}
            </div>

            <div className="relative">
              <button onClick={() => { setProfileOpen(v => !v); setNotifOpen(false); }} className="flex items-center gap-2 rounded-[12px] hover:bg-white/70 p-1.5 pr-2.5 transition-colors duration-200">
                <Avatar name={admin.name} size="sm" />
                <span className="hidden sm:block text-sm font-medium text-slate-700 max-w-[120px] truncate">{admin.name}</span>
                <ChevronDown size={14} className="text-slate-400 hidden sm:block" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 card p-1.5 z-30 animate-fade-in">
                  <div className="px-3 py-3 border-b border-slate-100/80 mb-1">
                    <p className="text-sm font-medium text-slate-900 truncate">{admin.name}</p>
                    <p className="text-xs text-slate-500 truncate">{admin.email}</p>
                  </div>
                  <button onClick={() => { navigate("/app/company"); setProfileOpen(false); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50/80 rounded-[10px] transition-colors duration-200">
                    <UserCircle size={16} className="text-slate-400" /> Company profile
                  </button>
                  <button onClick={() => { navigate("/app/settings"); setProfileOpen(false); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50/80 rounded-[10px] transition-colors duration-200">
                    <Settings size={16} className="text-slate-400" /> Settings
                  </button>
                  <div className="border-t border-slate-100/80 mt-1 pt-1">
                    <button onClick={() => { void logout().finally(() => navigate("/")); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-rose-600 hover:bg-rose-50/70 rounded-[10px] transition-colors duration-200">
                      <LogOut size={16} /> Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          {/* Mobile search */}
          <div className="md:hidden px-4 pb-3">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="w-full rounded-[12px] border border-slate-200/70 bg-white/60 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#496B57]/15 focus:border-[#496B57] transition-all duration-200"
                />
              </div>
            </form>
          </div>
        </header>

        <main className={cn("flex-1 px-4 sm:px-6 lg:px-10 py-8", isAssistantPage && "flex min-h-0 flex-col py-4 sm:py-5")}>
          <div className={cn("mx-auto max-w-[1560px] animate-fade-in", isAssistantPage && "flex w-full min-h-0 flex-1 flex-col")}>
            <div className={cn("mb-8", isAssistantPage && "mb-4 sm:mb-5")}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400 mb-2">RE-KNEW</p>
              <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-slate-900">{pageTitle}</h1>
            </div>
            <Outlet />
          </div>
        </main>

        <footer className={cn("px-6 lg:px-10 py-5 border-t border-slate-200/60 bg-white/30 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2", isAssistantPage && "shrink-0")}>
          <span>© 2026 RE-KNEW. All rights reserved.</span>
          <span className="flex items-center gap-2"><span className={cn("h-1.5 w-1.5 rounded-full", !health.data ? "bg-slate-300" : healthOk ? "bg-[#496B57]" : "bg-[#F29A62]")}></span> {!health.data ? (health.error ? "Server unreachable" : "Checking status…") : healthOk ? "All systems operational" : "Running with reduced AI features"}</span>
        </footer>
      </div>

      {/* click-away overlays */}
      {(notifOpen || profileOpen) && <div className="fixed inset-0 z-10" onClick={() => { setNotifOpen(false); setProfileOpen(false); }} />}
    </div>
  );
}
