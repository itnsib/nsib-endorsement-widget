/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
"use client";

import { useEffect, useState } from "react";

type Me = { name: string; email: string; isAdmin: boolean; passwordExpiresAt: string };

const DAY_MS = 24 * 60 * 60 * 1000;

const signOut = async () => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.href = "/login";
};

/** Round sign-out button for the header, beside Refresh (same style, widget colour). */
export function SignOutButton() {
  return (
    <button onClick={signOut} className="refresh-pill icon-only" aria-label="Sign out" title="Sign out">
      <span className="refresh-icon">
        <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
          strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        </svg>
      </span>
    </button>
  );
}

/** Signed-in user, password-expiry reminder and Users (admins) — under the widget. */
export default function AccountBar() {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => {
        // Session gone (signed out elsewhere, password expired, access removed): back to sign-in.
        if (r.status === 401) window.location.href = "/login";
        return r.ok ? r.json() : null;
      })
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  if (!me) return null;

  const daysLeft = Math.ceil((new Date(me.passwordExpiresAt).getTime() - Date.now()) / DAY_MS);

  return (
    <div className="px-5 py-2 text-[11px] text-slate-500 flex items-center justify-between gap-3 border-t border-slate-200/50">
      <span className="truncate">
        Signed in as <span className="font-semibold text-slate-700">{me.name || me.email}</span>
        {daysLeft <= 5 && (
          <span className="ml-2 font-semibold text-amber-700">
            · Password expires in {daysLeft} day{daysLeft === 1 ? "" : "s"}
          </span>
        )}
      </span>
      {me.isAdmin && (
        <a href="/admin" className="font-semibold text-slate-600 hover:text-slate-900 shrink-0">
          Users
        </a>
      )}
    </div>
  );
}
