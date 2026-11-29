# Design audit — LLM-Telemetry (+ Hive)

Status: **current code audit** for wave 2. Supersedes the earlier 741-line audit; all
numbers below were re-measured on `design-system/wave2-llmtelemetry` (base `0437509`,
2026-11-29). Spec: `DESIGN.md` at repo root. Branch is docs-only: **no push, no merge, no
deploy, no Plane writes, Hive code untouched**.

Method: read-only inspection of `src/llm_telemetry/web` (4 CSS files, 15 JS modules) plus
the Python builder/server. Counts exclude comments and do not count generated files.
Screenshots were taken from the local dashboard at `127.0.0.1:8477` at 1440×900.

## 1. UI stack and versions

| Layer | What is actually used |
|---|---|
| Runtime | Python ≥3.10, stdlib `http.server.ThreadingHTTPServer` (`src/llm_telemetry/serve.py:48,508`); only runtime dependency PyYAML≥6.0 (`pyproject.toml`) |
| Build | `python -m llm_telemetry.build_dashboard OUT.html` reads CSS + JS from disk and inlines them into one page; no bundler, no CSS preprocessor |
| Frontend | Vanilla ES modules, 15 files / 11,921 lines; largest `views.js` 3,719 lines, `router.js` 1,494, `live.js` 1,181. No React/Vue/Svelte, no Tailwind |
| CSS | 4 files / 2,921 lines: `dashboard.css` 2,292, `tokens.css` 435, `utilities.css` 116, `hive.css` 78 |
| Dev tooling | Node 24; ESLint 9.13, Stylelint 16.10 (`package.json`); tests under `tests/` (Node + pytest wrapper) |
| Persistence / data | Read-only JSON artifacts under the reports dir; no client-side database |

## 2. Token sources and exact values

One source: `src/llm_telemetry/web/css/tokens.css`.

| Block | Lines | Notes |
|---|---|---|
| `:root, [data-theme="light"]` | 64–203 | light theme and shared base |
| theme-independent `:root` | 204–320 | radii, motion, layers, font, jar/Hive primitives |
| `[data-theme="dark"]` | 321–434 | dark overrides |

Colour-literal debt: **154 hex + 126 rgb/hsl declarations, all inside `tokens.css`**.
Outside it: **0 hex, 0 rgb/hsl in CSS**; **11 rgb/hsl, 0 hex in JS** (runtime gradients/
palette maths; see §10). This is the single biggest improvement since the old audit.

Core semantic values:

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#fbfbf9` | `#05060a` |
| `--card` | `#ffffff` | `#0f1118` |
| `--fg` | `#1a201c` | `#f5f5f5` |
| `--muted` | `#6f746f` | `#8a8f9a` |
| `--border` | `rgba(26,32,28,.12)` | `#1d2130` |
| `--border-input` | `#6b6e78` | `#6b6e78` |
| `--accent` | `#1f62c9` | `#88aaff` |
| `--accent-ink` | `#ffffff` | `#05060a` |
| `--accent2` | `#566e7e` (5.16/5.35 AA) | `#b877d9` |
| `--z-ok / --z-warn / --z-bad` | `#39764f` / `#7c6328` / `#a14d47` | `#5f9e6e` / `#c2a15c` / `#c66a6a` |
| `--z-ok-fg / --z-warn-fg / --z-bad-fg` | `#2d5c3f` / `#6b5216` / `#8c3a33` | `#dff0e4` / `#f4ecda` / `#f7e3e3` |
| `--active-a / --active-b` | `#1f62c9` / `#1a7f3c` | `#88aaff` / `#55ff88` |

`--z-*-fg` is **status ink on `--bg`/`--card`**; a solid `--z-*` fill pairs with `--card`
text. The old “pale ink on its own fill” rule was reversed in LST-309 and is not current.

Other token families: `--c-*` chart/status, `--chart-0..9`, `--pal-*` pastels, `--wash-*`,
`--glow-*`, `--state-*`, `--jar-*` (declared in both themes, light 175–193 / dark 408–431),
`--hv-*` (Hive fill/feature/gauge and four `--hv-fam-<id>` colours read from JS with
`getComputedStyle`).

## 3. Typography

| Token | Value | Evidence |
|---|---|---|
| `--font` | `Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | tokens.css:245 |
| `--mono` | `ui-monospace, SFMono-Regular, Menlo, monospace` | tokens.css:245; 5 uses |
| `--num` | `tabular-nums` | tokens.css:246 |
| `--fs` | `14px` body base | dashboard.css:5 |
| `--fs-xs` | `13px` (263 uses) | dashboard.css:6 |
| `--fs-sm` | `14px` body floor (93 uses, LST-261) | dashboard.css:7 |
| `--fs-md` | `clamp(14px, .75vw + 10.3px, 15px)` (26) | dashboard.css:8 |
| `--fs-lg` | `clamp(15px, 1.1vw + 11px, 18px)` (13) | dashboard.css:9 |
| `--fs-xl` | `clamp(17px, 1.8vw + 11px, 24px)` (0 uses) | dashboard.css:15 |
| `--fs-2xl` | `28px` (3 uses, LST-361) | dashboard.css:16 |

- Body: `font: var(--fs)/1.55 var(--font)` (`dashboard.css:29`); weights in use are
  400 / 500 / 600 / 650 / 700.
- KPI anatomy: `.stat-label` 500 13px/18px, `.stat-value` 600 28px/38px, `.stat-sub`
  400 13px/18px (`dashboard.css:253-259`); `.kpi` 600 `clamp(18px,2vw,26px)` with
  `-0.02em` tracking (`dashboard.css:224`).
- 14 `font-family` declarations, all `var(--font)`/`var(--mono)` aliases (`--fm`, `--fm2`)
  or `inherit`; **0 raw stacks outside `tokens.css`**; **0 raw `font-size: 13px|14px`**.
- `--fs-2xs` has **no declaration and 0 references** (removed); use `--fs-xs`.
- Arabic glyphs are not shipped; the font stack has no Arabic-specific family.

## 4. Spacing, shape, elevation, depth

Spacing (`tokens.css:107`): `--sp-1..8` = 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 px; page
rhythm `--gap: 8px`, `--pad: 16px` (`dashboard.css:5`). **188 raw px padding/margin/gap
declarations** remain (plus 7 `--gap`/`--pad` custom properties) against **241 `--sp-*`
uses**. The old `--sp-2: 6px` vs `8px` duplicate is gone: `tokens.css` is the only source.

Radius (`tokens.css:210-215`): `--r-sm 4`, `--r-md 8`, `--r-lg 12`,
`--radius-ctl 10` (72 uses), `--r-pill 999` (24), `--r-full 50%` (10). Only **9 raw
`border-radius` declarations** remain: `50%` ×3, `999px` ×2, `0` ×1 and three jar
silhouette compounds.

Elevation (`tokens.css:140-142` / `389-391`): `--elev-1`, `--elev-2`, `--elev-3` with
light/dark pairs, plus theme-neutral `--elev-modal` and `--scrim-bg` (`tokens.css:204-209`).
There is **no `--elev-0` token and no reference to one**. **43 raw `box-shadow`
declarations** (36 literal, 7 `none`/custom-property) vs **10 `--elev-*` uses**.

Depth (`tokens.css:220-238`): 20 named `--layer-*` tokens from base to 1000; **27 uses**.
**17 raw `z-index` values** remain, all 0–9 / `calc(2 + var(--zr,0))`, used only to stack
jar interiors inside one component shell. Guard: `tests/check_css_z_layers.js`.

## 5. Core components (paths)

| Component | Where | Notes |
|---|---|---|
| App shell / top bar | `dashboard.html`, `dashboard.css` `.appbar`/`#appbar` | brand, theme, updated-at, notices |
| Sidebar navigation | `js/nav.js`, `css/dashboard.css` `.nav*` | 13 views, icon rail, mobile collapse |
| KPI card | `.stat-*` / `.kpi` (`dashboard.css:224,253-259`) | one anatomy: label → value → sub/status |
| Data table | `.tbl`, `.dtable` in `dashboard.css` | roomier rows per Hazem’s 2026-10-28 preference |
| Filter bar | `js/filters.js`, `.filterbar` | segmented range, searchable combos, chips |
| Combobox | `.combo-btn` / `.combo-pop` (`dashboard.css:2109-2116`) | searchable select |
| Chips / pills | `.chip`, `.fchip`, `.pchip`, `.navbadge` | status and filters |
| Task-queue jars / Life | `js/life.js`, `js/views.js`, `.qt-*`, `.jar*` | provider SVG icons only; hard rule in AGENTS.md |
| Hive graph | `js/hive.js`, `css/hive.css`, `hive.py`, `/api/hive` | 2D live graph; families use `--hv-fam-*`; unknown family hashes a hue |
| Drawer | `.drawer`, `.drawer-wide` (`dashboard.css`) | shared session/profile detail |
| Modal + scrim | `.modal`, `.scrim`, `#tmodal`/`#lnmodal`/`#sfmodal` | still 3 shells / 4 scrims (§10) |
| Tooltip | `.qtip`, `#lntip`, `.hv-tip` | still 3 implementations (§10) |
| Toast / notices | `#notice`, `.toast` | dismissible warnings, not full-width banners |
| Forms | `.lbl`, `.setl`, `input/select/textarea` | visible labels + focus ring |

Canonical rules live in `DESIGN.md` §Components and the hard rules at the top of that file.

## 6. Dark mode

- Mechanism: `data-theme="dark"` on `<html>`; `:root` is the light theme. A pre-paint
  script in `dashboard.html:6` sets dark unless `localStorage['hermes-dash-theme'] === 'light'`,
  so dark is the default and there is no light flash.
- Toggle: `main.js:158-174` flips the attribute and persists `hermes-dash-theme`; a full
  re-render follows (`readTheme(); render()`).
- Tokens: every semantic surface/ink has a dark override in `tokens.css:321-434`; components
  use `var(--…)`, not theme branches. Two documented light-only shims: `.lvmodel`
  `filter: brightness(.5)` (`dashboard.css:1936`) and `input[type=date] { color-scheme: dark }`
  (`dashboard.css:197`).
- Measured contrast passes in both themes (§9 of `DESIGN.md`); no failing text pair found.

## 7. Arabic / RTL

**Not supported today; no partial implementation.**

- 0 `dir` attributes, 0 logical properties (`margin-inline`, `inset-inline`, …).
- 62 `left|right:` declarations; `margin-left` ×34 vs `margin-right` ×6.
- No locale switch, no translated strings, no Arabic font. Stance: LTR-only until Arabic is
  a product requirement; then convert edges to logical properties before translating.

## 8. Breakpoints (17 distinct media expressions)

Named scale: **360 / 480 / 640 / 900 / 1024 / 1280 / 1600**.

In use: `max-width: 359, 479, 480, 639, 640, 899, 900, 1023, 1279`; `min-width: 641, 900,
1280, 1600`; plus `max-height: 820px`, `pointer: coarse`, `prefers-reduced-motion: reduce`
and `forced-colors: active`. Adjacent stragglers (`479/480`, `599/600` historical,
`639/640/641`, `899/900`, `1023/1100/1279`) are the open breakpoint debt.

## 9. Motion and accessibility

- Motion tokens: `--motion-fast 120ms`, `--motion-normal 200ms`, `--motion-slow 300ms`
  (`tokens.css:217-219`); 26/14/11 uses. 42 `transition` and 42 `animation` declarations;
  keyframes and the jar liquid fill are the documented exceptions.
- `prefers-reduced-motion: reduce`: **16 blocks** (14 dashboard, 2 Hive).
- `focus-visible`: 34 occurrences; focus ring uses `--state-focus` or inset offsets.
- `forced-colors: active`: **2 blocks** (gradient title → `currentColor`; Hive/SVG guard);
  `.hv-hex`, `.hv-crown` and qt balls still need coverage.
- Labels: **42 `aria-label` uses**. Of **51 `<button>` template strings**, 10 have
  `aria-label` and 19 have `title`; 21 are unlabelled or labelled only by nearby text.
  The glyph-only controls (sound toggle `live.js:1005`, zoom, drawer close, overflow chip)
  are the open gap.
- Jar balls: provider SVG via `provLogoSvg`/`provOf`; guard test
  `tests/check_qt_ball_provider_icons.js`. No letter glyphs.

## 10. Violations / mismatches (code vs spec)

Open, measured:

| # | Mismatch | Count | Example paths | Severity |
|---|---|---|---|---|
| 1 | JS runtime colour strings | 11 `rgb()/hsl()` (0 hex) + 67 inline style colour strings | `palette.js:51`, `main.js:36`, `views.js:2319` | med |
| 2 | Raw spacing declarations | 188 (241 `--sp-*` uses) | `dashboard.css` component padding | med |
| 3 | Residual radius one-offs | 9 | jar compounds, `50%`, `999px` | low |
| 4 | Shadows off scale | 43 declarations (10 `--elev-*` uses) | popovers, tooltips | low |
| 5 | Breakpoint sprawl | 17 expressions, adjacent pairs | `479/480`, `899/900` | low |
| 6 | No RTL scaffolding | 0 dir / 0 logical; 62 left/right; ml 34 / mr 6 | global | med |
| 7 | Icon-only buttons unlabelled | 42 aria; 10/51 buttons aria, 19 title | `live.js:1005` | med |
| 8 | Partial forced-colors | 2 blocks; Hive SVG/qt balls uncovered | `dashboard.css:2225` | low |
| 9 | Hive runtime raw colours | `hive.js` hsl fallback + `hvRgb` | `hive.js:32,194` | low |
| 10 | Duplicate component families | 3 tooltips, 3 modals, 4 scrims, 2 app bars, 2 dropdowns, 3 chip shapes | `.qtip`/`#lntip`/`.hv-tip`; `#tmodal`/`#lnmodal`/`#sfmodal` | med |

Resolved and verified current (do not re-open):

- CSS colour literals outside `tokens.css`: **0 hex / 0 rgb-hsl**; JS hex **0**.
- `--z-*-fg` light ink corrected to `#2d5c3f/#6b5216/#8c3a33`; text-on-surface semantics.
- `--accent2` light `#566e7e`: 5.16/5.35 on bg/card (old 3.13/3.24 fail).
- `--fs-2xs`: no declaration, 0 references.
- `--fs-2xl: 28px` declared, 3 uses; 0 raw 13/14px font sizes.
- `--mono` declared once at `tokens.css:245`, 5 uses, no raw mono stack outside tokens.
- `--r-pill` / `--r-full` shipped (24/10 uses).
- `--sp-2` duplicate removed; `tokens.css` single source.
- `--layer-*` 27 uses; only 17 intentional jar-interior values remain.
- Jar tokens declared in both themes; Hive code untouched.
- `--elev-0` does not exist and is not referenced; the scale starts at `--elev-1`.

## 11. Lint result (`npx -y @google/design.md lint DESIGN.md`)

Summary from the committed run: **20 errors, 143 warnings, 1 info**. Exit code 0.

- 20 errors, all the same class: the linter’s front-matter schema accepts only literal
  colors/dimensions, while the spec faithfully records the CSS expressions used in
  `tokens.css` — 15 `var()`/`color-mix()` dark jar tokens, 4 `clamp()` type steps and
  `--r-full: 50%`. They are format limitations, not malformed front matter or a claim that
  the CSS is invalid. No error points at prose or at a wrong token value.
- 143 warnings: 140 `orphaned-tokens` (front-matter tokens not referenced by a front-matter
  component — the app consumes them from CSS/JS), 2 contrast false positives where the
  linter flattens alpha backgrounds (`nav-item-active` `#1f62c91a`, `badge` `#1a201c1f`),
  and 1 `missing-primary` (the palette names `accent`; `accent` is the product primary).
- 1 info: 155 colors, 12 type scales, 6 radius levels, 10 spacing tokens, 47 components.

## 12. Key screens (sample data, 1440×900)

Captured from the repo’s sanitized sample build (`examples/reports/dashboard.html`), not the
live dashboard. No session titles, personal paths or live costs are shown. The sample build
is static in this capture, so its “stale” badge, empty live chart and stalled worker feed are
expected; the layout and components are what this audit records.

Light Home — KPI band and filter bar:

![Home light](./screenshots/design-home-light.png)

Dark Home — same anatomy, dark tokens:

![Home dark](./screenshots/design-home-dark.png)

Light Life — task-queue jars, legend and worker table:

![Life light](./screenshots/design-life-light.png)

Dark Life — provider SVG balls and jar materials:

![Life dark](./screenshots/design-life-dark.png)

Four screens cover both themes; Hive is omitted because its static sample has no live graph
data (it needs `/api/hive/stream`). RTL is intentionally absent: the product has no RTL mode
(§7).

## 13. Scope notes

- Hive now lives **inside this repo** (`web/js/hive.js`, `web/css/hive.css`,
  `src/llm_telemetry/hive.py`, `/api/hive`). The standalone Hive app at
  `~/workspace/beinno/hive` is a different project and was **not inspected or changed** in
  this pass.
- This pass changed documentation and added four sanitized sample-data screenshots under
  `docs/screenshots/`. No application code, Hive files, tests, CI or deployment files were
  modified.
