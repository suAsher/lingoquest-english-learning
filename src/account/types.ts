export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin" | "superadmin";
  status: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  createdAt: string;
}
export interface Membership {
  planId: string;
  planName: string;
  expiresAt: string | null;
  snapshotLimit: number;
  reportExport: boolean;
  source: string;
}
export interface SessionData {
  user: PublicUser | null;
  csrfToken: string | null;
  reauthUntil: string | null;
  membership: Membership | null;
}
export interface AccountConfig {
  registrationEnabled: boolean;
  emailOtpEnabled: boolean;
  smsEnabled: false;
  manualPaymentsEnabled: boolean;
  supportText: string;
}
export interface Plan {
  id: string;
  name: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  snapshotLimit: number;
  reportExport: boolean;
  active: boolean;
}
export interface Order {
  id: string;
  planId: string;
  planName: string;
  term: "month" | "year";
  amountCents: number;
  status:
    | "pending"
    | "submitted"
    | "paid"
    | "rejected"
    | "cancelled"
    | "refunded";
  createdAt: string;
  expiresAt: string;
  payerName?: string;
  reference?: string;
  reviewNote?: string;
}
