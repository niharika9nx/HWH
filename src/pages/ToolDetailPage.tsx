import { useMemo } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, Calendar, DollarSign, Users, TrendingUp, AlertTriangle, CheckCircle2, Clock, Building2, ShieldCheck, ServerCrash, Tag } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from "recharts";
import { StatusBadge, Badge, SkeletonBlock, EmptyState, formatCurrency, Button } from "../components/ui";
import {
  useApi,
  BACKEND_ERROR_HINT,
  formatDateShort,
  formatMoneyPrecise,
  toolVisual,
  noticeDeadline,
  derivedRenewalStatus,
  formatConfidence,
  type ToolDetail as ToolDetailData,
  type RecommendationsResponse,
} from "../lib/api";

export default function ToolDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const subscriptionId = id ? decodeURIComponent(id) : "";
  const { data: tool, loading, error } = useApi<ToolDetailData>(
    subscriptionId ? `/api/engine/tools/${encodeURIComponent(subscriptionId)}` : null
  );
  const recsRes = useApi<RecommendationsResponse>("/api/engine/recommendations");
  const rec = useMemo(
    () => recsRes.data?.recommendations.find((r) => r.subscription_id === subscriptionId) ?? null,
    [recsRes.data, subscriptionId]
  );

  const usagePct = tool ? Math.round(tool.utilization_pct) : 0;
  const monthlyData = useMemo(
    () => (tool?.monthly ?? []).map((m) => ({ month: m.month, active: m.active, assigned: m.assigned })),
    [tool]
  );
  const deptData = useMemo(
    () => (tool?.departments ?? []).map((d) => ({ department: d.department, assigned: d.assigned, active: d.active })),
    [tool]
  );
  const events = useMemo(
    () => [...(tool?.events ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [tool]
  );
  const cancelBy = tool ? noticeDeadline(tool.renewal_date, tool.notice_period_days) : null;

  const analysis = useMemo(() => {
    if (!tool) return null;
    const efficient = tool.utilization_pct >= 75;
    const hasDormant = tool.dormant_seats > 0;
    const overList = tool.list_price_per_seat_month > 0 && tool.price_per_seat_month > tool.list_price_per_seat_month;
    const verdict = rec
      ? rec.category === "keep" ? "Keep"
        : rec.category === "renegotiate" ? "Renegotiate"
        : rec.category === "downgrade" ? "Downgrade"
        : rec.category === "consolidate" ? "Consolidate"
        : "Review for cancellation"
      : tool.utilization_pct < 30
        ? "Review for cancellation / downgrade"
        : tool.trend === "declining"
          ? "Downgrade or review"
          : "Monitor";
    return { efficient, hasDormant, overList, verdict };
  }, [tool, rec]);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-10 w-48" />
        <SkeletonBlock className="h-40" />
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <SkeletonBlock className="h-96 xl:col-span-2" />
          <SkeletonBlock className="h-96" />
        </div>
      </div>
    );
  }

  if (error || !tool || !analysis) {
    if (error && error.status === 404) {
      return (
        <div className="card p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900">Software not found</h2>
          <p className="mt-2 text-sm text-slate-500">No tool with id “{subscriptionId}” exists in the engine data.</p>
          <div className="mt-5"><Button onClick={() => navigate("/app/tools")}>Back to Software Tools</Button></div>
        </div>
      );
    }
    return (
      <EmptyState
        icon={ServerCrash}
        title="Couldn't load this tool"
        description={`${BACKEND_ERROR_HINT}${error ? ` (${error.message})` : ""}`}
        action={<Button onClick={() => navigate("/app/tools")}>Back to Software Tools</Button>}
      />
    );
  }

  const visual = toolVisual(tool.tool_name);
  const monthlyCost = tool.annual_cost / 12;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button onClick={() => navigate("/app/tools")} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft size={16} /> Back to Software Tools
        </button>
        <div className="flex items-center gap-2">
          <Badge tone="neutral">
            Trend: {tool.trend === "rising" ? "Rising" : tool.trend === "declining" ? "Declining" : "Flat"}
          </Badge>
          <Badge tone={tool.auto_renew ? "amber" : "green"}>{tool.auto_renew ? "Auto-renews" : "Manual renewal"}</Badge>
        </div>
      </div>

      {/* Header card */}
      <div className="card p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl flex items-center justify-center text-white text-lg font-bold flex-shrink-0" style={{ backgroundColor: visual.color }}>
              {visual.initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{tool.tool_name}</h2>
                <StatusBadge status={derivedRenewalStatus(tool.days_to_renewal)} />
                {rec && <StatusBadge status={rec.category} />}
              </div>
              <p className="mt-1 text-slate-600">{tool.vendor} · {tool.category} · {tool.plan}</p>
              <p className="mt-2 text-sm text-slate-500 max-w-2xl">
                Owner department: {tool.owner_department || "—"}
                {tool.days_to_renewal !== null && (
                  <> · renews {tool.days_to_renewal < 0 ? `${Math.abs(tool.days_to_renewal)}d ago` : `in ${tool.days_to_renewal}d`}</>
                )}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 xl:grid-cols-4 gap-3 md:min-w-[340px]">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Annual cost</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{formatCurrency(tool.annual_cost)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Utilization</p>
              <p className={`mt-1 text-lg font-semibold ${usagePct >= 75 ? "text-[#496B57]" : usagePct >= 50 ? "text-[#C96F3A]" : "text-rose-600"}`}>{usagePct}%</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Dormant seats</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{tool.dormant_seats}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Renewal</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{formatDateShort(tool.renewal_date)}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card p-5">
              <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2"><Building2 size={18} className="text-[#496B57]" /> Basic information</h3>
              <dl className="space-y-3 text-sm">
                {[
                  ["Software category", tool.category],
                  ["Vendor", tool.vendor],
                  ["Subscription plan", tool.plan],
                  ["Owner department", tool.owner_department || "—"],
                  ["Renewal date", formatDateShort(tool.renewal_date)],
                  ["Days to renewal", tool.days_to_renewal === null ? "—" : String(tool.days_to_renewal)],
                  ["Notice period", tool.notice_period_days === null ? "—" : `${tool.notice_period_days} days`],
                  ["Cancel-by (notice deadline)", cancelBy ? formatDateShort(cancelBy) : "—"],
                  ["Auto-renew", tool.auto_renew ? "Yes" : "No"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-4 py-1 border-b border-slate-100 last:border-0">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-medium text-slate-900 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="card p-5">
              <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2"><DollarSign size={18} className="text-[#496B57]" /> Financial information</h3>
              <dl className="space-y-3 text-sm">
                {[
                  ["Annual cost", formatCurrency(tool.annual_cost)],
                  ["Monthly cost (run rate)", formatCurrency(Math.round(monthlyCost))],
                  ["Price per seat / month", formatMoneyPrecise(tool.price_per_seat_month)],
                  ["List price / seat / month", formatMoneyPrecise(tool.list_price_per_seat_month)],
                  ["Seats purchased", String(tool.seats_purchased)],
                  ["Seats assigned", String(tool.seats_assigned)],
                  ["Seats active", String(tool.seats_active)],
                  ["Dormant seats", String(tool.dormant_seats)],
                  ["Waste / yr", formatCurrency(tool.waste_annual)],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-4 py-1 border-b border-slate-100 last:border-0">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-medium text-slate-900 text-right">{v}</dd>
                  </div>
                ))}
                {analysis.overList && (
                  <p className="text-xs text-[#C96F3A] bg-[#FBE8D8]/60 border border-[#F6D3BC] rounded-lg px-3 py-2 leading-relaxed">
                    Priced above list by {formatMoneyPrecise(tool.price_per_seat_month - tool.list_price_per_seat_month)}/seat/mo — renegotiation candidate.
                  </p>
                )}
              </dl>
            </div>
          </div>

          {/* Usage trend */}
          <div className="card p-5">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2"><TrendingUp size={18} className="text-[#496B57]" /> Usage trend</h3>
                <p className="text-sm text-slate-500 mt-1">Assigned vs active seats per month.</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-slate-500">Current active seats</p>
                <p className="text-xl font-semibold text-slate-900">{tool.seats_active} <span className="text-sm font-normal text-slate-400">/ {tool.seats_purchased}</span></p>
              </div>
            </div>
            <div className="h-64">
              {monthlyData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="usageGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#496B57" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#496B57" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DFE7DE" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#849087" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: "#849087" }} axisLine={false} tickLine={false} width={40} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #DFE7DE", fontSize: 13 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="assigned" name="Assigned" stroke="#A9BDA9" fill="none" strokeWidth={2} strokeDasharray="5 5" />
                    <Area type="monotone" dataKey="active" name="Active" stroke="#496B57" fill="url(#usageGrad)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">No usage trend data available.</div>
              )}
            </div>
          </div>

          {/* Department usage */}
          <div className="card p-5">
            <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2"><Users size={18} className="text-[#496B57]" /> Department-wise usage</h3>
            {deptData.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DFE7DE" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12, fill: "#849087" }} axisLine={false} tickLine={false} />
                    <YAxis dataKey="department" type="category" tick={{ fontSize: 12, fill: "#5F6F66" }} axisLine={false} tickLine={false} width={130} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #DFE7DE", fontSize: 13 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="assigned" name="Assigned" fill="#A9BDA9" radius={[0, 6, 6, 0]} barSize={10} />
                    <Bar dataKey="active" name="Active" fill="#496B57" radius={[0, 6, 6, 0]} barSize={10} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">No department usage data available.</div>
            )}
          </div>

          {/* Events */}
          <div className="card p-5">
            <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2"><Clock size={18} className="text-[#496B57]" /> History & events</h3>
            {events.length ? (
              <div className="space-y-3">
                {events.map((ev) => (
                  <div key={ev.event_id} className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white/40 p-3.5">
                    <span className="mt-1 h-2 w-2 rounded-full bg-[#496B57] flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-slate-900">{formatDateShort(ev.date)}</p>
                        <Badge tone="neutral">{ev.type}</Badge>
                        {(ev.tags ?? []).map((t) => (
                          <span key={t} className="inline-flex items-center gap-1 text-[10px] text-slate-500"><Tag size={10} />{t}</span>
                        ))}
                      </div>
                      <p className="mt-1 text-sm text-slate-600 leading-relaxed">{ev.summary}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-4 text-center">No events recorded for this tool.</p>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="text-base font-semibold text-slate-900">Engine analysis</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF3EE] text-[#3D5A49] px-2 py-0.5 text-[10px] font-semibold ring-1 ring-[#C7D9CC]">Data-backed</span>
            </div>
            <p className="text-sm text-slate-500 mb-4">Computed from current usage, cost, and renewal terms.</p>
            <div className="space-y-3">
              <AnalysisRow label="Used efficiently?" value={analysis.efficient ? "Yes" : "Needs attention"} tone={analysis.efficient ? "good" : "warn"} detail={`${usagePct}% license utilization (${tool.seats_active} active / ${tool.seats_purchased} purchased).`} />
              <AnalysisRow label="Dormant licenses?" value={analysis.hasDormant ? `${tool.dormant_seats} dormant` : "None detected"} tone={analysis.hasDormant ? "warn" : "good"} detail={analysis.hasDormant ? `${formatCurrency(tool.waste_annual)}/yr wasted on dormant seats.` : "All assigned seats are active in the latest 3 months."} />
              <AnalysisRow label="Price vs list" value={analysis.overList ? "Above list" : "At/below list"} tone={analysis.overList ? "warn" : "good"} detail={analysis.overList ? `${formatMoneyPrecise(tool.price_per_seat_month)}/seat/mo vs list ${formatMoneyPrecise(tool.list_price_per_seat_month)}.` : `${formatMoneyPrecise(tool.price_per_seat_month)}/seat/mo vs list ${formatMoneyPrecise(tool.list_price_per_seat_month)}.`} />
              <AnalysisRow label="Usage trend" value={tool.trend === "rising" ? "Rising" : tool.trend === "declining" ? "Declining" : "Flat"} tone={tool.trend === "declining" ? "warn" : "good"} detail={tool.trend === "declining" ? "Active usage is falling — review before renewing at current seat count." : "Recent monthly usage trend from engine snapshots."} />
              <AnalysisRow label="Recommendation" value={analysis.verdict} tone={analysis.verdict === "Keep" ? "good" : analysis.verdict === "Monitor" ? "warn" : "bad"} detail={rec ? rec.evidence[0] ?? "" : analysis.efficient ? "Usage is healthy and the tool delivers value relative to its cost." : "Utilization is below target. Review seat count and business value before renewal."} />
            </div>
          </div>

          <div className="card p-5 border-[#C7D9CC] bg-[#EDF3EE]/30">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#DFEAE2] text-[#3D5A49] flex items-center justify-center flex-shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div>
                <p className="font-semibold text-slate-900">Engine recommendation</p>
                {rec ? (
                  <div className="mt-1 space-y-1.5 text-sm text-slate-700 leading-relaxed">
                    <p>
                      <span className="font-medium capitalize">{rec.category}</span>
                      {rec.seats_to_remove !== null && rec.seats_to_remove > 0 ? ` — remove ${rec.seats_to_remove} seat(s)` : ""}
                      {rec.annual_savings > 0 ? ` · saves ${formatCurrency(rec.annual_savings)}/yr` : ""}
                    </p>
                    <p className="text-xs text-slate-600">Confidence: {formatConfidence(rec.confidence)} · Priority: {rec.priority}</p>
                    {rec.evidence.length > 0 && (
                      <ul className="list-disc pl-4 text-xs text-slate-600 space-y-1">
                        {rec.evidence.map((e, i) => <li key={i}>{e}</li>)}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                    {analysis.efficient
                      ? "Usage is healthy and the tool appears to deliver value relative to its cost."
                      : "Utilization is below target. Review seat count and business value before renewal."}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/app/recommendations" className="inline-flex items-center gap-1.5 rounded-lg bg-[#496B57] text-white px-3 py-2 text-xs font-medium hover:bg-[#3D5A49]">View in Recommendations</Link>
                  <Link to="/app/assistant" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-50">Ask AI Assistant</Link>
                </div>
                <p className="mt-3 text-[11px] text-slate-500">No action is taken automatically. Administrator approval is required.</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2"><Calendar size={18} className="text-[#496B57]" /> Renewal timeline</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 h-2 w-2 rounded-full bg-[#F29A62]" />
                <div><p className="text-slate-900 font-medium">Cancel-by deadline</p><p className="text-slate-500">{cancelBy ? formatDateShort(cancelBy) : "—"}{tool.notice_period_days !== null ? ` (${tool.notice_period_days}d notice)` : ""}</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 h-2 w-2 rounded-full bg-[#496B57]" />
                <div><p className="text-slate-900 font-medium">Renewal date</p><p className="text-slate-500">{formatDateShort(tool.renewal_date)}{tool.days_to_renewal !== null ? ` · in ${tool.days_to_renewal}d` : ""}</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 h-2 w-2 rounded-full bg-slate-300" />
                <div><p className="text-slate-900 font-medium">Auto-renew</p><p className="text-slate-500">{tool.auto_renew ? "Yes — will renew unless cancelled by deadline" : "No — manual renewal"}</p></div>
              </div>
            </div>
            <Link to="/app/renewals" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#496B57] hover:text-[#3D5A49]">View in Renewals & Alerts</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnalysisRow({ label, value, tone, detail }: { label: string; value: string; tone: "good" | "warn" | "bad"; detail: string }) {
  const color = tone === "good" ? "text-[#3D5A49] bg-[#EDF3EE] ring-[#C7D9CC]" : tone === "warn" ? "text-[#C96F3A] bg-[#FBE8D8] ring-[#F6D3BC]" : "text-rose-700 bg-rose-50 ring-rose-200";
  const icon = tone === "good" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />;
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-800">{label}</p>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${color}`}>{icon}{value}</span>
      </div>
      {detail && <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{detail}</p>}
    </div>
  );
}
