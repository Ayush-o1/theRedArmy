# Product improvement plan (1.1)

Branch: `feat/theredarmy-product-experience`. Research and the audit behind each phase: [research-and-design-audit.md](research-and-design-audit.md).

Rules for every phase:

- No backend behaviour change except the one listed in Phase 5.
- No schema change and no new runtime dependency.
- The strict CSP stays.
- Every phase ends with lint, format check and the relevant tests passing.

| Phase | Name                                     | Status |
| ----- | ---------------------------------------- | ------ |
| 0     | Research and technical audit             | Done   |
| 1     | Positioning and information architecture | Done   |
| 2     | Design system                            | Done   |
| 3     | Public website                           | Done   |
| 4     | Application frontend                     | Done   |
| 5     | Workflows and feedback states            | Done   |
| 6     | Documentation                            | Done   |
| 7     | Accessibility, performance, responsive   | Done   |
| 8     | Integration testing and production check | Done   |
| 9     | GitHub, release and deployment           | Done   |

## Phase 0 — Research and technical audit

- **Objective:** understand the product, the competition and the current quality before changing anything.
- **Problem:** design decisions would otherwise be guesses.
- **Solution:**
  - Study five products' sites, docs and result views.
  - Audit all 12 app pages with axe, overflow checks and screenshots.
  - Run Lighthouse on production.
- **Files:** `docs/research-and-design-audit.md`, this file.
- **Acceptance:** findings are measured and sourced; each later phase traces back to a finding.

## Phase 1 — Positioning and information architecture

- **Objective:** one clear job per surface, and navigation that matches real workflows.
- **Problem:**
  - Docs had no entry point.
  - The runs page mixed setup and results.
  - The website and app looked like two products.
- **Solution:**
  - **Website:** explains the product and links to the app, the docs and GitHub.
  - **App:** the project sidebar stays (Runs, Prompts, Test suites, Providers, Settings & CI). The runs page leads with history; "New run" becomes a disclosure.
  - **Docs:** `docs/README.md` becomes the index, grouped by task.
- **Acceptance:** every page reachable within two clicks of the project sidebar or the website navigation; docs index lists every document.

## Phase 2 — Design system

- **Objective:** one set of tokens and component rules for both surfaces.
- **Problem:** separate palettes (blue app, red site); ad-hoc inline colours in views.
- **Solution:**
  - **`public/css/tokens.css`:** colour, type, spacing, radius, focus and status tokens. The app loads it; the website build copies it.
  - **App stylesheet:** rewritten against those tokens, covering buttons, inputs, tables, badges, disclosure, toolbar, diff, checklist and live region.
  - **Reference:** documented in `docs/design-system.md`.
- **Files:** `public/css/tokens.css`, `public/css/app.css`, `site/styles.css`, `site/index.html`, `docs/design-system.md`.
- **Acceptance:** no hard-coded colours in views; 4.5:1 contrast for text and 3:1 for UI; 24 px minimum targets.
- **Tests:** axe colour-contrast and target-size rules.

## Phase 3 — Public website

- **Objective:** a recruiter or developer understands the product in a minute and finds the app, docs and code.
- **Problem:**
  - Mobile performance 70 (paint-heavy decoration).
  - `robots.txt` was unreadable to tools.
  - Screenshots predate the redesign.
  - Brand differs from the app.
- **Solution:**
  - Shared tokens; remove the gradient grid and header blur.
  - New screenshots of the redesigned app.
  - Sections:
    - a "where it explains a failure" product tour;
    - getting started;
    - a self-hosting note;
    - accurate footer links (release, changelog).
  - CSP `connect-src 'self'`.
- **Files:** `site/*`, `scripts/capture-screenshots.js`, `docs/images/*`.
- **Acceptance:** Lighthouse mobile performance ≥ 95, accessibility 100, SEO 100; no broken links.
- **Tests:** link check, axe, Lighthouse, three viewports.

## Phase 4 — Application frontend

- **Objective:** results that explain themselves.
- **Problem:** see audit UX problems 1–4, 6 and 8.
- **Solution:**
  - **Run page:**
    - The first failing check is shown inline for each case.
    - Cases that regressed are marked and filterable; the data comes from the existing compare endpoint.
    - The live queue breakdown (pending/running/done) is shown while a run is active.
  - **Comparison page:** a word-level diff of baseline and new output, plus the failed checks on each side; unchanged passing cases stay hidden.
  - **Runs page:** history first, with filters (status, prompt, suite) through the existing API parameters; the "New run" disclosure.
  - **Shell:**
    - red brand mark;
    - skip link;
    - a docs link;
    - a title per page;
    - focus moved to the heading after navigation.
- **Files:** `public/index.html`, `public/js/layout.js`, `public/js/router.js`, `public/js/components.js`, `public/js/diff.js` (new), `public/js/views/*.js`.
- **Acceptance:** every existing workflow still works (e2e journey passes); no page overflows at 375 px.
- **Tests:**
  - updated e2e journey;
  - a new e2e test for filters and the diff;
  - unit tests for the diff algorithm.

## Phase 5 — Workflows and feedback states

- **Objective:** a new user reaches a meaningful run quickly; every action gives feedback.
- **Problem:** three setup pages with no example; a checklist that only lists what is missing; a console error on every logged-out load.
- **Solution:**
  - **Getting-started checklist:** shows done and to-do steps.
  - **"Create the example project":** builds the demo through the public API, as the signed-in user.
  - **Run progress:** announced through a polite live region.
  - **Session probe:** a new `GET /api/auth/session` returns `200 {user: null}` when logged out. This is the only backend change; `/api/auth/me` is unchanged.
- **Files:** `public/js/views/projects.js`, `public/js/sample.js` (new), `public/js/session.js`, `src/modules/auth/auth.routes.js`, `docs/api.md`.
- **Acceptance:** sign up, create the example, start a run and see the regression without typing any configuration.
- **Tests:** integration test for `/api/auth/session`; e2e test of the example-project flow.

## Phase 6 — Documentation

- **Objective:** docs a developer can navigate without knowing file names.
- **Problem:**
  - No index.
  - Operations knowledge was scattered across deployment and setup.
  - Design rules were undocumented.
- **Solution:**
  - **`docs/README.md`:** index grouped by task (start, understand, operate, contribute, background).
  - **New documents:**
    - `operations.md`: runbook for deploys, logs, restarts, keys, the proxy check, database exposure checks and incident steps;
    - `design-system.md`;
    - this plan and the audit.
  - **Existing documents:** updated where behaviour changed (API, testing, architecture, frontend notes in the learning guide).
  - **File names kept:** existing names stay so that published links keep working.
- **Acceptance:** every command and variable cross-checked against the code; internal link check passes.

## Phase 7 — Accessibility, performance and responsive engineering

- **Objective:** meet the targets in the audit and keep them.
- **Solution:**
  - **Playwright + axe** on all app pages and the website (WCAG 2.0–2.2 A/AA tags).
  - **Keyboard walkthrough** of the main journey.
  - **Overflow checks** at 1360, 820 and 375 px.
  - **Browser coverage:** Firefox and WebKit runs (local, opt-in via `PW_ALL_BROWSERS=1`; CI runs Chromium).
  - **Lighthouse** before and after.
- **Acceptance:** axe reports no violations; no overflow; Lighthouse targets met.

## Phase 8 — Integration testing and production verification

- **Objective:** prove nothing regressed.
- **Solution:**
  - Run the full suite: unit, integration, e2e with axe, lint, format, audit.
  - Docker build.
  - After the merge, verify production: the smoke test, the live app walkthrough, and Lighthouse on production.
- **Acceptance:** all green; production verified on the merged commit.

## Phase 9 — GitHub, release and deployment

- **Objective:** ship it properly under the owner's identity.
- **Solution:**
  - **Pull request:** a PR into `main`, merged only when the required `test` check passes. Render auto-deploys.
  - **Release:** v1.1.0. New user-facing features (example project, filters, diff, regression markers) and an additive API endpoint make this a minor release under SemVer.
  - **Changelog and README:** updated `CHANGELOG.md` and README links.
- **Acceptance:** release published on the deployed commit; README and GitHub "About" links verified.

## Results

Measured on the feature branch before the merge. The production measurements after the merge (PR #6, release v1.1.0) are in [deployment.md](deployment.md#release-11-commit-2fa21fc-2026-11-28); on production, website mobile performance went from 70 to 99, and app accessibility and best practices from 96 to 100.

| Check                                 | Before                                                                    | After                                                         |
| ------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------- |
| axe (WCAG 2.0–2.2 A/AA), 12 app pages | 4 pages with violations (link-in-text-block, color-contrast, target-size) | 0 violations                                                  |
| axe, website, 3 viewports             | not measured                                                              | 0 violations (Chromium and WebKit)                            |
| Page titles                           | "theRedArmy" on every page                                                | Page · project · product                                      |
| Horizontal overflow at 375 px         | runs 10 px, compare 35 px, providers 71 px                                | 0 on every page                                               |
| Console errors on a logged-out visit  | 1 (`401 /api/auth/me`)                                                    | 0                                                             |
| Lighthouse, website, mobile           | performance 70, TBT 1,810 ms, SEO 92 (production)                         | performance 100, TBT 0 ms, LCP 1.9 s, SEO 100 (local)         |
| Lighthouse, app, mobile               | performance 99, accessibility 96, best practices 96 (production)          | performance 98, accessibility 100, best practices 100 (local) |
| Unit + integration tests              | 80                                                                        | 90                                                            |
| Browser tests                         | 2 (Chromium)                                                              | 4, in Chromium and WebKit locally; Firefox and WebKit in CI   |

Local "after" numbers ran against a local server without compression, so they are not directly comparable with production; the production re-measurement is the like-for-like comparison.

Not tested: screen readers (none available in this environment). Firefox could not be launched in this environment, so Firefox results come from the CI `browsers` job only.
