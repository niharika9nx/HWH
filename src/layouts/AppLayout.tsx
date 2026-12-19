import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Bot, Building2, AppWindow, BarChart3, BellRing, Sparkles, FileText, Settings,
  Search, Bell, ChevronDown, LogOut, Menu, X, UserCircle
} from "lucide-react";
import { useState, useMemo } from "react";
import { Logo } from "../components/Logo";
import { Avatar, cn } from "../components/ui";
import { useApp } from "../context/AppContext";
import { alerts } from "../data/sampleData";

const nav = [
  { to: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/app/assistant", label: "AI Assistant", icon: Bot },
  { to: "/app/company", label: "Company Profile", icon: Building2 },
  { to: "/app/tools", label: "Software Tools", icon: AppWindow },
  { to: "/app/analytics", label: "Analytics & Insights", icon: BarChart3 },
  { to: "/app/renewals", label: "Renewals & Alerts", icon: BellRing },
  { to: "/app/recommendations", label: "AI Recommendations", icon: Sparkles },
  { to: "/app/reports", label: "Reports", icon: FileText },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

export default function AppLayout() {
  const { admin, logout } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [search, setSearch] = useState("");

  const pageTitle = useMemo(() => {
    const found = nav.find(n => location.pathname.startsWith(n.to));
    if (found) return found.label;
    if (location.pathname.startsWith("/app/tools/")) return "Software Details";
    return "Dashboard";
  }, [location.pathname]);

  const today = new Date("2026-06-19T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const unread = alerts.filter(a => a.severity !== "info").length;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    // simple route hints
    if (q.includes("renew")) navigate("/app/renewals");
    else if (q.includes("report")) navigate("/app/reports");
    else if (q.includes("recommend") || q.includes("ai")) navigate("/app/recommendations");
    else if (q.includes("analytic") || q.includes("spend")) navigate("/app/analytics");
    else if (q.includes("company") || q.includes("profile")) navigate("/app/company");
    else if (q.includes("setting")) navigate("/app/settings");
    else if (q.includes("assistant") || q.includes("chat")) navigate("/app/assistant");
    else navigate("/app/tools?q=" + encodeURIComponent(search.trim()));
    setSearch("");
    setMobileOpen(false);
  };

  const NavItems = ({ onClick }: { onClick?: () => void }) => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
      {nav.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onClick}
            className={({ isActive }) =>
              cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={18} className={isActive ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-600"} />
                <span className="flex-1">{item.label}</span>
                {item.label === "Renewals & Alerts" && unread > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-semibold text-white">{unread}</span>
                )}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center gap-3 px-5 border-b border-slate-200">
        <Logo size="sm" />
      </div>
      <NavItems onClick={onNavigate} />
      <div className="border-t border-slate-200 p-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="flex items-center gap-3">
            <Avatar name={admin.name} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900 truncate">{admin.name}</p>
              <p className="text-xs text-slate-500 truncate">Administrator</p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => { navigate("/app/settings"); onNavigate?.(); }} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
              <UserCircle size={14} /> Account
            </button>
            <button onClick={() => { logout(); navigate("/"); }} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-[272px] lg:flex-col z-30">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] shadow-xl animate-fade-in">
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-[-44px] p-2 text-white/90 hover:text-white">
              <X size={22} />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Main */}
      <div className="lg:pl-[272px] min-h-screen flex flex-col">
        {/* Header */}
        <header className="sticky top-0 z-20 bg-white/85 backdrop-blur border-b border-slate-200">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg">
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">Welcome back, Admin.</p>
              <p className="text-xs text-slate-500 truncate hidden sm:block">RE-KNEW · {today}</p>
            </div>

            <div className="flex-1" />

            <form onSubmit={handleSearch} className="hidden md:block w-full max-w-sm">
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tools, pages, renewals..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/80 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition"
                />
              </div>
            </form>

            <div className="relative">
              <button onClick={() => { setNotifOpen(v => !v); setProfileOpen(false); }} className="relative p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg">
                <Bell size={20} />
                {unread > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 card p-2 z-30 animate-fade-in">
                  <div className="px-3 py-2 flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900">Notifications</p>
                    <span className="text-xs text-slate-500">{unread} active</span>
                  </div>
                  <div className="max-h-80 overflow-auto">
                    {alerts.slice(0, 5).map(a => (
                      <button key={a.id} onClick={() => { navigate("/app/renewals"); setNotifOpen(false); }} className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-50">
                        <div className="flex items-start gap-2.5">
                          <span className={cn("mt-1.5 h-2 w-2 rounded-full flex-shrink-0", a.severity === "critical" ? "bg-rose-500" : a.severity === "warning" ? "bg-amber-500" : "bg-sky-500")} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{a.title}</p>
                            <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{a.description}</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <button onClick={() => { navigate("/app/renewals"); setNotifOpen(false); }} className="w-full mt-1 px-3 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50 rounded-lg">View all alerts</button>
                </div>
              )}
            </div>

            <div className="relative">
              <button onClick={() => { setProfileOpen(v => !v); setNotifOpen(false); }} className="flex items-center gap-2 rounded-lg hover:bg-slate-100 p-1.5 pr-2">
                <Avatar name={admin.name} size="sm" />
                <span className="hidden sm:block text-sm font-medium text-slate-700 max-w-[120px] truncate">{admin.name}</span>
                <ChevronDown size={14} className="text-slate-400 hidden sm:block" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 card p-1.5 z-30 animate-fade-in">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <p className="text-sm font-medium text-slate-900 truncate">{admin.name}</p>
                    <p className="text-xs text-slate-500 truncate">{admin.email}</p>
                  </div>
                  <button onClick={() => { navigate("/app/company"); setProfileOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-md">
                    <UserCircle size={16} className="text-slate-400" /> Company profile
                  </button>
                  <button onClick={() => { navigate("/app/settings"); setProfileOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-md">
                    <Settings size={16} className="text-slate-400" /> Settings
                  </button>
                  <div className="border-t border-slate-100 mt-1 pt-1">
                    <button onClick={() => { logout(); navigate("/"); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-md">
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
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </form>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1600px] animate-fade-in">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{pageTitle}</h1>
              <p className="text-sm text-slate-500 mt-1">
                {pageTitle === "Dashboard" && "A real-time overview of your subscription landscape, spend, and AI insights."}
                {pageTitle === "AI Assistant" && "Ask questions, analyze spend, and get context-aware recommendations powered by your subscription memory."}
                {pageTitle === "Company Profile" && "Manage administrator and company details used across your workspace."}
                {pageTitle === "Software Tools" && "Browse, filter, and manage all software subscriptions across your organization."}
                {pageTitle === "Software Details" && "Detailed subscription, usage, and AI analysis for this tool."}
                {pageTitle === "Analytics & Insights" && "Understand spend, utilization, and optimization opportunities across your stack."}
                {pageTitle === "Renewals & Alerts" && "Track upcoming renewals, deadlines, and critical subscription alerts."}
                {pageTitle === "AI Recommendations" && "Review AI-generated recommendations. All actions require administrator approval."}
                {pageTitle === "Reports" && "Generate and export subscription, usage, and optimization reports."}
                {pageTitle === "Settings" && "Configure workspace preferences, notifications, and integrations."}
              </p>
            </div>
            <Outlet />
          </div>
        </main>

        <footer className="px-6 py-4 border-t border-slate-200 bg-white/60 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>© 2026 RE-KNEW. All rights reserved.</span>
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span> All systems operational · Demo data</span>
        </footer>
      </div>

      {/* click-away overlays */}
      {(notifOpen || profileOpen) && <div className="fixed inset-0 z-10" onClick={() => { setNotifOpen(false); setProfileOpen(false); }} />}
    </div>
  );
}
