# nsib-endorsement-widget

**Since:** 2026-12-04 · Shares the shell (header, sign-in, period picker, deals pop-up) with the BPD
widgets, but a different data source: the Zoho **`Endorsment`** module (Zoho's spelling), not
Quotations/Deals. Theme is **pink/fuchsia**.

Desktop widget for the endorsement team. Three columns per handler:

- **Created** — endorsements whose *Endorsement Date* falls in the chosen period (matches the Zoho
  **"IT Endorsement"** report, filtered by Endorsement Date), counted under *Endorsement Processing
  by* (`Handler`).
- **Ongoing** — a **live backlog**: endorsements NOT in a finished stage. This **ignores the period**
  (it is "open right now") and matches the Zoho **"IT Endorsement_ongoing"** report. Finished stages
  are: *Endorsement Process completed, closed, Request Withdrawn by the client, Rejected by Insurance
  Company, No Response from client and Sales.*
- **Closed** — no Zoho source yet, so always shown blank.

Only the India endorsement team is shown — **Sameeksha, Keerthan, Hardhika** — no Dubai handlers.

One row per handler, busiest first, with a Grand Total. Every Created/Ongoing number opens the
endorsements behind it, each linking to Zoho. Gated by office-IP allow-list (`middleware.ts`) **and**
sign-in (`lib/auth.ts`); a user needs `endorsement` in their `widgets` (or be an admin) to open it.

## Run

```
npm install
cp .env.example .env.local   # then fill in the same secrets as the other widgets
npm run dev        # http://localhost:3077
```

The `.env.example` is the same shape as the other widgets (DATABASE_URL, ZOHO_CLIENT_ID/SECRET,
ZOHO_DC=ae). No insurance-type or module env var — the module and filters live in code.
