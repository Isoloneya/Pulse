export type State = "up" | "down" | "slow" | "pending" | "paused";
export interface Probe {
  status_code: number | null;
  latency_ms: number;
  ok: boolean;
  error: string | null;
}
export interface Check extends Probe {
  samples?: number;
  successes?: number;
  total_latency?: number;
  checked_at: string;
}
export interface Config {
  name: string;
  url: string;
  method: "GET" | "HEAD";
  interval_sec: number;
  timeout_ms: number;
  expected_status: number;
}
export interface Monitor extends Config {
  id: string;
  state: State;
  last_checked_at: string | null;
  history: Check[];
  uptime: number | null;
  bars: (number | null)[];
}
export interface Incident {
  id: string;
  monitor_id: string;
  started_at: string;
  resolved_at: string | null;
  failures: number;
  reason: string;
  delivery: string | null;
}
export interface Rule {
  id: string;
  monitor_id: string;
  failures_in_row: number;
  latency_ms: number | null;
  kind: "telegram" | "email";
  target: string;
}
export interface Page {
  id: string;
  title: string;
  slug: string;
  published: boolean;
  monitors: string[];
}
export interface Snapshot {
  monitors: Monitor[];
  incidents: Incident[];
  pages: Page[];
  rules: Rule[];
  layout: string[] | null;
  email: string;
  channels: string[];
}
export interface Status {
  title: string;
  services: Pick<Monitor, "name" | "state" | "uptime" | "bars">[];
}
export const widgetKeys = ["metrics", "monitors", "chart", "incidents"];
export const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
