import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, ShieldAlert, ServerCrash, Users } from "lucide-react";
import { Avatar, Badge, Input, Select, StatusBadge, EmptyState, SkeletonBlock, formatCurrency } from "../components/ui";
import { useApi, BACKEND_ERROR_HINT, type EmployeesResponse } from "../lib/api";

export default function EmployeesPage() {
  const navigate = useNavigate();
  const { data, loading, error } = useApi<EmployeesResponse>("/api/engine/employees");
  const employees = useMemo(() => data?.employees ?? [], [data]);

  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [status, setStatus] = useState("all");

  const departments = useMemo(
    () => ["all", ...Array.from(new Set(employees.map((e) => e.department).filter(Boolean))).sort()],
    [employees]
  );

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return employees
      .filter((e) => {
        const matchesQ = !q || e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q) || e.role.toLowerCase().includes(q);
        const matchesDept = department === "all" || e.department === department;
        const matchesStatus = status === "all" || e.status === status;
        return matchesQ && matchesDept && matchesStatus;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, query, department, status]);

  const stats = useMemo(() => ({
    total: employees.length,
    active: employees.filter((e) => e.status === "active").length,
    left: employees.filter((e) => e.status === "left").length,
    dormantTools: employees.reduce((s, e) => s + e.dormant_tools, 0),
    monthlyCost: employees.reduce((s, e) => s + e.monthly_cost, 0),
  }), [employees]);

  if (error && !data) {
    return (
      <EmptyState
        icon={ServerCrash}
        title="Couldn't load employees"
        description={`${BACKEND_ERROR_HINT} (${error.message})`}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#F6D3BC] bg-[#FBE8D8]/50 p-4 flex items-start gap-3">
        <ShieldAlert size={20} className="text-[#C96F3A] flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-slate-900 text-sm">
            Admin only{" "}
            <span className="ml-1 inline-flex align-middle"><Badge tone="amber">Admin only</Badge></span>
          </p>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            Individual usage and cost-per-employee data is sensitive. Only workspace administrators should view this page.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4">
        <MiniStat label="Employees" value={String(stats.total)} />
        <MiniStat label="Active" value={String(stats.active)} />
        <MiniStat label="Left" value={String(stats.left)} />
        <MiniStat label="Dormant tools" value={String(stats.dormantTools)} />
        <MiniStat label="Monthly cost (all)" value={formatCurrency(Math.round(stats.monthlyCost))} />
      </div>

      <div className="card p-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, email, or role..." className="pl-9" />
          </div>
          <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
            {departments.map((d) => (
              <option key={d} value={d}>{d === "all" ? "All departments" : d}</option>
            ))}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="left">Left</option>
          </Select>
        </div>
        <div className="mt-3 text-xs text-slate-500">
          Showing {filtered.length} of {employees.length} employees
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonBlock key={i} className="h-16" />)}
        </div>
      ) : !filtered.length ? (
        <EmptyState icon={Users} title="No employees found" description="Try adjusting your search or filters." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[860px]">
              <thead className="bg-slate-50/80 border-b border-slate-200">
                <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-5">Employee</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Tools assigned</th>
                  <th className="py-3 px-4">Dormant tools</th>
                  <th className="py-3 px-4">Monthly cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((e) => (
                  <tr
                    key={e.employee_id}
                    className="hover:bg-slate-50 cursor-pointer"
                    onClick={() => navigate(`/app/employees/${encodeURIComponent(e.employee_id)}`)}
                  >
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <Avatar name={e.name} size="sm" />
                        <div>
                          <p className="font-medium text-slate-900">{e.name}</p>
                          <p className="text-xs text-slate-500">{e.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{e.department}</td>
                    <td className="py-3.5 px-4 text-slate-600">{e.role}</td>
                    <td className="py-3.5 px-4">
                      {e.status === "left" ? (
                        <Badge tone="red">Left</Badge>
                      ) : (
                        <StatusBadge status="active" />
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{e.tools_assigned}</td>
                    <td className="py-3.5 px-4">
                      {e.dormant_tools > 0 ? (
                        <span className="text-[#C96F3A] font-medium">{e.dormant_tools} dormant</span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{formatCurrency(Math.round(e.monthly_cost))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#DFE7DE] bg-white/70 p-4">
      <p className="text-xs font-medium text-[#849087]">{label}</p>
      <p className="mt-1.5 text-xl font-semibold text-[#263B31]">{value}</p>
    </div>
  );
}
