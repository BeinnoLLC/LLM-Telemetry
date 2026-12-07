---
version: alpha
name: LLM-Telemetry (+ Hive)
description: Operations board for the Beinno LLM fleet — usage, cost, live sessions, task-queue jars and the Hive tab, dark-first, one self-contained HTML artifact.
colors:
  # ONE palette, declared in src/llm_telemetry/web/css/tokens.css (the only file allowed to
  # hold hex/rgb/hsl literals). Names match the CSS custom properties exactly (--bg -> colors.bg).
  # Dark theme = sibling tokens with a `-dark` suffix (Beinno convention); `-dark` reads the
  # `[data-theme="dark"]` value of the same `--<name>` (tokens.css:321-434).
  # ---------- Light (`:root, [data-theme="light"]`, tokens.css:64-203) ----------
  bg: "#fbfbf9"                          # --bg  page surface
  card: "#ffffff"                        # --card  raised surface
  fg: "#1a201c"                          # --fg  body text
  muted: "#6f746f"                       # --muted  secondary text
  border: "rgba(26,32,28,.12)"           # --border  decorative hairline (non-essential, exempt)
  border-input: "#6b6e78"                # --border-input  control boundaries (>=3:1 on card, WCAG 1.4.11)
  accent: "#1f62c9"                      # --accent  the one accent (Grafana blue)
  accent-ink: "#ffffff"                  # --accent-ink  text/icon on accent fills
  accent-wash: "rgba(31,98,201,.10)"     # --accent-wash
  accent2: "#566e7e"                     # --accent2  charts' secondary
  border-strong: "rgba(26,32,28,.22)"    # --border-strong
  active-a: "#1f62c9"                    # --active-a  active glow pair
  active-b: "#1a7f3c"                    # --active-b
  live-dot: "#1a7f3c"                    # --live-dot  fresh-feed dot
  wash-indigo: "rgba(99,110,164,.12)"    # --wash-indigo  pastel washes on cards
  wash-rose: "rgba(178,105,122,.13)"     # --wash-rose
  wash-slate: "rgba(104,122,133,.13)"    # --wash-slate
  wash-amber: "rgba(178,138,88,.13)"     # --wash-amber
  wash-mint: "rgba(88,150,115,.12)"      # --wash-mint
  z-ok: "#39764f"                        # --z-ok  status: good (solid mark / text-on-surface)
  z-warn: "#7c6328"                      # --z-warn  status: warning
  z-bad: "#a14d47"                       # --z-bad  status: error
  z-ok-fg: "#2d5c3f"                     # --z-ok-fg  status ink ON --bg/--card
  z-warn-fg: "#6b5216"                   # --z-warn-fg  status ink ON --bg/--card
  z-bad-fg: "#8c3a33"                    # --z-bad-fg  status ink ON --bg/--card
  pal-indigo: "#7c86b0"                  # --pal-indigo  solid chart pastels (Chart.js fills)
  pal-rose: "#b87383"                    # --pal-rose
  pal-slate: "#71868f"                   # --pal-slate
  pal-amber: "#ac895a"                   # --pal-amber
  pal-mint: "#5f9e78"                    # --pal-mint
  state-hover: "rgba(0,0,0,.04)"         # --state-hover  state layer
  state-pressed: "rgba(0,0,0,.08)"       # --state-pressed
  state-focus: "rgba(31,98,201,.25)"     # --state-focus
  # ---- task-queue jar material (tokens.css:175-193). BOTH themes declare the same 15 tokens
  # ---- these are the light values; the dark block (tokens.css:408-431) reproduces
  # ---- the old dark jar. The light restyle is `:root:not([data-theme="dark"])` (dashboard.css:2228-2274).
  jar-glass: "hsl(220 20% 97%)"          # --jar-glass
  jar-edge: "hsl(220 18% 46%)"           # --jar-edge
  jar-ink: "hsl(225 25% 6%)"             # --jar-ink  jar count/label ink (>=4.5:1 on every marble, tests/check_jars_light.js)
  jar-label: "hsl(220 20% 20%)"          # --jar-label
  jar-label-soft: "hsl(220 12% 34%)"     # --jar-label-soft
  jar-lid-top: "hsl(0 0% 100%)"          # --jar-lid-top
  jar-lid-bot: "hsl(220 18% 90%)"        # --jar-lid-bot
  jar-shadow: "hsl(220 30% 20% / .34)"   # --jar-shadow
  jar-glow: "hsl(199 95% 38%)"           # --jar-glow  legend "glowing" swatch
  jar-ring: "hsl(28 95% 36%)"            # --jar-ring  legend "waiting" dashed ring
  jar-hermes: "hsl(199 90% 41%)"         # --jar-hermes  light-theme ball remap (kind identity)
  jar-pi: "hsl(265 70% 65%)"             # --jar-pi
  jar-claude: "hsl(18 88% 48%)"          # --jar-claude
  jar-codex: "hsl(152 75% 33%)"          # --jar-codex
  jar-wait: "hsl(215 30% 54%)"           # --jar-wait
  # ---- theme-independent semantic tokens (tokens.css:204-320, `:root` only) ----
  fb-surface: "#f6f6f6"                  # --fb-surface = color-mix(in srgb,var(--fg) 4%,var(--card)); resolved here per family rule
  fb-raise: "#eaebeb"                    # --fb-raise   = color-mix(in srgb,var(--fg) 9%,var(--card)) (light resolve)
  kind-hermes: "hsl(199 60% 56%)"        # --kind-hermes  agent-kind identity (the ONE source)
  kind-pi: "hsl(265 55% 64%)"            # --kind-pi
  kind-claude: "hsl(18 70% 60%)"        # --kind-claude
  kind-codex: "hsl(152 50% 52%)"         # --kind-codex
  # ---- Hive head: the operator's neon head. Theme-independent (a lit head on its own dark
  # ---- fill, tokens.css:151). -N = anger keyframe 0, .25, .5, .75, 1.
  hv-fill: "#0a0a0a"                     # --hv-fill
  hv-feat: "#f4f1f2"                     # --hv-feat
  hv-teeth: "#ece2de"                    # --hv-teeth
  hv-halo: "#5a0f1c"                     # --hv-halo
  hv-rim-top-0: "#ff70b0"                # --hv-rim-top-0
  hv-rim-top-1: "#ff6a96"                # --hv-rim-top-1
  hv-rim-top-2: "#ff6854"                # --hv-rim-top-2
  hv-rim-top-3: "#ff6234"                # --hv-rim-top-3
  hv-rim-top-4: "#ff6026"                # --hv-rim-top-4
  hv-rim-bot-0: "#ff963c"                # --hv-rim-bot-0
  hv-rim-bot-1: "#ff8c34"                # --hv-rim-bot-1
  hv-rim-bot-2: "#ff7622"                # --hv-rim-bot-2
  hv-rim-bot-3: "#ff521c"                # --hv-rim-bot-3
  hv-rim-bot-4: "#ff2e1a"                # --hv-rim-bot-4
  hv-mouth-0: "#aa768c"                  # --hv-mouth-0
  hv-mouth-1: "#a0647a"                  # --hv-mouth-1
  hv-mouth-2: "#8c3742"                  # --hv-mouth-2
  hv-mouth-3: "#70161e"                  # --hv-mouth-3
  hv-mouth-4: "#5c0a10"                  # --hv-mouth-4
  hv-flame-0: "#ff5614"                  # --hv-flame-0
  hv-flame-1: "#ff841e"                  # --hv-flame-1
  hv-flame-2: "#ffc43c"                  # --hv-flame-2
  hv-flame-3: "#ffe482"                  # --hv-flame-3
  hv-flame-4: "#fffaee"                  # --hv-flame-4
  hv-fam-root: "#5cd0ff"                 # --hv-fam-root  Hive family colours (--hv-fam-<id>)
  hv-fam-pixelvent: "#ff5fc8"            # --hv-fam-pixelvent
  hv-fam-acasia: "#5dff9a"               # --hv-fam-acasia
  hv-fam-somethingpressing: "#ffc14d"    # --hv-fam-somethingpressing
  hv-gauge-lo: "{colors.z-ok}"           # --hv-gauge-lo:var(--z-ok)  pressure gauge zones
  hv-gauge-mid: "{colors.z-warn}"        # --hv-gauge-mid:var(--z-warn)
  hv-gauge-hi: "{colors.z-bad}"          # --hv-gauge-hi:var(--z-bad)
  # ---------- Dark (`[data-theme="dark"]`, tokens.css:321-434) ----------
  bg-dark: "#05060a"
  card-dark: "#0f1118"
  fg-dark: "#f5f5f5"
  muted-dark: "#8a8f9a"
  border-dark: "#1d2130"
  border-input-dark: "#6b6e78"           # same value in both themes
  accent-dark: "#88aaff"                 # Hive periwinkle blue, the single calm accent
  accent-ink-dark: "#05060a"
  accent-wash-dark: "rgba(136,170,255,.14)"
  accent2-dark: "#b877d9"                # muted violet, charts' secondary
  border-strong-dark: "#262a36"
  active-a-dark: "#88aaff"               # Hive active glow pair #8af / #5f8
  active-b-dark: "#55ff88"
  live-dot-dark: "#55ff88"
  wash-indigo-dark: "rgba(87,148,242,.14)"
  wash-rose-dark: "rgba(242,73,92,.14)"
  wash-slate-dark: "rgba(204,204,220,.08)"
  wash-amber-dark: "rgba(255,152,48,.14)"
  wash-mint-dark: "rgba(110,170,140,.14)"
  z-ok-dark: "#5f9e6e"
  z-warn-dark: "#c2a15c"
  z-bad-dark: "#c66a6a"
  z-ok-fg-dark: "#dff0e4"
  z-warn-fg-dark: "#f4ecda"
  z-bad-fg-dark: "#f7e3e3"
  pal-indigo-dark: "#5794f2"
  pal-rose-dark: "#f2495c"
  pal-slate-dark: "#8ab8ff"
  pal-amber-dark: "#ff9830"
  pal-mint-dark: "#6eaa8c"
  state-hover-dark: "rgba(255,255,255,.06)"
  state-pressed-dark: "rgba(255,255,255,.10)"
  state-focus-dark: "rgba(136,170,255,.40)"
  # jar material, dark (tokens.css:408-431): computed literals for the dark
  # theme (--tint = white, --shade = black); marbles use the computed --kind-* / --qk-wait values.
  jar-glass-dark: "#202228"             # color-mix(in srgb,var(--tint) 7%,var(--card))
  jar-edge-dark: "rgba(255,255,255,.3)" # var(--w30)
  jar-ink-dark: "#ffffff"               # var(--tint)
  jar-label-dark: "#f5f5f5"             # var(--fg)
  jar-label-soft-dark: "#8a8f9a"        # var(--muted)
  jar-lid-top-dark: "rgba(94,94,97,.62)" # color-mix(in srgb,var(--bg) 40%,var(--tint) 22%)
  jar-lid-bot-dark: "#040407"           # color-mix(in srgb,var(--bg) 70%,var(--shade))
  jar-shadow-dark: "rgba(0,0,0,.6)"     # var(--s60)
  jar-glow-dark: "#8a8f9a"              # var(--muted)
  jar-ring-dark: "#c2a15c"              # var(--z-warn)
  jar-hermes-dark: "#4ba7d2"            # var(--kind-hermes) = hsl(199 60% 56%)
  jar-pi-dark: "#9b71d6"                # var(--kind-pi) = hsl(265 55% 64%)
  jar-claude-dark: "#e07c52"            # var(--kind-claude) = hsl(18 70% 60%)
  jar-codex-dark: "#47c289"             # var(--kind-codex) = hsl(152 50% 52%)
  jar-wait-dark: "#8f9cae"              # var(--qk-wait) = hsl(215 16% 62%)
  # fleet-bar surfaces resolve per theme through var(): dark resolves to the values below.
  fb-surface-dark: "#181a21"             # --fb-surface = color-mix(in srgb,var(--fg) 4%,var(--card)) at dark values
  fb-raise-dark: "#24262c"               # --fb-raise   = color-mix(in srgb,var(--fg) 9%,var(--card)) at dark values
  kind-hermes-dark: "hsl(199 60% 56%)"   # theme-independent
  kind-pi-dark: "hsl(265 55% 64%)"
  kind-claude-dark: "hsl(18 70% 60%)"
  kind-codex-dark: "hsl(152 50% 52%)"
  # Hive is theme-independent: identical in dark.
  hv-fill-dark: "#0a0a0a"
  hv-feat-dark: "#f4f1f2"
  hv-teeth-dark: "#ece2de"
  hv-halo-dark: "#5a0f1c"
  hv-rim-top-0-dark: "#ff70b0"
  hv-rim-top-1-dark: "#ff6a96"
  hv-rim-top-2-dark: "#ff6854"
  hv-rim-top-3-dark: "#ff6234"
  hv-rim-top-4-dark: "#ff6026"
  hv-rim-bot-0-dark: "#ff963c"
  hv-rim-bot-1-dark: "#ff8c34"
  hv-rim-bot-2-dark: "#ff7622"
  hv-rim-bot-3-dark: "#ff521c"
  hv-rim-bot-4-dark: "#ff2e1a"
  hv-mouth-0-dark: "#aa768c"
  hv-mouth-1-dark: "#a0647a"
  hv-mouth-2-dark: "#8c3742"
  hv-mouth-3-dark: "#70161e"
  hv-mouth-4-dark: "#5c0a10"
  hv-flame-0-dark: "#ff5614"
  hv-flame-1-dark: "#ff841e"
  hv-flame-2-dark: "#ffc43c"
  hv-flame-3-dark: "#ffe482"
  hv-flame-4-dark: "#fffaee"
  hv-fam-root-dark: "#5cd0ff"
  hv-fam-pixelvent-dark: "#ff5fc8"
  hv-fam-acasia-dark: "#5dff9a"
  hv-fam-somethingpressing-dark: "#ffc14d"
  hv-gauge-lo-dark: "{colors.z-ok-dark}"     # var(--z-ok) resolves per theme
  hv-gauge-mid-dark: "{colors.z-warn-dark}"
  hv-gauge-hi-dark: "{colors.z-bad-dark}"
typography:
  # Families: --font (tokens.css:245) and --num (tokens.css:246). Mono is one declared token,
  # --mono (tokens.css:245), consumed 5x; only one raw ui-monospace stack remains in tokens.css
  # itself. See Typography prose. Theme-independent.
  fs:                                  # --fs (dashboard.css:5) — body base; body{font:var(--fs)/1.55 var(--font)}
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 14px
    lineHeight: 1.55
  fs-xs:                                 # --fs-xs (dashboard.css:11) — table/label floor
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 13px
  fs-sm:                                 # --fs-sm (dashboard.css:12) — body text floor
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 14px
  # fs-md / fs-lg / fs-xl are fluid clamp() steps; they live in the prose type table below
  # (Type scale) because the token map accepts literal sizes only. --fs-2xl is fixed and stays here.
  fs-2xl:                                # --fs-2xl (dashboard.css:16) — fixed display step, 3 uses
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 28px
  stat-label:                            # .stat-label (dashboard.css:253) — KPI caption
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: "0.04em"
  stat-value:                            # .stat-value (dashboard.css:255) — KPI number
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 28px
    fontWeight: 600
    lineHeight: 38px
  stat-sub:                              # .stat-sub (dashboard.css:258) — KPI sub-line
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  # .kpi's fluid clamp(18px,2vw,26px) is documented in the prose Type scale table.
  lbl:                                   # .lbl (dashboard.css:232) — caps micro-label
    fontFamily: 'Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    fontSize: 13px
    fontWeight: 500
    letterSpacing: "0.04em"
spacing:
  # Canonical spacing scale = tokens.css:107 (--sp-*), the single source.
  # dashboard.css no longer re-declares the scale; the old 6px --sp-2 duplicate is gone.
  # Remaining raw-px drift is mismatch 15. Theme-independent.
  sp-1: 4px                             # --sp-1
  sp-2: 8px                             # --sp-2  (old 6px duplicate removed)
  sp-3: 12px                            # --sp-3
  sp-4: 16px                            # --sp-4
  sp-5: 20px                            # --sp-5
  sp-6: 24px                            # --sp-6
  sp-7: 32px                            # --sp-7
  sp-8: 40px                            # --sp-8
  gap: 8px                              # --gap  page rhythm (dashboard.css:5)
  pad: 16px                             # --pad  page padding (dashboard.css:5)
rounded:
  # Radius scale = tokens.css:210-215. Theme-independent.
  radius-sm: 4px                        # --r-sm (44 uses)
  radius-md: 8px                        # --r-md (16 uses)
  radius-lg: 12px                       # --r-lg (4 uses)
  radius-ctl: 10px                      # --radius-ctl  THE control/card radius (72 uses)
  radius-pill: 999px                    # --r-pill (24 uses)
  # --r-full:50% is a circle, not a fixed length; it lives in the prose radius table.
components:
  # One canonical mapping per repeated component (full spec in the Components prose).
  # Variants are sibling keys. Values reference tokens only. States live in the prose.
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
  app-bar:                               # #appbar, 56px (dashboard.css:2166) — canonical top bar
    height: 56px
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
  nav-item:                              # .navitem (dashboard.css:647)
    height: 40px
    textColor: "{colors.muted}"
    rounded: "{rounded.radius-ctl}"
  nav-item-active:
    backgroundColor: "{colors.accent-wash}"
    textColor: "{colors.accent}"
    rounded: "{rounded.radius-ctl}"
  fleet-bar:                             # .fleetbar (dashboard.css:88), 42px row = --fb-h (dashboard.css:22)
    height: 42px                         # --fb-h:42px
    backgroundColor: "{colors.fb-surface}"
    rounded: 14px                        # calc(var(--fb-r) + 4px) resolved
  kind-filter:                           # .kseg (dashboard.css:94)
    height: 32px
    textColor: "{colors.muted}"
    rounded: "{rounded.radius-ctl}"
  kind-filter-on:
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
  profile-chip:                          # .pchip (dashboard.css:108)
    height: 32px
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
  kpi-card:                              # .stat (dashboard.css:251), 138px grid row
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    height: 138px
    typography: "{typography.stat-value}"
  kpi-label:
    textColor: "{colors.muted}"
    typography: "{typography.stat-label}"
  kpi-sub:
    textColor: "{colors.muted}"
    typography: "{typography.stat-sub}"
  button:                                # canonical quiet/outline button (32px = --ctl-md)
    height: 32px
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    padding: 12px
  button-primary:                        # .btn-apply (dashboard.css:2107)
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.radius-ctl}"
    height: 32px
  button-quiet:                          # .csvbtn (dashboard.css:47) — table-adjacent quiet action
    textColor: "{colors.accent}"
    rounded: "{rounded.radius-ctl}"
    height: 28px
  segmented-button:                      # .seg-btn (dashboard.css:74) inside .seg pill
    backgroundColor: "{colors.card}"
    textColor: "{colors.muted}"
    height: 32px
  segmented-button-on:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
  chip:                                  # .chip (dashboard.css:192) — base chip
    textColor: "{colors.muted}"
    rounded: "{rounded.radius-ctl}"
    height: 32px
  chip-select:                           # select.chip (dashboard.css:203) — native select restyled
    backgroundColor: "{colors.bg}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    height: 32px
  filter-chip:                           # .fchip (dashboard.css:1076) / .lgchip pill family
    textColor: "{colors.muted}"
    rounded: 999px
  input:                                 # text/search/date inputs (dashboard.css:195, .pk-q:146)
    backgroundColor: "{colors.bg}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    height: 32px
  input-date:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    height: 32px
  combo-box:                             # .combo-btn (dashboard.css:2109) + .combo-pop
    backgroundColor: "{colors.bg}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    height: 32px
  toast:                                 # .toast (dashboard.css:2061), 380px stack
    backgroundColor: "{colors.card}"
    textColor: "{colors.muted}"
    rounded: "{rounded.radius-ctl}"
    width: 380px
  toast-info:
    textColor: "{colors.accent}"
  toast-ok:
    textColor: "{colors.z-ok}"
  toast-warn:
    textColor: "{colors.z-warn}"
  toast-error:
    textColor: "{colors.z-bad}"
  drawer:                                # #drawer (dashboard.css:1220), right side
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    width: 460px
  drawer-detail:                         # #pdrawer (dashboard.css:1338) — same shell, detail size
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    width: 420px
  modal:                                 # #tmodal (dashboard.css:1243) — canonical centred modal
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    width: 760px
  modal-wide:                            # #lnmodal (dashboard.css:1293) timeline
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    width: 920px
  modal-command:                         # #sfmodal (dashboard.css:1304) session finder
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    width: 680px
  tooltip:                               # .qtip (dashboard.css:977) — the ONE tooltip
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    width: 300px                         # max-width:300px
  popover:                               # .fb-pop/.combo-pop/#barmenu/.respop family
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    width: 360px
  table-header:                          # .dt th (dashboard.css:2005) / .lvh (dashboard.css:1906)
    textColor: "{colors.muted}"
    typography: "{typography.lbl}"
  table-row:                             # .dt rows (52px rows)
    height: 52px
  table-row-compact:                     # :root[data-density=compact] (dashboard.css:2003)
    height: 36px
  table-row-hover:
    backgroundColor: "{colors.accent-wash}"
  badge:                                 # .navbadge (dashboard.css:654)
    backgroundColor: "{colors.border}"
    textColor: "{colors.fg}"
    rounded: 999px
  badge-alert:                           # .navbadge.alert (dashboard.css:657) — card ink on z-bad fill
    backgroundColor: "{colors.z-bad}"
    textColor: "{colors.card}"
    rounded: 999px
  status-pill:                           # .lvst (dashboard.css:1960) running/waiting/idle
    textColor: "{colors.fg}"
    rounded: 99px
  jar:                                   # .qt-jar/.qt-body (dashboard.css:835/851) Life view
    rounded: 12px
  jar-ball:                              # .qt-ball (dashboard.css:888); QT_MAX=28 (flow.js:111)
    size: 28px
  jar-ball-min:                          # QT_MIN=18 (flow.js:112) — legibility floor
    size: 18px
  jar-legend-swatch:                     # .qt-sw (dashboard.css:939)
    size: 18px
  hive-stage:                            # .hv-stage (hive.css:11) — the Hive canvas box
    backgroundColor: "{colors.bg}"
    rounded: "{rounded.radius-ctl}"
  hive-tooltip:                          # .hv-tip (hive.css:13) — to be merged into tooltip (mismatch 7)
    backgroundColor: "{colors.card}"
    textColor: "{colors.fg}"
    rounded: "{rounded.radius-ctl}"
    width: 330px                         # max-width:330px
---

# LLM-Telemetry (+ Hive) DESIGN.md

## Overview

Shared Beinno basics (logo use, promo videos in English and Egyptian Arabic) apply as written in the shared internal Beinno design-system guidelines. This app ships an inline `◈`/SVG brandmark and the wordmark “LLM Telemetry” in `dashboard.html:16,23-25`; there is no external logo asset.

LLM-Telemetry is Beinno's internal operations board for its LLM fleet: token usage,
cost, live agent sessions, Ollama host load, router/quota state, logs, and the two
signature set-pieces — the Life view's task-queue glass jars and the Hive tab. It is
built as **one self-contained HTML artifact** (ADR 0001) that must open from `file://`.

Who uses it: the ops team, often on an always-on screen across the
room — so numbers must read at a glance and colour is reserved for state, not
decoration. Tone: calm Grafana-ops density. A dense monitoring board, not a marketing
page (dashboard.css:33-38).

Screenshots of the real UI, copied unchanged from `docs/screenshots/`: [home, light](docs/design/01-home-light.png), [home, dark](docs/design/02-home-dark.png), [Life view, light](docs/design/03-life-light.png), [Life view, dark](docs/design/04-life-dark.png).

Stack: plain CSS + vanilla ES modules (no Tailwind/shadcn/MUI at runtime),
inlined into one classic script at build time by `src/llm_telemetry/webassets.py`.
Charts are Chart.js from a CDN with a stub fallback (`web/js/charts.js:12-25`).
Build entry: `.venv/bin/python -m llm_telemetry.build_dashboard OUT.html` (see HARD RULES).

Token sources (the only places values may be declared):

- `src/llm_telemetry/web/css/tokens.css` — the ONE shared palette (both themes + Hive + jars).
- `src/llm_telemetry/web/css/dashboard.css:4`-`25` — page metrics: type scale `--fs-*`,
  `--fs`/`--gap`/`--pad`, gauge/nav/rail/bar sizes, `--ctl-sm/md/lg`. This split is
  deliberate (tokens.css:30-32).
- `src/llm_telemetry/web/css/utilities.css` — vendored utility subset (no colours).
- `src/llm_telemetry/web/css/hive.css` — Hive component styling only, colours via `--hv-*`.
- Code audit with every measured value and file:line: `docs/design-audit.md`.

## Colors

Roles (every value below is the exact `tokens.css` value; dark values are the
`[data-theme="dark"]` siblings, named `*-dark` here per the Beinno convention):

| Token (code name) | Role | Light | Dark |
|---|---|---|---|
| `--bg` (`colors.bg`) | page surface | `#fbfbf9` | `#05060a` |
| `--card` (`colors.card`) | raised surface | `#ffffff` | `#0f1118` |
| `--fg` (`colors.fg`) | body text | `#1a201c` | `#f5f5f5` |
| `--muted` (`colors.muted`) | secondary text | `#6f746f` | `#8a8f9a` |
| `--border` (`colors.border`) | decorative hairline (non-essential, contrast-exempt) | `rgba(26,32,28,.12)` | `#1d2130` |
| `--border-input` (`colors.border-input`) | control boundaries, 3:1 (WCAG 1.4.11) | `#6b6e78` | `#6b6e78` |
| `--border-strong` (`colors.border-strong`) | emphasized hairline | `rgba(26,32,28,.22)` | `#262a36` |
| `--accent` (`colors.accent`) | the one accent | `#1f62c9` | `#88aaff` |
| `--accent-ink` (`colors.accent-ink`) | text/icon on accent fills | `#ffffff` | `#05060a` |
| `--accent-wash` (`colors.accent-wash`) | accent tint surface | `rgba(31,98,201,.10)` | `rgba(136,170,255,.14)` |
| `--accent2` (`colors.accent2`) | charts' secondary | `#566e7e` | `#b877d9` |
| `--active-a` / `--active-b` | active glow pair | `#1f62c9` / `#1a7f3c` | `#88aaff` / `#55ff88` |
| `--live-dot` (`colors.live-dot`) | fresh-feed dot | `#1a7f3c` | `#55ff88` |
| `--wash-indigo/-rose/-slate/-amber/-mint` | pastel family washes on cards | `rgba(99,110,164,.12)` etc. | `rgba(87,148,242,.14)` etc. |
| `--z-ok` (`colors.z-ok`) | status good (solid mark / text on surfaces) | `#39764f` | `#5f9e6e` |
| `--z-warn` (`colors.z-warn`) | status warning | `#7c6328` | `#c2a15c` |
| `--z-bad` (`colors.z-bad`) | status error | `#a14d47` | `#c66a6a` |
| `--z-ok-fg` (`colors.z-ok-fg`) | status ink ON `--bg`/`--card` | `#2d5c3f` | `#dff0e4` |
| `--z-warn-fg` (`colors.z-warn-fg`) | status ink ON `--bg`/`--card` | `#6b5216` | `#f4ecda` |
| `--z-bad-fg` (`colors.z-bad-fg`) | status ink ON `--bg`/`--card` | `#8c3a33` | `#f7e3e3` |
| `--pal-indigo/-rose/-slate/-amber/-mint` | solid chart fills (Chart.js) | `#7c86b0`, `#b87383`, `#71868f`, `#ac895a`, `#5f9e78` | `#5794f2`, `#f2495c`, `#8ab8ff`, `#ff9830`, `#6eaa8c` |
| `--state-hover/-pressed/-focus` | state layers | `rgba(0,0,0,.04)` / `rgba(0,0,0,.08)` / `rgba(31,98,201,.25)` | `rgba(255,255,255,.06)` / `rgba(255,255,255,.10)` / `rgba(136,170,255,.40)` |
| `--fb-surface` / `--fb-raise` | fleet-bar surfaces (resolve per theme) | `color-mix(in srgb,var(--fg) 4%,var(--card))` / `…9%…` | same expressions at dark values |
| `--kind-hermes/-pi/-claude/-codex` | agent-kind identity, ONE source | `hsl(199 60% 56%)`, `hsl(265 55% 64%)`, `hsl(18 70% 60%)`, `hsl(152 50% 52%)` | theme-independent (same) |
| `--jar-glass/-edge/-ink/-label/-label-soft/-lid-top/-lid-bot/-shadow/-glow/-ring` | jar material (light and dark) | `hsl(220 20% 97%)`, `hsl(220 18% 46%)`, `hsl(225 25% 6%)`, `hsl(220 20% 20%)`, `hsl(220 12% 34%)`, `hsl(0 0% 100%)`, `hsl(220 18% 90%)`, `hsl(220 30% 20% / .34)`, `hsl(199 95% 38%)`, `hsl(28 95% 36%)` | `color-mix(in srgb,var(--tint) 7%,var(--card))`, `var(--w30)`, `var(--tint)`, `var(--fg)`, `var(--muted)`, `color-mix(in srgb,var(--bg) 40%,var(--tint) 22%)`, `color-mix(in srgb,var(--bg) 70%,var(--shade))`, `var(--s60)`, `var(--muted)`, `var(--z-warn)` |
| `--jar-hermes/-pi/-claude/-codex/-wait` | ball identity | `hsl(199 90% 41%)`, `hsl(265 70% 65%)`, `hsl(18 88% 48%)`, `hsl(152 75% 33%)`, `hsl(215 30% 54%)` | `var(--kind-hermes)`, `var(--kind-pi)`, `var(--kind-claude)`, `var(--kind-codex)`, `var(--qk-wait)` |
| `--hv-fill/-feat/-teeth/-halo` | Hive head body/feature/teeth/halo | `#0a0a0a`, `#f4f1f2`, `#ece2de`, `#5a0f1c` | theme-independent (same) |
| `--hv-rim-top-0..4` / `--hv-rim-bot-0..4` | Hive rim gradient per anger level 0→1 | `#ff70b0`,`#ff6a96`,`#ff6854`,`#ff6234`,`#ff6026` / `#ff963c`,`#ff8c34`,`#ff7622`,`#ff521c`,`#ff2e1a` | theme-independent (same) |
| `--hv-mouth-0..4` | Hive mouth per anger level | `#aa768c`,`#a0647a`,`#8c3742`,`#70161e`,`#5c0a10` | theme-independent (same) |
| `--hv-flame-0..4` | Hive flame ramp | `#ff5614`,`#ff841e`,`#ffc43c`,`#ffe482`,`#fffaee` | theme-independent (same) |
| `--hv-fam-root/-pixelvent/-acasia/-somethingpressing` | Hive family colours (`--hv-fam-<id>`) | `#5cd0ff`, `#ff5fc8`, `#5dff9a`, `#ffc14d` | theme-independent (same) |
| `--hv-gauge-lo/-mid/-hi` | Hive pressure-gauge zones | `var(--z-ok)`, `var(--z-warn)`, `var(--z-bad)` (resolve per theme) | resolves to the dark `--z-*` |

Colour rules:

- Hex/rgb/hsl literals live **only** in `tokens.css` (HARD RULE 3). Everything else reads
  `var(--token)` / `color-mix()`. Current debt: **0** CSS rgb/hsl outside `tokens.css` and
  **0** JS hex; **11** JS-generated `rgb()/hsl()` strings remain (gradient/palette maths in
  `palette.js`, `main.js:36`, `views.js:2319`). Inline `style` colour strings still exist
  (67 matches), so mismatch 2 stays open; mismatches 1, 3 and 6 are resolved.
- `--z-*-fg` is status ink **on `--bg`/`--card` only**. It is no longer pale badge
  text: light values are deep AA inks. A solid `--z-*` fill therefore pairs with `--card`
  text (`.navbadge.alert` light override, `.qv-astat.qv-bad`), never with `--z-*-fg`.
  Never put `--z-*-fg` on its own solid fill.
- Status colour is judgement, not decoration: green/amber/red only for good/warn/bad
  readings (dashboard.css:1025-1026), and "no reading" is `--muted`, never green
  (dashboard.css:1641-1646).

### Dark theme (data-theme mechanism)

- Mechanism: `data-theme` attribute on `<html>`, **dark by default**. A pre-paint script in
  `<head>` sets `data-theme="dark"` before first paint unless
  `localStorage['hermes-dash-theme'] === 'light'`. Runtime toggle + persistence:
  `web/js/main.js:149-160`, then `readTheme()` re-tints Chart.js.
- Blocks: `:root, [data-theme="light"]` (tokens.css:64-203), theme-independent `:root`
  (tokens.css:204-320) and `[data-theme="dark"]` (tokens.css:321-434). Light naming is
  explicit so it resolves to the default values.
- Dark-only widget fixes exist and stay minimal (e.g. `input[type=date]{color-scheme:dark}`,
  dashboard.css:197).
- No `--elev-0` token exists in either theme: the shadow scale starts at `--elev-1`
  (tokens.css:140 light, tokens.css:389 dark). The only theme-specific shim left is the
  light-only `filter:brightness(.5)` on `.lvmodel` (dashboard.css:1936).
- Any new component must render in BOTH themes through semantic tokens. Never bake a
  colour that only reads on one surface.

## Typography

| Family | Value | Where |
|---|---|---|
| `--font` (body/UI) | `Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif` | tokens.css:245, `body{font:var(--fs)/1.55 var(--font)}` dashboard.css:29 |
| `--mono` | `ui-monospace,SFMono-Regular,Menlo,monospace` — one declared token, 5 uses; no raw mono stack remains outside tokens.css | tokens.css:245 |
| `--num` | `tabular-nums` — all numbers, always | tokens.css:246 |
| Arabic font | **none** — the product ships no Arabic (see Layout → RTL) | — |

Type scale (page-level tokens, dashboard.css:5-16; theme-independent):

| Token | Value | Use |
|---|---|---|
| `--fs` | `14px` | body base |
| `--fs-xs` | `13px` | labels, tables, meta (263 uses) |
| `--fs-sm` | `14px` | body text floor (94 uses) |
| `--fs-md` | `clamp(14px,.75vw + 10.3px,15px)` | section titles (26 uses) |
| `--fs-lg` | `clamp(15px,1.1vw + 11px,18px)` | sub-heads (13 uses) |
| `--fs-xl` | `clamp(17px,1.8vw + 11px,24px)` | display (0 uses today) |
| `--fs-2xl` | `28px` | fixed display step (3 uses) |
| `.stat-label` / `.stat-value` / `.stat-sub` | `500 13px/18px` / `600 28px/38px` / `400 13px/18px` | KPI anatomy (dashboard.css:253-259) |
| `.kpi` | `600 clamp(18px,2vw,26px)`, `-0.02em` | big inline KPI (dashboard.css:224) |

Rules:

- Body text never drops below `--fs-sm` (14px); meta text never below `--fs-xs` (13px).
- Numbers use `font-variant-numeric: var(--num)` (tabular). No exceptions for tables/KPIs.
- Weights in real use: 400 / 500 / 600 / 650 / 700. Do not introduce new weights or fonts.
- Mono is for timestamps, ids, install snippets and code only.
- `--fs-2xs` is gone: 0 references, no declaration. Do not reintroduce it; use `--fs-xs`.
- 0 raw `font-size:13px|14px` declarations remain in CSS (a full sweep removed all 57); new code
  uses `--fs-*` only.

## Layout

Spacing (canonical scale = tokens.css:107, theme-independent):

`--sp-1:4px` `--sp-2:8px` `--sp-3:12px` `--sp-4:16px` `--sp-5:20px` `--sp-6:24px`
`--sp-7:32px` `--sp-8:40px`, plus page rhythm `--gap:8px`, `--pad:16px` (dashboard.css:5).

- The old `--sp-2` conflict is resolved: `dashboard.css` no longer re-declares the scale;
  `tokens.css` is the single source.
- 188 raw px spacing declarations remain (mostly component-local padding, 11 distinct gap
  values) against 241 `--sp-*` uses. New work uses `--sp-*`/`--gap`/`--pad`; mismatch 15
  stays open for the remaining 188.

Shell and containers:

- Full viewport width, no max-width cap (`.page`, dashboard.css:31-32); page padding `--pad`.
- Nav rail reserves space via `--rail-now` and `.page`'s padding reads the SAME variable
  (dashboard.css:454-489): expanded `--nav-w:240px`, collapsed `--rail-w:60px` (default),
  forced icon rail `48px` at `<=1023px`, bottom tab bar `--tabbar-h:52px` at `<=639px`.
  Related shell tokens: `--shell-pad:var(--nav-w)` (dashboard.css:30) pushes `.shell`
  content (`.shell{padding-left:var(--shell-pad)}`, dashboard.css:667) when the drawer is
  pinned open. App bar `--bar-h:52px` page-level; the shipped `#appbar` is 56px
  (dashboard.css:2166).
- Grid helpers: `.statgrid` 12 columns, `grid-auto-rows:138px`, 8px gap (KPI cards);
  `.grid-auto` `minmax(min(300px,100%),1fr)`; `.grid-2` `minmax(min(340px,100%),1fr)`;
  `.grid-home` 4 columns at desktop, 3 at `<=1100px`, 2 at `<=700px`/`<=480px`.
- Control size scale (dashboard.css:24-25, 2037-2042): `--ctl-sm:28px`, `--ctl-md:32px`,
  `--ctl-lg:44px` (touch floors at `<=600px` / coarse pointers).

Breakpoints — the named scale to use from now on (mismatch 20 tracks the snap):

| Name | Width | Anchored behaviour |
|---|---|---|
| `xs` | `<=480px` | phones: KPI rows wrap, 2-col Explore, `.stat` two-line labels |
| `sm` | `<=640px` | drawers become bottom sheets, toasts drop to bottom, `#tmodal` full-screen |
| `md` | `<=900px` | jars stack to one column (`.qtrain`), Hive panels single column |
| `lg` | `<=1280px` | live table scrolls inside its panel; `>=1280px` header sticks to page scroll |

Today the code carries **17 distinct media expressions** with adjacent stragglers
(`479/480`, `599/600`, `639/640/641`, `899/900`, `1023/1100/1279`…) — snap new work to the
four names above; the stragglers are mismatch 20.

RTL stance (mismatch 21):

- **LTR-only product.** The app ships no Arabic and has zero RTL scaffolding: 0 `dir`
  attributes, 0 logical properties, 62 `left|right:` declarations, `margin-left` ×34 vs
  `margin-right` ×6.
- The family rule "support Arabic RTL wherever the app ships Arabic" therefore does not
  bite yet. If Arabic ever ships, convert the drawer/toast/nav edges to `inset-inline-*`
  first (drawer `translateX(100%)` family, dashboard.css:1220-1225; chevrons `drawer.js:497`;
  `.qt-ghost` flight paths, flow.js:327). Logos and numbers never mirror.

## Elevation & Depth

Shadows (tokens.css:140-142 light / 389-391 dark; plus `--elev-modal` at 209):

| Token | Light | Dark | Use |
|---|---|---|---|
| `--elev-1` | `0 1px 2px rgba(0,0,0,.06),0 1px 1px rgba(0,0,0,.04)` | `0 1px 2px rgba(0,0,0,.30),0 1px 1px rgba(0,0,0,.20)` | card at rest |
| `--elev-2` | `0 2px 6px rgba(0,0,0,.08),0 1px 2px rgba(0,0,0,.05)` | `0 2px 6px rgba(0,0,0,.35),0 1px 2px rgba(0,0,0,.25)` | card hover, popovers |
| `--elev-3` | `0 6px 16px rgba(0,0,0,.10),0 2px 4px rgba(0,0,0,.06)` | `0 6px 16px rgba(0,0,0,.40),0 2px 4px rgba(0,0,0,.30)` | modals, tooltips, drawers |

There is no `--elev-0` token; flat is simply no shadow. `--elev-modal` is a one-off
theme-independent 0 24px 70px scrim shadow (tokens.css:209).

Glow tokens (box-shadow strings, theme-varying — both values listed):

| Token | Light | Dark |
|---|---|---|
| `--glow-live` | `0 0 0 2px rgba(26,127,60,.18)` | `0 0 8px 2px rgba(85,255,136,.55)` |
| `--glow-active` | `0 0 0 1px var(--active-a),0 0 10px rgba(31,98,201,.28)` | `0 0 0 1px var(--active-a),0 0 12px rgba(85,255,136,.35)` |

Title gradient `--grad-title` (background-clip text, dashboard.css:2216-2219):
light `linear-gradient(90deg,#0b6fb3,#b0287a,#1a7f3c,#8a5a00,#0b6fb3)`;
dark `linear-gradient(90deg,#66ccff,#ff66cc,#77ff99,#ffcc66,#66ccff)`. Text stays real
text (labels preserved); under reduced motion it freezes at `background-size:100%`;
under `forced-colors` it falls back to `currentColor` (dashboard.css:2225-2226).

Depth rules:

- Cards rest at `--elev-1`, lift to `--elev-2` on hover only if interactive (`.card-hover`/
  `.xcard`); static text cards never lift (dashboard.css:33-38).
- Popovers/menus → `--elev-2` class. Modals/drawers/tooltips → `--elev-3` class.
  **43 `box-shadow` declarations** (36 literal, 7 `none`/custom-property) are the remaining
  elevation debt (mismatch 17); do not add another. `--elev-*` is used 10 times.

Z-index: every stacking layer routes through the `--layer-*` scale declared in
tokens.css (tokens.css:220-238). The prefix is `--layer-` (not `--z-`) because
`--z-ok`/`--z-warn`/`--z-bad` are colour tokens. Each value equals the raw
z-index it replaced, so stacking order is unchanged by construction (17 raw values
remain, all 0-9 and `calc(2 + var(--zr,0))`, because they stack jar interiors inside one
component shell; `--layer-*` is used 27 times). Guarded by `tests/check_css_z_layers.js`.

`--layer-appbar:30` / `--layer-pop:40` / `--layer-pop-raised:41` /
`--layer-boot:50` / `--layer-hive-tip:50` / `--layer-notice:60` /
`--layer-nav-scrim:63` / `--layer-nav:64` / `--layer-scrim:65` /
`--layer-drawer:70` / `--layer-modal-scrim:75` / `--layer-modal:80` /
`--layer-drop-scrim:85` / `--layer-modal-drop:90` / `--layer-tip:90` /
`--layer-alert:100` / `--layer-skip:200` / `--layer-ball-hover:900` /
`--layer-ghost:950` / `--layer-overflow:1000`

## Shapes

| Token | Value | Use |
|---|---|---|
| `--radius-ctl` | `10px` | THE radius: cards, buttons, chips, inputs, popovers (72 uses) |
| `--r-sm` | `4px` | fine elements (44 uses) |
| `--r-md` | `8px` | medium (16 uses) |
| `--r-lg` | `12px` | modal panels, bottom-sheet corners (4 uses) |
| `--r-pill` | `999px` | pills, capsule buttons (24 uses) |
| `--r-full` | `50%` | circles, avatars, dots (10 uses) |

- LLMTELEMET-345 closed the 9 raw radii re-measured after LST-321 (dashboard.css):

  | # | Line | Selector | Was | Now |
  |---|---|---|---|---|
  | 1 | 886 | `.qt-ball` | `50%` | `var(--r-full)` |
  | 2 | 905 | `.qt-gl::before` | `50%` | `var(--r-full)` |
  | 3 | 911 | `.qt-ball-g` | `50%` | `var(--r-full)` |
  | 4 | 898 | `.qt-ball.qt-run` | `999px` | `var(--r-pill)` |
  | 5 | 900 | `.qt-ball.qt-run::after` | `999px` | `var(--r-pill)` |
  | 6 | 1292 | `.modal-md` (mobile full-screen) | `0` | **exception**: intentional square edge-to-edge sheet |
  | 7 | 375 | `.lmpanel` | `0 0 var(--r-md) var(--r-md)` | **exception**: compound, already tokenised; square top joins the row above |
  | 8 | 852 | `.qt-jar` | `0 0 30px 30px` | **exception**: jar silhouette artwork (see below) |
  | 9 | 1807 | `.pv-wrap::after` | `0 0 var(--radius,8px) 0` | `0 0 var(--r-md) 0` (`--radius` is undefined, so the fallback 8px = `--r-md`); compound shape kept as an exception |

  apps/web got the same mapping (home-jars, project-charts, settings-view,
  usage-cost-charts). Both radius guards (`tests/check_css_radius_tokens.js` and its
  vitest port) now allow only `0` and `0 0 30px 30px` raw; `50%`/`999px` must use the
  tokens. The apps/web `2px` radii stay pinned as known violations in the vitest port.
- The jar silhouette (`clip-path` quarter-ellipse shoulders + `0 0 30px 30px` bottom,
  dashboard.css:870-874) is artwork, not the radius scale — keep it.

## Components

### App bar

Canonical: `#appbar` (dashboard.css:2164-2177), 56px sticky, `--card` background,
`.ab-title` (650 weight, `--grad-title` painted text) + tab name + freshness pill
(`.ab-fresh`, `data-fresh-state=fresh|old|stale`) + spacer + 36px icon buttons
(`#refresh`, `#theme`, `#soundtoggle`, `#helpbtn`, 44px at `<=640px`).
States: `.scrolled` gains `border-bottom-color:var(--border)`; freshness pill colours
from `--z-warn`/`--z-bad` on old/stale.
Do: one bar owns global actions; clear the nav rail with
`padding-left:calc(var(--rail-now) + var(--pad))` (dashboard.css:2168).
Don't: resurrect the retired `.appbar` shell (dashboard.css:670) — two app bars is
mismatch 10; delete the one nothing mounts before adding a second spec.

### Nav

Canonical: `#navdrawer` rail (dashboard.css:454-558) + `#nav` overlay family
(dashboard.css:627-667). Modes: expanded 240px / collapsed 60px icon-only (default,
`body.navcollapsed`, tooltips via `data-tip`) / forced 48px at `<=1023px` /
bottom tab bar at `<=639px`.
Items: `.navitem` (min-height 40px, `--fs-sm`, 16px icon slot `.nvico`, `.nvlabel`,
optional `.nvbadge` count hidden at 0), `.navgroup-h` uppercase cluster labels,
`.navsep` hairlines. Active: `.navitem.on` / `[aria-current="page"]` — accent text +
accent left bar + 13% accent wash (never colour alone: the bar carries it).
States: hover 9% accent wash; `:focus-visible` 2px `--accent`; badge `.navbadge.alert`
is the one solid `--z-bad` fill with `--card` ink.
Do: real anchors (middle-click opens a tab). Don't: a third nav implementation
(mismatch 10 covers the `#nav` vs `#navdrawer` pair — pick `#navdrawer` for new work;
`#nav`'s z/height variants are the mismatch).

### Fleet bar (and filter bar)

Canonical: `.fleetbar` (dashboard.css:84-137) — ONE 42px row: label | `#nav`-style
`.kseg` kind filters | scrolling `.pchip` profile chips | `.fb-count` `N/M on` |
`.fb-more`/`.fb-pbtn` + `.fb-pop`. Surfaces `--fb-surface`/`--fb-raise`; radius
`calc(var(--fb-r) + 4px)` = 14px.
The U-2 filter bar (`.filterbar`, dashboard.css:2094-2149) is the same grammar for data
pages: `.kseg`-style segmented range (`#presets`) + `.combo-btn`/`.combo-pop` searchable
comboboxes + removable `.fchip-on` chips + `N filters active` badge (`#lgcountbadge`);
at `<=600px` it collapses into the `.fb-sheet` bottom sheet with `.fb-done`.
Identity colour lives only on the chip avatar and the kind glyph — always paired with a
glyph + label. `data-off="1"` chips: muted, greyscale avatar, struck-through name.
Do: one row, horizontal scroll with edge fade (`.fb-strip` mask). Don't: build a second
filter strip (the Logs facets `.lgrow`/`.lgchip` are the same component in list form;
consolidation rides mismatch 11).

### KPI cards

Canonical: `.stat` inside `.statgrid` (dashboard.css:241-289) — fixed `grid-template-rows:
18px 38px 18px 28px`, `padding:12px 16px`, 138px cards: `.stat-label` (caps, muted) /
`.stat-value` (28px tabular, optional `.stat-unit`) / `.stat-sub` / `.stat-viz` (28px
sparkline or meter, slot always reserved).
States: `data-state=ok|warn|bad` on the card colours the value (`--z-*`); `a.stat`
interactive cards add `--state-hover` and a focus ring. Per-tab tiles (`.dkpi`, `.qv-kpi`)
wear the same recipe (dashboard.css:2086-2093).
Do: colour is state only — the number carries the weight. Don't: free-height KPI cards;
a missing viz keeps its empty slot.

### Cards

Canonical: `.card` (dashboard.css:39) — `--card` bg, `1px solid --border`,
`--radius-ctl`, `--elev-1`. `a.card` is a block link; `.card-hover`/`.xcard` may lift
(`--elev-2`, `translateY(-1px)`), press `--state-pressed`. Empty cards collapse to one
line (dashboard.css:2043-2046).

### Tables

Canonical: `.dt` data table (dashboard.css:2000-2029): `--dt-row:52px`,
`--dt-fs:14px`; compact density `:root[data-density=compact]` → 36px/13px. Sticky
`.dt th` (`--card`, muted caps), zebra `color-mix(var(--fg) 3.5%)`, hover `--accent-wash`,
numeric columns right-aligned tabular (`.num`), sortable `.dt-sort` with `aria-sort` +
`.dt-ar` arrow. Wrap in `.dt-wrap` (max-height 70vh) inside a `.card`.
The live board `.lvrow` grid (dashboard.css:1884-1998) is the same table specialised:
52-64px two-line rows, `--lvcols` tracks, wrap-with-line-clamp instead of widening,
whole row is the tap target (44px floor lifted inside tables).
Also in family: `.lmpanel table`, `.pv-tbl`, `.rt-matrix/.rt-authtbl/.rt-recent`.
Do: `font-variant-numeric` everywhere; two-line cells clamp, full text in `title=`.
Don't: a second row height; wide tables scroll inside their own panel (never widen the page).

### Buttons

Canonical: `.btn` — 32px (`--ctl-md`), `--radius-ctl`, `1px solid --border`, `--fg` text;
hover `--state-hover`; `:focus-visible` 2px `--accent`.
Variants (one family — mismatch 11 tracks the ten bespoke classes):
`button-primary` (`.btn-apply`, dashboard.css:2107 — `--accent` fill, `--accent-ink`),
`button-quiet` (`.csvbtn`, dashboard.css:47 — accent text, transparent, table-adjacent),
segmented `.seg`/`.seg-btn` (32px joined pill, `.on` = accent fill + `--glow-active`),
`.pk-btn` (dialog rows), `.combo-btn` (see Inputs), `.fb-more`/`.fb-pbtn` (fleet bar),
`.toast-actions .btn` (accent text), `.ttitlebtn` (inline title link-button),
`.pp-open` (ball popover action), `.lmbtn` (dotted-underline inline button).
Touch: `min-height:44px` at `<=600px` (and `<=480px` min-width 44px for `button,a`).
Do: one height per tier (28/32/44); icon-only buttons carry `aria-label` (mismatch 22).
Don't: invent an 11th button class — extend `.btn` with a variant.

### Chips & badges

Canonical: `.chip` (dashboard.css:192) — `--radius-ctl`, 6px 12px, `--fs-md`, muted text,
hover accent border; `select.chip` strips native chrome and adds the masked chevron
(`.selwrap`, theme-tracking `--muted`). Variants: `.fchip` (compact filter chip,
`--fs-xs`, line-height 1.7), `.lgchip`/`.lgactivechip` (Logs pill family, `999px`),
`.pchip` (profile chip, fleet bar), `.navbadge` (count pill) and `.navbadge.alert`
(`--z-bad` fill + `--z-bad-fg` text — text-on-fill only), provider badge `provBadge`
(views.js:1166), `.lvst` status pill (99px, `--sc` dot per state), `.pv-badge`, `.lvtag`,
`.olcap` capability pills. This chip sprawl is mismatch 11.
Chip spec: height floor `--ctl-md` (32px) applies to `select.chip` and `.combo-btn` only; plain `.chip` keeps border, radius and padding with no height floor. Radius `--radius-ctl` (10px), border `1px solid --border`, padding 6px 12px, font-size `--fs-md`; `select.chip` and `.combo-btn` share this exact spec (border, padding, font-size included). No raw px border-radius on any chip/combo rule.
Do: one chip spec (height floor `--ctl-md`, radius `--radius-ctl` or pill) with variants.
Don't: put `--z-*-fg` on its own solid `--z-*` fill (old mismatch 4); status chip text uses
`--z-*-fg` on `--card`, which is AA.

### Inputs & filter controls

Canonical: text/search/date inputs — `--bg` fill, `1px solid --border`, `--radius-ctl`,
32px, `--fg` text (`input[type=date]`, dashboard.css:195-197; `.pk-q` dashboard.css:146;
`.combo-q` dashboard.css:2117; `.setin input` dashboard.css:1203). Invalid:
`border-color:var(--z-bad)`. Focus: 2px `--accent` outline. `color-scheme` flips with theme.
Combobox: `.combo` → `.combo-btn` (label `.combo-l`, value `.combo-v` ellipsized, chevron
`.combo-chev`) + `.combo-pop` (search `.combo-q`, `.combo-list`, `.combo-opt` rows with
`.combo-tick`, `.combo-foot` clear). Checkboxes: `.pk-on` (16px, checked = accent fill +
`--accent-ink` tick, indeterminate = accent wash + bar, dashboard.css:165-171).
Do: every input has a label (`.lbl`/`.setl` or `aria-label`); 32px desktop / 44px touch.
Don't: leave OS-native select chrome (use `select.chip` + `.selwrap`).

### Toasts

Canonical: `.notices` + `.toast` (dashboard.css:2056-2084) — fixed top-right stack under
the app bar (`min(380px, 100vw - 32px)`), never takes layout space. Anatomy: 20px icon
(`.toast-ico`, coloured `--sev`), `.toast-title` (600 14px/20px), `.toast-text` (muted),
optional `.toast-actions`, 32px `.toast-x` close. Severity via `data-sev`:
`info→--accent`, `ok→--z-ok`, `warn→--z-warn`, `error→--z-bad` (the `--sev` custom
property drives border/icon). Enter: `toast-in .18s ease-out` (off under reduced motion).
At `<=599px` the stack moves to the bottom, full width.
Do: severity colour + icon + text (never colour alone). Don't: stack more than one
dismissible action; don't animate layout shifts.

### Drawers

Canonical: `.drawer` (dashboard.css, "Drawer" block) is the single side-panel component:
fixed right, `min(460px,92vw)`, `--card`, `border-left`, slide `translateX(100%)` ↔ `.open`,
`--elev-3` shadow, closed state `visibility:hidden` (out of tab order), `#scrim`
(`z-index:65`, 45% black). `#drawer` (logs) and `#pdrawer` (project detail) both carry
`class="drawer"`; the id rules only set `z-index`. Header `.dhead` + filter tabs
`.dtabs`/`.dtab` (`.on` = accent fill). Variant `.drawer-wide` (420px, clipped overflow) is
the detail size. Responsive: 641-1024px → `60vw` (not `.drawer-wide`); `<=640px` → bottom
sheet for both (`width:auto`, 92dvh, top corners `14px`, drag handle). Transitions are off
under `prefers-reduced-motion`. Guard: `tests/check_one_drawer.js`.
Both drawers and their scrims must be direct children of `<body>` (an unclosed
`#lnmodal` once swallowed `#pdrawer`, so `position:fixed` collapsed inside a transformed
ancestor). Guard: `tests/check_pdrawer_fixed.js`.
Do: one drawer component with size variants; scrim + focus trap + Esc. Don't: add a third
drawer shell.

### Modals & scrims

Canonical: one centered modal + one scrim pattern. Shipped shells: `#tmodal` (760px,
transcript), `#lnmodal` (920px, timeline), `#sfmodal` (680px, session finder, top-anchored
12vh) with scrims `#tscrim`/`#lnscrim`/`#sfscrim`/`#pdscrim` — 7 near-identical fixed
shells = mismatch 8; migrate one modal per PR to `.modal` + `.scrim` with size modifiers
(`modal` 760 / `modal-wide` 920 / `modal-command` 680). Shared behaviour: `--radius-ctl`,
`.thead`/`.pdhead` headers, body scroll region, `transform:translate(-50%,-50%) scale(.96)`
→ open, 160ms, `<=640px` full-screen for `#tmodal`. `#helpwrap`/`#helppanel` is the large
overlay (900px, 88vh) variant of the same grammar.
Do: native `<dialog>` where possible (`.fbdlg` gets focus trap + Esc free,
dashboard.css:138-143). Don't: a modal without a scrim or without Esc.

### Menus & popovers

Canonical: `.popover` shell — `--card`, `1px --border`, `--radius-ctl`, `--elev-2`-class
shadow. Instances: `#barmenu` (app-bar overflow, min-width 172px, dashboard.css:682),
`.fb-pop` (fleet "more", `min(640px,86vw)`), `.combo-pop` (360px), `.respop` (profile
resolution, 300-440px), `.rangepop` (custom date range). All: `top:calc(100% + 6px)`,
`[hidden]` when closed, `aria-expanded` on the trigger (`.fb-more[aria-expanded=true]`
gains accent border + wash ring).
Do: one placement grammar (below-start, flip inside viewport). Don't: raw shadows.

### Tooltips

Canonical: `.qtip` (dashboard.css:977-984) — `position:fixed`, max-width 300px, 14px text,
`--card` with accent-tinted border, 10px rotated-square arrow keyed by `data-side`
(top/bottom/left/right) and `--ax/--ay` anchor vars, `--elev-3`-class shadow.
Content grammar: `.ft-h` title + `.ft-r` key/value rows (`carTip`, flow.js:275-295).
Placement: `qtPlace` (flow.js:453-471) — below the jar, else above, else beside; first
fit that avoids the lid and the viewport edge.
`#lntip` (dashboard.css:1325) and `.hv-tip` (hive.css:13) are themeable instances of this
one component — the three-shell drift is mismatch 7; new tooltips are `.qtip`.
Do: hover AND focus both open it (keyboard parity). Don't: a fourth tooltip shell.

### Charts

Stack: Chart.js (CDN) with a stub fallback when offline (`charts.js:12-25`); canvas reuse
guard (`charts.js:46-53`). Colours come from `PAL` (`web/js/palette.js:17`) and the
`--pal-*`/`--wash-*` tokens; axes/ticks tint per theme on `readTheme()`.
Grammar: bar (`views.js:296`), doughnut with `cutout:'55%'` (`views.js:752`), stacked
(`views.js:760`), sparkline `sparkSvg` (`live.js:426`, 28px in KPI slots), gauge `.loe`
(single SVG component, `--gauge-size` presets 56/84/132px, `arc-sweep .6s
cubic-bezier(.22,1,.36,1)` on refresh, `cost-pulse` on danger), activity heatmap
(`.hm-*`, accent intensity ramp l0-l5), force graph `#flow` (SVG, no d3).
Every data view carries loading / empty / error states (see below); empty charts hide
their box and keep a one-line message (dashboard.css:2043-2046).
Do: `--pal-*` for series colour, `--z-*` for state, `--muted` for axes. Don't: new hex
series colours (read tokens through `css('--pal-indigo')`, `main.js:30` — mismatches 1 and 3
resolved, mismatch 2 open).

### Life view — task-queue jars (`web/js/flow.js`)

Anatomy (`src/llm_telemetry/web/dashboard.html:165-168`, dashboard.css:830-974): `.qtrain` = three glass jars
in a 3-column grid (1 column at `<=900px`), each `.qt-sec` = `.qt-lid` + `.qt-name` +
`.qt-n` count + `.qt-body` (glass silhouette, liquid `--fill` with wave) + `.qt-cars`
(ball pit) + legend.

- **Material tokens:** BOTH themes read the 15 `--jar-*` tokens
  (`--jar-glass/-edge/-ink/-label/-label-soft/-lid-top/-lid-bot/-shadow/-glow/-ring` and the
  kind marbles `--jar-hermes/-pi/-claude/-codex/-wait`). The light values live in the
  `:root,[data-theme="light"]` block of `tokens.css`; the `[data-theme="dark"]` block declares
  the same 15 tokens, each equal to the literal the dark jar painted before tokenising
  (`--tint` = white, `--shade` = black, `--kind-*`/`--qk-wait` for the marbles), so dark renders
  unchanged. The shared jar rules and the `#qcard` kind mapping are no longer gated to light;
  `dashboard.css` holds no raw hex for the jar.

- The three jars are **Depot** (requests queued at an Ollama host), **On the line**
  (running sessions) and **Yard** (finished sessions). There is **no "oven" element** in
  the code — Depot / On the line / Yard are the canonical names (`flow.js:14-17`,
  `aria-label="Depot: waiting"` etc. `src/llm_telemetry/web/dashboard.html:166-168`).
- Per-jar accent `--jc` (dashboard.css:832-834) drives the lid border, name tint and
  liquid: Depot `var(--muted)` (light: `color-mix(in srgb,var(--jar-edge) 70%,var(--muted))`,
  dashboard.css:2237), On the line `var(--z-ok)`, Yard `var(--accent)`. It is the ONLY
  per-jar colour knob — the liquid is tinted from it via `color-mix()`.
- One task = one ball (`.qt-ball`, keyed DOM reused across 5s polls). Ball size steps
  `QT_MAX:28px` → `QT_MIN:18px` (`flow.js:111-112`) until the pile fits `QT_FILL:0.5`;
  overflow goes to a `.qt-overflow` `+N` chip (opens the session finder). Jars never scroll.
- **HARD RULE (see below): every ball and the jar legend show the PROVIDER BRAND SVG** via
  `qtBallIcon` → `provLogoSvg(model,14,…)` / `provOf` (`flow.js:117-126`, `views.js:180/245`).
  A depot ball with no model shows the Ollama logo (`'local'`); an unknown provider gets a
  neutral hexagon — **never a letter**. The white contrast disc `.qt-gl::before`
  (dashboard.css:905-906) keeps the mark legible at `QT_MIN 18px`; if legibility bites,
  raise `QT_MIN` or thicken the disc — never letters. Legend `#qt-leg-ico` uses the same
  icon path (`flow.js:129-133`).
- Ball states: `.qt-q` waiting (`--qk-wait` / `--jar-wait`), `.qt-run` capsule with pulse
  ring + glow, `.qt-warn` ring (`--z-warn`/`--jar-ring`) for waiting-on-approval, `.qt-ghost`
  flight copy, `.qt-arrive`/`.qt-land`/`.qt-leaving` transitions. Ball hue: profile hue for
  Hermes (`profileHue`), `--kind-*` for fleet agents, kind remaps `--jar-hermes/pi/claude/codex`
  in BOTH themes (`#qcard` remap, `dashboard.css:2231`).
- Motion: ghost flights Depot→Line (paired by count) and Line→Yard (exact session id),
  600-900ms arcs, 70ms stagger, max 4 concurrent (`qtFly`, flow.js:319-354); splash on
  landing (`qtSplash`, flow.js:308-313); slosh on count change; whole-train sway while
  running. All of it dies under `prefers-reduced-motion` (dashboard.css:974-980) and
  `qtFly` no-ops.
- A11y: balls are `<button>`s with `aria-label` (`waiting|running|finished: … · model · meta`,
  `paintBalls` flow.js:235), focus ring 2px `--accent`, legend decorative (`aria-hidden`),
  jar sections `role="group"` with labels.
- `?demoQueue=1` cycles one synthetic task Depot→Line→Yard every 3s for motion preview
  ONLY (`flow.js:66-89`) — it must never run against real traffic displays.
- Light/dark: both themes read the `--jar-*` tokens; dark values reproduce the base glass
  treatment, light jars additionally restyle from them
  (`:root:not([data-theme="dark"])`, dashboard.css:2228-2274). Each marble keeps
  ≥3:1 vs `--jar-glass` and its icon ink ≥4.5:1 (`tests/check_jars_light.js`).

Do: provider SVGs only; keyed DOM; splash on landing (not on poll). Don't: letters on
balls (b62a823 regression), scrolling jars, half-hidden balls.

### Hive tab (`web/js/hive.js` + `web/css/hive.css`)

The Hive is the fleet's living map: hex nodes per worker/agent, animated edges for real
comms, the operator's neon head as the emotional centrepiece, and a pressure gauge.

- Data: real activity only, from the collector (`/api/hive`, `/api/hive/stream`). **No
  invented events, ever.** No scream audio (banned: `v/a_aah.mp3`); the high-pressure
  sound is `pressure_kettle.mp3` (HARD RULE 2).
- Colours: ONLY `--hv-*` semantic tokens and family colours `--hv-fam-<id>`
  (`colors.hv-fam-*`). Node stroke = family colour `--c`; fills `--card`; states
  `.hot` (glow + `2.4` stroke), `.idle`, `.blocked` (`--z-bad` dashed), `.nodata` (dotted).
  No hex literals in `hive.js`/`hive.css` (mismatch 24: `hive.js:32` still synthesises
  `hsl(<hash>,70%,62%)` and `hive.js:194` `hvRgb` builds `rgb()` strings — map the four
  families to `--hv-fam-*`; hash colour only as a documented fallback for unknown families).
- The operator's head (`.hv-hz-*`): `--hv-fill` egg, `--hv-feat` eyes/brows, `--hv-teeth`,
  rim gradient `--hv-rim-top-0..4` / `--hv-rim-bot-0..4` and mouth `--hv-mouth-0..4`
  selected per anger level 0→1 by `hive.js`; flame ramp `--hv-flame-0..4`; halo `--hv-halo`.
  Theme-independent: a lit head on its own dark fill in both themes.
- Pressure gauge (`.hv-gauge`, hive.css:52-57): 200px card, `.hv-g-bar` fill coloured
  `--hv-gauge-lo/mid/hi` (= `--z-ok/warn/bad`) by `data-level=lo|mid|hi`.
- Comms: speech bubbles (`.hv-bubble`), packets (`.hv-pk`, `.hv-p`),
  waves (`.hv-wave.ok/.bad`), flash/shake FX — all semantic tokens only. Panels
  `.hv-panels` (3fr/2fr, single column at `<=900px`): comms list `#hive-clist`
  (`.hv-cm.good/.bad`) and feed `#hive-feed` (`.hv-st-done`/`.hv-st-blocked`).
- Motion: `hv-flow` edge dashes, `hv-bob`, `hv-blink`, `hv-look`, `hv-talk` — all off
  under `prefers-reduced-motion` (hive.css:46, 74).
- Tooltip `.hv-tip` (fixed, 330px, `--border-strong`) merges into the canonical `.qtip`
  (mismatch 7).

Do: real events, `--hv-*` colours, per-family `--hv-fam-<id>`. Don't: fabricated activity,
scream audio, raw colours, letters as provider marks.

### Standalone Hive page (read-only reference)

The standalone `beinno-hive` page (one ~2,455-line file with a single inline `<style>`,
living in a separate internal workspace, not in this repo) is reference material for the
in-app Hive tab. Read-only reference: do not edit it or restart its service; retiring it
needs the owner's explicit OK. All Hive work happens in the in-app tab.

- Its `:root` (`--bg:#05060a; --fg:#f5f5f5; --mute:#8a8f9a; --card:#0f1118`, note the
  `--mute` spelling vs `--muted`) matches the dark tokens exactly; borders `#1d2130` /
  `#262a36` match `--border`/`--border-strong` dark.
- Drift to be reconciled during the Hive move (mismatch 25): raw
  one-off colours (`#fff`, `#ffd23f` shout, `#2a2f40` gauge border, `#9aa4b8` gauge label,
  …), `Impact,"Arial Black"` shout face, 9 radius one-offs, font stack missing `Roboto`,
  only 4 CSS variables vs 60+ tokens, permanently dark (no `data-theme`).
- A light theme for the standalone page is **out of scope unless the product owner asks**.

### Loading, empty & error states

Every data view designs all four states (family rule):

- Loading: `.state-skeleton` shimmer lines (`.skel-line`, `skel-shimmer 1.4s`, frozen under
  reduced motion; state.js renderers, dashboard.css:2210-2214).
- Empty: `.empty` (icon `.e-ico`, `.e-msg`, `.e-hint`) or the `state-empty` renderer; cards
  collapse to one line; jars show `data-empty` text at the pit floor.
- Error: `.state-error` with `.state-lasterr` + `.state-action` retry; failing feeds show
  the real error text — never a fake healthy state.
- Success/freshness: `.stamp` with `data-stamp-state=fresh|old|stale` — green pulse only
  while the feed is actually live, amber `--z-warn` old, `--z-bad` stale with a real link
  to Health (dashboard.css:43-68). "No reading" is `--muted`, never green.

## Do's and Don'ts

Do:

- Read DESIGN.md before any visible change; reuse the components above (search first —
  a second Button, Modal, Toast or Tooltip is a bug).
- Use named tokens exactly as named here (`var(--bg)`, `colors.bg` maps to `--bg`).
- Check contrast in BOTH themes: text 4.5:1, large text/UI 3:1.
- Give every icon-only control an `aria-label`; keep hit targets 28/32px desktop and 44px
  touch.
- Respect `prefers-reduced-motion` for every new animation.
- Design loading / empty / error / success for every data view.

Don't:

- Add raw colours, font families, or one-off spacing/radius/shadow/z-index values outside
  `tokens.css` (HARD RULE 3). The scale lacks a step? Add a token to `tokens.css` and to
  this file in the same PR.
- Use `--z-*-fg` as text on `--bg`/`--card`; use the `--z-*` value itself (or the
  **proposed** `--z-*-text`, below) for text on surfaces.
- Bake theme-specific colours (`bg-white`/`text-black` behaviour); semantic tokens only.
- Rename tokens to look nicer — agents grep these names.
- Fix unrelated code-vs-spec drift in a feature PR: report it (Known mismatches → an issue to the maintainers).

## Motion

Tokens (tokens.css, theme-independent): `--motion-fast:120ms` (hover/press, tooltips,
ball settle), `--motion-normal:200ms` (modal, scrim, toast, width/transform tweens),
`--motion-slow:300ms` (drawer slide, ball repack). Every `transition` in the web css uses
one of these; raw values map to the nearest token (<=150ms fast, <=260ms normal, else slow).
Intentional exception: the drawer and `#scrim` were `.22s` and use `--motion-slow`
(dashboard.css:1209, 1212, 1217) so the slide reads as a larger surface.

| Interaction | Duration | Easing | Where |
|---|---|---|---|
| hover/press state layers | `--motion-fast` | `ease` | chips, nav, rows (×16) |
| drawer slide | `--motion-slow` | `ease` | `#drawer` (dashboard.css:1207, transition at 1209) |
| modal open | `--motion-normal` | `ease` | `#tmodal`/`#lnmodal` |
| command modal | `--motion-fast` | `ease` | `#sfmodal` |
| toast in | `--motion-normal` | `ease-out` | `toast-in` |
| ball settle | `--motion-fast` | `cubic-bezier(.2,.8,.2,1)` | `.qt-ball` |
| ball flight | `600-900ms` (distance-scaled) | `cubic-bezier(.32,0,.67,0)` → `cubic-bezier(.33,1,.68,1)` | `qtFly` (flow.js:337-341) |
| splash / slosh | `1s` / `.65s` | `ease-out` | `qtSplash`/`qt-slosh` |
| gauge arc sweep | `.6s` | `cubic-bezier(.22,1,.36,1)` | `.gval` |
| title gradient | `12s` | `linear` | `hive-title` |
| pulses (dot, cost, ball ring) | `1.1s-2s` infinite | `ease-in-out`/`ease-out` | `.dot`, `cost-pulse`, `qt-ball-pulse` |

Intentional raw-duration exceptions (not transitions, enforced by
`tests/check_css_motion_tokens.js` which only allows the liquid fills below): looping
or one-shot keyframe animations keep raw durations — `.dot`/`p` 2s, `bwpulse` 1.1s,
`bb` 1.05s equaliser bars, `cost-pulse` 1.3s/2.2s, `qt-ball-pulse` 1.8s, `qt-wave`
3.2s/4s, `qt-sway` 5s, `qt-splash`/`qt-glow` 1s, `qt-slosh` .65s, `qt-bump` .45s,
`qt-ball-in/land/out`, `arc-sweep` .6s, `hive-title` 12s, the `hv-*` hive animations,
skeleton shimmer; plus the jar liquid-level transitions (`height`/`bottom` `.8s`).
Route new transitions through `var(--motion-*)`; the guard fails on raw durations.

Reduced motion (`prefers-reduced-motion: reduce`, 16 blocks (14 in dashboard.css, 2 in hive.css)): all jar/train animation and
transitions off (arrivals become a `.12s` fade, ghosts hidden), toast entrance none, drawer
transitions none, nav transitions none, title gradient freezes, skeleton shimmer off,
gauge/pulse/dot animations off, `qtFly` refuses to run. Any new animation must join one of
these kill switches.

## Accessibility

Focus: global `:where(a,button,input,select,summary,[tabindex]):focus-visible` →
`2px solid var(--accent)`, offset 2px (dashboard.css:699-700); variants use
`--state-focus` or inset offsets on dense rows. Skip link `.skip` (z-index 200,
dashboard.css:229-230).

Labels: 42 `aria-label` uses. Of 51 `<button>` template strings in `web/js`, 10 carry
`aria-label` and 19 `title` — the glyph-only remainder (sound toggle `live.js:1005`, zoom,
drawer close, overflow chip) is **mismatch 22**. Jar sections, balls and the legend carry
real labels (Life view above). Form fields pair with `.lbl`/`.setl` labels.

Target sizes: `--ctl-sm:28px` / `--ctl-md:32px` floors; `--ctl-lg:44px` at `<=600px`,
coarse pointers (`pointer:coarse`) and `<=480px` for `button,a,[role=button],.btn,.chip,.tab`
(dashboard.css:2037-2042, 2159, 2231-2236). Inside dense tables the whole row is the target.

Motion & forced colors: `prefers-reduced-motion` covered above (16 blocks: 14 in
dashboard.css, 2 in hive.css); `forced-colors:active` now has **two** blocks
(gradient title → `currentColor`, dashboard.css:2225-2226, plus the Hive/SVG guard).
Hive SVG fills and qt balls are still not fully covered — **mismatch 23** (extend the
`@media (forced-colors:active)` block to `.hv-hex`, `.hv-crown` and qt balls).

### Contrast (computed WCAG 2.1, sRGB relative luminance, both themes)

| Pair | Theme | Ratio | Required | Pass |
|---|---|---|---|---|
| `--fg` on `--bg` | light | 15.99 | 4.5 | pass |
| `--fg` on `--bg` | dark | 18.58 | 4.5 | pass |
| `--fg` on `--card` | light | 16.57 | 4.5 | pass |
| `--fg` on `--card` | dark | 17.30 | 4.5 | pass |
| `--muted` on `--bg` | light | 4.60 | 4.5 | pass |
| `--muted` on `--bg` | dark | 6.25 | 4.5 | pass |
| `--muted` on `--card` | light | 4.77 | 4.5 | pass |
| `--muted` on `--card` | dark | 5.82 | 4.5 | pass |
| `--accent` on `--bg` | light | 5.55 | 4.5 | pass |
| `--accent` on `--bg` | dark | 8.91 | 4.5 | pass |
| `--accent` on `--card` | light | 5.76 | 4.5 | pass |
| `--accent` on `--card` | dark | 8.30 | 4.5 | pass |
| `--accent2` on `--bg` | light | 5.16 | 4.5 | pass |
| `--accent2` on `--bg` | dark | 6.44 | 4.5 | pass |
| `--accent2` on `--card` | light | 5.35 | 4.5 | pass |
| `--accent2` on `--card` | dark | 6.00 | 4.5 | pass |
| `--z-ok` on `--bg` | light | 5.23 | 4.5 | pass |
| `--z-ok` on `--bg` | dark | 6.37 | 4.5 | pass |
| `--z-ok` on `--card` | light | 5.41 | 4.5 | pass |
| `--z-ok` on `--card` | dark | 5.93 | 4.5 | pass |
| `--z-warn` on `--bg` | light | 5.52 | 4.5 | pass |
| `--z-warn` on `--bg` | dark | 8.24 | 4.5 | pass |
| `--z-warn` on `--card` | light | 5.72 | 4.5 | pass |
| `--z-warn` on `--card` | dark | 7.67 | 4.5 | pass |
| `--z-bad` on `--bg` | light | 5.53 | 4.5 | pass |
| `--z-bad` on `--bg` | dark | 5.47 | 4.5 | pass |
| `--z-bad` on `--card` | light | 5.73 | 4.5 | pass |
| `--z-bad` on `--card` | dark | 5.09 | 4.5 | pass |
| `--z-ok-fg` on `--bg` | light | 7.47 | 4.5 | pass |
| `--z-ok-fg` on `--bg` | dark | 17.09 | 4.5 | pass |
| `--z-ok-fg` on `--card` | light | 7.74 | 4.5 | pass |
| `--z-ok-fg` on `--card` | dark | 15.91 | 4.5 | pass |
| `--z-warn-fg` on `--bg` | light | 7.13 | 4.5 | pass |
| `--z-warn-fg` on `--bg` | dark | 17.22 | 4.5 | pass |
| `--z-warn-fg` on `--card` | light | 7.38 | 4.5 | pass |
| `--z-warn-fg` on `--card` | dark | 16.03 | 4.5 | pass |
| `--z-bad-fg` on `--bg` | light | 7.32 | 4.5 | pass |
| `--z-bad-fg` on `--bg` | dark | 16.45 | 4.5 | pass |
| `--z-bad-fg` on `--card` | light | 7.59 | 4.5 | pass |
| `--z-bad-fg` on `--card` | dark | 15.31 | 4.5 | pass |
| `--border-input` on `--card` (UI part) | light | 5.09 | 3.0 | pass |
| `--border-input` on `--card` (UI part) | dark | 3.71 | 3.0 | pass |
| `--accent-ink` on `--accent` | light | 5.76 | 4.5 | pass |
| `--accent-ink` on `--accent` | dark | 8.91 | 4.5 | pass |
| `--border` hairline (dividers) | both | 1.27 | 3.0 | allowed: decorative only |

The UI-graphic pair `--border-input` carries its 3:1 bar in the Required column. `--accent-ink` is text/icon ink on `--accent`, so it keeps its 4.5:1 text bar. `--border` is a decorative hairline (1.27:1), exempt as non-essential. The solid `--z-*` badge fills use `--card` ink, which is the `--z-ok` / `--z-warn` / `--z-bad` on `--card` row set above. The old "pale `--z-*-fg` on badge fill" and "`--accent2` fails light" rows are gone; both were resolved by the status-ink and accent restyles.

**Lint-gate:** `npx -y @google/design.md lint DESIGN.md` on this commit reports 0 errors, 158 warnings (155 `orphaned-tokens` for tokens used only in prose and CSS, `missing-primary` because the brand colour is named `--accent`, and two `contrast-ratio` findings on `nav-item-active` and `badge` whose backgroundColor is an alpha value (`#1f62c91a`), which the linter cannot composite, so it reports 1.00:1 against a transparent surface; the real pairs are measured in the contrast table above) and 1 info.

### AA work resolved in wave 2 (verified in code)

- `--accent2` light is now `#566e7e` (tokens.css:107): 5.16/5.35 on bg/card, dark unchanged.
- `--z-*-fg` light is now deep status ink (`#2d5c3f/#6b5216/#8c3a33`, tokens.css:128-130);
  it is text-on-surface, all six light pairs ≥7.13:1.
- Dark `--z-*-fg` already passed on surfaces; unchanged.
- Badge fills now use `--card` ink (`.navbadge.alert`, `.qv-astat.qv-bad`), not `--z-*-fg`.
- No failing text pair remains in the measured token set. Remaining accessibility debt is
  the icon-only controls (mismatch 22) and forced-colors coverage (mismatch 23).

## HARD RULES

1. Jar balls and the jar legend show the PROVIDER BRAND SVG icon via
   `provLogoSvg`/`provOf` (views.js) — NEVER letters. `b62a823` (family letter glyphs
   H/pi/C/X/O) was a reverted regression and must never return, be restored or be
   re-implemented. Guard: `tests/check_qt_ball_provider_icons.js` — never delete, skip or
   loosen it. Legibility at `QT_MIN 18px` is fixed with the contrast disc or a bigger
   `QT_MIN`, not with letters.
2. Hive shows real activity only: no invented events; no scream audio (banned:
   `v/a_aah.mp3`; the high-pressure sound is `pressure_kettle.mp3`). Hive colours come
   only from the `--hv-*` tokens (family colour via `--hv-fam-<id>`).
3. Hex/rgb/hsl colour literals are allowed only in `src/llm_telemetry/web/css/tokens.css`
   (stylelint `color-no-hex` enforces hex everywhere else; `.stylelintrc.json:21-31`).
4. Builds and scripts use `.venv/bin/python` — system `python3` lacks `llm_telemetry`.
   Build entry: `.venv/bin/python -m llm_telemetry.build_dashboard OUT.html`.
5. Never add a second Button, Modal, Drawer, Toast or Tooltip — extend the canonical
   component in this file first.
6. Text ≥4.5:1, large text/UI ≥3:1, in BOTH themes. `--z-*-fg` is status ink on
   `--bg`/`--card` only; a solid `--z-*` fill pairs with `--card` text. Never put
   `--z-*-fg` on its own fill (that was the old, now-reversed, rule).
7. Every icon-only control gets an `aria-label`; every animation respects
   `prefers-reduced-motion`.
8. `AGENTS.md`/`CLAUDE.md` are protected agent-instruction files — headless runs must not
   write them; leave that to an approved interactive pass.
9. When code and this file disagree and your change doesn't need to settle it, do not fix
   it in your PR — report it in an issue to the maintainers.

## Known mismatches

Code vs. spec gaps re-measured at `6ed4b08`. Numbering is stable: hard rules and component
sections cite these numbers. `RESOLVED` means verified in this wave; do not re-open.

1. **Raw hex colours in JS** — **RESOLVED** — 0 JS hex. Do not reintroduce; read tokens
   through `css()`.
2. **Raw rgb/hsl in JS** — **OPEN**, 11 instances — runtime gradients/palette maths in
   `palette.js:51`, `main.js:36`, `views.js:2319`. *tracked as an open ticket*
3. **Status token values duplicated as literals** — **RESOLVED** — 0 duplicate status
   literals in JS; `Z` is read from tokens.
4. **`--z-*-fg` contrast on light surfaces** — **RESOLVED** — light ink is
   `#2d5c3f/#6b5216/#8c3a33` (tokens.css:128-130), text on `--bg`/`--card`; all measured
   pairs ≥7.13:1. Badges pair solid fills with `--card`.
5. **`--accent2` light fails AA** — **RESOLVED** — `#566e7e` (tokens.css:107) = 5.16/5.35
   on bg/card.
6. **Raw rgb/hsl in `dashboard.css`** — **RESOLVED** — 0 outside `tokens.css`.
7. **Three tooltip implementations** — **OPEN** — `.qtip` (dashboard.css:977-984),
   `#lntip` (1325), `.hv-tip` (hive.css:13); unify on `.qtip`. *tracked as an open ticket*
8. **Three modal shells and four scrims** — **OPEN** — `#tmodal`/`#lnmodal`/`#sfmodal` +
   `#tscrim`/`#lnscrim`/`#sfscrim`/`#pdscrim`; one `.modal` + `.scrim`.
   *tracked as an open ticket*
9. **Two drawers** — **RESOLVED** — `#drawer` and `#pdrawer` share `.drawer`;
   `#pdrawer` is `.drawer-wide`.
10. **Two app bars** — **OPEN** — `.appbar` (670) vs `#appbar` (2166-2168); keep `#appbar`,
    delete the retired one; `#nav` vs `#navdrawer` in the same cleanup.
    *tracked as an open ticket*
11. **Two dropdown families + 3 chip shapes** — **OPEN** — `select.chip` (203-211) vs
    `.combo-btn/.combo-pop` (2109-2116), `.chip`/`.fchip`/`.pchip`; one chip spec with
    select/button variants. *tracked as an open ticket*
12. **Jar material tokens** — **RESOLVED** — declared in both themes (light 175-193, dark
    408-431); shared rules + `#qcard` remap; light refinement gated as before.
13. **Motion tokens** — **RESOLVED** — `--motion-fast/normal/slow` = 120/200/300ms
    (tokens.css:217-219), 51 uses; keyframes and jar liquid fill are documented exceptions.
14. **Z-index layer scale** — **RESOLVED** — 20 `--layer-*` tokens (tokens.css:220-238),
    used 27×; only 17 intentional jar-interior raw values (0-9) remain.
15. **Spacing scale bypass + drifting `--sp-2`** — **OPEN (drift fixed)** — `--sp-2`
    duplicate is removed and `tokens.css` is the single source; **188 raw px
    padding/margin/gap declarations** (plus 7 `--gap`/`--pad` custom properties) remain vs
    241 `--sp-*` uses. *tracked as an open ticket*
16. **Radius one-offs** — **RESOLVED (LLMTELEMET-345)** — the 9 raw radii: `50%` ×3 →
    `--r-full`, `999px` ×2 → `--r-pill`, `var(--radius,8px)` → `--r-md`; `0` and the
    remaining jar compounds are documented exceptions (see Shapes).
17. **Shadows off the `--elev-*` scale** — **OPEN** — **43 `box-shadow` declarations**
    (36 literal, 7 `none`/custom-property) vs **10 `--elev-*` uses**; `--elev-0` does not
    exist. Map popovers → `--elev-2`, modals/tooltips → `--elev-3`.
    *tracked as an open ticket*
18. **Type-scale bypass** — **RESOLVED** — 0 raw `font-size:13px|14px`; `--fs-2xs` has no
    declaration and 0 references; `--fs-2xl:28px` ships with 3 uses.
19. **Mono stack drift + undeclared `--mono`** — **RESOLVED** — one token at
    `tokens.css:245`, 5 uses, no raw mono stack outside `tokens.css`.
20. **Breakpoint sprawl** — **OPEN** — **17 distinct media expressions**; snap
    `479/480`, `599/600`, `639/640/641`, `899/900`, `1023/1100/1279` to the named scale.
    *tracked as an open ticket*
21. **No RTL scaffolding** — **OPEN** — 0 `dir` attributes, 0 logical properties,
    **62 `left|right:` declarations**, `margin-left` ×34 vs `margin-right` ×6. LTR-only
    today; convert to `inset-inline-*` before Arabic ships. *tracked as an open ticket*
22. **Icon-only buttons missing `aria-label`** — **OPEN** — 42 `aria-label` uses; of 51
    `<button>` strings, 10 have `aria-label` and 19 `title` (e.g. sound toggle
    `live.js:1005`). *tracked as an open ticket*
23. **Partial `forced-colors` coverage** — **OPEN** — 2 blocks; `.hv-hex`, `.hv-crown` and
    qt balls uncovered. *tracked as an open ticket*
24. **Hive generates raw colours at runtime** — **OPEN** — `hive.js:32` `hsl(<hash>,…)` and
    `hive.js:194` `hvRgb`; map families to `--hv-fam-<id>`, keep hash only as fallback.
    *tracked as an open ticket*
25. **Standalone Hive drifts from tokens.css, no light theme** — **DEFERRED / out of
    scope** — the standalone page uses `#2a2f40`/`#9aa4b8` (189),
    `Impact,"Arial Black"` (121), 9 radius one-offs, missing `Roboto`, permanently dark.
    Different project, kept as a read-only reference; not touched in this pass. Reconcile
    during the Hive move if the owner asks (retiring it needs the owner's explicit OK).
    *tracked as an open ticket*

### Lint alpha-contrast warnings (representation artifacts, not numbered mismatches)

The linter compares each text colour with the raw alpha background colour instead of the
composited surface, so both of these report 1.00:1 even though the rendered pairs pass. They
are recorded here so the lint result is not mistaken for two additional defects:

- `nav-item-active` — `#1f62c9` text on `#1f62c91a` (`components.nav-item-active`,
  `tokens.css:101`): the running rule paints `color-mix(in srgb,var(--accent) 14%,transparent)`
  over the card (`dashboard.css:330-333`); composited over `--card` light it is **4.71:1**.
- `badge` — `#1a201c` text on `#1a201c1f` (`components.badge`, `tokens.css:97`): `.navbadge`
  paints the 12%-alpha `--border` over the card (`dashboard.css:651-654`); composited over
  `--card` light it is **13.03:1**.

### Wave-2 verification summary

`docs/design-audit.md` records the full re-audit: 0 CSS colour literals outside
`tokens.css`, 0 JS hex, 11 JS rgb/hsl; 188 raw spacing; 17 raw z-index; 43 shadow
declarations vs 10 `--elev-*`; 0 RTL scaffolding. The lint result is **0 errors /
158 warnings / 1 info**; 155 warnings are orphaned front-matter tokens (140 original plus
the 15 resolved dark jar literals, which CSS uses but no front-matter component cites), the
two alpha warnings above are the only contrast warnings, and one is `missing-primary`.
Fluid `clamp()` type steps and the `50%` circle radius are documented in the prose tables,
not the literal-only token map.

## Breakpoints

Scale: 360 480 640 900 1024 1280 1600. A width query is on scale when max-width is N or N-1 and min-width is N or N+1.
