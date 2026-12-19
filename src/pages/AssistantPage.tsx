import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Paperclip, Sparkles, Bot, User, Brain, Clock, Trash2, Plus, X, FileText, ChevronRight } from "lucide-react";
import { Button, cn, formatCurrency } from "../components/ui";
import { subscriptions, renewals, recommendations } from "../data/sampleData";
import type { ChatMessage } from "../data/types";

const suggestedPrompts = [
  "Analyse our company's software subscriptions.",
  "Which tools are underutilized?",
  "Show our upcoming renewals.",
  "Identify duplicate software subscriptions.",
  "How much can our company potentially save?",
  "Prepare a negotiation email for our upcoming renewal.",
];

function makeId() { return Math.random().toString(36).slice(2, 10); }
const nowTime = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function buildResponse(prompt: string): ChatMessage {
  const p = prompt.toLowerCase();
  const totalMonthly = subscriptions.reduce((s, t) => s + t.monthlyCost, 0);
  const totalAnnual = subscriptions.reduce((s, t) => s + t.annualCost, 0);
  const unused = subscriptions.reduce((s, t) => s + (t.licensesTotal - t.licensesUsed), 0);

  // Underutilized
  if (p.includes("underutil") || p.includes("unused") || p.includes("low usage")) {
    const under = subscriptions
      .map(s => ({ ...s, util: Math.round((s.licensesUsed / s.licensesTotal) * 100), unused: s.licensesTotal - s.licensesUsed }))
      .filter(s => s.util < 70)
      .sort((a, b) => a.util - b.util);
    return {
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: "analysis",
      content: `I found ${under.length} tools with utilization below 70%. These represent the biggest right-sizing opportunities. I also checked historical context: Notion usage dropped after the Confluence rollout (2025-Q3), and Dropbox usage fell after the Google Drive migration (2025-Q2).`,
      meta: {
        cards: [
          { label: "Underutilized tools", value: String(under.length), tone: "warn" },
          { label: "Unused licenses", value: String(under.reduce((s, t) => s + t.unused, 0)), tone: "warn" },
          { label: "Est. monthly waste", value: formatCurrency(under.reduce((s, t) => s + t.unused * t.costPerLicense, 0)), tone: "bad" },
        ],
        table: {
          headers: ["Tool", "Active / Total", "Utilization", "Unused seats", "Monthly waste"],
          rows: under.map(t => [t.name, `${t.licensesUsed}/${t.licensesTotal}`, `${t.util}%`, String(t.unused), formatCurrency(t.unused * t.costPerLicense)]),
        },
        actions: ["Review Zoom for consolidation with Teams", "Right-size Notion before July 1 renewal", "Review Grammarly for cancellation"],
      },
    };
  }

  // Renewals
  if (p.includes("renewal") || p.includes("upcoming") || p.includes("deadline")) {
    const upcoming = [...renewals].sort((a, b) => a.daysRemaining - b.daysRemaining);
    return {
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: "analysis",
      content: `You have ${upcoming.filter(r => r.daysRemaining <= 45).length} renewals coming up within the next 45 days. The most urgent is Zoom (9 days). Based on memory, Zoom was previously offered a 12% 2-year discount (declined in 2025) and internal meetings have largely moved to Teams.`,
      meta: {
        table: {
          headers: ["Software", "Renewal date", "Cost (annual)", "Days left", "Recommended action"],
          rows: upcoming.map(r => [r.software, r.renewalDate, formatCurrency(r.cost), String(r.daysRemaining), r.recommendedAction]),
        },
        actions: ["Prioritize Zoom decision this week", "Right-size Notion seats before renewal", "Prepare Salesforce negotiation using prior 15% discount context"],
      },
    };
  }

  // Duplicates / overlap
  if (p.includes("duplicate") || p.includes("overlap") || p.includes("consolidat")) {
    return {
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: "analysis",
      content: "I found two clear overlap areas in your stack. I validated these against current usage data (not just historical notes) before recommending action.",
      meta: {
        cards: [
          { label: "Overlap groups", value: "2", tone: "warn" },
          { label: "Combined annual cost", value: formatCurrency(16188 + 18000 + 28800), tone: "bad" },
          { label: "Potential savings", value: "$34,188/yr", tone: "good" },
        ],
        table: {
          headers: ["Overlap group", "Tools", "Departments", "Combined annual cost", "AI assessment"],
          rows: [
            ["Project management", "Jira + Asana", "Marketing, Ops, Engineering", formatCurrency(25200 + 16188), "Consolidate into Jira. Asana usage is down 29% in 6 months; Jira already used by Marketing."],
            ["Meetings / communication", "Zoom + Microsoft Teams (bundled)", "Sales, CS, Ops", formatCurrency(28800) + " (Zoom only)", "Consolidate internal meetings to Teams. Keep limited Zoom licenses for external webinars/sales."],
            ["File storage", "Dropbox + Google Drive (bundled)", "Marketing, Design, Sales", formatCurrency(18000) + " (Dropbox only)", "Review for cancellation. Migration to Google Drive completed (per Ops note, 2026-05)."],
          ],
        },
        actions: ["Confirm Marketing workflow needs before retiring Asana", "Check for external-webinar dependency before downsizing Zoom", "Verify no legacy Dropbox dependencies before cancellation"],
      },
    };
  }

  // Savings
  if (p.includes("save") || p.includes("saving") || p.includes("optimi") || p.includes("cost") || p.includes("spend")) {
    return {
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: "analysis",
      content: `Based on current usage, renewal timing, and historical context from memory, I identified an estimated $5,669/month ($68,028/year) in optimization opportunities. These are recommendations only — no changes will be made without your approval.`,
      meta: {
        cards: [
          { label: "Current monthly spend", value: formatCurrency(totalMonthly), tone: "neutral" },
          { label: "Potential monthly savings", value: "$5,669", tone: "good" },
          { label: "Potential annual savings", value: "$68,028", tone: "good" },
        ],
        table: {
          headers: ["Opportunity", "Tool", "Action", "Est. annual impact", "Confidence"],
          rows: [
            ["Unused seats", "Zoom", "Downgrade to 30 host licenses", "$18,000", "High"],
            ["Redundant storage", "Dropbox", "Review for cancellation", "$18,000", "High"],
            ["Overlapping PM tool", "Asana", "Consolidate into Jira", "$16,188", "Medium"],
            ["Unused seats", "Notion", "Reduce to 100 licenses", "$8,640", "High"],
            ["Low adoption", "Grammarly", "Review for cancellation / downsize", "$7,200", "Medium"],
          ],
        },
        actions: ["Open AI Recommendations to approve/reject each item", "Prioritize items with renewals in the next 45 days"],
      },
    };
  }

  // Negotiation email
  if (p.includes("negotiat") || p.includes("email") || p.includes("draft")) {
    return {
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: "analysis",
      content:
`Here’s a draft negotiation email for **Salesforce** (renewal 2026-09-01). I used memory context: your last negotiation (2025-08-10) secured a 15% multi-year discount, and the vendor has proposed an 8% uplift for the upcoming term.

---
**Subject:** Salesforce Renewal — Pricing Review & Multi-Year Commitment

Hi [Vendor Account Manager Name],

As we approach our Salesforce renewal on **September 1, 2026** (current annual spend: **$108,000**, 60 Enterprise licenses), we’re reviewing our plan for the next term.

Our team continues to see strong value from Salesforce (54/60 active licenses, ~90% utilization across Sales and Customer Success). However, the proposed **8% uplift** is above what we can approve for this cycle.

Given our long-standing partnership and our previous agreement (which included a **15% discount on a 3-year term** in 2025), we’d like to propose:
1. A **10–12% discount** on the renewal, or maintaining current pricing at minimum.
2. A **2-year commitment** in exchange for the improved rate.
3. Confirmation that license count can be adjusted at the renewal true-up.

If helpful, we can schedule a call this week to align on terms before our internal approval deadline.

Best regards,  
Alex Morgan  
IT & Operations Administrator, Northwind Technologies

---
*Memory used: 2025-08-10 negotiation (15% multi-year discount), admin note preferring 2-year term for >=12% discount. Please validate current license needs before sending.*`,
      meta: {
        actions: ["Copy and customize recipient name", "Confirm license count with Sales before sending", "Review in AI Recommendations"],
      },
    };
  }

  // Default: general analysis
  return {
    id: makeId(), role: "assistant", timestamp: nowTime(), kind: "analysis",
    content: `Here’s a snapshot of your subscription landscape. I’m using current subscription data plus historical memory (past negotiations, migration notes, and admin decisions) to ground this summary. I only recommend actions that are supported by current evidence.`,
    meta: {
      cards: [
        { label: "Active subscriptions", value: String(subscriptions.length), tone: "neutral" },
        { label: "Monthly spend", value: formatCurrency(totalMonthly), tone: "neutral" },
        { label: "Annual spend", value: formatCurrency(totalAnnual), tone: "neutral" },
        { label: "Unused licenses", value: String(unused), tone: "warn" },
      ],
      table: {
        headers: ["Tool", "Monthly cost", "Utilization", "Renewal", "Status"],
        rows: [...subscriptions]
          .sort((a,b) => b.monthlyCost - a.monthlyCost)
          .slice(0, 6)
          .map(s => [s.name, formatCurrency(s.monthlyCost), `${Math.round((s.licensesUsed/s.licensesTotal)*100)}%`, s.renewalDate, s.status]),
      },
      bullets: [
        "Highest spend: Salesforce ($9,000/mo), GitHub Enterprise ($4,200/mo), Slack ($3,750/mo).",
        "Biggest waste risks: Zoom, Dropbox, Grammarly, Notion (low utilization or overlap).",
        "Nearest renewal: Zoom in 9 days — decision needed before cancellation deadline.",
        "Memory note: Salesforce previously received a 15% multi-year discount (2025-08). Use this in the upcoming negotiation.",
      ],
      actions: ["Show underutilized tools", "Show upcoming renewals", "How much can we save?"],
    },
  };
}

const initialMessages: ChatMessage[] = [
  {
    id: "m1",
    role: "assistant",
    timestamp: "9:30 AM",
    kind: "text",
    content: "Hi Alex — I’m RE-KNEW, your intelligent subscription management agent. I can analyze subscriptions, spot waste, track renewals, and draft negotiation messages. I use your company’s subscription history and decisions as memory context, and I’ll always flag when something needs your approval.",
    meta: {
      bullets: [
        "Ask me to analyze spend, usage, or renewals.",
        "I’ll cite historical context (past discounts, decisions, migrations) when relevant.",
        "I never cancel or renew subscriptions without administrator approval.",
      ],
    },
  },
];

export default function AssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [showHistory, setShowHistory] = useState(true);
  const [attachments, setAttachments] = useState<File[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const conversations = [
    { id: "c1", title: "Renewal risk review", time: "Today", active: true },
    { id: "c2", title: "Q2 cost optimization", time: "Yesterday", active: false },
    { id: "c3", title: "Salesforce negotiation prep", time: "Jun 12", active: false },
  ];

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, isTyping]);

  const memoryContext = useMemo(() => {
    // Pull a few relevant memory facts for the side panel
    return [
      { label: "Salesforce negotiation (2025-08)", value: "15% multi-year discount secured; admin prefers 2-year term for >=12%." },
      { label: "Zoom decision (2025-05)", value: "12% 2-year discount offered by vendor; declined due to flexibility concerns." },
      { label: "Storage migration (2025-Q2)", value: "Primary storage moved to Google Drive; Dropbox kept for legacy archive (migration completed 2026-05)." },
      { label: "Notion context (2025-Q3)", value: "Engineering migrated to Confluence; Notion usage declined afterward." },
    ];
  }, []);

  const send = (text?: string) => {
    const content = (text ?? input).trim();
    if (!content && attachments.length === 0) return;
    const userMsg: ChatMessage = {
      id: makeId(),
      role: "user",
      timestamp: nowTime(),
      content: content || (attachments.length ? `Uploaded ${attachments.length} file(s) for analysis.` : ""),
      meta: attachments.length ? { bullets: attachments.map(f => `Attachment: ${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`) } : undefined,
    };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    const hadAttachments = attachments.length > 0;
    setAttachments([]);
    setIsTyping(true);

    // Simulated AI response
    setTimeout(() => {
      let response = buildResponse(content);
      if (hadAttachments && !content.toLowerCase().includes("negotiat")) {
        response = {
          ...response,
          content: "I received your file(s). In a fully connected environment, I would extract contract terms, renewal dates, pricing, and cancellation clauses and store them in memory. For this demo, here’s an analysis based on your current subscription data:\n\n" + response.content,
        };
      }
      setMessages((m) => [...m, response]);
      setIsTyping(false);
    }, 700);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length) setAttachments((prev) => [...prev, ...files].slice(0, 5));
    e.target.value = "";
  };

  const clearConversation = () => {
    setMessages([{
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: "text",
      content: "Conversation cleared. How can I help you with your subscriptions?",
    }]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> RE-KNEW online
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 text-indigo-700 px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-indigo-200">
            <Brain size={12} /> Persistent memory enabled
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowHistory(v => !v)} className="lg:hidden">
            {showHistory ? "Hide" : "Show"} history
          </Button>
          <Button variant="secondary" size="sm" onClick={clearConversation}><Trash2 size={14} /> Clear conversation</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-260px)]">
        {/* History panel */}
        <div className={cn("lg:col-span-3 card p-4 flex flex-col", !showHistory && "hidden lg:flex")}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Conversation history</h3>
            <button onClick={clearConversation} className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50" title="New conversation">
              <Plus size={16} />
            </button>
          </div>
          <div className="space-y-1">
            {conversations.map(c => (
              <button key={c.id} className={cn("w-full text-left rounded-lg px-3 py-2.5 transition-colors", c.active ? "bg-indigo-50 border border-indigo-100" : "hover:bg-slate-50 border border-transparent")}>
                <p className={cn("text-sm font-medium truncate", c.active ? "text-indigo-700" : "text-slate-800")}>{c.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{c.time}</p>
              </button>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200">
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1.5"><Brain size={13} /> Memory context</h4>
            <div className="space-y-3">
              {memoryContext.map((m, i) => (
                <div key={i} className="text-xs">
                  <p className="font-medium text-slate-700">{m.label}</p>
                  <p className="text-slate-500 mt-0.5 leading-relaxed">{m.value}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-slate-400 leading-relaxed">Historical context is used to inform recommendations and is validated against current data before action.</p>
          </div>
        </div>

        {/* Chat area */}
        <div className="lg:col-span-9 card flex flex-col min-h-[560px]">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {messages.map((m) => (
              <div key={m.id} className={cn("flex gap-3", m.role === "user" ? "justify-end" : "justify-start")}>
                {m.role === "assistant" && (
                  <div className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Bot size={16} />
                  </div>
                )}
                <div className={cn("max-w-[92%] sm:max-w-[80%]", m.role === "user" ? "order-1" : "")}>
                  <div className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", m.role === "user" ? "bg-indigo-600 text-white rounded-br-md" : "bg-slate-50 border border-slate-200 text-slate-800 rounded-bl-md")}>
                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {/* Cards */}
                    {m.meta?.cards && (
                      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {m.meta.cards.map((c, i) => (
                          <div key={i} className="rounded-lg bg-white border border-slate-200 p-2.5">
                            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-medium">{c.label}</p>
                            <p className={cn("mt-1 text-base font-semibold", c.tone === "good" ? "text-emerald-600" : c.tone === "warn" ? "text-amber-600" : c.tone === "bad" ? "text-rose-600" : "text-slate-900")}>{c.value}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Table */}
                    {m.meta?.table && (
                      <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full text-xs min-w-[520px]">
                          <thead className="bg-slate-50">
                            <tr>
                              {m.meta.table.headers.map((h) => <th key={h} className="px-3 py-2 text-left font-semibold text-slate-600 border-b border-slate-200">{h}</th>)}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {m.meta.table.rows.map((row, ri) => (
                              <tr key={ri}>
                                {row.map((cell, ci) => <td key={ci} className="px-3 py-2 text-slate-700 align-top">{cell}</td>)}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Bullets */}
                    {m.meta?.bullets && (
                      <ul className="mt-3 space-y-1.5">
                        {m.meta.bullets.map((b, i) => (
                          <li key={i} className="flex gap-2 text-slate-700">
                            <ChevronRight size={14} className="mt-0.5 text-indigo-500 flex-shrink-0" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Actions */}
                    {m.meta?.actions && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {m.meta.actions.map((a, i) => (
                          <span key={i} className="inline-flex items-center rounded-md bg-white border border-slate-200 px-2 py-1 text-[11px] text-slate-600">{a}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className={cn("mt-1 text-[10px] text-slate-400", m.role === "user" ? "text-right" : "")}>{m.role === "assistant" ? "RE-KNEW AI · " : "You · "}{m.timestamp}</p>
                </div>
                {m.role === "user" && (
                  <div className="h-8 w-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <User size={16} />
                  </div>
                )}
              </div>
            ))}

            {isTyping && (
              <div className="flex gap-3">
                <div className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center flex-shrink-0"><Bot size={16} /></div>
                <div className="bg-slate-50 border border-slate-200 rounded-2xl rounded-bl-md px-4 py-3 inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '120ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '240ms' }} />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Suggested prompts */}
          {messages.length <= 2 && (
            <div className="px-4 sm:px-6 pb-2">
              <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1.5"><Sparkles size={13} className="text-indigo-500" /> Suggested prompts</p>
              <div className="flex flex-wrap gap-2">
                {suggestedPrompts.map((p) => (
                  <button key={p} onClick={() => send(p)} className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors text-left">
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Composer */}
          <div className="border-t border-slate-200 p-4">
            {attachments.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {attachments.map((f, i) => (
                  <span key={i} className="inline-flex items-center gap-2 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700">
                    <FileText size={13} className="text-slate-500" />
                    <span className="max-w-[180px] truncate">{f.name}</span>
                    <button onClick={() => setAttachments(a => a.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-slate-700"><X size={13} /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <input ref={fileRef} type="file" multiple className="hidden" onChange={handleFile} accept=".pdf,.csv,.xlsx,.docx,.txt,.png,.jpg" />
              <button onClick={() => fileRef.current?.click()} className="h-10 w-10 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700 flex-shrink-0" title="Attach contract, invoice, or document">
                <Paperclip size={18} />
              </button>
              <div className="flex-1 relative">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder="Ask about subscriptions, renewals, usage, or savings..."
                  rows={1}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none min-h-[40px] max-h-32"
                />
              </div>
              <button onClick={() => send()} disabled={isTyping || (!input.trim() && attachments.length === 0)} className="h-10 w-10 flex items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0">
                <Send size={16} />
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">AI uses persistent memory for context. Validate recommendations against current data. No subscription changes are made without administrator approval.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
