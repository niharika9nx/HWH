import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Bot, User, Brain, ChevronRight, Info, Trash2, PanelRight, X, Plus } from "lucide-react";
import { Button, cn } from "../components/ui";
import { useApp } from "../context/AppContext";
import type { ChatMessage } from "../data/types";
import { apiFetch } from "../lib/api";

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

interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
}

const CHATS_STORAGE_KEY = "reknew.assistant.conversations.v1";

function loadStoredConversations(): Conversation[] | null {
  try {
    const raw = localStorage.getItem(CHATS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter(
      (c): c is Conversation => !!c && typeof c.id === "string" && Array.isArray(c.messages)
    );
    return valid.length ? valid : null;
  } catch {
    return null;
  }
}

export default function AssistantPage() {
  const { admin } = useApp();
  const firstName = admin.name ? admin.name.split(" ")[0] : "";

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const stored = loadStoredConversations();
    if (stored) return stored;
    return [{ id: makeId(), title: "New conversation", messages: greeting(admin.name), updatedAt: Date.now() }];
  });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recalled, setRecalled] = useState<Memory[]>([]);

  const active = conversations.find((c) => c.id === activeId) ?? conversations[0];
  const messages = active?.messages ?? [];

  // Persist chat history across reloads.
  useEffect(() => {
    try {
      localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(conversations));
    } catch {
      // storage unavailable (private mode / quota) — history just won't persist
    }
  }, [conversations]);

  const memoryContext = useMemo(() => recalled.slice(0, 6).map((m) => ({
    label: m.timestamp ? `Memory · ${m.timestamp.slice(0, 10)}` : "Memory · undated",
    value: m.text,
  })), [recalled]);

  const sortedConversations = useMemo(
    () => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations]
  );

  // True while only the initial greeting is present (empty state).
  const isEmptyState = messages.length <= 1;

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Keep the latest message in view (ChatGPT-style auto-scroll).
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, isTyping]);

  // Grow the composer with its content (1 row up to ~200px), like ChatGPT.
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [input, isEmptyState]);

  const patchConversation = (id: string, updater: (msgs: ChatMessage[]) => ChatMessage[]) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const next = updater(c.messages);
        const firstUser = next.find((m) => m.role === "user");
        return {
          ...c,
          messages: next,
          title: firstUser ? firstUser.content.slice(0, 60) : c.title,
          updatedAt: Date.now(),
        };
      })
    );
  };

  const send = (text?: string) => {
    const content = (text ?? input).trim();
    const convId = active?.id;
    if (!content || isTyping || !convId) return;
    const history = historyFor(messages);
    const userMsg: ChatMessage = { id: makeId(), role: "user", timestamp: nowTime(), content };
    patchConversation(convId, (m) => [...m, userMsg]);
    setInput("");
    setIsTyping(true);
    askBackend(content, history)
      .then(({ msg, memories }) => {
        patchConversation(convId, (m) => [...m, msg]);
        setRecalled(memories);
      })
      .catch((err: Error) => {
        const timedOut = err.name === "TimeoutError" || err.name === "AbortError";
        patchConversation(convId, (m) => [...m, {
          id: makeId(), role: "assistant", timestamp: nowTime(), kind: "text", error: true,
          content: timedOut ? "That took too long to answer. Please try again, or ask a narrower question." : err.message,
        }]);
      })
      .finally(() => setIsTyping(false));
  };

  const newConversation = () => {
    const conv: Conversation = {
      id: makeId(), title: "New conversation", messages: greeting(admin.name), updatedAt: Date.now(),
    };
    setConversations((prev) => [conv, ...prev]);
    setActiveId(conv.id);
    setInput("");
  };

  const selectConversation = (id: string) => {
    setActiveId(id);
    setInput("");
  };

  const deleteConversation = (id: string) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length) return next;
      return [{ id: makeId(), title: "New conversation", messages: greeting(admin.name), updatedAt: Date.now() }];
    });
    if (id === active?.id) setActiveId(null);
  };

  const renderMessageBubble = (m: ChatMessage) => (
    <div className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", m.role === "user" ? "bg-[#496B57] text-white rounded-br-md" : "bg-slate-50 border border-slate-200 text-slate-800 rounded-bl-md")}>
      <div className="whitespace-pre-wrap">{m.content}</div>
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
      {m.meta?.actions && (
        <div className="mt-3 flex flex-wrap gap-2">
          {m.meta.actions.map((a, i) => (
            <button key={i} type="button" data-testid="action-chip" onClick={() => send(a)} disabled={isTyping} className="inline-flex items-center rounded-md bg-white border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-[#496B57] hover:text-[#3D5A49] disabled:opacity-50 transition-colors">{a}</button>
          ))}
        </div>
      )}
      <p className={cn("mt-1 text-[10px] text-slate-400 flex items-center gap-1.5", m.role === "user" ? "justify-end" : "")}>
        {m.role === "assistant" ? "RE-KNEW AI · " : "You · "}{m.timestamp}
        {m.fallbackNote && (
          <span title={m.fallbackNote} className="inline-flex items-center gap-1 rounded-full bg-[#FBE8D8] text-[#8A4A24] px-1.5 py-0.5 font-medium">
            <Info size={10} /> Data-only answer
          </span>
        )}
      </p>
    </div>
  );

  const renderMessage = (m: ChatMessage) => (
    <div key={m.id} className={cn("flex gap-3", m.role === "user" ? "justify-end" : "justify-start")}>
      {m.role === "assistant" && (
        <div className="h-8 w-8 rounded-lg bg-[#496B57] text-white flex items-center justify-center flex-shrink-0 mt-0.5">
          <Bot size={16} />
        </div>
      )}
      <div className="max-w-[92%] sm:max-w-[80%]">{renderMessageBubble(m)}</div>
      {m.role === "user" && (
        <div className="h-8 w-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0 mt-0.5">
          <User size={16} />
        </div>
      )}
    </div>
  );

  const composer = (
    <div className="flex w-full items-end gap-2">
      <div className="relative flex-1">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Ask about subscriptions, renewals, usage, or savings..."
          rows={1}
          className={cn("w-full resize-none rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#496B57]/20 focus:border-[#496B57] min-h-[40px] max-h-[200px] overflow-y-auto", isEmptyState && !input.trim() && "rk-composer-glow")}
        />
      </div>
      <button onClick={() => send()} disabled={isTyping || !input.trim()} className="h-10 w-10 flex items-center justify-center rounded-lg bg-[#496B57] text-white hover:bg-[#3D5A49] disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0">
        <Send size={16} />
      </button>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-2">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={newConversation}><Trash2 size={14} /> New conversation</Button>
        </div>
        <button
          onClick={() => setHistoryOpen((v) => !v)}
          title={historyOpen ? "Hide chat history" : "Show chat history"}
          aria-label="Toggle chat history"
          aria-pressed={historyOpen}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-[#496B57] hover:text-[#496B57]"
        >
          <PanelRight size={16} />
        </button>
      </div>

      {isEmptyState ? (
        <div className="no-scrollbar relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <span aria-hidden="true" className="rk-orb" style={{ width: 340, height: 340, top: "10%", left: "6%", background: "rgba(169, 189, 169, 0.55)", ["--rk-duration" as string]: "11s" } as React.CSSProperties} />
          <span aria-hidden="true" className="rk-orb" style={{ width: 280, height: 280, bottom: "8%", right: "8%", background: "rgba(242, 154, 98, 0.32)", ["--rk-duration" as string]: "13s", ["--rk-delay" as string]: "1.2s" } as React.CSSProperties} />
          <div className="relative z-10 mx-auto w-full max-w-2xl px-4 pt-[13vh] text-center sm:px-6">
            <h1 className="mb-6 text-[28px] font-semibold tracking-tight text-slate-900 sm:text-[32px]">
              <span className="rk-assistant-rise inline-block">Hello</span>{" "}
              <span className="rk-assistant-rise inline-block text-[#496B57]" style={{ animationDelay: "140ms" }}>{firstName}</span>
            </h1>
            <div className="rk-assistant-rise" style={{ animationDelay: "260ms" }}>
              {composer}
            </div>
          </div>
          {/* Extended page length: empty space below so the page scrolls naturally */}
          <div aria-hidden="true" className="h-[65vh]" />
        </div>
      ) : (
        <>
          <div ref={scrollRef} className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:px-6">
              {messages.map(renderMessage)}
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
          </div>
          <div className="shrink-0">
            <div className="mx-auto w-full max-w-3xl px-4 pb-4 pt-2 sm:px-6">
              {composer}
            </div>
          </div>
        </>
      )}
      </div>

      {historyOpen && (
        <div className="fixed inset-0 z-30 bg-black/20 sm:hidden" onClick={() => setHistoryOpen(false)} />
      )}
      {historyOpen && (
        <aside className="fixed inset-y-0 right-0 z-40 flex w-[min(85vw,360px)] shrink-0 flex-col border-l border-[#DFE7DE] bg-white/95 shadow-2xl backdrop-blur-xl sm:static sm:z-auto sm:w-[360px] sm:shadow-none">
          <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-slate-200 px-4">
            <h3 className="text-sm font-semibold text-slate-900">Chat history</h3>
            <div className="flex items-center gap-1">
              <button onClick={newConversation} title="New conversation" aria-label="New conversation" className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#EDF3EE] hover:text-[#496B57]">
                <Plus size={16} />
              </button>
              <button onClick={() => setHistoryOpen(false)} title="Collapse history" aria-label="Collapse history" className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#EDF3EE] hover:text-[#496B57]">
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="space-y-1">
              {sortedConversations.map((c) => (
                <div
                  key={c.id}
                  className={cn(
                    "group relative rounded-lg border border-transparent",
                    c.id === active?.id ? "border-[#C7D9CC] bg-[#EDF3EE]" : "hover:bg-slate-50"
                  )}
                >
                  <button onClick={() => selectConversation(c.id)} className="w-full px-3 py-2 text-left">
                    <p className="truncate pr-6 text-sm text-slate-800">{c.title || "New conversation"}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {new Date(c.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      {" · "}
                      {c.messages.filter((m) => m.role === "user").length} messages
                    </p>
                  </button>
                  <button
                    onClick={() => deleteConversation(c.id)}
                    title="Delete conversation"
                    aria-label="Delete conversation"
                    className="absolute right-2 top-2 rounded-md p-1 text-slate-400 opacity-0 transition-opacity hover:bg-white hover:text-rose-600 group-hover:opacity-100"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-5 border-t border-slate-200 pt-4">
              <h4 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"><Brain size={13} /> Memory context</h4>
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
        </aside>
      )}
    </div>
  );
}
