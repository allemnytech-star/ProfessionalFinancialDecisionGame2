# Thirvive — Complete Implemented Feature Inventory and Technical Explanation

## 1. Purpose of this document

This document describes what is currently implemented in the Thirvive repository, how each feature behaves, how the main modules connect, and which capabilities are intentionally simulated rather than production-integrated.

It is an implementation inventory, not a future-state claim. It distinguishes:

- **Implemented:** present in the current source code and connected to the application.
- **Demo/mock:** functional in the browser but backed by deterministic local logic rather than a live external service.
- **Redesigned:** the product logic is presented through a WareTrack-inspired top-navigation command center, with Cash World acting as a full-viewport operational workspace.

## 2. Product concept and operating loop

Thirvive is implemented as a Financial Decision Intelligence application for a growing SME. The business is treated as a decision environment whose cash position, risks, scenarios, actions, and outcomes all share one model.

The product loop is:

1. **SEE** — observe current cash, future cash, and the digital twin.
2. **UNDERSTAND** — inspect drivers, risks, timing, and economic causes.
3. **SIMULATE** — change business assumptions and run deterministic or probabilistic forecasts.
4. **DECIDE** — compare options and record a chosen course of action.
5. **ACT** — pass the decision through approval, dry-run, and execution stages.
6. **VERIFY** — compare expected and realized cash effects.
7. **LEARN** — measure forecast accuracy, calibration, and decision performance.

The route-to-stage mapping and visible stage indicators are implemented in `src/app/loop.tsx`. Pages can belong to one or more stages, and the application shell displays the loop so users retain context while moving between modules.

## 3. Seeded demo business: Nile & Ink Studio

The full application is driven by a seeded Cairo business in `src/data/seed/nileInk.ts`.

### 3.1 Company profile

- Name: **Nile & Ink Studio** / **استوديو النيل والحبر**.
- Location: Cairo, Egypt.
- Type: B2B creative and digital agency.
- Base currency: EGP.
- As-of date: Sunday, 14 December 2025.
- Staff: 28 employees.
- Approximate monthly gross payroll: EGP 1.9 million.
- Minimum cash policy: EGP 1.5 million.

### 3.2 Financial data included

- Four cash accounts, including three EGP accounts and one USD account.
- Fourteen clients: eight retainers and six project clients.
- Two USD retainer clients, creating real foreign-currency exposure.
- Fifteen vendors across rent, SaaS, cloud, utilities, insurance, equipment, freelance, and production categories.
- Open and paid retainer invoices plus project invoices.
- Thirteen AP bills.
- Eleven recurring obligations, including quarterly rent, monthly SaaS, cloud, utilities, and annual Maxon licensing.
- Two explicit tax obligations for VAT and social/payroll insurance.
- Two planned hires.
- Three weighted pipeline opportunities.
- A 14-point USD/EGP forward path and a 14% FX volatility assumption.
- Twenty-six weeks of historical forecast and actual cash data.
- Three approval personas: Mariam as CEO, Omar as CFO/Finance Lead, and Youssef as Operations Lead.

### 3.3 Designed demo story

The baseline is intentionally engineered so that week 7 is the low point and the only week that falls below the EGP 1.5 million minimum cash buffer. Payroll, VAT, rent, supplier timing, and collections create the liquidity collision. This gives the user a concrete risk to investigate and resolve through the complete decision loop.

## 4. Application shell, navigation, and global controls

The current shell is implemented in `src/app/Shell.tsx`.

### 4.1 Current navigation

The application uses a two-tier top command bar on desktop and a drawer on smaller screens. Routes are grouped into:

- See
- Understand
- Simulate
- Execute
- System

Risk and approval counts appear next to relevant navigation items.

**Redesign status:** implemented. The persistent desktop side rail was removed in favor of compact top-navigation menus, while the mobile drawer remains for constrained screens.

### 4.2 Top bar controls

The existing top bar provides:

- Current entity, city, and as-of date.
- Continuous-loop stage indicator.
- Baseline or saved-scenario selector.
- Persona selector for demonstrating governed approvals.
- English/Arabic language switch.
- System/light/dark theme cycle.
- Sound on/off toggle.
- “Ask” button that opens the deterministic agent panel.

### 4.3 Responsive behavior

- Desktop uses the persistent rail.
- Mobile and narrow layouts use a navigation drawer.
- Content widths, cards, tables, and charts adapt through Tailwind breakpoints.
- Cash World receives a full-bleed layout.

### 4.4 Global integrity warning

If local audit storage cannot be parsed or its hash chain is broken, the shell shows a prominent integrity banner. The user can export the audit data before resetting the app to its clean seed state.

### 4.5 Toast notifications and overlays

The shared UI layer includes:

- Drawers that close on Escape and click-away.
- Dialogs.
- A toaster with up to four recent notifications and automatic dismissal.
- Tooltips.
- Empty states.
- Loading spinners and progress bars.

## 5. Route and page inventory

Routing is implemented with React Router in `src/app/routes.tsx`. Cash World is lazy-loaded because it includes the 3D stack.

### 5.1 Command Overview (`/`)

The Overview page is the operating summary for the business.

Implemented features:

- A high-priority stakes banner showing whether the minimum cash policy is safe or breached.
- The low week, low closing cash, required buffer, and shortfall/headroom.
- Direct links to the risk and optimization workflows.
- KPI cards for current cash, low point, headroom, runway, ending 12-month cash, DSO, and DPO.
- A 13-week runway chart.
- Baseline-versus-selected-scenario comparison when a scenario is selected globally.
- A visible count/value for every stage of the SEE-to-LEARN loop.
- Top three risks.
- Pending decision and action summaries with statuses.
- Empty-state guidance when no work is pending.

### 5.2 Cash World (`/world`)

Cash World is the Financial Digital Twin.

#### 3D mode

Implemented using `three`, `@react-three/fiber`, and `@react-three/drei`:

- Isometric orthographic camera.
- Controlled pan and zoom; rotation is disabled to preserve the command-center perspective.
- A central Treasury tower whose height changes with weekly closing cash.
- A minimum-cash plane and semantic status band.
- A translucent scenario “ghost” tower for baseline-versus-scenario comparison.
- Seven surrounding districts: Receivables, Pipeline, Reserves, FX, Payables, Tax, and Payroll.
- District block heights based on the represented amount.
- Animated flow lanes toward Treasury for inflows and away from Treasury for outflows.
- Risk beacons in watch or breach colors.
- Theme-aware scene colors read from CSS design tokens.
- A slow idle drift, disabled when reduced motion is requested.
- HTML labels inside the scene so values remain localized and readable.

#### Time interaction

- A 13-week slider updates the whole scene.
- Play/pause automatically advances through weeks.
- The current week, closing cash, and status are always visible.
- Entering Cash World can play the `worldEnter` cue if sound is enabled.

#### District inspector

Selecting a district shows:

- District explanation.
- Current-week flow.
- Horizon amount or reserve balance.
- Up to eight largest items with date and signed value.
- Risks attached to that district.
- A direct action to simulate an intervention.
- A direct action to create a decision.

#### Fallback

If WebGL is unavailable, Cash World switches to a data-driven 2D SVG map with the same districts, status colors, values, and selection behavior.

### 5.3 Cash Now (`/cash-now`)

Cash Now presents the direct 13-week cash forecast.

Implemented features:

- Weekly opening cash, inflows, outflows, closing cash, and policy breach flags.
- Combined chart with inflow bars, outflow bars, closing line, zero line, and minimum-cash reference.
- Selected-week marker.
- Week-by-week forecast table.
- Summary and detailed category modes.
- Detailed inflow categories: receivables, retainers, pipeline, and financing.
- Detailed outflow categories: payroll, VAT, social insurance, vendors, rent, SaaS, capex, financing, and fees.
- Baseline-versus-scenario closing variance.
- Selectable weeks.
- Seven-day week calendar showing dated inflows/outflows.
- Friday/Saturday weekend shading.
- Assumption display where the engine had to carry forward data such as FX.

### 5.4 Cash Ahead (`/cash-ahead`)

Cash Ahead presents the indirect 12-month forecast.

Implemented features:

- Runway estimate.
- 12-month ending cash.
- Annual revenue and EBITDA.
- DSO and DPO.
- Monthly revenue, EBITDA, net cash, and closing-cash chart.
- Scenario comparison.
- P&L view with revenue and cost structure.
- Cash bridge view with EBITDA, AR change, AP change, financing, capex, net cash, and closing cash.
- Month-by-month table.

The underlying forecast models retainers, scheduled projects, weighted pipeline, headcount, employer social insurance, recurring opex, USD costs, working capital, prepaid timing, capex, debt draw/interest/repayment, early-collection discounts, and factoring fees.

### 5.5 Drivers (`/drivers`)

The Drivers page explains what creates the cash result.

Implemented features:

- Expandable driver tree rooted in minimum cash.
- Opening cash, total inflows, and total outflows.
- Receivables connected to DSO.
- Retainers connected to the retainer book.
- Pipeline connected to deal count.
- Payroll/social cost connected to headcount.
- VAT connected to the VAT rate.
- Vendor/rent cost connected to DPO.
- SaaS connected to FX.
- Sensitivity chart that can switch between 13-week minimum-cash impact and 12-month ending-cash impact.
- Engine probes for a 5% price change, 10-day DSO improvement, 10-day DPO extension, one hire, 10% salary increase, 10% FX shock, and major-client churn.
- One-click loading of a sensitivity lever into the simulator.

### 5.6 Risks (`/risks`)

The Risks page implements the risk → intervention → economics chain.

Implemented features:

- Filters for all, breach, and watch risks.
- Breach count.
- Probability-weighted exposure.
- Number of available interventions.
- Best single intervention cash effect.
- Risk cards showing trigger, severity, probability, impact, affected week, score, and affected district.
- Each intervention shows cost, 13-week minimum-cash effect, 12-month ending-cash effect, timing, and service effect.
- Direct actions to simulate an intervention or create a decision.
- Covenant-style monitoring table.
- Reserve account listing across EGP and USD accounts.

Six rule-based risk families are implemented:

1. Minimum-cash breach or narrow headroom.
2. Client concentration above policy.
3. Elevated DSO or overdue receivables.
4. FX exposure.
5. VAT and payroll collision.
6. Insufficient payroll coverage.

Risks are sorted by probability × estimated cash impact.

### 5.7 Scenario Simulator (`/simulate`)

The simulator supports deterministic and probabilistic analysis.

#### Scenario workspace

- Persisted draft workspace.
- Scenario name.
- Editable seed and run count.
- Add, edit, and remove levers.
- Clear draft.
- Save scenario to the audited domain state.
- Convert the active scenario into a decision.
- Load optimizer plans or risk interventions into the workspace.
- Show committed actions as part of the baseline.
- Warn when values are clamped or lever combinations are problematic.

#### Implemented lever types

All 17 domain levers are available:

1. Collect selected invoices early with a discount.
2. Defer a planned hire.
3. Draw a credit line with rate and term.
4. Shift DSO.
5. Shift DPO.
6. Defer selected bills.
7. Factor selected invoices with advance and fee percentages.
8. Pause a recurring vendor.
9. Hedge a percentage of FX exposure at a specified rate.
10. Change prices.
11. Add a new client.
12. Churn an existing retainer client.
13. Add hires.
14. Increase salaries.
15. Apply an FX shock.
16. Add a capex item.
17. Reduce headcount with severance impact.

Editors use context-appropriate controls such as sliders, date fields, money inputs, client/vendor selectors, and invoice/bill chips.

#### Deterministic results

- Minimum closing cash.
- Breach weeks.
- 12-month ending cash.
- Difference from baseline.
- Baseline/scenario runway chart.

#### Monte Carlo simulation

- Selectable 250, 500, 1,000, or 2,000 runs.
- Editable deterministic seed.
- P10/P50/P90 weekly cash bands.
- Overall breach probability.
- Week-level breach probabilities.
- Distribution of minimum closing cash.
- Minimum-cash P10/P50/P90 values.
- Reproducibility badge showing the seed.
- Progress reporting.
- Baseline and scenario runs use the same seed for meaningful comparison.
- Computation runs in a Web Worker when available and falls back to the main thread if Worker construction fails.

Randomized dimensions are client payment lateness, pipeline win/loss, and a weekly lognormal FX path.

### 5.8 Optimizer (`/optimize`)

The optimizer searches for practical intervention combinations.

Implemented features:

- Two objectives: maximize 13-week minimum cash or maximize runway/ending cash.
- “No layoffs” constraint.
- Maximum direct cost constraint.
- Minimum service-level constraint.
- Ranked top three plans.
- New low point, minimum-cash delta, 12-month delta, direct cost, and service level for each plan.
- Breach-free or partial-resolution status.
- Load a plan into the simulator.
- Convert a plan into a decision with alternatives.
- Infeasibility warning.
- Identification of the constraint that becomes feasible when relaxed.
- Search trace showing candidates considered, rejections by reason, and combinations retained at each depth.

The algorithm uses beam search with width 8 and depth 4. It blocks incompatible interventions, penalizes debt/refinancing risk and unresolved breaches, and avoids presenting duplicate combinations.

### 5.9 Decision Register (`/decisions`)

Decisions turn analysis into an explicit human choice.

Implemented features:

- Open/all filter.
- Proposed, decided, in-action, verified, and rejected statuses.
- Decision title, rationale, owner, creation time, and expected cash effect.
- Multiple radio-style options.
- Lever details, expected minimum-cash delta, and cost for every option.
- Reject a proposal.
- Choose an option.
- “Do nothing” alternative where relevant.
- Convert the chosen option into one or more governed actions.
- Link from a decision to its existing actions.

### 5.10 Actions and Execution (`/actions`)

Actions implement governance and a realistic execution pipeline.

#### Action states

`draft → pending approval → approved → dry-run OK → executed → verified`

Failure paths include:

- Failed execution.
- Retry back to dry-run-ready state.
- Rollback.

#### Approval behavior

- Under EGP 100,000: one approver is required.
- EGP 100,000 to under EGP 1 million: CFO role is required.
- EGP 1 million and above: CFO and CEO roles are required.
- The action creator cannot approve their own action.
- One persona cannot approve twice.
- A role cannot be duplicated to satisfy another required role.
- The top-bar persona selector allows demonstration of multi-person approval.

#### Connector behavior

Each lever is routed to a mock connector:

- Bank: credit lines, factoring, FX hedging.
- Payments: collections, DSO changes, new-client collection activity.
- ERP: operational and other changes.

The action card shows:

- Connector.
- Action amount.
- Expected cash effect and date.
- Approval history.
- Full status pipeline.
- Dry-run preview.
- Execution reference or error.
- Available next action.

The Settings/Actions UI can force the next execution to fail so retry and rollback can be demonstrated.

#### Collections playbook

A separate tab ranks open invoices using client lateness and recommends courtesy contact, reminder, call, or escalation.

### 5.11 Outcomes (`/outcomes`)

Outcome Verification compares the promise with what happened.

Implemented features:

- Count of verified and awaiting actions.
- Total expected and actual cash.
- Realization percentage.
- List of executed actions awaiting verification.
- Expected versus actual value.
- Cash variance.
- Timing variance.
- Attribution across amount, timing, and external effects.
- Associated lesson.

For the demo, actual realization is deterministic per action ID, so audit replay remains reproducible. Realization ranges from approximately 84% to 106% of expected impact, and timing uses a seeded normal variation.

### 5.12 Learning (`/learning`)

The Learning page measures forecast and decision quality.

Implemented features:

- Mean Absolute Percentage Error (MAPE).
- Forecast bias and optimistic/conservative interpretation.
- P10–P90 coverage.
- Decision hit rate after outcomes exist.
- Average decision realization.
- Average timing variance.
- Twenty-six-week forecast-versus-actual chart with confidence band.
- Calibration checks for P10, P50, P90, and recent P50.
- Persisted learning lessons created by verified outcomes.

### 5.13 Agents (`/agents`)

Six deterministic agents are implemented:

1. **Forecaster** — explains forecast movement and largest inflow/outflow weeks.
2. **Risk Sentinel** — summarizes top risks and interventions.
3. **Collections** — identifies overdue invoices and receivables actions.
4. **Treasurer** — evaluates liquidity, credit, and FX options.
5. **Planner** — ranks interventions by effect relative to cost.
6. **Auditor** — checks audit integrity, approvals, and segregation of duties.

Every report contains:

- Localized summary.
- Findings.
- Proposals where applicable.
- Cash effect and cost.
- Citations to engine result paths.
- Confidence score.
- Visible reasoning trace.

Agents are read-only. They cannot mutate domain state or execute actions.

### 5.14 Ask panel

The global Ask drawer routes a natural-language question to one of the six agents using English and Arabic intent patterns.

Implemented intent categories include:

- Collections/invoices.
- Treasury/FX/credit.
- Planning/optimization.
- Audit/approval/compliance.
- Risk.
- Forecast/cash.

The panel includes suggested questions and renders the selected agent’s report, citations, confidence, proposals, and trace.

This is a deterministic local router, not an LLM integration.

### 5.15 Audit and Replay (`/audit`)

All material state changes are event-sourced and tamper-evident.

Implemented features:

- Append-only audit events stored in localStorage.
- SHA-256 payload hash.
- Link to the previous event hash.
- Event hash over sequence, time, actor, event type, payload hash, and result hash.
- Engine result hash after every event.
- Chain validation with specific payload, link, or hash failure reasons.
- Timeline showing user/system actor, event type, time, and shortened hash.
- Full JSON payload inspector.
- Export to JSON.
- Replay to any selected event.
- Replay-all verification.
- Recorded-versus-recomputed result hash comparison.
- Drift flags.
- Deliberate “tamper” control for demonstrating detection.
- Recovery banner and reset path if stored data is corrupt.

Replay rebuilds the domain state from the original seed and folds each event through the pure reducer before rerunning the cash engine.

### 5.16 Data (`/data`)

The Data page exposes the source records used by the engine.

Tabs include:

- Accounts receivable.
- Accounts payable.
- Clients.
- Vendors.
- Payroll.
- Tax.
- FX.

Implemented interactions:

- View open, paid, and scheduled invoices.
- Inspect invoice/project descriptions.
- Edit a client’s average payment lateness with 0–120 day clamping.
- View staff, departments, salaries, payroll total, and planned hires.
- View tax rules and obligations.
- View USD/EGP forward rates and FX volatility.
- Import EGP invoices from pasted or uploaded CSV.
- Validate invoice ID, known client ID, ISO issue date, and positive amount.
- Show invalid row numbers.
- Deduplicate imported invoice IDs in the domain reducer.
- Audit successful imports.

The CSV parser is intentionally simple and expects the documented comma-separated columns; it is not a full quoted-field CSV implementation.

### 5.17 Settings (`/settings`)

General settings include:

- Entity information.
- Minimum-cash policy editing.
- Approval-rule explanation.
- English/Arabic language choice.
- Latin or Arabic-Indic financial digits.
- System/light/dark theme.
- Sound toggle.
- Individual preview buttons for all five sound cues.
- Confirmed reset to seed.

The External Access tab is described in the MCP section below.

### 5.18 Error and not-found handling

- React Router has a route-level error boundary.
- Unknown routes show a localized not-found page.
- The shell remains protected from route component failures.

## 6. Deterministic financial engine

The engine under `src/engine` is pure TypeScript. It does not depend on React and does not use `Date.now()` or unseeded `Math.random()` for calculations.

### 6.1 Money representation

- Money is stored as integer minor units: piastres for EGP and cents for USD.
- UI formatting converts minor units to localized display values.
- FX conversion occurs inside the engine using dated rates.

### 6.2 Calendar engine

Implemented calendar behavior includes:

- ISO date arithmetic without local-time ambiguity.
- Sunday-start weekly buckets.
- Friday/Saturday weekends.
- Previous/next working-day adjustment.
- Month start/end calculations.
- Monthly recurring date generation.
- 13-week and 12-month indexing.
- Cached date conversions for repeated calculations.

### 6.3 Cash-item builder

The central cash-item builder converts source data and levers into dated inflows and outflows.

It models:

- Existing receivables.
- Future retainer invoices.
- Weighted or sampled pipeline receipts.
- Payroll.
- Employer and withheld social insurance.
- AP bills.
- Recurring costs.
- Explicit and generated VAT.
- Capex.
- Credit-line draw, monthly interest, and repayment.
- Factoring advance and residual collection.
- Early-payment discounts.
- Planned hires, deferred hires, salary changes, and headcount reduction with severance.
- Vendor pauses.
- DSO and DPO shifts.
- FX shocks and hedges.

Inbound dates move to the next working day; outbound dates generally move to the previous working day.

### 6.4 Cash Now engine

For each of 13 weeks the engine calculates:

`closing = opening + total inflows − total outflows`

It returns:

- Category-level flows.
- Item detail.
- Closing cash.
- Breach flag.
- Lowest week and amount.
- Breach-week list.
- Total inflows and outflows.
- Ending cash.
- Assumptions.

### 6.5 Cash Ahead engine

For each of 12 months it calculates:

- Retainer revenue.
- Project revenue.
- Probability-weighted pipeline revenue.
- Payroll and employer cost.
- EGP and USD opex.
- EBITDA.
- AR and AP working-capital movement.
- Financing.
- Capex.
- Net cash.
- Opening and closing cash.

It also derives DSO, DPO, average burn, runway, annual revenue, annual EBITDA, and ending cash.

### 6.6 FX engine

- Uses dated USD/EGP points.
- Interpolates the available forward path.
- Carries the nearest available rate when outside known points and records an assumption.
- Supports percentage shocks.
- Supports partial hedging at a specified rate.
- Supports stochastic FX overrides for Monte Carlo runs.

### 6.7 Lever safety

Lever resolution applies bounds and emits warnings when values exceed supported ranges. Conflicting and high-risk combinations are handled by the simulator/optimizer logic rather than silently producing undefined behavior.

### 6.8 Shared engine bundle

`computeBundle` returns Cash Now, Cash Ahead, and risks from the same dataset and committed levers. Zustand selectors cache the bundle by domain-state identity so all pages share consistent results without repeatedly recomputing unchanged forecasts.

## 7. State management and persistence

Zustand is divided into three concerns.

### 7.1 Domain state

Contains:

- Dataset.
- Saved scenarios.
- Decisions.
- Actions.
- Outcomes.
- Lessons.

Material mutations only occur through typed domain events. These are audited before being persisted.

### 7.2 Preferences

Persisted under `thirvive.prefs.v1`:

- Theme.
- Locale.
- Digit style.
- Sound setting.
- Active persona.
- Demo failure toggle.

### 7.3 Simulator workspace

Persisted under `thirvive.sim.v1`:

- Draft levers.
- Name.
- Monte Carlo seed.
- Run count.
- Comparison/scenario selection.

Monte Carlo result objects and optimizer outputs are not persisted as authoritative domain records.

### 7.4 Audit state

Audit events are stored under `thirvive.audit.v1`. Domain state is rebuilt from these events on startup. Invalid JSON or reducer failure triggers integrity handling rather than silently trusting broken data.

## 8. Governance model

### 8.1 Event-sourced mutations

Audited event types include:

- Scenario save/delete.
- Decision create/choose/reject.
- Action create/submit/approve/dry-run/execute/fail/retry/rollback.
- Outcome verification.
- Minimum-cash policy update.
- Client lateness update.
- Data import.

### 8.2 Committed versus hypothetical changes

Only levers belonging to executed or verified actions become part of the committed baseline. Draft scenarios and proposed decisions remain hypothetical.

### 8.3 Segregation of duties

Approval checks enforce creator/approver separation and role requirements before an action can reach execution.

### 8.4 Human control

Agent and MCP proposal paths do not directly execute business actions. A user-created decision and governed action are required before a lever changes the committed baseline.

## 9. Mock connector layer

The connector interface includes `validate`, `execute`, and `rollback`.

Current local implementations simulate:

- CIB Business API.
- Odoo ERP.
- Paymob Collections.

They provide realistic latency, dry-run previews, deterministic-style reference IDs, configurable next-call failure, retry, and rollback.

**Boundary:** no request leaves the browser and no bank, ERP, or payment account is connected.

## 10. MCP external-access preview

The Settings page exposes a typed local manifest with six tools:

1. `get_cash_position`
2. `get_forecast`
3. `list_risks`
4. `run_scenario`
5. `list_decisions`
6. `propose_action`

Each tool shows access type, scope, input schema, description, and example arguments.

The in-app console can execute calls against the same local engine and display JSON responses. A mock token is shown for product demonstration.

`propose_action` is intentionally proposal-only and does not mutate state.

**Boundary:** this is not a deployed MCP server, authentication system, or remotely accessible API.

## 11. Localization and RTL

English and Arabic are implemented from the start.

Features include:

- Complete English and Arabic dictionaries.
- Runtime switching.
- `<html lang>` and `<html dir>` updates.
- Arabic RTL layout.
- English and Arabic document titles.
- Logical start/end spacing in the UI.
- Directional icon flipping where needed.
- RTL chart-axis reversal through shared chart helpers.
- Localized entity, client, vendor, and persona names.
- Localized currency, date, time, number, percent, month, and week formatters.
- User-selectable Latin or Arabic-Indic digits in Arabic.
- Arabic EGP and USD labels.

## 12. Theme, visual tokens, and typography

The current design system is implemented with CSS variables and Tailwind v4 semantic tokens.

### 12.1 Themes

- System preference by default in code.
- Explicit light and dark options.
- Semantic tokens for canvas, surface, line, ink, accent, safe, watch, breach, info, shadow, and 3D scene colors.
- The Three.js scene consumes the same CSS tokens as the React UI.

### 12.2 Typography

- Inter for Latin UI.
- IBM Plex Sans Arabic for Arabic UI.
- JetBrains Mono for IDs and technical values.
- Tabular numerals for financial values.

### 12.3 Shared primitives

The internal UI library includes:

- Heading and text.
- Money display.
- Buttons and icon buttons.
- Cards and headers.
- Badges.
- Stats.
- Progress.
- Empty states.
- Tooltips.
- Tabs and segmented controls.
- Toggles and sliders.
- Form fields, inputs, selects, and textareas.
- Tables.
- Key/value lists.
- Drawers, dialogs, and toasts.
- Shared chart tooltips, legends, colors, and RTL-aware axes.

**Redesign status:** the primitives and tokens now use the cooler blue, compact, floating-panel visual language of the WareTrack-style command center.

## 13. Accessibility and reduced-motion behavior

Implemented accessibility features include:

- Semantic buttons, tables, lists, headings, forms, and radio-group behavior.
- Accessible labels for icon-only controls.
- Keyboard-visible focus ring.
- Escape-key closing for drawers/dialogs.
- Dialog semantics.
- Screen-reader-only context where needed.
- Reduced-motion CSS that minimizes animations and transitions.
- Cash World disables idle drift and freezes flow-particle movement under reduced motion.
- WebGL fallback.
- Color is supplemented by text, labels, and status badges.

## 14. Sound system

Sound is silent by default and implemented using the Web Audio API without audio files.

The closed cue list contains exactly five cues:

1. Enter Cash World.
2. Start simulation.
3. Complete simulation.
4. Save plan/decision.
5. Verify action.

The engine refuses to play sounds when sound is disabled or the document is hidden. Audio failures are swallowed so the product remains silent rather than interrupting work.

## 15. Verification and engineering safeguards

### 15.1 Engine invariant script

`src/engine/__checks__.ts` covers:

- SHA-256 known vector.
- Weekly cash arithmetic.
- Opening/closing chain continuity.
- Week 7 breach.
- Week 7 as the low point.
- Only one baseline breach week.
- Deterministic repeatability.
- Approximate EGP 1.9 million payroll.
- Twelve-month cash-ahead continuity.
- Minimum-cash and concentration risk detection.
- One-to-four interventions per risk.
- Fixed-seed Monte Carlo determinism.
- P10 ≤ P50 ≤ P90.
- Valid breach probability.
- Demo intervention plan resolving the breach.
- Optimizer result count, breach resolution, no-layoff compliance, and infeasibility reporting.
- Driver sensitivities.
- Audit-chain verification.
- Replay hash match.
- Tamper detection.

### 15.2 Type/build safeguards

- Strict TypeScript.
- No fallthrough switch cases.
- Vite production build.
- oxfmt formatting.
- Worker fallback.
- Route error boundary.
- Integrity recovery for local storage.

The user reports that formatting, TypeScript, build, and engine invariant checks pass in the current state. This documentation pass did not alter runtime source code or rerun those checks.

## 16. Key end-to-end workflows

### 16.1 Resolve the week 7 breach

1. Overview identifies week 7 and the shortfall.
2. Cash World or Risks explains the collision.
3. User sends one or more interventions to the simulator.
4. Deterministic forecast shows the new low point.
5. Monte Carlo shows the new probability distribution.
6. User saves the scenario or creates a decision.
7. User selects an option.
8. The option creates governed actions.
9. Different personas approve according to policy.
10. Connectors dry-run and execute.
11. Outcome verification creates actuals and lessons.
12. Learning metrics update.
13. Audit replay proves the entire chain.

### 16.2 Use the optimizer

1. Select objective and constraints.
2. Run bounded search.
3. Compare ranked plans.
4. Inspect cost, service, cash, and trace.
5. Load a plan into the simulator or create a decision directly.

### 16.3 Demonstrate governance failure handling

1. Create an action.
2. Attempt creator self-approval and observe segregation-of-duties blocking.
3. Switch persona and approve.
4. Enable “fail next execution.”
5. Dry-run and execute.
6. Observe connector failure.
7. Retry or roll back.
8. Inspect every event in Audit.

### 16.4 Demonstrate tamper evidence

1. Create one or more audited events.
2. Open Audit.
3. Run replay-all.
4. Use the demo tamper control.
5. Observe the broken-chain warning and untrusted events.
6. Export data and reset safely.

## 17. What is not a production integration

The following are intentionally local/demo implementations:

- No backend database.
- No authentication or multi-tenant organization model.
- No real bank, ERP, or payment connector.
- No live accounting sync.
- No live LLM.
- No deployed MCP server.
- No real token issuance or scope enforcement.
- Outcome “actuals” are seeded deterministic demo outcomes, not imported ledger transactions.
- Persistence uses browser localStorage.
- CSV parsing does not implement the complete CSV standard.

These boundaries are explicit so the current prototype is not mistaken for production financial infrastructure.

## 18. Current redesign status

### 18.1 Already built and reusable

- All calculation engines.
- Seeded dataset.
- Domain model and state.
- Scenario and optimizer workflows.
- Governance, actions, connectors, outcomes, and learning.
- Agents and MCP preview.
- i18n/RTL.
- Themes, tokens, charts, and UI primitives.
- 3D Cash World.

### 18.2 Implemented redesign

The visual redesign requested after rejection of the side-rail UI is implemented:

- The persistent side rail is replaced by a top navigation system.
- Cash World is recomposed as a full-viewport WareTrack-inspired operations dashboard.
- The visual system uses a calmer, denser, premium industrial hierarchy.
- Card composition, status treatments, and responsive navigation use the new visual language.
- Existing workflows, engine outputs, governance, RTL, dark mode, and accessibility remain intact.

### 18.3 Redesign acceptance guardrail

The redesign should not rewrite the financial engine or governance model. It should primarily refactor `src/app/Shell.tsx`, page composition, and shared visual primitives/tokens while preserving the existing public behavior and data flow.

## 19. Source map

| Concern | Main files |
|---|---|
| App entry and routes | `src/App.tsx`, `src/app/App.tsx`, `src/app/routes.tsx` |
| Shell and global controls | `src/app/Shell.tsx`, `src/app/loop.tsx` |
| Shared labels and commands | `src/app/labels.ts`, `src/app/commands.ts`, `src/app/widgets.tsx` |
| Domain model | `src/domain/types.ts` |
| Seed business | `src/data/seed/nileInk.ts` |
| Financial engine | `src/engine/*` |
| Worker client | `src/engine/client.ts`, `src/engine/worker.ts` |
| Governance and audit | `src/governance/*` |
| State and persistence | `src/store/index.ts` |
| Agents | `src/agents/index.ts`, `src/app/AgentReport.tsx` |
| Mock connectors | `src/connectors/index.ts` |
| MCP preview | `src/mcp/index.ts` |
| Localization | `src/i18n/*` |
| Sound | `src/sound/index.ts` |
| 3D world | `src/world/Scene.tsx`, `src/pages/World.tsx` |
| Design-system primitives | `src/ui/*`, `src/index.css` |
| Product pages | `src/pages/*` |
| Invariant checks | `src/engine/__checks__.ts` |

## 20. Summary

Thirvive implements a complete local decision-intelligence loop rather than a static dashboard. The same deterministic financial model drives the overview, forecasts, digital twin, risks, scenarios, optimizer, decisions, governed actions, outcome verification, learning, agents, audit replay, and MCP preview. The interface now uses a top-navigation, WareTrack-inspired command center with Cash World as its immersive operational workspace.
