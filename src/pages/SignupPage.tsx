import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight, CheckCircle2 } from "lucide-react";
import { Logo } from "../components/Logo";
import { Button, Input } from "../components/ui";
import { useApp } from "../context/AppContext";

export default function SignupPage() {
  const { login, updateAdmin, updateCompany } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", company: "", email: "", password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.name.trim().length < 2) return setError("Please enter your full name.");
    if (form.company.trim().length < 2) return setError("Please enter your company name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError("Please enter a valid work email address.");
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    if (form.password !== form.confirm) return setError("Passwords do not match.");
    if (!agree) return setError("Please agree to the Terms and Privacy Policy to continue.");
    setLoading(true);
    setTimeout(() => {
      updateAdmin({ name: form.name.trim(), email: form.email.trim() });
      updateCompany({ name: form.company.trim() });
      login(form.email);
      navigate("/app/dashboard");
    }, 600);
  };

  const google = () => {
    setLoading(true);
    setTimeout(() => { login("alex.morgan@northwind.com"); navigate("/app/dashboard"); }, 500);
  };

  return (
    <div className="min-h-screen bg-[#f5f7fa] flex">
      <div className="hidden lg:flex lg:w-[44%] bg-[#111a2e] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-20 -right-20 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="absolute bottom-10 left-10 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />
        </div>
        <Logo light />
        <div className="relative max-w-md">
          <p className="text-[11px] font-semibold text-indigo-300 uppercase tracking-[0.2em] mb-5">Remember Better. Spend Smarter.</p>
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

            <button onClick={google} disabled={loading} className="mt-6 w-full inline-flex items-center justify-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60">
              <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC5E" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              Continue with Google
            </button>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs text-slate-400 uppercase tracking-wide">or sign up with email</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Full name</label>
                <Input value={form.name} onChange={set("name")} placeholder="Alex Morgan" autoComplete="name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Company name</label>
                <Input value={form.company} onChange={set("company")} placeholder="Northwind Technologies" autoComplete="organization" />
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
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                <span>I agree to the <span className="text-slate-900 font-medium">Terms of Service</span> and <span className="text-slate-900 font-medium">Privacy Policy</span>.</span>
              </label>

              {error && <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">{error}</div>}

              <Button type="submit" className="w-full py-2.5" disabled={loading}>
                {loading ? "Creating account..." : "Create account"} {!loading && <ArrowRight size={16} />}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              Already have an account?{" "}
              <Link to="/login" className="font-medium text-indigo-600 hover:text-indigo-700">Log in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

