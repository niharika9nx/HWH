import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "amber" | "red" | "blue" | "indigo" | "tangerine" }) {
  const map = {
    neutral: "bg-[#F3F6F1] text-[#5F6F66] ring-[#DFE7DE]",
    green: "bg-[#EDF3EE] text-[#3D5A49] ring-[#C7D9CC]/70",
    amber: "bg-[#FBE8D8] text-[#C96F3A] ring-[#F6D3BC]/70",
    red: "bg-rose-50 text-rose-700 ring-rose-200/70",
    blue: "bg-sky-50 text-sky-700 ring-sky-200/70",
    indigo: "bg-[#EDF3EE] text-[#496B57] ring-[#D7E3D5]",
    tangerine: "bg-[#FBE8D8] text-[#C96F3A] ring-[#F6D3BC]",
  } as const;
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset", map[tone])}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (["healthy", "active", "approved", "keep"].includes(s)) return <Badge tone="green"><span className="h-1.5 w-1.5 rounded-full bg-[#496B57]" />{label(s)}</Badge>;
  if (["upcoming", "pending", "review", "downgrade", "renegotiate", "trial"].includes(s)) return <Badge tone="amber"><span className="h-1.5 w-1.5 rounded-full bg-[#FBE8D8]0" />{label(s)}</Badge>;
  if (["attention", "expired", "rejected", "critical", "overdue"].includes(s)) return <Badge tone="red"><span className="h-1.5 w-1.5 rounded-full bg-rose-500" />{label(s)}</Badge>;
  if (["consolidate"].includes(s)) return <Badge tone="tangerine"><span className="h-1.5 w-1.5 rounded-full bg-[#F29A62]" />{label(s)}</Badge>;
  return <Badge tone="neutral">{label(s)}</Badge>;
}
function label(s: string) { return s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()); }

export function StatCard({ icon: Icon, label, value, sub, tone = "indigo" }: { icon: LucideIcon; label: string; value: string; sub?: string; tone?: "indigo" | "green" | "amber" | "red" | "slate" | "blue" }) {
  const toneMap = {
    indigo: "bg-[#EDF3EE] text-[#496B57] ring-[#D7E3D5]",
    green: "bg-[#EDF3EE] text-[#3D5A49] ring-emerald-100",
    amber: "bg-[#FBE8D8] text-[#C96F3A] ring-[#F6D3BC]",
    red: "bg-rose-50 text-rose-700 ring-rose-100",
    slate: "bg-[#F3F6F1] text-[#607168] ring-[#DFE7DE]",
    blue: "bg-sky-50 text-sky-700 ring-sky-100",
  } as const;
  return (
    <div className="card p-6 transition-all duration-200 hover:shadow-[0_10px_28px_rgba(73,107,87,0.09)] hover:-translate-y-[1px]">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#849087] tracking-[0.01em]">{label}</p>
          <p className="mt-3 text-[28px] font-semibold tracking-tight text-[#263B31] leading-none">{value}</p>
          {sub && <p className="mt-3 text-xs text-[#849087] leading-relaxed">{sub}</p>}
        </div>
        <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1", toneMap[tone])}>
          <Icon size={20} strokeWidth={1.8} />
        </div>
      </div>
    </div>
  );
}

export function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
      <div>
        <h2 className="text-[17px] font-semibold text-[#263B31] tracking-tight">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-[#849087] leading-relaxed">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Button({ children, variant = "primary", size = "md", className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" }) {
  const base = "inline-flex items-center justify-center gap-2 rounded-[16px] font-medium transition-all duration-200 focus-ring disabled:opacity-50 disabled:cursor-not-allowed";
  const sizes = { sm: "px-3 py-2 text-sm", md: "px-4 py-2.5 text-sm" };
  const variants = {
    primary: "bg-[#496B57] text-white hover:bg-[#3D5A49] shadow-sm shadow-[#496B57]/15",
    secondary: "bg-white/80 text-[#263B31] border border-[#DFE7DE] hover:bg-[#F3F6F1] hover:border-[#A9BDA9]",
    ghost: "text-[#5F6F66] hover:bg-[#F3F6F1] hover:text-[#263B31]",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
  };
  return <button className={cn(base, sizes[size], variants[variant], className)} {...props}>{children}</button>;
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("w-full rounded-[16px] border border-[#DFE7DE] bg-white/80 px-3.5 py-2.5 text-sm text-[#263B31] placeholder:text-[#A5B0A7] focus:outline-none focus:ring-2 focus:ring-[#496B57]/15 focus:border-[#496B57] transition-all duration-200", props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn("rounded-[16px] border border-[#DFE7DE] bg-white/80 px-3.5 py-2.5 text-sm text-[#263B31] focus:outline-none focus:ring-2 focus:ring-[#496B57]/15 focus:border-[#496B57] transition-all duration-200", props.className)} />;
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="card p-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F6F1] text-[#496B57] ring-1 ring-[#DFE7DE]">
        <Icon size={22} strokeWidth={1.8} />
      </div>
      <h3 className="mt-5 text-base font-semibold text-[#263B31]">{title}</h3>
      <p className="mt-2 text-sm text-[#849087] max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[3px]" onClick={onClose} />
      <div className={cn("relative w-full card p-7 animate-fade-in max-h-[90vh] overflow-auto", wide ? "max-w-2xl" : "max-w-lg")}>
        <div className="flex items-start justify-between gap-4 mb-6">
          <h3 className="text-lg font-semibold text-[#263B31] tracking-tight">{title}</h3>
          <button onClick={onClose} className="text-[#849087] hover:text-[#263B31] p-1.5 -mr-1 rounded-[14px] hover:bg-[#F3F6F1] transition-colors duration-200" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();
  const sizes = { sm: "h-8 w-8 text-[10px]", md: "h-9 w-9 text-xs", lg: "h-14 w-14 text-base" };
  return <div className={cn("rounded-full bg-[#496B57] text-white font-semibold flex items-center justify-center ring-2 ring-white/80", sizes[size])}>{initials}</div>;
}

export function formatCurrency(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
export function formatDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
export function daysUntil(iso: string) {
  const now = new Date("2026-06-19T00:00:00"); // fixed demo "today"
  const d = new Date(iso + "T00:00:00");
  return Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}
export function renewalTone(days: number): "green" | "amber" | "red" {
  if (days < 0) return "red";
  if (days <= 21) return "red";
  if (days <= 45) return "amber";
  return "green";
}
export function percent(n: number, d: number) { return d === 0 ? 0 : Math.round((n / d) * 100); }
