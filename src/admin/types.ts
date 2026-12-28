import type { PublicUser } from "../account/types";

export type AdminApi = (
  path: string,
  options?: { method?: string; body?: unknown; signal?: AbortSignal },
) => Promise<any>;
export type Can = (permission: string) => boolean;
export interface Learning {
  days: number;
  week: number;
  last: string | null;
  words: number;
  episodes: number;
  texts: number;
  questions: number;
  syncedAt: string;
}
export type AdminUser = PublicUser & {
  /** Counts from the uploaded record. Null before the first upload. */
  learning?: Learning | null;
  wechatBound?: boolean;
  membership?: { planName: string; expiresAt?: string | null };
};
export type Plan = {
  id: string;
  name: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  active: boolean;
  snapshotLimit: number;
  reportExport: boolean;
};
export type Order = {
  id: string;
  userEmail?: string;
  planName: string;
  amountCents: number;
  status: string;
  createdAt: string;
  payerName?: string;
  reference?: string;
  reviewNote?: string;
};
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};
export type Payments = {
  enabled: boolean;
  instructions: string;
  supportText: string;
};
export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "select" | "checkbox" | "textarea" | "number";
  value?: string | boolean;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
};
export type Action = {
  title: string;
  description: string;
  path: string;
  method: string;
  fields?: Field[];
  reason?: boolean;
  danger?: boolean;
  activation?: boolean;
  body?: Record<string, unknown>;
  transform?: (
    values: Record<string, string | boolean>,
  ) => Record<string, unknown>;
};
export type OpenAction = (action: Action) => void;
