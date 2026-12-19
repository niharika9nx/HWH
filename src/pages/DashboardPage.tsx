import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CreditCard,
  Wallet,
  TrendingDown,
  Users,
  AlertTriangle,
  CalendarClock,
  Layers,
  ArrowRight,
  Sparkles,
  Brain,
  DollarSign,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  StatCard,
  SectionHeader,
  StatusBadge,
  formatCurrency,
  formatDate,
  renewalTone,
  percent,
} from "../components/ui";
import { subscriptions, renewals, spendingByMonth, categorySpend, departmentSpend } from "../data/sampleData";
import { useApp } from "../context/AppContext";

const RANGE_OPTIONS = [
  { label: "7 days", value: "7" },
  { label: "30 days", value: "30" },
  { label: "90 days", value: "90" },
  { label: "1 year", value: "365" },
];

export default function DashboardPage() {
  const navigate = useNavigate();
  const { recommendations } = useApp();
  const [range, setRange] = useState("365");

  const totalMonthly = subscriptions.reduce((s, t) => s + t.monthlyCost, 0);
  const totalAnnual = subscriptions.reduce((s, t) => s + t.annualCost, 0);
  const totalLicenses = subscriptions.reduce((s, t) => s + t.licensesTotal, 0);
  const usedLicenses = subscriptions.reduce((s, t) => s + t.licensesUsed, 0);
  const unusedLicenses = totalLicenses - usedLicenses;
  const activeUsers = usedLicenses;
  const upcomingRenewals = renewals.filter((r) => r.daysRemaining <= 45).length;
  const potentialSavings = 5669;

  const usageByTool = useMemo(
    () =>
      subscriptions
        .map((s) => ({
          name: s.name.length > 10 ? s.name.slice(0, 10) + "..." : s.name,
          fullName: s.name,
          utilization: percent(s.licensesUsed, s.licensesTotal),
          active: s.licensesUsed,
          total: s.licensesTotal,
          color: s.color,
        }))
        .sort((a, b) => b.utilization - a.utilization),
    [],
  );

  const mostUsed = [...subscriptions]
    .sort(
      (a, b) =>
        (b.licensesUsed / b.licensesTotal) - (a.licensesUsed / a.licensesTotal),
    )
    .slice(0, 4);
  const leastUsed = [...subscriptions]
    .sort(
      (a, b) =>
        (a.licensesUsed / a.licensesTotal) - (b.licensesUsed / b.licensesTotal),
    )
    .slice(0, 4);
  const avgUtil = Math.round(
    subscriptions.reduce(
      (s, t) => s + (t.licensesUsed / t.licensesTotal) * 100,
      0,
    ) / subscriptions.length,
  );

  const underutilized = subscriptions.filter(
    (s) => percent(s.licensesUsed, s.licensesTotal) < 60,
  );

  // Simulate range by slicing spending data (demo)
  const spendingData = useMemo(() => {
    if (range === "7")
      return spendingByMonth.slice(-1).map((m) => ({ ...m, month: "This week" }));
    if (range === "30") return spendingByMonth.slice(-2);
    if (range === "90") return spendingByMonth.slice(-3);
    return spendingByMonth;
  }, [range]);

  const overlapGroups = [
    {
      name: "Project management",
      tools: ["Jira", "Asana"],
      departments: ["Engineering", "Marketing", "Operations", "Design"],
      combinedAnnual: 25200 + 16188,
      note: "Jira is widely adopted (129 active users). Asana usage is declining (27 active users). Consolidation into Jira is recommended, pending Marketing workflow review.",
    },
    {
      name: "Meetings / communication",
      tools: ["Zoom", "Microsoft Teams (bundled)"],
      departments: ["Sales", "Customer Success", "Marketing", "Operations"],
      combinedAnnual: 28800,
      note: "Zoom utilization is 51% and internal meetings have shifted to Teams. Keep limited Zoom licenses for external webinars/sales calls.",
    },
    {
      name: "File storage",
      tools: ["Dropbox Business", "Google Drive (bundled)"],
      departments: ["Marketing", "Design", "Sales"],
      combinedAnnual: 18000,
      note: "Primary storage migrated to Google Drive in 2025-Q2. Dropbox utilization is 37% with residual usage only.",
    },
  ];

  const pendingRecs = recommendations.filter((r) => r.status === "pending").length;

  const insights = [
    // Actionable insights (from Dashboard)
    {
      tone: "amber" as const,
      text: "12 licenses appear underutilized in Zoom (51% utilization) with overlapping Teams coverage.",
      action: () => navigate("/app/tools/zoom"),
    },
    {
      tone: "amber" as const,
      text: "Two departments are using software with overlapping functionality: Jira and Asana.",
      action: () => navigate("/app/tools/jira"),
    },
    {
      tone: "red" as const,
      text: "Your annual renewal for Zoom is approaching in 9 days ($28,800/yr).",
      action: () => navigate("/app/renewals"),
    },
    {
      tone: "green" as const,
      text: "Potential savings of $5,669/mo identified through subscription optimization.",
      action: () => navigate("/app/recommendations"),
    },
    // Advisory insights (from Analytics)
    {
      tone: "warn" as const,
      text: "Zoom has 40%+ unused licenses (59 seats) while Teams already covers internal meetings.",
    },
    {
      tone: "good" as const,
      text: "GitHub Enterprise is the most efficiently used engineering tool at 96% utilization.",
    },
    {
      tone: "warn" as const,
      text: "Two project-management tools (Jira and Asana) provide overlapping functionality across 4 departments.",
    },
    {
      tone: "info" as const,
      text: "A previous Salesforce negotiation (2025-08) achieved a 15% discount - use this as leverage against the proposed 8% uplift.",
    },
    {
      tone: "warn" as const,
      text: "Notion usage dropped 14% over 6 months following the Confluence rollout in Engineering.",
    },
    {
      tone: "good" as const,
      text: "Potential savings of $68,028/year identified across 5 optimization opportunities.",
    },
  ];

  const insightDotColor = (tone: string) => {
    switch (tone) {
      case "green":
      case "good":
        return "bg-emerald-500";
      case "amber":
      case "warn":
        return "bg-amber-500";
      case "red":
        return "bg-rose-500";
      case "info":
        return "bg-sky-500";
      default:
        return "bg-slate-500";
    }
  };

  return (
    <div className="space-y-8">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex rounded-[12px] border border-slate-200/70 bg-white/70 p-1 backdrop-blur-sm">
          {RANGE_OPTIONS.map((o) => (
            <button
              key={o.value}
              onClick={() => setRange(o.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-[9px] transition-all duration-200 ${
                range === o.value
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-900 hover:bg-white"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard icon={Layers} label="Total Subscriptions" value={String(subscriptions.length)} tone="slate" />
        <StatCard icon={CreditCard} label="Monthly Spend" value={formatCurrency(totalMonthly)} tone="slate" />
        <StatCard icon={Wallet} label="Annual Spend" value={formatCurrency(totalAnnual)} tone="slate" />
        <StatCard icon={Users} label="Active Licenses" value={usedLicenses.toLocaleString()} tone="slate" />
        <StatCard icon={AlertTriangle} label="Unused Licenses" value={String(unusedLicenses)} tone="amber" />
        <StatCard icon={CalendarClock} label="Upcoming Renewals" value={String(upcomingRenewals)} tone="amber" />
        <StatCard icon={TrendingDown} label="Potential Savings" value={formatCurrency(potentialSavings)} tone="green" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-6 xl:col-span-2">
          <SectionHeader title="Spending trend" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={spendingData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7eaf0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                  width={45}
                />
                <Tooltip
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ borderRadius: 12, border: "1px solid #e7eaf0", fontSize: 12, boxShadow: "0 8px 24px rgba(15,23,42,0.06)" }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="spend" name="Current" stroke="#4f46e5" strokeWidth={2.2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} />
                <Line type="monotone" dataKey="previous" name="Previous" stroke="#a3b0c2" strokeWidth={1.8} strokeDasharray="5 5" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6">
          <SectionHeader title="Spend by category" />
          <div className="h-64 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categorySpend} dataKey="value" nameKey="name" innerRadius={68} outerRadius={100} paddingAngle={2} stroke="none">
                  {categorySpend.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatCurrency(v)} contentStyle={{ borderRadius: 12, border: "1px solid #e7eaf0", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-2">
            {categorySpend.slice(0, 5).map((c) => (
              <div key={c.name} className="flex items-center gap-2.5 text-xs text-slate-600">
                <span className="h-2 w-2 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                <span className="truncate flex-1">{c.name}</span>
                <span className="text-slate-400 tabular-nums">{formatCurrency(c.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="card p-6">
          <SectionHeader title="License utilization" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={usageByTool} margin={{ top: 5, right: 10, left: 0, bottom: 28 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7eaf0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} interval={0} angle={-25} textAnchor="end" />
                <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} domain={[0, 100]} tickFormatter={(v) => `${v}%`} width={40} />
                <Tooltip
                  formatter={(v: number) => [`${v}%`, "Utilization"]}
                  labelFormatter={(_: any, payload: any) => payload?.[0]?.payload?.fullName || ""}
                  contentStyle={{ borderRadius: 12, border: "1px solid #e7eaf0", fontSize: 12 }}
                />
                <Bar dataKey="utilization" name="Utilization" radius={[6, 6, 0, 0]} barSize={26}>
                  {usageByTool.map((entry, index) => (
                    <Cell
                      key={index}
                      fill={entry.utilization >= 75 ? "#10b981" : entry.utilization >= 50 ? "#f59e0b" : "#f43f5e"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Healthy (75% or more)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Moderate (50-74%)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Low (&lt;50%)</span>
          </div>
        </div>

        <div className="card p-6">
          <SectionHeader title="Spend by department" />
          <div className="space-y-4">
            {departmentSpend.map((d) => {
              const max = Math.max(...departmentSpend.map((x) => x.amount));
              return (
                <div key={d.department}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="text-slate-600">{d.department}</span>
                    <span className="font-medium text-slate-900 tabular-nums">{formatCurrency(d.amount)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-500/80" style={{ width: `${(d.amount / max) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Renewals + Insights */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-6 xl:col-span-2">
          <SectionHeader
            title="Upcoming renewals"
            action={
              <button
                onClick={() => navigate("/app/renewals")}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1.5 transition-colors duration-200"
              >
                View all <ArrowRight size={14} />
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-[0.08em] border-b border-slate-200/70">
                  <th className="py-3 pr-4 font-semibold">Software</th>
                  <th className="py-3 pr-4 font-semibold">Renewal date</th>
                  <th className="py-3 pr-4 font-semibold">Cost</th>
                  <th className="py-3 pr-4 font-semibold">Days left</th>
                  <th className="py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80">
                {renewals.slice(0, 6).map((r) => {
                  const tone = renewalTone(r.daysRemaining);
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-50/70 cursor-pointer transition-colors duration-150"
                      onClick={() => navigate(`/app/tools/${r.softwareId}`)}
                    >
                      <td className="py-3.5 pr-4 font-medium text-slate-900">{r.software}</td>
                      <td className="py-3.5 pr-4 text-slate-500">{formatDate(r.renewalDate)}</td>
                      <td className="py-3.5 pr-4 text-slate-700 tabular-nums">
                        {formatCurrency(r.cost)}<span className="text-slate-400 font-normal">/yr</span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className={tone === "red" ? "text-rose-600 font-medium" : tone === "amber" ? "text-amber-600 font-medium" : "text-slate-600"}>
                          {r.daysRemaining}d
                        </span>
                      </td>
                      <td className="py-3.5">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-6 xl:col-span-1">
          <div className="flex items-center justify-between gap-3 mb-5">
            <h2 className="text-[17px] font-semibold text-slate-900 tracking-tight">AI insights</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50/80 text-indigo-600 px-2 py-0.5 text-[10px] font-medium ring-1 ring-indigo-100">
              <Brain size={11} /> Memory
            </span>
          </div>
          <div className="space-y-2.5">
            {insights.slice(0, 6).map((ins, i) => (
              <button
                key={i}
                onClick={ins.action || (() => {})}
                className="w-full text-left rounded-[14px] border border-slate-200/60 bg-white/40 p-3.5 hover:bg-white hover:border-slate-300/70 transition-all duration-200"
              >
                <div className="flex gap-3">
                  <span className={`mt-1.5 h-1.5 w-1.5 rounded-full flex-shrink-0 ${insightDotColor(ins.tone)}`} />
                  <p className="text-[13px] text-slate-600 leading-relaxed">{ins.text}</p>
                </div>
              </button>
            ))}
          </div>
          <button
            onClick={() => navigate("/app/recommendations")}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-[12px] bg-indigo-50/70 text-indigo-700 px-4 py-2.5 text-sm font-medium hover:bg-indigo-100/70 transition-colors duration-200"
          >
            <Sparkles size={15} /> {pendingRecs} pending recommendations
          </button>
        </div>
      </div>

      {/* Duplicate Software Detection */}
      <div className="card p-6">
        <SectionHeader title="Overlap detection" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {overlapGroups.map((g) => (
            <div key={g.name} className="rounded-[16px] border border-slate-200/70 bg-white/40 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900 text-sm">{g.name}</p>
                  <p className="text-xs text-slate-500 mt-1">{g.tools.join(" · ")}</p>
                </div>
                <span className="inline-flex items-center rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ring-amber-200/70">
                  Overlap
                </span>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="text-slate-500">Combined annual cost</span>
                <span className="text-slate-900 font-semibold tabular-nums">{formatCurrency(g.combinedAnnual)}</span>
              </div>
              <p className="mt-3 text-[12px] text-slate-500 leading-relaxed line-clamp-3">{g.note}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
