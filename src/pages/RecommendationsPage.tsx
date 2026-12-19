import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, X, Eye, Sparkles, Filter, ShieldCheck, ServerCrash, ArrowRight } from "lucide-react";
import { useApp } from "../context/AppContext";
import { StatusBadge, Button, Badge, EmptyState, SkeletonBlock, cn, formatCurrency } from "../components/ui";
import {
  useApi,
  BACKEND_ERROR_HINT,
  formatConfidence,
  postRecommendationDecision,
  type RecommendationsResponse,
  type RecommendationCategory,
  type EngineRecommendation,
} from "../lib/api";

const categories: { key: RecommendationCategory | "all"; label: string; desc: string }[] = [
  { key: "all", label: "All", desc: "All recommendations" },
  { key: "keep", label: "Keep", desc: "Valuable and sufficiently used" },
  { key: "renegotiate", label: "Renegotiate", desc: "Worth keeping at a better price" },
  { key: "downgrade", label: "Downgrade", desc: "Plan exceeds current needs" },
  { key: "consolidate", label: "Consolidate", desc: "Overlapping functionality" },
  { key: "cut", label: "Cut", desc: "May no longer provide sufficient value" },
];

const categoryAction: Record<RecommendationCategory, string> = {
  keep: "Keep",
  downgrade: "Downgrade",
  cut: "Cut",
  consolidate: "Consolidate",
  renegotiate: "Renegotiate",
};

const priorityTone: Record<EngineRecommendation["priority"], "red" | "amber" | "neutral"> = {
  high: "red",
  medium: "amber",
  low: "neutral",
};

export default function RecommendationsPage() {
  const { recommendationDecisions, setRecommendationStatus } = useApp();
  const { data, loading, error } = useApi<RecommendationsResponse>("/api/engine/recommendations");
  const [filter, setFilter] = useState<RecommendationCategory | "all">("all");
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState("");

  const allRecs = useMemo<EngineRecommendation[]>(() => {
    const list = data?.recommendations ?? [];
    // Local decisions (AppContext, persisted) win over the engine status.
    return list.map((r) => {
      const local = recommendationDecisions[r.id];
      return local && local !== "review" ? { ...r, status: local as EngineRecommendation["status"] } : r;
    });
  }, [data, recommendationDecisions]);

  const filtered = useMemo(
    () => allRecs.filter((r) => (filter === "all" ? true : r.category === filter)),
    [allRecs, filter]
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: allRecs.length };
    allRecs.forEach((r) => { c[r.category] = (c[r.category] || 0) + 1; });
    return c;
  }, [allRecs]);

  const pending = allRecs.filter((r) => r.status === "pending").length;
  const approved = allRecs.filter((r) => r.status === "approved").length;

  const handleDecision = async (id: string, decision: "approved" | "rejected") => {
    // Optimistic update; reverted if the server rejects the decision.
    setActionError("");
    setRecommendationStatus(id, decision);
    setSavingIds((prev) => new Set(prev).add(id));
    try {
      await postRecommendationDecision(id, decision);
    } catch (e) {
      setRecommendationStatus(id, "pending");
      setActionError(`Couldn't save that decision: ${(e as Error).message}`);
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  if (error && !data) {
    return (
      <EmptyState
        icon={ServerCrash}
        title="Couldn't load recommendations"
        description={`${BACKEND_ERROR_HINT} (${error.message})`}
      />
    );
  }

  return (
    <div className="space-y-6">
      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{actionError}</div>
      )}
      {/* Banner */}
      <div className="rounded-xl border border-[#C7D9CC] bg-[#EDF3EE]/60 p-4 flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="h-10 w-10 rounded-lg bg-[#DFEAE2] text-[#3D5A49] flex items-center justify-center flex-shrink-0">
          <ShieldCheck size={20} />
        </div>
        <div className="flex-1">
          <p className="font-semibold text-slate-900">Administrator approval required</p>
          <p className="text-sm text-slate-600 mt-1">AI recommendations are advisory. The system will never cancel, renew, or modify a subscription without your explicit approval. Figures come from the analysis engine; approve or reject here and the decision is remembered.</p>
        </div>
        <div className="flex gap-4 text-sm">
          <div><p className="text-slate-500 text-xs">Pending</p><p className="font-semibold text-[#C96F3A] text-lg">{pending}</p></div>
          <div><p className="text-slate-500 text-xs">Approved</p><p className="font-semibold text-[#496B57] text-lg">{approved}</p></div>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="flex items-center gap-2 mb-3 text-sm font-medium text-slate-700"><Filter size={16} className="text-slate-400" /> Filter by category</div>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c.key}
              onClick={() => setFilter(c.key)}
              title={c.desc}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium border transition-colors",
                filter === c.key ? "bg-[#496B57] text-white border-[#496B57]" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              )}
            >
              {c.label}
              <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full", filter === c.key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>
                {counts[c.key] || 0}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => <SkeletonBlock key={i} className="h-48" />)}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((r) => {
            const saving = savingIds.has(r.id);
            return (
              <div key={r.id} className="card p-5">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <h3 className="text-base font-semibold text-slate-900">{r.tool_name}</h3>
                      <StatusBadge status={r.category} />
                      <StatusBadge status={r.status} />
                      <Badge tone={priorityTone[r.priority] ?? "neutral"}>{r.priority} priority</Badge>
                    </div>
                    <p className="text-sm text-slate-800 font-medium">
                      {categoryAction[r.category] ?? r.category}
                      {r.seats_to_remove !== null && r.seats_to_remove > 0 ? ` — remove ${r.seats_to_remove} seat(s)` : ""}
                    </p>

                    <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 p-3">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Supporting evidence (engine data)</p>
                      {r.evidence?.length ? (
                        <ul className="list-disc pl-4 space-y-1 text-sm text-slate-700 leading-relaxed">
                          {r.evidence.map((e, i) => <li key={i}>{e}</li>)}
                        </ul>
                      ) : (
                        <p className="text-sm text-slate-500">No evidence provided.</p>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-3">
                      <span className="inline-flex items-center rounded-full bg-[#EDF3EE] text-[#3D5A49] px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-[#C7D9CC]">
                        Est. savings: {formatCurrency(r.annual_savings)}/yr
                      </span>
                      <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-slate-200">
                        Confidence: {formatConfidence(r.confidence)}
                      </span>
                      {r.seats_to_remove !== null && r.seats_to_remove > 0 && (
                        <span className="inline-flex items-center rounded-full bg-[#FBE8D8] text-[#C96F3A] px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-[#F6D3BC]">
                          {r.seats_to_remove} seats to remove
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/app/tools/${encodeURIComponent(r.subscription_id)}`}
                      className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#496B57] hover:text-[#3D5A49]"
                    >
                      View {r.tool_name} usage <ArrowRight size={14} />
                    </Link>
                  </div>

                  <div className="flex lg:flex-col gap-2 flex-shrink-0">
                    <Button size="sm" disabled={saving || r.status === "approved"} onClick={() => void handleDecision(r.id, "approved")} className="bg-emerald-600 hover:bg-emerald-700">
                      <Check size={14} /> Approve
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setRecommendationStatus(r.id, "review")}>
                      <Eye size={14} /> Review
                    </Button>
                    <Button size="sm" variant="secondary" disabled={saving || r.status === "rejected"} onClick={() => void handleDecision(r.id, "rejected")} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 border-rose-200">
                      <X size={14} /> Reject
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
          {!filtered.length && (
            <div className="card p-10 text-center text-slate-500">No recommendations in this category.</div>
          )}
        </div>
      )}

      <p className="text-xs text-slate-500 flex items-start gap-2">
        <Sparkles size={14} className="text-[#6A8C77] mt-0.5 flex-shrink-0" />
        Recommendations are generated by the deterministic analysis engine from current usage/cost data. Decisions are stored locally and posted to the backend when available. Always validate before acting.
      </p>
    </div>
  );
}
