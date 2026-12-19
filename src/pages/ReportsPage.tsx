import { useState } from "react";
import { FileText, Download, FileSpreadsheet, Calendar, TrendingDown, PieChart, Clock, Sparkles } from "lucide-react";
import { Button, cn, formatCurrency } from "../components/ui";
import { subscriptions, renewals, recommendations } from "../data/sampleData";

interface ReportDef {
  id: string;
  title: string;
  description: string;
  icon: any;
  period: string;
  lastGenerated: string;
  summary: { label: string; value: string }[];
}

export default function ReportsPage() {
  const totalMonthly = subscriptions.reduce((s, t) => s + t.monthlyCost, 0);
  const totalAnnual = subscriptions.reduce((s, t) => s + t.annualCost, 0);
  const unused = subscriptions.reduce((s, t) => s + (t.licensesTotal - t.licensesUsed), 0);

  const reports: ReportDef[] = [
    {
      id: "monthly-spend",
      title: "Monthly Subscription Expenditure Report",
      description: "Detailed breakdown of all active subscription costs for the current month, including category and department allocation.",
      icon: Calendar,
      period: "June 2026",
      lastGenerated: "2026-06-19",
      summary: [
        { label: "Total monthly spend", value: formatCurrency(totalMonthly) },
        { label: "Active subscriptions", value: String(subscriptions.length) },
        { label: "Top category", value: "Sales" },
      ],
    },
    {
      id: "annual-spend",
      title: "Annual Expenditure Report",
      description: "Annualized subscription spend, year-over-year comparison, and projected cost trends across all tools.",
      icon: TrendingDown,
      period: "2026 (YTD)",
      lastGenerated: "2026-06-19",
      summary: [
        { label: "Annualized spend", value: formatCurrency(totalAnnual) },
        { label: "YoY change", value: "+3.8%" },
        { label: "Projected savings", value: "$68,028" },
      ],
    },
    {
      id: "usage",
      title: "Software Usage Report",
      description: "License utilization, active users, and usage trends per tool and department to identify adoption gaps.",
      icon: PieChart,
      period: "Last 6 months",
      lastGenerated: "2026-06-18",
      summary: [
        { label: "Avg. utilization", value: "68%" },
        { label: "Most used", value: "GitHub (96%)" },
        { label: "Least used", value: "Grammarly (30%)" },
      ],
    },
    {
      id: "unused-licenses",
      title: "Unused License Report",
      description: "All underutilized subscriptions and unused seats with estimated cost impact and right-sizing recommendations.",
      icon: FileText,
      period: "June 2026",
      lastGenerated: "2026-06-19",
      summary: [
        { label: "Unused licenses", value: String(unused) },
        { label: "Monthly waste (est.)", value: "$5,669" },
        { label: "Tools affected", value: "6" },
      ],
    },
    {
      id: "renewals",
      title: "Upcoming Renewal Report",
      description: "Renewal calendar, cancellation deadlines, and recommended actions for all upcoming subscription renewals.",
      icon: Clock,
      period: "Next 90 days",
      lastGenerated: "2026-06-19",
      summary: [
        { label: "Renewals (90 days)", value: String(renewals.filter(r => r.daysRemaining <= 90).length) },
        { label: "Needs attention", value: String(renewals.filter(r => r.status === "attention").length) },
        { label: "Value at stake", value: formatCurrency(renewals.reduce((s,r)=>s+r.cost,0)) },
      ],
    },
    {
      id: "ai-optimization",
      title: "AI Optimization Report",
      description: "Consolidated AI recommendations with evidence, memory context, estimated savings, and approval status.",
      icon: Sparkles,
      period: "June 2026",
      lastGenerated: "2026-06-19",
      summary: [
        { label: "Recommendations", value: String(recommendations.length) },
        { label: "Potential savings", value: "$68,028/yr" },
        { label: "Pending approval", value: String(recommendations.filter(r => r.status === "pending").length) },
      ],
    },
  ];

  const [toast, setToast] = useState<string | null>(null);

  const download = (report: ReportDef, format: "csv" | "pdf") => {
    if (format === "csv") {
      const rows = buildCsv(report.id);
      const blob = new Blob([rows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${report.id}-report.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setToast(`${report.title} exported as CSV.`);
    } else {
      // Simple printable PDF via new window
      const html = buildPrintable(report);
      const w = window.open("", "_blank", "width=900,height=700");
      if (w) {
        w.document.write(html);
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 300);
      }
      setToast(`${report.title} opened for PDF export (use Print > Save as PDF).`);
    }
    setTimeout(() => setToast(null), 3000);
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-20 right-6 z-50 card px-4 py-3 text-sm text-slate-800 shadow-lg border-emerald-200 bg-emerald-50 animate-fade-in">
          {toast}
        </div>
      )}

      <div className="card p-5 bg-gradient-to-r from-white to-indigo-50/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Reports & Exports</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">Generate professional reports for finance, operations, and leadership. Export as CSV for analysis or as PDF for sharing.</p>
          </div>
          <div className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-2">
            Data as of <span className="font-medium text-slate-700">Jun 19, 2026</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {reports.map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.id} className="card p-5 flex flex-col">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                  <Icon size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 leading-snug">{r.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">{r.period} · Last generated {r.lastGenerated}</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">{r.description}</p>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {r.summary.map((s) => (
                  <div key={s.label} className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500 font-medium leading-tight">{s.label}</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{s.value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex gap-2 mt-auto">
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => download(r, "csv")}>
                  <FileSpreadsheet size={14} /> Export CSV
                </Button>
                <Button size="sm" className="flex-1" onClick={() => download(r, "pdf")}>
                  <Download size={14} /> Export PDF
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function buildCsv(reportId: string): string {
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  if (reportId === "renewals") {
    const header = ["Software","Renewal Date","Annual Cost","Days Remaining","Status","Recommended Action"];
    const rows = renewals.map(r => [r.software, r.renewalDate, r.cost, r.daysRemaining, r.status, r.recommendedAction]);
    return [header, ...rows].map(r => r.map(esc).join(",")).join("\n");
  }
  if (reportId === "unused-licenses" || reportId === "usage") {
    const header = ["Software","Category","Licenses Total","Licenses Used","Unused","Utilization %","Monthly Cost","Annual Cost"];
    const rows = subscriptions.map(s => [s.name, s.category, s.licensesTotal, s.licensesUsed, s.licensesTotal - s.licensesUsed, Math.round((s.licensesUsed/s.licensesTotal)*100), s.monthlyCost, s.annualCost]);
    return [header, ...rows].map(r => r.map(esc).join(",")).join("\n");
  }
  if (reportId === "ai-optimization") {
    const header = ["Software","Category","Issue","Recommended Action","Estimated Impact","Confidence","Status"];
    const rows = recommendations.map(r => [r.software, r.category, r.issue, r.action, r.estimatedImpact, r.confidence, r.status]);
    return [header, ...rows].map(r => r.map(esc).join(",")).join("\n");
  }
  // spend reports
  const header = ["Software","Vendor","Category","Plan","Billing Cycle","Monthly Cost","Annual Cost","Licenses","Active Users","Renewal Date","Status"];
  const rows = subscriptions.map(s => [s.name, s.vendor, s.category, s.plan, s.billingCycle, s.monthlyCost, s.annualCost, s.licensesTotal, s.licensesUsed, s.renewalDate, s.status]);
  return [header, ...rows].map(r => r.map(esc).join(",")).join("\n");
}

function buildPrintable(report: ReportDef): string {
  const rows = subscriptions.map(s => `
    <tr>
      <td>${s.name}</td><td>${s.category}</td><td>${s.plan}</td>
      <td style="text-align:right">$${s.monthlyCost.toLocaleString()}</td>
      <td style="text-align:right">$${s.annualCost.toLocaleString()}</td>
      <td style="text-align:right">${s.licensesUsed}/${s.licensesTotal}</td>
      <td>${s.renewalDate}</td><td>${s.status}</td>
    </tr>`).join("");
  const totalMonthly = subscriptions.reduce((s,t)=>s+t.monthlyCost,0);
  const totalAnnual = subscriptions.reduce((s,t)=>s+t.annualCost,0);
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${report.title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    body{font-family:'Montserrat',Arial,sans-serif;color:#0f172a;padding:32px;line-height:1.4}
    h1{font-size:24px;margin:0 0 4px} .muted{color:#64748b;font-size:13px}
    .meta{margin:16px 0 24px;display:flex;gap:24px;flex-wrap:wrap}
    .pill{background:#f1f5f9;padding:8px 12px;border-radius:8px;font-size:13px}
    table{width:100%;border-collapse:collapse;font-size:12px}
    th,td{padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:left}
    th{background:#f8fafc;color:#475569;text-transform:uppercase;font-size:10px;letter-spacing:.04em}
    .footer{margin-top:24px;font-size:11px;color:#64748b}
  </style></head><body>
  <h1>${report.title}</h1>
  <div class="muted">RE-KNEW · Northwind Technologies · Generated 2026-06-19 · ${report.period}</div>
  <div class="meta">
    <div class="pill"><strong>Total monthly:</strong> $${totalMonthly.toLocaleString()}</div>
    <div class="pill"><strong>Total annual:</strong> $${totalAnnual.toLocaleString()}</div>
    <div class="pill"><strong>Subscriptions:</strong> ${subscriptions.length}</div>
  </div>
  <table>
    <thead><tr><th>Software</th><th>Category</th><th>Plan</th><th>Monthly</th><th>Annual</th><th>Usage</th><th>Renewal</th><th>Status</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="footer">Confidential — generated for administrative use. AI recommendations require administrator approval before any action.</div>
  </body></html>`;
}
