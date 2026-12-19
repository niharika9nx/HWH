import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, ShieldCheck, BarChart3, Brain, BellRing, Copy, TrendingDown, Bot,
  CheckCircle2, Menu, X, Sparkles, LineChart, Wallet
} from "lucide-react";
import { useState } from "react";
import { Logo } from "../components/Logo";
import { Button } from "../components/ui";
import { useApp } from "../context/AppContext";

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const { isAuthenticated, authChecked, refreshSession } = useApp();

  // Re-validate the session at click time (it may have expired while on
  // this page): live session -> dashboard, new/expired -> login.
  const goGetStarted = async () => {
    if (await refreshSession()) navigate("/app/assistant");
    else navigate("/login");
  };

  if (!authChecked) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F3F6F1] text-sm text-slate-500">Loading…</div>;
  }

  const navLink = (href: string, label: string) => (
    <a href={href} onClick={() => setMobileOpen(false)} className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">
      {label}
    </a>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F3F6F1] text-slate-900">
      {/* Nav */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <Link to="/" className="flex items-center">
              <Logo />
            </Link>
            <nav className="hidden lg:flex items-center gap-8">
              {navLink("#features", "Features")}
              {navLink("#how", "How It Works")}
              {navLink("#benefits", "Benefits")}
            </nav>
            <div className="hidden lg:flex items-center gap-3">
              {isAuthenticated ? (
                <Button onClick={() => void goGetStarted()}>Go to Dashboard <ArrowRight size={16} /></Button>
              ) : (
                <>
                  <Link to="/login" className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900">Login</Link>
                  <Button onClick={() => void goGetStarted()}>Get Started <ArrowRight size={16} /></Button>
                </>
              )}
            </div>
            <button className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg" onClick={() => setMobileOpen(v => !v)}>
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-4">
            <div className="flex flex-col gap-3">
              {navLink("#features", "Features")}
              {navLink("#how", "How It Works")}
              {navLink("#benefits", "Benefits")}
            </div>
            <div className="flex gap-3 pt-2">
              {isAuthenticated ? (
                <button onClick={() => { setMobileOpen(false); void goGetStarted(); }} className="flex-1 inline-flex justify-center rounded-lg bg-[#496B57] px-4 py-2.5 text-sm font-medium text-white">Go to Dashboard</button>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1 inline-flex justify-center rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700">Login</Link>
                  <button onClick={() => { setMobileOpen(false); void goGetStarted(); }} className="flex-1 inline-flex justify-center rounded-lg bg-[#496B57] px-4 py-2.5 text-sm font-medium text-white">Get Started</button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 via-white to-white">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div className="absolute -top-24 right-0 h-96 w-96 rounded-full bg-[#DFEAE2]/60 blur-3xl" />
          <div className="absolute top-40 -left-20 h-72 w-72 rounded-full bg-sky-100/60 blur-3xl" />
        </div>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-10 lg:pt-24 lg:pb-20">
          <div className="grid lg:grid-cols-2 gap-10 lg:gap-12 items-center">
            <div className="relative min-w-0">
              <div className="rk-enter inline-flex items-center gap-2 rounded-full border border-[#C7D9CC] bg-[#EDF3EE] px-3 py-1 text-xs font-medium text-[#3D5A49] mb-6" style={{ ["--rk-delay" as string]: "40ms" } as React.CSSProperties}>
                <Sparkles size={14} />
                Memory-powered subscription intelligence for modern teams
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-slate-900 leading-[1.08]">
                <span className="rk-enter inline-block" style={{ ["--rk-delay" as string]: "120ms" } as React.CSSProperties}>Meet</span>{" "}
                <span className="rk-enter inline-block text-[#496B57]" style={{ ["--rk-delay" as string]: "200ms" } as React.CSSProperties}>RE-KNEW</span>{" "}
                <span className="rk-enter inline-block" style={{ ["--rk-delay" as string]: "280ms" } as React.CSSProperties}>-</span>{" "}
                <span className="rk-enter inline-block" style={{ ["--rk-delay" as string]: "360ms" } as React.CSSProperties}>Your</span>{" "}
                <span className="rk-enter inline-block" style={{ ["--rk-delay" as string]: "440ms" } as React.CSSProperties}>Intelligent</span>{" "}
                <span className="rk-enter inline-block" style={{ ["--rk-delay" as string]: "520ms" } as React.CSSProperties}>Subscription</span>{" "}
                <span className="rk-enter inline-block" style={{ ["--rk-delay" as string]: "600ms" } as React.CSSProperties}>Management</span>{" "}
                <span className="rk-enter inline-block" style={{ ["--rk-delay" as string]: "680ms" } as React.CSSProperties}>Agent.</span>
              </h1>
              <p className="rk-enter mt-6 text-lg text-slate-600 leading-relaxed max-w-xl" style={{ ["--rk-delay" as string]: "760ms" } as React.CSSProperties}>
                Never lose track of a subscription decision again. RE-KNEW remembers your company's software history, analyses usage, identifies unnecessary expenses, and helps you make smarter subscription decisions.
              </p>
              <div className="rk-enter mt-8 flex flex-wrap items-center gap-4" style={{ ["--rk-delay" as string]: "880ms" } as React.CSSProperties}>
                <Button onClick={() => void goGetStarted()} className="px-6 py-3 text-base">
                  {isAuthenticated ? "Go to Dashboard" : "Get Started"} <ArrowRight size={18} />
                </Button>
                {!isAuthenticated && (
                  <Button variant="secondary" onClick={() => navigate("/login")} className="px-6 py-3 text-base">
                    Login
                  </Button>
                )}
              </div>
              <div className="rk-enter mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-500" style={{ ["--rk-delay" as string]: "1000ms" } as React.CSSProperties}>
                {["Persistent AI memory", "Usage-aware insights", "Admin-approved actions"].map((t) => (
                  <span key={t} className="inline-flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-[#496B57]" /> {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Dashboard preview mockup */}
            <div className="rk-enter relative min-w-0" style={{ ["--rk-delay" as string]: "350ms" } as React.CSSProperties}>
              <div className="rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-200/60 overflow-hidden">
                <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#F29A62]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
                  </div>
                  <div className="ml-3 flex-1 rounded-md bg-white border border-slate-200 px-3 py-1 text-[11px] text-slate-400">
                    Example workspace · Northwind demo dataset
                  </div>
                </div>
                <div className="p-4 sm:p-5 bg-[#F3F6F1]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: "Monthly Spend", value: "$53,379", color: "text-slate-900" },
                      { label: "Subscriptions", value: "29", color: "text-slate-900" },
                      { label: "Dormant Seats", value: "347", color: "text-[#C96F3A]" },
                      { label: "Savings / yr", value: "$148,394", color: "text-[#496B57]" },
                    ].map((k) => (
                      <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-3">
                        <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">{k.label}</p>
                        <p className={`mt-1.5 text-lg font-semibold ${k.color}`}>{k.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 grid sm:grid-cols-5 gap-4">
                    <div className="sm:col-span-3 bg-white rounded-xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-semibold text-slate-800">Seat utilization</p>
                        <span className="text-[10px] text-slate-400">Latest 3 months</span>
                      </div>
                      <div className="h-36 flex items-end gap-2">
                        {([["Okta", 90.5], ["Slack", 88.4], ["Zoom", 85.3], ["Notion", 41], ["Asana", 28.6], ["Webex", 31.3]] as const).map(([n, h]) => (
                          <div key={n} className="flex-1 h-full flex flex-col justify-end items-center gap-1">
                            <div className={`w-full rounded-t-md ${h >= 60 ? "bg-[#6A8C77]" : "bg-[#F29A62]"}`} style={{ height: `${h}%` }} title={`${n}: ${h}%`} />
                            <span className="text-[9px] text-slate-400">{n}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="sm:col-span-2 bg-white rounded-xl border border-slate-200 p-4">
                      <p className="text-xs font-semibold text-slate-800 mb-3">AI Insights</p>
                      <div className="space-y-2.5">
                        {[
                          { dot: "bg-[#F29A62]", text: "Okta priced $2/seat above list" },
                          { dot: "bg-rose-500", text: "Okta renewal in 27 days" },
                          { dot: "bg-[#496B57]", text: "5 overlapping tools to consolidate" },
                        ].map((ins, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <span className={`mt-1 h-1.5 w-1.5 rounded-full ${ins.dot} flex-shrink-0`} />
                            <p className="text-[11px] text-slate-600 leading-snug">{ins.text}</p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 rounded-lg bg-[#EDF3EE] border border-[#DFEAE2] px-3 py-2">
                        <p className="text-[10px] text-[#3D5A49] font-medium flex items-center gap-1.5"><Brain size={12} /> Memory-aware recommendation ready</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex w-fit max-w-full items-center gap-3 rounded-xl bg-white border border-slate-200 shadow-lg px-4 py-3">
                <div className="h-9 w-9 rounded-lg bg-[#EDF3EE] text-[#496B57] flex items-center justify-center"><TrendingDown size={18} /></div>
                <div>
                  <p className="text-xs text-slate-500">Savings identified</p>
                  <p className="text-sm font-semibold text-slate-900">$148,394 / year</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tools we analyze */}
      <section className="border-y border-slate-200 bg-slate-50/70 py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-center text-xs font-semibold tracking-widest text-slate-400 uppercase mb-5">Analyzes the tools you already pay for</p>
          <div className="flex flex-wrap justify-center items-center gap-x-10 gap-y-4 text-slate-400 font-semibold tracking-tight">
            {["Slack", "Salesforce", "GitHub", "Figma", "Notion", "HubSpot", "Zoom"].map(n => (
              <span key={n} className="text-sm sm:text-base">{n}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center">
            <p className="text-sm font-semibold text-[#496B57] mb-3">Features</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">Everything you need to control SaaS spend</h2>
            <p className="mt-4 text-lg text-slate-600">One intelligent platform to monitor subscriptions, understand usage, and act with confidence.</p>
          </div>
          <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[
              { icon: BarChart3, title: "Intelligent Subscription Monitoring", desc: "Track every subscription, cost, license, and renewal in one unified view." },
              { icon: Brain, title: "Persistent AI Memory", desc: "The agent remembers past negotiations, decisions, and context to give better advice." },
              { icon: LineChart, title: "Software Usage Analytics", desc: "See active users, utilization trends, and underused tools across departments." },
              { icon: BellRing, title: "Renewal Deadline Tracking", desc: "Never miss a renewal or cancellation window with proactive alerts and calendar views." },
              { icon: Copy, title: "Duplicate Tool Detection", desc: "Spot overlapping software and consolidate your stack to reduce waste." },
              { icon: TrendingDown, title: "Cost Optimization", desc: "Identify unused licenses and savings opportunities backed by real usage data." },
              { icon: Bot, title: "AI-Powered Vendor Negotiation Assistance", desc: "Draft negotiation emails and counter-offers using your historical pricing context." },
              { icon: ShieldCheck, title: "Admin-Approved Actions", desc: "Recommendations stay transparent and safe. Nothing changes without your approval." },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="group rounded-2xl border border-slate-200 bg-white p-6 hover:shadow-lg hover:shadow-slate-200/50 hover:-translate-y-0.5 transition-all">
                  <div className="h-11 w-11 rounded-xl bg-[#EDF3EE] text-[#496B57] flex items-center justify-center mb-4 group-hover:bg-[#496B57] group-hover:text-white transition-colors">
                    <Icon size={22} />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="py-20 lg:py-24 bg-slate-50 border-y border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center">
            <p className="text-sm font-semibold text-[#496B57] mb-3">How it works</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">From subscription chaos to clear decisions</h2>
            <p className="mt-4 text-lg text-slate-600">Get up and running in minutes and let the AI do the heavy lifting.</p>
          </div>
          <div className="mt-14 grid md:grid-cols-3 gap-8">
            {[
              { step: "01", icon: Wallet, title: "Connect your subscriptions", desc: "Register your company's software tools, plans, costs, licenses, and renewal dates in one place." },
              { step: "02", icon: Brain, title: "AI analyses usage and history", desc: "The agent reviews spend, utilization, and historical context to surface what matters most." },
              { step: "03", icon: Sparkles, title: "Act on intelligent recommendations", desc: "Receive clear, evidence-backed recommendations and decide what to keep, renegotiate, or review." },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="relative bg-white rounded-2xl border border-slate-200 p-8">
                  <div className="flex items-center gap-4 mb-5">
                    <div className="h-12 w-12 rounded-xl bg-[#496B57] text-white flex items-center justify-center shadow-sm">
                      <Icon size={22} />
                    </div>
                    <span className="text-sm font-bold text-[#496B57] tracking-wider">STEP {s.step}</span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900">{s.title}</h3>
                  <p className="mt-3 text-slate-600 leading-relaxed">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section id="benefits" className="py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <p className="text-sm font-semibold text-[#496B57] mb-3">Why RE-KNEW</p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">Make every subscription decision defensible</h2>
              <p className="mt-4 text-lg text-slate-600 leading-relaxed">
                Stop guessing which tools are worth keeping. RE-KNEW combines real usage data with persistent memory so your team can cut waste without losing what works.
              </p>
              <div className="mt-8 space-y-5">
                {[
                  { title: "Remember what matters", desc: "Keep negotiation history, past discounts, and decision context in one place." },
                  { title: "See the full picture", desc: "Understand cost, usage, and overlap across every department and tool." },
                  { title: "Optimize with confidence", desc: "Get evidence-backed recommendations and keep humans in control of every action." },
                ].map((b) => (
                  <div key={b.title} className="flex gap-4">
                    <div className="mt-0.5 h-6 w-6 rounded-full bg-emerald-100 text-[#496B57] flex items-center justify-center flex-shrink-0">
                      <CheckCircle2 size={14} />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{b.title}</p>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed">{b.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-slate-900 rounded-2xl p-8 text-white shadow-xl">
              <p className="text-sm font-medium text-[#A9BDA9] mb-2">Sample AI insight</p>
              <h3 className="text-xl font-semibold mb-6">"How much can we save this quarter?"</h3>
              <div className="space-y-4">
                {[
                  { label: "Unused Zoom licenses (59 seats)", value: "$14,160/yr", tone: "text-[#F29A62]" },
                  { label: "Notion right-sizing (72 seats)", value: "$8,640/yr", tone: "text-[#F29A62]" },
                  { label: "Dropbox review (redundant storage)", value: "$18,000/yr", tone: "text-[#F29A62]" },
                  { label: "Grammarly low adoption", value: "$7,200/yr", tone: "text-[#F29A62]" },
                ].map((r) => (
                  <div key={r.label} className="flex items-center justify-between gap-4 py-3 border-b border-slate-700/70 last:border-0">
                    <span className="text-sm text-slate-300">{r.label}</span>
                    <span className={`text-sm font-semibold ${r.tone}`}>{r.value}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 rounded-xl bg-[#496B57]/10 border border-emerald-500/30 p-4 flex items-center justify-between">
                <span className="text-sm text-emerald-100">Total identified opportunity</span>
                <span className="text-xl font-bold text-emerald-300">$68,028/yr</span>
              </div>
              <p className="mt-4 text-xs text-slate-400 flex items-center gap-2"><Brain size={14} className="text-[#A9BDA9]" /> Based on usage data + historical subscription memory. Actions require admin approval.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-[#496B57] px-8 py-12 md:px-12 md:py-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Ready to take control of your subscriptions?</h2>
              <p className="mt-3 text-[#C7D9CC] text-lg max-w-2xl">Bring clarity to your software stack with an AI agent that remembers, analyses, and helps you optimize.</p>
            </div>
            <div className="flex gap-3 flex-shrink-0">
              <button onClick={() => void goGetStarted()} className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#3D5A49] hover:bg-[#EDF3EE] transition-colors">
                {isAuthenticated ? "Go to Dashboard" : "Get Started"} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <Logo />
              <p className="mt-3 text-sm text-slate-500 max-w-sm">RE-KNEW is an intelligent, memory-powered subscription management AI agent for modern enterprises.</p>
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-slate-600">
              <a href="#features" className="hover:text-slate-900">Features</a>
              <a href="#how" className="hover:text-slate-900">How It Works</a>
              <a href="#benefits" className="hover:text-slate-900">Benefits</a>
              {isAuthenticated ? (
                <Link to="/app/dashboard" className="hover:text-slate-900">Dashboard</Link>
              ) : (
                <Link to="/login" className="hover:text-slate-900">Login</Link>
              )}
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>© 2026 RE-KNEW. All rights reserved.</span>
            <span>Remember Better. Spend Smarter.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

