import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { Logo } from "../components/Logo";
import { Button, Input } from "../components/ui";
import { useApp } from "../context/AppContext";

export default function LoginPage() {
  const { login } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState<{ email: string; password: string } | null>(null);
  useEffect(() => {
    apiFetch<{ demo_account: { email: string; password: string } | null }>("/api/auth/config")
      .then((c) => setDemo(c.demo_account)).catch(() => {});
  }, []);
  const [loading, setLoading] = useState(false);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setLoading(true);
    login(email.trim(), password)
      .then(() => navigate("/app/assistant"))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  return (
    <div className="min-h-screen bg-[#F3F6F1] flex">
      <div className="hidden lg:flex lg:w-1/2 bg-[#263B31] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-20 -right-20 h-80 w-80 rounded-full bg-[#EDF3EE]0/20 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />
        </div>
        <Logo light />
        <div className="relative max-w-md">
          <p className="text-[11px] font-semibold text-[#A9BDA9] uppercase tracking-[0.2em] mb-5">Remember Better. Spend Smarter.</p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">Intelligent subscription management for modern teams.</h1>
          <p className="mt-5 text-slate-300/90 leading-relaxed">
            Monitor spend, track usage, and act on AI recommendations backed by persistent memory.
          </p>
          <div className="mt-10 space-y-4">
            {["Real-time subscription visibility", "Usage-aware cost optimization", "Human-approved AI actions"].map(t => (
              <div key={t} className="flex items-center gap-3 text-slate-200">
                <span className="h-5 w-5 rounded-full bg-[#EDF3EE]0/25 text-[#A9BDA9] flex items-center justify-center text-[10px]">✓</span>
                <span className="text-sm">{t}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-slate-400">© 2026 RE-KNEW. All rights reserved.</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8"><Logo /></div>
          <div className="bg-white/80 backdrop-blur-xl border border-slate-200/70 rounded-[20px] shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-8 sm:p-9">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Welcome back</h2>
            <p className="mt-2 text-sm text-slate-500">Log in to your workspace.</p>

            {demo && (
              <div className="mt-6 rounded-lg border border-[#C7D9CC] bg-[#EDF3EE] px-3 py-2.5 text-sm text-[#3D5A49] flex items-center justify-between gap-3">
                <span>Testing account: <strong>{demo.email}</strong> / <strong>{demo.password}</strong></span>
                <button type="button" onClick={() => { setEmail(demo.email); setPassword(demo.password); setError(""); }} className="text-xs font-semibold underline whitespace-nowrap">Use it</button>
              </div>
            )}
            <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email address</label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">Password</label>
                  <span className="text-xs text-slate-500">Forgot it? Ask your workspace admin to reset it.</span>
                </div>
                <div className="relative">
                  <Input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" className="pr-10" />
                  <button type="button" onClick={() => setShow(s => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">{error}</div>}

              <Button type="submit" className="w-full py-2.5" disabled={loading}>
                {loading ? "Signing in..." : "Sign in"} {!loading && <ArrowRight size={16} />}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              Don&apos;t have an account?{" "}
              <Link to="/signup" className="font-medium text-[#496B57] hover:text-[#3D5A49]">Sign up</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}


