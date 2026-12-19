import { useMemo, useState } from "react";
import { Check, X, Eye, Sparkles, Filter, Brain, ShieldCheck } from "lucide-react";
import { useApp } from "../context/AppContext";
import { StatusBadge, Button, cn, formatCurrency } from "../components/ui";
import type { Recommendation } from "../data/types";

const categories: { key: Recommendation["category"] | "all"; label: string; desc: string }[] = [
  { key: "all", label: "All", desc: "All recommendations" },
  { key: "keep", label: "Keep", desc: "Valuable and sufficiently used" },
  { key: "renegotiate", label: "Renegotiate", desc: "Worth keeping at a better price" },
  { key: "downgrade", label: "Downgrade", desc: "Plan exceeds current needs" },
  { key: "consolidate", label: "Consolidate", desc: "Overlapping functionality" },
  { key: "review", label: "Review for cancellation", desc: "May no longer provide sufficient value" },
];

export default function RecommendationsPage() {
  const { recommendations, setRecommendationStatus } = useApp();
  const [filter, setFilter] = useState<Recommendation["category"] | "all">("all");
  const [selected, setSelected] = useState<Recommendation | null>(null);

  const filtered = useMemo(() => recommendations.filter(r => filter === "all" ? true : r.category === filter), [recommendations, filter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: recommendations.length };
    recommendations.forEach(r => { c[r.category] = (c[r.category] || 0) + 1; });
    return c;
  }, [recommendations]);

  const pending = recommendations.filter(r => r.status === "pending").length;
  const approved = recommendations.filter(r => r.status === "approved").length;

  const handleAction = (id: string, status: Recommendation["status"]) => {
    setRecommendationStatus(id, status);
    setSelected(prev => prev && prev.id === id ? { ...prev, status } : prev);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="h-10 w-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0">
          <ShieldCheck size={20} />
        </div>
        <div className="flex-1">
          <p className="font-semibold text-slate-900">Administrator approval required</p>
          <p className="text-sm text-slate-600 mt-1">AI recommendations are advisory. The system will never cancel, renew, or modify a subscription without your explicit approval. Historical context is used for guidance and is validated against current data.</p>
        </div>
        <div className="flex gap-4 text-sm">
          <div><p className="text-slate-500 text-xs">Pending</p><p className="font-semibold text-amber-600 text-lg">{pending}</p></div>
          <div><p className="text-slate-500 text-xs">Approved</p><p className="font-semibold text-emerald-600 text-lg">{approved}</p></div>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="flex items-center gap-2 mb-3 text-sm font-medium text-slate-700"><Filter size={16} className="text-slate-400" /> Filter by category</div>
        <div className="flex flex-wrap gap-2">
          {categories.map(c => (
            <button
              key={c.key}
              onClick={() => setFilter(c.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium border transition-colors",
                filter === c.key ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              )}
            >
              {c.label}
              <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full", filter === c.key ? "bg-indigo-500 text-white" : "bg-slate-100 text-slate-600")}>
                {counts[c.key] || 0}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="space-y-4">
        {filtered.map((r) => (
          <div key={r.id} className="card p-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <h3 className="text-base font-semibold text-slate-900">{r.software}</h3>
                  <StatusBadge status={r.category} />
                  <StatusBadge status={r.status} />
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 ml-1"><Brain size={12} className="text-indigo-500" /> Memory-aware</span>
                </div>
                <p className="text-sm text-slate-800 font-medium">{r.issue}</p>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Supporting evidence (current data)</p>
                    <p className="text-slate-700 leading-relaxed">{r.evidence}</p>
                  </div>
                  <div className="rounded-lg bg-indigo-50/50 border border-indigo-100 p-3">
                    <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1.5">Historical context (memory)</p>
                    <p className="text-slate-700 leading-relaxed">{r.history}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <div><span className="text-slate-500">Recommended action: </span><span className="text-slate-900 font-medium">{r.action}</span></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-3">
                  <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-emerald-200">
                    Est. impact: {r.estimatedImpact}
                  </span>
                  <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
                    r.confidence === "High" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : r.confidence === "Medium" ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-slate-100 text-slate-700 ring-slate-200"
                  )}>
                    Confidence: {r.confidence}
                  </span>
                </div>
              </div>

              <div className="flex lg:flex-col gap-2 flex-shrink-0">
                <Button size="sm" onClick={() => handleAction(r.id, "approved")} className="bg-emerald-600 hover:bg-emerald-700">
                  <Check size={14} /> Approve
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleAction(r.id, "review")}>
                  <Eye size={14} /> Review
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleAction(r.id, "rejected")} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 border-rose-200">
                  <X size={14} /> Reject
                </Button>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="card p-10 text-center text-slate-500">No recommendations in this category.</div>
        )}
      </div>

      <p className="text-xs text-slate-500 flex items-start gap-2">
        <Sparkles size={14} className="text-indigo-500 mt-0.5 flex-shrink-0" />
        Recommendations are generated from current usage/cost data combined with persistent memory (past negotiations, decisions, and notes). Always validate before acting.
      </p>
    </div>
  );
}
