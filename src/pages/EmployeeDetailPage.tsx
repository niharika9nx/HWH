import { useMemo } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, ShieldAlert, ServerCrash, Mail, Building2, Briefcase, Wallet, Wrench, MoonStar } from "lucide-react";
import { Avatar, Badge, Button, EmptyState, SkeletonBlock, formatCurrency } from "../components/ui";
import { useApi, BACKEND_ERROR_HINT, formatMoneyPrecise, type EmployeeDetail } from "../lib/api";

export default function EmployeeDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const employeeId = id ? decodeURIComponent(id) : "";
  const { data, loading, error } = useApi<EmployeeDetail>(
    employeeId ? `/api/engine/employees/${encodeURIComponent(employeeId)}` : null
  );

  const tools = useMemo(() => [...(data?.tools ?? [])].sort((a, b) => a.tool_name.localeCompare(b.tool_name)), [data]);
  const dormantCount = tools.filter((t) => t.dormant).length;
  const avgUtil = tools.length ? Math.round(tools.reduce((s, t) => s + t.utilization_pct, 0) / tools.length) : 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-10 w-48" />
        <SkeletonBlock className="h-36" />
        <SkeletonBlock className="h-96" />
      </div>
    );
  }

  if (error || !data) {
    if (error && error.status === 404) {
      return (
        <div className="card p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900">Employee not found</h2>
          <p className="mt-2 text-sm text-slate-500">No employee with id “{employeeId}” exists in the engine data.</p>
          <div className="mt-5"><Button onClick={() => navigate("/app/employees")}>Back to Employees</Button></div>
        </div>
      );
    }
    return (
      <EmptyState
        icon={ServerCrash}
        title="Couldn't load this employee"
        description={`${BACKEND_ERROR_HINT}${error ? ` (${error.message})` : ""}`}
        action={<Button onClick={() => navigate("/app/employees")}>Back to Employees</Button>}
      />
    );
  }

  const emp = data.employee;
  const monthlyCost = data.monthly_cost ?? emp.monthly_cost ?? tools.reduce((s, t) => s + t.monthly_cost, 0);

  return (
    <div className="space-y-6">
      <button onClick={() => navigate("/app/employees")} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft size={16} /> Back to Employees
      </button>

      <div className="rounded-xl border border-[#F6D3BC] bg-[#FBE8D8]/50 p-3.5 flex items-center gap-2.5 text-sm text-slate-700">
        <ShieldAlert size={17} className="text-[#C96F3A] flex-shrink-0" />
        <span><span className="font-semibold text-slate-900">Admin only.</span> Individual usage data is sensitive — handle with care.</span>
        <span className="ml-auto"><Badge tone="amber">Admin only</Badge></span>
      </div>

      {/* Header */}
      <div className="card p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <Avatar name={emp.name} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{emp.name}</h2>
                {emp.status === "left" ? <Badge tone="red">Left</Badge> : <Badge tone="green">Active</Badge>}
                <Badge tone="amber">Admin only</Badge>
              </div>
              <p className="mt-1.5 text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="inline-flex items-center gap-1.5"><Mail size={14} className="text-slate-400" /> {emp.email}</span>
                <span className="inline-flex items-center gap-1.5"><Building2 size={14} className="text-slate-400" /> {emp.department}</span>
                <span className="inline-flex items-center gap-1.5"><Briefcase size={14} className="text-slate-400" /> {emp.role}</span>
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:min-w-[280px]">
            <StatTile icon={Wallet} label="Monthly cost" value={formatCurrency(Math.round(monthlyCost))} />
            <StatTile icon={Wrench} label="Tools assigned" value={String(tools.length)} />
            <StatTile icon={MoonStar} label="Dormant tools" value={String(dormantCount)} />
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Avg utilization</p>
              <p className={`mt-1 text-lg font-semibold ${avgUtil >= 75 ? "text-[#496B57]" : avgUtil >= 50 ? "text-[#C96F3A]" : "text-rose-600"}`}>{avgUtil}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tools table */}
      <div className="card overflow-hidden">
        <div className="px-5 pt-5 pb-3">
          <h3 className="text-base font-semibold text-slate-900">Assigned tools</h3>
          <p className="text-sm text-slate-500 mt-1">Latest assignment and latest-3-month activity per tool. Dormant = assigned but rarely/never active.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead className="bg-slate-50/80 border-y border-slate-200">
              <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-5">Tool</th>
                <th className="py-3 px-4">Assigned (latest)</th>
                <th className="py-3 px-4">Active days (latest 3 mo)</th>
                <th className="py-3 px-4">Utilization</th>
                <th className="py-3 px-4">Dormant</th>
                <th className="py-3 px-4">Monthly cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tools.map((t) => {
                const util = Math.round(t.utilization_pct);
                return (
                  <tr key={t.subscription_id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-5">
                      <Link to={`/app/tools/${encodeURIComponent(t.subscription_id)}`} className="font-medium text-[#3D5A49] hover:text-[#263B31] hover:underline">
                        {t.tool_name}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{t.assigned_latest ? "Yes" : "No"}</td>
                    <td className="py-3.5 px-4 text-slate-700 tabular-nums">{t.active_days_latest3}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900 tabular-nums">{util}%</span>
                        <div className="h-1.5 w-24 rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${util >= 75 ? "bg-[#496B57]" : util >= 50 ? "bg-[#F29A62]" : "bg-rose-500"}`} style={{ width: `${Math.min(100, util)}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {t.dormant ? (
                        <Badge tone="amber">Dormant</Badge>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-900 tabular-nums">{formatMoneyPrecise(t.monthly_cost)}</td>
                  </tr>
                );
              })}
              {!tools.length && (
                <tr><td colSpan={6} className="py-10 text-center text-slate-500">No tools assigned to this employee.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {tools.length > 0 && (
          <div className="px-5 py-3.5 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap justify-between gap-2">
            <span>{dormantCount} dormant tool(s) — reclaim candidates if still assigned.</span>
            <span className="font-medium text-slate-700">Total {formatMoneyPrecise(monthlyCost)}/mo</span>
          </div>
        )}
      </div>
    </div>
  );
}

function StatTile({ icon: Icon, label, value }: { icon: typeof Wallet; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
      <p className="text-xs text-slate-500 flex items-center gap-1.5"><Icon size={13} /> {label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}
