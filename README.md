# Aeroengine Explorer

Interactive browser-based 3D learning model of a high-bypass turbofan engine.

![Aeroengine Explorer](./assets/preview.png)

Save your working screenshot as `assets/preview.png` in the project folder.

## Features

| Feature | What it does |
| --- | --- |
| 3D Turbofan Model | Procedural high-bypass turbofan with a 22-blade fan, 3-stage LPC, 5-stage HPC, annular combustor, 2-stage HPT, 4-stage LPT, shafts, exhaust nozzle and cutaway nacelle |
| Engine Run | Start and Stop spool the engine up and down; rotors, combustor glow and 900 airflow particles follow the simulated RPM |
| Exploded View | Separates the engine in four eased stages (fan, compressors, combustor, turbines) and reassembles parts to their original positions |
| Component Inspection | Click a part or component button to fly the camera in, highlight that section and read its description |
| Responsive | Three-column desktop layout with internal panel scrolling; stacks into one column on tablets and phones without horizontal scroll |
| Accessible | Semantic landmarks, keyboard-operable controls, visible focus rings, ARIA live regions and `prefers-reduced-motion` support |

## How to Run

Open `index.html` directly in a modern browser with WebGL enabled (Chrome, Edge, Firefox or Safari).

If your browser restricts local files, serve the folder instead:

```powershell
python -m http.server 8000
```

Then open <http://localhost:8000/>. Three.js r128, OrbitControls and the web fonts load from public CDNs, so an internet connection is needed on first load.

## Controls

| Action | Mouse / Touch | Keyboard |
| --- | --- | --- |
| Start | Click **Start** | Tab to **Start**, press Enter or Space |
| Stop | Click **Stop** | Tab to **Stop**, press Enter or Space |
| Explode/Assemble | Click **Explode view** / **Assemble engine** | Tab to the button, press Enter or Space |
| Inspect part | Click a part in the 3D view, or pick it from the Components list | Tab to a component button, press Enter or Space |
| Clear selection | Click empty space in the viewport, or press Esc | Press Esc |
| Orbit / Zoom / Pan | Drag to orbit, scroll or pinch to zoom, right-drag or two-finger drag to pan | Tab to the 3D viewport, then use the arrow keys to pan (orbit and zoom need mouse or touch) |

## Project Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, controls, telemetry cards and accessible labels |
| `style.css` | Matte hardware theme, layout, responsive breakpoints, focus and reduced-motion styles |
| `script.js` | Three.js scene, procedural engine, simulation, interaction and UI updates |
| `README.md` | This guide |
| `PART1_SUMMARY.md` | Development notes, architecture and verification log |
| `SKILLS.md` | Visual, code and interaction rules followed by the project |
| `assets/preview.png` | Working screenshot for this README (placeholder path until added) |

## Disclaimer

This is an educational visualization, not a certified engineering tool and not certified engineering data. The engine geometry is simplified, and all readings (RPM, T5, airflow, fuel flow, thrust and efficiency) are illustrative values chosen for learning, not real engine data or operating guidance.
