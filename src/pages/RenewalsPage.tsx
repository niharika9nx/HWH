import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar as CalendarIcon, AlertTriangle, Clock, CreditCard, TrendingUp, List, ChevronLeft, ChevronRight, ServerCrash } from "lucide-react";
import { StatusBadge, EmptyState, SkeletonBlock, formatCurrency, cn } from "../components/ui";
import {
  useApi,
  AS_OF,
  BACKEND_ERROR_HINT,
  formatDateShort,
  noticeDeadline,
  derivedRenewalStatus,
  type ToolsResponse,
  type EngineTool,
} from "../lib/api";

const monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];

type StatusFilter = "all" | "upcoming" | "attention" | "expired";

export default function RenewalsPage() {
  const navigate = useNavigate();
  const { data, loading, error } = useApi<ToolsResponse>("/api/engine/tools");
  const tools: EngineTool[] = useMemo(() => data?.tools ?? [], [data]);

  const asOf = new Date(AS_OF + "T00:00:00");
  const [view, setView] = useState<"table" | "calendar">("table");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [calMonth, setCalMonth] = useState(asOf.getMonth());
  const [calYear, setCalYear] = useState(asOf.getFullYear());

  const renewals = useMemo(
    () => [...tools].filter((t) => t.renewal_date).sort((a, b) => (a.days_to_renewal ?? 0) - (b.days_to_renewal ?? 0)),
    [tools]
  );

  const filtered = useMemo(
    () => renewals.filter((t) => filter === "all" || derivedRenewalStatus(t.days_to_renewal) === filter),
    [renewals, filter]
  );

  const summary = useMemo(() => ({
    upcoming: renewals.filter((t) => (t.days_to_renewal ?? -1) >= 0 && (t.days_to_renewal ?? 999) <= 60).length,
    expired: renewals.filter((t) => (t.days_to_renewal ?? 0) < 0).length,
    attention: renewals.filter((t) => derivedRenewalStatus(t.days_to_renewal) === "attention").length,
    annualValue: renewals.reduce((s, t) => s + t.annual_cost, 0),
  }), [renewals]);

  const derivedAlerts = useMemo(() => {
    const out: { id: string; type: string; severity: "critical" | "warning" | "info"; title: string; description: string; date: string; subscriptionId: string }[] = [];
    for (const t of renewals) {
      const days = t.days_to_renewal ?? 9999;
      if (days < 0) {
        out.push({
          id: `overdue-${t.subscription_id}`, type: "renewal", severity: "critical",
          title: `${t.tool_name} renewal overdue`,
          description: `Renewal was ${formatDateShort(t.renewal_date)} (${formatCurrency(t.annual_cost)}/yr) — ${Math.abs(days)}d ago.`,
          date: AS_OF, subscriptionId: t.subscription_id,
        });
      } else if (days <= 30) {
        out.push({
          id: `soon-${t.subscription_id}`, type: "renewal", severity: "critical",
          title: `${t.tool_name} renews in ${days} days`,
          description: `Renewal on ${formatDateShort(t.renewal_date)} (${formatCurrency(t.annual_cost)}/yr) at ${Math.round(t.utilization_pct)}% utilization.${t.auto_renew ? " Auto-renews." : ""}`,
          date: AS_OF, subscriptionId: t.subscription_id,
        });
      } else if (days <= 60) {
        out.push({
          id: `soon60-${t.subscription_id}`, type: "renewal", severity: "warning",
          title: `${t.tool_name} renews in ${days} days`,
          description: `Renewal on ${formatDateShort(t.renewal_date)} (${formatCurrency(t.annual_cost)}/yr). Review seats before the notice deadline.`,
          date: AS_OF, subscriptionId: t.subscription_id,
        });
      }
      if (t.price_per_seat_month > t.list_price_per_seat_month && t.list_price_per_seat_month > 0) {
        out.push({
          id: `price-${t.subscription_id}`, type: "price", severity: "warning",
          title: `${t.tool_name} priced above list`,
          description: `${formatCurrency(t.price_per_seat_month)}/seat/mo vs list ${formatCurrency(t.list_price_per_seat_month)} — renegotiate before renewal.`,
          date: AS_OF, subscriptionId: t.subscription_id,
        });
      }
      if (t.waste_annual > 0 && t.utilization_pct < 50) {
        out.push({
          id: `waste-${t.subscription_id}`, type: "unused", severity: "warning",
          title: `${t.tool_name} licenses underutilized`,
          description: `${t.dormant_seats} dormant seats (${Math.round(t.utilization_pct)}% utilization) wasting ${formatCurrency(t.waste_annual)}/yr.`,
          date: AS_OF, subscriptionId: t.subscription_id,
        });
      }
    }
    const rank = { critical: 0, warning: 1, info: 2 } as const;
    return out.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 8);
  }, [renewals]);

  const calendarDays = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ date: Date | null; events: EngineTool[] }> = [];
    for (let i = 0; i < startDay; i++) cells.push({ date: null, events: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(calYear, calMonth, d);
      const iso = date.toISOString().slice(0, 10);
      cells.push({ date, events: renewals.filter((r) => r.renewal_date === iso) });
    }
    return cells;
  }, [calMonth, calYear, renewals]);

  const prevMonth = () => { if (calMonth === 0) { setCalMonth(11); setCalYear((y) => y - 1); } else setCalMonth((m) => m - 1); };
  const nextMonth = () => { if (calMonth === 11) { setCalMonth(0); setCalYear((y) => y + 1); } else setCalMonth((m) => m + 1); };

  const alertIcon = (type: string) => {
    switch (type) {
      case "renewal": return <Clock size={16} className="text-[#F29A62]" />;
      case "unused": return <AlertTriangle size={16} className="text-[#F29A62]" />;
      case "price": return <TrendingUp size={16} className="text-rose-500" />;
      default: return <CreditCard size={16} className="text-sky-500" />;
    }
  };

  if (error && !data) {
    return (
      <EmptyState
        icon={ServerCrash}
        title="Couldn't load renewals"
        description={`${BACKEND_ERROR_HINT} (${error.message})`}
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonBlock key={i} className="h-24" />)}
        </div>
        <SkeletonBlock className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard label="Upcoming (60 days)" value={summary.upcoming} tone="amber" />
        <SummaryCard label="Needs attention (≤30d)" value={summary.attention} tone="red" />
        <SummaryCard label="Expired / overdue" value={summary.expired} tone="slate" />
        <SummaryCard label="Annual value tracked" value={formatCurrency(summary.annualValue)} tone="indigo" isText />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Renewals</h2>
              <p className="text-sm text-slate-500 mt-1">Track upcoming renewals, notice deadlines, and auto-renew terms as of {formatDateShort(AS_OF)}.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-slate-200 bg-white p-1">
                <button onClick={() => setView("table")} className={cn("px-3 py-1.5 text-sm font-medium rounded-md inline-flex items-center gap-1.5", view === "table" ? "bg-[#496B57] text-white" : "text-slate-600 hover:bg-slate-50")}><List size={14} /> Table</button>
                <button onClick={() => setView("calendar")} className={cn("px-3 py-1.5 text-sm font-medium rounded-md inline-flex items-center gap-1.5", view === "calendar" ? "bg-[#496B57] text-white" : "text-slate-600 hover:bg-slate-50")}><CalendarIcon size={14} /> Calendar</button>
              </div>
            </div>
          </div>

          {view === "table" && (
            <>
              <div className="flex flex-wrap gap-2 mb-4">
                {(["all", "upcoming", "attention", "expired"] as const).map((f) => (
                  <button key={f} onClick={() => setFilter(f)} className={cn("px-3 py-1.5 rounded-full text-xs font-medium border transition-colors", filter === f ? "bg-[#EDF3EE] text-[#3D5A49] border-[#C7D9CC]" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50")}>
                    {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[820px]">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                      <th className="py-3 pr-4">Software</th>
                      <th className="py-3 pr-4">Renewal date</th>
                      <th className="py-3 pr-4">Cost</th>
                      <th className="py-3 pr-4">Days remaining</th>
                      <th className="py-3 pr-4">Notice / auto-renew</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3">Suggested action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((r) => {
                      const days = r.days_to_renewal ?? 0;
                      const status = derivedRenewalStatus(r.days_to_renewal);
                      const action =
                        days < 0 ? "Overdue — confirm renewal terms with vendor."
                        : r.waste_annual > 0 && r.utilization_pct < 50 ? `Right-size ${r.dormant_seats} dormant seats (${formatCurrency(r.waste_annual)}/yr waste) before renewal.`
                        : r.price_per_seat_month > r.list_price_per_seat_month && r.list_price_per_seat_month > 0 ? "Renegotiate price (above list) before renewal."
                        : r.auto_renew ? "Will auto-renew — act by the cancel-by deadline if changes are needed."
                        : "Review usage and renew at the right seat count.";
                      return (
                        <tr key={r.subscription_id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/app/tools/${encodeURIComponent(r.subscription_id)}`)}>
                          <td className="py-3 pr-4 font-medium text-slate-900">{r.tool_name}</td>
                          <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">{formatDateShort(r.renewal_date)}</td>
                          <td className="py-3 pr-4 text-slate-700 whitespace-nowrap">{formatCurrency(r.annual_cost)}<span className="text-slate-400">/yr</span></td>
                          <td className="py-3 pr-4">
                            <span className={days < 0 || days <= 14 ? "text-rose-600 font-medium" : days <= 45 ? "text-[#C96F3A] font-medium" : "text-slate-700"}>
                              {days} days
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">
                            {r.notice_period_days !== null ? `${r.notice_period_days}d notice` : "—"}
                            <div className="text-slate-500">{r.auto_renew ? "Auto-renews" : "Manual"}</div>
                          </td>
                          <td className="py-3 pr-4"><StatusBadge status={status} /></td>
                          <td className="py-3 text-slate-600 text-xs leading-relaxed max-w-xs">{action}</td>
                        </tr>
                      );
                    })}
                    {!filtered.length && (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-500">No renewals in this status.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {view === "calendar" && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-900">{monthNames[calMonth]} {calYear}</h3>
                <div className="flex items-center gap-1">
                  <button onClick={prevMonth} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"><ChevronLeft size={18} /></button>
                  <button onClick={() => { setCalMonth(asOf.getMonth()); setCalYear(asOf.getFullYear()); }} className="px-3 py-1.5 text-xs font-medium rounded-lg hover:bg-slate-100 text-slate-600">Today</button>
                  <button onClick={nextMonth} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"><ChevronRight size={18} /></button>
                </div>
              </div>
              <div className="grid grid-cols-7 border border-slate-200 rounded-xl overflow-hidden">
                {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => (
                  <div key={d} className="bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-500 border-b border-slate-200 text-center">{d}</div>
                ))}
                {calendarDays.map((cell, i) => {
                  const isToday = cell.date && cell.date.toISOString().slice(0, 10) === AS_OF;
                  return (
                    <div key={i} className={cn("min-h-[96px] border-b border-r border-slate-100 p-1.5", !cell.date && "bg-slate-50/50")}>
                      {cell.date && (
                        <>
                          <div className={cn("h-6 w-6 flex items-center justify-center text-xs rounded-full mb-1", isToday ? "bg-[#496B57] text-white font-semibold" : "text-slate-600")}>
                            {cell.date.getDate()}
                          </div>
                          <div className="space-y-1">
                            {cell.events.map((ev) => (
                              <button
                                key={ev.subscription_id}
                                onClick={() => navigate(`/app/tools/${encodeURIComponent(ev.subscription_id)}`)}
                                className={cn("block w-full text-left rounded px-1.5 py-0.5 text-[10px] font-medium truncate",
                                  derivedRenewalStatus(ev.days_to_renewal) === "attention" || derivedRenewalStatus(ev.days_to_renewal) === "expired" ? "bg-rose-100 text-rose-700" : derivedRenewalStatus(ev.days_to_renewal) === "upcoming" ? "bg-[#F6D3BC] text-[#C96F3A]" : "bg-emerald-100 text-[#3D5A49]"
                                )}
                                title={`${ev.tool_name} renewal`}
                              >
                                {ev.tool_name}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> Needs attention</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#F29A62]" /> Upcoming</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#496B57]" /> Healthy</span>
              </div>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-lg font-semibold text-slate-900">Alerts</h2>
          <p className="text-sm text-slate-500 mt-1 mb-4">Renewals, price, and waste risks derived from live engine data.</p>
          <div className="space-y-3">
            {derivedAlerts.map((a) => (
              <button key={a.id} onClick={() => navigate(`/app/tools/${encodeURIComponent(a.subscriptionId)}`)} className="w-full text-left rounded-xl border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">{alertIcon(a.type)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{a.title}</p>
                      <span className={cn("text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded flex-shrink-0",
                        a.severity === "critical" ? "bg-rose-50 text-rose-700" : a.severity === "warning" ? "bg-[#FBE8D8] text-[#C96F3A]" : "bg-sky-50 text-sky-700"
                      )}>{a.severity}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{a.description}</p>
                    <p className="text-[11px] text-slate-400 mt-2">{formatDateShort(a.date)}</p>
                  </div>
                </div>
              </button>
            ))}
            {!derivedAlerts.length && <p className="text-sm text-slate-500">No active alerts.</p>}
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="text-lg font-semibold text-slate-900">Cancellation deadlines</h2>
        <p className="text-sm text-slate-500 mt-1 mb-4">Renewal date minus notice period — act before these dates to change or cancel auto-renewing tools.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 pr-4">Software</th>
                <th className="py-3 pr-4">Cancel-by deadline</th>
                <th className="py-3 pr-4">Renewal date</th>
                <th className="py-3 pr-4">Amount</th>
                <th className="py-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {renewals
                .map((t) => ({ tool: t, deadline: noticeDeadline(t.renewal_date, t.notice_period_days) }))
                .filter((r) => r.deadline)
                .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""))
                .slice(0, 10)
                .map(({ tool: t, deadline }) => (
                  <tr key={t.subscription_id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/app/tools/${encodeURIComponent(t.subscription_id)}`)}>
                    <td className="py-3 pr-4 font-medium text-slate-900">{t.tool_name}</td>
                    <td className="py-3 pr-4 text-slate-700 whitespace-nowrap">
                      <span className="inline-flex rounded-full bg-[#FBE8D8] text-[#C96F3A] px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-[#F6D3BC] mr-2">Cancel by</span>
                      {formatDateShort(deadline)}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">{formatDateShort(t.renewal_date)}</td>
                    <td className="py-3 pr-4 text-slate-700 whitespace-nowrap">{formatCurrency(t.annual_cost)}/yr</td>
                    <td className="py-3 text-slate-500 text-xs">
                      {t.notice_period_days !== null ? `${t.notice_period_days} days' notice. ` : ""}
                      {t.auto_renew ? "Auto-renews if not cancelled." : "Manual renewal."}
                    </td>
                  </tr>
                ))}
              {!renewals.length && (
                <tr><td colSpan={5} className="py-8 text-center text-slate-500">No renewal deadlines.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, tone, isText }: { label: string; value: number | string; tone: "amber" | "red" | "slate" | "indigo"; isText?: boolean }) {
  const tones = {
    amber: "bg-[#FBE8D8] text-[#C96F3A] border-[#F6D3BC]",
    red: "bg-rose-50 text-rose-700 border-rose-100",
    slate: "bg-[#F3F6F1] text-[#5F6F66] border-[#DFE7DE]",
    indigo: "bg-[#EDF3EE] text-[#3D5A49] border-[#DFEAE2]",
  };
  return (
    <div className={cn("rounded-xl border p-4", tones[tone])}>
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className={cn("mt-2 font-semibold", isText ? "text-xl" : "text-2xl")}>{value}</p>
    </div>
  );
}
