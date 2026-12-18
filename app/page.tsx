/**
 * Since: 2026-12-04
 * Layout and styling copied from the BPD widgets (Vinodkumar).
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import AccountBar, { SignOutButton } from "@/app/_components/AccountBar";
import {
  DEFAULT_PERIOD, dubaiToday, METRIC_LABEL, METRICS, PRESET_LABEL, PRESETS, periodRange, stageStanding,
  type EndRecord, type EndReport, type Metric,
} from "@/lib/endorsement";

const REFRESH_MS = 10 * 60 * 1000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const money = (n: number | null) => (n ? `AED ${Math.round(n).toLocaleString("en-US")}` : "—");
const day = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1].slice(0, 3)} ${m[1]}` : d || "—";
};
/** An ISO datetime as "17 Dec 2026, 16:11" (Dubai time, as Zoho sends it); "—" if blank. */
const stamp = (s: string) => {
  if (!s) return "—";
  const d = new Date(s);
  if (isNaN(d.getTime())) return day(s);
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" });
};

/** The name of a period, e.g. "This week", "November 2026", "Q3 2026", "Year 2025". */
const periodLabel = (p: string): string => {
  if (p in PRESET_LABEL) return PRESET_LABEL[p as keyof typeof PRESET_LABEL];
  let r: RegExpExecArray | null;
  if ((r = /^(\d{4})$/.exec(p))) return `Year ${r[1]}`;
  if ((r = /^(\d{4})-Q([1-4])$/.exec(p))) return `Q${r[2]} ${r[1]}`;
  if ((r = /^(\d{4})-(\d{2})$/.exec(p))) return `${MONTHS[Number(r[2]) - 1]} ${r[1]}`;
  const range = periodRange(p);
  if (!range) return p;
  const [from, to] = range;
  if (from === to) return "Single day";
  const fy = Number(from.slice(0, 4)), fm = Number(from.slice(5, 7)) - 1;
  if (from.endsWith("-01-01") && to === `${fy}-12-31`) return `Year ${fy}`;
  if (from.endsWith("-01") && to === isoDay(fy, fm + 1, 0)) return `${MONTHS[fm]} ${fy}`;
  return "Custom range";
};
/** The dates a period covers, e.g. "24 Nov 2026 – 30 Nov 2026" (one date for a single day). */
const rangeLabel = (p: string): string => {
  const r = periodRange(p);
  if (!r) return p;
  return r[0] === r[1] ? day(r[0]) : `${day(r[0])} – ${day(r[1])}`;
};
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const isoDay = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
/** One month as weeks (Monday first); null pads the days outside the month. */
const monthGrid = (y: number, m: number): (string | null)[][] => {
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => isoDay(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
};
/** A from/to pair as a period string: one day "yyyy-mm-dd", or "yyyy-mm-dd_yyyy-mm-dd". */
const rangePeriod = (a: string, b: string) => { const [x, y] = a <= b ? [a, b] : [b, a]; return x === y ? x : `${x}_${y}`; };

const CalendarIcon = () => (
  <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="4.5" width="18" height="17" rx="2.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
  </svg>
);

/**
 * Calendar period picker: quick choices on the left, a month calendar on the right.
 * Opens in a portal so the widget's rounded card doesn't clip it.
 */
function PeriodPicker({ period, onChange }: { period: string; onChange: (p: string) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const [view, setView] = useState<{ y: number; m: number }>({ y: 0, m: 0 });
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const today = dubaiToday().toISOString().slice(0, 10);

  const openAt = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setPos({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
    const [from, to] = periodRange(period) ?? periodRange(DEFAULT_PERIOD)!;
    setStart(from); setEnd(to); setHover(null);
    setView({ y: Number(to.slice(0, 4)), m: Number(to.slice(5, 7)) - 1 });
    setOpen(true);
  };
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("resize", close); };
  }, [open]);

  const pickPreset = (p: string) => { onChange(p); setOpen(false); };
  const clickDay = (d: string) => {
    if (!start || end) { setStart(d); setEnd(null); return; }
    if (d < start) { setEnd(start); setStart(d); } else setEnd(d);
  };
  const shift = (n: number) => setView(({ y, m }) => { const t = new Date(Date.UTC(y, m + n, 1)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() }; });
  const wholeMonth = () => { setStart(isoDay(view.y, view.m, 1)); setEnd(isoDay(view.y, view.m + 1, 0)); };

  const lo = start && !end && hover ? (hover < start ? hover : start) : start;
  const hi = start && !end && hover ? (hover < start ? start : hover) : end;
  const draft = start ? rangeLabel(rangePeriod(start, end ?? start)) : "";

  return (
    <>
      <button type="button" className={`period-btn ${open ? "on" : ""}`} onClick={(e) => (open ? setOpen(false) : openAt(e.currentTarget))}
        aria-haspopup="dialog" aria-expanded={open} title="Choose the period">
        <CalendarIcon />
        <span className="flex flex-col items-start leading-tight">
          <span className="period-name">{periodLabel(period)}</span>
          <span className="period-dates">{rangeLabel(period)}</span>
        </span>
        <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="cal-pop" role="dialog" aria-label="Choose the period" style={{ top: pos.top, right: pos.right }}>
            <div className="cal-presets">
              {PRESETS.map((p) => (
                <button key={p} type="button" className={`cal-preset ${period === p ? "on" : ""}`} onClick={() => pickPreset(p)}>{PRESET_LABEL[p]}</button>
              ))}
            </div>
            <div className="cal-main">
              <div className="cal-head">
                <button type="button" className="cal-nav" onClick={() => shift(-12)} aria-label="Previous year">«</button>
                <button type="button" className="cal-nav" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
                <button type="button" className="cal-title" onClick={wholeMonth} title="Select the whole month">{MONTHS[view.m]} {view.y}</button>
                <button type="button" className="cal-nav" onClick={() => shift(1)} aria-label="Next month">›</button>
                <button type="button" className="cal-nav" onClick={() => shift(12)} aria-label="Next year">»</button>
              </div>
              <table className="cal-grid" onMouseLeave={() => setHover(null)}>
                <thead><tr>{WEEKDAYS.map((w) => <th key={w}>{w}</th>)}</tr></thead>
                <tbody>
                  {monthGrid(view.y, view.m).map((week, i) => (
                    <tr key={i}>
                      {week.map((d, j) => {
                        if (!d) return <td key={j} />;
                        const edge = d === lo || d === hi;
                        const inside = lo && hi && d > lo && d < hi;
                        return (
                          <td key={j}>
                            <button type="button" onClick={() => clickDay(d)} onMouseEnter={() => setHover(d)}
                              className={`cal-day ${edge ? "edge" : ""} ${inside ? "in" : ""} ${d === today ? "today" : ""}`}>
                              {Number(d.slice(8))}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="cal-foot">
                <span className="cal-draft">{start && !end ? `${day(start)} – pick the end day` : draft}</span>
                <div className="flex gap-2">
                  <button type="button" className="filter-clear" onClick={() => setOpen(false)}>Cancel</button>
                  <button type="button" className="filter-done" disabled={!start}
                    onClick={() => { onChange(rangePeriod(start!, end ?? start!)); setOpen(false); }}>Apply</button>
                </div>
              </div>
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

/** First letter of the enquiry name, A–Z, or "#" for anything else. */
const initial = (r: EndRecord) => { const c = (r.enquiry ?? "").trim().charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };

type Pick = { metric: Metric; person?: string };

/** Created / Ongoing / Closed per handler for the chosen period. */
function EndView({ refreshKey, onLoaded }: { refreshKey: number; onLoaded: (at: string | null, failed: boolean) => void }) {
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [data, setData] = useState<EndReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [opened, setOpened] = useState<Pick | null>(null);
  const closeOpened = useCallback(() => setOpened(null), []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    const params = new URLSearchParams({ period });
    if (refreshKey) params.set("refresh", "1");
    fetch(`/api/endorsement?${params}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
        if (!live) return;
        setData(body as EndReport);
        setError(null);
        onLoaded((body as EndReport).generatedAt, false);
      })
      .catch((e) => { if (live) { setError(e instanceof Error ? e.message : "Failed to load"); onLoaded(null, true); } })
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [refreshKey, period, onLoaded]);

  /** A number cell. Zeros render a plain dash (nothing to open). */
  const cell = (n: number, metric: Metric, person?: string, strong = false) =>
    n ? (
      <button type="button" className="tl-cell" onClick={() => setOpened({ metric, person })} title="Show the endorsements">
        <span className={`tl-count ${strong ? "strong" : ""}`}>{n.toLocaleString("en-US")}</span>
      </button>
    ) : <span className="text-slate-300">—</span>;

  return (
    <div className="flex flex-col flex-1 min-h-0 px-3 pb-3">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 py-2">
        <div className="biz-toggle">
          {METRICS.map((k) => (
            <span key={k} className="biz-btn active" style={{ cursor: "default" }}>
              {METRIC_LABEL[k]}
              {data && <span className="count">{data.total[k].toLocaleString("en-US")}</span>}
            </span>
          ))}
        </div>
        <PeriodPicker period={period} onChange={setPeriod} />
      </div>
      <p className="shrink-0 -mt-1 pb-1 text-[11px] font-medium text-slate-400">
        Created &amp; Closed follow the period (Closed = completed in the period) · Ongoing is the live backlog (open now, all dates)
      </p>
      {error && <div className="shrink-0 m-1 px-3 py-4 text-[12px] text-rose-700 bg-rose-50/80 rounded-lg">Could not load the data: {error}</div>}
      {loading && !data && (
        <div className="flex flex-col items-center justify-center gap-2 py-12">
          <div className="logo-spinner" aria-label="Loading"><span className="logo-spinner-ring" /><span className="logo-spinner-logo" /></div>
          <p className="loader-text text-[12px] font-semibold">Fetching endorsement data…</p>
        </div>
      )}
      {loading && data && <p className="shrink-0 pb-1 text-[11.5px] font-semibold text-amber-600">Updating…</p>}
      {data && (
        <div className="leads-block dm-scroll flex-1 min-h-0" style={{ overflow: "auto" }}>
          <table className="dm-table leads-table tl-table">
            <thead>
              <tr>
                <th>Endorsement Processor</th>
                <th className="tl-ongoing">Created</th>
                <th className="tl-confirmed">Ongoing</th>
                <th className="tl-lost">Closed</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td className="tl-ongoing">{cell(r.created, "created", r.name)}</td>
                  <td className="tl-confirmed">{cell(r.ongoing, "ongoing", r.name)}</td>
                  <td className="tl-lost">{cell(r.closed, "closed", r.name)}</td>
                </tr>
              ))}
              <tr className="grand">
                <td>Grand Total</td>
                <td className="tl-ongoing">{cell(data.total.created, "created", undefined, true)}</td>
                <td className="tl-confirmed">{cell(data.total.ongoing, "ongoing", undefined, true)}</td>
                <td className="tl-lost">{cell(data.total.closed, "closed", undefined, true)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {opened && <EndPopup pick={opened} period={period} onClose={closeOpened} />}
    </div>
  );
}

/** Pop-up listing the endorsements behind one number; each opens its record in Zoho. */
function EndPopup({ pick, period, onClose }: { pick: Pick; period: string; onClose: () => void }) {
  const [result, setResult] = useState<{ total: number; records: EndRecord[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [stages, setStages] = useState<Set<string>>(new Set());
  const [letter, setLetter] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const isOngoing = pick.metric === "ongoing";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (filterOpen) setFilterOpen(false); else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, filterOpen]);

  useEffect(() => {
    const params = new URLSearchParams({ period, metric: pick.metric });
    if (pick.person) params.set("person", pick.person);
    let live = true;
    fetch(`/api/endorsement/records?${params}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
        if (live) setResult(body);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Failed to load"));
    return () => { live = false; };
  }, [pick, period]);

  /** Stages present in this list, with how many sit in each (most first). */
  const stageCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of result?.records ?? []) { const s = r.stage || "No stage"; m.set(s, (m.get(s) ?? 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [result]);
  const letters = useMemo(() => new Set((result?.records ?? []).map(initial)), [result]);
  const filterCount = stages.size + (letter ? 1 : 0);
  const toggleStage = (s: string) => setStages((prev) => { const n = new Set(prev); if (n.has(s)) n.delete(s); else n.add(s); return n; });
  const clearFilters = () => { setStages(new Set()); setLetter(null); };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (result?.records ?? []).filter((r) =>
      (!stages.size || stages.has(r.stage || "No stage")) &&
      (!letter || initial(r) === letter) &&
      (!q || [r.enquiry, r.endorsementNo, r.number, r.type, r.provider, r.stage].some((v) => (v ?? "").toLowerCase().includes(q))));
  }, [result, query, stages, letter]);
  const narrowed = Boolean(query.trim()) || filterCount > 0;

  const scope = isOngoing
    ? "Open now (all dates)"
    : (/^\d{4}(-\d{2}|-Q\d)?$/.test(period) ? periodLabel(period) : `${periodLabel(period)} (${rangeLabel(period)})`);
  const where = [pick.person ?? "All handlers", METRIC_LABEL[pick.metric], scope].join(" · ");

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-900/30 backdrop-blur-[2px]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Endorsements: ${where}`}
        className="clients-pop w-full max-w-[980px] max-h-[82vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}>
        <div className="clients-head flex items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold truncate text-[#111827]">Endorsement — {METRIC_LABEL[pick.metric].toLowerCase()}</div>
            <div className="text-[12px] text-slate-500 mt-0.5">
              {where}
              {result ? (narrowed
                ? ` · ${shown.length.toLocaleString("en-US")} of ${result.total.toLocaleString("en-US")} match`
                : ` · ${result.total.toLocaleString("en-US")} ${result.total === 1 ? "endorsement" : "endorsements"}`) : ""}
            </div>
          </div>
          <button onClick={onClose} className="shrink-0 text-slate-400 hover:text-slate-700 text-[22px] leading-none px-1" aria-label="Close">×</button>
        </div>

        {result && result.total > 0 && (
          <div className="px-5 pb-2.5 flex items-center gap-2">
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search enquiry, endorsement no, type, insurer…"
              aria-label="Search endorsements" className="clients-search flex-1 min-w-0" />
            <div className="relative shrink-0">
              <button type="button" onClick={() => setFilterOpen((o) => !o)}
                className={`filter-btn ${filterCount ? "on" : ""}`} aria-expanded={filterOpen} aria-label="Filter">
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 4h18l-7 8.5V19l-4 2v-8.5L3 4z" />
                </svg>
                Filter
                {filterCount > 0 && <span className="filter-count">{filterCount}</span>}
              </button>
              {filterOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setFilterOpen(false)} />
                  <div className="filter-panel" role="dialog" aria-label="Filter endorsements">
                    <div className="filter-title">Stage</div>
                    <div className="filter-stages">
                      {stageCounts.map(([s, n]) => (
                        <label key={s} className="filter-stage">
                          <input type="checkbox" checked={stages.has(s)} onChange={() => toggleStage(s)} />
                          <span className="flex-1">{s}</span>
                          <span className="text-slate-400">{n}</span>
                        </label>
                      ))}
                    </div>
                    <div className="filter-title mt-3">Enquiry name starts with</div>
                    <div className="filter-letters">
                      {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"].map((c) => (
                        <button key={c} type="button" disabled={!letters.has(c)}
                          className={`filter-letter ${letter === c ? "on" : ""}`}
                          onClick={() => setLetter((l) => (l === c ? null : c))}>{c}</button>
                      ))}
                    </div>
                    <div className="flex justify-between items-center mt-3">
                      <button type="button" className="filter-clear" onClick={clearFilters} disabled={!filterCount}>Clear all</button>
                      <button type="button" className="filter-done" onClick={() => setFilterOpen(false)}>Done</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div className="overflow-auto border-t border-slate-200/70">
          {error && <div className="m-4 px-3 py-3 text-[12px] text-rose-700 bg-rose-50 rounded-lg">Could not load: {error}</div>}
          {!result && !error && (
            <div className="flex flex-col items-center justify-center gap-2 py-12">
              <div className="logo-spinner" aria-label="Loading"><span className="logo-spinner-ring" /><span className="logo-spinner-logo" /></div>
              <p className="loader-text text-[12px] font-semibold">Fetching…</p>
            </div>
          )}
          {result && (
            <table className="clients-table">
              <thead>
                <tr>
                  <th>Endorsement Date</th>
                  <th>Endorsement No</th>
                  <th>Enquiry Name</th>
                  <th>Type</th>
                  <th>Endorsement Number</th>
                  <th className="num">Premium</th>
                  <th>Stage</th>
                  <th>Last Modified</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={`${r.link}-${i}`} className="cursor-pointer" onClick={() => window.open(r.link, "_blank", "noopener")} title="Open in Zoho CRM">
                    <td className="whitespace-nowrap">{day(r.date)}</td>
                    <td className="whitespace-nowrap">{r.endorsementNo || "—"}</td>
                    <td className="name">{r.enquiry || "(no name)"}</td>
                    <td className="whitespace-nowrap">{r.type || "—"}</td>
                    <td className="whitespace-nowrap">{r.number || "—"}</td>
                    <td className="num whitespace-nowrap">{money(r.premium)}</td>
                    <td><span className={`status-pill stand-${stageStanding(r.stage)}`}>{r.stage || "No stage"}</span></td>
                    <td className="whitespace-nowrap">{stamp(r.lastModified)}</td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr><td colSpan={8} className="py-6 text-center text-slate-400">No endorsements match.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function Page() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const onLoaded = useCallback((at: string | null, didFail: boolean) => {
    setLoading(false); setFailed(didFail); if (at) setUpdatedAt(at);
  }, []);
  const refresh = useCallback(() => { setLoading(true); setRefreshKey((n) => n + 1); }, []);

  useEffect(() => { const t = setInterval(refresh, REFRESH_MS); return () => clearInterval(t); }, [refresh]);

  const updated = updatedAt
    ? new Date(updatedAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <main className="h-screen w-full flex items-center justify-center p-2 sm:p-3">
      <div className="widget-glass w-full min-w-0 max-w-[1240px] max-h-full mx-auto flex flex-col overflow-hidden">
        <header className="shrink-0 px-5 pb-1.5">
          <div className="header-top relative -mx-5 px-5 py-4 sm:py-5">
            <div className="header-aurora" aria-hidden>
              <span className="glow g1" /><span className="glow g2" /><span className="glow g3" />
            </div>

            {/* Soft rounded squares that echo the badge, fanning to the right behind the title */}
            <div className="logo-echo" aria-hidden>
              <span className="e1" /><span className="e2" />
            </div>

            <div className="flex items-center gap-3 sm:gap-4">
              <div className="logo-badge shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/nsib-logo.png" alt="NSIB" className="logo-badge-img" />
              </div>

              <div className="min-w-0 flex-1">
                <h1 className="dm-title text-[20px] sm:text-[30px] font-extrabold tracking-tight leading-tight">
                  Endorsement
                </h1>
                <p className="text-[11px] sm:text-[13px] font-medium text-slate-500 mt-0.5 sm:mt-1 truncate">
                  Endorsements created and ongoing, per handler
                  {updated ? ` · Updated ${updated}` : ""}
                </p>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
                <span className={`live-badge ${failed ? "error" : ""}`} title={failed ? "Connection error" : "Live Sync"}>
                  <span className={`pulse-dot ${failed ? "error" : ""}`} aria-hidden />
                  <span className="live-text">{failed ? "Offline" : "Live"}</span>
                </span>
                <span className="live-divider" aria-hidden />
                <button onClick={refresh} disabled={loading} className="refresh-plain" aria-label="Refresh" title="Refresh">
                  <span className={`refresh-icon ${loading ? "spinning" : ""}`}>
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" />
                    </svg>
                  </span>
                </button>
                <SignOutButton />
              </div>
            </div>
          </div>
        </header>

        <div className="relative min-w-0 flex-1 min-h-0 flex flex-col pt-2">
          <EndView refreshKey={refreshKey} onLoaded={onLoaded} />
        </div>

        <div className="shrink-0"><AccountBar /></div>
      </div>
    </main>
  );
}
