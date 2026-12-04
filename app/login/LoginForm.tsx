/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
"use client";

import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";

type Step = "signin" | "change";

const I = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const MailIcon = () => (
  <svg {...I} aria-hidden><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
);
const LockIcon = () => (
  <svg {...I} aria-hidden><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
);
const EyeIcon = () => (
  <svg {...I} aria-hidden><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
);
const EyeOffIcon = () => (
  <svg {...I} aria-hidden>
    <path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="m2 2 20 20" />
  </svg>
);
const ShieldIcon = () => (
  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
  </svg>
);
const Tick = ({ ok }: { ok: boolean }) => (
  <span className={`inline-flex w-4 h-4 items-center justify-center rounded-full text-[10px] font-bold ${ok ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-400"}`}>
    {ok ? "✓" : "•"}
  </span>
);

/** Text field with a leading icon; password fields get a show/hide eye. */
function Field(props: {
  label: string;
  icon: ReactNode;
  type: "email" | "password";
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
  onCaps?: (on: boolean) => void;
}) {
  const [show, setShow] = useState(false);
  const isPassword = props.type === "password";
  const caps = (e: KeyboardEvent<HTMLInputElement>) => props.onCaps?.(e.getModifierState("CapsLock"));
  return (
    <label className="block">
      <span className="text-[12px] font-semibold text-slate-600">{props.label}</span>
      <span className="auth-field mt-1.5">
        <span className="text-slate-400 shrink-0">{props.icon}</span>
        <input
          className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-slate-800 placeholder:text-slate-400"
          type={isPassword && !show ? "password" : isPassword ? "text" : props.type}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          onKeyUp={caps}
          onKeyDown={caps}
          autoComplete={props.autoComplete}
          autoFocus={props.autoFocus}
          placeholder={isPassword ? "••••••••" : "name@nsib.ae"}
          required
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="text-slate-400 hover:text-slate-700 shrink-0 p-0.5 rounded"
            aria-label={show ? "Hide password" : "Show password"}
            title={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </span>
    </label>
  );
}

export default function LoginForm({ title }: { title: string }) {
  const [step, setStep] = useState<Step>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [capsOn, setCapsOn] = useState(false);

  const post = async (url: string, body: object) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))) as {
      ok: boolean;
      error?: string;
      changeRequired?: "first" | "expired";
    };
  };

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await post("/api/auth/login", { email, password });
      if (r.ok) {
        window.location.href = "/";
        return;
      }
      if (r.changeRequired) {
        setNotice(r.error ?? "Please choose a new password.");
        setStep("change");
      } else {
        setError(r.error ?? "Sign-in failed.");
      }
    } catch {
      setError("Couldn't reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const rules = [
    { ok: newPassword.length >= 8, label: "At least 8 characters" },
    { ok: /[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword), label: "Letters and numbers" },
    { ok: !!newPassword && newPassword !== password, label: "Different from the old password" },
    { ok: !!confirm && newPassword === confirm, label: "Both entries match" },
  ];

  const change = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!rules.every((r) => r.ok)) {
      setError("Please meet all the password rules below.");
      return;
    }
    setBusy(true);
    try {
      const r = await post("/api/auth/change-password", { email, currentPassword: password, newPassword });
      if (r.ok) {
        window.location.href = "/";
        return;
      }
      setError(r.error ?? "Couldn't change the password.");
    } catch {
      setError("Couldn't reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const backToSignIn = () => {
    setStep("signin");
    setPassword("");
    setNewPassword("");
    setConfirm("");
    setError(null);
    setNotice(null);
  };

  return (
    <main className="min-h-screen w-screen flex items-center justify-center p-4">
      <div className="widget-glass w-full max-w-[400px] mx-auto overflow-hidden">
        <div className="auth-band h-1.5" />
        <div className="px-7 pt-7 pb-6">
          <div className="flex flex-col items-center text-center mb-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/nsib-logo.png" alt="NSIB" className="w-[64px] h-[64px] object-contain mb-3" />
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">{title}</p>
            <h1 className="brand-title text-[26px] font-extrabold tracking-tight leading-tight mt-1">
              {step === "signin" ? "Welcome back" : "Set a new password"}
            </h1>
            <p className="text-[13px] text-slate-500 mt-1">
              {step === "signin" ? "Sign in to continue" : email}
            </p>
          </div>

          {step === "signin" ? (
            <form onSubmit={signIn} className="flex flex-col gap-4">
              <Field label="Email" icon={<MailIcon />} type="email" value={email} onChange={setEmail}
                autoComplete="username" autoFocus />
              <Field label="Password" icon={<LockIcon />} type="password" value={password} onChange={setPassword}
                autoComplete="current-password" onCaps={setCapsOn} />
              {capsOn && <p className="text-[12px] font-medium text-amber-700 -mt-2">Caps Lock is on</p>}
              {error && <p className="text-[12.5px] text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">{error}</p>}
              <button type="submit" disabled={busy} className="auth-btn mt-1">
                {busy ? "Signing in…" : "Sign in"}
              </button>
            </form>
          ) : (
            <form onSubmit={change} className="flex flex-col gap-4">
              {notice && <p className="text-[12.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">{notice}</p>}
              <Field label="New password" icon={<LockIcon />} type="password" value={newPassword} onChange={setNewPassword}
                autoComplete="new-password" autoFocus onCaps={setCapsOn} />
              <Field label="Confirm new password" icon={<LockIcon />} type="password" value={confirm} onChange={setConfirm}
                autoComplete="new-password" onCaps={setCapsOn} />
              {capsOn && <p className="text-[12px] font-medium text-amber-700 -mt-2">Caps Lock is on</p>}
              <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px] text-slate-600 -mt-1">
                {rules.map((r) => (
                  <li key={r.label} className="flex items-center gap-1.5"><Tick ok={r.ok} />{r.label}</li>
                ))}
              </ul>
              {error && <p className="text-[12.5px] text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">{error}</p>}
              <button type="submit" disabled={busy} className="auth-btn mt-1">
                {busy ? "Saving…" : "Save and continue"}
              </button>
              <button type="button" onClick={backToSignIn}
                className="text-[12.5px] font-semibold text-slate-500 hover:text-slate-800 -mt-1">
                ← Back to sign in
              </button>
            </form>
          )}
        </div>
        <div className="px-7 py-3 border-t border-slate-200/60 bg-white/40 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldIcon />
          <span>NSIB offices only · Password changes every 30 days</span>
        </div>
      </div>
    </main>
  );
}
