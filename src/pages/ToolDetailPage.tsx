import { useMemo } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, Calendar, DollarSign, Users, TrendingUp, AlertTriangle, CheckCircle2, Clock, Building2, ShieldCheck } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import { StatusBadge, formatCurrency, formatDate, percent, Button } from "../components/ui";
import { subscriptions, recommendations } from "../data/sampleData";

export default function ToolDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const tool = subscriptions.find((s) => s.id === id);
  const rec = recommendations.find((r) => r.softwareId === id);

  const usagePct = tool ? percent(tool.licensesUsed, tool.licensesTotal) : 0;
  const unused = tool ? tool.licensesTotal - tool.licensesUsed : 0;

  const aiAnalysis = useMemo(() => {
    if (!tool) return null;
    const util = percent(tool.licensesUsed, tool.licensesTotal);
    const efficient = util >= 75;
    const hasUnused = unused > 0;
    const overlap = ["zoom", "asana", "dropbox", "notion", "grammarly"].includes(tool.id);
    const cheaperAlt = tool.id === "zoom" ? "Microsoft Teams (already bundled) may cover internal meetings." : tool.id === "asana" ? "Jira already covers project tracking for most teams." : tool.id === "dropbox" ? "Google Drive (Workspace) is already the primary storage." : "No clear cheaper alternative identified from current stack.";
    const verdict =
      rec?.category === "keep" ? "Keep" :
      rec?.category === "renegotiate" ? "Renegotiate" :
      rec?.category === "downgrade" ? "Downgrade" :
      rec?.category === "consolidate" ? "Consolidate" :
      rec?.category === "review" ? "Review for cancellation" :
      util < 50 ? "Review for cancellation / downgrade" : "Monitor";
    const reason =
      rec?.action ||
      (efficient
        ? "Usage is healthy and the tool appears to deliver value relative to its cost."
        : "Utilization is below target. Review seat count and business value before renewal.");
    return { efficient, hasUnused, overlap, cheaperAlt, verdict, reason, util };
  }, [tool, rec, unused]);

  if (!tool || !aiAnalysis) {
    return (
      <div className="card p-10 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Software not found</h2>
        <p className="mt-2 text-sm text-slate-500">The subscription you’re looking for doesn’t exist in this workspace.</p>
        <div className="mt-5"><Button onClick={() => navigate("/app/tools")}>Back to Software Tools</Button></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button onClick={() => navigate("/app/tools")} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft size={16} /> Back to Software Tools
        </button>
        <div className="flex items-center gap-2">
          {tool.website && (
            <a href={tool.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Visit website <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>

      {/* Header card */}
      <div className="card p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl flex items-center justify-center text-white text-lg font-bold flex-shrink-0" style={{ backgroundColor: tool.color }}>
              {tool.logo}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{tool.name}</h2>
                <StatusBadge status={tool.status} />
              </div>
              <p className="mt-1 text-slate-600">{tool.vendor} · {tool.category} · {tool.plan}</p>
              <p className="mt-2 text-sm text-slate-500 max-w-2xl">{tool.notes}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 xl:grid-cols-4 gap-3 md:min-w-[340px]">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Monthly cost</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{formatCurrency(tool.monthlyCost)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Utilization</p>
              <p className={`mt-1 text-lg font-semibold ${usagePct >= 75 ? "text-emerald-600" : usagePct >= 50 ? "text-amber-600" : "text-rose-600"}`}>{usagePct}%</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Unused licenses</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{unused}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Renewal</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{formatDate(tool.renewalDate)}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-6">
          {/* Basic + Financial */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card p-5">
              <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2"><Building2 size={18} className="text-indigo-600" /> Basic information</h3>
              <dl className="space-y-3 text-sm">
                {[
                  ["Software category", tool.category],
                  ["Vendor", tool.vendor],
                  ["Subscription plan", tool.plan],
                  ["Billing cycle", tool.billingCycle],
                  ["Subscription start", formatDate(tool.startDate)],
                  ["Renewal date", formatDate(tool.renewalDate)],
                  ["Cancellation deadline", formatDate(tool.cancellationDeadline)],
                  ["Owner / department", tool.owner],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-4 py-1 border-b border-slate-100 last:border-0">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-medium text-slate-900 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="card p-5">
              <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2"><DollarSign size={18} className="text-indigo-600" /> Financial information</h3>
              <dl className="space-y-3 text-sm">
                {[
                  ["Monthly cost", formatCurrency(tool.monthlyCost)],
                  ["Annual cost", formatCurrency(tool.annualCost)],
                  ["Cost per license", formatCurrency(tool.costPerLicense)],
                  ["Licenses purchased", String(tool.licensesTotal)],
                  ["Active licenses", String(tool.licensesUsed)],
                  ["Unused licenses", String(unused)],
                  ["Estimated unused spend / mo", formatCurrency(unused * tool.costPerLicense)],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-4 py-1 border-b border-slate-100 last:border-0">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-medium text-slate-900 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* Usage trend */}
          <div className="card p-5">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2"><TrendingUp size={18} className="text-indigo-600" /> Usage trend</h3>
                <p className="text-sm text-slate-500 mt-1">Active users over the last 6 months.</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-slate-500">Current active users</p>
                <p className="text-xl font-semibold text-slate-900">{tool.licensesUsed} <span className="text-sm font-normal text-slate-400">/ {tool.licensesTotal}</span></p>
              </div>
            </div>
            <div className="h-64">
              {tool.monthlyUsageTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={tool.monthlyUsageTrend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="usageGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} width={40} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e5e7eb', fontSize: 13 }} />
                    <Area type="monotone" dataKey="active" name="Active users" stroke="#4f46e5" fill="url(#usageGrad)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">No usage trend data available yet.</div>
              )}
            </div>
          </div>

          {/* Department usage */}
          <div className="card p-5">
            <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2"><Users size={18} className="text-indigo-600" /> Department-wise usage</h3>
            {tool.departmentUsage.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tool.departmentUsage} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis dataKey="department" type="category" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} width={110} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e5e7eb', fontSize: 13 }} />
                    <Bar dataKey="users" name="Active users" fill="#4f46e5" radius={[0, 6, 6, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">No department usage data available yet.</div>
            )}
          </div>
        </div>

        {/* Right column: AI analysis */}
        <div className="space-y-6">
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="text-base font-semibold text-slate-900">AI analysis</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[10px] font-semibold ring-1 ring-indigo-200">Memory-aware</span>
            </div>
            <p className="text-sm text-slate-500 mb-4">Based on usage, cost, and historical context.</p>

            <div className="space-y-3">
              <AnalysisRow label="Used efficiently?" value={aiAnalysis.efficient ? "Yes" : "Needs attention"} tone={aiAnalysis.efficient ? "good" : "warn"} detail={`${usagePct}% license utilization (${tool.licensesUsed}/${tool.licensesTotal}).`} />
              <AnalysisRow label="Unnecessary licenses?" value={aiAnalysis.hasUnused ? `${unused} unused` : "None detected"} tone={aiAnalysis.hasUnused ? "warn" : "good"} detail={aiAnalysis.hasUnused ? `Estimated ${formatCurrency(unused * tool.costPerLicense)}/mo in unused seat cost.` : "All purchased licenses are in use."} />
              <AnalysisRow label="Plan suitability" value={aiAnalysis.efficient ? "Looks appropriate" : "Review plan size"} tone={aiAnalysis.efficient ? "good" : "warn"} detail={aiAnalysis.efficient ? "Current plan aligns with active usage." : "Consider downsizing seats or plan tier before renewal."} />
              <AnalysisRow label="Cheaper / overlapping tools?" value={aiAnalysis.overlap ? "Overlap detected" : "No clear overlap"} tone={aiAnalysis.overlap ? "warn" : "good"} detail={aiAnalysis.cheaperAlt} />
              <AnalysisRow label="Recommendation" value={aiAnalysis.verdict} tone={aiAnalysis.verdict === "Keep" ? "good" : aiAnalysis.verdict === "Renegotiate" ? "warn" : "bad"} detail={aiAnalysis.reason} />
            </div>
          </div>

          <div className="card p-5 border-indigo-200 bg-indigo-50/30">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div>
                <p className="font-semibold text-slate-900">AI recommendation</p>
                <p className="mt-1 text-sm text-slate-700 leading-relaxed">{aiAnalysis.reason}</p>
                {rec && (
                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <p><span className="font-medium text-slate-700">Historical context:</span> {rec.history}</p>
                    <p><span className="font-medium text-slate-700">Estimated impact:</span> <span className="text-emerald-700 font-medium">{rec.estimatedImpact}</span></p>
                    <p><span className="font-medium text-slate-700">Confidence:</span> {rec.confidence}</p>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/app/recommendations" className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white px-3 py-2 text-xs font-medium hover:bg-indigo-700">View in Recommendations</Link>
                  <Link to="/app/assistant" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-50">Ask AI Assistant</Link>
                </div>
                <p className="mt-3 text-[11px] text-slate-500">No action is taken automatically. Administrator approval is required.</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2"><Clock size={18} className="text-indigo-600" /> Renewal timeline</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 h-2 w-2 rounded-full bg-slate-300" />
                <div><p className="text-slate-900 font-medium">Subscription started</p><p className="text-slate-500">{formatDate(tool.startDate)}</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 h-2 w-2 rounded-full bg-amber-500" />
                <div><p className="text-slate-900 font-medium">Cancellation deadline</p><p className="text-slate-500">{formatDate(tool.cancellationDeadline)}</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 h-2 w-2 rounded-full bg-indigo-600" />
                <div><p className="text-slate-900 font-medium">Renewal date</p><p className="text-slate-500">{formatDate(tool.renewalDate)}</p></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnalysisRow({ label, value, tone, detail }: { label: string; value: string; tone: "good" | "warn" | "bad"; detail: string }) {
  const color = tone === "good" ? "text-emerald-700 bg-emerald-50 ring-emerald-200" : tone === "warn" ? "text-amber-700 bg-amber-50 ring-amber-200" : "text-rose-700 bg-rose-50 ring-rose-200";
  const icon = tone === "good" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />;
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-800">{label}</p>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${color}`}>{icon}{value}</span>
      </div>
      <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{detail}</p>
    </div>
  );
}
