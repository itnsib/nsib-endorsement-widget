/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type User = {
  id: number;
  email: string;
  name: string;
  widgets: string[];
  isAdmin: boolean;
  active: boolean;
  mustChange: boolean;
  passwordExpiresAt: string;
};

const WIDGET_LABEL: Record<string, string> = {
  bpdmotor: "BPD Motor", bpdgeneral: "BPD General", bpdim: "BPD IM", bpdgmi: "BPD GMI", amnonmedical: "AM Non-Medical", ammedical: "AM Medical", endorsement: "Endorsement", claims: "Claims", coordinators: "Coordinators", manager: "Manager",
  gmi: "GMI", im: "IM", general: "General", motor: "Motor", data: "Data Management", qc: "QC Feedback", ludheen: "Ludheen Desk", retail: "Retail Data Management", sme: "SME Data Management", shilpa: "Dubai Corporate Sales: Shilpa Team",
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export default function AdminPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [widgets, setWidgets] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [handover, setHandover] = useState<{ email: string; password: string } | null>(null);
  const [form, setForm] = useState({ name: "", email: "", widgets: [] as string[], isAdmin: false });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? `HTTP ${res.status}`);
      return;
    }
    setUsers(json.users);
    setWidgets(json.widgets);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const call = async (url: string, method: string, body?: object) => {
    setError(null);
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
    return json;
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addUser = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await call("/api/admin/users", "POST", form);
      setHandover({ email: form.email.trim().toLowerCase(), password: r.password });
      setForm({ name: "", email: "", widgets: [], isAdmin: false });
    });
  };

  const toggle = (list: string[], k: string) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);

  const input =
    "rounded-lg border border-slate-300 bg-white/90 px-3 py-1.5 text-[13px] outline-none focus:border-slate-500";

  return (
    <main className="min-h-screen w-screen flex justify-center p-3">
      <div className="widget-glass w-full max-w-[900px] mx-auto px-5 py-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/nsib-logo.png" alt="NSIB" className="w-[42px] h-[42px] object-contain" />
            <div>
              <h1 className="brand-title text-[22px] font-extrabold tracking-tight leading-none">Widget users</h1>
              <p className="text-[12px] text-slate-500 mt-1">Who can sign in, and which widgets they can open</p>
            </div>
          </div>
          <a href="/" className="text-[12.5px] font-semibold text-slate-600 hover:text-slate-900">â† Back to widget</a>
        </header>

        {error && <p className="text-[12.5px] text-rose-700 bg-rose-50 rounded-lg px-3 py-2">{error}</p>}

        {handover && (
          <div className="text-[13px] bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
            <p className="font-semibold text-emerald-900">Temporary password for {handover.email}</p>
            <p className="mt-1">
              <code className="text-[15px] font-bold tracking-wide bg-white px-2 py-0.5 rounded">{handover.password}</code>
              <button className="ml-3 text-[12px] font-semibold text-emerald-800"
                onClick={() => navigator.clipboard?.writeText(handover.password)}>Copy</button>
            </p>
            <p className="mt-1 text-[12px] text-emerald-800">
              Share it with the user. They must choose their own password the first time they sign in.
              This is shown only once.
            </p>
            <button className="mt-1 text-[12px] font-semibold text-slate-600" onClick={() => setHandover(null)}>Dismiss</button>
          </div>
        )}

        {/* â”€â”€ Add a user â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <form onSubmit={addUser} className="flex flex-wrap items-end gap-3 bg-white/60 rounded-xl px-4 py-3">
          <label className="text-[11.5px] font-semibold text-slate-600 flex flex-col gap-1">
            Name
            <input className={input} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="text-[11.5px] font-semibold text-slate-600 flex flex-col gap-1">
            Email
            <input className={input} type="email" required value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <div className="text-[11.5px] font-semibold text-slate-600 flex flex-col gap-1">
            Widgets
            <div className="flex flex-wrap gap-x-3 gap-y-1 py-1.5 max-w-[420px]">
              {widgets.map((w) => (
                <label key={w} className="flex items-center gap-1 text-[13px] font-medium text-slate-700">
                  <input type="checkbox" checked={form.widgets.includes(w)}
                    onChange={() => setForm({ ...form, widgets: toggle(form.widgets, w) })} />
                  {WIDGET_LABEL[w] ?? w}
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-1 text-[13px] font-medium text-slate-700 py-1.5">
            <input type="checkbox" checked={form.isAdmin} onChange={(e) => setForm({ ...form, isAdmin: e.target.checked })} />
            Admin
          </label>
          <button type="submit" disabled={busy} className="auth-btn px-4">Add user</button>
        </form>

        {/* â”€â”€ Users â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-500 text-left">
                <th className="px-3 py-2">User</th>
                <th className="px-3 py-2">Widgets</th>
                <th className="px-3 py-2">Password</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const expired = new Date(u.passwordExpiresAt) <= new Date();
                return (
                  <tr key={u.id} className={`border-t border-slate-200/60 ${u.active ? "" : "opacity-50"}`}>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-800">
                        {u.name || "â€“"}
                        {u.isAdmin && <span className="ml-2 text-[10px] font-bold text-white bg-slate-600 rounded-full px-2 py-0.5">ADMIN</span>}
                        {!u.active && <span className="ml-2 text-[10px] font-bold text-white bg-rose-600 rounded-full px-2 py-0.5">DISABLED</span>}
                      </div>
                      <div className="text-[12px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2 flex-wrap">
                        {widgets.map((w) => (
                          <label key={w} className="flex items-center gap-1 text-[12.5px] text-slate-700">
                            <input type="checkbox" checked={u.widgets.includes(w)} disabled={busy}
                              onChange={() => run(() => call(`/api/admin/users/${u.id}`, "PATCH", { widgets: toggle(u.widgets, w) }))} />
                            {WIDGET_LABEL[w] ?? w}
                          </label>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[12px] whitespace-nowrap">
                      {u.mustChange ? (
                        <span className="text-amber-700 font-semibold">Temporary, not yet changed</span>
                      ) : expired ? (
                        <span className="text-rose-700 font-semibold">Expired, changes at next sign-in</span>
                      ) : (
                        <span className="text-slate-600">Expires {fmtDate(u.passwordExpiresAt)}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button className="text-[12px] font-semibold text-slate-600 hover:text-slate-900 mr-3" disabled={busy}
                        onClick={() => run(async () => {
                          if (!confirm(`Reset the password for ${u.email}? They will be signed out.`)) return;
                          const r = await call(`/api/admin/users/${u.id}`, "PATCH", { resetPassword: true });
                          setHandover({ email: u.email, password: r.password });
                        })}>
                        Reset password
                      </button>
                      <button className="text-[12px] font-semibold text-slate-600 hover:text-slate-900 mr-3" disabled={busy}
                        onClick={() => run(() => call(`/api/admin/users/${u.id}`, "PATCH", { active: !u.active }))}>
                        {u.active ? "Disable" : "Enable"}
                      </button>
                      <button className="text-[12px] font-semibold text-rose-700 hover:text-rose-900" disabled={busy}
                        onClick={() => run(async () => {
                          if (!confirm(`Delete ${u.email}? This can't be undone.`)) return;
                          await call(`/api/admin/users/${u.id}`, "DELETE");
                        })}>
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!users.length && (
                <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-400">No users yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
