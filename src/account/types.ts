export interface PublicUser {
  id: string;
  /** Only accounts created before 0.24 (or invited by e-mail) have one. */
  email: string | null;
  /** The login name; older e-mail accounts may not have chosen one yet. */
  username: string | null;
  name: string;
  role: "user" | "support" | "admin" | "superadmin";
  status: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  resetCodeSet: boolean;
  /** False for a WeChat one-tap account that has not chosen a web password yet. */
  passwordSet?: boolean;
  /** Path of the learner's own avatar picture, if they chose one in the mini program. */
  avatarUrl?: string | null;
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
  /** What this account's role may do in the admin console; empty for learners. */
  permissions: string[];
}
export interface DeviceSession {
  id: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}
/** How to name an account on screen: its login name, else its e-mail. */
export const accountLabel = (user: {
  username?: string | null;
  email?: string | null;
}) => user.username ?? user.email ?? "未命名账号";
export interface AccountConfig {
  registrationEnabled: boolean;
  emailOtpEnabled: boolean;
  smsEnabled: false;
  manualPaymentsEnabled: boolean;
  supportText: string;
  /** Mainland ICP filing number, shown in the footer once the domain is filed. */
  icp?: string;
  wechatLogin?: boolean;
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
