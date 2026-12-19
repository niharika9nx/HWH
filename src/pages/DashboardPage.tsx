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
          name: s.name.length > 10 ? s.name.slice(0, 10) + "…" : s.name,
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
      text: "A previous Salesforce negotiation (2025-08) achieved a 15% discount — use this as leverage against the proposed 8% uplift.",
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
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">
            Overview of your subscription spend, usage, and optimization signals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-500">Date range:</span>
          <div className="flex rounded-lg border border-slate-200 bg-white p-1">
            {RANGE_OPTIONS.map((o) => (
              <button
                key={o.value}
                onClick={() => setRange(o.value)}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  range === o.value
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          icon={Layers}
          label="Total Subscriptions"
          value={String(subscriptions.length)}
          sub="Across 9 categories"
          tone="indigo"
        />
        <StatCard
          icon={CreditCard}
          label="Total Monthly Spend"
          value={formatCurrency(totalMonthly)}
          sub="Current active stack"
          tone="blue"
        />
        <StatCard
          icon={Wallet}
          label="Total Annual Spend"
          value={formatCurrency(totalAnnual)}
          sub="Projected annualized"
          tone="slate"
        />
        <StatCard
          icon={Users}
          label="Active Users Across Tools"
          value={activeUsers.toLocaleString()}
          sub={`${unusedLicenses} unused licenses`}
          tone="indigo"
        />
        <StatCard
          icon={AlertTriangle}
          label="Unused / Underutilized Licenses"
          value={String(unusedLicenses)}
          sub="Across all subscriptions"
          tone="amber"
        />
        <StatCard
          icon={CalendarClock}
          label="Upcoming Renewals"
          value={String(upcomingRenewals)}
          sub="Within the next 45 days"
          tone="red"
        />
        <StatCard
          icon={TrendingDown}
          label="Potential Monthly Savings"
          value={formatCurrency(potentialSavings)}
          sub="Based on AI recommendations"
          tone="green"
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-5 xl:col-span-2">
          <SectionHeader
            title="Subscription Spending Overview"
            subtitle="Monthly spend compared to the previous period."
          />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={spendingData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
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
                  contentStyle={{ borderRadius: 10, border: "1px solid #e5e7eb", fontSize: 13 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="spend"
                  name="Current period"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="previous"
                  name="Previous period"
                  stroke="#94a3b8"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <SectionHeader
            title="Subscription Distribution"
            subtitle="Monthly spend by software category."
          />
          <div className="h-72 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categorySpend}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={70}
                  outerRadius={110}
                  paddingAngle={2}
                >
                  {categorySpend.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number) => formatCurrency(v)}
                  contentStyle={{ borderRadius: 10, border: "1px solid #e5e7eb", fontSize: 13 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 mt-2">
            {categorySpend.map((c) => (
              <div
                key={c.name}
                className="flex items-center gap-2 text-xs text-slate-600"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: c.color }}
                />
                <span className="truncate">{c.name}</span>
                <span className="ml-auto text-slate-400">{formatCurrency(c.value)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <SectionHeader
            title="Software Usage Analytics"
            subtitle="License utilization by tool (active vs. purchased)."
          />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={usageByTool}
                margin={{ top: 5, right: 10, left: 0, bottom: 30 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  width={40}
                />
                <Tooltip
                  formatter={(v: number) => [`${v}%`, "Utilization"]}
                  labelFormatter={(_: any, payload: any) => payload?.[0]?.payload?.fullName || ""}
                  contentStyle={{ borderRadius: 10, border: "1px solid #e5e7eb", fontSize: 13 }}
                />
                <Bar dataKey="utilization" name="Utilization" radius={[6, 6, 0, 0]} barSize={28}>
                  {usageByTool.map((entry, index) => (
                    <Cell
                      key={index}
                      fill={
                        entry.utilization >= 75
                          ? "#10b981"
                          : entry.utilization >= 50
                            ? "#f59e0b"
                            : "#f43f5e"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Healthy (≥75%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Moderate (50-74%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Low (&lt;50%)
            </span>
          </div>
        </div>
      </div>

      {/* Financial & Utilization */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-5 xl:col-span-2">
          <SectionHeader
            title="Spending by department"
            subtitle="Estimated allocation by owner/usage."
          />
          <div className="space-y-3">
            {departmentSpend.map((d) => {
              const max = Math.max(...departmentSpend.map((x) => x.amount));
              return (
                <div key={d.department}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-slate-700">{d.department}</span>
                    <span className="font-medium text-slate-900">{formatCurrency(d.amount)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${(d.amount / max) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 pt-4 border-t border-slate-200">
            <p className="text-xs text-slate-500">
              Note: Department spend is an allocation estimate based on tool ownership and usage distribution.
            </p>
          </div>
        </div>

        <div className="card p-5 xl:col-span-1">
          <SectionHeader
            title="License Utilization"
            subtitle="Purchased vs. actively used licenses across all tools."
          />
          <div className="grid grid-cols-3 gap-4 mb-5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Total purchased</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{totalLicenses}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4">
              <p className="text-xs text-emerald-700">In use</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700">{usedLicenses}</p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-4">
              <p className="text-xs text-amber-700">Unused</p>
              <p className="mt-1 text-2xl font-semibold text-amber-700">{unusedLicenses}</p>
            </div>
          </div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="text-slate-600">Overall utilization</span>
            <span className="font-semibold text-slate-900">{percent(usedLicenses, totalLicenses)}%</span>
          </div>
          <div className="h-3 rounded-full bg-slate-100 overflow-hidden mb-6">
            <div
              className="h-full rounded-full bg-indigo-600"
              style={{ width: `${percent(usedLicenses, totalLicenses)}%` }}
            />
          </div>

          <p className="text-sm font-semibold text-slate-900 mb-3">
            Underutilized subscriptions (&lt; 60%)
          </p>
          <div className="space-y-3">
            {underutilized.map((s) => {
              const util = percent(s.licensesUsed, s.licensesTotal);
              return (
                <div key={s.id} className="flex items-center gap-3">
                  <span className="w-28 text-sm text-slate-700 truncate">{s.name}</span>
                  <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${util}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600 w-10 text-right">
                    {util}%
                  </span>
                  <span className="text-xs text-slate-400 w-20 text-right">
                    {s.licensesTotal - s.licensesUsed} unused
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Renewals + Insights */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-5 xl:col-span-2">
          <SectionHeader
            title="Upcoming Renewals"
            subtitle="Renewals and deadlines that need your attention."
            action={
              <button
                onClick={() => navigate("/app/renewals")}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                View all <ArrowRight size={14} />
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 pr-4">Software</th>
                  <th className="py-3 pr-4">Renewal date</th>
                  <th className="py-3 pr-4">Cost</th>
                  <th className="py-3 pr-4">Days remaining</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {renewals.slice(0, 6).map((r) => {
                  const tone = renewalTone(r.daysRemaining);
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-50 cursor-pointer"
                      onClick={() => navigate(`/app/tools/${r.softwareId}`)}
                    >
                      <td className="py-3 pr-4 font-medium text-slate-900">{r.software}</td>
                      <td className="py-3 pr-4 text-slate-600">{formatDate(r.renewalDate)}</td>
                      <td className="py-3 pr-4 text-slate-700">
                        {formatCurrency(r.cost)}<span className="text-slate-400">/yr</span>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={
                            tone === "red"
                              ? "text-rose-600 font-medium"
                              : tone === "amber"
                                ? "text-amber-600 font-medium"
                                : "text-slate-700"
                          }
                        >
                          {r.daysRemaining} days
                        </span>
                      </td>
                      <td className="py-3">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5 xl:col-span-1">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900 tracking-tight">AI Insights</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[10px] font-semibold ring-1 ring-indigo-200">
                  <Brain size={11} /> Memory-aware
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Generated from usage, spend, and historical context.
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {insights.map((ins, i) => (
              <button
                key={i}
                onClick={ins.action || (() => {})}
                className="w-full text-left rounded-xl border border-slate-200 p-3.5 hover:bg-slate-50 hover:border-slate-300 transition-colors"
              >
                <div className="flex gap-3">
                  <span
                    className={`mt-1 h-2 w-2 rounded-full flex-shrink-0 ${insightDotColor(ins.tone)}`}
                  />
                  <p className="text-sm text-slate-700 leading-relaxed">{ins.text}</p>
                </div>
              </button>
            ))}
          </div>
          <button
            onClick={() => navigate("/app/recommendations")}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-50 text-indigo-700 px-4 py-2.5 text-sm font-medium hover:bg-indigo-100 transition-colors"
          >
            <Sparkles size={16} /> Review {pendingRecs} pending recommendations
          </button>
        </div>
      </div>

      {/* Duplicate Software Detection */}
      <div className="card p-5">
        <SectionHeader
          title="Duplicate Software Detection"
          subtitle="Overlapping tools with potential consolidation opportunities."
        />
        <div className="space-y-4">
          {overlapGroups.map((g) => (
            <div key={g.name} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{g.name}</p>
                  <p className="text-sm text-slate-500 mt-0.5">{g.tools.join(" · ")}</p>
                </div>
                <span className="inline-flex items-center rounded-full bg-amber-50 text-amber-700 px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-amber-200">
                  Overlap
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Departments</p>
                  <p className="mt-0.5 text-slate-700">{g.departments.join(", ")}</p>
                </div>
                <div>
                  <p className="text-slate-500">Combined annual cost</p>
                  <p className="mt-0.5 text-slate-900 font-semibold">
                    {formatCurrency(g.combinedAnnual)}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                <span className="font-medium text-slate-700">AI assessment:</span> {g.note}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
