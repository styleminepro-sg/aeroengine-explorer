/* ========================================
   BOEING AEROENGINE EXPLORER
   Three.js Interactive 3D Visualization
   
   Part 1: Scene Setup & Engine Geometry
   ======================================== */

/* ========================================
   GLOBAL CONFIGURATION & STATE
   ======================================== */

const CONFIG = {
    scene: {
        background: 0x0a0f1a,
        fogColor: 0x0a0f1a,
        fogNear: 5,
        fogFar: 200,
    },
    camera: {
        fov: 45,
        aspect: window.innerWidth / window.innerHeight,
        near: 0.1,
        far: 2000,
        position: { x: 0, y: 15, z: 25 },
    },
    lights: {
        ambient: { intensity: 0.4, color: 0xffffff },
        directional: { intensity: 1.2, color: 0xffffff, position: { x: 20, y: 30, z: 20 } },
        point1: { intensity: 0.8, color: 0x00d4ff, position: { x: -15, y: 10, z: 15 } },
        point2: { intensity: 0.6, color: 0xff6600, position: { x: 15, y: 5, z: -15 } },
    },
    engine: {
        scale: 1.0,
        rpm: 0,
        maxRpm: 30000,
        targetRpm: 0,
        temperature: 0,
        maxTemp: 1400,
        airflow: 0,
        maxAirflow: 500,
        fuelFlow: 0,
        maxFuelFlow: 1000,
    },
    animation: {
        explodedViewProgress: 0,
        autoRotate: false,
        isExploded: false,
    },
};

// Engine state management
const ENGINE_STATE = {
    running: false,
    exploded: false,
    lastUpdateTime: Date.now(),
    deltaTime: 0,
};

// Component references for highlighting
const COMPONENT_REFS = {};

// Three.js scene objects
let scene, camera, renderer, controls;
let engineGroup, fanGroup, compressorGroup, combustorGroup, turbineGroup;
let particleSystem;

// Raycasting and selection
let raycaster, mouse;
const selectedMeshes = new Set();
let hoveredComponent = null;
let tooltipElement = null;

// Performance monitoring
const PERF = {
    frameCount: 0,
    fps: 0,
    lastFpsUpdate: Date.now(),
    meshCount: 0,
    drawCalls: 0,
    renderTime: 0,
};

// Material cache for optimization
const MATERIALS_CACHE = {};

/* ========================================
   INITIALIZATION
   ======================================== */

function init() {
    console.log('Initializing Boeing Aeroengine Explorer...');
    
    // Scene setup
    createScene();
    createCamera();
    createRenderer();
    createLighting();
    createEngine();
    setupControls();
    setupRaycasting();
    setupEventListeners();
    setupUIEventListeners();
    createTooltip();
    
    // Start animation loop
    animate();
    
    console.log('✓ Initialization complete');
}

/* ========================================
   SCENE CREATION
   ======================================== */

function createScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(CONFIG.scene.background);
    scene.fog = new THREE.Fog(
        CONFIG.scene.fogColor,
        CONFIG.scene.fogNear,
        CONFIG.scene.fogFar
    );
}

/* ========================================
   CAMERA SETUP
   ======================================== */

function createCamera() {
    const { fov, aspect, near, far, position } = CONFIG.camera;
    
    camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(0, 0, 0);
}

/* ========================================
   RENDERER SETUP
   ======================================== */

function createRenderer() {
    const canvas = document.getElementById('canvas-container');
    
    renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
    });
    
    renderer.setSize(window.innerWidth - (2 * 320 + 3 * 16), window.innerHeight - 32);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    
    canvas.appendChild(renderer.domElement);
    
    // Handle window resize
    window.addEventListener('resize', onWindowResize, false);
}

/* ========================================
   LIGHTING SETUP
   ======================================== */

function createLighting() {
    // Ambient light
    const ambient = new THREE.AmbientLight(
        CONFIG.lights.ambient.color,
        CONFIG.lights.ambient.intensity
    );
    scene.add(ambient);
    
    // Directional light (sun)
    const directional = new THREE.DirectionalLight(
        CONFIG.lights.directional.color,
        CONFIG.lights.directional.intensity
    );
    const { x, y, z } = CONFIG.lights.directional.position;
    directional.position.set(x, y, z);
    directional.castShadow = true;
    directional.shadow.mapSize.width = 2048;
    directional.shadow.mapSize.height = 2048;
    directional.shadow.camera.far = 100;
    directional.shadow.camera.left = -50;
    directional.shadow.camera.right = 50;
    directional.shadow.camera.top = 50;
    directional.shadow.camera.bottom = -50;
    scene.add(directional);
    
    // Point light 1 (cyan)
    const point1 = new THREE.PointLight(
        CONFIG.lights.point1.color,
        CONFIG.lights.point1.intensity
    );
    point1.position.set(
        CONFIG.lights.point1.position.x,
        CONFIG.lights.point1.position.y,
        CONFIG.lights.point1.position.z
    );
    scene.add(point1);
    
    // Point light 2 (orange)
    const point2 = new THREE.PointLight(
        CONFIG.lights.point2.color,
        CONFIG.lights.point2.intensity
    );
    point2.position.set(
        CONFIG.lights.point2.position.x,
        CONFIG.lights.point2.position.y,
        CONFIG.lights.point2.position.z
    );
    scene.add(point2);
}

/* ========================================
   ENGINE CREATION
   ======================================== */

function createEngine() {
    engineGroup = new THREE.Group();
    engineGroup.name = 'Engine';
    
    // Create engine components
    createFan();
    createCompressors();
    createCombustor();
    createTurbines();
    createShaft();
    createNacelle();
    createExhaust();
    
    // Add particle system for airflow
    createParticleSystem();
    
    scene.add(engineGroup);
    
    // Count meshes
    scene.traverse(obj => {
        if (obj.isMesh) PERF.meshCount++;
    });
}

/* ========================================
   ENGINE COMPONENT: FAN
   ======================================== */

function createFan() {
    fanGroup = new THREE.Group();
    fanGroup.name = 'Fan';
    fanGroup.position.z = -12;
    
    // Fan hub (central cylinder)
    const hubGeometry = new THREE.CylinderGeometry(1.5, 1.5, 2, 32);
    const hubMaterial = new THREE.MeshStandardMaterial({
        color: 0x1a2d4d,
        metalness: 0.8,
        roughness: 0.2,
        emissive: 0x00d4ff,
        emissiveIntensity: 0.3,
    });
    const hub = new THREE.Mesh(hubGeometry, hubMaterial);
    hub.castShadow = true;
    hub.receiveShadow = true;
    fanGroup.add(hub);
    
    // Fan blades
    const bladeCount = 24;
    for (let i = 0; i < bladeCount; i++) {
        const blade = createFanBlade();
        blade.rotation.z = (i / bladeCount) * Math.PI * 2;
        fanGroup.add(blade);
    }
    
    COMPONENT_REFS.fan = {
        group: fanGroup,
        originalPosition: new THREE.Vector3(0, 0, -12),
        color: 0x00d4ff,
    };
    
    engineGroup.add(fanGroup);
}

function createFanBlade() {
    const geometry = new THREE.BoxGeometry(2.5, 0.3, 0.5);
    const material = new THREE.MeshStandardMaterial({
        color: 0x1a3d5d,
        metalness: 0.7,
        roughness: 0.3,
    });
    
    const blade = new THREE.Mesh(geometry, material);
    blade.position.x = 2;
    blade.position.y = 3.5;
    blade.castShadow = true;
    blade.receiveShadow = true;
    
    return blade;
}

/* ========================================
   ENGINE COMPONENT: COMPRESSORS
   ======================================== */

function createCompressors() {
    compressorGroup = new THREE.Group();
    compressorGroup.name = 'Compressors';
    
    // Low-Pressure Compressor (LPC)
    const lpc = createCompressorStage(0, 'LPC', 8, 0x00ff88);
    lpc.position.z = -8;
    compressorGroup.add(lpc);
    
    // High-Pressure Compressor (HPC)
    const hpc = createCompressorStage(1, 'HPC', 14, 0xffaa00);
    hpc.position.z = -2;
    compressorGroup.add(hpc);
    
    COMPONENT_REFS.lpc = {
        group: lpc,
        originalPosition: new THREE.Vector3(0, 0, -8),
        color: 0x00ff88,
    };
    
    COMPONENT_REFS.hpc = {
        group: hpc,
        originalPosition: new THREE.Vector3(0, 0, -2),
        color: 0xffaa00,
    };
    
    engineGroup.add(compressorGroup);
}

function createCompressorStage(stage, name, bladeCount, color) {
    const stageGroup = new THREE.Group();
    stageGroup.name = name;
    
    // Rotor hub
    const hubGeometry = new THREE.CylinderGeometry(1.2, 1.2, 1.5, 32);
    const hubMaterial = new THREE.MeshStandardMaterial({
        color: 0x0d1a2e,
        metalness: 0.9,
        roughness: 0.1,
        emissive: color,
        emissiveIntensity: 0.2,
    });
    const hub = new THREE.Mesh(hubGeometry, hubMaterial);
    hub.castShadow = true;
    hub.receiveShadow = true;
    stageGroup.add(hub);
    
    // Rotor blades
    for (let i = 0; i < bladeCount; i++) {
        const blade = new THREE.Mesh(
            new THREE.BoxGeometry(1.8, 0.15, 0.4),
            new THREE.MeshStandardMaterial({
                color: 0x1a2d4d,
                metalness: 0.8,
                roughness: 0.2,
            })
        );
        blade.position.x = 1.5;
        blade.position.y = 1.8;
        blade.rotation.z = (i / bladeCount) * Math.PI * 2;
        blade.castShadow = true;
        blade.receiveShadow = true;
        stageGroup.add(blade);
    }
    
    // Stator vanes
    const vaneCount = bladeCount + 4;
    for (let i = 0; i < vaneCount; i++) {
        const vane = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 0.1, 0.35),
            new THREE.MeshStandardMaterial({
                color: 0x2a3d5d,
                metalness: 0.6,
                roughness: 0.4,
            })
        );
        vane.position.x = 1.3;
        vane.position.y = 2.2;
        vane.rotation.z = (i / vaneCount) * Math.PI * 2;
        vane.castShadow = true;
        vane.receiveShadow = true;
        stageGroup.add(vane);
    }
    
    return stageGroup;
}

/* ========================================
   ENGINE COMPONENT: COMBUSTOR
   ======================================== */

function createCombustor() {
    const combustorGroup = new THREE.Group();
    combustorGroup.name = 'Combustor';
    combustorGroup.position.z = 0;
    
    // Combustor can
    const canGeometry = new THREE.CylinderGeometry(2, 1.8, 3, 32);
    const canMaterial = new THREE.MeshStandardMaterial({
        color: 0x3d1a0a,
        metalness: 0.7,
        roughness: 0.3,
        emissive: 0xff4444,
        emissiveIntensity: 0.4,
    });
    const can = new THREE.Mesh(canGeometry, canMaterial);
    can.castShadow = true;
    can.receiveShadow = true;
    combustorGroup.add(can);
    
    // Flame visualization - Inner flame (core)
    const innerFlameGeometry = new THREE.SphereGeometry(0.8, 16, 16);
    const innerFlameMaterial = new THREE.MeshBasicMaterial({
        color: 0xffaa00,
        transparent: true,
        opacity: 0.5,
    });
    const innerFlame = new THREE.Mesh(innerFlameGeometry, innerFlameMaterial);
    innerFlame.position.z = 0.5;
    innerFlame.name = 'innerFlame';
    combustorGroup.add(innerFlame);
    
    // Flame visualization - Outer glow (halo)
    const outerFlameGeometry = new THREE.SphereGeometry(1.5, 16, 16);
    const outerFlameMaterial = new THREE.MeshBasicMaterial({
        color: 0xff6600,
        transparent: true,
        opacity: 0.2,
    });
    const outerFlame = new THREE.Mesh(outerFlameGeometry, outerFlameMaterial);
    outerFlame.position.z = 0.5;
    outerFlame.name = 'outerFlame';
    combustorGroup.add(outerFlame);
    
    COMPONENT_REFS.combustor = {
        group: combustorGroup,
        originalPosition: new THREE.Vector3(0, 0, 0),
        color: 0xff4444,
        flames: {
            inner: innerFlame,
            outer: outerFlame,
        },
        animationPhase: 0,
    };
    
    engineGroup.add(combustorGroup);
}

/* ========================================
   ENGINE COMPONENT: TURBINES
   ======================================== */

function createTurbines() {
    turbineGroup = new THREE.Group();
    turbineGroup.name = 'Turbines';
    
    // High-Pressure Turbine (HPT)
    const hpt = createTurbineStage('HPT', 12, 0xff6600);
    hpt.position.z = 3;
    turbineGroup.add(hpt);
    
    // Low-Pressure Turbine (LPT)
    const lpt = createTurbineStage('LPT', 10, 0xff00aa);
    lpt.position.z = 7;
    turbineGroup.add(lpt);
    
    COMPONENT_REFS.hpt = {
        group: hpt,
        originalPosition: new THREE.Vector3(0, 0, 3),
        color: 0xff6600,
    };
    
    COMPONENT_REFS.lpt = {
        group: lpt,
        originalPosition: new THREE.Vector3(0, 0, 7),
        color: 0xff00aa,
    };
    
    engineGroup.add(turbineGroup);
}

function createTurbineStage(name, bladeCount, color) {
    const stageGroup = new THREE.Group();
    stageGroup.name = name;
    
    // Rotor hub
    const hubGeometry = new THREE.CylinderGeometry(1.1, 1.1, 1.2, 32);
    const hubMaterial = new THREE.MeshStandardMaterial({
        color: 0x0d0d0d,
        metalness: 0.9,
        roughness: 0.1,
        emissive: color,
        emissiveIntensity: 0.3,
    });
    const hub = new THREE.Mesh(hubGeometry, hubMaterial);
    hub.castShadow = true;
    hub.receiveShadow = true;
    stageGroup.add(hub);
    
    // Turbine blades (curved)
    for (let i = 0; i < bladeCount; i++) {
        const blade = new THREE.Mesh(
            new THREE.BoxGeometry(2, 0.2, 0.3),
            new THREE.MeshStandardMaterial({
                color: 0x1a1a1a,
                metalness: 0.85,
                roughness: 0.25,
            })
        );
        blade.position.x = 1.8;
        blade.position.y = 1.5;
        blade.rotation.z = (i / bladeCount) * Math.PI * 2;
        blade.castShadow = true;
        blade.receiveShadow = true;
        stageGroup.add(blade);
    }
    
    // Stator shroud
    const shroudGeometry = new THREE.CylinderGeometry(2.5, 2.5, 1.2, 32);
    const shroudMaterial = new THREE.MeshStandardMaterial({
        color: 0x0a0a0a,
        metalness: 0.7,
        roughness: 0.3,
    });
    const shroud = new THREE.Mesh(shroudGeometry, shroudMaterial);
    shroud.position.z = 0;
    shroud.castShadow = true;
    shroud.receiveShadow = true;
    stageGroup.add(shroud);
    
    return stageGroup;
}

/* ========================================
   ENGINE COMPONENT: SHAFT & STRUCTURE
   ======================================== */

function createShaft() {
    const shaftGroup = new THREE.Group();
    shaftGroup.name = 'Shaft';
    
    // Main rotor shaft
    const shaftGeometry = new THREE.CylinderGeometry(0.4, 0.4, 25, 16);
    const shaftMaterial = new THREE.MeshStandardMaterial({
        color: 0x0a0a0a,
        metalness: 1.0,
        roughness: 0.0,
        emissive: 0x333333,
    });
    const shaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    shaft.position.z = -2;
    shaftGroup.add(shaft);
    
    COMPONENT_REFS.shaft = {
        group: shaftGroup,
        originalPosition: new THREE.Vector3(0, 0, -2),
        color: 0x333333,
    };
    
    engineGroup.add(shaftGroup);
}

/* ========================================
   ENGINE COMPONENT: NACELLE
   ======================================== */

function createNacelle() {
    const nacelleGroup = new THREE.Group();
    nacelleGroup.name = 'Nacelle';
    
    // Outer cowl (upper half - simulating cutaway)
    const cowlGeometry = new THREE.LatheGeometry(
        [
            new THREE.Vector2(0, 0),
            new THREE.Vector2(3.5, -1),
            new THREE.Vector2(3.8, 0),
            new THREE.Vector2(3.8, 8),
            new THREE.Vector2(3.5, 10),
            new THREE.Vector2(0, 10),
        ],
        64,
        0,
        Math.PI // Only half (cutaway view)
    );
    
    const cowlMaterial = new THREE.MeshStandardMaterial({
        color: 0x1a2d4d,
        metalness: 0.6,
        roughness: 0.4,
        side: THREE.DoubleSide,
    });
    const cowl = new THREE.Mesh(cowlGeometry, cowlMaterial);
    cowl.castShadow = true;
    cowl.receiveShadow = true;
    cowl.position.z = -5;
    nacelleGroup.add(cowl);
    
    // Cutaway plane (for visual effect)
    const cutawayGeometry = new THREE.PlaneGeometry(8, 12);
    const cutawayMaterial = new THREE.MeshStandardMaterial({
        color: 0x0a0f1a,
        metalness: 0.3,
        roughness: 0.7,
        emissive: 0x00d4ff,
        emissiveIntensity: 0.1,
    });
    const cutaway = new THREE.Mesh(cutawayGeometry, cutawayMaterial);
    cutaway.rotation.y = Math.PI / 2;
    cutaway.position.set(-4, 0, 2.5);
    nacelleGroup.add(cutaway);
    
    engineGroup.add(nacelleGroup);
}

/* ========================================
   ENGINE COMPONENT: EXHAUST
   ======================================== */

function createExhaust() {
    const exhaustGroup = new THREE.Group();
    exhaustGroup.name = 'Exhaust Nozzle';
    exhaustGroup.position.z = 12;
    
    // Exhaust cone
    const exhaustGeometry = new THREE.ConeGeometry(2, 3, 32);
    const exhaustMaterial = new THREE.MeshStandardMaterial({
        color: 0x0d0d0d,
        metalness: 0.9,
        roughness: 0.1,
        emissive: 0x8888ff,
        emissiveIntensity: 0.2,
    });
    const exhaust = new THREE.Mesh(exhaustGeometry, exhaustMaterial);
    exhaust.castShadow = true;
    exhaust.receiveShadow = true;
    exhaustGroup.add(exhaust);
    
    COMPONENT_REFS.nozzle = {
        group: exhaustGroup,
        originalPosition: new THREE.Vector3(0, 0, 12),
        color: 0x8888ff,
    };
    
    engineGroup.add(exhaustGroup);
}

/* ========================================
   PARTICLE SYSTEM (Airflow)
   ======================================== */

function createParticleSystem() {
    const particleCount = 800; // Increased for better visualization
    const geometry = new THREE.BufferGeometry();
    
    const positions = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);
    const baseVelocities = new Float32Array(particleCount * 3);
    const rotationalVelocities = new Float32Array(particleCount * 3);
    
    for (let i = 0; i < particleCount; i++) {
        // Initial position spread
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * 3.5;
        
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 3;
        positions[i * 3 + 2] = Math.random() * 25 - 12;
        
        // Base velocities (primary airflow)
        const speed = Math.random() * 0.08 + 0.05;
        baseVelocities[i * 3] = (Math.random() - 0.5) * speed * 0.3;
        baseVelocities[i * 3 + 1] = (Math.random() - 0.5) * speed * 0.2;
        baseVelocities[i * 3 + 2] = speed;
        
        // Copy base to working velocities
        velocities[i * 3] = baseVelocities[i * 3];
        velocities[i * 3 + 1] = baseVelocities[i * 3 + 1];
        velocities[i * 3 + 2] = baseVelocities[i * 3 + 2];
        
        // Rotational velocities for swirl effect
        rotationalVelocities[i * 3] = (Math.random() - 0.5) * 0.003;
        rotationalVelocities[i * 3 + 1] = (Math.random() - 0.5) * 0.003;
        rotationalVelocities[i * 3 + 2] = Math.random() * 0.002;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.userData.velocities = velocities;
    geometry.userData.baseVelocities = baseVelocities;
    geometry.userData.rotationalVelocities = rotationalVelocities;
    
    const material = new THREE.PointsMaterial({
        color: 0x00d4ff,
        size: 0.12,
        transparent: true,
        opacity: 0.5,
        sizeAttenuation: true,
        sizeRange: [0.5, 4],
    });
    
    particleSystem = new THREE.Points(geometry, material);
    engineGroup.add(particleSystem);
}

/* ========================================
   CONTROLS & INTERACTION
   ======================================== */

function setupControls() {
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.enableZoom = true;
    controls.autoRotate = CONFIG.animation.autoRotate;
    controls.autoRotateSpeed = 2;
    controls.minDistance = 20;
    controls.maxDistance = 100;
}

/* ========================================
   RAYCASTING SETUP
   ======================================== */

function setupRaycasting() {
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();
    
    // Set raycaster parameters for precision
    raycaster.near = 1;
    raycaster.far = 2000;
}

function createTooltip() {
    tooltipElement = document.createElement('div');
    tooltipElement.style.cssText = `
        position: fixed;
        background: rgba(15, 21, 32, 0.95);
        backdrop-filter: blur(20px);
        border: 1px solid rgba(0, 212, 255, 0.3);
        border-radius: 8px;
        padding: 8px 12px;
        font-size: 12px;
        color: #e8f0ff;
        pointer-events: none;
        z-index: 1000;
        display: none;
        font-family: 'IBM Plex Mono', monospace;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
        white-space: nowrap;
    `;
    document.body.appendChild(tooltipElement);
}

function updateTooltip(event, text) {
    if (!text) {
        tooltipElement.style.display = 'none';
        return;
    }
    
    tooltipElement.textContent = text;
    tooltipElement.style.display = 'block';
    tooltipElement.style.left = (event.clientX + 15) + 'px';
    tooltipElement.style.top = (event.clientY + 15) + 'px';
}

function hideTooltip() {
    tooltipElement.style.display = 'none';
}

/* ========================================
   EVENT LISTENERS
   ======================================== */

function setupEventListeners() {
    // Window resize
    window.addEventListener('resize', onWindowResize);
    
    // Mouse interaction for component highlighting
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('click', onMouseClick);
}

function setupUIEventListeners() {
    // Engine control buttons
    document.getElementById('startBtn').addEventListener('click', () => {
        startEngine();
    });
    
    document.getElementById('stopBtn').addEventListener('click', () => {
        stopEngine();
    });
    
    // Visualization controls
    document.getElementById('explodedViewBtn').addEventListener('click', () => {
        toggleExplodedView();
    });
    
    document.getElementById('resetCameraBtn').addEventListener('click', () => {
        resetCamera();
    });
    
    document.getElementById('autoRotateBtn').addEventListener('click', () => {
        toggleAutoRotate();
    });
    
    // Component tags interaction
    document.querySelectorAll('.component-tag').forEach(tag => {
        tag.addEventListener('click', (e) => {
            const component = e.currentTarget.getAttribute('data-component');
            highlightComponent(component);
        });
    });
}

function onWindowResize() {
    const width = window.innerWidth - (2 * 320 + 3 * 16);
    const height = window.innerHeight - 32;
    
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
}

function onMouseMove(event) {
    // Calculate mouse position in normalized device coordinates
    const canvas = renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    
    // Only perform raycasting in viewport area
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
        hideTooltip();
        return;
    }
    
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    // Update raycaster
    raycaster.setFromCamera(mouse, camera);
    
    // Get all meshes in the scene
    const meshes = [];
    engineGroup.traverse((obj) => {
        if (obj.isMesh) meshes.push(obj);
    });
    
    // Perform raycasting
    const intersects = raycaster.intersectObjects(meshes, true);
    
    // Clear previous hover state
    if (hoveredComponent && hoveredComponent.group) {
        hoveredComponent.group.traverse(obj => {
            if (obj.isMesh && obj.material) {
                obj.material.emissiveIntensity = 0.2;
            }
        });
    }
    
    if (intersects.length > 0) {
        // Find which component was hit
        let hitComponent = null;
        const hitObject = intersects[0].object;
        
        // Traverse up the hierarchy to find the component
        for (const [name, ref] of Object.entries(COMPONENT_REFS)) {
            if (ref.group && ref.group.children.length > 0) {
                const isChild = ref.group.children.some(child => 
                    child === hitObject || child.children.some(grandChild => 
                        grandChild === hitObject
                    )
                );
                if (isChild || ref.group.children.includes(hitObject)) {
                    hitComponent = name;
                    break;
                }
            }
        }
        
        if (hitComponent && COMPONENT_REFS[hitComponent]) {
            hoveredComponent = { name: hitComponent, ...COMPONENT_REFS[hitComponent] };
            
            // Highlight hovered component
            hoveredComponent.group.traverse(obj => {
                if (obj.isMesh && obj.material) {
                    obj.material.emissiveIntensity = 0.5;
                }
            });
            
            // Show tooltip
            const info = getComponentInfo(hitComponent);
            updateTooltip(event, info.name);
            
            // Change cursor
            canvas.style.cursor = 'pointer';
        } else {
            hideTooltip();
            canvas.style.cursor = 'default';
        }
    } else {
        hideTooltip();
        canvas.style.cursor = 'default';
    }
}

function onMouseClick(event) {
    // Calculate mouse position in normalized device coordinates
    const canvas = renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    
    // Check if click was in viewport
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
        return;
    }
    
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    // Update raycaster
    raycaster.setFromCamera(mouse, camera);
    
    // Get all meshes
    const meshes = [];
    engineGroup.traverse((obj) => {
        if (obj.isMesh) meshes.push(obj);
    });
    
    // Perform raycasting
    const intersects = raycaster.intersectObjects(meshes, true);
    
    if (intersects.length > 0) {
        const hitObject = intersects[0].object;
        
        // Find which component was clicked
        for (const [name, ref] of Object.entries(COMPONENT_REFS)) {
            if (ref.group && ref.group.children.length > 0) {
                const isChild = ref.group.children.some(child => 
                    child === hitObject || child.children.some(grandChild => 
                        grandChild === hitObject
                    )
                );
                if (isChild || ref.group.children.includes(hitObject)) {
                    // Highlight the selected component
                    highlightComponent(name);
                    
                    // Zoom to component
                    zoomToComponent(name);
                    break;
                }
            }
        }
    }
}

function zoomToComponent(componentName) {
    const ref = COMPONENT_REFS[componentName];
    if (!ref || !ref.group) return;
    
    // Calculate bounding box of component
    const box = new THREE.Box3().setFromObject(ref.group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    
    // Animate camera to look at component
    const maxDim = Math.max(size.x, size.y, size.z);
    const fov = camera.fov * (Math.PI / 180);
    let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2));
    
    // Add some padding
    cameraZ *= 1.5;
    
    // Smoothly animate camera
    animateCamera(
        camera.position,
        new THREE.Vector3(center.x, center.y + 5, center.z + cameraZ)
    );
}

/* ========================================
   ENGINE CONTROL FUNCTIONS
   ======================================== */

function startEngine() {
    ENGINE_STATE.running = true;
    CONFIG.engine.targetRpm = CONFIG.engine.maxRpm;
    updateUIStatus('RUNNING', true);
    console.log('Engine started');
}

function stopEngine() {
    ENGINE_STATE.running = false;
    CONFIG.engine.targetRpm = 0;
    updateUIStatus('STANDBY', false);
    console.log('Engine stopped');
}

function toggleExplodedView() {
    ENGINE_STATE.exploded = !ENGINE_STATE.exploded;
    console.log('Exploded view:', ENGINE_STATE.exploded);
}

function resetCamera() {
    camera.position.set(
        CONFIG.camera.position.x,
        CONFIG.camera.position.y,
        CONFIG.camera.position.z
    );
    camera.lookAt(0, 0, 0);
    controls.reset();
}

function toggleAutoRotate() {
    CONFIG.animation.autoRotate = !CONFIG.animation.autoRotate;
    controls.autoRotate = CONFIG.animation.autoRotate;
}

/* ========================================
   COMPONENT HIGHLIGHTING
   ======================================== */

function highlightComponent(componentName) {
    const ref = COMPONENT_REFS[componentName];
    if (!ref) return;
    
    // Update component info panel
    const infoPanel = document.getElementById('componentInfo');
    const info = getComponentInfo(componentName);
    infoPanel.innerHTML = `
        <div style="text-align: left;">
            <h3 style="color: #00d4ff; margin-bottom: 0.5rem; font-size: 1rem;">${info.name}</h3>
            <p style="font-size: 0.85rem; color: #a8b8d8; line-height: 1.5; margin: 0;">${info.description}</p>
        </div>
    `;
    
    // Highlight the component (implement material change)
    ref.group.traverse(obj => {
        if (obj.isMesh && obj.material) {
            obj.material.emissiveIntensity = 0.7;
        }
    });
    
    // Reset other components
    Object.entries(COMPONENT_REFS).forEach(([key, value]) => {
        if (key !== componentName && value.group) {
            value.group.traverse(obj => {
                if (obj.isMesh && obj.material) {
                    obj.material.emissiveIntensity = 0.2;
                }
            });
        }
    });
}

function getComponentInfo(component) {
    const info = {
        fan: {
            name: 'Fan',
            description: '24-blade fan assembly. Draws air and directs it through bypass duct and core compressor.',
        },
        lpc: {
            name: 'Low-Pressure Compressor',
            description: '8-stage axial compressor. Boosts air pressure to ~3:1 ratio.',
        },
        hpc: {
            name: 'High-Pressure Compressor',
            description: '14-stage compressor achieving 27:1 compression ratio.',
        },
        combustor: {
            name: 'Combustor',
            description: 'Mixes compressed air with fuel and ignites the mixture.',
        },
        hpt: {
            name: 'High-Pressure Turbine',
            description: '12-stage turbine. Extracts energy from hot gases to drive HPC.',
        },
        lpt: {
            name: 'Low-Pressure Turbine',
            description: '10-stage turbine. Drives fan and LPC with remaining energy.',
        },
        nozzle: {
            name: 'Exhaust Nozzle',
            description: 'Converging nozzle accelerates exhaust gases for thrust.',
        },
        shaft: {
            name: 'Main Rotor Shaft',
            description: 'Connects all rotating components in the engine core.',
        },
    };
    
    return info[component] || { name: 'Unknown', description: 'No information available' };
}

/* ========================================
   UI UPDATE FUNCTIONS
   ======================================== */

function updateUIStatus(statusText, isRunning) {
    document.getElementById('statusText').textContent = statusText;
    const light = document.getElementById('statusLight');
    light.classList.toggle('active', isRunning);
}

function updateMetrics() {
    // RPM
    const rpmFill = (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * 100;
    document.getElementById('rpmValue').textContent = Math.round(CONFIG.engine.rpm).toLocaleString();
    document.getElementById('rpmFill').style.width = rpmFill + '%';
    
    // Temperature
    const tempFill = (CONFIG.engine.temperature / CONFIG.engine.maxTemp) * 100;
    document.getElementById('tempValue').textContent = Math.round(CONFIG.engine.temperature);
    document.getElementById('tempFill').style.width = tempFill + '%';
    
    // Airflow
    const airflowFill = (CONFIG.engine.airflow / CONFIG.engine.maxAirflow) * 100;
    document.getElementById('airflowValue').textContent = CONFIG.engine.airflow.toFixed(1);
    document.getElementById('airflowFill').style.width = airflowFill + '%';
    
    // Fuel Flow
    const fuelFill = (CONFIG.engine.fuelFlow / CONFIG.engine.maxFuelFlow) * 100;
    document.getElementById('fuelValue').textContent = Math.round(CONFIG.engine.fuelFlow);
    document.getElementById('fuelFill').style.width = fuelFill + '%';
}

function updatePerformanceGauges() {
    const thrust = (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * 100;
    const efficiency = Math.max(0, Math.min(100, 85 - (CONFIG.engine.temperature / CONFIG.engine.maxTemp) * 30));
    
    document.querySelector('#thrustGauge .gauge-value').textContent = thrust.toFixed(0) + ' %';
    document.querySelector('#thrustGauge .gauge-fill').style.width = thrust + '%';
    
    document.querySelector('#efficiencyGauge .gauge-value').textContent = efficiency.toFixed(0) + ' %';
    document.querySelector('#efficiencyGauge .gauge-fill').style.width = efficiency + '%';
}

function updateFPSCounter() {
    PERF.frameCount++;
    const now = Date.now();
    
    if (now - PERF.lastFpsUpdate > 1000) {
        PERF.fps = PERF.frameCount;
        PERF.frameCount = 0;
        PERF.lastFpsUpdate = now;
        
        // Display FPS with color coding
        const fpsElement = document.getElementById('fpsCounter');
        let fpsColor = '#00ff88'; // Green
        if (PERF.fps < 45) {
            fpsColor = '#ffaa00'; // Orange
        }
        if (PERF.fps < 30) {
            fpsColor = '#ff4444'; // Red
        }
        
        fpsElement.textContent = 'FPS: ' + PERF.fps;
        fpsElement.style.color = fpsColor;
        fpsElement.style.textShadow = '0 0 8px ' + fpsColor;
    }
}

function getPerformanceStats() {
    const stats = {
        fps: PERF.fps,
        meshCount: PERF.meshCount,
        particles: 800,
        memory: performance.memory ? {
            used: (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB',
            limit: (performance.memory.jsHeapSizeLimit / 1048576).toFixed(1) + ' MB',
        } : null,
        camera: {
            position: `(${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(1)}, ${camera.position.z.toFixed(1)})`,
            lookAt: `(0, 0, 0)`,
        },
        renderer: {
            pixelRatio: renderer.getPixelRatio(),
            antialias: renderer.antialias,
        },
    };
    
    return stats;
}

/* ========================================
   CAMERA ANIMATION
   ======================================== */

let cameraAnimationActive = false;
let cameraAnimationProgress = 0;
const cameraAnimationDuration = 1000; // milliseconds
let cameraAnimationStart = 0;
let cameraAnimationFromPos = new THREE.Vector3();
let cameraAnimationToPos = new THREE.Vector3();

function animateCamera(fromPos, toPos) {
    cameraAnimationFromPos.copy(fromPos);
    cameraAnimationToPos.copy(toPos);
    cameraAnimationActive = true;
    cameraAnimationProgress = 0;
    cameraAnimationStart = Date.now();
}

function updateCameraAnimation() {
    if (!cameraAnimationActive) return;
    
    const elapsed = Date.now() - cameraAnimationStart;
    const progress = Math.min(elapsed / cameraAnimationDuration, 1);
    
    // Easing function (ease-out cubic)
    const easing = 1 - Math.pow(1 - progress, 3);
    
    camera.position.lerpVectors(cameraAnimationFromPos, cameraAnimationToPos, easing);
    
    if (progress >= 1) {
        cameraAnimationActive = false;
        camera.position.copy(cameraAnimationToPos);
    }
}

/* ========================================
   ANIMATION & UPDATE LOOP
   ======================================== */

function update() {
    // Calculate delta time
    const now = Date.now();
    ENGINE_STATE.deltaTime = (now - ENGINE_STATE.lastUpdateTime) / 1000;
    ENGINE_STATE.lastUpdateTime = now;
    
    // Update camera animation
    updateCameraAnimation();
    
    // Engine RPM simulation
    if (ENGINE_STATE.running) {
        CONFIG.engine.rpm += (CONFIG.engine.targetRpm - CONFIG.engine.rpm) * 0.02;
        CONFIG.engine.temperature = (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * CONFIG.engine.maxTemp;
        CONFIG.engine.airflow = (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * CONFIG.engine.maxAirflow;
        CONFIG.engine.fuelFlow = (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * CONFIG.engine.maxFuelFlow;
    } else {
        CONFIG.engine.rpm *= 0.98;
        CONFIG.engine.temperature *= 0.97;
        CONFIG.engine.airflow *= 0.97;
        CONFIG.engine.fuelFlow *= 0.97;
    }
    
    // Rotate engine components
    if (fanGroup) {
        fanGroup.rotation.z += (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * 0.15;
    }
    
    if (compressorGroup) {
        compressorGroup.rotation.z += (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * 0.12;
    }
    
    if (turbineGroup) {
        turbineGroup.rotation.z += (CONFIG.engine.rpm / CONFIG.engine.maxRpm) * 0.1;
    }
    
    // Update particles and flames
    if (particleSystem) {
        updateParticles();
    }
    
    // Update flame animations
    updateFlameAnimation();
    
    // Handle exploded view
    if (ENGINE_STATE.exploded) {
        CONFIG.animation.explodedViewProgress = Math.min(1, CONFIG.animation.explodedViewProgress + 0.03);
    } else {
        CONFIG.animation.explodedViewProgress = Math.max(0, CONFIG.animation.explodedViewProgress - 0.03);
    }
    
    applyExplodedViewTransform();
    
    // Update UI
    updateMetrics();
    updatePerformanceGauges();
    updateFPSCounter();
}

function updateParticles() {
    const positions = particleSystem.geometry.attributes.position.array;
    const velocities = particleSystem.geometry.userData.velocities;
    const baseVelocities = particleSystem.geometry.userData.baseVelocities;
    const rotationalVelocities = particleSystem.geometry.userData.rotationalVelocities;
    
    const speedFactor = CONFIG.engine.rpm / CONFIG.engine.maxRpm;
    
    for (let i = 0; i < positions.length; i += 3) {
        const idx = i / 3;
        
        // Apply base velocity with speed factor
        velocities[i] = baseVelocities[i] * speedFactor;
        velocities[i + 1] = baseVelocities[i + 1] * speedFactor;
        velocities[i + 2] = baseVelocities[i + 2] * speedFactor;
        
        // Apply rotational effect (swirl around Z axis)
        const x = positions[i];
        const y = positions[i + 1];
        const rotSpeed = rotationalVelocities[i] * speedFactor * 0.5;
        
        // Rotational velocity tangential components
        velocities[i] += -y * rotSpeed * 0.02;
        velocities[i + 1] += x * rotSpeed * 0.02;
        
        // Update position
        positions[i] += velocities[i];
        positions[i + 1] += velocities[i + 1];
        positions[i + 2] += velocities[i + 2];
        
        // Convergence effect (particles move toward center axis)
        const distFromAxis = Math.sqrt(positions[i] * positions[i] + positions[i + 1] * positions[i + 1]);
        if (distFromAxis > 2) {
            const angle = Math.atan2(positions[i + 1], positions[i]);
            const convergence = Math.min(0.02 * speedFactor, distFromAxis - 1.5);
            positions[i] -= Math.cos(angle) * convergence;
            positions[i + 1] -= Math.sin(angle) * convergence;
        }
        
        // Reset particle if it exits engine
        if (positions[i + 2] > 15 || positions[i + 2] < -12) {
            // Restart from fan intake
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() * 2;
            positions[i] = Math.cos(angle) * radius;
            positions[i + 1] = (Math.random() - 0.5) * 2;
            positions[i + 2] = -12 + Math.random() * 0.5;
        }
        
        // Boundary conditions - prevent particles from flying too far radially
        const radialDist = Math.sqrt(positions[i] * positions[i] + positions[i + 1] * positions[i + 1]);
        if (radialDist > 4.5) {
            const angle = Math.atan2(positions[i + 1], positions[i]);
            positions[i] = Math.cos(angle) * 4.5;
            positions[i + 1] = Math.sin(angle) * 4.5;
        }
    }
    
    particleSystem.geometry.attributes.position.needsUpdate = true;
    
    // Update particle opacity and size based on engine state
    const opacity = ENGINE_STATE.running ? Math.min(0.7, speedFactor * 0.9) : 0.05;
    particleSystem.material.opacity = opacity;
    particleSystem.material.size = 0.08 + speedFactor * 0.1;
}

function updateFlameAnimation() {
    const combustorRef = COMPONENT_REFS.combustor;
    if (!combustorRef) return;
    
    const speedFactor = CONFIG.engine.rpm / CONFIG.engine.maxRpm;
    combustorRef.animationPhase += speedFactor * 0.05;
    
    // Animate inner flame
    const innerFlame = combustorRef.flames.inner;
    if (innerFlame) {
        const innerScale = 0.8 + Math.sin(combustorRef.animationPhase * 3) * 0.2 * speedFactor;
        innerFlame.scale.set(innerScale, innerScale, innerScale);
        
        // Pulsating opacity
        const innerOpacity = 0.3 + Math.sin(combustorRef.animationPhase * 2.5) * 0.2 * speedFactor;
        innerFlame.material.opacity = innerOpacity;
    }
    
    // Animate outer flame
    const outerFlame = combustorRef.flames.outer;
    if (outerFlame) {
        const outerScale = 1.5 + Math.sin(combustorRef.animationPhase * 2) * 0.3 * speedFactor;
        outerFlame.scale.set(outerScale, outerScale, outerScale);
        
        // Counter-pulsating opacity
        const outerOpacity = 0.1 + Math.cos(combustorRef.animationPhase * 2) * 0.15 * speedFactor;
        outerFlame.material.opacity = outerOpacity;
    }
}

function applyExplodedViewTransform() {
    const progress = CONFIG.animation.explodedViewProgress;
    const explosionForce = 8;
    
    Object.entries(COMPONENT_REFS).forEach(([name, ref]) => {
        if (ref.originalPosition) {
            const direction = new THREE.Vector3().copy(ref.originalPosition).normalize();
            const offset = direction.multiplyScalar(progress * explosionForce);
            
            ref.group.position.copy(ref.originalPosition).add(offset);
        }
    });
}

function animate() {
    requestAnimationFrame(animate);
    
    update();
    controls.update();
    renderer.render(scene, camera);
}

/* ========================================
   INITIALIZATION CALL
   ======================================== */

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
