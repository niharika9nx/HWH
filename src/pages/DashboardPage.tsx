import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  CreditCard,
  Wallet,
  TrendingDown,
  AlertTriangle,
  CalendarClock,
  Layers,
  ArrowRight,
  Sparkles,
  Brain,
  Trash2,
  UserMinus,
  PiggyBank,
  ServerCrash,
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
  EmptyState,
  SkeletonBlock,
  formatCurrency,
} from "../components/ui";
import {
  useApi,
  AS_OF,
  BACKEND_ERROR_HINT,
  formatDateShort,
  derivedRenewalStatus,
  type EngineSummary,
  type ToolsResponse,
  type RecommendationsResponse,
} from "../lib/api";
import { useApp } from "../context/AppContext";

const CATEGORY_COLORS = ["#496B57", "#6A8C77", "#A9BDA9", "#F29A62", "#7FA08A", "#5B7F69", "#C7D9CC", "#E2A57D", "#849087", "#3D5A49"];

export default function DashboardPage() {
  const navigate = useNavigate();
  const { recommendationDecisions } = useApp();
  const summary = useApi<EngineSummary>("/api/engine/summary");
  const toolsRes = useApi<ToolsResponse>("/api/engine/tools");
  const recsRes = useApi<RecommendationsResponse>("/api/engine/recommendations");

  const tools = useMemo(() => toolsRes.data?.tools ?? [], [toolsRes.data]);
  const primaryError = summary.error ?? toolsRes.error;

  const categorySpend = useMemo(() => {
    const byCat = new Map<string, number>();
    for (const t of tools) byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.annual_cost);
    return [...byCat.entries()]
      .map(([name, value], i) => ({ name, value, color: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [tools]);

  const usageByTool = useMemo(
    () =>
      [...tools]
        .map((t) => ({
          name: t.tool_name.length > 12 ? t.tool_name.slice(0, 12) + "..." : t.tool_name,
          fullName: t.tool_name,
          utilization: Math.round(t.utilization_pct),
        }))
        .sort((a, b) => b.utilization - a.utilization),
    [tools]
  );

  // Seats (assigned/active) aggregated across tools per month — real series
  // from each tool's monthly[] rather than a fabricated spend trend.
  const monthlySeats = useMemo(() => {
    const byMonth = new Map<string, { month: string; active: number; assigned: number }>();
    for (const t of tools) {
      for (const m of t.monthly ?? []) {
        const cur = byMonth.get(m.month) ?? { month: m.month, active: 0, assigned: 0 };
        cur.active += m.active;
        cur.assigned += m.assigned;
        byMonth.set(m.month, cur);
      }
    }
    return [...byMonth.values()];
  }, [tools]);

  const deptSeats = useMemo(() => {
    const byDept = new Map<string, { department: string; assigned: number; active: number }>();
    for (const t of tools) {
      for (const d of t.departments ?? []) {
        const cur = byDept.get(d.department) ?? { department: d.department, assigned: 0, active: 0 };
        cur.assigned += d.assigned;
        cur.active += d.active;
        byDept.set(d.department, cur);
      }
    }
    return [...byDept.values()].sort((a, b) => b.assigned - a.assigned);
  }, [tools]);

  const upcomingRenewals = useMemo(
    () =>
      [...tools]
        .filter((t) => t.renewal_date)
        .sort((a, b) => (a.days_to_renewal ?? 0) - (b.days_to_renewal ?? 0))
        .slice(0, 6),
    [tools]
  );

  const overlapGroups = useMemo(() => {
    const byCat = new Map<string, typeof tools>();
    for (const t of tools) {
      const list = byCat.get(t.category) ?? [];
      list.push(t);
      byCat.set(t.category, list);
    }
    return [...byCat.entries()]
      .filter(([, list]) => list.length > 1)
      .map(([category, list]) => ({
        category,
        names: list.map((t) => t.tool_name),
        combinedAnnual: list.reduce((s, t) => s + t.annual_cost, 0),
        avgUtil: Math.round(list.reduce((s, t) => s + t.utilization_pct, 0) / list.length),
        waste: list.reduce((s, t) => s + t.waste_annual, 0),
      }))
      .sort((a, b) => b.combinedAnnual - a.combinedAnnual)
      .slice(0, 3);
  }, [tools]);

  const pendingRecs = useMemo(() => {
    const list = recsRes.data?.recommendations ?? [];
    return list.filter((r) => (recommendationDecisions[r.id] ?? r.status) === "pending").length;
  }, [recsRes.data, recommendationDecisions]);

  const insights = useMemo(() => {
    const out: { tone: string; text: string; to: string }[] = [];
    const s = summary.data;
    if (s) {
      if (s.potential_savings_annual > 0) {
        out.push({
          tone: "good",
          text: `Potential savings of ${formatCurrency(s.potential_savings_annual)}/yr identified through subscription optimization.`,
          to: "/app/recommendations",
        });
      }
      if (s.dormant_seats_total > 0) {
        out.push({
          tone: "amber",
          text: `${s.dormant_seats_total} dormant seats across the stack are costing ${formatCurrency(s.total_waste_annual)}/yr.`,
          to: "/app/tools",
        });
      }
      if (s.leaver_licenses > 0) {
        out.push({
          tone: "red",
          text: `${s.leaver_licenses} licenses are still assigned to people who have left the company — reclaim them.`,
          to: "/app/employees",
        });
      }
      if (s.renewals_next_60d > 0) {
        out.push({
          tone: "amber",
          text: `${s.renewals_next_60d} tool(s) renew in the next 60 days — review seats and price before they auto-renew.`,
          to: "/app/renewals",
        });
      }
    }
    const soonest = [...tools]
      .filter((t) => t.days_to_renewal !== null && t.days_to_renewal >= 0)
      .sort((a, b) => (a.days_to_renewal ?? 0) - (b.days_to_renewal ?? 0))[0];
    if (soonest) {
      out.push({
        tone: "red",
        text: `${soonest.tool_name} renews in ${soonest.days_to_renewal} days (${formatDateShort(soonest.renewal_date)}, ${formatCurrency(soonest.annual_cost)}/yr).`,
        to: "/app/renewals",
      });
    }
    const worstWaste = [...tools].sort((a, b) => b.waste_annual - a.waste_annual)[0];
    if (worstWaste && worstWaste.waste_annual > 0) {
      out.push({
        tone: "amber",
        text: `${worstWaste.tool_name} has ${worstWaste.dormant_seats} dormant seats wasting ${formatCurrency(worstWaste.waste_annual)}/yr at ${Math.round(worstWaste.utilization_pct)}% utilization.`,
        to: `/app/tools/${encodeURIComponent(worstWaste.subscription_id)}`,
      });
    }
    const overList = tools.find((t) => t.price_per_seat_month > t.list_price_per_seat_month && t.list_price_per_seat_month > 0);
    if (overList) {
      out.push({
        tone: "info",
        text: `${overList.tool_name} is priced above list (${formatCurrency(overList.price_per_seat_month)} vs ${formatCurrency(overList.list_price_per_seat_month)}/seat/mo) — a renegotiation candidate.`,
        to: `/app/tools/${encodeURIComponent(overList.subscription_id)}`,
      });
    }
    const mostUsed = [...tools].sort((a, b) => b.utilization_pct - a.utilization_pct)[0];
    if (mostUsed) {
      out.push({
        tone: "good",
        text: `${mostUsed.tool_name} is the most efficiently used tool at ${Math.round(mostUsed.utilization_pct)}% utilization.`,
        to: `/app/tools/${encodeURIComponent(mostUsed.subscription_id)}`,
      });
    }
    return out.slice(0, 6);
  }, [summary.data, tools]);

  const insightDotColor = (tone: string) => {
    switch (tone) {
      case "green":
      case "good":
        return "bg-[#496B57]";
      case "amber":
      case "warn":
        return "bg-[#F29A62]";
      case "red":
        return "bg-rose-500";
      case "info":
        return "bg-sky-500";
      default:
        return "bg-slate-500";
    }
  };

  if (primaryError && !summary.data && !toolsRes.data) {
    return (
      <EmptyState
        icon={ServerCrash}
        title="Couldn't load dashboard data"
        description={`${BACKEND_ERROR_HINT} (${primaryError.message})`}
      />
    );
  }

  if (summary.loading || toolsRes.loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-32" />
          ))}
        </div>
        <SkeletonBlock className="h-80" />
        <SkeletonBlock className="h-80" />
      </div>
    );
  }

  const s = summary.data;
  const totalAnnual = s?.total_annual_cost ?? tools.reduce((sum, t) => sum + t.annual_cost, 0);
  const maxDeptAssigned = Math.max(1, ...deptSeats.map((d) => d.assigned));

  return (
    <div className="space-y-8">
      <p className="text-xs text-slate-500">
        Engine snapshot as of {formatDateShort(s?.as_of ?? AS_OF)} · {tools.length} tools
      </p>

      {/* Summary stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard icon={Layers} label="Total Subscriptions" value={String(s?.tools_count ?? tools.length)} sub="Tools under management" tone="slate" />
        <StatCard icon={Wallet} label="Annual Spend" value={formatCurrency(totalAnnual)} sub={`${formatCurrency(Math.round(totalAnnual / 12))}/mo run rate`} tone="slate" />
        <StatCard icon={PiggyBank} label="Potential Savings" value={formatCurrency(s?.potential_savings_annual ?? 0)} sub="Per year, per engine recommendations" tone="green" />
        <StatCard icon={Trash2} label="Total Waste" value={formatCurrency(s?.total_waste_annual ?? 0)} sub="Unused-seat cost per year" tone="amber" />
        <StatCard icon={CalendarClock} label="Renewals (next 60d)" value={String(s?.renewals_next_60d ?? upcomingRenewals.filter((t) => (t.days_to_renewal ?? 999) <= 60).length)} sub="Review before auto-renew" tone="amber" />
        <StatCard icon={AlertTriangle} label="Dormant Seats" value={String(s?.dormant_seats_total ?? tools.reduce((sum, t) => sum + t.dormant_seats, 0))} sub="Assigned but inactive (latest 3 mo)" tone="amber" />
        <StatCard icon={UserMinus} label="Leaver Licenses" value={String(s?.leaver_licenses ?? 0)} sub="Licenses held by departed employees" tone="red" />
        <StatCard icon={CreditCard} label="Pending Recommendations" value={String(pendingRecs)} sub="Awaiting admin decision" tone="slate" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-6 xl:col-span-2">
          <SectionHeader title="Active vs assigned seats" subtitle="Aggregated across all tools, per month." />
          <div className="h-72">
            {monthlySeats.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlySeats} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DFE7DE" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#849087" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: "#849087" }} axisLine={false} tickLine={false} width={45} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #DFE7DE", fontSize: 12, boxShadow: "0 8px 24px rgba(15,23,42,0.06)" }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="assigned" name="Assigned" stroke="#A9BDA9" strokeWidth={1.8} strokeDasharray="5 5" dot={false} />
                  <Line type="monotone" dataKey="active" name="Active" stroke="#496B57" strokeWidth={2.2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">No monthly usage data.</div>
            )}
          </div>
        </div>

        <div className="card p-6">
          <SectionHeader title="Spend by category" />
          <div className="h-64 flex items-center">
            {categorySpend.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categorySpend} dataKey="value" nameKey="name" innerRadius={68} outerRadius={100} paddingAngle={2} stroke="none">
                    {categorySpend.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatCurrency(v)} contentStyle={{ borderRadius: 12, border: "1px solid #DFE7DE", fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-slate-500">No category spend data.</p>
            )}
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
          <SectionHeader title="License utilization" subtitle="Latest-3-month utilization per tool." />
          <div className="h-72">
            {usageByTool.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={usageByTool} margin={{ top: 5, right: 10, left: 0, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DFE7DE" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#849087" }} axisLine={false} tickLine={false} interval={0} angle={-25} textAnchor="end" />
                  <YAxis tick={{ fontSize: 12, fill: "#849087" }} axisLine={false} tickLine={false} domain={[0, 100]} tickFormatter={(v) => `${v}%`} width={40} />
                  <Tooltip
                    formatter={(v: number) => [`${v}%`, "Utilization"]}
                    labelFormatter={(_: unknown, payload: Array<{ payload?: { fullName?: string } }>) => payload?.[0]?.payload?.fullName || ""}
                    contentStyle={{ borderRadius: 12, border: "1px solid #DFE7DE", fontSize: 12 }}
                  />
                  <Bar dataKey="utilization" name="Utilization" radius={[6, 6, 0, 0]} barSize={22}>
                    {usageByTool.map((entry) => (
                      <Cell
                        key={entry.fullName}
                        fill={entry.utilization >= 75 ? "#496B57" : entry.utilization >= 50 ? "#F29A62" : "#f43f5e"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">No utilization data.</div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#496B57]" /> Healthy (75% or more)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#F29A62]" /> Moderate (50-74%)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Low (&lt;50%)</span>
          </div>
        </div>

        <div className="card p-6">
          <SectionHeader title="Assigned seats by department" subtitle="Summed across tools (an employee with 3 tools counts 3 times)." />
          <div className="space-y-4">
            {deptSeats.map((d) => (
              <div key={d.department}>
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <span className="text-slate-600">{d.department}</span>
                  <span className="text-xs text-slate-500">
                    <span className="font-medium text-slate-900 tabular-nums">{d.active}</span> active / {d.assigned} assigned
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-[#496B57]/80" style={{ width: `${Math.round((d.active / maxDeptAssigned) * 100)}%` }} />
                </div>
              </div>
            ))}
            {!deptSeats.length && <p className="text-sm text-slate-500">No department data.</p>}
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
                className="text-sm font-medium text-[#496B57] hover:text-[#3D5A49] inline-flex items-center gap-1.5 transition-colors duration-200"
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
                {upcomingRenewals.map((r) => (
                  <tr
                    key={r.subscription_id}
                    className="hover:bg-slate-50/70 cursor-pointer transition-colors duration-150"
                    onClick={() => navigate(`/app/tools/${encodeURIComponent(r.subscription_id)}`)}
                  >
                    <td className="py-3.5 pr-4 font-medium text-slate-900">{r.tool_name}</td>
                    <td className="py-3.5 pr-4 text-slate-500">{formatDateShort(r.renewal_date)}</td>
                    <td className="py-3.5 pr-4 text-slate-700 tabular-nums">
                      {formatCurrency(r.annual_cost)}<span className="text-slate-400 font-normal">/yr</span>
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className={(r.days_to_renewal ?? 999) < 0 ? "text-rose-600 font-medium" : (r.days_to_renewal ?? 999) <= 21 ? "text-rose-600 font-medium" : (r.days_to_renewal ?? 999) <= 45 ? "text-[#C96F3A] font-medium" : "text-slate-600"}>
                        {r.days_to_renewal === null ? "—" : `${r.days_to_renewal}d`}
                      </span>
                    </td>
                    <td className="py-3.5">
                      <StatusBadge status={derivedRenewalStatus(r.days_to_renewal)} />
                    </td>
                  </tr>
                ))}
                {!upcomingRenewals.length && (
                  <tr><td colSpan={5} className="py-6 text-center text-slate-500">No upcoming renewals.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-6 xl:col-span-1">
          <div className="flex items-center justify-between gap-3 mb-5">
            <h2 className="text-[17px] font-semibold text-slate-900 tracking-tight">Engine insights</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF3EE] text-[#496B57] px-2 py-0.5 text-[10px] font-medium ring-1 ring-[#D7E3D5]">
              <Brain size={11} /> Live data
            </span>
          </div>
          <div className="space-y-2.5">
            {insights.map((ins, i) => (
              <button
                key={i}
                onClick={() => navigate(ins.to)}
                className="w-full text-left rounded-[14px] border border-slate-200/60 bg-white/40 p-3.5 hover:bg-white hover:border-slate-300/70 transition-all duration-200"
              >
                <div className="flex gap-3">
                  <span className={`mt-1.5 h-1.5 w-1.5 rounded-full flex-shrink-0 ${insightDotColor(ins.tone)}`} />
                  <p className="text-[13px] text-slate-600 leading-relaxed">{ins.text}</p>
                </div>
              </button>
            ))}
            {!insights.length && <p className="text-sm text-slate-500">No insights right now.</p>}
          </div>
          <button
            onClick={() => navigate("/app/recommendations")}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#EDF3EE]/70 text-[#3D5A49] px-4 py-2.5 text-sm font-medium hover:bg-[#DFEAE2]/70 transition-colors duration-200"
          >
            <Sparkles size={15} /> {pendingRecs} pending recommendations
          </button>
        </div>
      </div>

      {/* Overlap by category */}
      {overlapGroups.length > 0 && (
        <div className="card p-6">
          <SectionHeader title="Overlap by category" subtitle="Categories with more than one tool — candidates for consolidation review." />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {overlapGroups.map((g) => (
              <div key={g.category} className="rounded-[16px] border border-slate-200/70 bg-white/40 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">{g.category}</p>
                    <p className="text-xs text-slate-500 mt-1">{g.names.join(" · ")}</p>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[#FBE8D8] text-[#C96F3A] px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ring-[#F6D3BC]/70">
                    Overlap
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Combined annual cost</span>
                  <span className="text-slate-900 font-semibold tabular-nums">{formatCurrency(g.combinedAnnual)}</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Avg utilization · waste/yr</span>
                  <span className="text-slate-700 tabular-nums">{g.avgUtil}% · {formatCurrency(g.waste)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <TrendingDown size={14} className="text-[#6A8C77]" />
        Figures are computed by the analysis engine as of {formatDateShort(s?.as_of ?? AS_OF)} (latest-3-month utilization).
      </div>
    </div>
  );
}
