import { useCallback, useEffect, useMemo, useState } from "react";
import { Send, Sparkles, Bot, User, Brain, Trash2, Plus, ChevronRight, Info } from "lucide-react";
import { Button, cn } from "../components/ui";
import { useApp } from "../context/AppContext";
import type { ChatMessage } from "../data/types";
import { apiFetch } from "../lib/api";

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

interface Memory { text: string; timestamp?: string }
interface ChatResponse {
  content: string;
  kind: ChatMessage["kind"];
  meta: ChatMessage["meta"];
  memories?: Memory[];
  referenced_tools?: string[];
  source?: { llm: "groq" | "fallback" | "rules"; memory: string; note?: string };
}

const CHAT_TIMEOUT_MS = 60_000;

/** Recent turns (with the tools each answer referenced) so follow-ups like "the second one" work. */
function historyFor(messages: ChatMessage[]) {
  return messages
    .filter((m) => m.id !== "m1" && !m.error)
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000), tools: m.tools }));
}

async function askBackend(message: string, history: ReturnType<typeof historyFor>): Promise<{ msg: ChatMessage; memories: Memory[] }> {
  const r = await apiFetch<ChatResponse>("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message, history }),
    signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
  });
  return {
    msg: {
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: r.kind, content: r.content, meta: r.meta,
      tools: r.referenced_tools ?? [],
      fallbackNote: r.source?.llm === "fallback" ? r.source.note ?? "Data-only answer" : undefined,
    },
    memories: r.memories ?? [],
  };
}

const greeting = (name: string): ChatMessage[] => [
  {
    id: "m1",
    role: "assistant",
    timestamp: nowTime(),
    kind: "text",
    content: `Hi${name ? " " + name.split(" ")[0] : ""} — I’m RE-KNEW, your intelligent subscription management agent. I can analyze subscriptions, spot waste, track renewals, and draft negotiation messages. I use your company’s subscription history and decisions as memory context, and I’ll always flag when something needs your approval.`,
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
  const { admin } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>(() => greeting(admin.name));
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Detect mobile (< 1024px) for responsive history panel behavior.
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const [recalled, setRecalled] = useState<Memory[]>([]);
  const memoryContext = useMemo(() => recalled.slice(0, 6).map((m) => ({
    label: m.timestamp ? `Memory · ${m.timestamp.slice(0, 10)}` : "Memory · undated",
    value: m.text,
  })), [recalled]);

  const send = (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isTyping) return;
    const history = historyFor(messages);
    const userMsg: ChatMessage = { id: makeId(), role: "user", timestamp: nowTime(), content };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setIsTyping(true);
    askBackend(content, history)
      .then(({ msg, memories }) => {
        setMessages((m) => [...m, msg]);
        setRecalled(memories);
      })
      .catch((err: Error) => {
        const timedOut = err.name === "TimeoutError" || err.name === "AbortError";
        setMessages((m) => [...m, {
          id: makeId(), role: "assistant", timestamp: nowTime(), kind: "text", error: true,
          content: timedOut ? "That took too long to answer. Please try again, or ask a narrower question." : err.message,
        }]);
      })
      .finally(() => setIsTyping(false));
  };

  const clearConversation = () => {
    setMessages([{
      id: makeId(), role: "assistant", timestamp: nowTime(), kind: "text",
      content: "Conversation cleared. How can I help you with your subscriptions?",
    }]);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF3EE] text-[#3D5A49] px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-[#C7D9CC]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#496B57]" /> RE-KNEW online
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF3EE] text-[#3D5A49] px-2.5 py-1 text-xs font-medium ring-1 ring-inset ring-[#C7D9CC]">
            <Brain size={12} /> Persistent memory enabled
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowHistory(v => !v)}>
            {showHistory ? "Hide history" : "Show history"}
          </Button>
          <Button variant="secondary" size="sm" onClick={clearConversation}><Trash2 size={14} /> Clear conversation</Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-0 lg:grid-cols-12">
        {/* History panel */}
        {/* Desktop (lg+): column beside chat, toggleable. Mobile: overlay drawer when open. */}
        <div className={cn(
          "card min-h-0 overflow-y-auto p-4 flex flex-col z-20",
          !showHistory && "hidden",
          showHistory && "lg:col-span-3 lg:static lg:z-auto lg:border-r lg:border-slate-200",
          showHistory && isMobile && "fixed inset-y-0 left-0 z-40 w-[280px] mt-0 rounded-none border-r border-slate-200 shadow-2xl"
        )}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">This session</h3>
            <button onClick={clearConversation} className="p-1.5 rounded-md text-slate-400 hover:text-[#496B57] hover:bg-[#EDF3EE]" title="New conversation">
              <Plus size={16} />
            </button>
          </div>
          <div className="space-y-1">
            {messages.filter((m) => m.role === "user").length === 0 && (
              <p className="text-xs text-slate-500 px-1">Questions you ask in this session appear here.</p>
            )}
            {messages.filter((m) => m.role === "user").slice(-8).reverse().map((m) => (
              <button key={m.id} onClick={() => setInput(m.content)} className="w-full text-left rounded-lg px-3 py-2 hover:bg-slate-50 border border-transparent transition-colors" title="Ask again">
                <p className="text-sm text-slate-800 truncate">{m.content}</p>
                <p className="text-xs text-slate-500 mt-0.5">{m.timestamp}</p>
              </button>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200">
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1.5"><Brain size={13} /> Memory context</h4>
            <div className="space-y-3">
              {memoryContext.length === 0 && (
                <p className="text-xs text-slate-500">Ask a question to see the history RE-KNEW recalls from memory.</p>
              )}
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

        {/* Mobile overlay backdrop for history drawer */}
        {showHistory && isMobile && (
          <div className="fixed inset-0 z-30 bg-black/20 backdrop-blur-sm" onClick={() => setShowHistory(false)} />
        )}

        {/* Chat area */}
        <div className="lg:col-span-9 card flex min-h-0 flex-col">
          {/* Messages */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {messages.map((m) => (
              <div key={m.id} className={cn("flex gap-3", m.role === "user" ? "justify-end" : "justify-start")}>
                {m.role === "assistant" && (
                  <div className="h-8 w-8 rounded-lg bg-[#496B57] text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Bot size={16} />
                  </div>
                )}
                <div className={cn("max-w-[92%] sm:max-w-[80%]", m.role === "user" ? "order-1" : "")}>
                  <div className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", m.role === "user" ? "bg-[#496B57] text-white rounded-br-md" : "bg-slate-50 border border-slate-200 text-slate-800 rounded-bl-md")}>
                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {/* Cards */}
                    {m.meta?.cards && (
                      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {m.meta.cards.map((c, i) => (
                          <div key={i} className="rounded-lg bg-white border border-slate-200 p-2.5">
                            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-medium">{c.label}</p>
                            <p className={cn("mt-1 text-base font-semibold", c.tone === "good" ? "text-[#496B57]" : c.tone === "warn" ? "text-[#C96F3A]" : c.tone === "bad" ? "text-rose-600" : "text-[#263B31]")}>{c.value}</p>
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
                            <ChevronRight size={14} className="mt-0.5 text-[#6A8C77] flex-shrink-0" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Actions */}
                    {m.meta?.actions && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {m.meta.actions.map((a, i) => (
                          <button key={i} type="button" data-testid="action-chip" onClick={() => send(a)} disabled={isTyping} className="inline-flex items-center rounded-md bg-white border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-[#496B57] hover:text-[#3D5A49] disabled:opacity-50 transition-colors">{a}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className={cn("mt-1 text-[10px] text-slate-400 flex items-center gap-1.5", m.role === "user" ? "justify-end" : "")}>
                    {m.role === "assistant" ? "RE-KNEW AI · " : "You · "}{m.timestamp}
                    {m.fallbackNote && (
                      <span title={m.fallbackNote} className="inline-flex items-center gap-1 rounded-full bg-[#FBE8D8] text-[#8A4A24] px-1.5 py-0.5 font-medium">
                        <Info size={10} /> Data-only answer
                      </span>
                    )}
                  </p>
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
                <div className="h-8 w-8 rounded-lg bg-[#496B57] text-white flex items-center justify-center flex-shrink-0"><Bot size={16} /></div>
                <div className="bg-slate-50 border border-slate-200 rounded-2xl rounded-bl-md px-4 py-3 inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '120ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '240ms' }} />
                </div>
              </div>
            )}
          </div>

          {/* Suggested prompts */}
          {messages.length <= 2 && (
            <div className="px-4 sm:px-6 pb-2">
              <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1.5"><Sparkles size={13} className="text-[#6A8C77]" /> Suggested prompts</p>
              <div className="flex flex-nowrap gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible">
                {suggestedPrompts.map((p) => (
                  <button key={p} onClick={() => send(p)} className="shrink-0 whitespace-nowrap text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors text-left">
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Composer */}
          <div className="shrink-0 border-t border-slate-200 p-4">
            <div className="flex items-end gap-2">
              <div className="flex-1 relative">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder="Ask about subscriptions, renewals, usage, or savings..."
                  rows={1}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#496B57]/20 focus:border-[#496B57] resize-none min-h-[40px] max-h-32"
                />
              </div>
              <button onClick={() => send()} disabled={isTyping || !input.trim()} className="h-10 w-10 flex items-center justify-center rounded-lg bg-[#496B57] text-white hover:bg-[#3D5A49] disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0">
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
