# SWA2-AUD: npm audit review and safe fixes

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | SWA-2 step 4 (ORCA brief, item 4) / Stream 2 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Quentin (verification); Derek is consulted if a backend item touches auth or crypto |
| Effort | high |
| Branch / worktree | `s2/SWA2-AUD-npm-audit` / `.claude/worktrees/SWA2-AUD` |
| Test database | `swa_swa2_aud_test` (local) |
| Depends on | none |

**Objective.** List every `npm audit` warning in `Backend/` and `services-web-app/`, judge which ones actually affect the live site, and apply only the safe, non-breaking fixes. Propose the rest.

The Render build log from 2026-12-06 showed:
- backend: 8 warnings (1 moderate, 6 high, 1 critical);
- frontend: 95 warnings (5 low, 49 moderate, 37 high, 4 critical).

**Scope.**
- In:
  - `npm audit --json` in both folders. Write a table in the handoff for each package: package, severity, advisory, whether it is a runtime or build/dev-only dependency, whether it reaches the live site (the server code, or the browser bundle), the fix available, and whether that fix is breaking.
  - Apply `npm audit fix` only. **Never `--force`.** Change no major versions, and make no manual version edits beyond what `npm audit fix` does.
  - After the fixes:
    - backend `npm test` (local `_test` DB), frontend `npm test -- --watchAll=false` and `npm run build`;
    - `node Backend/src/utils/money.js`;
    - `npm ci` in both folders with Node 24 and npm 11 (Render uses `NODE_VERSION=24`), so the lockfiles still install.
  - For each remaining warning, propose one of: upgrade, override, replace, accept (and why), or deferred to F1 (the Vite migration replaces `react-scripts`, which pulls in most of the frontend warnings).
- Out:
  - Major upgrades.
  - `npm audit fix --force`.
  - New dependencies.
  - Pushing: a push redeploys the live site and needs the user's OK, which Adrian asks for.

**Acceptance criteria.**
1. The handoff has the full table, and the counts before and after for both folders.
2. Every test, the build and the money check pass after the fixes. `npm ci` works on Node 24.
3. Only lockfiles change, plus `package.json` where `npm audit fix` itself changes it. The diff is listed.
4. The remaining warnings each have a recommendation. Anything that reaches the live site and is high or critical is called out first.

---

## Handoff (written by the owner)

- **Summary:** `npm audit fix` (no `--force`, run twice in the frontend) changed **only the two lockfiles**. Backend: 8 -> 1 warnings. Frontend: 95 -> 62. No `package.json` changed, no major version moved, no dependency added. Tests, build, money check and `npm ci` on Node 24.11 / npm 11.6 all pass.
- **Counts, before and after:**

  | folder | before (crit / high / mod / low = total) | after |
  |---|---|---|
  | `Backend/` | 1 / 6 / 1 / 0 = 8 | 0 / 1 / 0 / 0 = **1** |
  | `services-web-app/` | 4 / 37 / 49 / 5 = 95 | 1 / 17 / 40 / 4 = **62** |

- **What reaches the live site, and is high or critical (called out first):**
  1. **`nodemailer` 8.0.11 (server, high, 15 advisories).** Fixed only in 10.x (a major, which the brief forbids). **Does not reach the live site today:** Render runs `EMAIL_DEV_MODE=true`, so `sendEmail` prints to the log and never calls `sendMail`. The code uses only `createTransport` and `sendMail({from,to,subject,html,text})` (no `raw`, attachments or DKIM), so the file-read / SSRF advisories don't apply. The address-parser advisories (a crafted recipient could be misread) will matter once real email is on, because `to` is a user-supplied address (signup, contact form). **Recommendation: upgrade to 10.x before B2 (real event emails) goes live**; the calls we use are stable across the bump. Needs Derek's eye only if it touches auth mail.
  2. **`react-router` / `react-router-dom` 6.30.6 (browser bundle, high / moderate).** The only frontend packages that are shipped to visitors. All 6.x versions are affected; the fix is 7.x (a major). Exposure here is low: the app uses plain `BrowserRouter` (no SSR, no data routers, so the `deserializeErrors` hydration issue doesn't apply), the only query parameters read are a numeric `conversation` id and the reset `token`, and I found no `navigate` or `<Link to>` built from user input (the open-redirect advisories need that). The matchPath ReDoS needs a crafted URL path and only slows the visitor's own tab. **Recommendation: upgrade to 7.x in its own small assignment (Sofia), not urgent.**
- **Everything else (60 frontend warnings) is build or test tooling** that is never shipped in the browser bundle and never runs on the server: `react-scripts` and its tree (`webpack-dev-server`, `webpack-dev-middleware`, `websocket-driver`, `sockjs`, `postcss`, `svgo`/`@svgr/*`, `nth-check`/`css-select`, `serialize-javascript`/`rollup-plugin-terser`/`workbox-build`, `underscore`/`jsonpath`/`bfj`). The dev-server ones apply only to `npm start` on a developer PC. The rest run on Render only during `npm run build`, on our own source and CSS, with no outside input. `npm audit` can't tell, because CRA lists `react-scripts` under `dependencies`. The only "fix" npm offers for them is `react-scripts@0.0.0`, a nonsense downgrade. **Recommendation: defer to F1** (the Vite migration removes `react-scripts` and these warnings with it). Optional meanwhile: an `overrides` entry for `underscore >=1.13.8` clears 3 (underscore, jsonpath, bfj); `npm audit fix` can't, because `jsonpath` pins an old underscore. I did not add it (the brief allows no manual edits).
- **Fixed by `npm audit fix`:** backend: body-parser, ip-address, multer, mysql2, path-to-regexp, proxy-addr, qs. Frontend (34): see the list under the frontend table. These include `multer`, `mysql2`, `express`, `body-parser`, `qs`, `path-to-regexp` (server code, the ones that mattered) in the backend lockfile.

### Backend: remaining warning

Fixed by `npm audit fix` (7): body-parser, ip-address, multer, mysql2, path-to-regexp, proxy-addr, qs

| package | severity | direct dep | in the browser bundle / server code | fix available | advisory | recommendation |
|---|---|---|---|---|---|---|
| nodemailer | high | yes | **YES** | nodemailer@10.6.5 (MAJOR) | Nodemailer: Message-level raw option bypasses disableFileAccess/disableUrlAccess, enabling arbi (+14 more) | upgrade to 10.x (major) before real email is switched on (B2); accept until then: live runs EMAIL_DEV_MODE=true, sendMail is never called |

### Frontend: fixed and remaining warnings

Fixed by `npm audit fix` (34): @babel/core, @babel/plugin-transform-modules-systemjs, @remix-run/router, ajv, baseline-browser-mapping, body-parser, brace-expansion, browserslist, colord, compression, cross-spawn, express, fast-uri, flatted, follow-redirects, form-data, http-proxy-middleware, js-yaml, launch-editor, lodash, minimatch, nanoid, node-forge, path-to-regexp, picomatch, postcss-selector-parser, proxy-addr, qs, rollup, shell-quote, source-map-js, terser, terser-webpack-plugin, ws

| package | severity | direct dep | in the browser bundle / server code | fix available | advisory | recommendation |
|---|---|---|---|---|---|---|
| websocket-driver | critical | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | websocket-driver: Denial of service triggered by malformed Sec-WebSocket-Key1 header (+7 more) | defer to F1 (Vite replaces react-scripts); build-time only |
| @svgr/plugin-svgo | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via svgo | defer to F1 (Vite replaces react-scripts); build-time only |
| @svgr/webpack | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @svgr/plugin-svgo | defer to F1 (Vite replaces react-scripts); build-time only |
| bfj | high | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via jsonpath | override underscore >=1.13.8 (jsonpath pins an old one), or defer to F1 |
| css-select | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via nth-check | defer to F1 (Vite replaces react-scripts); build-time only |
| jsonpath | high | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via underscore | override underscore >=1.13.8 (jsonpath pins an old one), or defer to F1 |
| nth-check | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | Inefficient Regular Expression Complexity in nth-check | defer to F1 (Vite replaces react-scripts); build-time only |
| postcss | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | PostCSS line return parsing error (+4 more) | defer to F1 (Vite replaces react-scripts); build-time only |
| react-router | high | no | **YES** | react-router-dom@7.18.7 (MAJOR) | React Router: Open redirect via backslash in <Link> and useNavigate (CVE-2025-68470 bypass) (+3 more) | upgrade react-router-dom to 7.x (major) in its own assignment; low exposure now (see note) |
| react-scripts | high | yes | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @svgr/webpack, babel-jest | defer to F1 (Vite replaces react-scripts); build-time only |
| rollup-plugin-terser | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via serialize-javascript | defer to F1 (Vite replaces react-scripts); build-time only |
| serialize-javascript | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | Serialize JavaScript is Vulnerable to RCE via RegExp.flags and Date.prototype.toISOString() (+2 more) | defer to F1 (Vite replaces react-scripts); build-time only |
| sockjs | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via uuid, websocket-driver | defer to F1 (Vite replaces react-scripts); build-time only |
| svgo | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | SVGO removeScripts plugin leaves some executable scripts intact (+2 more) | defer to F1 (Vite replaces react-scripts); build-time only |
| underscore | high | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | Underscore has unlimited recursion in _.flatten and _.isEqual, potential for DoS attack | override underscore >=1.13.8 (jsonpath pins an old one), or defer to F1 |
| webpack-dev-middleware | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | webpack-dev-middleware vulnerable to Path Traversal via non-slash-terminated publicPath | defer to F1 (Vite replaces react-scripts); build-time only |
| webpack-dev-server | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | webpack-dev-server users' source code may be stolen when they access a malicious web site with  (+5 more) | defer to F1 (Vite replaces react-scripts); build-time only |
| workbox-build | high | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via glob, rollup-plugin-terser | defer to F1 (Vite replaces react-scripts); build-time only |
| @jest/core | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/reporters, @jest/transform | defer to F1 (Vite replaces react-scripts); build-time only |
| @jest/reporters | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via @jest/transform, glob | defer to F1 (Vite replaces react-scripts); build-time only |
| @jest/test-sequencer | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via jest-runtime | defer to F1 (Vite replaces react-scripts); build-time only |
| @jest/transform | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via babel-plugin-istanbul | defer to F1 (Vite replaces react-scripts); build-time only |
| @typescript-eslint/eslint-plugin | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via @typescript-eslint/parser, @typescript-eslint/type-utils | defer to F1 (Vite replaces react-scripts); build-time only |
| @typescript-eslint/experimental-utils | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via @typescript-eslint/utils, eslint | defer to F1 (Vite replaces react-scripts); build-time only |
| @typescript-eslint/parser | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via eslint | defer to F1 (Vite replaces react-scripts); build-time only |
| @typescript-eslint/type-utils | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via @typescript-eslint/utils | defer to F1 (Vite replaces react-scripts); build-time only |
| @typescript-eslint/utils | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via eslint | defer to F1 (Vite replaces react-scripts); build-time only |
| babel-jest | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/transform, babel-plugin-istanbul | defer to F1 (Vite replaces react-scripts); build-time only |
| babel-plugin-istanbul | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via test-exclude | defer to F1 (Vite replaces react-scripts); build-time only |
| css-minimizer-webpack-plugin | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via serialize-javascript | defer to F1 (Vite replaces react-scripts); build-time only |
| eslint | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via file-entry-cache | defer to F1 (Vite replaces react-scripts); build-time only |
| eslint-config-react-app | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via @typescript-eslint/eslint-plugin, @typescript-eslint/parser | defer to F1 (Vite replaces react-scripts); build-time only |
| eslint-plugin-flowtype | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via eslint | defer to F1 (Vite replaces react-scripts); build-time only |
| eslint-plugin-jest | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via eslint | defer to F1 (Vite replaces react-scripts); build-time only |
| eslint-plugin-testing-library | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via @typescript-eslint/utils, eslint | defer to F1 (Vite replaces react-scripts); build-time only |
| eslint-webpack-plugin | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via eslint | defer to F1 (Vite replaces react-scripts); build-time only |
| file-entry-cache | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via flat-cache | defer to F1 (Vite replaces react-scripts); build-time only |
| flat-cache | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via rimraf | defer to F1 (Vite replaces react-scripts); build-time only |
| fork-ts-checker-webpack-plugin | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via glob | defer to F1 (Vite replaces react-scripts); build-time only |
| glob | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces | defer to F1 (Vite replaces react-scripts); build-time only |
| jest | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/core, jest-cli | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-circus | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via jest-runtime, jest-snapshot | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-cli | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/core, jest-config | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-config | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/test-sequencer, babel-jest | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-jasmine2 | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via jest-runtime, jest-snapshot | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-resolve-dependencies | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via jest-snapshot | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-runner | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/transform, jest-environment-jsdom | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-runtime | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/transform, glob | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-snapshot | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @jest/transform | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-watch-typeahead | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via jest | defer to F1 (Vite replaces react-scripts); build-time only |
| react-dev-utils | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | via fork-ts-checker-webpack-plugin | defer to F1 (Vite replaces react-scripts); build-time only |
| react-router-dom | moderate | yes | **YES** | react-router-dom@7.18.7 (MAJOR) | via react-router | upgrade react-router-dom to 7.x (major) in its own assignment; low exposure now (see note) |
| resolve-url-loader | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via postcss | defer to F1 (Vite replaces react-scripts); build-time only |
| rimraf | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via glob | defer to F1 (Vite replaces react-scripts); build-time only |
| test-exclude | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via glob | defer to F1 (Vite replaces react-scripts); build-time only |
| uuid | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | uuid: Missing buffer bounds check in v3/v5/v6 when buf is provided | defer to F1 (Vite replaces react-scripts); build-time only |
| workbox-webpack-plugin | moderate | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via workbox-build | defer to F1 (Vite replaces react-scripts); build-time only |
| yaml | moderate | no | no (build/test tooling) | yes, non-breaking (not applied by `audit fix`) | yaml is vulnerable to Stack Overflow via deeply nested YAML collections | defer to F1 (Vite replaces react-scripts); build-time only |
| @tootallnate/once | low | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | @tootallnate/once vulnerable to Incorrect Control Flow Scoping | defer to F1 (Vite replaces react-scripts); build-time only |
| http-proxy-agent | low | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via @tootallnate/once | defer to F1 (Vite replaces react-scripts); build-time only |
| jest-environment-jsdom | low | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via jsdom | defer to F1 (Vite replaces react-scripts); build-time only |
| jsdom | low | no | no (build/test tooling) | only `react-scripts@0.0.0` (a nonsense downgrade; not usable) | via http-proxy-agent | defer to F1 (Vite replaces react-scripts); build-time only |

- **Files modified (git diff vs main):** `Backend/package-lock.json`, `services-web-app/package-lock.json` (this assignment file too). No `package.json`.
- **Tests performed, with the exact commands and results:**
  - `cd Backend && npm audit --json` / `cd services-web-app && npm audit --json` before and after (counts above).
  - `cd Backend && npm ci` (Node v24.11.0, npm 11.6.4) -> OK. `npm test` (local DB `swa_swa2_aud_test`) -> **37 tests, 37 pass, 0 fail**. Test DB dropped afterwards (0 left).
  - `node Backend/src/utils/money.js` -> `money.js: all checks passed`.
  - `cd services-web-app && npm ci` -> OK, then `npm run build` (`GENERATE_SOURCEMAP=false`) -> "The build folder is ready to be deployed."
  - Frontend tests: **inside `.claude/worktrees/...` Jest finds 0 tests** (its glob skips dot-directories, so `npm test` says "No tests found" there; not caused by this change). I ran them in a clean copy outside the repo (`git archive HEAD services-web-app`, `npm ci`, `CI=true npm test -- --watchAll=false`) -> **3 suites, 8 tests, all pass**. This copy also proved the committed lockfile installs from scratch.
  - Not run: a Render build. `NODE_VERSION=24` matches the Node I used, but only a real deploy proves it. The lockfile changes are small version bumps inside existing ranges.
- **Outstanding issues:** none blocking. The remaining warnings are listed with a recommendation each.
- **Decisions requiring approval (architecture or business):** (a) upgrade `nodemailer` to 10.x before B2; (b) upgrade `react-router-dom` to 7.x (own assignment); (c) optional `overrides` for `underscore`; (d) the rest waits for F1. All are majors or manual edits, which this brief excluded.
- **New dependencies:** none.
- **Commits and branch:** `s2/SWA2-AUD-npm-audit`, `7e6dd31` (lockfiles) plus this handoff commit. **Not pushed.** A push redeploys the live site and needs the user's OK through Adrian; the lockfile changes then reach Render's build.
- **Recommended next steps:** Quentin verifies (repeat `npm ci`, backend tests, build, the clean-copy frontend tests). Adrian asks the user for the push OK. Then plan the `nodemailer` bump with B2 and the `react-router-dom` 7 bump.

---

## QA verdict: PASS (Quentin, 2026-12-09, handoff commit 2e034f1)

The lockfile-only change is safe to push. I found no defects. I changed no code and wrote nothing to live data. The remaining warnings are judged correctly (details below). Nothing secret was printed.

**1. Only lockfiles changed, nothing major.**
- `git diff b6bda62 HEAD` lists `Backend/package-lock.json`, `services-web-app/package-lock.json` and this file. No `package.json` changed. In both lockfiles the root dependency lists are identical to before.
- I compared every resolved version, old lockfile against new. **No major-version move** in either folder.
- `npm ls --all` after `npm ci` in `Backend/` exits 0, so every installed version satisfies the range of every package that depends on it, `package.json` included.
- Frontend `npm ls` flags one item, `yaml@1.10.2` against `^2.4.2` from a tailwind-side `postcss-load-config`. It is **not new**: `yaml` is the same 1.10.2 in the old lockfile and does not appear in the diff.

**2. Backend runtime changes (what the live site runs).**
- Unchanged: `express` 5.2.1, `bcrypt` 6.0.0, `jsonwebtoken` 9.0.3, `express-rate-limit` 8.5.2, `cors` 2.8.6.
- Bumped within the existing `^` range, all minor or patch:
  - `multer` 2.4.0 → 2.5.0, `mysql2` 3.20.0 → 3.26.4, `nodemailer` 8.0.10 → 8.0.11.
  - `body-parser` 2.2.2 → 2.4.0, `type-is` 2.0.1 → 2.1.0, `qs` 6.15.0 → 6.17.1, `path-to-regexp` 8.3.0 → 8.4.2 (Express 5's router), `proxy-addr` 2.0.7 → 2.0.8, `iconv-lite` 0.7.2 → 0.7.3.
  - `ip-address` 10.2.0 → 10.7.7, `lru.min` 1.1.5, `sql-escaper` 1.3.3 → 1.10.3.
  - Small helpers: `hasown`, `es-object-atoms`, `object-inspect`, `side-channel` and `side-channel-list`.
- Added `content-type` 2.1.0 (nested under `body-parser` and `type-is`). Removed `denque` and `named-placeholders`, which `mysql2` no longer uses.
- The biggest jump is `mysql2` (six minors, and its internals changed), so I tested it beyond the suite (item 4).

**3. Counts, rerun by me** (`npm audit` on the old lockfiles with the project name stripped, and on the new ones):

| folder | before (crit / high / mod / low = total) | after |
|---|---|---|
| `Backend/` | 1 / 6 / 1 / 0 = 8 | 0 / 1 / 0 / 0 = **1** (`nodemailer`) |
| `services-web-app/` | 4 / 37 / 49 / 5 = 95 | 1 / 17 / 40 / 4 = **62** |

Both match the handoff.

**4. Tests, on Node 24.11.0 / npm 11.6.4.**
- `npm ci` in `Backend/`: OK. `npm test` on my own local `swa_swa2_aud_test`: **37 tests, 37 pass, 0 fail**. I dropped the database afterwards.
- `node Backend/src/utils/money.js`: `money.js: all checks passed`.
- Frontend, in a clean copy outside the repo (`git archive HEAD services-web-app`): `npm ci` OK; `CI=true npm test -- --watchAll=false`: **3 suites, 8 tests, all pass**; `npm run build`: "The build folder is ready to be deployed."
- **Extra: the new `mysql2` on the real TiDB Cloud**, which the local suite can't show. Using the `swa_test` login in a throwaway `swa_qa_aud_test` (never `swa_live`), with the app's own pool over verified TLS:
  - `ensure-database` and `migrate.js` applied all 15 migrations, giving 12 tables.
  - `execute` with placeholders works; `DECIMAL(10,2)` reads back as `950.00`; a 200 KB blob round-trips byte for byte; conditional `UPDATE ... WHERE status = ?` returns affectedRows 1 and then 0; a rolled-back transaction leaves no row; `IN (?)` works; the session time zone is `+08:00`.
  - I dropped the database (the test login sees none left).
  - I did **not** run the full 37-test suite on the cluster (request-unit quota; Adrian's brief asked for a local `_test` DB).

**5. Reachability claims check out.**
- **`nodemailer` (the one remaining backend warning):** `emailService.js` calls only `createTransport` and `sendMail({from, to, subject, html, text})`: no `raw`, attachments, DKIM or `list`, so the file-read and URL advisories don't apply. `sendEmail` returns before any of that when `EMAIL_DEV_MODE === "true"`, and `render.yaml` sets it to `"true"`. I did not read Render's dashboard, so I can't confirm the live value beyond the blueprint and Miles's S1 record. The address-parser advisories will apply once real email is on, because `to` comes from sign-up and the contact form. Upgrading to 10.x before B2 is right.
- **`react-router` 6.30.6 and `react-router-dom` 6.30.6 (the only frontend packages shipped to visitors, with `@remix-run/router` 1.23.4):** the app uses only `BrowserRouter` (no data routers, no SSR). Every `navigate()` and `<Link to>` is a fixed path or a fixed prefix with a server-supplied numeric id (`/service/<id>`, `/messages?conversation=<id>`, `/services?<own search>`). I found no target built from a free URL or query value. The only query values read are the `conversation` id and the reset `token`. So the open-redirect advisories need something the app doesn't do. Low exposure, as Miles says. Upgrade to 7.x in its own assignment.
- **The other frontend warnings** are `react-scripts` and its tooling. The frontend changes in the shipped bundle are only `react-router`, `react-router-dom` and `@remix-run/router`; everything else changed is build or test tooling. npm's own "fix" for them is `react-scripts@0.0.0`, so deferring to F1 is right. The optional `underscore` override is a fair idea, and not needed for this PASS.

**Observations (not defects)**
- The audit "runtime" label is meaningless for the frontend, because CRA lists everything under `dependencies`. Judge the frontend by what reaches the bundle, as above.
- Not proven: a Render build on Node 24. `npm ci` and the build pass on Node 24.11 here, but only a real deploy proves Render's. Push only with the user's OK, as the handoff says.
- After the push, a quick site check like step 2c (home, `/api/health`, one admin login, an admin read, a proof opening) is worth doing. I can run it on request.
