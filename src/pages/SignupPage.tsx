import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight, CheckCircle2 } from "lucide-react";
import { Logo } from "../components/Logo";
import { Button, Input } from "../components/ui";
import { useApp } from "../context/AppContext";

export default function SignupPage() {
  const { signup } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", title: "", email: "", password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [signupOpen, setSignupOpen] = useState(true);
  useEffect(() => {
    apiFetch<{ signup_open: boolean }>("/api/auth/config").then((c) => setSignupOpen(c.signup_open)).catch(() => {});
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.name.trim().length < 2) return setError("Please enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError("Please enter a valid work email address.");
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    if (form.password !== form.confirm) return setError("Passwords do not match.");
    if (!agree) return setError("Please agree to the Terms and Privacy Policy to continue.");
    setLoading(true);
    signup({ name: form.name.trim(), email: form.email.trim(), password: form.password, title: form.title.trim() })
      .then(() => navigate("/app/assistant"))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  return (
    <div className="min-h-screen bg-[#F3F6F1] flex">
      <div className="hidden lg:flex lg:w-[44%] bg-[#263B31] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-20 -right-20 h-80 w-80 rounded-full bg-[#EDF3EE]0/20 blur-3xl" />
          <div className="absolute bottom-10 left-10 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />
        </div>
        <Logo light />
        <div className="relative max-w-md">
          <p className="text-[11px] font-semibold text-[#A9BDA9] uppercase tracking-[0.2em] mb-5">Remember Better. Spend Smarter.</p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">Bring clarity to your software stack.</h1>
          <p className="mt-5 text-slate-300 leading-relaxed">
            Join teams using RE-KNEW to track subscriptions, reduce waste, and make confident renewal decisions.
          </p>
          <div className="mt-10 space-y-4">
            {[
              "Centralize every software subscription",
              "Detect unused licenses and overlapping tools",
              "Get AI recommendations backed by memory",
              "Keep humans in control of every action",
            ].map(t => (
              <div key={t} className="flex items-start gap-3 text-slate-200">
                <CheckCircle2 size={18} className="text-emerald-400 mt-0.5 flex-shrink-0" />
                <span className="text-sm leading-relaxed">{t}</span>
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
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Create your account</h2>
            <p className="mt-2 text-sm text-slate-500">Start managing subscriptions smarter with RE-KNEW.</p>

            {!signupOpen && (
              <div role="alert" className="mt-6 rounded-lg bg-[#FBE8D8] border border-[#F6D3BC] px-3 py-2 text-sm text-[#8A4A24]">
                Registration is closed for this workspace. Ask your admin for an account, or <Link to="/login" className="font-medium underline">log in</Link>.
              </div>
            )}
            <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Full name</label>
                <Input value={form.name} onChange={set("name")} placeholder="Your full name" autoComplete="name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Job title <span className="text-slate-400 font-normal">(optional)</span></label>
                <Input value={form.title} onChange={set("title")} placeholder="IT & Operations Administrator" autoComplete="organization-title" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Work email</label>
                <Input type="email" value={form.email} onChange={set("email")} placeholder="you@company.com" autoComplete="email" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <Input type={show ? "text" : "password"} value={form.password} onChange={set("password")} placeholder="Create a password" autoComplete="new-password" className="pr-10" />
                  <button type="button" onClick={() => setShow(s => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">Must be at least 8 characters.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Confirm password</label>
                <Input type={show ? "text" : "password"} value={form.confirm} onChange={set("confirm")} placeholder="Confirm your password" autoComplete="new-password" />
              </div>

              <label className="flex items-start gap-3 text-sm text-slate-600 cursor-pointer">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 text-[#496B57] focus:ring-[#496B57]" />
                <span>I agree to the <span className="text-slate-900 font-medium">Terms of Service</span> and <span className="text-slate-900 font-medium">Privacy Policy</span>.</span>
              </label>

              {error && <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">{error}</div>}

              <Button type="submit" className="w-full py-2.5" disabled={loading || !signupOpen}>
                {loading ? "Creating account..." : "Create account"} {!loading && <ArrowRight size={16} />}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              Already have an account?{" "}
              <Link to="/login" className="font-medium text-[#496B57] hover:text-[#3D5A49]">Log in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

