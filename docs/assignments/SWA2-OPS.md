# SWA2-OPS: Dashboard steps S0–S3, done in the agent's own browser

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | SWA-2 security fixes, steps 1b and 2b–2e / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Quentin checks the site after S1 and verifies everything in SWA-2 step 6. Derek supplies the login files (SWA2-DB) |
| Effort | high |
| Branch / worktree | none (no repo changes). Record evidence in this file on `main` through Adrian, or on branch `s10/SWA2-BK-live-backup` if you prefer |
| Depends on | S0: nothing. S1: SWA2-DB handoff (the `tidb-app.env` file exists and is proven) |

**Objective.** Do the click steps S0–S3 from `docs/assignments/SWA-2.md` for the user, in your own browser, under the guardrails in ORCA's decisions brief §2 (`C:\Users\liwan\GRAND-ORCHESTRATOR\briefs\SWA-2-decisions-2026-12-09.md`). Read both documents first.

**Guardrails (from the user; not negotiable).**
- **Use a browser that your own session controls.** For example, a headed Playwright Chromium with its own profile, kept outside the repo, under `%USERPROFILE%\.swa\` or your scratch folder. Never take over the user's desktop or their own browser.
- **The user signs in himself** in that window: Render, TiDB Cloud and the site. Never ask for, type or store his sign-in passwords.
- **Secrets never enter your transcript.**
  - Fill the `TIDB_USER` and `TIDB_PASSWORD` values straight from `%USERPROFILE%\.swa\tidb-app.env` into the field: either the browser script reads the file and fills it, or a non-printing clipboard pipe followed by a paste and a clipboard clear.
  - Never `cat`, echo or quote a secret, and never print a page's text while a secret is in it.
  - Never take a screenshot while a secret is visible: not after pasting, and not while the TiDB reset dialog is open.
  - Use Render's own **Generate** for `JWT_SECRET`.
- **Before each Save or Reset**, tell the user in one line what will change, and wait for his "go" in your chat. The user talks to you directly here (CLAUDE.md §8). The S1 Save redeploys the live site.
- **S2:** if TiDB shows the new root password, don't screenshot it or read it, and don't store it. If you can't finish without seeing it, the user clicks that one button himself.
- **S3:** the user types the new admin password himself, or uses his password manager. You only bring him to the field.
- **Stop on anything unexpected**: a screen that doesn't match, a failed deploy, a card request. Report it to Adrian.

**Update from the user (2026-12-09, directly to Adrian).** "dont use chrome use brave browser just open one and do the sign in stuff and clicks for me".
- Use **Brave** (`C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe`), driven by your automation, in its own window with a separate profile. Don't touch the user's own Brave windows or profile.
- You do all the navigation and clicks, including the "Sign in" and "Continue with GitHub" buttons. The user only types his own account passwords and 2FA codes, or lets his password manager fill them. You never see, type or store them.

**Order.**
1. **S0 now:** set up the browser. Have the user sign in to TiDB Cloud. Read the cluster's Backup page: does TiDB keep automatic backups, and for how long? Change nothing. A screenshot is fine here, since no secret is on that page.
2. **S1 after Adrian says SWA2-DB passed:** in Render, set `TIDB_USER` and `TIDB_PASSWORD` from the file and Generate a new `JWT_SECRET`. Wait for the user's go, then Save. Watch the deploy until it is **Live**, then message Adrian, who sends Quentin to check the site.
3. **S2 after Quentin's site check passes:** in TiDB, use Reset password on root. Wait for the user's go first. Store the new password nowhere.
4. **S3:** bring the user to `worksforyou.onrender.com/profile`. He changes the admin password himself. If `/profile` has no password section for the admin, stop.

**Deliverables.** A handoff below, with for each step: what was done, the time, and the evidence (Render deploy status, screenshots taken only when no secret is visible). Also note where the browser profile lives and whether you've closed it.

**Out of scope.** Any other Render or TiDB setting, any deletion, pushes.

---

## Handoff (written by the owner)

- **S0 (2026-12-09, Miles, recorded by Adrian):** done; nothing changed. TiDB Starter cluster `serviceswebapp` keeps **automatic daily backups at 18:00 UTC, kept for about 24 hours**. Only one was listed: 2026-12-08 18:00 UTC, Succeeded, expiring 2026-12-09 18:00 UTC. So TiDB's own net covers one day, and our `swa_live` dumps (SWA2-BK) are the longer-lived copy. The Brave window (profile `%USERPROFILE%\.swa\brave-profile`, CDP port 9334) stays open on the cluster. The screenshot (no secrets) is in Miles's scratchpad.
- **S1 (2026-12-09, Miles, after the user's "go"; recorded by Adrian):**
  - Render env saved. `TIDB_USER` and `TIDB_PASSWORD` were filled from `tidb-app.env`; the values were compared in code and never printed.
  - `JWT_SECRET`: Render offers Generate only on new rows, so Miles generated a value on a new row, moved it into `JWT_SECRET` and discarded the spare row. Afterwards the env has the same 11 keys as before, and nothing extra.
  - Redeploy trigger "Environment updated" took 2m4s and is Live on commit `34c96da`, so no code changed. `/api/health` and the home page return 200.
  - The start command runs `ensure-database` and the migrations on the new login before the server starts, so the app login works.
  - Every session was signed out, and the login limiter reset on the redeploy.
- **S2 (2026-12-09, Miles, after the user's "go"):**
  - First root reset: TiDB Connect > Reset Password > "Sure, reset it". The old root login is refused (`ER_ACCESS_DENIED_ERROR`, tested from this PC). The site was unaffected (`/api/health` 200, it runs on the `app` login).
  - **The slip (guardrail breach):** after the reset, Miles's check script printed the dialog text; the masking regex missed it, so the **new root password (16 characters) went into Miles's Orca chat transcript**. It was not copied anywhere, not screenshotted, and the page was reloaded (TiDB never shows it again). Miles reported it to Adrian at once.
  - **Second root reset ("blind"), approved by Adrian and the user's "go":** the same click sequence by fixed roles only, no page text, DOM, accessibility tree or screenshot read from clicking Reset until the page was reloaded; errors print only the step name and exception type. It ran without failure and the dialog was gone after the reload. The leaked value is therefore replaced, and the new root password has never been seen or stored. It could not be proved by trying the leaked value (ruled out). Evidence afterwards: `/api/health` 200 and the home page 200.
  - Fix for the future: Miles's browser scripts no longer print page text near secrets; they print counts, labels or step names only. The second root password is stored nowhere, as planned.
  - Residual: the first (leaked) password exists in Miles's session log until that log is cleaned up; it is now invalid.
- **S3 (2026-12-09):** the admin view has no profile link, so Miles pointed the tab straight at `/profile`. It stayed on `/profile` for the signed-in admin and showed a "Change password" button. The user typed the current and new password himself; Miles read no field and took no screenshot. The user confirmed the change worked.
- **Sign-out and close (2026-12-09, Adrian's order):** Brave's account menu "Sign out" on Render and on TiDB Cloud (both revisited and land on their login pages). The site has a stateless token in browser storage; its local and session storage were cleared in that profile and `/profile` now redirects to `/login`. The Brave window was closed. **The profile folder `%USERPROFILE%\.swa\brave-profile` is kept** until the S4 cleanup with the user's OK; the older `%USERPROFILE%\.swa\browser-profile` (Chromium, signed in to nothing) is also still there for the same cleanup. Scratch scripts and screenshots from the browser work were removed from the temp folder.

---

## QA verdict: PENDING
