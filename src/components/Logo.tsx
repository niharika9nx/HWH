import { cn } from "./ui";

export function Logo({ light = false, size = "md", markOnly = false }: { light?: boolean; size?: "sm" | "md"; markOnly?: boolean }) {
  const mark = size === "sm" ? "h-7 w-7" : "h-9 w-9";
  const name = size === "sm" ? "text-base" : "text-lg";
  if (markOnly) {
    return (
      <div className={cn("relative flex items-center justify-center rounded-xl bg-[#496B57] text-white shadow-sm", mark)} aria-hidden="true">
        <svg width={size === "sm" ? "16" : "20"} height={size === "sm" ? "16" : "20"} viewBox="0 0 24 24" fill="none" className="drop-shadow-sm">
          <path d="M7 7.5a5 5 0 0 1 8.6-3.46l.9.94" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M17 16.5a5 5 0 0 1-8.6 3.46L7.5 19" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M16.5 4v3.5H13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7.5 20v-3.5H11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="2.1" fill="currentColor" fillOpacity="0.95" />
          <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.55" />
        </svg>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2.5">
      <div className={cn("relative flex items-center justify-center rounded-xl bg-[#496B57] text-white shadow-sm", mark)} aria-hidden="true">
        <svg width={size === "sm" ? "16" : "20"} height={size === "sm" ? "16" : "20"} viewBox="0 0 24 24" fill="none" className="drop-shadow-sm">
          <path d="M7 7.5a5 5 0 0 1 8.6-3.46l.9.94" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M17 16.5a5 5 0 0 1-8.6 3.46L7.5 19" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M16.5 4v3.5H13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7.5 20v-3.5H11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="2.1" fill="currentColor" fillOpacity="0.95" />
          <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.55" />
        </svg>
      </div>
      <div className="leading-none">
        <span className={cn("font-extrabold tracking-tight", name, light ? "text-white" : "text-[#263B31]")}>
          RE<span className={light ? "text-[#F29A62]" : "text-[#496B57]"}>-</span>KNEW
        </span>
        {size !== "sm" && (
          <span className={cn("block text-[10px] font-semibold tracking-[0.18em] mt-1 uppercase", light ? "text-[#A9BDA9]" : "text-[#849087]")}>
            Remember Better. Spend Smarter.
          </span>
        )}
      </div>
    </div>
  );
}
