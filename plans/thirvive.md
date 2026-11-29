# Thirvive — Build Plan (v1: front-end product with a real engine)

## 1. Goal and success criteria

Build Thirvive, a Financial Decision Intelligence platform for growing SMEs (10–50 staff), as a high-fidelity front-end with a **real, deterministic financial engine** running in the browser. It should feel like a professional decision game. Every screen runs on the same loop: **SEE → UNDERSTAND → SIMULATE → DECIDE → ACT → VERIFY → LEARN**, centered on the **Cash World** digital twin.

v1 is done when:
1. A user can open Cash World (isometric 3D) and see the seeded Cairo agency's cash position, flows, and risks as a living scene.
2. Cash Now (13 weeks) and Cash Ahead (12 months) are computed by the engine from the ledger, not hard-coded. Changing an input updates every view.
3. A user can build a scenario, run a simulation (deterministic plus seeded Monte Carlo), compare it with the baseline, and get optimization recommendations.
4. A decision can be saved to the Decision Register, turned into a governed Action (approval → dry-run → mock execution), and verified against outcomes. Every step lands in a tamper-evident audit log that can be replayed.
5. The full UI works in English (LTR) and Arabic (RTL), in light (default) and dark mode.
6. The app is silent by default. An optional premium sound layer plays only on: entering Cash World, simulation start and completion, saving a plan, and verified action outcomes.

Out of scope for v1: a real backend, real bank or ERP connectors, real LLM calls, multi-tenant auth, and a production MCP server. Each of these sits behind an interface (see §6) so it can be swapped in later.

## 2. Design principles from the references

| Reference | Principle we adopt | Where it applies |
|---|---|---|
| Urban Canopy | Break a complex world into separate, actionable components | Cash World "districts" (Receivables, Payables, Payroll, Tax, Reserves, FX), each with drill-down and actions |
| WareTrack | Command-center digital twin: isometric 3D, floating detail panels, calm industrial-premium UI | Cash World scene, HUD, side inspector, timeline scrubber |
| FrostLine (actually Vite + TS + Leaflet + Turf) | A **risk → intervention → economics** chain shown explicitly | Every risk card shows the trigger, then candidate interventions, then cash/cost impact |
| AGENTIC-ARBITER | Deterministic computation kept separate from governed AI orchestration, with audit and replay | The engine is pure TS. Agents only explain and propose; they never mutate state. Actions go through governance. Hash-chained log with replay. |

## 3. Tech stack (decided)

- React 19, Vite 8, TypeScript, Tailwind v4 (already in the scaffold)
- Routing: `react-router` (data router, using the `make/react-router` skill)
- State: `zustand` with `persist` (localStorage) for user state; engine outputs derived through selectors and memoized
- 3D: `three`, `@react-three/fiber`, `@react-three/drei` (OrthographicCamera isometric, `Html` labels, `Instances`)
- Motion: `motion` (Framer Motion)
- Charts: `recharts` (cash-runway area, waterfall, fan chart for Monte Carlo bands)
- i18n: `i18next` and `react-i18next`, with JSON dictionaries `en.json` and `ar.json`
- Icons: `lucide-react` (directional icons flip in RTL)
- Simulation off the main thread: a Web Worker (`src/engine/worker.ts`) via Vite `?worker`
- Hashing: `crypto.subtle` SHA-256 for the audit chain
- Sound: Web Audio API with short synthesized cues. No audio files and no library.
- Fonts (Google): **Inter** for Latin, **IBM Plex Sans Arabic** for Arabic, **JetBrains Mono** for tabular figures and IDs. Imported in `src/index.css`.

## 4. Information architecture (routes)

App shell: a left rail (right rail in RTL), a top bar with entity/date, scenario selector, locale toggle, theme toggle, sound toggle, and an "Ask" agent button. A loop-stage indicator shows where the user is in SEE→LEARN.

| Route | Module | Loop stage |
|---|---|---|
| `/` | Command Overview: KPIs, runway, top 3 risks, pending decisions | SEE |
| `/world` | **Cash World** (isometric 3D twin + inspector + 13-week scrubber) | SEE / UNDERSTAND |
| `/cash-now` | Cash Now: 13-week direct cash forecast, week grid, variance | SEE / UNDERSTAND |
| `/cash-ahead` | Cash Ahead: 12-month indirect forecast, P&L→cash bridge | UNDERSTAND |
| `/drivers` | Driver Tree: revenue, cost, and working-capital drivers with sensitivities | UNDERSTAND |
| `/risks` | Risk Radar: risk → intervention → economics chains | UNDERSTAND |
| `/simulate` | Scenario Simulator: levers, deterministic and Monte Carlo runs, compare | SIMULATE |
| `/optimize` | Optimization Engine: goal plus constraints, ranked plans | SIMULATE / DECIDE |
| `/decisions` | Decision Register: options, rationale, owner, status | DECIDE |
| `/actions` | Actions and Execution: approval workflow, dry-run, execution, connectors | ACT |
| `/outcomes` | Outcome Verification: expected vs actual, attribution | VERIFY |
| `/learning` | Learning Ledger: forecast accuracy, decision quality, calibration | LEARN |
| `/agents` | AI Agents console: agent roster, traces, and proposals | cross-cutting |
| `/audit` | Audit Log and Replay | cross-cutting |
| `/data` | Data: ledger, clients, vendors, payroll, tax, FX, and CSV import | foundation |
| `/settings` | Entity, policies (min cash, approval thresholds), locale, theme, sound, MCP access | foundation |

Spec modules that are not listed above live inside the closest page as tabs or panels; for example, Covenants and Reserves go under Risks, and Collections Playbook goes under Actions. New modules get a new route only if they have their own loop stage.

## 5. Domain model (`src/domain/types.ts`)

- Money is stored as integer **piastres** (EGP minor units), held in a `bigint`-free `number`. Every value has a `Money = { amount: number; currency: 'EGP' | 'USD' }`. FX conversion happens only in the engine, using `FxRate` by date.
- Core entities: `Entity`, `Account` (bank/cash), `Client`, `Vendor`, `Employee`/`PayrollRun`, `Invoice` (AR), `Bill` (AP), `RecurringItem`, `TaxObligation` (VAT 14% monthly, payroll tax, social insurance), `Project`/`Retainer`, `FxRate`, `Policy`.
- Decision-loop entities: `Scenario` (a set of `Lever`s), `SimulationRun`, `Plan` (optimizer output), `Decision` (options, chosen option, rationale, expected impact), `Action` (type, payload, approvals, status: `draft → pending_approval → approved → dry_run_ok → executed → verified | failed | rolled_back`), `Outcome` (expected vs actual), `Lesson`.
- Governance: `AuditEvent { id, ts, actor (user|agent|system), type, payloadHash, prevHash, hash, payload }`.

## 6. Architecture and boundaries

```
src/
  domain/        types, zod-free type guards, constants
  engine/        PURE deterministic TS (no React, no Date.now, no Math.random)
    calendar.ts      Egyptian work week (Sun–Thu), 13-week buckets starting Sunday
    cashNow.ts       direct 13-week forecast from AR/AP/payroll/tax/recurring
    cashAhead.ts     12-month driver-based forecast + P&L→cash bridge
    drivers.ts       driver tree + sensitivities (finite difference)
    risks.ts         rule-based risk detection → interventions → economics
    simulate.ts      apply levers → re-run; Monte Carlo with seeded PRNG (mulberry32)
    optimize.ts      greedy + bounded search over lever space vs goal/constraints
    verify.ts        expected vs actual, attribution
    learn.ts         forecast accuracy (MAPE, bias), calibration
    worker.ts        Web Worker entry for simulate/optimize
  governance/    audit chain (hash, append, verify, replay), approval policy
  agents/        deterministic "agents" (explain/propose only) + trace records
  connectors/    interfaces + mock implementations (Bank, ERP, Payments)
  mcp/           tool manifest + in-app mock client (spec/preview only)
  data/seed/     Cairo agency seed
  store/         zustand slices (data, scenarios, decisions, actions, ui, prefs)
  i18n/          en.json, ar.json, setup, formatters
  sound/         Web Audio cue engine
  world/         R3F Cash World scene components
  ui/            design-system primitives
  pages/         route components
```

Rules:
- **The engine is pure.** It takes `(dataset, scenario, asOf, seed)` and returns results. The same inputs always give the same outputs, which is what makes replay possible.
- **Agents never write state.** They read engine output and return `Proposal`s with citations, which are references to engine result paths. Only a user action, which is audited, turns a proposal into a Decision or Action.
- **Every state mutation** that matters (data edit, scenario save, decision, approval, execution, verification) calls `audit.append()`. Replay rebuilds state from seed plus events, and the UI shows when the result matches the current hash.
- **Connectors** use `BankConnector`, `ErpConnector`, and `PaymentConnector` interfaces. v1 ships mock versions with simulated latency and configurable failure, so the failure, retry, and rollback paths are visible.
- **Agents** sit behind an `AgentRuntime` interface. v1 is deterministic and template-based, with localized output in both languages. An LLM runtime can be plugged in later.

## 7. Engine specifics

- **Cash Now**: weekly buckets for W1–W13 from `asOf`. Inflows are AR invoices placed on their expected date, which is the due date plus the client's historical days-late. Outflows are AP on the due date, payroll on the 25th (moved to the previous Thursday when the 25th falls on Fri/Sat), VAT by the 15th of the next month, social insurance monthly, rent quarterly, and USD SaaS costs converted at the forward FX path. Output per week: opening, inflows by category, outflows by category, closing, and breach flags against `Policy.minCash`.
- **Cash Ahead**: monthly M1–M12. Revenue comes from the retainer book, pipeline × probability, and utilization × headcount × rate. Costs are headcount plan × loaded cost plus opex. Working capital uses DSO and DPO. Output: P&L, cash bridge, and runway in months.
- **Risks**: rule set covering min-cash breach week, client concentration above 30%, a DSO spike, FX exposure (USD costs vs USD revenue), a VAT cash crunch, and payroll coverage below 1.5×. Each risk is ranked by probability × cash impact and comes with 2–4 interventions, such as early-payment discounts, invoice factoring, deferring a hire, pausing a vendor, an FX hedge, or a credit line draw. Each intervention carries cost, cash effect, and timing.
- **Levers**: price change %, new client win (amount and start), client churn, hire or defer, salary increase %, DSO/DPO shift (days), EGP/USD shock %, a capex item, and a credit line.
- **Monte Carlo**: 1,000 runs by default, seed shown and editable. Distributions cover client payment lateness (empirical per client), pipeline win (Bernoulli), and FX (lognormal drift and volatility). Output is P10/P50/P90 bands plus breach probability.
- **Optimizer**: the goal is to maximize minimum closing cash over 13 weeks, or maximize runway, subject to constraints (no layoffs, max cost, minimum service level). It searches over intervention combinations using greedy search plus a small beam (width 8), then returns the top 3 plans with deltas and the reasoning trace.

## 8. Seed business

Called **"Nile & Ink Studio"**, a B2B creative and digital agency in Cairo with 28 staff. Currency is EGP; there is some USD revenue (2 Gulf/EU clients) and USD costs (SaaS and cloud). The seed contains:
- 14 clients: 8 on retainers, 6 on projects. One client is about 32% of revenue, which triggers the concentration risk.
- 26 weeks of history (for learning and accuracy) and 13+ weeks of open AR/AP.
- Payroll of about EGP 1.9M a month. Opening cash is set so that **week 7 dips below min cash** (payroll plus VAT in the same week). This gives the demo a story to resolve.
- Policies: min cash EGP 1.5M. Approval rules: under EGP 100k needs one approver, EGP 100k–1M needs the CFO, and above EGP 1M needs the CFO and CEO.
- Personas for approvals: CEO (Mariam), CFO/Finance lead (Omar), Ops (Youssef).

## 9. Cash World (isometric 3D)

- An orthographic camera at the isometric angle, with pan and zoom limits, a slow idle drift, and `prefers-reduced-motion` respected.
- A **central Treasury** tower; its height is current cash and its color band shows status against min cash.
- **Districts** on a tiled platform: Receivables (incoming streams), Payables, Payroll, Tax, Reserves, FX, and Pipeline. Each district has an instanced block cluster, and block height and density map to the amount.
- **Flows**: animated particle lanes from districts to Treasury (inflows) and from Treasury to districts (outflows). Lane width is proportional to the selected week's flow.
- **Risks**: pulsing amber or red beacons above the affected district. Clicking one opens the risk → intervention → economics card.
- A **13-week scrubber** at the bottom. Scrubbing updates the whole scene from the Cash Now output. In scenario mode there is a ghost overlay that shows baseline vs scenario.
- An **inspector panel** that slides from the inline-end side: drill into a district, see its components (Urban Canopy decomposition), and use action buttons ("Simulate this", "Create decision").
- Fallback: if WebGL is unavailable or the device is low-power, show a 2D isometric SVG version of the same layout, driven by the same data.
- Labels use drei `Html`, so they follow i18n and RTL. The 3D scene itself is not mirrored.

## 10. Visual design

- **Light by default, with dark mode.** Tokens are defined as CSS variables in `index.css` through Tailwind v4 `@theme`, and `.dark` on `<html>` switches them. The default follows system preference, and the user can override it (persisted).
- Tone is calm, premium, and industrial, like WareTrack: neutral warm-gray surfaces, one accent (deep teal), and semantic colors for safe, watch, and breach. There are no cartoon elements. "Game" feel comes from clear stakes, immediate feedback, scenario comparison, and outcome scoring, not decoration.
- Typography: tabular numerals everywhere for money. Large numbers are compact (EGP 1.9M) with the exact value on hover.
- Motion: short (150–250 ms) and purposeful. Number tickers run on simulation completion.
- The `make/use-design-system` skill will be invoked before UI work. No external design system exists, so we build our own primitives in `src/ui` (Button, Card, Badge, Tabs, Drawer, Dialog, Tooltip, Table, Stat, Segmented, Slider, Toast).

## 11. Localization (English and Arabic RTL from day one)

- `<html lang dir>` is set from the locale. All layout uses **logical properties** (`ms-/me-/ps-/pe-/start-/end-`, `text-start`). Physical `left/right` utilities are banned in the code style.
- Every string goes through `t()`; there are no hard-coded strings in components. Agent explanations use interpolated templates in both languages.
- Numbers and dates use `Intl` formatters wrapped in `src/i18n/format.ts`. Arabic uses `ar-EG` with **Latin digits by default** (`-u-nu-latn`) for financial readability, and a setting allows Arabic-Indic digits. Currency is shown as "EGP"/"ج.م" by locale.
- Charts mirror their x-axis in RTL (time flows right→left) through a single helper. The 13-week scrubber mirrors too.
- Week start is Sunday. Weekends (Fri–Sat) are shaded in calendar views.

## 12. Sound (silent by default)

- `sound.enabled = false` by default, with a toggle in the top bar and in Settings. It also respects the OS reduced-motion setting as a hint and the tab's visibility state.
- Only five cues, synthesized with Web Audio (soft and short, under 600 ms, low volume): `worldEnter`, `simStart`, `simComplete`, `planSaved`, `actionVerified`. There are no cues for clicks, hover, navigation, or camera movement. This is enforced by having one `playCue(name)` API with a closed union type.

## 13. Governance, audit, and replay

- The audit log is append-only and hash-chained (`hash = SHA256(prevHash + canonicalJSON(payload))`), persisted locally. The Audit page shows the timeline, actor, diff, and chain validity, and you can export it as JSON.
- **Replay**: rebuild state from seed plus events up to a selected event, re-run the engine, and show that the result matches the recorded result hash. A mismatch is shown as a "drift" flag.
- **Approval policy** follows the thresholds in §8. Segregation of duties means a creator cannot approve their own action. A persona switcher in the top bar allows a demo of multi-approver flows.
- Execution pipeline: `approved → dry-run` (the connector validates and returns a preview) `→ execute` (mock, with simulated failure toggle) `→ outcome window` (expected date) `→ verify` (compare with ledger actuals; in the demo, the user can "advance time" to post actuals).

## 14. AI agents (deterministic in v1)

Roster: **Forecaster** (explains forecast changes), **Risk Sentinel** (finds and explains risks), **Collections** (proposes AR actions), **Treasurer** (liquidity and FX proposals), **Planner** (turns optimizer output into plans), and **Auditor** (checks chain and policy compliance). Each produces `{ summary, findings[], proposals[], citations[], confidence }` with a visible trace. The "Ask" panel routes a question to an agent based on intent keywords and shows its answer with citations.

## 15. MCP external access layer (preview only in v1)

The Settings → External Access page shows a typed tool manifest: `get_cash_position`, `get_forecast`, `list_risks`, `run_scenario`, `list_decisions`, `propose_action`. Write tools are proposal-only and require approval. It also includes scopes and tokens (mock) and a live "try it" console that calls the in-app mock client against the same engine. The manifest matches a future real server.

## 16. Build sequence

1. **Foundation**: install dependencies; tokens, fonts, light/dark, i18n with RTL, router and app shell, UI primitives, sound engine (silent by default), zustand store and persistence.
2. **Engine and seed**: domain types, Cairo seed, calendar, Cash Now, Cash Ahead, risks. Add a small `engine/__checks__.ts` sanity script that asserts invariants (closing = opening + in − out; week 7 breach present; determinism for a fixed seed).
3. **SEE/UNDERSTAND pages**: Overview, Cash Now, Cash Ahead, Drivers, Risks, Data.
4. **Cash World**: R3F scene, districts, flows, beacons, scrubber, inspector, 2D fallback.
5. **SIMULATE/DECIDE**: Simulator (worker, Monte Carlo, compare), Optimizer, Decision Register.
6. **ACT/VERIFY/LEARN**: Actions with approvals, connectors, and execution; Outcomes; Learning.
7. **Cross-cutting**: Agents, Ask panel, Audit and Replay, MCP preview, Settings.
8. **Polish**: empty, loading, and error states, reduced motion, keyboard navigation and focus, full Arabic pass, dark-mode pass, performance (instancing, memoization, worker).

## 17. Verification

- Run the engine invariant script after phase 2 and after any engine change.
- Run `pnpm build` (typecheck plus bundle) at the end of each phase.
- Check by hand in the preview, using this demo script: open World and see the week 7 breach beacon → open the risk → simulate "collect 2 invoices early + defer 1 hire" → the optimizer suggests a plan → save the decision → create an action → approve as Omar → dry-run → execute → advance time → verify → the Learning page updates → Audit replay matches.
- Repeat that script in Arabic (RTL) and dark mode. Check that the app is silent with sound off, and that with sound on only the five cues ever play.

## 18. Edge cases and failure modes

- No WebGL: 2D fallback. Worker is unavailable: run on the main thread with progress shown.
- Corrupted local storage or a broken audit chain: show an integrity warning and offer to reset to the seed, with a JSON export first.
- FX rate is missing for a date: carry the last rate forward and flag it as an assumption.
- Weekend or holiday due dates: move them to the previous working day for outflows and the next working day for inflows.
- Monte Carlo with an extreme lever: clamp values and warn. An optimizer with infeasible constraints returns "no feasible plan" plus the constraint that was most binding.
- A connector failure during execution moves the action to the `failed` state and offers retry or rollback. Both are audited.
