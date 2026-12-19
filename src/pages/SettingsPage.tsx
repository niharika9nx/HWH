import { useState } from "react";
import { Shield, Database, Activity, User, Save, CheckCircle2, KeyRound } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Button, Input, cn } from "../components/ui";
import { useApi } from "../lib/api";

interface Health { ok: boolean; db: string; as_of: string; groqConfigured: boolean; hindsightConfigured: boolean }

export default function SettingsPage() {
  const { admin, company, updateAdmin } = useApp();
  const health = useApi<Health>("/health");
  const [name, setName] = useState(admin.name);
  const [email, setEmail] = useState(admin.email);
  const [title, setTitle] = useState(admin.title);
  const [phone, setPhone] = useState(admin.phone);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [toast, setToast] = useState("");
  const [profileError, setProfileError] = useState("");
  const [pwError, setPwError] = useState("");
  const [busy, setBusy] = useState(false);

  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2500); };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");
    if (name.trim().length < 2) return setProfileError("Name is required.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setProfileError("Enter a valid email.");
    setBusy(true);
    try {
      await updateAdmin({ name: name.trim(), email: email.trim(), title: title.trim(), phone: phone.trim() });
      flash("Profile saved.");
    } catch (err) { setProfileError((err as Error).message); } finally { setBusy(false); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    if (!pw.current) return setPwError("Enter your current password.");
    if (pw.next.length < 8) return setPwError("New password must be at least 8 characters.");
    if (pw.next !== pw.confirm) return setPwError("New passwords do not match.");
    setBusy(true);
    try {
      await updateAdmin({ current_password: pw.current, new_password: pw.next });
      setPw({ current: "", next: "", confirm: "" });
      flash("Password changed.");
    } catch (err) { setPwError((err as Error).message); } finally { setBusy(false); }
  };

  const h = health.data;
  const services = [
    { name: "Usage dataset", desc: "SQLite system of record for every figure in the app.", ok: h?.db === "connected", detail: h ? (h.db === "connected" ? `Connected · data as of ${h.as_of}` : "Missing") : "" },
    { name: "Groq LLM", desc: "Writes assistant answers from engine facts; never the source of numbers.", ok: !!h?.groqConfigured, detail: h ? (h.groqConfigured ? "Configured" : "Not configured — assistant uses data-only answers") : "" },
    { name: "Hindsight memory", desc: "Long-term company history: negotiations, decisions, migrations.", ok: !!h?.hindsightConfigured, detail: h ? (h.hindsightConfigured ? "Configured" : "Not configured — no recalled history") : "" },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      {toast && (
        <div role="status" className="fixed top-20 right-6 z-50 card px-4 py-3 text-sm text-emerald-800 shadow-lg border-[#C7D9CC] bg-[#EDF3EE] flex items-center gap-2 animate-fade-in">
          <CheckCircle2 size={16} className="text-[#496B57]" /> {toast}
        </div>
      )}

      <Section icon={User} title="Account settings" subtitle="Manage your administrator profile.">
        <form onSubmit={saveProfile} className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl" noValidate>
          <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Designation"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Mobile number"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Workspace"><Input value={company?.name ?? ""} disabled className="bg-slate-50 text-slate-500" /></Field>
          {profileError && <p role="alert" className="md:col-span-2 text-sm text-rose-600">{profileError}</p>}
          <div className="md:col-span-2 pt-2">
            <Button type="submit" disabled={busy}><Save size={16} /> Save profile</Button>
          </div>
        </form>
      </Section>

      <Section icon={KeyRound} title="Password" subtitle="Change the password you use to sign in.">
        <form onSubmit={changePassword} className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl" noValidate>
          <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="New password"><Input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          <Field label="Confirm new password"><Input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
          {pwError && <p role="alert" className="md:col-span-3 text-sm text-rose-600">{pwError}</p>}
          <div className="md:col-span-3">
            <Button type="submit" disabled={busy}>Change password</Button>
          </div>
        </form>
      </Section>

      <Section icon={Activity} title="System status" subtitle="Live status of the services RE-KNEW depends on.">
        {health.error && <p className="text-sm text-rose-600">{health.error.message}</p>}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {services.map((s) => (
            <div key={s.name} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2">
                <span className={cn("h-2 w-2 rounded-full", !h ? "bg-slate-300" : s.ok ? "bg-[#496B57]" : "bg-[#F29A62]")} />
                <p className="text-sm font-semibold text-slate-900">{s.name}</p>
              </div>
              <p className="text-xs text-slate-500 mt-1">{s.desc}</p>
              <p className="text-xs font-medium text-slate-700 mt-2">{health.loading ? "Checking…" : s.detail}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section icon={Database} title="AI memory & data" subtitle="How RE-KNEW handles subscription memory and recommendations.">
        <div className="space-y-4 max-w-3xl text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <p className="font-medium text-slate-900">Numbers from code, judgement from memory</p>
            <p className="mt-1 text-slate-600 leading-relaxed">Every figure is computed from current usage data by the analysis engine. Long-term memory supplies dated history (past negotiations, decisions, migrations); when history contradicts current data, the data wins.</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-start gap-3">
            <Shield size={18} className="text-[#496B57] mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-medium text-slate-900">Human-in-the-loop control</p>
              <p className="mt-1 text-slate-600 leading-relaxed">No subscription is cancelled, renewed, downgraded, or modified automatically. Approvals and rejections are recorded with who made them and are remembered for future recommendations.</p>
            </div>
          </div>
        </div>
      </Section>
    </div>
  );
}

function Section({ icon: Icon, title, subtitle, children }: { icon: any; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="card p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="h-10 w-10 rounded-xl bg-[#EDF3EE] text-[#496B57] flex items-center justify-center"><Icon size={20} /></div>
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
