import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Bot, Building2, Users, AppWindow, BellRing, Sparkles, FileText, Settings,
  Search, Bell, ChevronDown, ChevronRight, ChevronLeft, LogOut, Menu, X, UserCircle
} from "lucide-react";
import { useState, useMemo } from "react";
import { Logo } from "../components/Logo";
import { Avatar, cn } from "../components/ui";
import { useApp } from "../context/AppContext";
import { AS_OF, useApi, type AlertsResponse } from "../lib/api";

const nav = [
  { to: "/app/assistant", label: "Agent", icon: Bot },
  { to: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [search, setSearch] = useState("");

  const pageTitle = useMemo(() => {
    const found = nav.find(n => location.pathname.startsWith(n.to));
    if (found) return found.label;
    if (location.pathname.startsWith("/app/tools/")) return "Software Details";
    return "Agent";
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

  const NavItems = ({ onClick, collapsed }: { onClick?: () => void; collapsed: boolean }) => (
    <nav className={cn("flex-1 overflow-y-auto space-y-1 py-4", collapsed ? "px-2" : "px-3")}>
      {nav.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onClick}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                "group relative flex items-center rounded-[18px] text-[13px] font-medium transition-colors duration-200",
                collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5",
                isActive
                  ? "bg-[#D7E3D5]/80 text-[#263B31] shadow-[inset_0_0_0_1px_rgba(73,107,87,0.12)]"
                  : "text-[#5F6F66] hover:bg-white/70 hover:text-[#263B31]"
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={20} strokeWidth={1.8} className={cn("shrink-0 transition-colors duration-200", isActive ? "text-[#496B57]" : "text-[#849087] group-hover:text-[#496B57]")} />
                {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                {!collapsed && item.label === "Employees" && (
                  <span className="inline-flex items-center rounded-full bg-[#FBE8D8] text-[#C96F3A] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ring-1 ring-inset ring-[#F6D3BC]">Admin</span>
                )}
                {!collapsed && item.label === "Renewals & Alerts" && unread > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F29A62] px-1.5 text-[10px] font-semibold text-white">{unread}</span>
                )}
                {collapsed && item.label === "Renewals & Alerts" && unread > 0 && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#F29A62] ring-2 ring-white/80" aria-hidden="true" />
                )}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  const SidebarContent = ({ onNavigate, collapsed = false, showToggle = false }: { onNavigate?: () => void; collapsed?: boolean; showToggle?: boolean }) => (
    <div className="flex h-full w-full flex-col bg-white/75 backdrop-blur-xl border-r border-[#DFE7DE]">
      <div className={cn(
        "border-b border-[#DFE7DE]",
        collapsed ? "flex h-[72px] flex-col items-center justify-center gap-1 px-2 py-2" : "flex h-[72px] items-center justify-between gap-3 px-4"
      )}>
        <Link to="/" aria-label="RE-KNEW home" title="View main page" className="rounded-lg hover:opacity-80 transition-opacity">
          {collapsed ? <Logo size="sm" markOnly /> : <Logo size="sm" />}
        </Link>
        {showToggle && (collapsed ? (
          <button onClick={() => setSidebarCollapsed(false)} className="flex h-6 w-6 items-center justify-center rounded-md text-[#496B57] hover:bg-[#EDF3EE] transition-colors" aria-label="Expand menu" title="Expand menu"><ChevronRight size={16} /></button>
        ) : (
          <button onClick={() => setSidebarCollapsed(true)} className="p-1.5 rounded-[14px] text-[#496B57] hover:bg-[#EDF3EE] transition-colors" aria-label="Collapse menu" title="Collapse menu"><ChevronLeft size={18} /></button>
        ))}
      </div>
      <NavItems onClick={onNavigate} collapsed={collapsed} />
      <div className={cn("border-t border-[#DFE7DE]", collapsed ? "px-2 py-3" : "p-4")}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Avatar name={admin.name} size="sm" />
            <button onClick={() => { void logout().finally(() => navigate("/")); }} className="flex h-9 w-9 items-center justify-center rounded-[14px] text-[#849087] hover:bg-[#EDF3EE] hover:text-[#496B57] transition-colors" aria-label="Log out" title="Log out">
              <LogOut size={16} strokeWidth={1.8} />
            </button>
          </div>
        ) : (
          <div className="rounded-[20px] bg-white/65 border border-[#DFE7DE] p-3.5 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <Avatar name={admin.name} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 truncate">{admin.name}</p>
                <p className="text-[11px] text-slate-500 truncate">Administrator</p>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={() => { navigate("/app/settings"); onNavigate?.(); }} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[14px] border border-slate-200/70 bg-white/70 px-2 py-2 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-slate-900 transition-colors duration-200">
                <UserCircle size={14} strokeWidth={1.8} /> Account
              </button>
              <button onClick={() => { void logout().finally(() => navigate("/")); }} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[14px] border border-slate-200/70 bg-white/70 px-2 py-2 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-slate-900 transition-colors duration-200">
                <LogOut size={14} strokeWidth={1.8} /> Logout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className={cn("bg-[#F3F6F1] text-slate-900", isAssistantPage ? "h-dvh min-h-0 overflow-hidden" : "min-h-screen")}>
      {/* Desktop sidebar */}
      <aside className={cn("hidden lg:fixed lg:inset-y-0 lg:flex lg:flex-col z-30 transition-[width] duration-300 ease-in-out", sidebarCollapsed ? "lg:w-[72px]" : "lg:w-[280px]")}>
        <SidebarContent collapsed={sidebarCollapsed} showToggle />
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/25 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[292px] shadow-2xl animate-fade-in">
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-[-44px] p-2 text-white/90 hover:text-white transition-colors" aria-label="Close menu">
              <X size={22} />
            </button>
            <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Main */}
      <div className={cn("flex flex-col transition-[padding] duration-300 ease-in-out", isAssistantPage ? "h-full min-h-0" : "min-h-screen", sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-[280px]")}>
        {/* Header */}
        <header className={cn("sticky top-0 z-20 bg-white/70 backdrop-blur-xl border-b border-[#DFE7DE]", isAssistantPage && "shrink-0")}>
          <div className="flex h-[72px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-2 -ml-2 text-slate-500 hover:text-slate-900 hover:bg-white/70 rounded-[14px] transition-colors duration-200" aria-label="Open menu">
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">Welcome back{admin.name ? `, ${admin.name.split(" ")[0]}` : ""}</p>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">{today}</p>
            </div>

            <div className="flex-1" />

            {!isAssistantPage && (
              <form onSubmit={handleSearch} className="hidden md:block w-full max-w-sm">
                <div className="relative">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tools, pages, renewals..."
                    className="w-full rounded-[16px] border border-slate-200/70 bg-white/60 pl-10 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#496B57]/15 focus:border-[#496B57] focus:bg-white/90 transition-all duration-200"
                  />
                </div>
              </form>
            )}

            <div className="relative">
              <button onClick={() => { setNotifOpen(v => !v); setProfileOpen(false); }} className="relative p-2.5 text-slate-500 hover:text-slate-900 hover:bg-white/70 rounded-[16px] transition-colors duration-200" aria-label="Notifications">
                <Bell size={20} strokeWidth={1.8} />
                {unread > 0 && <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#F29A62] ring-2 ring-white/80" />}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 card !bg-white !backdrop-blur-none p-2 z-30 animate-fade-in">
                  <div className="px-3 py-2.5 flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900">Notifications</p>
                    <span className="text-xs text-slate-500">{unread} active</span>
                  </div>
                  <div className="max-h-80 overflow-auto">
                    {alertsRes.loading && <p className="px-3 py-3 text-xs text-slate-500">Loading alerts…</p>}
                    {alertsRes.error && <p className="px-3 py-3 text-xs text-rose-600">{alertsRes.error.message}</p>}
                    {!alertsRes.loading && !alertsRes.error && alerts.length === 0 && <p className="px-3 py-3 text-xs text-slate-500">No active alerts.</p>}
                    {alerts.slice(0, 6).map(a => (
                      <button key={a.id} onClick={() => { navigate(`/app/tools/${a.subscription_id}`); setNotifOpen(false); }} className="w-full text-left px-3 py-3 rounded-[16px] hover:bg-slate-50/80 transition-colors duration-200">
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
                  <button onClick={() => { navigate("/app/renewals"); setNotifOpen(false); }} className="w-full mt-1 px-3 py-2.5 text-sm font-medium text-[#496B57] hover:bg-[#EDF3EE] rounded-[16px] transition-colors duration-200">View all alerts</button>
                </div>
              )}
            </div>

            <div className="relative">
              <button onClick={() => { setProfileOpen(v => !v); setNotifOpen(false); }} className="flex items-center gap-2 rounded-[16px] hover:bg-white/70 p-1.5 pr-2.5 transition-colors duration-200">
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
                  <button onClick={() => { navigate("/app/company"); setProfileOpen(false); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50/80 rounded-[14px] transition-colors duration-200">
                    <UserCircle size={16} className="text-slate-400" /> Company profile
                  </button>
                  <button onClick={() => { navigate("/app/settings"); setProfileOpen(false); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50/80 rounded-[14px] transition-colors duration-200">
                    <Settings size={16} className="text-slate-400" /> Settings
                  </button>
                  <div className="border-t border-slate-100/80 mt-1 pt-1">
                    <button onClick={() => { void logout().finally(() => navigate("/")); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-rose-600 hover:bg-rose-50/70 rounded-[14px] transition-colors duration-200">
                      <LogOut size={16} /> Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          {/* Mobile search */}
          {!isAssistantPage && (
            <div className="md:hidden px-4 pb-3">
              <form onSubmit={handleSearch}>
                <div className="relative">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search..."
                    className="w-full rounded-[16px] border border-slate-200/70 bg-white/60 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#496B57]/15 focus:border-[#496B57] transition-all duration-200"
                  />
                </div>
              </form>
            </div>
          )}
        </header>

        <main className={cn("flex-1 px-4 sm:px-6 lg:px-10", isAssistantPage ? "flex min-h-0 flex-col py-4" : "py-8")}>
          {!isAssistantPage && (
            <div className="mx-auto max-w-[1560px] animate-fade-in">
              <div className="mb-8">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400 mb-2">RE-KNEW</p>
                <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-slate-900">{pageTitle}</h1>
              </div>
              <Outlet />
            </div>
          )}
          {isAssistantPage && (
            <div className="flex w-full min-h-0 flex-1 flex-col">
              <Outlet />
            </div>
          )}
        </main>

        {!isAssistantPage && (
          <footer className="px-6 lg:px-10 py-5 border-t border-slate-200/60 bg-white/30 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>© 2026 RE-KNEW. All rights reserved.</span>
            <span className="flex items-center gap-2"><span className={cn("h-1.5 w-1.5 rounded-full", !health.data ? "bg-slate-300" : healthOk ? "bg-[#496B57]" : "bg-[#F29A62]")}></span> {!health.data ? (health.error ? "Server unreachable" : "Checking status…") : healthOk ? "All systems operational" : "Running with reduced AI features"}</span>
          </footer>
        )}
      </div>

      {/* click-away overlays */}
      {(notifOpen || profileOpen) && <div className="fixed inset-0 z-10" onClick={() => { setNotifOpen(false); setProfileOpen(false); }} />}
    </div>
  );
}
