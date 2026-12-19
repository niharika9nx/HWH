import { useState } from "react";
import { Mail, Phone, Globe, MapPin, Building2, Users, Layers, Pencil, Briefcase, Shield } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Avatar, Button, Input, Modal } from "../components/ui";
import { subscriptions } from "../data/sampleData";

export default function CompanyPage() {
  const { admin, company, updateAdmin, updateCompany } = useApp();
  const [editAdmin, setEditAdmin] = useState(false);
  const [editCompany, setEditCompany] = useState(false);
  const [adminForm, setAdminForm] = useState(admin);
  const [companyForm, setCompanyForm] = useState({ ...company, departmentsText: company.departments.join(", ") });
  const [adminError, setAdminError] = useState("");
  const [companyError, setCompanyError] = useState("");

  const toolsUsed = subscriptions.map(s => s.name);

  const saveAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError("");
    if (!adminForm.name.trim()) return setAdminError("Name is required.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminForm.email)) return setAdminError("Enter a valid email.");
    updateAdmin({ name: adminForm.name.trim(), email: adminForm.email.trim(), phone: adminForm.phone.trim(), title: adminForm.title.trim() });
    setEditAdmin(false);
  };

  const saveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    setCompanyError("");
    if (!companyForm.name.trim()) return setCompanyError("Company name is required.");
    const deps = companyForm.departmentsText.split(",").map(s => s.trim()).filter(Boolean);
    if (deps.length === 0) return setCompanyError("Add at least one department.");
    updateCompany({
      name: companyForm.name.trim(),
      industry: companyForm.industry.trim(),
      email: companyForm.email.trim(),
      phone: companyForm.phone.trim(),
      website: companyForm.website.trim(),
      address: companyForm.address.trim(),
      employees: Number(companyForm.employees) || 0,
      departments: deps,
    });
    setEditCompany(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Admin card */}
        <div className="card p-6 xl:col-span-1">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Administrator</h2>
              <p className="text-sm text-slate-500 mt-1">Primary account owner for this workspace.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => { setAdminForm(admin); setEditAdmin(true); }}><Pencil size={14} /> Edit</Button>
          </div>
          <div className="flex items-center gap-4 mb-6">
            <Avatar name={admin.name} size="lg" />
            <div>
              <p className="text-lg font-semibold text-slate-900">{admin.name}</p>
              <p className="text-sm text-slate-500">{admin.title}</p>
              <span className="inline-flex mt-2 items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[11px] font-medium ring-1 ring-indigo-200">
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
              <p className="text-sm text-slate-500 mt-1">Organization details used for reports, recommendations, and workspace context.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => { setCompanyForm({ ...company, departmentsText: company.departments.join(", ") }); setEditCompany(true); }}><Pencil size={14} /> Edit Company Details</Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-sm">
            <InfoRow icon={Building2} label="Company name" value={company.name} />
            <InfoRow icon={Briefcase} label="Industry" value={company.industry} />
            <InfoRow icon={Mail} label="Company email" value={company.email} />
            <InfoRow icon={Phone} label="Company contact number" value={company.phone} />
            <InfoRow icon={Globe} label="Website" value={company.website} />
            <InfoRow icon={Users} label="Number of employees" value={company.employees.toLocaleString()} />
            <div className="md:col-span-2">
              <InfoRow icon={MapPin} label="Company address" value={company.address} />
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-medium uppercase tracking-wider"><Layers size={14} /> Subscriptions</div>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{subscriptions.length}</p>
              <p className="text-xs text-slate-500 mt-1">Software tools tracked</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-medium uppercase tracking-wider"><Users size={14} /> Employees</div>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{company.employees}</p>
              <p className="text-xs text-slate-500 mt-1">Across all departments</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-medium uppercase tracking-wider"><Building2 size={14} /> Departments</div>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{company.departments.length}</p>
              <p className="text-xs text-slate-500 mt-1">Using subscribed tools</p>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Departments</h3>
            <div className="flex flex-wrap gap-2">
              {company.departments.map((d) => (
                <span key={d} className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-xs font-medium">{d}</span>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Tools currently being used</h3>
            <div className="flex flex-wrap gap-2">
              {toolsUsed.map((t) => (
                <span key={t} className="inline-flex items-center rounded-full bg-indigo-50 text-indigo-700 px-3 py-1 text-xs font-medium ring-1 ring-inset ring-indigo-100">{t}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Edit Admin Modal */}
      <Modal open={editAdmin} title="Edit Administrator Profile" onClose={() => setEditAdmin(false)}>
        <form onSubmit={saveAdmin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Full name</label>
            <Input value={adminForm.name} onChange={e => setAdminForm({ ...adminForm, name: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Email address</label>
            <Input type="email" value={adminForm.email} onChange={e => setAdminForm({ ...adminForm, email: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Mobile number</label>
            <Input value={adminForm.phone} onChange={e => setAdminForm({ ...adminForm, phone: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Designation</label>
            <Input value={adminForm.title} onChange={e => setAdminForm({ ...adminForm, title: e.target.value })} />
          </div>
          {adminError && <p className="text-sm text-rose-600">{adminError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditAdmin(false)}>Cancel</Button>
            <Button type="submit">Save changes</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Company Modal */}
      <Modal open={editCompany} title="Edit Company Details" onClose={() => setEditCompany(false)} wide>
        <form onSubmit={saveCompany} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Company name</label>
              <Input value={companyForm.name} onChange={e => setCompanyForm({ ...companyForm, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Industry</label>
              <Input value={companyForm.industry} onChange={e => setCompanyForm({ ...companyForm, industry: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Company email</label>
              <Input value={companyForm.email} onChange={e => setCompanyForm({ ...companyForm, email: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Contact number</label>
              <Input value={companyForm.phone} onChange={e => setCompanyForm({ ...companyForm, phone: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Website</label>
              <Input value={companyForm.website} onChange={e => setCompanyForm({ ...companyForm, website: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Number of employees</label>
              <Input type="number" value={companyForm.employees} onChange={e => setCompanyForm({ ...companyForm, employees: Number(e.target.value) })} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Company address</label>
              <Input value={companyForm.address} onChange={e => setCompanyForm({ ...companyForm, address: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Departments (comma-separated)</label>
              <Input value={companyForm.departmentsText} onChange={e => setCompanyForm({ ...companyForm, departmentsText: e.target.value })} />
            </div>
          </div>
          {companyError && <p className="text-sm text-rose-600">{companyError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditCompany(false)}>Cancel</Button>
            <Button type="submit">Save changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <div className="mt-0.5 text-slate-400"><Icon size={16} /></div>
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-sm text-slate-900 font-medium break-words">{value}</p>
      </div>
    </div>
  );
}
