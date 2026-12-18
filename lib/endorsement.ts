/**
 * Since: 2026-12-04
 */
// ── Endorsement widget: per-handler Created / Ongoing / Closed ───────────────────
// Live from the Zoho "Endorsment" module (note Zoho's spelling). The "Endorsement Processing by"
// field is the picklist `Handler`. Two metrics come from Zoho, one is a placeholder:
//   • Created  — endorsements whose Endorsement_Date falls in the chosen period (report "IT
//                Endorsement", filtered by Endorsement Date), counted per handler.
//   • Ongoing  — endorsements NOT in a finished stage, a LIVE backlog that ignores the period
//                (report "IT Endorsement_ongoing"). Matches that report's current numbers.
//   • Closed   — completed endorsements (stage "Endorsement Process completed") whose
//                Endorsement_Completed_date is in the period (report "Endorsement completed").
// Only the India endorsement team is shown (Sameeksha, Keerthan, Hardhika); no Dubai handlers.

export type Metric = "created" | "ongoing" | "closed";
export const METRICS: Metric[] = ["created", "ongoing", "closed"];
export const METRIC_LABEL: Record<Metric, string> = { created: "Created", ongoing: "Ongoing", closed: "Closed" };
/** Metrics with a Zoho source. */
export const LIVE_METRICS: Metric[] = ["created", "ongoing", "closed"];

/** The endorsement team shown — exact `Handler` picklist values in Zoho. Not shared with any other team. */
export const TEAM = ["Sameeksha", "Keerthan", "Hardhika"] as const;
const TEAM_SET = new Set<string>(TEAM);
/** The team member for a raw Handler value, or null if it isn't one of the three. */
export const displayFor = (handler: string): string | null => {
  const h = handler.trim();
  return TEAM_SET.has(h) ? h : null;
};

/** Stages that mean the endorsement is finished. Anything NOT in this set counts as Ongoing. */
export const DONE_STAGES = [
  "Endorsement Process completed",
  "closed",
  "Request Withdrawn by the client",
  "Rejected by Insurance Company",
  "No Response from client and Sales",
  "Stagnant",
];

export type EndRow = { name: string; created: number; ongoing: number; closed: number };
export type EndReport = {
  /** The period asked for (see periodRange) and the dates it covered — these bound Created only. */
  period: string;
  from: string;
  to: string;
  rows: EndRow[];
  total: { created: number; ongoing: number; closed: number };
  generatedAt: string;
};

/** One endorsement behind a number, for the click-through pop-up. */
export type EndRecord = {
  date: string;
  endorsementNo: string;
  enquiry: string;
  type: string;
  stage: string;
  number: string;
  provider: string;
  premium: number | null;
  /** Last Modified Time (ISO) of the endorsement record. */
  lastModified: string;
  link: string;
};

/** Fold per-metric, per-handler counts into the table rows (busiest first). Closed stays 0. */
export function buildReport(period: string, from: string, to: string,
  counts: { metric: Metric; name: string; n: number }[]): EndReport {
  const rows = new Map<string, EndRow>(TEAM.map((n) => [n, { name: n, created: 0, ongoing: 0, closed: 0 }]));
  for (const c of counts) rows.get(c.name)![c.metric] += c.n;
  const list = [...rows.values()].sort((a, b) =>
    (b.created + b.ongoing) - (a.created + a.ongoing) || a.name.localeCompare(b.name));
  const sum = (k: Metric) => list.reduce((n, r) => n + r[k], 0);
  return {
    period, from, to, rows: list,
    total: { created: sum("created"), ongoing: sum("ongoing"), closed: sum("closed") },
    generatedAt: new Date().toISOString(),
  };
}

/** Colour a stage: rejected/withdrawn/no-response/stagnant = red, completed/closed = green, else amber. */
export function stageStanding(stage: string): "ongoing" | "confirmed" | "lost" {
  const s = stage.toLowerCase();
  if (/rejected|withdrawn|no response|stagnant/.test(s)) return "lost";
  if (/completed|closed/.test(s)) return "confirmed";
  return "ongoing";
}

// ── Time periods ──────────────────────────────────────────────────────────────
// A period is a short string the browser sends; the server turns it into a from/to date range
// (inclusive, yyyy-mm-dd, Dubai calendar). Accepted forms:
//   presets  today · yesterday · this-week · last-week · last-7 · last-30 · this-month · last-month
//            this-quarter · last-quarter · this-year · last-year
//   fixed    yyyy-mm-dd (one day) · yyyy-mm (month) · yyyy-Qn (quarter) · yyyy (year)
//   custom   yyyy-mm-dd_yyyy-mm-dd
// Weeks run Monday to Sunday.

export const PRESETS = [
  "today", "yesterday", "this-week", "last-week", "last-7", "last-30",
  "this-month", "last-month", "this-quarter", "last-quarter", "this-year", "last-year",
] as const;
export const PRESET_LABEL: Record<(typeof PRESETS)[number], string> = {
  today: "Today", yesterday: "Yesterday", "this-week": "This week", "last-week": "Last week",
  "last-7": "Last 7 days", "last-30": "Last 30 days", "this-month": "This month", "last-month": "Last month",
  "this-quarter": "This quarter", "last-quarter": "Last quarter", "this-year": "This year", "last-year": "Last year",
};
export const DEFAULT_PERIOD = "this-month";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
/** Today's date in Dubai (UTC+4), as a UTC-midnight Date. */
export const dubaiToday = () => { const t = new Date(Date.now() + 4 * 3600 * 1000); return utc(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); };
const addDays = (d: Date, n: number) => utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n);
const monthRange = (y: number, m: number): [string, string] => [iso(utc(y, m, 1)), iso(utc(y, m + 1, 0))];
const quarterRange = (y: number, q: number): [string, string] => [iso(utc(y, q * 3, 1)), iso(utc(y, q * 3 + 3, 0))];
const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(new Date(`${s}T00:00:00Z`)) === s;

/** The inclusive [from, to] dates for a period string, or null if it isn't one we understand. */
export function periodRange(period: string): [string, string] | null {
  const today = dubaiToday();
  const y = today.getUTCFullYear(), m = today.getUTCMonth(), q = Math.floor(m / 3);
  const monday = addDays(today, -((today.getUTCDay() + 6) % 7));
  switch (period) {
    case "today": return [iso(today), iso(today)];
    case "yesterday": { const d = addDays(today, -1); return [iso(d), iso(d)]; }
    case "this-week": return [iso(monday), iso(addDays(monday, 6))];
    case "last-week": return [iso(addDays(monday, -7)), iso(addDays(monday, -1))];
    case "last-7": return [iso(addDays(today, -6)), iso(today)];
    case "last-30": return [iso(addDays(today, -29)), iso(today)];
    case "this-month": return monthRange(y, m);
    case "last-month": return monthRange(y, m - 1);
    case "this-quarter": return quarterRange(y, q);
    case "last-quarter": return q ? quarterRange(y, q - 1) : quarterRange(y - 1, 3);
    case "this-year": return [`${y}-01-01`, `${y}-12-31`];
    case "last-year": return [`${y - 1}-01-01`, `${y - 1}-12-31`];
  }
  let r: RegExpExecArray | null;
  if ((r = /^(\d{4})$/.exec(period))) return [`${r[1]}-01-01`, `${r[1]}-12-31`];
  if ((r = /^(\d{4})-Q([1-4])$/.exec(period))) return quarterRange(Number(r[1]), Number(r[2]) - 1);
  if ((r = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period))) return monthRange(Number(r[1]), Number(r[2]) - 1);
  if (validDay(period)) return [period, period];
  if ((r = /^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/.exec(period)) && validDay(r[1]) && validDay(r[2]))
    return r[1] <= r[2] ? [r[1], r[2]] : [r[2], r[1]];
  return null;
}

/** A period from the query string and its date range; anything unknown falls back to this month. */
export function cleanPeriod(raw: string | null | undefined): { period: string; from: string; to: string } {
  const range = raw ? periodRange(raw) : null;
  if (range) return { period: raw!, from: range[0], to: range[1] };
  const [from, to] = periodRange(DEFAULT_PERIOD)!;
  return { period: DEFAULT_PERIOD, from, to };
}
