import { useState } from "react";
import { Bell, Shield, Database, Plug, User, Save, CheckCircle2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Button, Input, cn } from "../components/ui";

export default function SettingsPage() {
  const { admin, company, updateAdmin } = useApp();
  const [name, setName] = useState(admin.name);
  const [email, setEmail] = useState(admin.email);
  const [title, setTitle] = useState(admin.title);
  const [saved, setSaved] = useState(false);

  const [notifications, setNotifications] = useState({
    renewals: true,
    unusedLicenses: true,
    priceChanges: true,
    weeklyDigest: true,
    aiRecommendations: true,
    productUpdates: false,
  });

  const [integrations, setIntegrations] = useState({
    googleWorkspace: true,
    slack: true,
    microsoft365: false,
    jira: true,
  });

  const toggleNotif = (k: keyof typeof notifications) => setNotifications(p => ({ ...p, [k]: !p[k] }));
  const toggleInt = (k: keyof typeof integrations) => setIntegrations(p => ({ ...p, [k]: !p[k] }));

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateAdmin({ name: name.trim() || admin.name, email: email.trim() || admin.email, title: title.trim() || admin.title });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {saved && (
        <div className="fixed top-20 right-6 z-50 card px-4 py-3 text-sm text-emerald-800 shadow-lg border-emerald-200 bg-emerald-50 flex items-center gap-2 animate-fade-in">
          <CheckCircle2 size={16} className="text-emerald-600" /> Settings saved.
        </div>
      )}

      {/* Profile */}
      <div className="card p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><User size={20} /></div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Account settings</h2>
            <p className="text-sm text-slate-500">Manage your administrator profile and workspace identity.</p>
          </div>
        </div>
        <form onSubmit={saveProfile} className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Full name</label>
            <Input value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
            <Input type="email" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Designation</label>
            <Input value={title} onChange={e => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Workspace</label>
            <Input value={company.name} disabled className="bg-slate-50 text-slate-500" />
          </div>
          <div className="md:col-span-2 pt-2">
            <Button type="submit"><Save size={16} /> Save profile</Button>
          </div>
        </form>
      </div>

      {/* Notifications */}
      <div className="card p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Bell size={20} /></div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Notifications</h2>
            <p className="text-sm text-slate-500">Choose what alerts and updates you receive.</p>
          </div>
        </div>
        <div className="space-y-4 max-w-3xl">
          {[
            { key: "renewals" as const, label: "Renewal reminders", desc: "Get notified before renewals and cancellation deadlines." },
            { key: "unusedLicenses" as const, label: "Unused license alerts", desc: "Alerts when utilization drops or licenses remain unassigned." },
            { key: "priceChanges" as const, label: "Price increase alerts", desc: "Notify when a vendor proposes a price uplift." },
            { key: "aiRecommendations" as const, label: "AI recommendations", desc: "Receive new AI-generated optimization recommendations." },
            { key: "weeklyDigest" as const, label: "Weekly digest", desc: "A weekly summary of spend, usage, and upcoming actions." },
            { key: "productUpdates" as const, label: "Product updates", desc: "Occasional updates about new RE-KNEW features." },
          ].map(item => (
            <div key={item.key} className="flex items-center justify-between gap-4 py-2">
              <div>
                <p className="text-sm font-medium text-slate-900">{item.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
              </div>
              <button
                onClick={() => toggleNotif(item.key)}
                className={cn("relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0", notifications[item.key] ? "bg-indigo-600" : "bg-slate-300")}
                aria-pressed={notifications[item.key]}
              >
                <span className={cn("inline-block h-4 w-4 transform rounded-full bg-white transition-transform", notifications[item.key] ? "translate-x-6" : "translate-x-1")} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Integrations */}
      <div className="card p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Plug size={20} /></div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Integrations</h2>
            <p className="text-sm text-slate-500">Connect tools to sync subscription and usage data (demo configuration).</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { key: "googleWorkspace" as const, name: "Google Workspace", desc: "Sync users, licenses, and Google Drive usage." },
            { key: "slack" as const, name: "Slack", desc: "Sync workspace members and activity signals." },
            { key: "microsoft365" as const, name: "Microsoft 365", desc: "Sync Teams/Office licenses and usage." },
            { key: "jira" as const, name: "Jira / Atlassian", desc: "Sync Jira seat usage and project activity." },
          ].map(int => (
            <div key={int.key} className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">{int.name}</p>
                  <span className={cn("text-[10px] font-medium px-2 py-0.5 rounded-full", integrations[int.key] ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-600")}>
                    {integrations[int.key] ? "Connected" : "Not connected"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{int.desc}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => toggleInt(int.key)}>
                {integrations[int.key] ? "Disconnect" : "Connect"}
              </Button>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">Integrations are shown for demonstration. Connectors require backend configuration to sync real data.</p>
      </div>

      {/* Data & Memory */}
      <div className="card p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Database size={20} /></div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">AI memory & data</h2>
            <p className="text-sm text-slate-500">How RE-KNEW handles subscription memory and recommendations.</p>
          </div>
        </div>
        <div className="space-y-4 max-w-3xl text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <p className="font-medium text-slate-900">Persistent memory (Hindsight-ready)</p>
            <p className="mt-1 text-slate-600 leading-relaxed">The platform is designed to store subscription history, negotiation outcomes, renewal decisions, and feedback in a persistent memory layer. The AI uses this context to make better recommendations while validating against current usage and cost data.</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-start gap-3">
            <Shield size={18} className="text-indigo-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-medium text-slate-900">Human-in-the-loop control</p>
              <p className="mt-1 text-slate-600 leading-relaxed">No subscription is cancelled, renewed, downgraded, or modified automatically. All actions require explicit administrator approval.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
