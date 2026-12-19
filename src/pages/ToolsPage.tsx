import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Search, SlidersHorizontal, ArrowUpDown } from "lucide-react";
import { Button, Input, Select, StatusBadge, formatCurrency, formatDate, percent, Modal, EmptyState } from "../components/ui";
import { subscriptions as initialSubs } from "../data/sampleData";
import type { Subscription } from "../data/types";

export default function ToolsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("name");
  const [items, setItems] = useState<Subscription[]>(initialSubs);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", vendor: "", category: "Productivity", plan: "", monthlyCost: "", licensesTotal: "", renewalDate: "" });
  const [formError, setFormError] = useState("");

  const categories = useMemo(() => ["all", ...Array.from(new Set(items.map(i => i.category)))], [items]);

  const filtered = useMemo(() => {
    let list = items.filter((s) => {
      const q = query.toLowerCase().trim();
      const matchesQ = !q || s.name.toLowerCase().includes(q) || s.vendor.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
      const matchesCat = category === "all" || s.category === category;
      return matchesQ && matchesCat;
    });
    list.sort((a, b) => {
      switch (sort) {
        case "cost-desc": return b.monthlyCost - a.monthlyCost;
        case "cost-asc": return a.monthlyCost - b.monthlyCost;
        case "usage-asc": return (a.licensesUsed / a.licensesTotal) - (b.licensesUsed / b.licensesTotal);
        case "usage-desc": return (b.licensesUsed / b.licensesTotal) - (a.licensesUsed / a.licensesTotal);
        case "renewal": return a.renewalDate.localeCompare(b.renewalDate);
        default: return a.name.localeCompare(b.name);
      }
    });
    return list;
  }, [items, query, category, sort]);

  const onAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim() || !form.vendor.trim() || !form.plan.trim()) return setFormError("Name, vendor, and plan are required.");
    const monthly = Number(form.monthlyCost);
    const seats = Number(form.licensesTotal);
    if (!monthly || monthly <= 0) return setFormError("Enter a valid monthly cost.");
    if (!seats || seats <= 0) return setFormError("Enter a valid license count.");
    if (!form.renewalDate) return setFormError("Renewal date is required.");
    const newItem: Subscription = {
      id: form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-4),
      name: form.name.trim(),
      vendor: form.vendor.trim(),
      logo: form.name.trim().slice(0, 2).toUpperCase(),
      color: "#4f46e5",
      category: form.category,
      plan: form.plan.trim(),
      billingCycle: "Annual",
      monthlyCost: monthly,
      annualCost: monthly * 12,
      licensesTotal: seats,
      licensesUsed: 0,
      costPerLicense: Math.round((monthly / seats) * 100) / 100,
      startDate: "2026-06-19",
      renewalDate: form.renewalDate,
      cancellationDeadline: form.renewalDate,
      status: "healthy",
      website: "",
      owner: "Administrator",
      departmentUsage: [],
      monthlyUsageTrend: [],
      notes: "Newly added subscription. Usage data will appear once connected.",
    };
    setItems([newItem, ...items]);
    setShowAdd(false);
    setForm({ name: "", vendor: "", category: "Productivity", plan: "", monthlyCost: "", licensesTotal: "", renewalDate: "" });
  };

  return (
    <div className="space-y-5">
      <div className="card p-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, vendor, or category..." className="pl-9" />
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-slate-400" />
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map(c => <option key={c} value={c}>{c === "all" ? "All categories" : c}</option>)}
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
                <option value="renewal">Sort: Renewal date</option>
              </Select>
            </div>
            <Button onClick={() => setShowAdd(true)}><Plus size={16} /> Add New Software</Button>
          </div>
        </div>
        <div className="mt-3 text-xs text-slate-500">Showing {filtered.length} of {items.length} subscriptions</div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Search} title="No tools found" description="Try adjusting your search or filters, or add a new software subscription." action={<Button onClick={() => setShowAdd(true)}><Plus size={16} /> Add New Software</Button>} />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[980px]">
              <thead className="bg-slate-50/80 border-b border-slate-200">
                <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-5">Software</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Licenses</th>
                  <th className="py-3 px-4">Active / Unused</th>
                  <th className="py-3 px-4">Monthly cost</th>
                  <th className="py-3 px-4">Renewal</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const unused = s.licensesTotal - s.licensesUsed;
                  const util = percent(s.licensesUsed, s.licensesTotal);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/app/tools/${s.id}`)}>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ backgroundColor: s.color }}>
                            {s.logo}
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">{s.name}</p>
                            <p className="text-xs text-slate-500">{s.vendor}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{s.category}</td>
                      <td className="py-3.5 px-4 text-slate-600">{s.plan}</td>
                      <td className="py-3.5 px-4 text-slate-700">{s.licensesTotal}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-900 font-medium">{s.licensesUsed}</span>
                          <span className="text-slate-400">/</span>
                          <span className={unused > 0 ? "text-amber-600" : "text-slate-500"}>{unused} unused</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-28 rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${util >= 75 ? "bg-emerald-500" : util >= 50 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${util}%` }} />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-900">{formatCurrency(s.monthlyCost)}</td>
                      <td className="py-3.5 px-4 text-slate-600">{formatDate(s.renewalDate)}</td>
                      <td className="py-3.5 px-4"><StatusBadge status={s.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={showAdd} title="Add New Software" onClose={() => setShowAdd(false)}>
        <form onSubmit={onAdd} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Software name *</label>
              <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Atlassian Confluence" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Vendor *</label>
              <Input value={form.vendor} onChange={e => setForm({ ...form, vendor: e.target.value })} placeholder="Vendor name" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Category</label>
              <Select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="w-full">
                {["Communication","Engineering","Design","Productivity","Project Management","Sales","Marketing","Support","Storage","Finance","Security","Other"].map(c => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Plan *</label>
              <Input value={form.plan} onChange={e => setForm({ ...form, plan: e.target.value })} placeholder="e.g. Business" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Monthly cost (USD) *</label>
              <Input type="number" min="0" value={form.monthlyCost} onChange={e => setForm({ ...form, monthlyCost: e.target.value })} placeholder="0" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Total licenses *</label>
              <Input type="number" min="1" value={form.licensesTotal} onChange={e => setForm({ ...form, licensesTotal: e.target.value })} placeholder="0" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Next renewal date *</label>
              <Input type="date" value={form.renewalDate} onChange={e => setForm({ ...form, renewalDate: e.target.value })} />
            </div>
          </div>
          {formError && <p className="text-sm text-rose-600">{formError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit">Add software</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
