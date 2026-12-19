export interface CompanyConfig {
  id: string;
  name: string;
  industry: string;
  size: number;
  fiscal_year_start: string;
  departments: Array<{ id: string; name: string; weight: number }>;
}

export interface Affinity {
  license_prob: number;
  util: number;
}

export interface ToolDef {
  id: string;
  vendor: string;
  tool_name: string;
  category: string;
  plan: string;
  price_per_seat_month: number;
  list_price_per_seat_month: number;
  seats_purchased: number;
  billing_cycle: string;
  contract_start: string;
  renewal_date: string;
  notice_period_days: number;
  auto_renew: boolean;
  owner_department: string;
  notes: string;
  archetype: "keep" | "downgrade" | "cut" | "consolidate" | "renegotiate";
  trend: "flat" | "declining" | "ramping";
  seasonality: "quarter_end" | null;
  pUtil: number;
  intensity_min: number;
  intensity_max: number;
  affinity: Record<string, Affinity>;
  replacement?: string;
  group?: string;
  winner?: string;
  adoption_month?: string;
}

export interface ArchetypesConfig {
  archetypes: Record<string, unknown>;
  tools: ToolDef[];
}

export interface Employee {
  employee_id: string;
  name: string;
  email: string;
  department: string;
  role: string;
  status: "active" | "left";
  start_date: string;
  end_date: string | null;
}

export interface SubscriptionRow {
  subscription_id: string;
  vendor: string;
  tool_name: string;
  category: string;
  plan: string;
  price_per_seat_month: number;
  list_price_per_seat_month: number;
  seats_purchased: number;
  annual_cost: number;
  billing_cycle: string;
  contract_start: string;
  renewal_date: string;
  notice_period_days: number;
  auto_renew: boolean;
  owner_department: string;
  notes: string;
}

export interface UsageRow {
  employee_id: string;
  subscription_id: string;
  month: string;
  license_assigned: 0 | 1;
  active_days: number;
  logins: number;
  last_active_date: string | null;
}

export interface Event {
  event_id: string;
  date: string;
  type: "negotiation" | "decision" | "migration" | "onboarding" | "contract" | "approval" | "rejection" | "incident";
  subscription_id: string | null;
  summary: string;
  tags: string[];
}

export interface AnswerKeyEntry {
  subscription_id: string;
  expected_category: string;
  expected_seats_to_remove: number;
  expected_annual_savings: number;
  rationale: string;
  archetype: string;
  traps: number[];
}
