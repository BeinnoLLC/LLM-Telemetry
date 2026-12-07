# T-26 test-suite mapping audit (Run A)

Ticket: LLMTELEMET-297 (Next.js T-26, test-suite migration completion).
Plan of record: `docs/plans/node-nextjs-migration.md` (branch `docs/node-migration-plan`), §3 test inventory, §8 CI, §10 row T-26.
Base: `origin/main` at `a569cb9`. Audit only: no test or source file was changed.

## 1. Inventory

| Tree | Kind | Count |
|---|---|---|
| `tests/` | `check_*.js` (jsdom DOM/guard suites) | 156 |
| `tests/` | `drive_*.js` | 1 |
| `tests/` | `unit_*.mjs` (module units via `tests/lib/isolate.mjs`) | 21 |
| `tests/` | **JS suites run by `run-all.js`** | **178** |
| `tests/` | `test_*.py` (pytest) | **67** (the ticket said 66; 67 files exist at `a569cb9`) |
| `apps/web/tests/unit/` | vitest jsdom `*.test.ts(x)` | 55 files at `a569cb9` (the ticket said 43); 84 at `19c45ac` after Runs B/C/D/G |
| `apps/web/tests/parity/` | vitest parity vs Python oracle (`serve-reports`, `serve-responses`) + own `vitest.config.mts` | 2 test files |
| `apps/web/e2e/` | Playwright specs (smoke, sound, 6 parity specs) | 8 |
| `packages/collectors/tests/unit/` | vitest for the Node collectors | 23 |
| `packages/collectors/parity/tests/` | vitest collector parity (diff, e2e, normalize) | 3 |

The plan's §3 counts (63 py, 127/128 js) are stale; this doc uses the counts above.
`packages/collectors` is a new home not named in the ticket; Python collector tests map there.

## 2. Mapping table

Status key: **PORTED** = the assertion subject is covered in the new suite; **PARTIAL** = the subject exists in a new test but some assertions are not carried over (the note says which); **GAP** = no new home; **RETIRE?** = guards the legacy build pipeline (web/js bundling, Python asset build) and has no meaning in Next.js, so it needs an explicit retirement line in the cutover ticket (plan §3: "no test is dropped" unless listed); **PYTEST** = still runs as pytest in `tests/` (Python stack kept during overlap, plan §8), with the Node port named where one exists.

Matching was done on each legacy suite's header comment and imports against each new file's `describe`/`it` titles and greps of the assertion subject (e.g. `Unattributed`, `aria-sort`, `what-if`, `SessionsTree`), not on filenames alone. PARTIAL judgements are a reviewer's call; Run B should confirm each before porting.

### 2a. JS suites (178)

PORTED 54 · PARTIAL 65 · GAP 54 · RETIRE? 5 (refreshed at `19c45ac` after Runs B/C/D/G; at Run A it was PORTED 42 · PARTIAL 60 · GAP 71 · RETIRE? 5). A PARTIAL row from Runs B–D has a dedicated port whose remaining `it.skip`/`it.fails` each carry a skip-reason naming the legacy suite; the note gives the count.

| Legacy suite | Status | New home | Note |
|---|---|---|---|
| `check_accent2_text_contrast.js` | PORTED | None | Run B #312; no skips |
| `check_agent_cost_covered.js` | PARTIAL | apps/web/tests/unit/live-table.test.tsx (covered label), live-rows.test.ts | add per-agent "sub" cost cell cases |
| `check_agent_live.js` | PORTED | None | Run C #313; no skips |
| `check_agent_queue.js` | PARTIAL | None | Run C #313; 20 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_agents_alive.js` | GAP | — | vitest jsdom on home-board agents-alive panel (if rendered) |
| `check_agents_alive_poll.js` | PARTIAL | apps/web/tests/unit/use-live-home.test.ts (fetch path) | assert agents merged from fetched payload |
| `check_alerts.js` | PARTIAL | None | Run C #313; 3 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_arc_gauge.js` | GAP | — | vitest jsdom for gauge component once ported (no Next gauge yet) |
| `check_bandwidth.js` | PARTIAL | apps/web/tests/unit/live-table.test.tsx, apps/web/tests/unit/usage-panels.test.ts | Run D #314; 1 it.skip with skip-reason (removed dashboard chrome) |
| `check_bandwidth_panel.js` | PARTIAL | apps/web/tests/unit/usage-panels.test.ts, t25-detail-dom.test.tsx | add trend series + re-send panel shape |
| `check_brand.js` | GAP | — | vitest jsdom on AppShell: logo before title, inline SVG, no network |
| `check_breakpoint_scale.js` | PORTED | None | Run B #312; no skips |
| `check_bundle_boot_z.js` | RETIRE? | — | legacy single-script build ordering; obsolete once web/ deleted (Next bundles modules) |
| `check_chart_no_reanimate.js` | GAP | — | playwright: refresh twice, assert no re-animation (or vitest on ChartCard props) |
| `check_chip_family.js` | PARTIAL | None | Run B #312; 5 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_cloud_badge.js` | PARTIAL | apps/web/tests/unit/t24-provider-marks.test.tsx, provider-icons.test.ts (cloud vs local) | add Ollama-Cloud row never LOCAL badge case |
| `check_colors.js` | PARTIAL | None | Run B #312; 2 it.skip, 1 it.fails with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_completion_sound.js` | PORTED | apps/web/tests/unit/sound.test.ts, sound-toggle.test.tsx, e2e/sound.spec.ts |  |
| `check_concurrency_band.js` | PARTIAL | apps/web/tests/unit/usage-panels.test.ts | add peak label + subagent split cases |
| `check_context_compaction.js` | PARTIAL | apps/web/tests/unit/t25-detail-dom.test.tsx (ContextCards) | add yield / reasoning-share assertions |
| `check_cost_attribution.js` | PORTED | apps/web/tests/unit/cost.test.ts | Run D #314; no skips |
| `check_css_elevation_tokens.js` | PARTIAL | None | Run B #312; 1 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_css_motion_tokens.js` | PARTIAL | apps/web/tests/unit/tokens-guard.test.ts (reduced motion only) | add transition-duration var(--motion-*) scan |
| `check_css_no_raw_rgb.js` | PARTIAL | apps/web/tests/unit/tokens-guard.test.ts (hex only) | extend scan to rgb()/hsl() literals |
| `check_css_radius_tokens.js` | PORTED | None | Run B #312; no skips |
| `check_css_spacing_tokens.js` | PORTED | None | Run B #312; no skips |
| `check_css_z_layers.js` | PARTIAL | None | Run B #312; 1 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_dark_reload_theme.js` | GAP | — | playwright: reload in dark, read chart colours |
| `check_delegations.js` | PORTED | apps/web/tests/unit/t24-health-dom.test.tsx | Run D #314; no skips |
| `check_design_tokens.js` | PARTIAL | apps/web/tests/unit/tokens-guard.test.ts | port ratchet (colour literals only in tokens.css) to all apps/web css+tsx |
| `check_design_typography.js` | PORTED | None | Run B #312; no skips |
| `check_distinct.js` | PARTIAL | None | Run B #312; 1 it.fails with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_drawer_geom.js` | GAP | — | playwright: drawer real geometry (jsdom cannot) |
| `check_entry.js` | GAP | — | vitest jsdom smoke of entry page / playwright smoke covers boot |
| `check_explore_strip.js` | PORTED | apps/web/tests/unit/explore-cards.test.ts |  |
| `check_failures.js` | PORTED | apps/web/tests/unit/t24-health-dom.test.tsx | Run D #314; no skips |
| `check_fleet_bar.js` | PARTIAL | None | Run C #313; 1 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_flow.js` | PORTED | apps/web/tests/unit/flow.test.ts, flow-graph.test.tsx, e2e/life-flow-parity.spec.ts |  |
| `check_flow_touch.js` | GAP | — | playwright (touch emulation) pan/zoom/drag on FlowGraph |
| `check_flowdrag.js` | GAP | — | playwright drag-to-reposition + glow; vitest for glow scale |
| `check_forced_colors.js` | GAP | — | playwright with forcedColors emulation |
| `check_gauge_rebuild.js` | GAP | — | vitest jsdom once gauges exist in Next |
| `check_golden_fixtures.js` | PARTIAL | packages/collectors/parity/tests/*.test.ts | port key-drift detection against tests/fixtures/golden |
| `check_grafana_theme.js` | GAP | — | vitest: dark default + accent token in tokens forwarding |
| `check_graph_wheel_zoom.js` | PARTIAL | apps/web/tests/unit/orch-graph.test.tsx (wheel zoom) | add wheel zoom on FlowGraph |
| `check_health_layout.js` | PORTED | apps/web/tests/unit/t24-health-dom.test.tsx | Run D #314; no skips |
| `check_heatmap.js` | PORTED | apps/web/tests/unit/t25-detail-dom.test.tsx (Heatmap), detail-derive.test.ts |  |
| `check_heatmap_placement.js` | PARTIAL | apps/web/tests/unit/t25-detail-dom.test.tsx | assert heatmap only on /detail route |
| `check_hidden_alerts.js` | GAP | — | playwright hidden-tab (page.evaluate visibility) + sound on |
| `check_hive_comms.js` | GAP | — | Hive page not yet in Next; vitest after port |
| `check_hive_polygon_faces.js` | GAP | — | vitest jsdom after Hive port |
| `check_hive_provider_icons.js` | GAP | — | vitest guard after Hive port (sibling of qt guard) |
| `check_hive_sound.js` | GAP | — | vitest + playwright audio unlock after Hive port |
| `check_hive_tokens.js` | GAP | — | vitest token contrast scan after Hive port |
| `check_hive_view.js` | GAP | — | vitest jsdom render smoke after Hive port |
| `check_hmprov.js` | PARTIAL | apps/web/tests/unit/t25-detail-dom.test.tsx | add provider tint per heatmap cell |
| `check_home.js` | PORTED | apps/web/tests/unit/explore-cards.test.ts, home-load.test.ts |  |
| `check_home_above_fold.js` | PORTED | apps/web/tests/unit/home-kpi-cards.test.tsx, kpis.test.ts, e2e/home-parity.spec.ts |  |
| `check_hour_range.js` | GAP | — | vitest: 1h/6h/12h hour-grain filter in usage derive |
| `check_icon_button_aria.js` | GAP | — | vitest static/jsdom: every button has accessible name across components |
| `check_inline_sized_elements.js` | GAP | — | vitest static lint over components |
| `check_jars_glass.js` | PARTIAL | apps/web/tests/unit/jar-scene.test.tsx | add reduced-motion + fly path cases |
| `check_jars_light.js` | PARTIAL | None | Run B #312; 5 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_js_modules.js` | RETIRE? | — | legacy ES-module packaging of web/js; TS compile + next build replace it |
| `check_js_no_raw_hex.js` | PORTED | apps/web/tests/unit/flow-graph.test.tsx (no hex in Flow), tokens-guard.test.ts | extend no-hex scan to all .tsx |
| `check_js_order.js` | RETIRE? | — | web/js/order.json is legacy-only |
| `check_kinds.js` | PARTIAL | None | Run B #312; 3 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_kpi_dials.js` | PARTIAL | apps/web/tests/unit/home-kpi-cards.test.tsx | dials/sparklines not ported yet |
| `check_kpi_title_overflow.js` | PORTED | apps/web/tests/unit/home-kpi-cards.test.tsx (long label wrapping class) |  |
| `check_labels.js` | GAP | — | vitest jsdom chart label assertions |
| `check_latency.js` | PARTIAL | apps/web/tests/unit/usage-panels.test.ts | Run D #314; 1 it.skip with skip-reason (removed dashboard chrome) |
| `check_layout_pass2.js` | GAP | — | playwright layout assertions at phone width |
| `check_legend_tables.js` | GAP | — | vitest jsdom legend tables under time charts |
| `check_lifecycle_panel.js` | GAP | — | vitest jsdom Health lifecycle (compression pressure) panel |
| `check_live_badges.js` | PARTIAL | None | Run C #313; 7 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_live_fanout.js` | PARTIAL | None | Run C #313; 4 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_live_kpis_real_shape.js` | PORTED | apps/web/tests/unit/kpis.test.ts, home-kpi-cards.test.tsx |  |
| `check_live_models.js` | PARTIAL | None | Run C #313; 24 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_live_table.js` | PORTED | apps/web/tests/unit/live-table.test.tsx, live-rows.test.ts |  |
| `check_livegrid.js` | GAP | — | vitest CSS contract scan or playwright layout |
| `check_lnmodal_close.js` | GAP | — | vitest jsdom once session timeline modal is ported |
| `check_local_cost.js` | PORTED | apps/web/tests/unit/cost.test.ts, prices.test.ts (electricity) |  |
| `check_logs_gutter.js` | GAP | — | vitest jsdom: unread badge on rail Live, no #logbtn |
| `check_logs_page.js` | PORTED | apps/web/tests/unit/logs-view.test.tsx, logs.test.ts, e2e/logs-parity.spec.ts |  |
| `check_logs_sheet.js` | GAP | — | playwright mobile bottom sheet (drag, scroll lock, back) |
| `check_mobile_overflow.js` | GAP | — | playwright 390x844 walk every route (already playwright in legacy) |
| `check_mobile_pass.js` | GAP | — | playwright mobile viewport pass |
| `check_modal_shell.js` | PARTIAL | apps/web/tests/unit/transcript-modal.test.ts, project-drawer.test.tsx | assert one modal+scrim shell pattern across overlays |
| `check_mono_token.js` | PORTED | None | Run B #312; no skips |
| `check_names.js` | PARTIAL | None | Run C #313; 5 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_nav_collapse.js` | GAP | — | vitest jsdom NavRail collapse + persistence |
| `check_nav_groups.js` | PORTED | apps/web/tests/unit/nav.test.ts (NAV_GROUPS) |  |
| `check_nav_offcanvas.js` | GAP | — | playwright mobile viewport off-canvas drawer |
| `check_navdrawer.js` | PARTIAL | apps/web/tests/unit/nav.test.ts | add current-view marking on NavRail |
| `check_no_blink.js` | PARTIAL | apps/web/tests/unit/usage-panels.test.ts (sticky-empty XF_SEEN) | add ollama hosts card no-blink |
| `check_ollama.js` | PARTIAL | apps/web/tests/unit/usage-panels.test.ts (ollama artifact) | add fleet panel rendering |
| `check_one_drawer.js` | GAP | — | vitest: single Drawer component class/ids |
| `check_one_tooltip.js` | PARTIAL | apps/web/tests/unit/flow-graph.test.tsx (FlowTip) | assert single tooltip shell |
| `check_outcomes.js` | PORTED | apps/web/tests/unit/t24-health-dom.test.tsx | Run D #314; no skips |
| `check_overlay.js` | GAP | — | vitest jsdom overlay chart assertions |
| `check_pdhead_rule.js` | GAP | — | vitest static CSS scan for .pdhead rule (or ProjectDrawer header) |
| `check_pdrawer_fixed.js` | PARTIAL | apps/web/tests/unit/project-drawer.test.tsx | assert portal to body (fixed positioning) |
| `check_pi_live.js` | PARTIAL | None | Run C #313; 1 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_price_sheet.js` | PORTED | apps/web/tests/unit/prices.test.ts, e2e/usage-cost-prices-parity.spec.ts |  |
| `check_price_whatif.js` | PORTED | apps/web/tests/unit/prices.test.ts (what-if), e2e/usage-cost-prices-parity.spec.ts |  |
| `check_profile_logos.js` | GAP | — | vitest jsdom + api route for logo upload |
| `check_profile_resolution.js` | PARTIAL | apps/web/tests/unit/session-load.test.ts, t24-health-dom.test.tsx | add header counts + unreadable profile state |
| `check_profile_tabs_stable.js` | GAP | — | vitest jsdom chip stability on click |
| `check_profile_toggle.js` | PARTIAL | apps/web/tests/unit/t24-health-dom.test.tsx (merged scope) | add toggle chips, no "All" tab |
| `check_project_distribution.js` | PORTED | apps/web/tests/unit/project-distribution.test.ts, e2e/sessions-parity.spec.ts |  |
| `check_project_drilldown.js` | PORTED | apps/web/tests/unit/project-drawer.test.tsx |  |
| `check_project_filter.js` | PARTIAL | apps/web/tests/unit/usage.test.ts, apps/web/tests/unit/cost.test.ts, apps/web/tests/unit/t24-health-dom.test.tsx | Run D #314; 1 it.skip with skip-reason (removed dashboard chrome) |
| `check_project_matrix.js` | PORTED | apps/web/tests/unit/project-matrix.test.ts, project-matrix.test.tsx |  |
| `check_project_nav.js` | PARTIAL | apps/web/tests/unit/nav.test.ts | add Sessions entry on rail + home card |
| `check_project_trend.js` | PORTED | apps/web/tests/unit/project-trend.test.ts |  |
| `check_project_weight.js` | PORTED | apps/web/tests/unit/weight-axis.test.ts |  |
| `check_projects_card.js` | PARTIAL | apps/web/tests/unit/project-distribution.test.ts, explore-cards.test.ts (Unattributed) | add cost-by-project card never drops Unattributed |
| `check_projfilter_overflow.js` | GAP | — | playwright or CSS scan: select width capped |
| `check_qt_ball_provider_icons.js` | PORTED | apps/web/tests/unit/qt-provider-icons.test.tsx, provider-icons.test.ts, jar-scene.test.tsx | HARD RULE guard; keep un-loosened |
| `check_queue_viz.js` | PARTIAL | apps/web/tests/unit/queue.test.ts, jar-scene.test.tsx | add railway lanes rendering |
| `check_quota_view.js` | PORTED | apps/web/tests/unit/t24-quota-dom.test.tsx, life-quota.test.ts |  |
| `check_rankings.js` | PORTED | packages/collectors/tests/unit/rankings.test.ts, collectRankingsParse.test.ts | payload contract on producer side |
| `check_rankings_inapp.js` | PORTED | apps/web/tests/unit/t24-rankings-dom.test.tsx |  |
| `check_refresh_coverage.js` | GAP | — | vitest: every /api/data artifact fetched has a producer in packages/collectors cli |
| `check_refresh_intervals.js` | PARTIAL | apps/web/tests/unit/api-settings.test.ts, t25-settings-dom.test.tsx | add apply-immediately behaviour |
| `check_repo_branch.js` | GAP | — | vitest jsdom repo & branch cost panel |
| `check_resend.js` | PARTIAL | apps/web/tests/unit/usage-cost-components.test.tsx | Run D #314; 1 it.skip with skip-reason (removed dashboard chrome) |
| `check_responsive_grid.js` | GAP | — | playwright (dvh, .grid-2) or CSS scan |
| `check_router_refresh.js` | GAP | — | vitest: router view survives refresh payload swap |
| `check_router_view.js` | PORTED | apps/web/tests/unit/t24-router-dom.test.tsx |  |
| `check_routing.js` | PARTIAL | apps/web/tests/unit/nav.test.ts (aliases, legacy query) | add back/forward + breadcrumb via playwright |
| `check_row_filters.js` | PARTIAL | apps/web/tests/unit/usage.test.ts (project/provider/model compose) | add filter UI chips |
| `check_schema.js` | PORTED | packages/collectors/tests/unit/schemaCheck.test.ts |  |
| `check_schema_version.js` | PORTED | apps/web/tests/unit/home-load.test.ts (wrong schema_version), logs.test.ts; collectors schemaCheck.test.ts |  |
| `check_session_finder.js` | GAP | — | vitest jsdom command palette ("/" opens) once ported |
| `check_session_timeline.js` | PARTIAL | e2e/sessions-parity.spec.ts (modal-dom) | timeline lanes modal not unit-tested |
| `check_sessions_tree.js` | PORTED | apps/web/tests/unit/t25-detail-dom.test.tsx (SessionsTree) |  |
| `check_settings.js` | PORTED | apps/web/tests/unit/t25-settings-dom.test.tsx, api-settings.test.ts |  |
| `check_single_appbar.js` | GAP | — | vitest: exactly one app bar in AppShell |
| `check_tablet_pass.js` | GAP | — | playwright tablet viewports |
| `check_titles_not_models.js` | PARTIAL | None | Run C #313; 3 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_tool_reliability.js` | PARTIAL | apps/web/tests/unit/t24-health-dom.test.tsx | Run D #314; 1 it.skip with skip-reason (removed dashboard chrome) |
| `check_tools.js` | PARTIAL | None | Run B #312; 8 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_transcript_modal.js` | PORTED | apps/web/tests/unit/transcript-modal.test.ts |  |
| `check_transfer_totals.js` | PORTED | apps/web/tests/unit/usage-panels.test.ts (transfer panel sums) |  |
| `check_type_scale.js` | PARTIAL | None | Run B #312; 1 it.skip, 3 it.fails with skip-reason (legacy-only chrome/markup or pinned violations) |
| `check_ui_a.js` | GAP | — | playwright: one h1 + heading levels per route, a11y |
| `check_ui_u1.js` | PARTIAL | apps/web/tests/unit/home-kpi-cards.test.tsx | 12-col grid / equal heights need playwright |
| `check_ui_u2.js` | GAP | — | vitest jsdom filter bar (segmented radiogroup + popover) |
| `check_unpriced.js` | PORTED | apps/web/tests/unit/cost.test.ts, prices.test.ts, home-kpi-cards.test.tsx |  |
| `check_vcenter.js` | GAP | — | playwright layout (vertical centering) |
| `check_vendored_utilities.js` | RETIRE? | — | legacy vendored tailwind utilities; Next build owns CSS |
| `check_view_nesting.js` | PORTED | apps/web/tests/unit/nav.test.ts (Prices/Rankings top-level routes) |  |
| `check_visual_polish.js` | GAP | — | vitest jsdom shared empty-state pattern + playwright hover |
| `check_wide_tables.js` | GAP | — | playwright mobile width table stacking |
| `check_zfg_contrast.js` | PARTIAL | None | Run B #312; 2 it.skip with skip-reason (legacy-only chrome/markup or pinned violations) |
| `drive_drawer.js` | PARTIAL | apps/web/tests/unit/transcript-modal.test.ts, session-load.test.ts | drawer driving flow -> playwright |
| `unit_charts.mjs` | PARTIAL | apps/web/tests/unit/cost.test.ts, usage.test.ts | port remaining aggregation/SVG primitives |
| `unit_costs.mjs` | PORTED | apps/web/tests/unit/prices.test.ts |  |
| `unit_csv.mjs` | PORTED | apps/web/tests/unit/t25-detail-dom.test.tsx (CSV button), logs-view.test.tsx |  |
| `unit_diffdom.mjs` | RETIRE? | — | keyed-DOM diff helper is replaced by React reconciliation |
| `unit_drawer.mjs` | PARTIAL | apps/web/tests/unit/transcript-modal.test.ts, logs.test.ts | session finder half not ported |
| `unit_flow.mjs` | PORTED | apps/web/tests/unit/flow.test.ts |  |
| `unit_focus.mjs` | PARTIAL | apps/web/tests/unit/project-drawer.test.tsx (focus trap) | assert one shared focus trap for all overlays |
| `unit_freshness.mjs` | PARTIAL | apps/web/tests/unit/usage-cost-components.test.tsx, t24-quota/rankings freshness | per-section header freshness |
| `unit_hive.mjs` | GAP | — | vitest after Hive port |
| `unit_hive_fx.mjs` | GAP | — | vitest pure units after Hive port |
| `unit_live.mjs` | PORTED | apps/web/tests/unit/live-rows.test.ts, live-feed-*.test.ts |  |
| `unit_logs.mjs` | PORTED | apps/web/tests/unit/logs.test.ts, logs-view.test.tsx |  |
| `unit_main.mjs` | PARTIAL | apps/web/tests/unit/home-load.test.ts, use-live-home.test.ts | payload merge covered; boot wiring obsolete |
| `unit_palette.mjs` | PARTIAL | apps/web/tests/unit/explore-cards.test.ts (formatters), weight-axis.test.ts | colour maths not ported |
| `unit_quotaview.mjs` | PORTED | apps/web/tests/unit/t24-quota-dom.test.tsx |  |
| `unit_router.mjs` | PARTIAL | apps/web/tests/unit/nav.test.ts | hash serialisation + persistence |
| `unit_routerview.mjs` | PORTED | apps/web/tests/unit/t24-router-dom.test.tsx |  |
| `unit_table.mjs` | PARTIAL | apps/web/tests/unit/live-table.test.tsx, t24-rankings-dom.test.tsx (aria-sort) | density persistence + keyboard |
| `unit_views_health.mjs` | PARTIAL | apps/web/tests/unit/t24-health-dom.test.tsx, usage-panels.test.ts | sessions/ollama slices |
| `unit_views_projects.mjs` | PORTED | apps/web/tests/unit/project-*.test.ts(x), weight-axis.test.ts |  |
| `unit_views_providers.mjs` | PORTED | apps/web/tests/unit/t24-provider-marks.test.tsx, provider-icons.test.ts, detail-derive.test.ts |  |

### 2b. Python suites (67)

PYTEST 63 · RETIRE? 4. Every Python suite still runs green under pytest (baseline in §6). The plan wants them ported to vitest against the Node collectors; the right-hand column shows where that has started.

| Legacy suite | Status | Home today | Node port |
|---|---|---|---|
| `test_agent_login_homes.py` | PYTEST | pytest `tests/test_agent_login_homes.py` (kept during overlap) | Node port: packages/collectors/tests/unit/liveCollector.test.ts (partial) |
| `test_agent_worker_cost.py` | PYTEST | pytest `tests/test_agent_worker_cost.py` (kept during overlap) | Node port: packages/collectors/tests/unit/liveCollector.test.ts (partial) |
| `test_agents_alive.py` | PYTEST | pytest `tests/test_agents_alive.py` (kept during overlap) | Node port: none yet |
| `test_agents_alive_collector.py` | PYTEST | pytest `tests/test_agents_alive_collector.py` (kept during overlap) | Node port: none yet |
| `test_alerts.py` | PYTEST | pytest `tests/test_alerts.py` (kept during overlap) | Node port: none yet |
| `test_bandwidth_history.py` | PYTEST | pytest `tests/test_bandwidth_history.py` (kept during overlap) | Node port: none yet |
| `test_cloud_pricing.py` | PYTEST | pytest `tests/test_cloud_pricing.py` (kept during overlap) | Node port: packages/collectors/tests/unit/pricing.test.ts |
| `test_collect_agent_worker_live.py` | PYTEST | pytest `tests/test_collect_agent_worker_live.py` (kept during overlap) | Node port: packages/collectors/tests/unit/liveCollector.test.ts |
| `test_collect_pi_live.py` | PYTEST | pytest `tests/test_collect_pi_live.py` (kept during overlap) | Node port: packages/collectors/tests/unit/liveCollector.test.ts, ingestPi.test.ts |
| `test_collect_quota.py` | PYTEST | pytest `tests/test_collect_quota.py` (kept during overlap) | Node port: packages/collectors/tests/unit/quota.test.ts |
| `test_collect_transcripts.py` | PYTEST | pytest `tests/test_collect_transcripts.py` (kept during overlap) | Node port: packages/collectors/tests/unit/logsTranscripts.test.ts |
| `test_collector_classification.py` | PYTEST | pytest `tests/test_collector_classification.py` (kept during overlap) | Node port: none yet |
| `test_concurrency_by_hour.py` | PYTEST | pytest `tests/test_concurrency_by_hour.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_context_compaction.py` | PYTEST | pytest `tests/test_context_compaction.py` (kept during overlap) | Node port: none yet |
| `test_context_compaction_collector.py` | PYTEST | pytest `tests/test_context_compaction_collector.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_cost_attribution.py` | PYTEST | pytest `tests/test_cost_attribution.py` (kept during overlap) | Node port: none yet |
| `test_cost_attribution_collector.py` | PYTEST | pytest `tests/test_cost_attribution_collector.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_css_comment_strip.py` | RETIRE? | pytest `tests/test_css_comment_strip.py` (kept during overlap) | legacy Python build/packaging; retire with web/ (keep while Python ships) |
| `test_delegations.py` | PYTEST | pytest `tests/test_delegations.py` (kept during overlap) | Node port: packages/collectors/tests/unit/historyDelegations.test.ts |
| `test_doctor.py` | PYTEST | pytest `tests/test_doctor.py` (kept during overlap) | Node port: none yet |
| `test_hive_api.py` | PYTEST | pytest `tests/test_hive_api.py` (kept during overlap) | Node port: apps/web/tests/unit/live-feed-http.test.ts, live-feed-sse.test.ts |
| `test_hive_collector.py` | PYTEST | pytest `tests/test_hive_collector.py` (kept during overlap) | Node port: apps/web/tests/unit/live-feed-delta.test.ts, live-feed-parity.test.ts (partial) |
| `test_hive_spend.py` | PYTEST | pytest `tests/test_hive_spend.py` (kept during overlap) | Node port: none yet |
| `test_hour_rows.py` | PYTEST | pytest `tests/test_hour_rows.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_latency.py` | PYTEST | pytest `tests/test_latency.py` (kept during overlap) | Node port: none yet |
| `test_latency_collector.py` | PYTEST | pytest `tests/test_latency_collector.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_lifecycle_sql.py` | PYTEST | pytest `tests/test_lifecycle_sql.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_live_models.py` | PYTEST | pytest `tests/test_live_models.py` (kept during overlap) | Node port: none yet |
| `test_live_title_views.py` | PYTEST | pytest `tests/test_live_title_views.py` (kept during overlap) | Node port: none yet |
| `test_live_titles.py` | PYTEST | pytest `tests/test_live_titles.py` (kept during overlap) | Node port: none yet |
| `test_local_cost.py` | PYTEST | pytest `tests/test_local_cost.py` (kept during overlap) | Node port: packages/collectors/tests/unit/collectCosts.test.ts |
| `test_new_profile_appears.py` | PYTEST | pytest `tests/test_new_profile_appears.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_no_abs_paths.py` | PYTEST | pytest `tests/test_no_abs_paths.py` (kept during overlap) | Node port: none yet |
| `test_nous_pricing.py` | PYTEST | pytest `tests/test_nous_pricing.py` (kept during overlap) | Node port: packages/collectors/tests/unit/pricing.test.ts |
| `test_outcomes.py` | PYTEST | pytest `tests/test_outcomes.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_package_data.py` | RETIRE? | pytest `tests/test_package_data.py` (kept during overlap) | legacy Python build/packaging; retire with web/ (keep while Python ships) |
| `test_page_weight.py` | PYTEST | pytest `tests/test_page_weight.py` (kept during overlap) | Node port: none yet |
| `test_price_sheet.py` | PYTEST | pytest `tests/test_price_sheet.py` (kept during overlap) | Node port: packages/collectors/tests/unit/collectCosts.test.ts |
| `test_pricing_coverage.py` | PYTEST | pytest `tests/test_pricing_coverage.py` (kept during overlap) | Node port: packages/collectors/tests/unit/pricing.test.ts (partial) |
| `test_pricing_live_rates.py` | PYTEST | pytest `tests/test_pricing_live_rates.py` (kept during overlap) | Node port: packages/collectors/tests/unit/pricingFetch.test.ts, pricing.test.ts |
| `test_probe_hosts.py` | PYTEST | pytest `tests/test_probe_hosts.py` (kept during overlap) | Node port: packages/collectors/tests/unit/probe.test.ts |
| `test_profile_resolution.py` | PYTEST | pytest `tests/test_profile_resolution.py` (kept during overlap) | Node port: packages/collectors/tests/unit/config.test.ts |
| `test_project_of.py` | PYTEST | pytest `tests/test_project_of.py` (kept during overlap) | Node port: packages/collectors/tests/unit/attribution.test.ts |
| `test_project_rows.py` | PYTEST | pytest `tests/test_project_rows.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_pytest_wrapper.py` | RETIRE? | pytest `tests/test_pytest_wrapper.py` (kept during overlap) | legacy Python build/packaging; retire with web/ (keep while Python ships) |
| `test_rankings.py` | PYTEST | pytest `tests/test_rankings.py` (kept during overlap) | Node port: packages/collectors/tests/unit/rankings.test.ts, collectRankingsParse.test.ts |
| `test_rates_order.py` | PYTEST | pytest `tests/test_rates_order.py` (kept during overlap) | Node port: packages/collectors/tests/unit/pricing.test.ts |
| `test_readme_cli.py` | PYTEST | pytest `tests/test_readme_cli.py` (kept during overlap) | Node port: packages/collectors/tests/unit/cli.test.ts (partial) |
| `test_refresh_api.py` | PYTEST | pytest `tests/test_refresh_api.py` (kept during overlap) | Node port: apps/web/tests/unit/api-refresh.test.ts |
| `test_repo_branch_collector.py` | PYTEST | pytest `tests/test_repo_branch_collector.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_resend.py` | PYTEST | pytest `tests/test_resend.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_router_collector.py` | PYTEST | pytest `tests/test_router_collector.py` (kept during overlap) | Node port: packages/collectors/tests/unit/router.test.ts |
| `test_sample_artifacts.py` | PYTEST | pytest `tests/test_sample_artifacts.py` (kept during overlap) | Node port: none yet |
| `test_sample_isolation.py` | PYTEST | pytest `tests/test_sample_isolation.py` (kept during overlap) | Node port: none yet |
| `test_schema.py` | PYTEST | pytest `tests/test_schema.py` (kept during overlap) | Node port: packages/collectors/tests/unit/schemaCheck.test.ts |
| `test_serve_flags.py` | PYTEST | pytest `tests/test_serve_flags.py` (kept during overlap) | Node port: none yet |
| `test_serve_health.py` | PYTEST | pytest `tests/test_serve_health.py` (kept during overlap) | Node port: apps/web/tests/unit/api-health.test.ts |
| `test_serve_settings.py` | PYTEST | pytest `tests/test_serve_settings.py` (kept during overlap) | Node port: apps/web/tests/unit/api-settings.test.ts |
| `test_session_index_collector.py` | PYTEST | pytest `tests/test_session_index_collector.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_session_timeline.py` | PYTEST | pytest `tests/test_session_timeline.py` (kept during overlap) | Node port: packages/collectors/tests/unit/sessionTimeline.test.ts |
| `test_session_timeline_collector.py` | PYTEST | pytest `tests/test_session_timeline_collector.py` (kept during overlap) | Node port: packages/collectors/tests/unit/sessionTimeline.test.ts |
| `test_sessions_tree.py` | PYTEST | pytest `tests/test_sessions_tree.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_settings_api.py` | PYTEST | pytest `tests/test_settings_api.py` (kept during overlap) | Node port: apps/web/tests/unit/api-settings.test.ts |
| `test_stale_policy.py` | PYTEST | pytest `tests/test_stale_policy.py` (kept during overlap) | Node port: none yet |
| `test_tool_outcomes.py` | PYTEST | pytest `tests/test_tool_outcomes.py` (kept during overlap) | Node port: none yet |
| `test_tool_reliability.py` | PYTEST | pytest `tests/test_tool_reliability.py` (kept during overlap) | Node port: packages/collectors/tests/unit/analytics.test.ts / analyticsStore.test.ts (partial) |
| `test_webassets_strip.py` | RETIRE? | pytest `tests/test_webassets_strip.py` (kept during overlap) | legacy Python build/packaging; retire with web/ (keep while Python ships) |

### Stats

| | JS | Python | Total |
|---|---|---|---|
| Mapped (PORTED + PARTIAL + PYTEST) | 119 | 63 | 182 |
| of which fully PORTED | 54 | — | 54 |
| GAP | 54 | 0 | 54 |
| RETIRE? (needs explicit sign-off) | 5 | 4 | 9 |
| **Total** | 178 | 67 | 245 |

## 3. Gap list (JS suites with no new home)

Refreshed at `19c45ac`: the 17 suites ported by Runs B/C (now PORTED or PARTIAL in 2a) are removed; 54 rows remain.

Port types: **vitest** = jsdom unit or static source scan in `apps/web/tests/unit/`; **playwright** = `apps/web/e2e/` against `next dev`/`next start` (needed for real layout, viewport, touch, audio and hidden-tab behaviour); effort S ≈ under 1 h, M ≈ half a day, L ≈ a day or more / blocked on a page port.

| Suite | How to port | Effort |
|---|---|---|
| `check_agents_alive.js` | vitest jsdom on home-board agents-alive panel (if rendered) | S |
| `check_arc_gauge.js` | vitest jsdom for gauge component once ported (no Next gauge yet) | M |
| `check_brand.js` | vitest jsdom on AppShell: logo before title, inline SVG, no network | S |
| `check_chart_no_reanimate.js` | playwright: refresh twice, assert no re-animation (or vitest on ChartCard props) | M |
| `check_dark_reload_theme.js` | playwright: reload in dark, read chart colours | M |
| `check_drawer_geom.js` | playwright: drawer real geometry (jsdom cannot) | M |
| `check_entry.js` | vitest jsdom smoke of entry page / playwright smoke covers boot | S |
| `check_flow_touch.js` | playwright (touch emulation) pan/zoom/drag on FlowGraph | M |
| `check_flowdrag.js` | playwright drag-to-reposition + glow; vitest for glow scale | M |
| `check_forced_colors.js` | playwright with forcedColors emulation | M |
| `check_gauge_rebuild.js` | vitest jsdom once gauges exist in Next | M |
| `check_grafana_theme.js` | vitest: dark default + accent token in tokens forwarding | S |
| `check_hidden_alerts.js` | playwright hidden-tab (page.evaluate visibility) + sound on | M |
| `check_hive_comms.js` | Hive page not yet in Next; vitest after port | L |
| `check_hive_polygon_faces.js` | vitest jsdom after Hive port | M |
| `check_hive_provider_icons.js` | vitest guard after Hive port (sibling of qt guard) | S |
| `check_hive_sound.js` | vitest + playwright audio unlock after Hive port | M |
| `check_hive_tokens.js` | vitest token contrast scan after Hive port | S |
| `check_hive_view.js` | vitest jsdom render smoke after Hive port | M |
| `check_hour_range.js` | vitest: 1h/6h/12h hour-grain filter in usage derive | S |
| `check_icon_button_aria.js` | vitest static/jsdom: every button has accessible name across components | S |
| `check_inline_sized_elements.js` | vitest static lint over components | S |
| `check_labels.js` | vitest jsdom chart label assertions | S |
| `check_layout_pass2.js` | playwright layout assertions at phone width | M |
| `check_legend_tables.js` | vitest jsdom legend tables under time charts | M |
| `check_lifecycle_panel.js` | vitest jsdom Health lifecycle (compression pressure) panel | S |
| `check_livegrid.js` | vitest CSS contract scan or playwright layout | S |
| `check_lnmodal_close.js` | vitest jsdom once session timeline modal is ported | S |
| `check_logs_gutter.js` | vitest jsdom: unread badge on rail Live, no #logbtn | S |
| `check_logs_sheet.js` | playwright mobile bottom sheet (drag, scroll lock, back) | M |
| `check_mobile_overflow.js` | playwright 390x844 walk every route (already playwright in legacy) | M |
| `check_mobile_pass.js` | playwright mobile viewport pass | M |
| `check_nav_collapse.js` | vitest jsdom NavRail collapse + persistence | S |
| `check_nav_offcanvas.js` | playwright mobile viewport off-canvas drawer | M |
| `check_one_drawer.js` | vitest: single Drawer component class/ids | S |
| `check_overlay.js` | vitest jsdom overlay chart assertions | S |
| `check_pdhead_rule.js` | vitest static CSS scan for .pdhead rule (or ProjectDrawer header) | S |
| `check_profile_logos.js` | vitest jsdom + api route for logo upload | M |
| `check_profile_tabs_stable.js` | vitest jsdom chip stability on click | S |
| `check_projfilter_overflow.js` | playwright or CSS scan: select width capped | S |
| `check_refresh_coverage.js` | vitest: every /api/data artifact fetched has a producer in packages/collectors cli | S |
| `check_repo_branch.js` | vitest jsdom repo & branch cost panel | S |
| `check_responsive_grid.js` | playwright (dvh, .grid-2) or CSS scan | S |
| `check_router_refresh.js` | vitest: router view survives refresh payload swap | S |
| `check_session_finder.js` | vitest jsdom command palette ("/" opens) once ported | M |
| `check_single_appbar.js` | vitest: exactly one app bar in AppShell | S |
| `check_tablet_pass.js` | playwright tablet viewports | M |
| `check_ui_a.js` | playwright: one h1 + heading levels per route, a11y | M |
| `check_ui_u2.js` | vitest jsdom filter bar (segmented radiogroup + popover) | M |
| `check_vcenter.js` | playwright layout (vertical centering) | S |
| `check_visual_polish.js` | vitest jsdom shared empty-state pattern + playwright hover | M |
| `check_wide_tables.js` | playwright mobile width table stacking | M |
| `unit_hive.mjs` | vitest after Hive port | M |
| `unit_hive_fx.mjs` | vitest pure units after Hive port | S |

Grouping: 7 Hive suites (`check_hive_*`, `unit_hive*`) wait on the Hive page port; about 15 design-token/CSS ratchets (`check_css_*`, `check_design_typography`, `check_*_contrast`, `check_mono_token`, `check_type_scale`) are cheap static scans that should become one `tokens-guard` family; about 15 layout/responsive suites need Playwright viewports.

PARTIAL rows also carry a small porting note (column "Note" in §2a); they are not counted as gaps but must be closed for "every old test mapped".

RETIRE? candidates (need an explicit line in the cutover ticket, not silent deletion): `check_bundle_boot_z.js`, `check_js_modules.js`, `check_js_order.js`, `check_vendored_utilities.js`, `unit_diffdom.mjs`, `test_css_comment_strip.py`, `test_webassets_strip.py`, `test_package_data.py`, `test_pytest_wrapper.py`. The Python four stay while the Python wheel ships.

## 4. Leak gate

Privacy/leak guards found in the repo:

| Guard | What it checks | Runs in CI | Next.js equivalent |
|---|---|---|---|
| `examples/check_no_leaks.py` | Committed sample payloads (`examples/reports/`), golden fixtures (`tests/fixtures/golden/`) and schema keys (`src/llm_telemetry/schema/`) for LAN IPs, home paths, emails, `sk-`/`gh*_`/Bearer tokens, plus the sample marker | yes, twice in the `test` job (samples, then rendered pages) | **none.** The `web` job runs no leak gate |
| `tests/test_no_abs_paths.py` | No `/home/<user>`, `/Users/<user>` or `C:\` path in tracked files (skips `docs/`) | yes (pytest) | none in Node, but it scans the whole tracked tree, so it already covers `apps/web` and `packages/collectors` while pytest runs |
| `tests/test_page_weight.py` | Built artifacts (dashboard.html etc.) within byte budgets with floors | yes (pytest) | **none.** No Next.js route/bundle budget test exists; plan §3 proposes ≤ 1.2 MB first-load JS+CSS, to be set in T-2 |
| `tests/test_sample_isolation.py` | Sample build never reads the developer's real agent data | yes (pytest) | none for `packages/collectors` |
| `apps/web/tests/unit/api-reports.test.ts`, `tests/parity/serve-reports.parity.test.ts` | `/api/data` and `/api/sessions` refuse symlink/`..` escapes, so files outside the reports dir never leak | yes (`web` job) | these are the Next.js side already |
| `apps/web/lib/api/health.ts` + `api-health.test.ts` | health probe exposes only status/service/version | yes | already Next.js |
| Secret scan (gitleaks or similar) | — | **no secret scanner exists in the repo or CI** | — |

**"Leak gate ported" for apps/web means:** (1) a Node port of `check_no_leaks.py` (same regex table, same allowlist, same three roots) that also scans whatever artifacts `packages/collectors` writes for the sample build and the Next.js build output (`apps/web/.next/static`, prerendered HTML), run in the `web` CI job and in the single green command; (2) `test_no_abs_paths` and `test_sample_isolation` behaviour carried to vitest (tracked-tree scan; collectors sample build reads only fixtures); (3) a route/bundle weight budget test over `next build` output replacing `test_page_weight.py`. None of the three exists yet; the API path-escape tests are the only leak-type guards on the Next.js side today.

## 5. `run-all.js` successor

What `tests/run-all.js` does today that `vitest run` alone does not:

- discovers every `check_*`/`drive_*`/`unit_*` file by glob, so a new suite cannot be forgotten in a config;
- runs each suite in its own child process (fresh jsdom globals per suite; vitest gives per-file isolation by default, so this is equivalent as long as `isolate` is not turned off);
- requires each suite to print `N passed, M failed` and fails a suite that prints **no result** (a crash before the summary or an empty suite is a failure, not a pass). Vitest's `passWithNoTests` is off by default, but a file whose tests are all `skip` still passes;
- prints one total and the list of failing suites, exit 1 on any failure;
- runs against the built page on `examples/reports` with no network, so a bare run on a clone works.

Proposal: one root script, `npm run test:all` (root `package.json`), that runs in order and stops on the first failure:

1. `npm run lint -w apps/web && npm run typecheck -w apps/web` (and the same for `packages/collectors`);
2. `npm run test -w apps/web` (vitest unit) and `npm run test -w packages/collectors`;
3. `npm run test:parity -w apps/web` and the collectors parity suite (both need `LLM_TELEMETRY_PARITY_PYTHON`; they must fail, not skip, without it, as CI already says);
4. the leak gate port and the bundle budget (after `npm run build -w apps/web`);
5. `npm run test:e2e -w apps/web` (Playwright);
6. `.venv/bin/python -m pytest -q tests` while the Python stack ships, plus `node tests/run-all.js` until `web/` is deleted.

Keep the run-all guarantees with vitest config rather than a custom runner: a `tests/unit/inventory.test.ts` that fails if any `apps/web/tests/unit` file contains `.skip`/`.only`, and a mapping check that reads the table in this doc (or a JSON twin) and fails if a legacy suite has no home and is not on the RETIRE list. That is the mechanical form of "every old test mapped".

## 6. Suite-failure baseline (worktree at `a569cb9`, 2026-12-07)

| Command | Result |
|---|---|
| `cd apps/web && npm run test` (vitest 5.1.0) | **55 files passed, 452 tests passed, 0 failed** (5.1 s) |
| `PYTHONPATH=src ../../.venv/bin/python -m pytest -q tests` | **66 passed, 0 failed** (36.5 s). 67 files; pytest collects 66 test items |
| `node tests/run-all.js` (legacy, Node v24.21.0, extra for comparison) | rc=1: 6384 checks; 7 suites failing (check_agent_queue, check_fleet_bar, check_names, check_nav_offcanvas, check_profile_resolution, check_project_drilldown, check_schema_version). Run without `npm ci --prefix tests` (no tests/node_modules; parent node_modules via NODE_PATH), so some failures may be environment, not code; Run B should re-run after `npm ci --prefix tests` to confirm |

Not run in this pass: `test:parity`, `test:e2e`, `packages/collectors` tests.


## 7. Status addendum (Run G, 2026-12-07)

Landed on `main`: Runs A+B (#312, mapping audit and 16 static scan suites), Run C (#313, live/queue/fleet/names partial closures), Run D (#314, usage/cost/health partial closures) and Run F (#311, Node leak gate and bundle weight budget).

Run G adds the section 5 successor in its first form:

- `node scripts/run-tests.mjs [--keep-going]` runs apps/web vitest, apps/web `test:parity`, `scripts/check-leaks.mjs` and pytest (`PYTHONPATH=src`, the project `.venv` python), prints rc and time per section and stops at the first failure unless `--keep-going`. Lint, typecheck, e2e and the collectors package are still separate commands.
- `apps/web/tests/unit/skip-inventory.test.ts` fails when an `it.skip`/`test.skip`/`it.fails`/`test.fails` in `tests/unit` has no adjacent `// skip-reason: ... (legacy tests/<file>)` comment. Every existing skip now carries one.

Suite counts at Run G (vitest reports after `describe`/loop expansion, the guard counts source call sites):

| Suite | Result |
|---|---|
| apps/web vitest | 84 files; 827 passed, 8 expected fail, 125 skipped (960) |
| skip guard (source call sites) | 101 skip, 5 expected-fail, all with a skip-reason |
| apps/web test:parity | 2 files; 24 passed, 2 skipped |
| leak gate | passed, 31 files scanned |
| pytest | 66 passed |

### Mapping refresh (after Runs B/C/D/G, `19c45ac`)

Section 2a was re-checked against the port files in `apps/web/tests/unit` (each names its legacy suite in a header or skip-reason). 36 rows changed: 6 GAP → PORTED, 11 GAP → PARTIAL, 6 PARTIAL → PORTED, 13 PARTIAL rows got their new home and skip count. Section 1 legacy counts are unchanged (178 JS, 67 pytest). #316 (radius tokens) made `check_css_radius_tokens` pass with no skips. Hive-gap suites stay GAP until the Hive page is ported.

