import { useMemo, useState } from "react";
import { FileText, Download, FileSpreadsheet, Calendar, TrendingDown, PieChart, Clock, Sparkles, type LucideIcon } from "lucide-react";
import { Button, SkeletonBlock } from "../components/ui";
import { useApp } from "../context/AppContext";
import {
  AS_OF, formatConfidence, formatDateShort, formatMoney, useApi,
  type EngineRecommendation, type EngineSummary, type EngineTool, type RecommendationsResponse, type ToolsResponse,
} from "../lib/api";

type Cell = string | number | null;
const last = <T,>(a: T[]): T | undefined => a[a.length - 1];
const dtr = (t: EngineTool) => t.days_to_renewal ?? -1;
interface ReportDef {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  period: string;
  summary: { label: string; value: string }[];
  columns: string[];
  rows: Cell[][];
}

function buildReports(s: EngineSummary, tools: EngineTool[], recs: EngineRecommendation[]): ReportDef[] {
  const byCost = [...tools].sort((a, b) => b.annual_cost - a.annual_cost);
  const monthly = s.total_annual_cost / 12;
  const catTotals = new Map<string, number>();
  for (const t of tools) catTotals.set(t.category, (catTotals.get(t.category) ?? 0) + t.annual_cost);
  const topCat = [...catTotals.entries()].sort((a, b) => b[1] - a[1])[0];
  const avgUtil = tools.length ? tools.reduce((a, t) => a + t.utilization_pct, 0) / tools.length : 0;
  const byUtil = [...tools].sort((a, b) => b.utilization_pct - a.utilization_pct);
  const wasteful = tools.filter((t) => t.waste_annual > 0).sort((a, b) => b.waste_annual - a.waste_annual);
  const upcoming = tools.filter((t) => dtr(t) >= 0 && dtr(t) <= 90).sort((a, b) => dtr(a) - dtr(b));
  const recOf = (id: string) => recs.find((r) => r.subscription_id === id);
  const actionable = recs.filter((r) => r.category !== "keep");
  const firstMonth = tools[0]?.monthly[0]?.month, lastMonth = (tools[0] ? last(tools[0].monthly)?.month : undefined);

  return [
    {
      id: "monthly-spend", title: "Monthly Subscription Expenditure", icon: Calendar, period: "Current contracts",
      description: "Monthly run-rate of every subscription, with category and owning department.",
      summary: [
        { label: "Monthly run-rate", value: formatMoney(monthly) },
        { label: "Subscriptions", value: String(tools.length) },
        { label: "Top category", value: topCat ? topCat[0] : "—" },
      ],
      columns: ["Tool", "Vendor", "Category", "Owner", "Plan", "Seats", "Price/seat/mo", "Monthly cost"],
      rows: byCost.map((t) => [t.tool_name, t.vendor, t.category, t.owner_department, t.plan, t.seats_purchased, t.price_per_seat_month, Math.round(t.annual_cost / 12)]),
    },
    {
      id: "annual-spend", title: "Annual Expenditure", icon: TrendingDown, period: "Current contracts",
      description: "Annualized spend per tool against list price, with the engine's potential savings.",
      summary: [
        { label: "Annual spend", value: formatMoney(s.total_annual_cost) },
        { label: "Above list price", value: String(tools.filter((t) => t.price_per_seat_month > t.list_price_per_seat_month).length) + " tools" },
        { label: "Potential savings", value: formatMoney(s.potential_savings_annual) },
      ],
      columns: ["Tool", "Category", "Annual cost", "Price/seat/mo", "List price/seat/mo", "Renewal", "Potential savings"],
      rows: byCost.map((t) => [t.tool_name, t.category, t.annual_cost, t.price_per_seat_month, t.list_price_per_seat_month, t.renewal_date, recOf(t.subscription_id)?.annual_savings ?? 0]),
    },
    {
      id: "usage", title: "Software Usage", icon: PieChart, period: firstMonth && lastMonth ? `${firstMonth} → ${lastMonth}` : "Last 12 months",
      description: "License utilization (latest 3 months), active users and 12-month trend per tool.",
      summary: [
        { label: "Avg. utilization", value: `${Math.round(avgUtil)}%` },
        { label: "Most used", value: byUtil[0] ? `${byUtil[0].tool_name} (${byUtil[0].utilization_pct}%)` : "—" },
        { label: "Least used", value: last(byUtil) ? `${last(byUtil)!.tool_name} (${last(byUtil)!.utilization_pct}%)` : "—" },
      ],
      columns: ["Tool", "Seats purchased", "Assigned", "Active", "Utilization %", "Trend"],
      rows: byUtil.map((t) => [t.tool_name, t.seats_purchased, t.seats_assigned, t.seats_active, t.utilization_pct, t.trend]),
    },
    {
      id: "unused-licenses", title: "Unused Licenses", icon: FileText, period: `Month ending ${lastMonth ?? AS_OF}`,
      description: "Dormant and unassigned seats per tool and what they cost per year.",
      summary: [
        { label: "Dormant seats", value: String(s.dormant_seats_total) },
        { label: "Annual waste", value: formatMoney(s.total_waste_annual) },
        { label: "Leaver licenses", value: String(s.leaver_licenses) },
      ],
      columns: ["Tool", "Seats purchased", "Assigned", "Active", "Dormant", "Unassigned", "Annual waste", "Recommendation"],
      rows: wasteful.map((t) => [t.tool_name, t.seats_purchased, t.seats_assigned, t.seats_active, t.dormant_seats, Math.max(0, t.seats_purchased - t.seats_assigned), t.waste_annual, recOf(t.subscription_id)?.category ?? ""]),
    },
    {
      id: "renewals", title: "Upcoming Renewals", icon: Clock, period: "Next 90 days",
      description: "Renewal calendar with notice deadlines and the recommended action for each.",
      summary: [
        { label: "Renewals (90 days)", value: String(upcoming.length) },
        { label: "Within 60 days", value: String(s.renewals_next_60d) },
        { label: "Value at stake", value: formatMoney(upcoming.reduce((a, t) => a + t.annual_cost, 0)) },
      ],
      columns: ["Tool", "Renewal date", "Days left", "Notice period (days)", "Auto-renew", "Annual cost", "Recommendation"],
      rows: upcoming.map((t) => [t.tool_name, t.renewal_date, t.days_to_renewal, t.notice_period_days, t.auto_renew ? "yes" : "no", t.annual_cost, recOf(t.subscription_id)?.category ?? ""]),
    },
    {
      id: "ai-optimization", title: "AI Optimization", icon: Sparkles, period: `As of ${formatDateShort(AS_OF)}`,
      description: "Engine recommendations with evidence, estimated savings and approval status.",
      summary: [
        { label: "Actionable", value: String(actionable.length) },
        { label: "Potential savings", value: formatMoney(s.potential_savings_annual) },
        { label: "Pending approval", value: String(actionable.filter((r) => r.status === "pending").length) },
      ],
      columns: ["Tool", "Action", "Priority", "Seats to remove", "Annual savings", "Confidence", "Status", "Evidence"],
      rows: actionable.map((r) => [r.tool_name, r.category, r.priority, r.seats_to_remove, r.annual_savings, formatConfidence(r.confidence), r.status, r.evidence.join(" ")]),
    },
  ];
}

const csvEscape = (v: Cell) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const htmlEscape = (v: Cell) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function toCsv(r: ReportDef): string {
  return [r.columns, ...r.rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
}

function toPrintable(r: ReportDef, companyName: string): string {
  const head = r.columns.map((c) => `<th>${htmlEscape(c)}</th>`).join("");
  const body = r.rows.map((row) => `<tr>${row.map((c) => `<td${typeof c === "number" ? ' class="n"' : ""}>${htmlEscape(typeof c === "number" ? c.toLocaleString("en-US") : c)}</td>`).join("")}</tr>`).join("");
  const pills = r.summary.map((s) => `<div class="pill"><strong>${htmlEscape(s.label)}:</strong> ${htmlEscape(s.value)}</div>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${htmlEscape(r.title)}</title>
  <style>
    body{font-family:Montserrat,Arial,sans-serif;color:#263B31;padding:32px;line-height:1.4}
    h1{font-size:22px;margin:0 0 4px} .muted{color:#849087;font-size:13px}
    .meta{margin:16px 0 24px;display:flex;gap:12px;flex-wrap:wrap}
    .pill{background:#F3F6F1;padding:8px 12px;border-radius:8px;font-size:13px}
    table{width:100%;border-collapse:collapse;font-size:11px}
    th,td{padding:8px 6px;border-bottom:1px solid #DFE7DE;text-align:left;vertical-align:top}
    td.n{text-align:right;white-space:nowrap}
    th{background:#F8FAF7;color:#5F6F66;text-transform:uppercase;font-size:9px;letter-spacing:.04em}
    .footer{margin-top:24px;font-size:11px;color:#849087}
  </style></head><body>
  <h1>${htmlEscape(r.title)} Report</h1>
  <div class="muted">RE-KNEW · ${htmlEscape(companyName)} · Data as of ${AS_OF} · ${htmlEscape(r.period)}</div>
  <div class="meta">${pills}</div>
  <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
  <div class="footer">Figures computed by the RE-KNEW analysis engine from usage data. Recommendations require administrator approval.</div>
  </body></html>`;
}

export default function ReportsPage() {
  const { company } = useApp();
  const summary = useApi<EngineSummary>("/api/engine/summary");
  const tools = useApi<ToolsResponse>("/api/engine/tools");
  const recs = useApi<RecommendationsResponse>("/api/engine/recommendations");
  const [toast, setToast] = useState<string | null>(null);

  const reports = useMemo(
    () => (summary.data && tools.data && recs.data ? buildReports(summary.data, tools.data.tools, recs.data.recommendations) : null),
    [summary.data, tools.data, recs.data],
  );
  const error = summary.error || tools.error || recs.error;

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const download = (r: ReportDef, format: "csv" | "pdf") => {
    if (format === "csv") {
      const blob = new Blob(["\uFEFF" + toCsv(r)], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `reknew-${r.id}-${AS_OF}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      flash(`${r.title} exported as CSV.`);
    } else {
      const w = window.open("", "_blank", "width=1000,height=750");
      if (!w) return flash("Allow pop-ups for this site to export PDFs.");
      w.document.write(toPrintable(r, company?.name ?? ""));
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 300);
      flash(`${r.title} opened for PDF export (Print → Save as PDF).`);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div role="status" className="fixed top-20 right-6 z-50 card px-4 py-3 text-sm text-slate-800 shadow-lg border-[#C7D9CC] bg-[#EDF3EE] animate-fade-in">{toast}</div>
      )}

      <div className="card p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Reports & Exports</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">Reports for finance, operations and leadership, built from the analysis engine. Export as CSV for analysis or as PDF for sharing.</p>
          </div>
          <div className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-2">
            Data as of <span className="font-medium text-slate-700">{formatDateShort(AS_OF)}</span>
          </div>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error.message}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {!reports && !error && Array.from({ length: 6 }, (_, i) => <SkeletonBlock key={i} className="h-64" />)}
        {reports?.map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.id} className="card p-5 flex flex-col">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#EDF3EE] text-[#496B57] flex items-center justify-center flex-shrink-0"><Icon size={20} /></div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 leading-snug">{r.title} Report</h3>
                  <p className="text-xs text-slate-500 mt-1">{r.period} · {r.rows.length} rows</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">{r.description}</p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {r.summary.map((s) => (
                  <div key={s.label} className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500 font-medium leading-tight">{s.label}</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900 break-words">{s.value}</p>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-slate-100 flex gap-2 mt-auto">
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => download(r, "csv")}><FileSpreadsheet size={14} /> Export CSV</Button>
                <Button size="sm" className="flex-1" onClick={() => download(r, "pdf")}><Download size={14} /> Export PDF</Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
