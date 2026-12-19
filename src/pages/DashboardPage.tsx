import { useNavigate } from "react-router-dom";
import {
  CreditCard, Wallet, TrendingDown, Users, AlertTriangle, CalendarClock, Layers, ArrowRight, Sparkles, Brain
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from "recharts";
import { StatCard, SectionHeader, StatusBadge, formatCurrency, formatDate, daysUntil, renewalTone } from "../components/ui";
import { subscriptions, renewals, spendingByMonth } from "../data/sampleData";
import { useApp } from "../context/AppContext";

export default function DashboardPage() {
  const navigate = useNavigate();
  const { recommendations } = useApp();

  const totalMonthly = subscriptions.reduce((s, t) => s + t.monthlyCost, 0);
  const totalAnnual = subscriptions.reduce((s, t) => s + t.annualCost, 0);
  const activeUsers = subscriptions.reduce((s, t) => s + t.licensesUsed, 0);
  const unusedLicenses = subscriptions.reduce((s, t) => s + (t.licensesTotal - t.licensesUsed), 0);
  const upcomingRenewals = renewals.filter(r => r.daysRemaining <= 45).length;
  const potentialSavings = 5669; // from recommendations sample (monthly)

  const mostUsed = [...subscriptions].sort((a, b) => (b.licensesUsed / b.licensesTotal) - (a.licensesUsed / a.licensesTotal)).slice(0, 4);
  const leastUsed = [...subscriptions].sort((a, b) => (a.licensesUsed / a.licensesTotal) - (b.licensesUsed / b.licensesTotal)).slice(0, 4);
  const avgUtil = Math.round(subscriptions.reduce((s, t) => s + (t.licensesUsed / t.licensesTotal) * 100, 0) / subscriptions.length);

  const topInsights = [
    { tone: "amber" as const, text: "12 licenses appear underutilized in Zoom (51% utilization) with overlapping Teams coverage.", action: () => navigate("/app/tools/zoom") },
    { tone: "amber" as const, text: "Two departments are using software with overlapping functionality: Jira and Asana.", action: () => navigate("/app/analytics") },
    { tone: "red" as const, text: "Your annual renewal for Zoom is approaching in 9 days ($28,800/yr).", action: () => navigate("/app/renewals") },
    { tone: "green" as const, text: "Potential savings of $5,669/mo identified through subscription optimization.", action: () => navigate("/app/recommendations") },
  ];

  const pendingRecs = recommendations.filter(r => r.status === "pending").length;

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard icon={Layers} label="Total Subscriptions" value={String(subscriptions.length)} sub="Across 9 categories" tone="indigo" />
        <StatCard icon={CreditCard} label="Monthly Subscription Cost" value={formatCurrency(totalMonthly)} sub="+1.7% vs last month" tone="blue" />
        <StatCard icon={Wallet} label="Annual Subscription Cost" value={formatCurrency(totalAnnual)} sub="Projected for current stack" tone="slate" />
        <StatCard icon={Users} label="Active Users Across Tools" value={activeUsers.toLocaleString()} sub={`${unusedLicenses} unused licenses`} tone="indigo" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard icon={AlertTriangle} label="Unused / Underutilized Licenses" value={String(unusedLicenses)} sub="Across all subscriptions" tone="amber" />
        <StatCard icon={CalendarClock} label="Upcoming Renewals" value={String(upcomingRenewals)} sub="Within the next 45 days" tone="red" />
        <StatCard icon={TrendingDown} label="Potential Monthly Savings" value={formatCurrency(potentialSavings)} sub="Based on AI recommendations" tone="green" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-5 xl:col-span-2">
          <SectionHeader
            title="Subscription Spending Overview"
            subtitle="Monthly spend compared to the previous period."
            action={<button onClick={() => navigate("/app/analytics")} className="text-sm font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">View analytics <ArrowRight size={14} /></button>}
          />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={spendingByMonth} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${(v/1000).toFixed(0)}k`} width={45} />
                <Tooltip formatter={(value: number) => formatCurrency(value)} contentStyle={{ borderRadius: 10, border: '1px solid #e5e7eb', fontSize: 13 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="spend" name="Current spend" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                <Line type="monotone" dataKey="previous" name="Previous period" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <SectionHeader title="Software Usage Overview" subtitle="Utilization across your stack." />
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Avg. utilization</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">{avgUtil}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Unused licenses</p>
                <p className="mt-1 text-xl font-semibold text-amber-600">{unusedLicenses}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Most used</p>
              <div className="space-y-2">
                {mostUsed.map((t) => {
                  const pct = Math.round((t.licensesUsed / t.licensesTotal) * 100);
                  return (
                    <button key={t.id} onClick={() => navigate(`/app/tools/${t.id}`)} className="w-full flex items-center gap-3 group">
                      <span className="w-20 text-xs text-slate-700 truncate text-left group-hover:text-indigo-600">{t.name}</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs font-medium text-slate-600 w-10 text-right">{pct}%</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Least used</p>
              <div className="space-y-2">
                {leastUsed.map((t) => {
                  const pct = Math.round((t.licensesUsed / t.licensesTotal) * 100);
                  return (
                    <button key={t.id} onClick={() => navigate(`/app/tools/${t.id}`)} className="w-full flex items-center gap-3 group">
                      <span className="w-20 text-xs text-slate-700 truncate text-left group-hover:text-indigo-600">{t.name}</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs font-medium text-slate-600 w-10 text-right">{pct}%</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Renewals + Insights */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-5 xl:col-span-2">
          <SectionHeader
            title="Upcoming Renewals"
            subtitle="Renewals and deadlines that need your attention."
            action={<button onClick={() => navigate("/app/renewals")} className="text-sm font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">View all <ArrowRight size={14} /></button>}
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
                    <tr key={r.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/app/tools/${r.softwareId}`)}>
                      <td className="py-3 pr-4 font-medium text-slate-900">{r.software}</td>
                      <td className="py-3 pr-4 text-slate-600">{formatDate(r.renewalDate)}</td>
                      <td className="py-3 pr-4 text-slate-700">{formatCurrency(r.cost)}<span className="text-slate-400">/yr</span></td>
                      <td className="py-3 pr-4">
                        <span className={tone === "red" ? "text-rose-600 font-medium" : tone === "amber" ? "text-amber-600 font-medium" : "text-slate-700"}>
                          {r.daysRemaining} days
                        </span>
                      </td>
                      <td className="py-3"><StatusBadge status={r.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900 tracking-tight">AI Insights</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[10px] font-semibold ring-1 ring-indigo-200">
                  <Brain size={11} /> Memory-aware
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">Generated from usage, spend, and historical context.</p>
            </div>
          </div>
          <div className="space-y-3">
            {topInsights.map((ins, i) => (
              <button key={i} onClick={ins.action} className="w-full text-left rounded-xl border border-slate-200 p-3.5 hover:bg-slate-50 hover:border-slate-300 transition-colors">
                <div className="flex gap-3">
                  <span className={`mt-1 h-2 w-2 rounded-full flex-shrink-0 ${ins.tone === "green" ? "bg-emerald-500" : ins.tone === "amber" ? "bg-amber-500" : "bg-rose-500"}`} />
                  <p className="text-sm text-slate-700 leading-relaxed">{ins.text}</p>
                </div>
              </button>
            ))}
          </div>
          <button onClick={() => navigate("/app/recommendations")} className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-50 text-indigo-700 px-4 py-2.5 text-sm font-medium hover:bg-indigo-100 transition-colors">
            <Sparkles size={16} /> Review {pendingRecs} pending recommendations
          </button>
        </div>
      </div>
    </div>
  );
}
