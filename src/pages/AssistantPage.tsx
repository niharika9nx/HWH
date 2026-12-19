import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Send, Bot, User, Brain, ChevronRight, Info, Trash2, PanelRight, X, Plus, SquarePen } from "lucide-react";
import { cn } from "../components/ui";
import { useApp } from "../context/AppContext";
import type { ChatMessage } from "../data/types";
import { apiFetch } from "../lib/api";

function makeId() { return Math.random().toString(36).slice(2, 10); }

/** Messages store an ISO time; older saved chats may hold a bare "3:45 PM". */
function formatStamp(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString()
    ? time
    : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
}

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
const MAX_CONVERSATIONS = 30;
const MAX_MESSAGES = 100;

/** Last 8 turns for the agent. A failed question is dropped together with its error reply. */
function historyFor(messages: ChatMessage[]) {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (m.error) { if (out[out.length - 1]?.role === "user") out.pop(); continue; }
    out.push(m);
  }
  return out.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 2000), tools: m.tools }));
}

async function askBackend(message: string, history: ReturnType<typeof historyFor>): Promise<{ msg: ChatMessage; memories: Memory[] }> {
  const r = await apiFetch<ChatResponse>("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message, history }),
    signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
  });
  return {
    msg: {
      id: makeId(), role: "assistant", timestamp: new Date().toISOString(), kind: r.kind, content: r.content, meta: r.meta,
      tools: r.referenced_tools ?? [],
      fallbackNote: r.source?.llm === "fallback" ? r.source.note ?? "Data-only answer" : undefined,
    },
    memories: r.memories ?? [],
  };
}

const STARTERS = [
  "Which renewals are coming up in the next 30 days?",
  "Where are we wasting money on unused seats?",
  "Draft a negotiation email for our Okta renewal.",
];

/** Minimal formatting for model text: **bold**, "- " / "1. " lists, "#" headings shown as bold lines. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4
      ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
      : <Fragment key={i}>{part}</Fragment>);
}

function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => { if (para.length) blocks.push(<p key={blocks.length} className="whitespace-pre-wrap">{inline(para.join("\n"))}</p>); para = []; };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it)}</li>);
    blocks.push(list.ordered
      ? <ol key={blocks.length} className="list-decimal space-y-1 pl-5">{items}</ol>
      : <ul key={blocks.length} className="list-disc space-y-1 pl-5">{items}</ul>);
    list = null;
  };
  for (const line of text.split("\n")) {
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const num = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    if (bullet || num) {
      flushPara();
      const ordered = !!num && !bullet;
      if (!list || list.ordered !== ordered) { flushList(); list = { ordered, items: [] }; }
      list.items.push((bullet ?? num)![1]);
    } else if (heading) {
      flushPara(); flushList();
      blocks.push(<p key={blocks.length} className="font-semibold">{inline(heading[1])}</p>);
    } else if (!line.trim()) {
      flushPara(); flushList();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara(); flushList();
  return <div className="space-y-2.5">{blocks}</div>;
}

interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  /** Memories recalled for this conversation's latest answer. */
  memories?: Memory[];
  updatedAt: number;
}

const LEGACY_STORAGE_KEY = "reknew.assistant.conversations.v1";
const storageKey = (email: string) => `reknew.assistant.v2:${email.trim().toLowerCase()}`;

const newConv = (): Conversation => ({ id: makeId(), title: "New conversation", messages: [], updatedAt: Date.now() });

function loadStoredConversations(key: string): Conversation[] | null {
  try {
    // The v1 key was shared by every account on this browser; drop it rather than show it to the wrong user.
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed
      .filter((c): c is Conversation => !!c && typeof c.id === "string" && Array.isArray(c.messages))
      .map((c) => ({ ...c, messages: c.messages.filter((m) => m.id !== "m1") }));
    return valid.length ? valid : null;
  } catch {
    return null;
  }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function AssistantPage() {
  const { admin } = useApp();
  const firstName = admin.name ? admin.name.split(" ")[0] : "";
  const key = storageKey(admin.email || "anonymous");

  const [conversations, setConversations] = useState<Conversation[]>(() => loadStoredConversations(key) ?? [newConv()]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  /** Conversation waiting for an answer (one request at a time). */
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const sortedConversations = useMemo(
    () => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations]
  );
  const active = conversations.find((c) => c.id === activeId) ?? sortedConversations[0];
  const messages = active?.messages ?? [];
  const isTyping = pendingId !== null && pendingId === active?.id;
  const busy = pendingId !== null;

  // Persist chat history per account (capped).
  useEffect(() => {
    try {
      const capped = [...conversations]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_CONVERSATIONS)
        .map((c) => ({ ...c, messages: c.messages.slice(-MAX_MESSAGES) }));
      localStorage.setItem(key, JSON.stringify(capped));
    } catch {
      // storage unavailable (private mode / quota) — history just won't persist
    }
  }, [conversations, key]);

  const memoryContext = useMemo(() => (active?.memories ?? []).slice(0, 6).map((m) => ({
    label: m.timestamp ? `Memory · ${m.timestamp.slice(0, 10)}` : "Memory · undated",
    value: m.text,
  })), [active]);

  const isEmptyState = messages.length === 0;

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Keep the latest message in view; jump (no animation) when switching conversations.
  const lastActive = useRef<string | undefined>(undefined);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const switched = lastActive.current !== active?.id;
    lastActive.current = active?.id;
    el.scrollTo({ top: el.scrollHeight, behavior: switched ? "auto" : "smooth" });
  }, [messages, isTyping, active?.id]);

  // Grow the composer with its content, up to ~200px.
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [input, isEmptyState]);

  const patchConversation = (id: string, updater: (c: Conversation) => Partial<Conversation>) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...updater(c) };
        const firstUser = next.messages.find((m) => m.role === "user");
        return { ...next, title: firstUser ? firstUser.content.slice(0, 60) : c.title, updatedAt: Date.now() };
      })
    );
  };

  const send = (text?: string) => {
    const content = (text ?? input).trim();
    const convId = active?.id;
    if (!content || busy || !convId) return;
    const history = historyFor(messages);
    const userMsg: ChatMessage = { id: makeId(), role: "user", timestamp: new Date().toISOString(), content };
    patchConversation(convId, (c) => ({ messages: [...c.messages, userMsg] }));
    setActiveId(convId);
    setInput("");
    setPendingId(convId);
    askBackend(content, history)
      .then(({ msg, memories }) => patchConversation(convId, (c) => ({ messages: [...c.messages, msg], memories })))
      .catch((err: Error) => {
        const timedOut = err.name === "TimeoutError" || err.name === "AbortError";
        patchConversation(convId, (c) => ({
          messages: [...c.messages, {
            id: makeId(), role: "assistant", timestamp: new Date().toISOString(), kind: "text", error: true,
            content: timedOut ? "That took too long to answer. Please try again, or ask a narrower question." : err.message,
          }],
        }));
      })
      .finally(() => setPendingId(null));
  };

  const newConversation = () => {
    // Reuse an empty conversation instead of piling up blank ones.
    const empty = conversations.find((c) => c.messages.length === 0);
    if (empty) {
      setActiveId(empty.id);
    } else {
      const conv = newConv();
      setConversations((prev) => [conv, ...prev]);
      setActiveId(conv.id);
    }
    setInput("");
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const selectConversation = (id: string) => {
    setActiveId(id);
    setInput("");
  };

  const deleteConversation = (c: Conversation) => {
    if (c.messages.length && !window.confirm(`Delete "${c.title}"?`)) return;
    setConversations((prev) => {
      const next = prev.filter((x) => x.id !== c.id);
      return next.length ? next : [newConv()];
    });
    if (c.id === active?.id) setActiveId(null);
  };

  const renderMessageBubble = (m: ChatMessage) => (
    <div className={cn(
      "rounded-2xl px-5 py-3.5 text-[15px] leading-7",
      m.role === "user"
        ? "bg-[#496B57] text-white rounded-br-md"
        : m.error
          ? "bg-rose-50 border border-rose-200 text-rose-800 rounded-bl-md"
          : "bg-white border border-slate-200 text-slate-800 rounded-bl-md shadow-sm"
    )}>
      {m.role === "user" ? <div className="whitespace-pre-wrap">{m.content}</div> : <RichText text={m.content} />}
      {m.meta?.cards && (
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {m.meta.cards.map((c, i) => (
            <div key={i} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 font-medium">{c.label}</p>
              <p className={cn("mt-1 text-lg font-semibold", c.tone === "good" ? "text-[#496B57]" : c.tone === "warn" ? "text-[#C96F3A]" : c.tone === "bad" ? "text-rose-600" : "text-[#263B31]")}>{c.value}</p>
            </div>
          ))}
        </div>
      )}
      {m.meta?.table && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-[13px] min-w-[520px]">
            <thead className="bg-slate-50">
              <tr>
                {m.meta.table.headers.map((h, i) => <th key={i} className="whitespace-nowrap px-3 py-2 text-left font-semibold text-slate-600 border-b border-slate-200">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {m.meta.table.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => <td key={ci} className="whitespace-nowrap px-3 py-2 text-slate-700 align-top">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {m.meta?.bullets && m.meta.bullets.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {m.meta.bullets.map((b, i) => (
            <li key={i} className="flex gap-2 text-slate-700">
              <ChevronRight size={16} className="mt-1.5 text-[#6A8C77] flex-shrink-0" />
              <span>{inline(b)}</span>
            </li>
          ))}
        </ul>
      )}
      {m.meta?.actions && m.meta.actions.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {m.meta.actions.map((a, i) => (
            <button key={i} type="button" data-testid="action-chip" onClick={() => send(a)} disabled={busy} className="inline-flex items-center rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-[13px] text-slate-600 hover:border-[#496B57] hover:text-[#3D5A49] disabled:opacity-50 transition-colors">{a}</button>
          ))}
        </div>
      )}
      <p className={cn("mt-2 text-[11px] flex items-center gap-1.5", m.role === "user" ? "justify-end text-white/75" : "text-slate-400")}>
        {m.role === "assistant" ? "RE-KNEW AI · " : "You · "}{formatStamp(m.timestamp)}
        {m.fallbackNote && (
          <span title={m.fallbackNote} className="inline-flex items-center gap-1 rounded-full bg-[#FBE8D8] text-[#8A4A24] px-1.5 py-0.5 font-medium">
            <Info size={10} /> Data-only answer
          </span>
        )}
      </p>
    </div>
  );

  const avatar = (role: ChatMessage["role"]) => (
    <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5", role === "assistant" ? "bg-[#496B57] text-white" : "bg-slate-200 text-slate-700")}>
      {role === "assistant" ? <Bot size={18} /> : <User size={18} />}
    </div>
  );

  const renderMessage = (m: ChatMessage) => (
    <div key={m.id} className={cn("flex gap-3", m.role === "user" ? "justify-end" : "justify-start")}>
      {m.role === "assistant" && avatar("assistant")}
      <div className={cn("min-w-0", m.role === "user" ? "max-w-[85%] sm:max-w-[75%]" : "max-w-[calc(100%-3rem)]")}>{renderMessageBubble(m)}</div>
      {m.role === "user" && avatar("user")}
    </div>
  );

  const composer = (
    <div className="flex w-full items-end gap-2.5">
      <textarea
        ref={textareaRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
        }}
        placeholder="Ask about subscriptions, renewals, usage, or savings..."
        rows={1}
        aria-label="Message RE-KNEW"
        className={cn("min-h-[56px] max-h-[200px] flex-1 resize-none overflow-y-auto rounded-2xl border border-slate-200 bg-white px-4 py-[15px] text-[15px] leading-6 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-[#496B57] focus:outline-none focus:ring-2 focus:ring-[#496B57]/20", isEmptyState && !input.trim() && "rk-composer-glow")}
      />
      <button onClick={() => send()} disabled={busy || !input.trim()} aria-label="Send message" className="h-14 w-14 flex flex-shrink-0 items-center justify-center rounded-2xl bg-[#496B57] text-white hover:bg-[#3D5A49] disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
        <Send size={18} />
      </button>
    </div>
  );

  const floatingBtn = "flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white/85 px-3 text-sm font-medium text-slate-600 shadow-sm backdrop-blur transition-colors hover:border-[#496B57] hover:text-[#496B57]";

  return (
    <div className="flex h-full min-h-0 flex-1">
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Floating controls — no header bar */}
        <button onClick={newConversation} title="New chat" className={cn(floatingBtn, "absolute left-0 top-0 z-20")}>
          <SquarePen size={16} /> <span className="hidden sm:inline">New chat</span>
        </button>
        {!historyOpen && (
          <button
            onClick={() => setHistoryOpen(true)}
            title="Show chat history"
            aria-label="Show chat history"
            className={cn(floatingBtn, "absolute right-0 top-0 z-20 w-10 justify-center px-0")}
          >
            <PanelRight size={16} />
          </button>
        )}

        {isEmptyState ? (
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
            <span aria-hidden="true" className="rk-orb" style={{ width: 340, height: 340, top: "8%", left: "6%", background: "rgba(169, 189, 169, 0.55)", ["--rk-duration" as string]: "11s" } as React.CSSProperties} />
            <span aria-hidden="true" className="rk-orb" style={{ width: 280, height: 280, bottom: "8%", right: "8%", background: "rgba(242, 154, 98, 0.32)", ["--rk-duration" as string]: "13s", ["--rk-delay" as string]: "1.2s" } as React.CSSProperties} />
            <div className="relative z-10 w-full max-w-3xl px-2 pb-[6vh] text-center sm:px-4">
              <h1 className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
                <span className="rk-assistant-rise inline-block">Hello</span>
                {firstName && <> <span className="rk-assistant-rise inline-block text-[#496B57]" style={{ animationDelay: "140ms" }}>{firstName}</span></>}
              </h1>
              <p className="rk-assistant-rise mx-auto mt-4 max-w-xl text-base leading-7 text-slate-500 sm:text-lg" style={{ animationDelay: "200ms" }}>
                Ask about spend, usage, renewals or savings. I use your subscription data and past decisions, and I never change a subscription without your approval.
              </p>
              <div className="rk-assistant-rise mt-8 text-left" style={{ animationDelay: "260ms" }}>
                {composer}
              </div>
              <div className="rk-assistant-rise mt-4 flex flex-wrap justify-center gap-2" style={{ animationDelay: "320ms" }}>
                {STARTERS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} disabled={busy} className="rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2 text-sm text-slate-600 transition-colors hover:border-[#496B57] hover:text-[#3D5A49] disabled:opacity-50">{s}</button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div ref={scrollRef} className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-3xl space-y-6 px-2 pb-6 pt-14 sm:px-4">
                {messages.map(renderMessage)}
                {isTyping && (
                  <div className="flex gap-3">
                    {avatar("assistant")}
                    <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-md px-5 py-4 inline-flex items-center gap-1.5 shadow-sm">
                      <span className="h-2 w-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="h-2 w-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "120ms" }} />
                      <span className="h-2 w-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "240ms" }} />
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="shrink-0">
              <div className="mx-auto w-full max-w-3xl px-2 pt-2 sm:px-4">
                {composer}
                {busy && !isTyping && <p className="mt-2 text-xs text-slate-500">Another conversation is still waiting for an answer…</p>}
              </div>
            </div>
          </>
        )}
      </div>

      {historyOpen && (
        <div className="fixed inset-0 z-30 bg-black/20 sm:hidden" onClick={() => setHistoryOpen(false)} />
      )}
      {historyOpen && (
        <aside className="fixed inset-y-0 right-0 z-40 flex w-[min(85vw,360px)] shrink-0 flex-col border-l border-[#DFE7DE] bg-white/95 shadow-2xl backdrop-blur-xl sm:static sm:z-auto sm:ml-4 sm:w-[340px] sm:rounded-2xl sm:border sm:shadow-none">
          <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-slate-200 px-4">
            <h3 className="text-sm font-semibold text-slate-900">Chat history</h3>
            <div className="flex items-center gap-1">
              <button onClick={newConversation} title="New chat" aria-label="New chat" className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#EDF3EE] hover:text-[#496B57]">
                <Plus size={16} />
              </button>
              <button onClick={() => setHistoryOpen(false)} title="Hide history" aria-label="Hide chat history" className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#EDF3EE] hover:text-[#496B57]">
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="space-y-1">
              {sortedConversations.map((c) => {
                const questions = c.messages.filter((m) => m.role === "user").length;
                return (
                  <div
                    key={c.id}
                    className={cn(
                      "group relative rounded-lg border border-transparent",
                      c.id === active?.id ? "border-[#C7D9CC] bg-[#EDF3EE]" : "hover:bg-slate-50"
                    )}
                  >
                    <button onClick={() => selectConversation(c.id)} className="w-full px-3 py-2 text-left">
                      <p className="truncate pr-7 text-sm text-slate-800">{c.title || "New conversation"}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {new Date(c.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        {" · "}
                        {questions ? plural(questions, "question") : "Empty"}
                        {pendingId === c.id && " · answering…"}
                      </p>
                    </button>
                    <button
                      onClick={() => deleteConversation(c)}
                      title="Delete conversation"
                      aria-label={`Delete conversation ${c.title}`}
                      className="absolute right-2 top-2 rounded-md p-1 text-slate-400 transition-opacity hover:bg-white hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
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
