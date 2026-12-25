# Aeroengine Explorer — Development Notes

A concise record of what the current project contains, what was done in this
upgrade, how it was checked, and what could come next.

## Current repository files

| File | Role |
| --- | --- |
| `index.html` | Semantic page shell: left control panel, 3D viewport, right reference panel, nine component buttons, accessible labels |
| `style.css` | Matte hardware theme: three-column desktop grid, single-column tablet/phone stack, 8/6/4 px radii, locked steel-blue accent, focus rings, 44 px touch targets, reduced-motion and print rules |
| `script.js` | Three.js scene, procedural turbofan, materials and studio lighting, simulation, camera flights, exploded view, particle stream, selection and UI updates |
| `README.md` | How to run, controls table, features, accessibility notes, disclaimer |
| `PART1_SUMMARY.md` | This development record |
| `SKILLS.md` | Human-made web craft rules: anti-slop visual manifesto, layout architecture, code craftsmanship, interaction and accessibility rules |

Plain HTML, CSS and JavaScript, Three.js r128 and OrbitControls via CDN, plus the
Inter and IBM Plex Mono web fonts. No package manager, bundler, framework or
external 3D assets.

## SKILLS.md alignment

The build follows `SKILLS.md` (kept alongside these docs):

- **Matte hardware styling:** flat charcoal/slate surfaces, `1px` hairline borders
  and modest corners — `--radius-lg: 8px`, `--radius-md: 6px`, `--radius-sm: 4px`.
  No glassmorphism (`backdrop-filter`), neon gradients, glow halos, pill buttons,
  emoji icons or SaaS-style marketing sections.
- **One locked accent colour:** steel blue `#7db1e6` (`--accent`). The Start button
  uses `background: var(--accent)` with dark `#0b0f15` text (about 8.5:1 contrast,
  WCAG AA/AAA), `border-color: var(--accent-line)` and `var(--accent-strong)` on
  hover. Other controls stay neutral; only the component tags keep their
  colour-coded dots that match the 3D parts.
- **Typography:** Inter for UI text, IBM Plex Mono for RPM, temperatures, flows,
  thrust and efficiency; primary text `#e7ecf3`, secondary text steel grey.
- **Viewport overlay:** the illustrative-values disclaimer chip stays visible at
  every screen width (including phones); only the hint bar and the FPS/mesh badges
  hide on narrow screens.
- **Tactile and accessible:** `active` press translation of 1 px, `:focus-visible`
  ring `2px solid #ffd479`, real buttons with visible labels and `aria-pressed`
  toggles, keyboard-operable controls, reduced-motion support.
- **Craftsmanship:** 17 numbered, commented sections in `script.js`; descriptive
  names; procedural geometry only (LatheGeometry casings, InstancedMesh blade
  rows); throttled DOM writes (`setTextIfChanged`, `setBarWidth`); clamped,
  time-based simulation; no `console.log` in the animation loop.

## What the upgraded build includes

### 1. Clean render, orbit controls and idle behaviour
- Removed the unused `GLTFLoader` script; the page now loads only Three.js and
  OrbitControls and produces no console errors on load.
- `FOCUS_DIRECTION` guards its top-level `new THREE.Vector3(...)` call, so if the
  CDN scripts fail the page still reaches `init()` and shows its friendly
  "3D library could not be loaded" message instead of an uncaught ReferenceError.
- Orbit (drag), zoom (wheel / pinch) and pan (right-drag / two-finger drag) via
  OrbitControls, with smooth damping and a 0.75 s eased camera flight helper.
- When the engine is off, the spools keep turning at 5 % of their running rate so
  the model never looks frozen.
- Resize handling uses a `ResizeObserver` plus `window.resize`: canvas drawing
  buffer, CSS size, camera aspect and renderer size stay in sync. A minimum aspect
  of 0.92 with an adaptive vertical FOV (capped at 58°) keeps the engine framed and
  centred on narrow portrait viewports.

### 2. Procedural turbofan
Every component is generated in code using `LatheGeometry` cross-sections
(cutaway casings with real wall thickness) and twisted blade geometry:
- 22-blade fan with spinner, 3-stage LPC, 5-stage HPC
- annular combustor with liner, flame rings and emissive glow
- 2-stage HPT, 4-stage LPT, N1/N2 shafts
- cutaway nacelle with bypass duct and inlet lip, exhaust nozzle and centre plug
- neutral metal palette with restrained roughness/environment reflections; the
  cutaway sector (upper-left-front from the home view) is shared by all casings
- studio-style PMREM environment map, key/fill/rim/bounce lights, ACES tone mapping
  (exposure 0.9) tuned to avoid blown-out highlights
- 900-particle airflow stream plus a soft shadow-catcher floor

### 3. Simulation and telemetry
- `engineValues.spool` (0–1) moves linearly over `spoolUpSeconds` (2.6 s) and
  `spoolDownSeconds` (2.2 s); RPM is `maxRpm * smoothStep(spool)`.
- Derived T5, airflow, fuel flow, thrust and efficiency are calculated from spool,
  clamped to valid ranges and never negative.
- Rotor rates are tied to RPM and spool group: N1 = fan / LPC / LPT (0.85 / 1.40 /
  1.40 rev/s at full power), N2 = HPC / HPT (2.30 rev/s). Rates are heavily slowed
  so the spin is easy to follow, and everything is time-based (`dt`-scaled).
- Flame light intensity, flame ring scale and flicker speed follow RPM.
- Rapid Start/Stop clicks only change the target; there are no timers or animation
  flags to leak.

### 4. Exploded view
- Four eased stages over 2.6 s: fan → compressors → combustor → turbines, with an
  on-screen stage message (polite live region).
- Final offsets: fan −7.8, LPC −3.4, HPC +0.6, combustor +3.8, HPT +5.2, LPT +7.8,
  nozzle +10.8; shaft and nacelle stay put so the structure still reads as one engine.
- Camera pulls back to a wider exploded framing; auto-rotate and rotor spin pause
  while exploded and resume when assembled. Assemble reverses the sequence and
  returns every part to its exact starting offset.

### 5. Selection, hover and camera focus
- Raycasting on pointer move shows a tooltip with the part name and a pointer
  cursor; hover glow is applied to the hovered part.
- Clicking a mesh or a component button selects the part, flies the camera along a
  shared view direction into the cutaway to a per-part distance, fills the Component
  panel, highlights the chosen part and dims the rest.
- Clicking empty space or pressing Escape clears the selection and returns the info
  panel to its placeholder.
- Focus framing was tuned visually (shared `FOCUS_DIRECTION`, distances 14–40);
  selecting while exploded uses 1.15× distance and the part's shifted centre.

### 6. Accessibility
- Landmarks: two labelled `<aside>` panels, `<main>` viewport, footer; one `<h1>`
  and ordered `<h2>` section headings.
- Skip link (first Tab stop) reveals on focus and moves focus to the viewport
  container; next Tab reaches the canvas, which has `role="img"`, a descriptive
  `aria-label` and `aria-describedby`.
- All 14 controls are real buttons with labels; 11 toggle buttons expose
  `aria-pressed`; decorative icons are `aria-hidden`.
- Global `:focus-visible` ring (`2px solid #ffd479`), plus an inset ring on the
  canvas; focus never suppressed on interactive elements.
- Live regions: engine status, component info (`aria-atomic`), explode stage
  indicator, and an ARIA tooltip with `role="tooltip"`.
- `prefers-reduced-motion: reduce`: CSS animation/transition durations collapse to
  0.001 ms, auto-rotate defaults off (explicit toggle still works), idle spin is
  off, camera flights and explode/assemble become instant (explosion 0.3 s), and
  flame flicker amplitude is reduced.
- Colour contrast audited programmatically against WCAG AA for body text,
  secondary text, badge text, component kickers (palette accents lightened 28 %
  toward white), and tooltips; `--text-3` was raised to `#7f8c9e`.

### 7. Responsive layout
- Above 1024 px: `296px | 1fr | 296px` grid (264 px side panels at ≤ 1400 px),
  full-viewport height, panels scroll internally.
- At typical laptop heights (≤ 1000 px) a scoped media query tightens section,
  spec-row and gauge spacing so all controls, all nine component buttons and both
  performance gauges fit at 1440 × 900 without scrolling; button heights stay
  ≥ 44 px.
- At ≤ 1024 px the layout stacks: header card → 3D viewport → status/telemetry →
  controls and component info → reference panel (two-column auto-fit grid on wider
  tablets), with the page scrolling vertically only.
- At ≤ 900 px the FPS/mesh badges hide; at ≤ 720 px the hint bar hides while the
  illustrative-values disclaimer chip stays visible, and buttons grow to 48 px.
- Tested sizes: 1440×900, 1100×700, 1024×768, 900×900, 768×1024, 390×844, including
  round trips back to 1440×900 to confirm canvas and camera restore.

### 8. Performance hygiene
- Telemetry DOM writes go through `setBarWidth()`, which caches the last value
  (`_lastBarPercent`) so repeated frames with unchanged values cause no style
  writes; FPS band class only changes when the band changes; FPS updates ignore
  stalls longer than 0.5 s.
- With the engine idle and nothing moving, the animation loop performs zero DOM
  mutations (verified).
- FPS and mesh-count badges are computed from real frames / a one-time scene
  traversal (`Meshes: 83`).

## Verification log

All checks were run against the final files in headless Chrome (Chrome DevTools
Protocol harness, software rendering) with the page served from a staged copy;
each run reported no uncaught page exceptions, no console errors and no errors
logged by the page.

| Harness | Focus | Result |
| --- | --- | --- |
| A — Simulation | Idle → full ramp → spool-down telemetry values, clamp ≥ 0, flame on/off and flicker, rotor idle/running rates, particle freeze/visibility/speed, rapid Start/Stop × 20, FPS readout gating, zero idle DOM mutations, no NaN | 52 / 52 |
| B — Explode | Stage message order and reverse order, offsets for all 9 parts, rotation pause/resume, exact restore, home/exploded camera flights, mid-flight toggle storms, 10 full explode/assemble cycles | 78 / 78 |
| C — Selection | Hover tooltip/cursor/glow, click-to-inspect for all 9 tags, exact focus position/distance, info panel content, `aria-pressed`, highlight/dim, empty click and Esc clear, orbit/pan/wheel, reset view, exploded focus | 119 / 119 |
| D — Responsive | 9-step resize tour (1440×900 ↔ 390×844 and stops between): canvas buffer, camera aspect, centring, engine fit in NDC, no horizontal overflow, grid vs stacked order, badge/hint visibility, ≥44 px targets, controls still work after resizes | 166 / 166 |
| E — Reduced motion | Emulated `prefers-reduced-motion: reduce`: auto-rotate off, no idle spin, rotors follow RPM, reduced flicker, instant camera flights, 0.3 s explosion/assembly, CSS durations collapsed, explicit auto-rotate still works | 27 / 27 |
| F — Accessibility & keyboard | Static ARIA/landmark/heading audit, WCAG AA contrast (initial, selected, tooltip), real Tab/Enter/Space key events: skip link, canvas focus ring, component selection by keyboard, Escape, arrow-key pan, Reset/Start/Stop/Explode/Auto-rotate via keyboard | 60 / 60 |
| G — SKILLS.md alignment | Computed-style and CSSOM audit, layouts at 1440×900, 768×1024 and 390×844, phone Start/Stop: `--radius-lg/md/sm` = 8/6/4 px, Start uses locked accent `#7db1e6` with dark `#0b0f15` text (7:1+ contrast) and `--accent-strong` hover, no glassmorphism or old blues, focus ring and 1 px press state present, hint/badges hide on narrow screens while the disclaimer chip stays visible inside the viewport, no horizontal scroll | 40 / 40 |

The A–F suite (502 checks) and the G `SKILLS.md` alignment harness (40 checks)
passed against the final files: **542 passing assertions, 0 failures**. Screenshots
at 1440×900 and 390×844 were reviewed visually and show the accent Start button,
the tighter 8/6/4 px corners and the disclaimer chip inside the phone viewport.

As a negative control, the page was also opened with DNS blocked: the three CDN
requests failed (expected network errors) and the page showed its friendly
"3D library could not be loaded" message with no uncaught page error.

### How to reproduce a check

1. Copy `index.html`, `script.js` and `style.css` into a test folder.
2. Open `index.html` in Chrome (or run the CDP harness used during development).
3. For a quick manual pass: start/stop repeatedly, explode/assemble repeatedly,
   click each of the nine component buttons, resize the window down to phone width
   and back, and watch the DevTools console — it stays empty.

## Known limitations

- Telemetry values are illustrative and were chosen for teaching, not matched to a
  real engine cycle deck.
- The page loads Three.js, OrbitControls and the web fonts from public CDNs, so it
  needs an internet connection on first load. Offline, it falls back to system
  fonts, and if Three.js cannot load the viewport shows the friendly fallback
  message instead of the 3D view.
- Pure keyboard users can select parts from the Components list and pan the canvas
  with arrow keys, but orbiting and zooming the 3D view still need a pointing
  device or touch (OrbitControls limitation in r128).
- Software-rendered/headless browsers report low FPS in the badge because the badge
  shows the real frame rate; GPU-backed browsers are smooth.
- On screens shorter than about 700 px (for example small laptops at 1366×768 with
  browser chrome), side panels scroll internally to reach lower controls/gauges.
  Phones and tablets use the stacked, page-scrolling layout instead.
- `Backup-Day0`, `Backup-Day1`, `Backup-PreUpgrade` and `Checkpoint-HalfRendered`
  folders next to the project are historical snapshots and are not needed to run
  the app.

## Possible next steps

These are ideas, not scheduled commitments:

- Add a small guided tour that steps through the engine stages in order.
- Vendor Three.js, OrbitControls and the fonts locally so the page can run fully
  offline instead of depending on public CDNs.
- Make the telemetry model configurable (for example a small table of inputs) so
  learners can compare how spool changes affect each readout.
- Add a screenshot/export button (still without any backend).
- Explore orbit control alternatives for keyboard-only users.

## Development notes

Before describing a feature as complete, confirm it in the working application.
Avoid presenting unmeasured performance numbers or simulated readings as verified
engineering results. Keep the README controls table in sync with `index.html`
when buttons, labels or shortcuts change.
