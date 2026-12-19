import { useMemo, useState } from "react";
import { Calendar as CalendarIcon, AlertTriangle, Clock, CreditCard, TrendingUp, List, ChevronLeft, ChevronRight } from "lucide-react";
import { renewals, alerts as alertData, subscriptions } from "../data/sampleData";
import { StatusBadge, formatCurrency, formatDate, cn } from "../components/ui";

const monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function RenewalsPage() {
  const [view, setView] = useState<"table" | "calendar">("table");
  const [filter, setFilter] = useState<"all" | "upcoming" | "attention" | "expired">("all");
  const [calMonth, setCalMonth] = useState(5); // June (0-indexed) 2026
  const [calYear, setCalYear] = useState(2026);

  const filtered = useMemo(() => {
    return renewals.filter(r => filter === "all" ? true : r.status === filter).sort((a,b) => a.daysRemaining - b.daysRemaining);
  }, [filter]);

  const summary = {
    upcoming: renewals.filter(r => r.daysRemaining >= 0 && r.daysRemaining <= 45).length,
    expired: renewals.filter(r => r.status === "expired" || r.daysRemaining < 0).length,
    attention: renewals.filter(r => r.status === "attention").length,
    annualValue: renewals.reduce((s, r) => s + r.cost, 0),
  };

  const calendarDays = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ date: Date | null; events: typeof renewals }> = [];
    for (let i = 0; i < startDay; i++) cells.push({ date: null, events: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(calYear, calMonth, d);
      const iso = date.toISOString().slice(0, 10);
      const events = renewals.filter(r => r.renewalDate === iso);
      cells.push({ date, events });
    }
    return cells;
  }, [calMonth, calYear]);

  const prevMonth = () => { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); } else setCalMonth(m => m - 1); };
  const nextMonth = () => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); } else setCalMonth(m => m + 1); };

  const alertIcon = (type: string) => {
    switch (type) {
      case "renewal": return <Clock size={16} className="text-amber-500" />;
      case "unused": return <AlertTriangle size={16} className="text-amber-500" />;
      case "price": return <TrendingUp size={16} className="text-rose-500" />;
      case "duplicate": return <List size={16} className="text-indigo-500" />;
      case "payment": return <CreditCard size={16} className="text-sky-500" />;
      default: return <AlertTriangle size={16} className="text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard label="Upcoming (45 days)" value={summary.upcoming} tone="amber" />
        <SummaryCard label="Needs attention" value={summary.attention} tone="red" />
        <SummaryCard label="Expired / overdue" value={summary.expired} tone="slate" />
        <SummaryCard label="Annual value tracked" value={formatCurrency(summary.annualValue)} tone="indigo" isText />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main renewals area */}
        <div className="xl:col-span-2 card p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Renewals</h2>
              <p className="text-sm text-slate-500 mt-1">Track upcoming renewals, deadlines, and recommended actions.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-slate-200 bg-white p-1">
                <button onClick={() => setView("table")} className={cn("px-3 py-1.5 text-sm font-medium rounded-md inline-flex items-center gap-1.5", view === "table" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50")}><List size={14} /> Table</button>
                <button onClick={() => setView("calendar")} className={cn("px-3 py-1.5 text-sm font-medium rounded-md inline-flex items-center gap-1.5", view === "calendar" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50")}><CalendarIcon size={14} /> Calendar</button>
              </div>
            </div>
          </div>

          {view === "table" && (
            <>
              <div className="flex flex-wrap gap-2 mb-4">
                {(["all", "upcoming", "attention", "expired"] as const).map(f => (
                  <button key={f} onClick={() => setFilter(f)} className={cn("px-3 py-1.5 rounded-full text-xs font-medium border transition-colors", filter === f ? "bg-indigo-50 text-indigo-700 border-indigo-200" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50")}>
                    {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[760px]">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                      <th className="py-3 pr-4">Software</th>
                      <th className="py-3 pr-4">Renewal date</th>
                      <th className="py-3 pr-4">Cost</th>
                      <th className="py-3 pr-4">Days remaining</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3">Recommended action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map(r => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4 font-medium text-slate-900">{r.software}</td>
                        <td className="py-3 pr-4 text-slate-600">{formatDate(r.renewalDate)}</td>
                        <td className="py-3 pr-4 text-slate-700">{formatCurrency(r.cost)}<span className="text-slate-400">/yr</span></td>
                        <td className="py-3 pr-4">
                          <span className={r.daysRemaining <= 14 ? "text-rose-600 font-medium" : r.daysRemaining <= 45 ? "text-amber-600 font-medium" : "text-slate-700"}>
                            {r.daysRemaining} days
                          </span>
                        </td>
                        <td className="py-3 pr-4"><StatusBadge status={r.status} /></td>
                        <td className="py-3 text-slate-600 text-xs leading-relaxed max-w-xs">{r.recommendedAction}</td>
                      </tr>
                    ))}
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
                  <button onClick={() => { setCalMonth(5); setCalYear(2026); }} className="px-3 py-1.5 text-xs font-medium rounded-lg hover:bg-slate-100 text-slate-600">Today</button>
                  <button onClick={nextMonth} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"><ChevronRight size={18} /></button>
                </div>
              </div>
              <div className="grid grid-cols-7 border border-slate-200 rounded-xl overflow-hidden">
                {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
                  <div key={d} className="bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-500 border-b border-slate-200 text-center">{d}</div>
                ))}
                {calendarDays.map((cell, i) => {
                  const isToday = cell.date && cell.date.toISOString().slice(0,10) === "2026-06-19";
                  return (
                    <div key={i} className={cn("min-h-[96px] border-b border-r border-slate-100 p-1.5", !cell.date && "bg-slate-50/50")}>
                      {cell.date && (
                        <>
                          <div className={cn("h-6 w-6 flex items-center justify-center text-xs rounded-full mb-1", isToday ? "bg-indigo-600 text-white font-semibold" : "text-slate-600")}>
                            {cell.date.getDate()}
                          </div>
                          <div className="space-y-1">
                            {cell.events.map(ev => (
                              <div key={ev.id} className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium truncate",
                                ev.status === "attention" ? "bg-rose-100 text-rose-700" : ev.status === "upcoming" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                              )} title={`${ev.software} renewal`}>
                                {ev.software}
                              </div>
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
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> Upcoming</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Healthy</span>
              </div>
            </div>
          )}
        </div>

        {/* Alerts panel */}
        <div className="card p-5">
          <h2 className="text-lg font-semibold text-slate-900">Alerts</h2>
          <p className="text-sm text-slate-500 mt-1 mb-4">Renewals, payments, price changes, and risks.</p>
          <div className="space-y-3">
            {alertData.map(a => (
              <div key={a.id} className="rounded-xl border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">{alertIcon(a.type)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{a.title}</p>
                      <span className={cn("text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded",
                        a.severity === "critical" ? "bg-rose-50 text-rose-700" : a.severity === "warning" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"
                      )}>{a.severity}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{a.description}</p>
                    <p className="text-[11px] text-slate-400 mt-2">{formatDate(a.date)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Extra: upcoming deadlines table */}
      <div className="card p-5">
        <h2 className="text-lg font-semibold text-slate-900">Cancellation deadlines & payment reminders</h2>
        <p className="text-sm text-slate-500 mt-1 mb-4">Act before deadlines to avoid unwanted renewals.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead>
              <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 pr-4">Software</th>
                <th className="py-3 pr-4">Type</th>
                <th className="py-3 pr-4">Deadline / Date</th>
                <th className="py-3 pr-4">Amount</th>
                <th className="py-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subscriptions
                .filter(s => ["zoom","notion","grammarly","asana","dropbox","salesforce"].includes(s.id))
                .sort((a,b) => a.cancellationDeadline.localeCompare(b.cancellationDeadline))
                .map(s => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-medium text-slate-900">{s.name}</td>
                    <td className="py-3 pr-4"><span className="inline-flex rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-amber-200">Cancellation deadline</span></td>
                    <td className="py-3 pr-4 text-slate-700">{formatDate(s.cancellationDeadline)}</td>
                    <td className="py-3 pr-4 text-slate-700">{formatCurrency(s.annualCost)}/yr</td>
                    <td className="py-3 text-slate-500 text-xs">Cancel before this date to avoid next-term renewal.</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, tone, isText }: { label: string; value: number | string; tone: "amber" | "red" | "slate" | "indigo"; isText?: boolean }) {
  const tones = {
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    red: "bg-rose-50 text-rose-700 border-rose-100",
    slate: "bg-slate-50 text-slate-700 border-slate-200",
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-100",
  };
  return (
    <div className={cn("rounded-xl border p-4", tones[tone])}>
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className={cn("mt-2 font-semibold", isText ? "text-xl" : "text-2xl")}>{value}</p>
    </div>
  );
}
