# Design system

How the application (`public/`) and the website (`site/`) look and behave, and the rules that keep them consistent and accessible. The reasoning behind these choices is in [research-and-design-audit.md](research-and-design-audit.md).

## Principles

1. **Colour means status.** Red is failed or regressed, green is passed, amber is an error, blue is in progress. Everything else is ink on paper, so a red mark always means "look here".
2. **Explain where you show.** A failing case shows the check that failed. A changed output shows what changed. The user should not have to open another page to learn why.
3. **Results first, setup on demand.** Pages lead with what already happened; forms for new work are one click away.
4. **Plain platform features.** Native `<table>`, `<details>`, `<select>`, `confirm()` and real links. No framework, no web fonts, no build step.

## Tokens

All tokens are CSS custom properties in [`public/css/tokens.css`](../public/css/tokens.css). The app links it directly; `scripts/build-site.sh` copies it into the website. Change a value there, not in a component.

| Group   | Tokens                                                                             | Notes                                                                  |
| ------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Surface | `--bg`, `--bg-alt`, `--surface`, `--surface-sunken`, `--border`, `--border-strong` | Warm paper background, white panels                                    |
| Text    | `--text`, `--muted`, `--faint`                                                     | 16.7:1, 6.7:1 and 5.1:1 against white; all pass WCAG AA for body text  |
| Brand   | `--brand`, `--brand-hover`                                                         | `#b42318`. The mark, section labels, the current page marker           |
| Action  | `--ink`, `--ink-hover`, `--on-ink`                                                 | Primary buttons and links are ink, not red or blue                     |
| Status  | `--pass*`, `--fail*`, `--warn*`, `--run*`, `--neutral-soft`                        | `*-soft` backgrounds and `*-line` borders pair with each status        |
| Diff    | `--del-bg`, `--ins-bg`                                                             | Removed and added words on the comparison page                         |
| Focus   | `--focus`                                                                          | Blue, 2 px outline, 2 px offset, on every focusable element            |
| Type    | `--font`, `--mono`, `--text-xs` … `--text-xl`                                      | System fonts only; monospace for ids, numbers, code and section labels |
| Space   | `--s1` (4 px) … `--s7` (48 px)                                                     | 4 px scale                                                             |
| Shape   | `--radius`, `--radius-lg`, `--target`                                              | `--target` is 24 px, the WCAG 2.2 minimum target size                  |

## Typography

- Body text: system sans-serif, 14 px in the app and 16 px on the website.
- **Section labels**: 11 px monospaced capitals with letter spacing (`h3`, `.label`, table headers, stat labels). They read as data, not decoration.
- Numbers in tables use tabular figures so columns align.
- Headings are sentence case.

## Components (application)

| Component       | Class or element                     | Rules                                                                                                                  |
| --------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Button          | `button`, `.btn`                     | At least 32 px tall. `primary` is ink; `danger` is red text that fills on hover. Disabled while a request is in flight |
| Link            | `a`                                  | Underlined (WCAG 1.4.1). Navigation, brand and buttons opt out                                                         |
| Field           | `field(label, control, hint)`        | Every control has a `<label for>`; hints sit under the control; validation errors appear above the form, per field     |
| Table           | `.table-wrap > table`                | `<caption>` (visually hidden when the heading says it), `<th>` headers, scrolls inside its wrapper on small screens    |
| Status badge    | `statusBadge(status)`                | Text plus a dot; colour is never the only signal                                                                       |
| Disclosure      | `details.disclosure`                 | For optional forms such as New run; open by default only when the page would otherwise be empty                        |
| Toolbar         | `.toolbar`                           | Filters directly above the data they filter, in a `role="search"` form                                                 |
| Checklist       | `ol.checklist`                       | Done steps are ticked and say "(done)" to screen readers                                                               |
| Case row        | `details.case`                       | Status, name, first failing check, and tags (`Regressed`, `cached`, attempts) in the summary                           |
| Comparison card | `article.cmp-case`                   | Baseline and this run side by side; `del.diff` / `ins.diff` for the word diff; failed checks listed on each side       |
| Feedback        | `.empty`, `.alert`, `.notice`, toast | Empty states say what to do next; errors use `role="alert"`                                                            |

## Accessibility rules

These are checked by axe in the browser tests ([`e2e/experience.spec.js`](../e2e/experience.spec.js)) on every main page.

- Every page has its own `<title>`: page, then project, then product (set by `pageHead`).
- One `<h1>` per page. After in-app navigation, focus moves to it.
- A skip link is the first focusable element. In the app it moves focus to `#main` without changing the route.
- Run completion and similar background changes are announced through the polite `#announcer` live region.
- Long output boxes scroll, so they are focusable (`tabindex="0"`) and can be scrolled with the keyboard.
- Targets are at least 24 × 24 px.
- Motion respects `prefers-reduced-motion`.
- Text is always text: the UI builds DOM with `h()` and never uses `innerHTML`, and the CSP (`style-src 'self'`) forbids inline style attributes. Use `el.style` through `h(tag, { style })` when a computed style is needed.

## Website

The website reuses the tokens and the same rules. Things specific to it:

- A dark "terminal" surface (`--term-*` in `site/styles.css`) for command examples.
- Screenshots are real: `scripts/capture-screenshots.js` captures them from the running app with the seeded demo, into `docs/images/`. The README uses the same files.
- No full-page gradients, filters or backdrop blur. They cost seconds of main-thread paint on phones.

## Changing the UI

1. Use existing tokens and components; add a token before adding a new colour.
2. Run `npm run test:e2e`. It includes the axe checks.
3. If a screen changed visibly, regenerate the screenshots (`node scripts/capture-screenshots.js`, with the seeded app running) and rebuild the website (`sh scripts/build-site.sh`).
