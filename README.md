# Aeroengine Explorer

An interactive, browser-based 3D learning model of a high-bypass turbofan engine.
Start the engine and watch the spools spin up, explode the model into its sections,
inspect individual parts, and follow simulated airflow from the intake to the exhaust.

Built with plain HTML, CSS and JavaScript plus [Three.js r128](https://threejs.org/)
(loaded from a CDN). There is no build step, no framework and nothing to install.

## How to run it

**Option 1 — open the file directly.** Double-click `index.html` (or drag it into a
modern browser). Keep `index.html`, `style.css` and `script.js` in the same folder.

**Option 2 — local static server.** Use this if your browser restricts anything when
the page is opened from `file://`. From this folder, run one of:

```
python -m http.server 8000
```

```
npx serve .
```

Then open <http://localhost:8000/> (or whichever port your tool prints).

**Requirements**

- A modern browser with WebGL enabled (Chrome, Edge, Firefox or Safari).
- An internet connection the first time you load the page: Three.js and OrbitControls
  come from public CDNs and the fonts come from Google Fonts. Offline, the page
  falls back to system fonts, and if Three.js cannot load it shows a friendly
  message in the viewport instead of the engine.
- If WebGL cannot start, the viewport shows a short friendly message instead of the
  engine.

## Controls

| What you want to do | Mouse / touch | Keyboard |
| --- | --- | --- |
| Orbit around the engine | Drag with the left mouse button, or drag with one finger | — (use the mouse or touch for orbiting) |
| Zoom in / out | Mouse wheel, or pinch with two fingers | — |
| Pan the view | Right-button drag, or drag with two fingers | Focus the 3D viewport (Tab to the canvas), then press the arrow keys |
| Identify a part | Hover over it to see its name | — |
| Inspect a part | Click or tap the part, or pick it from the **Components** list | Tab to a component button, press Enter or Space |
| Clear the selection | Click or tap empty space in the viewport, or press Esc | Esc |
| Start the engine | **Start** button | Tab to **Start**, press Enter or Space |
| Stop the engine | **Stop** button | Tab to **Stop**, press Enter or Space |
| Explode / assemble the engine | **Explode view** button (changes to **Assemble engine**) | Tab to the button, press Enter or Space |
| Return to the home view | **Reset view** button | Tab to the button, press Enter or Space |
| Toggle slow auto-rotation | **Auto rotate** button | Tab to the button, press Enter or Space |
| Skip straight to the 3D view | — | Press Tab once and activate the **Skip to 3D viewport** link |

Touch, mouse and keyboard all drive the same buttons, so every action that changes
engine state is available without a mouse. When the focus is on the 3D canvas,
OrbitControls also accepts the arrow keys for panning.

## What you can explore

- **Procedural turbofan model** — a 22-blade fan, 3-stage low-pressure compressor,
  5-stage high-pressure compressor, annular combustor with simplified flame rings,
  2-stage high-pressure turbine, 4-stage low-pressure turbine, N1/N2 shafts, exhaust
  nozzle and a cutaway nacelle. Every mesh is generated in code; there are no model
  files to download. The cutaway opening faces the default camera so the core is
  visible from the first load.
- **Engine run** — **Start** spools the engine up over about 2.6 seconds and **Stop**
  spools it down over about 2.2 seconds. Fan speed (RPM), T5 temperature, airflow,
  fuel flow, thrust and efficiency follow the spool position. Rotors are tied to
  RPM: the N2 spool (HPC and HPT) turns faster than the N1 spool (fan, LPC, LPT),
  and the engine keeps a very slow idle spin while it is off.
- **Combustion glow and airflow** — the combustor glow and flame flicker rise and
  fall with RPM. 900 airflow particles travel from the intake, through the core and
  out of the exhaust; their speed follows RPM and they are almost invisible when the
  engine is stopped.
- **Staged exploded view** — **Explode view** separates the engine in stages (fan,
  then compressors, combustor and turbines) over about 2.6 seconds with eased
  motion, while the camera pulls back to keep everything in frame. Auto-rotation and
  rotor spin pause while the engine is exploded. **Assemble engine** plays the
  sequence in reverse and restores the parts to their exact original positions.
- **Component inspection** — clicking a part in the 3D view or a button in the
  Components list flies the camera to that section, fills the Component panel with
  a short description, highlights the selected part and dims the others.
- **Telemetry and performance** — the left panel shows engine status
  (STANDBY / RUNNING) and live readouts; the right panel shows thrust and
  efficiency gauges. Small FPS and mesh-count badges sit in the viewport corners on
  larger screens.

## Accessibility

- Semantic landmarks and headings; every control is a real `<button>` with a
  visible text label and `aria-pressed` where it is a toggle.
- A skip link jumps straight to the 3D viewport, and the canvas exposes a
  descriptive `aria-label` plus `aria-describedby` instructions.
- A clear high-contrast focus ring is shown for keyboard focus, and every button
  target is at least 44 × 44 px (48 px on small phones).
- Status, component details and explode-stage messages are polite live regions, so
  screen-reader users hear changes without the page interrupting them.
- `prefers-reduced-motion` is respected: camera flights, the explode/assemble
  animation and CSS transitions become nearly instant, idle spin and flame flicker
  are switched off or reduced, and auto-rotate defaults to off (it can still be
  turned on explicitly).
- Body text, secondary text and tooltips meet WCAG AA contrast on their
  backgrounds.

## Responsive layout

- **Wide desktop (above 1024 px):** three columns — controls on the left, the 3D
  viewport in the centre, reference details on the right. On typical laptop heights
  the panel spacing tightens so controls, all component buttons and both gauges are
  visible without scrolling.
- **Tablet and phone (1024 px and below):** everything stacks into one column in a
  natural order — title, 3D viewport, engine status and telemetry, controls,
  component details, then reference and performance panels. The page scrolls
  vertically and never horizontally.
- **Narrow screens:** the FPS/mesh badges and the viewport hint bar are hidden to
  keep the 3D view uncluttered, while the illustrative-values disclaimer chip stays
  visible at every width. The canvas also widens its field of view on tall narrow
  screens so the engine never gets cropped at the sides.

## Illustrative values — disclaimer

This is an educational visualisation, not a certified engineering tool.

- The engine geometry is a simplified, stylised model built for clarity, not a
  reproduction of any real powerplant.
- RPM, T5, airflow, fuel flow, thrust and efficiency are illustrative numbers chosen
  for learning. They are not validated performance data, operating guidance or a
  real engine simulation.
- The combustor glow rings are a visual simplification, not a literal flame shape.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, controls, telemetry cards and accessible labels |
| `style.css` | Matte hardware theme, layout, responsive breakpoints, focus and reduced-motion styles |
| `script.js` | Three.js scene, procedural engine, simulation, interaction and UI updates (organised into 17 commented sections) |
| `README.md` | This guide |
| `PART1_SUMMARY.md` | Development notes: architecture, verification and next steps |
| `SKILLS.md` | Human-made visual, code and interaction rules followed by this build (anti-slop visual manifesto, layout, craftsmanship, accessibility) |

## Technology and credits

- [Three.js](https://threejs.org/) r128 and the matching `OrbitControls.js` helper
  (MIT licence), loaded from cdnjs and jsDelivr.
- [Inter](https://fonts.google.com/specimen/Inter) and
  [IBM Plex Mono](https://fonts.google.com/specimen/IBM+Plex+Mono) via Google Fonts
  (SIL Open Font License).
- Pure CSS, HTML and vanilla JavaScript — no images, no bundled 3D assets, no
  build tools.

## Project status

An independent educational project. It is not affiliated with Boeing or any other
aerospace manufacturer, and it is not intended for engineering, training or
operational use.

## Good to know

- The page loads Three.js, OrbitControls and the web fonts from public CDNs, so it
  needs an internet connection on first load. If those scripts cannot load, the
  viewport shows a short friendly message instead of the engine.
- The FPS badge measures the real frame rate of the machine drawing the scene.
  Software-rendered or headless browsers will show low numbers; a normal GPU-backed
  browser runs smoothly.
- Keyboard users can orbit, zoom and pan with the mouse/touch, pan the canvas with
  the arrow keys, and select every engine part from the Components list.
