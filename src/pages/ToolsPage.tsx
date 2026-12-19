import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, ArrowUpDown, ServerCrash, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Input, Select, StatusBadge, Badge, EmptyState, SkeletonBlock, formatCurrency } from "../components/ui";
import {
  useApi,
  BACKEND_ERROR_HINT,
  formatDateShort,
  derivedRenewalStatus,
  toolVisual,
  type ToolsResponse,
  type EngineTool,
} from "../lib/api";

function trendBadge(trend: EngineTool["trend"]) {
  if (trend === "rising") return <Badge tone="green"><TrendingUp size={12} /> Rising</Badge>;
  if (trend === "declining") return <Badge tone="red"><TrendingDown size={12} /> Declining</Badge>;
  return <Badge tone="neutral"><Minus size={12} /> Flat</Badge>;
}

export default function ToolsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("name");

  const { data, loading, error } = useApi<ToolsResponse>("/api/engine/tools");
  const items = useMemo(() => data?.tools ?? [], [data]);

  const categories = useMemo(() => ["all", ...Array.from(new Set(items.map((i) => i.category))).sort()], [items]);

  const filtered = useMemo(() => {
    const list = items.filter((s) => {
      const q = query.toLowerCase().trim();
      const matchesQ =
        !q ||
        s.tool_name.toLowerCase().includes(q) ||
        s.vendor.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.owner_department.toLowerCase().includes(q);
      const matchesCat = category === "all" || s.category === category;
      return matchesQ && matchesCat;
    });
    list.sort((a, b) => {
      switch (sort) {
        case "cost-desc": return b.annual_cost - a.annual_cost;
        case "cost-asc": return a.annual_cost - b.annual_cost;
        case "usage-asc": return a.utilization_pct - b.utilization_pct;
        case "usage-desc": return b.utilization_pct - a.utilization_pct;
        case "waste-desc": return b.waste_annual - a.waste_annual;
        case "renewal": return (a.days_to_renewal ?? 99999) - (b.days_to_renewal ?? 99999);
        default: return a.tool_name.localeCompare(b.tool_name);
      }
    });
    return list;
  }, [items, query, category, sort]);

  if (error && !data) {
    return (
      <EmptyState
        icon={ServerCrash}
        title="Couldn't load tools"
        description={`${BACKEND_ERROR_HINT} (${error.message})`}
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonBlock className="h-20" />
        <SkeletonBlock className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="card p-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, vendor, category, or owner..." className="pl-9" />
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-slate-400" />
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((c) => (
                  <option key={c} value={c}>{c === "all" ? "All categories" : c}</option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <ArrowUpDown size={16} className="text-slate-400" />
              <Select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="name">Sort: Name</option>
                <option value="cost-desc">Sort: Cost (high to low)</option>
                <option value="cost-asc">Sort: Cost (low to high)</option>
                <option value="usage-asc">Sort: Usage (low to high)</option>
                <option value="usage-desc">Sort: Usage (high to low)</option>
                <option value="waste-desc">Sort: Waste (high to low)</option>
                <option value="renewal">Sort: Renewal date</option>
              </Select>
            </div>
          </div>
        </div>
        <div className="mt-3 text-xs text-slate-500">
          Showing {filtered.length} of {items.length} subscriptions · as of {formatDateShort(data?.as_of)}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Search} title="No tools found" description="Try adjusting your search or filters." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[1080px]">
              <thead className="bg-slate-50/80 border-b border-slate-200">
                <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-5">Software</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Seats</th>
                  <th className="py-3 px-4">Active / Dormant</th>
                  <th className="py-3 px-4">Annual cost</th>
                  <th className="py-3 px-4">Waste / yr</th>
                  <th className="py-3 px-4">Trend</th>
                  <th className="py-3 px-4">Renewal</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const util = Math.round(s.utilization_pct);
                  const visual = toolVisual(s.tool_name);
                  return (
                    <tr
                      key={s.subscription_id}
                      className="hover:bg-slate-50 cursor-pointer"
                      onClick={() => navigate(`/app/tools/${encodeURIComponent(s.subscription_id)}`)}
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ backgroundColor: visual.color }}>
                            {visual.initials}
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">{s.tool_name}</p>
                            <p className="text-xs text-slate-500">{s.vendor} · {s.owner_department}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{s.category}</td>
                      <td className="py-3.5 px-4 text-slate-600">{s.plan}</td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {s.seats_purchased}<span className="text-slate-400"> purchased</span>
                        <div className="text-xs text-slate-500">{s.seats_assigned} assigned</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <span className="text-slate-900 font-medium">{s.seats_active} active</span>
                          <span className="text-slate-400">/</span>
                          <span className={s.dormant_seats > 0 ? "text-[#C96F3A]" : "text-slate-500"}>{s.dormant_seats} dormant</span>
                          <span className="text-slate-400">({util}%)</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-28 rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${util >= 75 ? "bg-[#496B57]" : util >= 50 ? "bg-[#F29A62]" : "bg-rose-500"}`} style={{ width: `${Math.min(100, util)}%` }} />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">{formatCurrency(s.annual_cost)}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {s.waste_annual > 0 ? (
                          <span className="text-[#C96F3A] font-medium">{formatCurrency(s.waste_annual)}</span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">{trendBadge(s.trend)}</td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {formatDateShort(s.renewal_date)}
                        {s.days_to_renewal !== null && (
                          <div className="text-xs text-slate-500">{s.days_to_renewal < 0 ? `${Math.abs(s.days_to_renewal)}d overdue` : `in ${s.days_to_renewal}d`}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4"><StatusBadge status={derivedRenewalStatus(s.days_to_renewal)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
