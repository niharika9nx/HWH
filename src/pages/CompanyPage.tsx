import { useState } from "react";
import { Mail, Phone, Globe, MapPin, Building2, Users, Layers, Pencil, Briefcase, Shield, CalendarDays } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Avatar, Button, Input, Modal, SkeletonBlock, formatCurrency } from "../components/ui";
import { useApi, type ToolsResponse } from "../lib/api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function CompanyPage() {
  const { admin, company, updateAdmin, updateCompany } = useApp();
  const tools = useApi<ToolsResponse>("/api/engine/tools");
  const [editAdmin, setEditAdmin] = useState(false);
  const [editCompany, setEditCompany] = useState(false);
  const [adminForm, setAdminForm] = useState(admin);
  const [contactForm, setContactForm] = useState({ email: "", phone: "", website: "", address: "" });
  const [adminError, setAdminError] = useState("");
  const [companyError, setCompanyError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!company) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-56" />
        <SkeletonBlock className="h-72" />
      </div>
    );
  }

  const saveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError("");
    if (adminForm.name.trim().length < 2) return setAdminError("Name is required.");
    if (!EMAIL_RE.test(adminForm.email.trim())) return setAdminError("Enter a valid email.");
    setSaving(true);
    try {
      await updateAdmin({ name: adminForm.name.trim(), email: adminForm.email.trim(), phone: adminForm.phone.trim(), title: adminForm.title.trim() });
      setEditAdmin(false);
    } catch (err) {
      setAdminError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setCompanyError("");
    const c = { email: contactForm.email.trim(), phone: contactForm.phone.trim(), website: contactForm.website.trim(), address: contactForm.address.trim() };
    if (c.email && !EMAIL_RE.test(c.email)) return setCompanyError("Enter a valid company email.");
    if (c.website && !/^https?:\/\/\S+$/i.test(c.website)) return setCompanyError("Website must start with http:// or https://");
    setSaving(true);
    try {
      await updateCompany(c);
      setEditCompany(false);
    } catch (err) {
      setCompanyError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toolList = tools.data?.tools ?? [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Admin card */}
        <div className="card p-6 xl:col-span-1">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Your profile</h2>
              <p className="text-sm text-slate-500 mt-1">The administrator signed in to this workspace.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => { setAdminForm(admin); setAdminError(""); setEditAdmin(true); }}><Pencil size={14} /> Edit</Button>
          </div>
          <div className="flex items-center gap-4 mb-6">
            <Avatar name={admin.name} size="lg" />
            <div>
              <p className="text-lg font-semibold text-slate-900">{admin.name}</p>
              <p className="text-sm text-slate-500">{admin.title || "No job title set"}</p>
              <span className="inline-flex mt-2 items-center gap-1 rounded-full bg-[#EDF3EE] text-[#3D5A49] px-2 py-0.5 text-[11px] font-medium ring-1 ring-[#C7D9CC]">
                <Shield size={11} /> Administrator
              </span>
            </div>
          </div>
          <div className="space-y-4 text-sm">
            <InfoRow icon={Mail} label="Email address" value={admin.email} />
            <InfoRow icon={Phone} label="Mobile number" value={admin.phone} />
            <InfoRow icon={Briefcase} label="Designation" value={admin.title} />
          </div>
        </div>

        {/* Company card */}
        <div className="card p-6 xl:col-span-2">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Company information</h2>
              <p className="text-sm text-slate-500 mt-1">Name, industry and headcount come from the company dataset. Contact details are editable.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => {
              setContactForm({ email: company.email, phone: company.phone, website: company.website, address: company.address });
              setCompanyError(""); setEditCompany(true);
            }}><Pencil size={14} /> Edit contact details</Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-sm">
            <InfoRow icon={Building2} label="Company name" value={company.name} />
            <InfoRow icon={Briefcase} label="Industry" value={company.industry} />
            <InfoRow icon={Mail} label="Company email" value={company.email} />
            <InfoRow icon={Phone} label="Company contact number" value={company.phone} />
            <InfoRow icon={Globe} label="Website" value={company.website} />
            <InfoRow icon={CalendarDays} label="Fiscal year starts" value={company.fiscal_year_start} />
            <div className="md:col-span-2">
              <InfoRow icon={MapPin} label="Company address" value={company.address} />
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
            <Stat icon={Layers} label="Subscriptions" value={tools.data ? String(toolList.length) : "…"} sub="Software tools tracked" />
            <Stat icon={Users} label="Employees" value={String(company.active_employees)} sub={`Active (${company.employees} incl. leavers)`} />
            <Stat icon={Building2} label="Departments" value={String(company.departments.length)} sub="With employees on record" />
          </div>

          <div className="mt-6 pt-6 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Departments</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 uppercase tracking-wider">
                    <th className="py-2 pr-4 font-medium">Department</th>
                    <th className="py-2 pr-4 font-medium">Active</th>
                    <th className="py-2 pr-4 font-medium">Left</th>
                    <th className="py-2 pr-4 font-medium">Tools owned</th>
                    <th className="py-2 font-medium">Annual cost owned</th>
                  </tr>
                </thead>
                <tbody>
                  {company.departmentDetails.map((d) => (
                    <tr key={d.name} className="border-t border-slate-100">
                      <td className="py-2 pr-4 font-medium text-slate-900">{d.name}</td>
                      <td className="py-2 pr-4 text-slate-700">{d.active}</td>
                      <td className="py-2 pr-4 text-slate-700">{d.employees - d.active}</td>
                      <td className="py-2 pr-4 text-slate-700">{d.tools_owned}</td>
                      <td className="py-2 text-slate-700">{formatCurrency(d.annual_cost_owned)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Tools currently being used</h3>
            {tools.error && <p className="text-sm text-rose-600">{tools.error.message}</p>}
            <div className="flex flex-wrap gap-2">
              {toolList.map((t) => (
                <span key={t.subscription_id} className="inline-flex items-center rounded-full bg-[#EDF3EE] text-[#3D5A49] px-3 py-1 text-xs font-medium ring-1 ring-inset ring-[#DFEAE2]">{t.tool_name}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Modal open={editAdmin} title="Edit your profile" onClose={() => setEditAdmin(false)}>
        <form onSubmit={saveAdmin} className="space-y-4" noValidate>
          <Field label="Full name"><Input value={adminForm.name} onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })} /></Field>
          <Field label="Email address"><Input type="email" value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} /></Field>
          <Field label="Mobile number"><Input value={adminForm.phone} onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })} /></Field>
          <Field label="Designation"><Input value={adminForm.title} onChange={(e) => setAdminForm({ ...adminForm, title: e.target.value })} /></Field>
          {adminError && <p role="alert" className="text-sm text-rose-600">{adminError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditAdmin(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={editCompany} title="Edit company contact details" onClose={() => setEditCompany(false)} wide>
        <form onSubmit={saveCompany} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Company email"><Input type="email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} /></Field>
            <Field label="Contact number"><Input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} /></Field>
            <Field label="Website"><Input value={contactForm.website} placeholder="https://" onChange={(e) => setContactForm({ ...contactForm, website: e.target.value })} /></Field>
            <div className="sm:col-span-2">
              <Field label="Company address"><Input value={contactForm.address} onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })} /></Field>
            </div>
          </div>
          {companyError && <p role="alert" className="text-sm text-rose-600">{companyError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditCompany(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
      </Modal>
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

function Stat({ icon: Icon, label, value, sub }: { icon: any; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
      <div className="flex items-center gap-2 text-slate-500 text-xs font-medium uppercase tracking-wider"><Icon size={14} /> {label}</div>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500 mt-1">{sub}</p>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <div className="mt-0.5 text-slate-400"><Icon size={16} /></div>
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className={value ? "text-sm text-slate-900 font-medium break-words" : "text-sm text-slate-400 italic"}>{value || "Not set"}</p>
      </div>
    </div>
  );
}
