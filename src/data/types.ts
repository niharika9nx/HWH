export type Status = "healthy" | "upcoming" | "attention" | "active" | "trial" | "expired";

export interface Admin {
  name: string;
  email: string;
  phone: string;
  title: string;
  avatar: string;
}

export interface Company {
  name: string;
  industry: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  employees: number;
  departments: string[];
}

export interface Subscription {
  id: string;
  name: string;
  vendor: string;
  logo: string; // short text logo / initials color key
  color: string;
  category: string;
  plan: string;
  billingCycle: "Monthly" | "Annual";
  monthlyCost: number;
  annualCost: number;
  licensesTotal: number;
  licensesUsed: number;
  costPerLicense: number;
  startDate: string;
  renewalDate: string;
  cancellationDeadline: string;
  status: Status;
  website: string;
  owner: string;
  departmentUsage: { department: string; users: number }[];
  monthlyUsageTrend: { month: string; active: number }[]; // last 6 months
  notes: string;
  lastNegotiation?: string;
  previousDiscount?: string;
}

export interface Renewal {
  id: string;
  softwareId: string;
  software: string;
  renewalDate: string;
  cost: number;
  daysRemaining: number;
  status: "healthy" | "upcoming" | "attention" | "expired";
  recommendedAction: string;
  type: "renewal" | "cancellation" | "payment" | "price-increase";
}

export interface Recommendation {
  id: string;
  softwareId: string;
  software: string;
  category: "keep" | "renegotiate" | "downgrade" | "consolidate" | "review";
  issue: string;
  evidence: string;
  history: string;
  action: string;
  estimatedImpact: string;
  confidence: "High" | "Medium" | "Low";
  status: "pending" | "approved" | "rejected" | "review";
}

export interface AlertItem {
  id: string;
  type: "renewal" | "unused" | "price" | "duplicate" | "payment";
  severity: "info" | "warning" | "critical";
  title: string;
  description: string;
  date: string;
  software?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  kind?: "text" | "analysis";
  /** Subscription ids the answer referenced, in display order (for follow-ups). */
  tools?: string[];
  /** Set when the answer came from the data-only fallback instead of the AI model. */
  fallbackNote?: string;
  error?: boolean;
  meta?: {
    table?: { headers: string[]; rows: string[][] };
    cards?: { label: string; value: string; tone?: "good" | "warn" | "bad" | "neutral" }[];
    bullets?: string[];
    actions?: string[];
  };
}
