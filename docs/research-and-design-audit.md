# Product research and design audit

Research and audit done on 2026-11-28 before the 1.1 redesign. It records what was looked at, what we learned, what was wrong with theRedArmy, and the decisions that followed. The work itself is tracked in [PRODUCT_IMPROVEMENT_PLAN.md](PRODUCT_IMPROVEMENT_PLAN.md).

## 1. Products studied

Each site was opened in a headless Chromium session (1280×800). Navigation, headings and calls to action were extracted, and the first screen was captured. Screenshots were used for analysis only and are not stored in the repository.

| Product    | Pages studied                                        | What it is today                                                                                            |
| ---------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Promptfoo  | promptfoo.dev, `/docs/intro/`, `/docs/usage/web-ui/` | Open-source eval and red-teaming CLI with a local web viewer; the marketing site now leads with AI security |
| LangSmith  | langchain.com/langsmith, docs.langchain.com          | Hosted tracing, monitoring and evaluation for LangChain users                                               |
| Braintrust | braintrust.dev, docs.braintrust.dev                  | Hosted evals and observability, positioned as an "observability agent"                                      |
| W&B Weave  | wandb.ai/site/weave, Weave docs                      | Tracing and evaluation inside the Weights & Biases platform                                                 |
| Langfuse   | langfuse.com, `/docs`                                | Open-source, self-hostable tracing, prompt management and evals                                             |

Langfuse was added because it is the closest in spirit: open source, self-hostable, developer-first.

## 2. Patterns worth learning from

**Results are a matrix, not a list.** Promptfoo's web viewer puts test inputs in rows and prompt variants in columns, with a pass-rate badge on each column ("100.00% passing (12/12 cases)"). The reason for a failure is printed inside the failing cell, in red. You do not have to open anything to learn _why_ a case failed. theRedArmy hid the reason behind a disclosure on the run page, and showed only "Failed" on the comparison page.

**Filters sit right above the data.** Promptfoo's toolbar ("Show all results / failures", text-or-regex search) is directly over the table it filters. theRedArmy already had pass/fail filters on a run; the runs list had none, although the API supports filtering by status, prompt and suite.

**The docs are organised by task, with the workflow stated up front.** Braintrust's docs group the sidebar under short, monospaced section labels (START, INSTRUMENT, OBSERVE) and open with the loop in one sentence: "trace your app, find a problem, verify a fix, and monitor for regressions". Promptfoo uses breadcrumbs plus an on-page table of contents. theRedArmy's docs were good but had no index: you had to know the file names.

**Open-source tools put self-hosting and the example first.** Langfuse's landing page links its self-hosting guides (Docker Compose, Kubernetes) and an "Example Project" from the first screen. A developer evaluating an open-source tool wants to run it, not read adjectives.

**A warm, quiet base with one strong accent.** Langfuse uses an off-white paper background (`rgb(237,237,232)`), near-black text and small monospaced labels. LangSmith and Weave use dark marketing pages; their docs switch to light, dense, readable layouts. All five use a system or Inter sans-serif for body text.

**What not to copy.** Every one of these sites leads with social proof: customer logos, star counts, "trusted by N of the Fortune 500". theRedArmy has no customers and must not imply any. LangSmith, Braintrust and Promptfoo also lean heavily on category language ("observability agent", "AI security platform"). Our positioning should describe what the software does, in plain terms.

## 3. Standards consulted

| Topic             | Source                                                                                                                                                                                                                                                                                                                  | Used for                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Accessibility     | [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [What's new in 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)                                                                                                                                                                                             | AA target; 2.4.2 Page Titled, 1.4.1 Use of Color, 1.4.3 contrast, 2.4.11 Focus Not Obscured, 2.5.8 Target Size |
| Patterns          | [WAI-ARIA APG patterns](https://www.w3.org/WAI/ARIA/apg/patterns/), [table](https://www.w3.org/WAI/ARIA/apg/patterns/table/), [landmarks](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/)                                                                                                                  | Native tables with captions, toggle buttons (`aria-pressed`), landmarks, skip link                             |
| HTML and CSS      | MDN: [`<table>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/table), [`aria-live`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-live), [`prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion) | Table semantics, announcing run progress, motion                                                               |
| Performance       | web.dev: [Core Web Vitals](https://web.dev/articles/vitals), [INP](https://web.dev/articles/inp); [Lighthouse](https://developer.chrome.com/docs/lighthouse/overview)                                                                                                                                                   | Targets: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1; before/after measurement                                        |
| Security          | OWASP: [CSP cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html), [XSS prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)                                                                                    | Keep `script-src 'self'`, no inline styles, text-only DOM building                                             |
| Automated testing | [axe-core](https://github.com/dequelabs/axe-core)                                                                                                                                                                                                                                                                       | WCAG 2.x A/AA rules in Playwright tests                                                                        |

## 4. Audit of theRedArmy before the redesign

**Method.** The app ran locally against the test database with the seeded demo. A Playwright script logged in, visited all 12 pages, ran axe (WCAG 2.0–2.2 A/AA rules) on each, checked horizontal overflow at 1360 px and 375 px, and captured screenshots. Lighthouse 12 ran against the production website and app, with mobile and desktop presets.

### Measured problems

| Area                | Finding                                                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page titles         | Every page was titled "theRedArmy" (fails WCAG 2.4.2). Screen-reader and tab-switching users could not tell pages apart.                                                                                                                                 |
| Links               | Links inside text were distinguished by colour only (axe `link-in-text-block`, serious) on login, signup and run pages.                                                                                                                                  |
| Contrast            | One text/background pair below 4.5:1 on the prompts page (axe `color-contrast`).                                                                                                                                                                         |
| Target size         | One control below 24×24 px on the providers page (axe `target-size`, a new WCAG 2.2 criterion).                                                                                                                                                          |
| Mobile layout       | Horizontal page scroll at 375 px on runs (10 px), compare (35 px) and providers (71 px).                                                                                                                                                                 |
| Console             | Every logged-out page load logged a `401` from `GET /api/auth/me`, the session probe (Lighthouse "errors in console").                                                                                                                                   |
| Website performance | Lighthouse mobile performance 70: Total Blocking Time 1.8 s on a page with no JavaScript. The long task was unattributed rendering work; the full-height repeating-gradient grid behind the hero and the blurred sticky header are the expensive paints. |
| Website SEO         | Lighthouse could not read `robots.txt`: the site's own CSP (`default-src 'none'`) blocked Lighthouse's fetch of it.                                                                                                                                      |

Lighthouse before (production, 2026-11-28):

| Page    | Preset  | Performance | Accessibility | Best practices | SEO |
| ------- | ------- | ----------- | ------------- | -------------- | --- |
| Website | mobile  | 70          | 100           | 100            | 92  |
| Website | desktop | 100         | 100           | 100            | 92  |
| App     | mobile  | 99          | 96            | 96             | 100 |
| App     | desktop | 99          | 96            | 96             | 100 |

### UX problems found by walking the workflows

1. **The comparison page made you diff by eye.** It printed both outputs in full, side by side, with "Passed"/"Failed" badges. It did not show what changed between the two outputs, or which check failed. In the seeded demo you had to read two paragraphs to notice the missing order number.
2. **The run page did not say which cases regressed.** It showed a "7 regressions" sentence and a list of cases, each with only a status badge. To find a regression you went to the comparison page; to learn why a case failed you expanded it.
3. **The runs page put setup before results.** A large "Start a run" form took the top of the page, and the run history sat below it. Returning users come to see results.
4. **The run history could not be filtered**, although `GET /runs` supports `status`, `promptId` and `suiteId`.
5. **The first run took three separate pages of setup** (provider, prompt, suite) with no example to start from. The checklist only listed missing steps, not progress.
6. **Brand inconsistency.** The website used a red identity; the app used a blue check mark and blue primary buttons.
7. **Run progress was not announced.** The run page refreshes every 1.5 s, but nothing told assistive technology that the run finished.
8. **No skip link, and focus stayed where it was after navigation** in the single-page app, so keyboard users started from the previous position.

### What already worked and was kept

- A strict CSP (`script-src 'self'`, `style-src 'self'`) and a DOM builder that never uses `innerHTML`. Every change keeps both.
- No build step and no framework: about 2,500 lines of plain JavaScript modules, which is easy to read and fast to load.
- Real tables (`<table>`, `<th>`), native `<details>` for expandable cases, native `confirm()` for destructive actions, toggle buttons with `aria-pressed`.
- Dense, neutral, table-centric layout in which colour means status.

## 5. Decisions

1. **Keep three surfaces, each with one job, and no new hosting.**
   - **Website** (<https://theredarmy.onrender.com>): explains the product and links onwards. Canonical public URL and GitHub "website".
   - **Application** (<https://theredarmy-app.onrender.com>): the product itself.
   - **Documentation**: lives in the repository, entered through a new index, [`docs/README.md`](README.md).
2. **Colour carries meaning, so the brand red is reserved.** In a test-results product, red means _failed_ or _regressed_. theRedArmy's identity uses that on purpose: red marks what broke.
   - Interactive controls are ink (near-black) rather than red or blue.
   - Links are underlined, which also fixes WCAG 1.4.1.
   - Blue is used only for "running", focus rings and selection.
   - The same tokens are shared by the website and the app ([`public/css/tokens.css`](../public/css/tokens.css)).
3. **Editorial, technical typography without web fonts.**
   - System sans-serif for text, system monospace for identifiers, numbers and small uppercase section labels.
   - Tabular figures in tables.
   - No font downloads: nothing to block rendering, nothing third-party to allow in the CSP.
4. **Explain failures where they are shown.**
   - Run page: each case shows its first failing check inline, and cases that regressed against the baseline are marked and filterable.
   - Comparison page: a word-level diff of the two outputs, plus the failed checks on each side.
   - Both use data the API already returns. The backend is unchanged.
5. **Results first, setup on demand.**
   - The runs page leads with the history, filterable by status, prompt and suite.
   - "New run" is a disclosure that opens by default only when there are no runs yet.
6. **A real first-run path.**
   - Each project shows a getting-started checklist with completed steps ticked.
   - The projects page offers **Create the example project**. It builds the Monsoon Market demo (provider, prompt v1 and v2, suite) through the public API, as the signed-in user, so it is real data that the user can run, edit and delete.
7. **Accessibility fixes from the audit:**
   - a title per page;
   - focus moved to the page heading after navigation;
   - a skip link;
   - underlined links;
   - minimum 24 px targets;
   - captions on tables;
   - run completion announced through a polite live region;
   - reduced-motion support.
   - axe runs in the Playwright suite so regressions fail CI.
8. **Performance:**
   - Drop the decorative full-hero gradient grid and the blurred header from the website.
   - Allow `connect-src 'self'` so tools can read `robots.txt`.
   - Size screenshots to their display width.
   - The app was already fast (Lighthouse 99); keep it that way: no framework, no new runtime dependency.
9. **Console noise:** add `GET /api/auth/session`, which answers `200` with `{ user: null }` when logged out, for the app's startup probe. `GET /api/auth/me` keeps its documented `401` behaviour.

## 6. Accessibility and performance targets

- WCAG 2.2 AA for the pages listed above, checked by axe in CI and by keyboard-only walkthroughs.
- Screen-reader behaviour is **not** claimed: no screen reader was available in this environment. Semantics are checked through axe and the accessibility tree, which is not the same thing.
- Lighthouse: performance ≥ 95 and accessibility 100 on both surfaces, mobile and desktop. CLS stays at about 0.
- Chromium, Firefox and WebKit through Playwright. WebKit is the Safari engine, not Safari itself.
