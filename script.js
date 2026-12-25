'use strict';

/* ============================================================
   AEROENGINE EXPLORER — APPLICATION SCRIPT
   Plain JavaScript + Three.js r128 (no build step, no modules)

   HOW THIS FILE IS ORGANISED
   1.  Configuration ............ tunable numbers in one place
   2.  Static text data ......... component descriptions
   3.  Runtime state & handles .. what the app is doing right now
   4.  Small math helpers ....... clamp, easing
   5.  Startup (init) ........... wires everything together
   6.  Scene, renderer, camera .. Three.js foundation
   7.  Studio lighting & env map. soft reflections for metal
   8.  Engine model helpers ..... lathe casings, twisted blades
   9.  Engine components ........ fan, compressors, combustor,
                                  turbines, shaft, nacelle, exhaust
   10. Airflow particles ........ animated intake → exhaust stream
   11. Controls & camera ........ orbit, zoom, pan, camera flights
   12. Selection & emphasis ..... raycasting, tooltip, dim/highlight
   13. Exploded view ............ staged separation of sections
   14. UI updates ............... telemetry, gauges, FPS, status
   15. Simulation loop .......... the per-frame update
   16. Event wiring ............. buttons, tags, pointer, keyboard
   17. Bootstrap ................ start everything on page load

   Units: the engine is about 29 "world units" long. Its axis runs
   along Z — the intake is at negative Z and the exhaust at positive Z.
   ============================================================ */


/* ============================================================
   1. CONFIGURATION
   ============================================================ */

const CONFIG = {
    engine: {
        maxRpm: 30000,             // illustrative maximum fan speed
        maxTemperature: 1400,      // °C, labelled T5 (illustrative)
        maxAirflow: 500,           // kg/s (illustrative)
        maxFuelFlow: 1000,         // kg/h (illustrative)
        spoolUpSeconds: 2.6,       // time from 0 to 100 % after Start
        spoolDownSeconds: 2.2,     // time from 100 % back to 0 after Stop
    },
    camera: {
        fov: 38,
        // At viewport aspect ratios narrower than this, the vertical FOV is
        // widened so the horizontal framing (and the engine) never gets clipped.
        referenceAspect: 0.92,
        maxAdaptiveFov: 58,
        near: 0.1,
        far: 600,
        // Default 3/4 view, looking into the cutaway side (upper-left-front)
        home: {
            position: [-23.3, 12.9, -38.8],
            target: [1.7, -1.9, -1.0],
        },
        // Wider framing used while the engine is exploded
        exploded: {
            position: [-31.9, 17.3, -52.8],
            target: [2.8, -3.2, -1.6],
        },
        flightSeconds: 0.75,
    },
    explosion: {
        seconds: 2.6,              // full staged separation time
        reducedMotionSeconds: 0.3, // quick change when reduced motion is on
    },
    idleSpinFactor: 0.05,      // very slow spool rotation while the engine is off
    particles: {
        count: 900,
    },
    // Cutaway window: the LatheGeometry sweep runs 280° → 540°, which
    // leaves the sector 180°–280° open — the upper-left quadrant as
    // seen from the default camera. Casings use this same opening.
    cutaway: {
        phiStartDegrees: 280,
        phiLengthDegrees: 260,
    },
    // Colour-coded accent for every section (used for tag dots and the
    // subtle selection glow in the 3D view). The engine itself stays
    // mostly neutral metal so it reads as a real machine.
    palette: {
        fan: '#9fc4ea',
        lpc: '#4fb39a',
        hpc: '#d2a24c',
        combustor: '#d9703f',
        hpt: '#cf5b45',
        lpt: '#b15c8d',
        nozzle: '#8993c4',
        shaft: '#8b94a0',
        nacelle: '#cfd5dc',
    },
    // Floor shadow-catcher height (nacelle bottom sits at y = -6.3).
    groundY: -6.6,
};

// Shaft speed of each rotating part, in revolutions per second when
// RPM is 100 %. Slowed down massively so the eye can follow the spin.
const ROTOR_SPIN_RATES = {
    fan: 0.85,   // N1 spool
    lpc: 1.40,   // N1 spool
    hpc: 2.30,   // N2 spool (spins faster)
    hpt: 2.30,   // N2 spool
    lpt: 1.40,   // N1 spool
};

const PLACEHOLDER_INFO_HTML =
    '<p class="info-placeholder">Click a part of the engine, or pick one from the component list, to learn what it does.</p>';


/* ============================================================
   2. STATIC TEXT DATA — COMPONENT DESCRIPTIONS
   ============================================================ */

const COMPONENT_INFO = {
    fan: {
        category: 'Cold section · N1 spool',
        name: 'Fan',
        description: '22 wide-chord blades pull a large volume of air into the engine. About nine parts in ten flow through the outer bypass duct and produce most of the thrust; the rest enters the core. The fan is turned by the low-pressure turbine at the rear through the N1 spool.',
    },
    lpc: {
        category: 'Cold section · N1 spool',
        name: 'Low-Pressure Compressor',
        description: 'Also called the booster. Three rotor stages raise the pressure of the core airflow before it reaches the high-pressure compressor. It turns with the fan on the N1 spool.',
    },
    hpc: {
        category: 'Core section · N2 spool',
        name: 'High-Pressure Compressor',
        description: 'Five stacked rotor stages squeeze the core air to many times its inlet pressure. The blades get shorter towards the rear because the air becomes denser as it is compressed. It is driven by the high-pressure turbine on the N2 spool.',
    },
    combustor: {
        category: 'Hot section · core',
        name: 'Combustor',
        description: 'Fuel is sprayed into the pressurised core air and burns continuously. The flame raises the temperature and energy of the gas dramatically — watch the glow grow as RPM rises. The glowing rings are a simplified visualisation, not a literal flame shape.',
    },
    hpt: {
        category: 'Hot section · N2 spool',
        name: 'High-Pressure Turbine',
        description: 'The first turbine stages sit directly behind the combustor and see the hottest gas. They extract just enough energy to drive the high-pressure compressor through the inner shaft.',
    },
    lpt: {
        category: 'Hot section · N1 spool',
        name: 'Low-Pressure Turbine',
        description: 'Four larger turbine stages extract the remaining energy from the exhaust gas and use it to turn the fan and booster through the long N1 shaft. The gas leaves with lower pressure but still enough momentum to produce jet thrust at the nozzle.',
    },
    nozzle: {
        category: 'Exhaust',
        name: 'Exhaust Nozzle',
        description: 'The converging core nozzle and its centre plug accelerate the hot core exhaust rearwards. The bypass air leaves separately around the core cowl and mixes with the core stream behind the engine.',
    },
    shaft: {
        category: 'Rotating structure',
        name: 'Core Shaft',
        description: 'The shaft links the turbines at the rear to the compressors and fan at the front. Real two-spool engines use two concentric shafts — an inner N2 shaft (HPC ↔ HPT) and an outer N1 shaft (fan/LPC ↔ LPT) — simplified here as one visible shaft.',
    },
    nacelle: {
        category: 'Outer structure',
        name: 'Nacelle',
        description: 'The aerodynamic outer casing around the engine. Its rounded inlet lip guides smooth airflow into the fan, and the inner wall forms the bypass duct. This model is cut away on one side so you can see inside.',
    },
};

// Which sections separate together, in order, while exploding. The
// message shown in the viewport overlay is chosen from these stages.
const EXPLOSION_STAGES = [
    { message: 'Separating fan…', keys: ['fan'] },
    { message: 'Separating compressors…', keys: ['lpc', 'hpc'] },
    { message: 'Separating combustor…', keys: ['combustor'] },
    { message: 'Separating turbines & nozzle…', keys: ['hpt', 'lpt', 'nozzle'] },
];

// Airflow particle lanes. "core" particles travel through the engine
// core to the exhaust; "bypass" particles travel around it in the duct.
const PARTICLE_LANES = {
    bypass: { endZ: 3.6, minRadius: 3.15, maxRadius: 4.9, speed: 5.4, swirl: 0.22 },
    core: { endZ: 16.2, minRadius: 0.62, maxRadius: 2.25, speed: 6.4, swirl: 0.95 },
};


/* ============================================================
   3. RUNTIME STATE & HANDLES
   ============================================================ */

// Live simulation + UI state
const state = {
    running: false,               // Start pressed and not yet stopped
    selectedComponent: null,      // name of the inspected component, or null
    hoveredComponent: null,       // component currently under the pointer
    autoRotate: false,            // Auto rotate button state
    prefersReducedMotion: false,  // mirrors the CSS media query
    explodedTarget: false,        // true while Explode/Assemble is active
    explosionTimeline: 0,         // 0 = assembled … 1 = fully exploded
    lastAssembleStage: '',        // last stage message shown to the user
    flamePhase: 0,
    elapsed: 0,
    lastFrameTime: null,
    uiAccumulator: 0,
};

// Illustrative live engine values (all derived from RPM every frame)
const engineValues = {
    spool: 0,        // linear progress 0..1, eased into RPM below
    rpm: 0,
    temperature: 0,
    airflow: 0,
    fuelFlow: 0,
};

// Build information measured at start-up
const PERF = {
    meshCount: 0,
    frames: 0,
    elapsed: 0,
    fps: 0,
};

// Three.js objects (created in init after we know THREE loaded)
let scene = null;
let camera = null;
let renderer = null;
let controls = null;
let engineGroup = null;
let particleSystem = null;
let flameLight = null;
let raycaster = null;
let pointer = null;               // THREE.Vector2, normalised device coords
let dimColor = null;              // colour that non-selected parts fade towards

// Camera flight (smooth move of camera position + orbit target)
let cameraFlight = null;

// Cached DOM references, filled by cacheDomReferences()
const dom = {};

// Component registry. Each entry looks like:
// {
//   group,                 // THREE.Group that moves when exploded
//   rotor,                 // optional spinning sub-group
//   explode: { offset: Vector3, start: 0..1, end: 0..1 },
//   materials,             // unique standard materials (for highlight/dim)
//   accent,                // THREE.Color used for subtle selection glow
//   basePosition,          // where the group sits when assembled
// }
const COMPONENT_REFS = {};

// Flat list of every mesh the raycaster may hit
const pickableMeshes = [];

// Pointer bookkeeping for hover + click vs drag detection
const pointerState = {
    inside: false,
    needsRaycast: false,
    clientX: 0,
    clientY: 0,
    downX: 0,
    downY: 0,
    downActive: false,
    dragged: false,
};

// Shared cutaway settings for all casings
const CUTAWAY_OPTIONS = {
    phiStartDegrees: CONFIG.cutaway.phiStartDegrees,
    phiLengthDegrees: CONFIG.cutaway.phiLengthDegrees,
};


/* ============================================================
   4. SMALL MATH HELPERS
   ============================================================ */

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

/** 0..1 eased with an "ease-in-out cubic" curve. */
function easeInOutCubic(t) {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** 0..1 eased with a gentle "smoothstep" curve (starts & ends softly). */
function smoothStep(t) {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
}

/** Current fraction of maximum RPM, always kept inside 0..1. */
function getSpeedFactor() {
    return clamp(engineValues.rpm / CONFIG.engine.maxRpm, 0, 1);
}

/** True while the engine sections are separated or moving apart/together. */
function isExplosionEngaged() {
    return state.explodedTarget || state.explosionTimeline > 0.001;
}

/** Tiny helper so we only touch the DOM when text actually changes. */
function setTextIfChanged(element, text) {
    if (element && element.textContent !== text) {
        element.textContent = text;
    }
}


/* ============================================================
   5. STARTUP — wires every subsystem together
   ============================================================ */

function init() {
    // The 3D view needs the Three.js library and a WebGL context.
    if (typeof THREE === 'undefined' || typeof THREE.OrbitControls === 'undefined') {
        showFallbackMessage(
            'The 3D library could not be loaded',
            'Aeroengine Explorer loads Three.js from a CDN. Check your internet connection and reload the page.'
        );
        return;
    }

    cacheDomReferences();

    try {
        setupRenderer();
    } catch (error) {
        showFallbackMessage(
            'WebGL is not available',
            'This browser or device could not start a WebGL context. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration turned on.'
        );
        return;
    }

    setupScene();
    createStudioEnvironment();
    setupCamera();
    setupLights();
    setupControls();
    setupEngine();
    setupEventListeners();
    setupReducedMotionPreference();

    pointer = new THREE.Vector2();
    raycaster = new THREE.Raycaster();
    dimColor = new THREE.Color(0x151b24);

    // Draw the first state before the loop starts
    resizeRendererToViewport();
    updateOverlayCounters();
    updateExplosionButton();
    updateStatusDisplay();
    updateTelemetryDisplay();
    applyMaterialEmphasis();

    requestAnimationFrame(animateFrame);
}

/** Friendly in-page message used when 3D cannot start at all. */
function showFallbackMessage(title, detail) {
    const container = document.getElementById('canvas-container');
    if (!container) return;
    const box = document.createElement('div');
    box.className = 'fallback-message';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const paragraph = document.createElement('p');
    paragraph.textContent = detail;
    box.appendChild(heading);
    box.appendChild(paragraph);
    container.appendChild(box);
}

/** Look up every DOM element the script talks to, once. */
function cacheDomReferences() {
    dom.statusLight = document.getElementById('statusLight');
    dom.statusText = document.getElementById('statusText');
    dom.rpmValue = document.getElementById('rpmValue');
    dom.tempValue = document.getElementById('tempValue');
    dom.airflowValue = document.getElementById('airflowValue');
    dom.fuelValue = document.getElementById('fuelValue');
    dom.rpmFill = document.getElementById('rpmFill');
    dom.tempFill = document.getElementById('tempFill');
    dom.airflowFill = document.getElementById('airflowFill');
    dom.fuelFill = document.getElementById('fuelFill');
    dom.startBtn = document.getElementById('startBtn');
    dom.stopBtn = document.getElementById('stopBtn');
    dom.explodedViewBtn = document.getElementById('explodedViewBtn');
    dom.explodedBtnText = document.getElementById('explodedBtnText');
    dom.resetCameraBtn = document.getElementById('resetCameraBtn');
    dom.autoRotateBtn = document.getElementById('autoRotateBtn');
    dom.componentInfo = document.getElementById('componentInfo');
    dom.fpsCounter = document.getElementById('fpsCounter');
    dom.meshCounter = document.getElementById('meshCounter');
    dom.stageIndicator = document.getElementById('stageIndicator');
    dom.canvasContainer = document.getElementById('canvas-container');
    dom.thrustValue = document.querySelector('#thrustGauge .gauge-value');
    dom.thrustFill = document.querySelector('#thrustGauge .gauge-fill');
    dom.efficiencyValue = document.querySelector('#efficiencyGauge .gauge-value');
    dom.efficiencyFill = document.querySelector('#efficiencyGauge .gauge-fill');
    dom.componentTags = Array.from(document.querySelectorAll('.component-tag'));
}


/* ============================================================
   6. SCENE, RENDERER, CAMERA
   ============================================================ */

function setupScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1118);
    // Fog only affects the far floor, never the engine itself
    scene.fog = new THREE.Fog(0x0c1118, 62, 175);
}

function setupRenderer() {
    renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.outputEncoding = THREE.sRGBEncoding;

    dom.canvasContainer.appendChild(renderer.domElement);

    // Make the canvas reachable by keyboard and describable by screen readers
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label',
        'Interactive 3D model of a high-bypass turbofan jet engine with a cutaway nacelle. ' +
        'Drag to orbit, scroll to zoom, right-drag to pan, click a part to inspect it.');
    canvas.setAttribute('aria-describedby', 'viewportHint');
}

/** Keep the canvas pixel-perfect with its container at any window size. */
function resizeRendererToViewport() {
    if (!renderer || !camera) return;
    const container = dom.canvasContainer;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    // updateStyle = false: CSS keeps the canvas at 100% × 100% of the container
    renderer.setSize(width, height, false);
    camera.aspect = width / height;

    // On tall, narrow viewports (e.g. a slim desktop centre column or a phone
    // in portrait) widen the vertical field of view just enough to keep the
    // same horizontal framing as the reference aspect. That stops the engine
    // from being cropped at the sides while keeping it centred.
    const cfg = CONFIG.camera;
    let fov = cfg.fov;
    if (camera.aspect < cfg.referenceAspect) {
        const halfTan = Math.tan((cfg.fov * Math.PI) / 360) * (cfg.referenceAspect / camera.aspect);
        fov = (Math.atan(halfTan) * 360) / Math.PI;
    }
    camera.fov = Math.min(fov, cfg.maxAdaptiveFov);
    camera.updateProjectionMatrix();
}

function setupCamera() {
    camera = new THREE.PerspectiveCamera(
        CONFIG.camera.fov,
        dom.canvasContainer.clientWidth / Math.max(1, dom.canvasContainer.clientHeight),
        CONFIG.camera.near,
        CONFIG.camera.far
    );
    camera.position.fromArray(CONFIG.camera.home.position);
    camera.lookAt(new THREE.Vector3().fromArray(CONFIG.camera.home.target));
}


/* ============================================================
   7. STUDIO LIGHTING & ENVIRONMENT MAP
   ============================================================ */

function setupLights() {
    // Soft sky/ground fill so shadowed metal never goes pure black
    const hemisphere = new THREE.HemisphereLight(0xbcd2f0, 0x14181e, 0.32);
    scene.add(hemisphere);

    // Key light: warm-white, upper-left-front, the only shadow caster
    const keyLight = new THREE.DirectionalLight(0xfff1de, 1.3);
    keyLight.position.set(-20, 26, -16);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 130;
    keyLight.shadow.camera.left = -36;
    keyLight.shadow.camera.right = 36;
    keyLight.shadow.camera.top = 30;
    keyLight.shadow.camera.bottom = -30;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);
    scene.add(keyLight.target); // target defaults to (0, 0, 0)

    // Cool fill from the opposite side
    const fillLight = new THREE.DirectionalLight(0x9fbbe0, 0.26);
    fillLight.position.set(22, 9, -10);
    scene.add(fillLight);

    // Rim light from behind to outline the engine silhouette
    const rimLight = new THREE.DirectionalLight(0xdfe9ff, 0.48);
    rimLight.position.set(4, 15, 28);
    scene.add(rimLight);

    // Very dim bounce from below (floor reflection)
    const bounceLight = new THREE.DirectionalLight(0x3c4c60, 0.15);
    bounceLight.position.set(0, -12, -6);
    scene.add(bounceLight);
}

/**
 * Build a tiny procedural "photo studio" and bake it into an environment
 * map with PMREMGenerator. Standard materials pick it up automatically
 * through scene.environment, which is what makes the metal look like
 * metal instead of flat grey plastic. No image files are needed.
 */
function createStudioEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();

    // Enclosing room box (we see its inside faces)
    const room = new THREE.Mesh(
        new THREE.BoxGeometry(44, 26, 70),
        new THREE.MeshBasicMaterial({ color: 0x121821, side: THREE.BackSide })
    );
    envScene.add(room);

    // Helper: a glowing rectangle. Values above 1 make the panel bright.
    function addPanel(red, green, blue, width, height, x, y, z, rotationX, rotationY) {
        const material = new THREE.MeshBasicMaterial();
        material.color.setRGB(red, green, blue);
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
        panel.position.set(x, y, z);
        panel.rotation.set(rotationX, rotationY, 0);
        envScene.add(panel);
    }

    // Big ceiling softbox
    addPanel(2.5, 2.6, 2.8, 18, 34, 0, 12.8, 0, Math.PI / 2, 0);
    // Cool panel on the camera-left side
    addPanel(0.75, 1.05, 1.65, 34, 14, -21.8, 2, -4, 0, Math.PI / 2);
    // Warm panel on the right (subtle warm reflections in the metal)
    addPanel(1.25, 0.8, 0.45, 16, 10, 21.8, 0, 6, 0, -Math.PI / 2);
    // Narrow bright strip at the back for long highlights
    addPanel(0.8, 1.0, 1.35, 20, 4, 0, 8, -34.8, 0, 0);
    // Dark floor
    addPanel(0.05, 0.075, 0.11, 44, 70, 0, -12.8, 0, -Math.PI / 2, 0);

    const envTarget = pmrem.fromScene(envScene, 0.035);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // The temporary studio scene is no longer needed
    envScene.traverse(function (object) {
        if (object.isMesh) {
            object.geometry.dispose();
            object.material.dispose();
        }
    });
}


/* ============================================================
   8. ENGINE MODEL HELPERS
   ============================================================ */

/** Shorthand for the metallic look used across the engine. */
function createMetal(color, metalness, roughness, extra) {
    const settings = {
        color: color,
        metalness: metalness,
        roughness: roughness,
        envMapIntensity: 0.62,
    };
    if (extra) Object.assign(settings, extra);
    return new THREE.MeshStandardMaterial(settings);
}

/**
 * Build a surface of revolution and stand it up along the engine axis (Z).
 * `profile` is a list of [radius, z] pairs, front (-Z) to back (+Z).
 * LatheGeometry revolves around Y, so the mesh is rotated +90° about X,
 * which maps its local Y axis onto world Z.
 */
function createLatheMesh(profile, material, options) {
    const settings = options || {};
    const points = profile.map(function (entry) {
        return new THREE.Vector2(entry[0], entry[1]);
    });
    const phiStart = THREE.MathUtils.degToRad(
        settings.phiStartDegrees !== undefined ? settings.phiStartDegrees : 0
    );
    const phiLength = THREE.MathUtils.degToRad(
        settings.phiLengthDegrees !== undefined ? settings.phiLengthDegrees : 360
    );
    const geometry = new THREE.LatheGeometry(points, settings.segments || 72, phiStart, phiLength);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

/** Lathe with the shared cutaway window (used for nacelle, casings, nozzle). */
function createCutawayLathe(profile, material) {
    return createLatheMesh(profile, material, CUTAWAY_OPTIONS);
}

/** A polished torus ring around the engine axis (flanges, accent bands). */
function createTorusRing(radius, tube, material, z) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 72), material);
    ring.position.z = z;
    ring.castShadow = true;
    ring.receiveShadow = true;
    return ring;
}

/**
 * Create one twisted, tapered blade as a reusable BufferGeometry.
 * The blade starts at y = hubRadius (root) and grows along +Y to the tip.
 * Every vertex is twisted around the radial (Y) axis by an amount that
 * grows from root to tip, and swept slightly along the engine axis — the
 * same idea as a real fan or turbine blade, just in a few lines of maths.
 */
function createBladeGeometry(options) {
    const radialSegments = options.radialSegments || 6;
    // BoxGeometry(width=chord, height=length, depth=thickness)
    const geometry = new THREE.BoxGeometry(1, 1, 1, 1, radialSegments, 1);
    geometry.translate(0, 0.5, 0); // y now runs from 0 (root) to 1 (tip)

    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
        const t = position.getY(i); // 0 at root … 1 at tip
        const chord = THREE.MathUtils.lerp(options.rootChord, options.tipChord, t);
        const x = position.getX(i) * chord;
        const z = position.getZ(i) * options.thickness;

        // Twist around the radial axis, more towards the tip
        const angle = options.twist * t;
        const cosAngle = Math.cos(angle);
        const sinAngle = Math.sin(angle);
        const twistedX = x * cosAngle - z * sinAngle;
        const twistedZ = x * sinAngle + z * cosAngle;

        // Move the vertex to its radial position and add tip sweep
        position.setXYZ(
            i,
            twistedX,
            t * options.length + options.hubRadius,
            twistedZ + options.sweep * t * t
        );
    }

    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
}

/**
 * A full ring of identical blades around the engine axis, drawn as one
 * InstancedMesh (one draw call instead of 20+). Placed at options.z and
 * spun by putting it inside a rotor group.
 */
function createBladeRow(options) {
    const geometry = createBladeGeometry(options);
    const row = new THREE.InstancedMesh(geometry, options.material, options.bladeCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < options.bladeCount; i++) {
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, 0, (i / options.bladeCount) * Math.PI * 2 + (options.angleOffset || 0));
        dummy.updateMatrix();
        row.setMatrixAt(i, dummy.matrix);
    }
    row.instanceMatrix.needsUpdate = true;
    row.castShadow = true;
    row.receiveShadow = true;
    row.position.z = options.z || 0;
    // Instanced bounding volumes ignore the other instances, so keep the
    // small blade rows always on to avoid parts popping out at screen edges.
    row.frustumCulled = false;
    return row;
}

/** Add a rotor drum + blade row to a spinning rotor group. */
function addRotorStage(rotorGroup, settings) {
    const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(settings.hubRadius, settings.hubRadius, settings.drumLength, 28),
        settings.drumMaterial
    );
    drum.rotation.x = Math.PI / 2;
    drum.position.z = settings.z;
    drum.castShadow = true;
    drum.receiveShadow = true;
    rotorGroup.add(drum);

    rotorGroup.add(createBladeRow({
        bladeCount: settings.bladeCount,
        hubRadius: settings.hubRadius,
        length: settings.bladeLength,
        rootChord: settings.rootChord,
        tipChord: settings.tipChord,
        thickness: settings.bladeThickness,
        twist: settings.twist,
        sweep: settings.sweep,
        material: settings.bladeMaterial,
        z: settings.z,
        angleOffset: settings.angleOffset || 0,
    }));
}

/** Add a static ring of guide vanes (stator) with a thin inner shroud. */
function addStatorRow(parentGroup, settings) {
    const shroud = new THREE.Mesh(
        new THREE.CylinderGeometry(settings.hubRadius, settings.hubRadius, 0.16, 28),
        settings.vaneMaterial
    );
    shroud.rotation.x = Math.PI / 2;
    shroud.position.z = settings.z;
    shroud.castShadow = true;
    shroud.receiveShadow = true;
    parentGroup.add(shroud);

    parentGroup.add(createBladeRow({
        bladeCount: settings.bladeCount,
        hubRadius: settings.hubRadius,
        length: settings.bladeLength,
        rootChord: settings.rootChord,
        tipChord: settings.tipChord,
        thickness: settings.bladeThickness,
        twist: -settings.twist,
        sweep: 0,
        material: settings.vaneMaterial,
        z: settings.z,
        angleOffset: 0.1,
    }));
}

/**
 * Register a finished component: collect its standard materials (so the
 * selection code can highlight or dim them later), remember its accent
 * colour and assembled position, and store it in COMPONENT_REFS.
 */
function registerComponent(name, definition) {
    const ref = definition;
    const uniqueMaterials = new Set();

    ref.group.traverse(function (object) {
        if (object.isMesh && object.material && object.material.isMeshStandardMaterial) {
            uniqueMaterials.add(object.material);
        }
    });

    ref.materials = Array.from(uniqueMaterials);
    ref.materials.forEach(function (material) {
        // Remember the original look once (some materials are shared by
        // several meshes inside the same component).
        if (!material.userData.baseState) {
            material.userData.baseState = {
                color: material.color.clone(),
                emissive: material.emissive.clone(),
                emissiveIntensity: material.emissiveIntensity,
            };
        }
    });

    ref.accent = new THREE.Color(CONFIG.palette[name] || '#ffffff');
    ref.basePosition = ref.group.position.clone();
    ref.group.userData.componentName = name; // lets raycasts identify this part
    COMPONENT_REFS[name] = ref;
}


/* ============================================================
   9. ENGINE COMPONENTS
   Layout along Z (front → back):
   fan -11.2 · LPC -9.2..-6.6 · HPC -6.1..-1.2 · combustor -0.5..2.0
   HPT 2.2..4.5 · LPT 4.9..9.9 · nozzle 9.9..15.5 · nacelle -13.5..1.5
   ============================================================ */

/** Build the whole engine and add it to the scene. */
function setupEngine() {
    engineGroup = new THREE.Group();
    engineGroup.name = 'Engine';
    scene.add(engineGroup);

    createNacelle();
    createFan();
    createLowPressureCompressor();
    createHighPressureCompressor();
    createCombustor();
    createHighPressureTurbine();
    createLowPressureTurbine();
    createShaft();
    createExhaustNozzle();
    createAirflowParticles();
    createShadowCatcher();

    // Cache the meshes that the mouse ray may hit, and count scene meshes
    engineGroup.traverse(function (object) {
        if (object.isMesh) pickableMeshes.push(object);
    });
    PERF.meshCount = 0;
    scene.traverse(function (object) {
        if (object.isMesh) PERF.meshCount++;
    });
}

/* ---------- Nacelle (outer cutaway cowl) ---------- */

function createNacelle() {
    const group = new THREE.Group();
    group.name = 'Nacelle';

    const shellMaterial = createMetal(0x9aa3ad, 0.62, 0.43, {
        side: THREE.DoubleSide,
        envMapIntensity: 0.52,
    });

    // Closed cross-section: outer surface front → back, then inner
    // surface back → front, so the cowl has real wall thickness.
    const profile = [
        [6.05, -13.55], [6.30, -12.85], [6.32, -8.00], [6.26, -3.00],
        [6.02, 0.20], [5.40, 1.45],
        [5.12, 1.45], [5.50, -0.40], [5.72, -4.00], [5.76, -11.40],
        [5.72, -12.75], [5.60, -13.30], [5.82, -13.55], [6.05, -13.55],
    ];
    group.add(createCutawayLathe(profile, shellMaterial));

    engineGroup.add(group);
    registerComponent('nacelle', {
        group: group,
        explode: { offset: new THREE.Vector3(0, 0, 0), start: 0, end: 0.01 },
    });
}

/* ---------- Fan (22 wide-chord blades + spinner) ---------- */

function createFan() {
    const group = new THREE.Group();
    group.name = 'Fan';
    const rotor = new THREE.Group();
    rotor.name = 'Fan Rotor';
    group.add(rotor);

    const bladeMaterial = createMetal(0xa9b3be, 0.88, 0.3);
    const spinnerMaterial = createMetal(0x87919e, 0.86, 0.26, { side: THREE.DoubleSide });
    const hubMaterial = createMetal(0x6a7480, 0.82, 0.34);
    const accentMaterial = createMetal(0x6f93b8, 0.65, 0.4, {
        emissive: 0x9fc4ea,
        emissiveIntensity: 0.12,
    });

    // Spinner cone (lathe, full circle). First radius 0 closes the tip.
    const spinnerProfile = [
        [0.00, -13.40], [0.24, -13.08], [0.62, -12.60],
        [1.02, -12.02], [1.30, -11.55], [1.34, -11.28],
    ];
    rotor.add(createLatheMesh(spinnerProfile, spinnerMaterial, { segments: 48 }));

    // Fan hub / disk
    const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(1.33, 1.33, 0.62, 40),
        hubMaterial
    );
    hub.rotation.x = Math.PI / 2;
    hub.position.z = -11.22;
    hub.castShadow = true;
    hub.receiveShadow = true;
    rotor.add(hub);

    // Colour-coded accent band behind the spinner
    rotor.add(createTorusRing(1.36, 0.05, accentMaterial, -11.52));

    // 22 twisted fan blades — root radius 1.3, tip radius ≈ 4.95
    rotor.add(createBladeRow({
        bladeCount: 22,
        hubRadius: 1.30,
        length: 3.65,
        rootChord: 1.20,
        tipChord: 1.95,
        thickness: 0.085,
        twist: 1.05,
        sweep: 0.6,
        material: bladeMaterial,
        z: -11.20,
    }));

    engineGroup.add(group);
    registerComponent('fan', {
        group: group,
        rotor: rotor,
        explode: { offset: new THREE.Vector3(0, 0, -7.8), start: 0.00, end: 0.30 },
    });
}

/* ---------- Low-Pressure Compressor (3 stages, N1 spool) ---------- */

function createLowPressureCompressor() {
    const group = new THREE.Group();
    group.name = 'Low-Pressure Compressor';
    const rotor = new THREE.Group();
    rotor.name = 'LPC Rotor';
    group.add(rotor);

    const bladeMaterial = createMetal(0xa3adb8, 0.86, 0.34);
    const drumMaterial = createMetal(0x2f6a63, 0.72, 0.42, {
        emissive: 0x4fb39a,
        emissiveIntensity: 0.07,
    });
    const casingMaterial = createMetal(0x7a8490, 0.62, 0.5, { side: THREE.DoubleSide });
    const vaneMaterial = createMetal(0x5c6672, 0.72, 0.5);
    const accentMaterial = createMetal(0x3d8a80, 0.6, 0.42, {
        emissive: 0x4fb39a,
        emissiveIntensity: 0.16,
    });

    // Cutaway casing shell (thin wall: outer surface, then inner surface)
    const casingProfile = [
        [2.80, -9.75], [2.68, -6.55], [2.42, -6.55], [2.54, -9.75], [2.80, -9.75],
    ];
    group.add(createCutawayLathe(casingProfile, casingMaterial));
    group.add(createTorusRing(2.71, 0.055, accentMaterial, -6.60));

    // Three rotor stages
    const stagePositions = [-9.15, -8.15, -7.15];
    const drumRadii = [0.86, 0.83, 0.80];
    const bladeLengths = [1.44, 1.36, 1.28];
    for (let i = 0; i < stagePositions.length; i++) {
        addRotorStage(rotor, {
            z: stagePositions[i],
            hubRadius: drumRadii[i],
            drumLength: 0.56,
            drumMaterial: drumMaterial,
            bladeMaterial: bladeMaterial,
            bladeCount: 16,
            bladeLength: bladeLengths[i],
            rootChord: 0.60,
            tipChord: 0.50,
            bladeThickness: 0.055,
            twist: 0.72,
            sweep: 0.10,
        });
    }

    // Static stator rows between the stages
    const statorPositions = [-8.66, -7.66, -6.86];
    for (let i = 0; i < statorPositions.length; i++) {
        addStatorRow(group, {
            z: statorPositions[i],
            hubRadius: 0.90,
            bladeLength: 1.36 - i * 0.05,
            bladeCount: 18,
            rootChord: 0.50,
            tipChord: 0.46,
            bladeThickness: 0.045,
            twist: 0.5,
            vaneMaterial: vaneMaterial,
        });
    }

    engineGroup.add(group);
    registerComponent('lpc', {
        group: group,
        rotor: rotor,
        explode: { offset: new THREE.Vector3(0, 0, -3.4), start: 0.10, end: 0.44 },
    });
}

/* ---------- High-Pressure Compressor (5 stages, N2 spool) ---------- */

function createHighPressureCompressor() {
    const group = new THREE.Group();
    group.name = 'High-Pressure Compressor';
    const rotor = new THREE.Group();
    rotor.name = 'HPC Rotor';
    group.add(rotor);

    const bladeMaterial = createMetal(0xa3adb8, 0.86, 0.34);
    const drumMaterial = createMetal(0x745d2f, 0.72, 0.42, {
        emissive: 0xd2a24c,
        emissiveIntensity: 0.07,
    });
    const casingMaterial = createMetal(0x7a8490, 0.62, 0.5, { side: THREE.DoubleSide });
    const vaneMaterial = createMetal(0x5c6672, 0.72, 0.5);
    const accentMaterial = createMetal(0xb0893f, 0.6, 0.42, {
        emissive: 0xd2a24c,
        emissiveIntensity: 0.14,
    });

    // Cutaway casing, tapering inwards towards the rear
    const casingProfile = [
        [2.36, -6.10], [1.98, -1.15], [1.70, -1.15], [2.08, -6.10], [2.36, -6.10],
    ];
    group.add(createCutawayLathe(casingProfile, casingMaterial));
    group.add(createTorusRing(2.01, 0.055, accentMaterial, -1.20));

    // Five rotor stages; each one is shorter than the one in front
    const stagePositions = [-5.55, -4.60, -3.65, -2.70, -1.75];
    const drumRadii = [0.80, 0.78, 0.76, 0.74, 0.72];
    const bladeLengths = [1.16, 1.06, 0.95, 0.84, 0.73];
    for (let i = 0; i < stagePositions.length; i++) {
        addRotorStage(rotor, {
            z: stagePositions[i],
            hubRadius: drumRadii[i],
            drumLength: 0.46,
            drumMaterial: drumMaterial,
            bladeMaterial: bladeMaterial,
            bladeCount: 20,
            bladeLength: bladeLengths[i],
            rootChord: 0.46 - i * 0.02,
            tipChord: 0.36 - i * 0.015,
            bladeThickness: 0.045,
            twist: 0.66,
            sweep: 0.06,
        });
    }

    // Stator rows between stages and behind the last stage
    const statorPositions = [-5.07, -4.12, -3.17, -2.22, -1.45];
    const statorLengths = [1.04, 0.95, 0.86, 0.77, 0.70];
    for (let i = 0; i < statorPositions.length; i++) {
        addStatorRow(group, {
            z: statorPositions[i],
            hubRadius: drumRadii[Math.min(i, drumRadii.length - 1)] + 0.05,
            bladeLength: statorLengths[i],
            bladeCount: 22,
            rootChord: 0.38,
            tipChord: 0.34,
            bladeThickness: 0.04,
            twist: 0.45,
            vaneMaterial: vaneMaterial,
        });
    }

    engineGroup.add(group);
    registerComponent('hpc', {
        group: group,
        rotor: rotor,
        explode: { offset: new THREE.Vector3(0, 0, 0.6), start: 0.18, end: 0.52 },
    });
}

/* ---------- Combustor (annular chamber + simplified flame rings) ---------- */

function createCombustor() {
    const group = new THREE.Group();
    group.name = 'Combustor';

    const casingMaterial = createMetal(0x73767d, 0.68, 0.46, { side: THREE.DoubleSide });
    const linerMaterial = createMetal(0x655040, 0.6, 0.5, {
        side: THREE.DoubleSide,
        emissive: 0x5a2410,
        emissiveIntensity: 0.3,
    });
    const accentMaterial = createMetal(0xa65a34, 0.6, 0.45, {
        emissive: 0xd9703f,
        emissiveIntensity: 0.18,
    });

    // Outer casing (cut away) with a gentle bulge around the flame zone
    const casingProfile = [
        [2.06, -0.55], [2.24, -0.15], [2.24, 1.35], [2.06, 2.05],
        [1.78, 2.05], [1.96, 1.35], [1.96, -0.15], [1.80, -0.55], [2.06, -0.55],
    ];
    group.add(createCutawayLathe(casingProfile, casingMaterial));

    // Inner liner (also cut away so the flame stays visible)
    const linerProfile = [
        [1.60, -0.25], [1.70, 0.15], [1.70, 1.35], [1.52, 1.90],
        [1.42, 1.90], [1.60, 1.35], [1.60, 0.15], [1.50, -0.25], [1.60, -0.25],
    ];
    group.add(createCutawayLathe(linerProfile, linerMaterial));

    // Colour-coded copper band around the chamber
    group.add(createTorusRing(2.26, 0.06, accentMaterial, 0.62));

    // Two glowing rings stand in for the annular flame. Additive blending
    // makes them read as light; opacity is driven by RPM every frame.
    const coreFlameMaterial = new THREE.MeshBasicMaterial({
        color: 0xffb45c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const haloFlameMaterial = new THREE.MeshBasicMaterial({
        color: 0xff7a2e,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    const flameCore = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.20, 12, 48), coreFlameMaterial);
    flameCore.position.z = 0.62;
    flameCore.name = 'Flame Core';
    group.add(flameCore);

    const flameHalo = new THREE.Mesh(new THREE.TorusGeometry(1.10, 0.42, 12, 48), haloFlameMaterial);
    flameHalo.position.z = 0.86;
    flameHalo.name = 'Flame Halo';
    group.add(flameHalo);

    // Warm point light inside the flame zone — brightens with RPM
    flameLight = new THREE.PointLight(0xff7b33, 0, 11, 2);
    flameLight.position.set(0, 0, 0.85);
    group.add(flameLight);

    engineGroup.add(group);
    registerComponent('combustor', {
        group: group,
        explode: { offset: new THREE.Vector3(0, 0, 3.8), start: 0.40, end: 0.72 },
    });

    // Remember the flame meshes so the animation loop can pulse them
    COMPONENT_REFS.combustor.flames = {
        core: flameCore,
        halo: flameHalo,
    };
}


/* ---------- High-Pressure Turbine (2 stages, N2 spool) ---------- */

function createHighPressureTurbine() {
    const group = new THREE.Group();
    group.name = 'High-Pressure Turbine';
    const rotor = new THREE.Group();
    rotor.name = 'HPT Rotor';
    group.add(rotor);

    const bladeMaterial = createMetal(0x908980, 0.86, 0.36);
    const drumMaterial = createMetal(0x744632, 0.72, 0.42, {
        emissive: 0xcf5b45,
        emissiveIntensity: 0.08,
    });
    const casingMaterial = createMetal(0x7d7873, 0.66, 0.48, { side: THREE.DoubleSide });
    const vaneMaterial = createMetal(0x625d58, 0.74, 0.46);
    const accentMaterial = createMetal(0xb04e3a, 0.6, 0.42, {
        emissive: 0xcf5b45,
        emissiveIntensity: 0.16,
    });

    // Cutaway casing that widens slightly towards the rear
    const casingProfile = [
        [2.30, 2.20], [2.44, 4.48], [2.20, 4.48], [2.06, 2.20], [2.30, 2.20],
    ];
    group.add(createCutawayLathe(casingProfile, casingMaterial));
    group.add(createTorusRing(2.33, 0.055, accentMaterial, 2.26));

    // Two rotor stages (opposite twist to compressor blades)
    const stagePositions = [2.82, 3.76];
    const drumRadii = [0.84, 0.86];
    const bladeLengths = [1.06, 1.16];
    for (let i = 0; i < stagePositions.length; i++) {
        addRotorStage(rotor, {
            z: stagePositions[i],
            hubRadius: drumRadii[i],
            drumLength: 0.52,
            drumMaterial: drumMaterial,
            bladeMaterial: bladeMaterial,
            bladeCount: 26,
            bladeLength: bladeLengths[i],
            rootChord: 0.46 - i * 0.02,
            tipChord: 0.40 - i * 0.02,
            bladeThickness: 0.06,
            twist: -0.55,
            sweep: -0.04,
        });
    }

    // Static nozzle guide vanes ahead of each rotor stage
    const vanePositions = [2.30, 3.30];
    const vaneLengths = [1.00, 1.08];
    for (let i = 0; i < vanePositions.length; i++) {
        addStatorRow(group, {
            z: vanePositions[i],
            hubRadius: 0.90,
            bladeLength: vaneLengths[i],
            bladeCount: 24,
            rootChord: 0.42,
            tipChord: 0.38,
            bladeThickness: 0.05,
            twist: -0.5, // addStatorRow flips the sign, giving +0.5 here
            vaneMaterial: vaneMaterial,
        });
    }

    engineGroup.add(group);
    registerComponent('hpt', {
        group: group,
        rotor: rotor,
        explode: { offset: new THREE.Vector3(0, 0, 5.2), start: 0.55, end: 0.86 },
    });
}

/* ---------- Low-Pressure Turbine (4 stages, N1 spool) ---------- */

function createLowPressureTurbine() {
    const group = new THREE.Group();
    group.name = 'Low-Pressure Turbine';
    const rotor = new THREE.Group();
    rotor.name = 'LPT Rotor';
    group.add(rotor);

    const bladeMaterial = createMetal(0x96918a, 0.84, 0.38);
    const drumMaterial = createMetal(0x724467, 0.72, 0.42, {
        emissive: 0xb15c8d,
        emissiveIntensity: 0.08,
    });
    const casingMaterial = createMetal(0x7f7a74, 0.64, 0.5, { side: THREE.DoubleSide });
    const vaneMaterial = createMetal(0x655f5a, 0.72, 0.48);
    const accentMaterial = createMetal(0x9c527c, 0.6, 0.42, {
        emissive: 0xb15c8d,
        emissiveIntensity: 0.16,
    });

    // Cutaway casing, expanding towards the exhaust
    const casingProfile = [
        [2.54, 4.85], [3.04, 9.85], [2.78, 9.85], [2.30, 4.85], [2.54, 4.85],
    ];
    group.add(createCutawayLathe(casingProfile, casingMaterial));
    group.add(createTorusRing(2.58, 0.055, accentMaterial, 4.92));

    // Four rotor stages; blades grow towards the rear as the gas expands
    const stagePositions = [5.35, 6.45, 7.55, 8.65];
    const drumRadii = [0.80, 0.82, 0.84, 0.86];
    const bladeLengths = [1.30, 1.42, 1.54, 1.62];
    for (let i = 0; i < stagePositions.length; i++) {
        addRotorStage(rotor, {
            z: stagePositions[i],
            hubRadius: drumRadii[i],
            drumLength: 0.62,
            drumMaterial: drumMaterial,
            bladeMaterial: bladeMaterial,
            bladeCount: 24,
            bladeLength: bladeLengths[i],
            rootChord: 0.52 + i * 0.02,
            tipChord: 0.48 + i * 0.02,
            bladeThickness: 0.05,
            twist: -0.62,
            sweep: -0.05,
        });
    }

    // Static stator rows between the turbine stages
    const statorPositions = [4.98, 6.00, 7.10, 8.20];
    const statorLengths = [1.15, 1.26, 1.38, 1.48];
    for (let i = 0; i < statorPositions.length; i++) {
        addStatorRow(group, {
            z: statorPositions[i],
            hubRadius: 0.88,
            bladeLength: statorLengths[i],
            bladeCount: 26,
            rootChord: 0.48,
            tipChord: 0.44,
            bladeThickness: 0.045,
            twist: -0.5, // flipped by addStatorRow to +0.5
            vaneMaterial: vaneMaterial,
        });
    }

    engineGroup.add(group);
    registerComponent('lpt', {
        group: group,
        rotor: rotor,
        explode: { offset: new THREE.Vector3(0, 0, 7.8), start: 0.62, end: 0.95 },
    });
}

/* ---------- Core shaft (static in this simplified model) ---------- */

function createShaft() {
    const group = new THREE.Group();
    group.name = 'Core Shaft';

    const shaftMaterial = createMetal(0x4e555e, 0.9, 0.3);
    const collarMaterial = createMetal(0x666e79, 0.85, 0.36);

    const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 21.9, 24),
        shaftMaterial
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -0.55; // runs from z = -11.5 (fan) to z = +10.4 (LPT)
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Small collars suggest bearings / spool couplings
    const collarPositions = [-9.5, -6.3, -1.0, 4.7];
    collarPositions.forEach(function (z) {
        const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.52, 0.52, 0.16, 24),
            collarMaterial
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.z = z;
        collar.castShadow = true;
        collar.receiveShadow = true;
        group.add(collar);
    });

    engineGroup.add(group);
    registerComponent('shaft', {
        group: group,
        explode: { offset: new THREE.Vector3(0, 0, 0), start: 0, end: 0.01 },
    });
}

/* ---------- Exhaust nozzle (converging shell + centre plug) ---------- */

function createExhaustNozzle() {
    const group = new THREE.Group();
    group.name = 'Exhaust Nozzle';

    const shellMaterial = createMetal(0x6f6a66, 0.8, 0.42, { side: THREE.DoubleSide });
    const plugMaterial = createMetal(0x625f5c, 0.78, 0.4, { side: THREE.DoubleSide });
    const accentMaterial = createMetal(0x6f78a6, 0.6, 0.42, {
        emissive: 0x8993c4,
        emissiveIntensity: 0.12,
    });

    // Cutaway outer nozzle shell, converging towards the exit
    const shellProfile = [
        [3.04, 9.85], [2.78, 11.25], [2.32, 12.65], [2.04, 13.65],
        [1.86, 13.65], [2.14, 12.65], [2.60, 11.25], [2.84, 9.85], [3.04, 9.85],
    ];
    group.add(createCutawayLathe(shellProfile, shellMaterial));
    group.add(createTorusRing(3.07, 0.055, accentMaterial, 9.92));

    // Full-circle centre plug (exhaust cone)
    const plugProfile = [
        [0.00, 15.45], [0.40, 14.60], [0.95, 13.20],
        [1.28, 11.70], [1.40, 10.40], [1.34, 9.85],
    ];
    group.add(createLatheMesh(plugProfile, plugMaterial, { segments: 48 }));

    engineGroup.add(group);
    registerComponent('nozzle', {
        group: group,
        explode: { offset: new THREE.Vector3(0, 0, 10.8), start: 0.72, end: 1.00 },
    });
}


/* ============================================================
   10. AIRFLOW PARTICLES
   Each particle belongs to one of two lanes:
   - "bypass" (≈ 2/3 of them): around the core, through the outer duct
   - "core" (≈ 1/3): through the engine core and out of the nozzle
   ============================================================ */

function createAirflowParticles() {
    const count = CONFIG.particles.count;
    const positions = new Float32Array(count * 3);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
        color: 0xaacdf0,
        size: 0.1,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.05, // almost invisible while the engine is stopped
        depthWrite: false,
    });

    particleSystem = new THREE.Points(geometry, material);
    particleSystem.name = 'Airflow Particles';
    particleSystem.frustumCulled = false;

    const particles = [];
    for (let i = 0; i < count; i++) {
        const particle = { lane: 'bypass', angle: 0, radius: 0, speed: 0, swirl: 0, z: 0 };
        resetAirParticle(particle, true); // spread along the stream at start
        particles.push(particle);
        writeAirParticlePosition(particle, positions, i);
    }

    particleSystem.userData.particles = particles;
    geometry.attributes.position.needsUpdate = true;
    engineGroup.add(particleSystem);
}

/** Pick a lane, angle, radius and speed for one particle. */
function resetAirParticle(particle, initialSpread) {
    particle.lane = Math.random() < 0.34 ? 'core' : 'bypass';
    const lane = PARTICLE_LANES[particle.lane];

    particle.angle = Math.random() * Math.PI * 2;
    particle.radius = lane.minRadius + Math.random() * (lane.maxRadius - lane.minRadius);
    particle.speed = lane.speed * (0.85 + Math.random() * 0.3);
    particle.swirl = lane.swirl * (0.7 + Math.random() * 0.6);

    if (initialSpread) {
        // At start-up fill the whole path so the stream looks continuous
        const startZ = -15.2;
        particle.z = startZ + Math.random() * (lane.endZ - startZ);
    } else {
        // Re-entering particles wait just ahead of the intake
        particle.z = -15.2 - Math.random() * 1.6;
    }
}

/** Convert a particle's lane coordinates into an XYZ position. */
function writeAirParticlePosition(particle, positions, index) {
    positions[index * 3] = Math.cos(particle.angle) * particle.radius;
    positions[index * 3 + 1] = Math.sin(particle.angle) * particle.radius;
    positions[index * 3 + 2] = particle.z;
}

/** Move every particle forward; speed and visibility follow RPM. */
function updateAirflowParticles(dt) {
    if (!particleSystem) return;

    const speedFactor = getSpeedFactor();
    const particles = particleSystem.userData.particles;
    const positions = particleSystem.geometry.attributes.position.array;

    for (let i = 0; i < particles.length; i++) {
        const particle = particles[i];

        if (speedFactor > 0.002) {
            const lane = PARTICLE_LANES[particle.lane];
            particle.z += particle.speed * speedFactor * dt;
            particle.angle += particle.swirl * speedFactor * dt;

            if (particle.lane === 'core') {
                // Core flow squeezes gently towards the centreline
                particle.radius += (1.25 - particle.radius) * Math.min(1, dt * 0.35 * speedFactor);
            }

            if (particle.z > lane.endZ) {
                resetAirParticle(particle, false); // loop back to the intake
            }
        }

        writeAirParticlePosition(particle, positions, i);
    }

    particleSystem.geometry.attributes.position.needsUpdate = true;
    particleSystem.material.opacity = 0.04 + 0.5 * speedFactor;
    particleSystem.material.size = 0.085 + 0.035 * speedFactor;
}

/* ---------- Soft shadow on the floor beneath the engine ---------- */

function createShadowCatcher() {
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(180, 180),
        new THREE.ShadowMaterial({ opacity: 0.34 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = CONFIG.groundY;
    ground.receiveShadow = true;
    ground.name = 'Ground Shadow Catcher';
    scene.add(ground);
}


/* ============================================================
   11. CAMERA CONTROLS & SMOOTH CAMERA FLIGHTS
   ============================================================ */

function setupControls() {
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.62;
    controls.zoomSpeed = 0.85;
    controls.panSpeed = 0.7;
    controls.screenSpacePanning = true;
    controls.minDistance = 7.5;
    controls.maxDistance = 110;
    // Stop just short of the floor so the camera never ends up underneath it
    controls.maxPolarAngle = Math.PI * 0.53;
    controls.target.fromArray(CONFIG.camera.home.target);
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.8;
    controls.update();

    // Arrow keys pan when the 3D canvas has keyboard focus.
    if (typeof controls.listenToKeyEvents === 'function') {
        controls.listenToKeyEvents(renderer.domElement);
    }

    // Any direct interaction (drag, wheel, pan) hands control back to the user
    controls.addEventListener('start', function () {
        cancelCameraFlight();
    });
}

/** Stop an in-progress automatic camera flight (user takes over). */
function cancelCameraFlight() {
    cameraFlight = null;
}

/** The view that "Reset view" and the explode toggle should return to. */
function getDefaultCameraView() {
    return state.explodedTarget ? CONFIG.camera.exploded : CONFIG.camera.home;
}

/**
 * Glide the camera (position + orbit target) to a new view.
 * If reduced motion is on, the move is instant instead.
 */
function flyCameraTo(positionArray, targetArray, durationSeconds) {
    if (!camera || !controls) return;

    const toPosition = new THREE.Vector3().fromArray(positionArray);
    const toTarget = new THREE.Vector3().fromArray(targetArray);
    const seconds = (state.prefersReducedMotion || durationSeconds === 0)
        ? 0
        : (durationSeconds !== undefined ? durationSeconds : CONFIG.camera.flightSeconds);

    if (seconds <= 0.001) {
        camera.position.copy(toPosition);
        controls.target.copy(toTarget);
        camera.lookAt(toTarget);
        cameraFlight = null;
        controls.update();
        return;
    }

    cameraFlight = {
        fromPosition: camera.position.clone(),
        toPosition: toPosition,
        fromTarget: controls.target.clone(),
        toTarget: toTarget,
        elapsed: 0,
        duration: seconds,
    };
}

/** Advance the active camera flight. Returns true while one is running. */
function updateCameraFlight(dt) {
    if (!cameraFlight) return false;

    cameraFlight.elapsed += dt;
    const t = clamp(cameraFlight.elapsed / cameraFlight.duration, 0, 1);
    const eased = easeInOutCubic(t);

    camera.position.lerpVectors(cameraFlight.fromPosition, cameraFlight.toPosition, eased);
    controls.target.lerpVectors(cameraFlight.fromTarget, cameraFlight.toTarget, eased);
    camera.lookAt(controls.target);

    if (t >= 1) {
        cameraFlight = null;
        return false;
    }
    return true;
}

/** Reset to the standard assembled or exploded overview. */
function resetCameraView() {
    const view = getDefaultCameraView();
    flyCameraTo(view.position, view.target, 0.7);
}

/** Turn the optional slow camera orbit on or off. */
function setAutoRotate(enabled) {
    state.autoRotate = !!enabled;
    if (controls) {
        // Paused automatically while the engine is separated
        controls.autoRotate = state.autoRotate && !isExplosionEngaged();
    }
    if (dom.autoRotateBtn) {
        dom.autoRotateBtn.setAttribute('aria-pressed', state.autoRotate ? 'true' : 'false');
    }
}

// Where the camera sits relative to the focused component. It looks down
// through the cutaway opening from above-left, so foreground stages do not
// block the view of parts deeper inside the engine.
// Guarded so the friendly fallback message can still appear if Three.js
// itself failed to load (for example when the CDN is unreachable).
const FOCUS_DIRECTION = (typeof THREE !== 'undefined')
    ? new THREE.Vector3(-0.55, 0.56, -0.62).normalize()
    : null;
const FOCUS_DISTANCES = {
    fan: 20,
    lpc: 15,
    hpc: 16,
    combustor: 14,
    hpt: 15,
    lpt: 18,
    nozzle: 20,
    shaft: 29,
    nacelle: 40,
};
const FOCUS_LOCAL_POINTS = {
    fan: [0, 0, -11.9],
    lpc: [0, 0, -8.15],
    hpc: [0, 0, -3.6],
    combustor: [0, 0, 0.75],
    hpt: [0, 0, 3.3],
    lpt: [0, 0, 7.3],
    nozzle: [0, 0, 12.2],
    shaft: [0, 0, -0.5],
    nacelle: [0, 0, -5.8],
};

/** Fly the camera to a flattering close-up of one component. */
function focusCameraOnComponent(name) {
    const ref = COMPONENT_REFS[name];
    const localPoint = FOCUS_LOCAL_POINTS[name];
    if (!ref || !localPoint) return;

    // World-space look-at point, including any exploded offset
    const center = new THREE.Vector3(localPoint[0], localPoint[1], localPoint[2]).add(ref.group.position);
    let distance = FOCUS_DISTANCES[name] || 16;
    if (isExplosionEngaged()) distance *= 1.15;

    const position = center.clone().addScaledVector(FOCUS_DIRECTION, distance);
    flyCameraTo(position.toArray(), center.toArray(), 0.8);
}


/* ============================================================
   12. SELECTION, HOVER TOOLTIP & MATERIAL EMPHASIS
   ============================================================ */

/** Climb the scene graph from a mesh to its component name. */
function getComponentNameFromObject(object) {
    let current = object;
    while (current) {
        if (current.userData && current.userData.componentName) {
            return current.userData.componentName;
        }
        current = current.parent;
    }
    return null;
}

/** Raycast from a screen position (clientX/clientY) and return a component name. */
function raycastAtClient(clientX, clientY) {
    if (!renderer || !camera || !raycaster) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(pickableMeshes, false);
    if (hits.length === 0) return null;
    return getComponentNameFromObject(hits[0].object);
}

/** Position the floating tooltip near the pointer, kept inside the window. */
function positionTooltip(clientX, clientY) {
    if (!dom.tooltip || dom.tooltip.hidden) return;

    const margin = 8;
    const width = dom.tooltip.offsetWidth || 120;
    const height = dom.tooltip.offsetHeight || 28;

    let left = clientX + 14;
    let top = clientY + 18;

    if (left + width > window.innerWidth - margin) {
        left = Math.max(margin, clientX - width - 12);
    }
    if (top + height > window.innerHeight - margin) {
        top = Math.max(margin, clientY - height - 12);
    }

    dom.tooltip.style.left = left + 'px';
    dom.tooltip.style.top = top + 'px';
}

/** Update hover state, tooltip text/visibility and the mouse cursor. */
function setHoveredComponent(name) {
    const previous = state.hoveredComponent;
    state.hoveredComponent = name;

    if (dom.tooltip) {
        if (name) {
            const info = COMPONENT_INFO[name];
            dom.tooltip.textContent = info ? info.name : name;
            dom.tooltip.hidden = false;
            positionTooltip(pointerState.clientX, pointerState.clientY);
        } else {
            dom.tooltip.hidden = true;
        }
    }

    if (renderer) {
        if (name) {
            renderer.domElement.style.cursor = 'pointer';
        } else {
            renderer.domElement.style.cursor = pointerState.downActive ? 'grabbing' : 'grab';
        }
    }

    if (previous !== name) {
        applyMaterialEmphasis();
    }
}

/**
 * Recolour engine materials for the current selection/hover state.
 * - Selected component: base colour + soft accent glow
 * - Everything else: dimmed toward a dark blue-grey
 * - With no selection: hovered component gets a faint glow
 * Called only when state changes, never every frame.
 */
function applyMaterialEmphasis() {
    const selected = state.selectedComponent;
    const hovered = state.hoveredComponent;
    const dimTarget = dimColor || new THREE.Color(0x151b24);

    Object.keys(COMPONENT_REFS).forEach(function (name) {
        const ref = COMPONENT_REFS[name];
        if (!ref.materials) return;

        let mode = 'normal';
        if (selected) {
            mode = (name === selected) ? 'highlight' : 'dim';
        } else if (hovered) {
            mode = (name === hovered) ? 'highlight' : 'normal';
        }

        ref.materials.forEach(function (material) {
            const base = material.userData.baseState;
            if (!base) return;

            if (mode === 'highlight') {
                material.color.copy(base.color);
                material.emissive.copy(base.emissive).lerp(ref.accent, 0.55);
                material.emissiveIntensity = Math.max(base.emissiveIntensity, 0.24);
            } else if (mode === 'dim') {
                material.color.copy(base.color).lerp(dimTarget, 0.74);
                material.emissive.copy(base.emissive).multiplyScalar(0.25);
                material.emissiveIntensity = base.emissiveIntensity;
            } else {
                material.color.copy(base.color);
                material.emissive.copy(base.emissive);
                material.emissiveIntensity = base.emissiveIntensity;
            }
        });
    });
}

/** Fill the left-panel info card for the selected component. */
function updateComponentInfo(name) {
    const container = dom.componentInfo;
    if (!container) return;
    container.textContent = '';

    if (!name || !COMPONENT_INFO[name]) {
        const placeholder = document.createElement('p');
        placeholder.className = 'info-placeholder';
        placeholder.textContent = 'Click a part of the engine, or pick one from the component list, to learn what it does.';
        container.appendChild(placeholder);
        return;
    }

    const info = COMPONENT_INFO[name];
    const wrapper = document.createElement('div');
    wrapper.className = 'info-content';

    const kicker = document.createElement('div');
    kicker.className = 'info-kicker';
    // Lighten the component's accent a little so the small label stays readable
    const kickerColor = new THREE.Color(CONFIG.palette[name] || '#9daabb').lerp(new THREE.Color(0xffffff), 0.28);
    kicker.style.color = '#' + kickerColor.getHexString();
    kicker.textContent = info.category;

    const title = document.createElement('div');
    title.className = 'info-title';
    title.textContent = info.name;

    const text = document.createElement('p');
    text.className = 'info-text';
    text.textContent = info.description;

    wrapper.appendChild(kicker);
    wrapper.appendChild(title);
    wrapper.appendChild(text);
    container.appendChild(wrapper);
}

/** Sync aria-pressed on every component tag button. */
function updateTagPressedState() {
    dom.componentTags.forEach(function (tag) {
        const isSelected = tag.dataset.component === state.selectedComponent;
        tag.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
}

/** Select a component: info card, tag state, highlight and camera zoom. */
function selectComponent(name) {
    if (!COMPONENT_REFS[name]) return;

    state.selectedComponent = name;
    setAutoRotate(false); // stop orbiting so the close-up stays framed
    setHoveredComponent(null);
    updateComponentInfo(name);
    updateTagPressedState();
    applyMaterialEmphasis();
    focusCameraOnComponent(name);
}

/** Clear the current selection (empty-space click or Escape). */
function clearSelection() {
    if (!state.selectedComponent) return;
    state.selectedComponent = null;
    updateComponentInfo(null);
    updateTagPressedState();
    applyMaterialEmphasis();
}


/* ============================================================
   13. STAGED EXPLODED VIEW
   ============================================================ */

/** Update the Explode/Assemble button's label and pressed state. */
function updateExplosionButton() {
    if (!dom.explodedViewBtn) return;
    const exploded = state.explodedTarget;
    dom.explodedViewBtn.setAttribute('aria-pressed', exploded ? 'true' : 'false');
    dom.explodedViewBtn.setAttribute(
        'aria-label',
        exploded ? 'Assemble engine: bring all sections back together' : 'Explode view: separate engine sections'
    );
    setTextIfChanged(dom.explodedBtnText, exploded ? 'Assemble engine' : 'Explode view');
}

/** Flip between assembled and exploded, and reframe the camera. */
function toggleExplodedView() {
    state.explodedTarget = !state.explodedTarget;
    updateExplosionButton();

    const view = state.explodedTarget ? CONFIG.camera.exploded : CONFIG.camera.home;
    flyCameraTo(view.position, view.target, 0.85);

    // Keep hover/tooltip clean during the transition
    setHoveredComponent(null);
    if (controls) {
        controls.autoRotate = state.autoRotate && !isExplosionEngaged();
    }
}

/** Work out which stage message (if any) the overlay should show. */
function updateStageIndicator(exploding) {
    const el = dom.stageIndicator;
    if (!el) return;

    if (!exploding) {
        if (!el.hidden) el.hidden = true;
        state.lastAssembleStage = '';
        return;
    }

    const timeline = state.explosionTimeline;
    let message = '';

    // Show the most advanced stage that is currently in motion
    for (let s = EXPLOSION_STAGES.length - 1; s >= 0; s--) {
        const stage = EXPLOSION_STAGES[s];
        const inMotion = stage.keys.some(function (key) {
            const explode = COMPONENT_REFS[key].explode;
            return timeline > explode.start && timeline < explode.end;
        });
        if (inMotion) {
            message = stage.message;
            break;
        }
    }

    if (!message) {
        el.hidden = true;
        state.lastAssembleStage = '';
        return;
    }

    const text = state.explodedTarget ? message : message.replace('Separating', 'Assembling');
    const stageKey = text;
    if (stageKey !== state.lastAssembleStage) {
        el.textContent = text;
        el.hidden = false;
        state.lastAssembleStage = stageKey;
    }
}

/**
 * Advance the explosion timeline and place every component along Z using
 * its own staggered window. Each part eases with smoothstep so it starts
 * and stops gently.
 */
function updateExplosion(dt) {
    const target = state.explodedTarget ? 1 : 0;
    let timeline = state.explosionTimeline;

    if (timeline !== target) {
        const duration = state.prefersReducedMotion
            ? CONFIG.explosion.reducedMotionSeconds
            : CONFIG.explosion.seconds;
        const step = dt / duration;
        if (timeline < target) {
            timeline = Math.min(target, timeline + step);
        } else {
            timeline = Math.max(target, timeline - step);
        }
        state.explosionTimeline = timeline;
    }

    const animating = timeline !== target;
    Object.keys(COMPONENT_REFS).forEach(function (name) {
        const ref = COMPONENT_REFS[name];
        const explode = ref.explode;
        const span = explode.end - explode.start;
        const rawT = span > 0 ? clamp((timeline - explode.start) / span, 0, 1) : 0;
        const localT = smoothStep(rawT);
        ref.group.position.copy(ref.basePosition).addScaledVector(explode.offset, localT);
    });

    updateStageIndicator(animating);

    // Auto-rotate is paused for the whole time the view is exploded
    if (controls) {
        controls.autoRotate = state.autoRotate && !isExplosionEngaged();
    }
}

/* ============================================================
   14. UI UPDATES — STATUS, TELEMETRY, GAUGES, FPS
   ============================================================ */

/** Start button handler. */
function startEngine() {
    state.running = true;
    updateStatusDisplay();
    updateTelemetryDisplay();
}

/** Stop button handler. RPM then spools down smoothly. */
function stopEngine() {
    state.running = false;
    updateStatusDisplay();
    updateTelemetryDisplay();
}

/** Idle (STANDBY) vs RUNNING lamp + text. */
function updateStatusDisplay() {
    if (dom.statusLight) {
        dom.statusLight.classList.toggle('active', state.running);
    }
    setTextIfChanged(dom.statusText, state.running ? 'RUNNING' : 'STANDBY');
}

/** Write a bar width only when the value changed. All inputs clamp to 0–100. */
function setBarWidth(element, percent) {
    if (!element) return;
    const safe = clamp(Number.isFinite(percent) ? percent : 0, 0, 100);

    // Remember the last written value on the element so an unchanged bar
    // does not trigger a fresh style write every UI tick.
    if (element._lastBarPercent === safe) return;
    element._lastBarPercent = safe;
    element.style.width = safe.toFixed(1) + '%';
}

/**
 * Refresh every numeric readout from engineValues. Values are derived
 * from RPM in updateSimulation() and are always clamped to be >= 0.
 */
function updateTelemetryDisplay() {
    const maxRpm = CONFIG.engine.maxRpm;
    const frac = clamp(engineValues.rpm / maxRpm, 0, 1);

    const rpm = clamp(engineValues.rpm, 0, maxRpm);
    const temperature = clamp(engineValues.temperature, 0, CONFIG.engine.maxTemperature);
    const airflow = clamp(engineValues.airflow, 0, CONFIG.engine.maxAirflow);
    const fuelFlow = clamp(engineValues.fuelFlow, 0, CONFIG.engine.maxFuelFlow);

    // Illustrative performance curves: thrust builds faster than airflow,
    // efficiency rises quickly at low power then tapers off.
    const thrustPercent = clamp(100 * Math.pow(frac, 1.25), 0, 100);
    const efficiencyPercent = clamp(92 * Math.pow(frac, 0.55), 0, 100);

    setTextIfChanged(dom.rpmValue, String(Math.round(rpm)));
    setTextIfChanged(dom.tempValue, String(Math.round(temperature)));
    setTextIfChanged(dom.airflowValue, airflow.toFixed(1));
    setTextIfChanged(dom.fuelValue, String(Math.round(fuelFlow)));

    setBarWidth(dom.rpmFill, frac * 100);
    setBarWidth(dom.tempFill, (temperature / CONFIG.engine.maxTemperature) * 100);
    setBarWidth(dom.airflowFill, (airflow / CONFIG.engine.maxAirflow) * 100);
    setBarWidth(dom.fuelFill, (fuelFlow / CONFIG.engine.maxFuelFlow) * 100);

    if (dom.thrustValue) {
        setTextIfChanged(dom.thrustValue, Math.round(thrustPercent) + ' %');
    }
    setBarWidth(dom.thrustFill, thrustPercent);

    if (dom.efficiencyValue) {
        setTextIfChanged(dom.efficiencyValue, Math.round(efficiencyPercent) + ' %');
    }
    setBarWidth(dom.efficiencyFill, efficiencyPercent);
}

/** Initial overlay counters (mesh count never changes after start-up). */
function updateOverlayCounters() {
    setTextIfChanged(dom.meshCounter, 'Meshes: ' + PERF.meshCount);
    if (dom.fpsCounter) {
        dom.fpsCounter.classList.remove('fps-good', 'fps-warn', 'fps-bad');
    }
}

/** Update the FPS badge twice a second without writing to the DOM every frame. */
function updatePerformanceReadout(rawDt) {
    // Skip a single huge gap (tab was hidden, debugger paused, etc.)
    if (rawDt > 0.5) {
        PERF.frames = 0;
        PERF.elapsed = 0;
        return;
    }

    PERF.frames += 1;
    PERF.elapsed += rawDt;
    if (PERF.elapsed < 0.5) return;

    PERF.fps = PERF.frames / PERF.elapsed;
    PERF.frames = 0;
    PERF.elapsed = 0;

    if (!dom.fpsCounter) return;
    const rounded = Math.round(PERF.fps);
    setTextIfChanged(dom.fpsCounter, 'FPS: ' + rounded);

    // Only touch the class list when the quality band actually changes
    const bandClass = rounded >= 50 ? 'fps-good' : (rounded >= 30 ? 'fps-warn' : 'fps-bad');
    if (!dom.fpsCounter.classList.contains(bandClass)) {
        dom.fpsCounter.classList.remove('fps-good', 'fps-warn', 'fps-bad');
        dom.fpsCounter.classList.add(bandClass);
    }
}


/* ============================================================
   15. SIMULATION LOOP
   ============================================================ */

/**
 * Time-based engine spool model.
 * A 0..1 "spool" position moves toward its target (1 when running, 0 when
 * stopped) at a steady rate based on dt. RPM is that position shaped by
 * smoothstep, which gives a gentle start, a strong mid-range, and a soft
 * settle. The ramp takes the same number of seconds at any frame rate.
 * T5, airflow, fuel flow, thrust and the flame all derive from RPM.
 */
function updateSimulation(dt, rawDt) {
    const cfg = CONFIG.engine;
    const targetSpool = state.running ? 1 : 0;
    const duration = state.running ? cfg.spoolUpSeconds : cfg.spoolDownSeconds;

    if (dt > 0 && engineValues.spool !== targetSpool) {
        const step = dt / duration;
        if (targetSpool > engineValues.spool) {
            engineValues.spool = Math.min(1, engineValues.spool + step);
        } else {
            engineValues.spool = Math.max(0, engineValues.spool - step);
        }
    }
    engineValues.spool = clamp(engineValues.spool, 0, 1);

    // Ease the spool position into RPM and keep it inside 0..maxRpm
    const shaped = smoothStep(engineValues.spool);
    engineValues.rpm = clamp(cfg.maxRpm * shaped, 0, cfg.maxRpm);
    const frac = clamp(engineValues.rpm / cfg.maxRpm, 0, 1);

    // Derived illustrative telemetry — always clamped into legal range
    engineValues.temperature = clamp(cfg.maxTemperature * Math.pow(frac, 1.15), 0, cfg.maxTemperature);
    engineValues.airflow = clamp(cfg.maxAirflow * Math.pow(frac, 1.08), 0, cfg.maxAirflow);
    engineValues.fuelFlow = clamp(cfg.maxFuelFlow * Math.pow(frac, 1.3), 0, cfg.maxFuelFlow);

    // Flame flicker speeds up with RPM
    if (dt > 0) {
        state.flamePhase += dt * (2.2 + 8.5 * frac);
    }
    updateFlameVisuals(frac);

    if (dt > 0) {
        state.uiAccumulator += dt;
        if (state.uiAccumulator >= 0.08) {
            state.uiAccumulator = 0;
            updateTelemetryDisplay();
        }
        updatePerformanceReadout(typeof rawDt === 'number' ? rawDt : dt);
    }
}

/** Flame rings and combustor light grow and pulse with RPM. */
function updateFlameVisuals(frac) {
    const combustor = COMPONENT_REFS.combustor;
    if (!combustor || !combustor.flames) return;

    const flames = combustor.flames;
    const burning = frac > 0.002;
    const flicker = 0.5 + 0.5 * Math.sin(state.flamePhase);
    const amplitude = state.prefersReducedMotion ? 0.025 : 0.14;
    const wave = 1 - amplitude + amplitude * 2 * flicker;

    flames.core.material.opacity = burning
        ? clamp((0.10 + 0.52 * frac) * wave, 0, 1)
        : 0;
    flames.halo.material.opacity = burning
        ? clamp((0.05 + 0.34 * frac) * wave, 0, 1)
        : 0;

    const coreScale = 0.82 + 0.22 * frac + (state.prefersReducedMotion ? 0 : 0.025 * flicker);
    const haloScale = 0.80 + 0.30 * frac + (state.prefersReducedMotion ? 0 : 0.035 * flicker);
    flames.core.scale.set(coreScale, coreScale, 1);
    flames.halo.scale.set(haloScale, haloScale, 1);

    if (flameLight) {
        flameLight.intensity = burning ? 2.8 * frac * wave : 0;
    }
}

/**
 * Spin every rotor group around the engine axis (Z).
 * Rotation speed follows RPM; when the engine is off the rotors turn
 * very slowly as an "idle showcase". Everything pauses while exploded.
 */
function updateRotors(dt) {
    if (dt <= 0 || !engineGroup) return;
    if (isExplosionEngaged()) return;

    const frac = getSpeedFactor();
    // Fade the showcase idle spin out as soon as real RPM builds
    const idleFade = 1 - clamp(engineValues.rpm / (CONFIG.engine.maxRpm * 0.05), 0, 1);
    const idleSpin = state.prefersReducedMotion ? 0 : CONFIG.idleSpinFactor * idleFade;
    const spin = clamp(frac + idleSpin, 0, 1);

    if (spin <= 0) return;

    Object.keys(ROTOR_SPIN_RATES).forEach(function (name) {
        const ref = COMPONENT_REFS[name];
        if (!ref || !ref.rotor) return;
        const delta = spin * ROTOR_SPIN_RATES[name] * Math.PI * 2 * dt;
        ref.rotor.rotation.z = (ref.rotor.rotation.z - delta) % (Math.PI * 2);
    });
}

/** Raycast under the pointer only when it moved (or the camera flew). */
function processHoverRaycast() {
    if (!pointerState.inside || !pointerState.needsRaycast || pointerState.dragged) return;
    pointerState.needsRaycast = false;

    const name = raycastAtClient(pointerState.clientX, pointerState.clientY);
    if (name !== state.hoveredComponent) {
        setHoveredComponent(name);
    } else if (name && dom.tooltip && !dom.tooltip.hidden) {
        positionTooltip(pointerState.clientX, pointerState.clientY);
    }
}

/** Main render loop — one requestAnimationFrame callback per frame. */
function animateFrame(timestamp) {
    requestAnimationFrame(animateFrame);

    let dt = 0;
    let rawDt = 0;
    if (state.lastFrameTime !== null) {
        rawDt = Math.max((timestamp - state.lastFrameTime) / 1000, 0);
        // Clamp simulation dt so a background tab or a long stall cannot jump the sim
        dt = Math.min(rawDt, 0.1);
    }
    state.lastFrameTime = timestamp;
    state.elapsed += dt;

    updateSimulation(dt, rawDt);
    updateRotors(dt);
    updateAirflowParticles(dt);
    updateExplosion(dt);

    const flying = updateCameraFlight(dt);
    if (flying) {
        // The world moves under a still cursor while the camera flies
        if (pointerState.inside && !pointerState.downActive) {
            pointerState.needsRaycast = true;
        }
    } else {
        controls.autoRotate = state.autoRotate && !isExplosionEngaged();
        controls.update();
    }

    processHoverRaycast();

    renderer.render(scene, camera);
}


/* ============================================================
   16. EVENT WIRING — POINTER, TOOLTIP, KEYBOARD, RESIZE
   ============================================================ */

function handlePointerMove(event) {
    pointerState.inside = true;
    pointerState.clientX = event.clientX;
    pointerState.clientY = event.clientY;

    if (pointerState.downActive) {
        const dx = event.clientX - pointerState.downX;
        const dy = event.clientY - pointerState.downY;
        if (!pointerState.dragged && Math.sqrt(dx * dx + dy * dy) > 4) {
            pointerState.dragged = true;
            setHoveredComponent(null);
            if (renderer) renderer.domElement.style.cursor = 'grabbing';
        }
    }

    if (!pointerState.dragged) {
        pointerState.needsRaycast = true;
        if (dom.tooltip && !dom.tooltip.hidden) {
            positionTooltip(event.clientX, event.clientY);
        }
    }
}

function handlePointerDown(event) {
    cancelCameraFlight();
    pointerState.inside = true;
    pointerState.clientX = event.clientX;
    pointerState.clientY = event.clientY;
    pointerState.downX = event.clientX;
    pointerState.downY = event.clientY;
    pointerState.downActive = event.button === 0;
    pointerState.dragged = false;

    if (dom.tooltip) dom.tooltip.hidden = true;
    if (renderer && event.button === 0) {
        renderer.domElement.style.cursor = 'grabbing';
    }
}

function handlePointerUp(event) {
    if (!pointerState.downActive || event.button !== 0) return;

    const wasDrag = pointerState.dragged;
    pointerState.downActive = false;
    pointerState.dragged = false;
    pointerState.clientX = event.clientX;
    pointerState.clientY = event.clientY;
    pointerState.inside = true;

    if (wasDrag) {
        // Orbit drag: no selection, just refresh hover
        pointerState.needsRaycast = true;
        if (renderer) {
            renderer.domElement.style.cursor = state.hoveredComponent ? 'pointer' : 'grab';
        }
        return;
    }

    // A clean click (no drag): select a part or clear selection
    handleCanvasClick(event.clientX, event.clientY);
    pointerState.needsRaycast = true;
    if (renderer) {
        renderer.domElement.style.cursor = 'grab';
    }
}

function handlePointerCancel() {
    pointerState.downActive = false;
    pointerState.dragged = false;
    pointerState.needsRaycast = true;
    if (renderer) renderer.domElement.style.cursor = 'grab';
}

function handlePointerLeave() {
    pointerState.inside = false;
    pointerState.downActive = false;
    pointerState.needsRaycast = false;
    setHoveredComponent(null);
    if (renderer) renderer.domElement.style.cursor = '';
}

/** Click on the canvas: select the part under the cursor, or clear. */
function handleCanvasClick(clientX, clientY) {
    const name = raycastAtClient(clientX, clientY);
    if (name) {
        selectComponent(name);
    } else {
        clearSelection();
    }
}

/** Listen for the OS "reduce motion" setting and react to live changes. */
function setupReducedMotionPreference() {
    if (typeof window.matchMedia !== 'function') return;

    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    state.prefersReducedMotion = query.matches;

    const applyPreference = function (matches) {
        state.prefersReducedMotion = matches;
        if (!matches) return;

        setAutoRotate(false);

        // Skip any camera flight that is currently under way
        if (cameraFlight && controls && camera) {
            camera.position.copy(cameraFlight.toPosition);
            controls.target.copy(cameraFlight.toTarget);
            camera.lookAt(controls.target);
            cameraFlight = null;
        }
    };

    const onChange = function (event) {
        applyPreference(event.matches);
    };

    if (typeof query.addEventListener === 'function') {
        query.addEventListener('change', onChange);
    } else if (typeof query.addListener === 'function') {
        query.addListener(onChange);
    }
}

/** Attach every button, tag, pointer, keyboard and resize listener. */
function setupEventListeners() {
    // Tooltip element follows the pointer over engine parts
    dom.tooltip = document.createElement('div');
    dom.tooltip.className = 'part-tooltip';
    dom.tooltip.id = 'partTooltip';
    dom.tooltip.setAttribute('role', 'tooltip');
    dom.tooltip.hidden = true;
    document.body.appendChild(dom.tooltip);

    // Control buttons (native buttons already handle Enter/Space)
    dom.startBtn.addEventListener('click', startEngine);
    dom.stopBtn.addEventListener('click', stopEngine);
    dom.explodedViewBtn.addEventListener('click', toggleExplodedView);
    dom.resetCameraBtn.addEventListener('click', resetCameraView);
    dom.autoRotateBtn.addEventListener('click', function () {
        setAutoRotate(!state.autoRotate);
    });

    // Component list buttons on the right panel
    dom.componentTags.forEach(function (tag) {
        tag.addEventListener('click', function () {
            selectComponent(tag.dataset.component);
        });
    });

    // 3D canvas pointer + touch interaction
    const canvas = renderer.domElement;
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerCancel);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('wheel', cancelCameraFlight, { passive: true });

    // Escape clears the current selection
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            clearSelection();
        }
    });

    // Keep the canvas pixel-perfect when the window or layout changes
    if (typeof ResizeObserver !== 'undefined') {
        const resizeObserver = new ResizeObserver(function () {
            resizeRendererToViewport();
        });
        resizeObserver.observe(dom.canvasContainer);
    } else {
        window.addEventListener('resize', resizeRendererToViewport);
    }
}


/* ============================================================
   17. BOOTSTRAP
   ============================================================ */

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}



