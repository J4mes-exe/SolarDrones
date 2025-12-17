// Three.js Scene Setup
let scene, camera, renderer;
let drones = [];
let activeDroneCount = 1;
let solarPanels = [];
let animationId;
let isAnimating = false;
let isPaused = false;
let cleaningProgress = 0;
let currentRow = 0;
let robotProgress = 0;
let startTime = 0;
let elapsedTime = 0;
let pausedTime = 0;
let lastPauseTime = 0;
let robotDirection = 1;
let isTransitioning = false;
let isFlyingToArray = false;
let currentWeather = 'clear';
let rainParticles = null;
let dustParticles = null;

let droneStates = [];
const totalArrays = 3;

const cameraViews = {
    default: { x: 30, y: 25, z: 40 },
    top: { x: 0, y: 60, z: 0.1 },
    side: { x: 50, y: 15, z: 0 },
    closeup: { x: 10, y: 8, z: 15 },
};

const PANEL_CONFIG = {
    rows: 4,
    cols: 5,
    panelWidth: 4,
    panelHeight: 2,
    spacing: 0,
    tiltAngle: Math.PI / 8
};

const ROBOT_SPEED = 0.015;
const T1_SPEED = 0.08;

const DRONE_SPECS = {
    batteryCapacity: 100, // Percentage
    waterCapacity: 30, // Liters
    batteryDrainRate: 0.048, // % per second (depletes in ~35 minutes)
    waterDrainRate: 0.017, // Liters per second (1L/min, depletes in 30 min)
    hoverBatteryDrain: 0.03, // % per second when hovering/flying
    cleaningBatteryDrain: 0.048 // % per second when actively cleaning
};

const WEATHER_SETTINGS = {
    clear: {
        skyColor: 0xd4b896,
        fogColor: 0xd4b896,
        sunColor: 0xffcc88,
        ambientColor: 0xffddbb,
        dirtOpacity: 0.5,
        dirtColor: '#c4a574'
    },
    dusty: {
        skyColor: 0xd4a276,
        fogColor: 0xd4a276,
        sunColor: 0xffaa66,
        ambientColor: 0xffbb99,
        dirtOpacity: 0.85,
        dirtColor: '#b89560'
    },
    rainy: {
        skyColor: 0x8899aa,
        fogColor: 0x8899aa,
        sunColor: 0xaabbcc,
        ambientColor: 0x99aabb,
        dirtOpacity: 0.65,
        dirtColor: '#9a8060'
    },
    postrain: {
        skyColor: 0xb0b8c0,
        fogColor: 0xb0b8c0,
        sunColor: 0xdddddd,
        ambientColor: 0xccccdd,
        dirtOpacity: 0.6,
        dirtColor: '#8a7555'
    },
    overcast: {
        skyColor: 0xb8c0c8,
        fogColor: 0xb8c0c8,
        sunColor: 0xcccccc,
        ambientColor: 0xbbbbcc,
        dirtOpacity: 0.55,
        dirtColor: '#a89070'
    }
};

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd4b896);
    scene.fog = new THREE.Fog(0xd4b896, 100, 300);

    camera = new THREE.PerspectiveCamera(60, window.innerWidth / (window.innerHeight - 69), 0.1, 1000);
    camera.position.set(cameraViews.default.x, cameraViews.default.y, cameraViews.default.z);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight - 69);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffddbb, 0.7);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xffd699, 0.9);
    sunLight.position.set(30, 40, 20);
    sunLight.castShadow = true;
    sunLight.shadow.camera.left = -80;
    sunLight.shadow.camera.right = 80;
    sunLight.shadow.camera.top = 80;
    sunLight.shadow.camera.bottom = -80;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xffbb77, 0.3);
    fillLight.position.set(-20, 20, -20);
    scene.add(fillLight);

    function smoothNoise(x, y, scale) {
        const X = Math.floor(x / scale);
        const Y = Math.floor(y / scale);
        
        const hash = (n) => {
            n = (n << 13) ^ n;
            return ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 2147483648.0;
        };
        
        const val = hash(X * 374761393 + Y * 668265263);
        return val;
    }
    
    function fractalNoise(x, y) {
        let value = 0;
        let amplitude = 1;
        let frequency = 1;
        
        for (let i = 0; i < 4; i++) {
            value += smoothNoise(x * frequency, y * frequency, 20) * amplitude;
            amplitude *= 0.5;
            frequency *= 2;
        }
        
        return value;
    }

    const groundCanvas = document.createElement('canvas');
    groundCanvas.width = 1024;
    groundCanvas.height = 1024;
    const groundCtx = groundCanvas.getContext('2d');
    
    const imageData = groundCtx.createImageData(1024, 1024);
    const data = imageData.data;
    
    const colorPalette = [
        { r: 212, g: 168, b: 118 },
        { r: 200, g: 168, b: 117 },
        { r: 184, g: 153, b: 104 },
        { r: 170, g: 136, b: 96 },
        { r: 157, g: 122, b: 85 },
        { r: 180, g: 140, b: 100 },
        { r: 195, g: 150, b: 110 }
    ];
    
    for (let y = 0; y < 1024; y++) {
        for (let x = 0; x < 1024; x++) {
            const i = (y * 1024 + x) * 4;
            
            const noise = fractalNoise(x, y);
            
            const dx = (x - 512) / 512;
            const dy = (y - 512) / 512;
            const distFromCenter = Math.sqrt(dx * dx + dy * dy);
            const centerInfluence = 1 - (distFromCenter * 0.3);
            
            const finalValue = (noise * 0.7 + centerInfluence * 0.3);
            
            const colorIndex = Math.floor(finalValue * (colorPalette.length - 1));
            const color1 = colorPalette[Math.max(0, Math.min(colorPalette.length - 1, colorIndex))];
            const color2 = colorPalette[Math.max(0, Math.min(colorPalette.length - 1, colorIndex + 1))];
            
            const blend = (finalValue * (colorPalette.length - 1)) - colorIndex;
            
            data[i] = color1.r + (color2.r - color1.r) * blend;
            data[i + 1] = color1.g + (color2.g - color1.g) * blend;
            data[i + 2] = color1.b + (color2.b - color1.b) * blend;
            data[i + 3] = 255;
            
            const grain = (Math.random() - 0.5) * 12;
            data[i] = Math.max(0, Math.min(255, data[i] + grain));
            data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
            data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain));
        }
    }
    
    groundCtx.putImageData(imageData, 0, 0);
    
    const groundTexture = new THREE.CanvasTexture(groundCanvas);
    groundTexture.wrapS = THREE.RepeatWrapping;
    groundTexture.wrapT = THREE.RepeatWrapping;
    groundTexture.repeat.set(6, 6);
    
    const groundGeometry = new THREE.PlaneGeometry(300, 300);
    const groundMaterial = new THREE.MeshStandardMaterial({ 
        map: groundTexture,
        roughness: 0.95,
        metalness: 0
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    createSolarPanels();
    createEnvironment();
    createDroneFleet(1); // Start with 1 drone
    createWeatherEffects();
    setupEventListeners();
    setupMouseControls();
    animate();
    renderer.render(scene, camera);

    setTimeout(() => {
        document.getElementById('loading-screen').classList.add('hidden');
    }, 1000);
}

function createSolarPanels() {
    const { rows, cols, panelWidth, panelHeight, spacing, tiltAngle } = PANEL_CONFIG;
    
    const arrayPositions = [
        { offsetX: -30, offsetZ: 0 },  // Index 0 = LEFT
        { offsetX: 0, offsetZ: 0 },    // Index 1 = MIDDLE
        { offsetX: 30, offsetZ: 0 }    // Index 2 = RIGHT
    ];

    arrayPositions.forEach((arrayPos, arrayIndex) => {

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const panelGroup = new THREE.Group();

                const frameGeometry = new THREE.BoxGeometry(panelWidth, 0.2, panelHeight);
                const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 });
                const frame = new THREE.Mesh(frameGeometry, frameMaterial);
                frame.castShadow = true;
                panelGroup.add(frame);

                const panelGeometry = new THREE.PlaneGeometry(panelWidth - 0.2, panelHeight - 0.2);
                const panelMaterial = new THREE.MeshStandardMaterial({ 
                    color: 0x1a4d7a, 
                    metalness: 0.5, 
                    roughness: 0.3 
                });
                const panel = new THREE.Mesh(panelGeometry, panelMaterial);
                panel.rotation.x = -Math.PI / 2;
                panel.position.y = 0.11;
                panelGroup.add(panel);

                const gridLines = new THREE.Group();
                const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
                
                for (let i = 1; i < 4; i++) {
                    const lineGeometry = new THREE.PlaneGeometry(0.03, panelHeight - 0.2);
                    const line = new THREE.Mesh(lineGeometry, lineMaterial);
                    line.position.set((panelWidth - 0.2) * (i / 4 - 0.5), 0, 0);
                    gridLines.add(line);
                }
                
                for (let i = 1; i < 3; i++) {
                    const lineGeometry = new THREE.PlaneGeometry(panelWidth - 0.2, 0.03);
                    const line = new THREE.Mesh(lineGeometry, lineMaterial);
                    line.position.set(0, 0, (panelHeight - 0.2) * (i / 3 - 0.5));
                    gridLines.add(line);
                }
                
                gridLines.rotation.x = -Math.PI / 2;
                gridLines.position.y = 0.13;
                panelGroup.add(gridLines);

                let dirt = null;
                let dirtCanvas = null;
                let dirtCtx = null;
                let dirtTexture = null;

                dirtCanvas = document.createElement('canvas');
                dirtCanvas.width = 512;
                dirtCanvas.height = 512;
                dirtCtx = dirtCanvas.getContext('2d');
                
                let dirtOpacity = 0.7;
                
                dirtCtx.fillStyle = '#b89560';
                dirtCtx.fillRect(0, 0, 512, 512);
                
                const dirtImageData = dirtCtx.getImageData(0, 0, 512, 512);
                const dirtData = dirtImageData.data;
                
                for (let i = 0; i < dirtData.length; i += 4) {
                    const noise = (Math.random() - 0.5) * 30;
                    dirtData[i] = Math.max(0, Math.min(255, dirtData[i] + noise));
                    dirtData[i + 1] = Math.max(0, Math.min(255, dirtData[i + 1] + noise));
                    dirtData[i + 2] = Math.max(0, Math.min(255, dirtData[i + 2] + noise));
                }
                
                dirtCtx.putImageData(dirtImageData, 0, 0);
                
                dirtTexture = new THREE.CanvasTexture(dirtCanvas);
                const dirtGeometry = new THREE.PlaneGeometry(panelWidth - 0.2, panelHeight - 0.2);
                const dirtMaterial = new THREE.MeshStandardMaterial({ 
                    map: dirtTexture, 
                    transparent: true, 
                    opacity: dirtOpacity 
                });
                dirt = new THREE.Mesh(dirtGeometry, dirtMaterial);
                dirt.rotation.x = -Math.PI / 2;
                dirt.position.y = 0.14;
                panelGroup.add(dirt);

                const legGeometry = new THREE.CylinderGeometry(0.1, 0.1, 2);
                const legMaterial = new THREE.MeshStandardMaterial({ color: 0x666666 });
                
                [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([xSign, zSign]) => {
                    const leg = new THREE.Mesh(legGeometry, legMaterial);
                    leg.position.set(xSign * (panelWidth/2 - 0.3), -1, zSign * (panelHeight/2 - 0.3));
                    leg.castShadow = true;
                    panelGroup.add(leg);
                });

                panelGroup.position.set(
                    arrayPos.offsetX + (col - cols / 2) * (panelWidth + spacing) + (panelWidth + spacing) / 2,
                    2 - (row * 0.5),
                    arrayPos.offsetZ + (row - rows / 2) * (panelHeight + spacing) + (panelHeight + spacing) / 2
                );
                panelGroup.rotation.x = tiltAngle;
                scene.add(panelGroup);

                solarPanels.push({
                    group: panelGroup,
                    dirt: dirt,
                    dirtCanvas: dirtCanvas,
                    dirtCtx: dirtCtx,
                    dirtTexture: dirtTexture,
                    cleanProgress: 0,
                    row: row,
                    col: col,
                    arrayIndex: arrayIndex  // ADD THIS - track which array this panel belongs to
                });
            }
        }
    });
}
function createDrone(droneIndex, totalDrones) {
    const drone = new THREE.Group();
    
    // Main drone body
    const bodyGeo = new THREE.SphereGeometry(0.8, 16, 16);
    const bodyMat = new THREE.MeshStandardMaterial({ 
        color: 0x2c5f8d,
        metalness: 0.7,
        roughness: 0.3
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.scale.set(1, 0.6, 1);
    body.castShadow = true;
    drone.add(body);
    
    // Camera dome on bottom
    const cameraGeo = new THREE.SphereGeometry(0.3, 12, 12);
    const cameraMat = new THREE.MeshStandardMaterial({ 
        color: 0x000000,
        metalness: 0.9,
        roughness: 0.1,
        transparent: true,
        opacity: 0.8
    });
    const camera = new THREE.Mesh(cameraGeo, cameraMat);
    camera.position.y = -0.5;
    drone.add(camera);
    
    // Create 4 rotor arms
    const armPositions = [
        { x: 1.2, z: 1.2 },
        { x: -1.2, z: 1.2 },
        { x: 1.2, z: -1.2 },
        { x: -1.2, z: -1.2 }
    ];
    
    armPositions.forEach(pos => {
        const armGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8);
        const armMat = new THREE.MeshStandardMaterial({ 
            color: 0x1a1a1a,
            metalness: 0.6,
            roughness: 0.4
        });
        const arm = new THREE.Mesh(armGeo, armMat);
        arm.rotation.z = Math.PI / 2;
        
        const angle = Math.atan2(pos.z, pos.x);
        arm.position.set(
            Math.cos(angle) * 0.6,
            0,
            Math.sin(angle) * 0.6
        );
        arm.rotation.y = angle;
        drone.add(arm);
        
        const motorGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.2, 12);
        const motor = new THREE.Mesh(motorGeo, armMat);
        motor.position.set(pos.x, 0, pos.z);
        drone.add(motor);
        
        const rotorGroup = new THREE.Group();
        for (let i = 0; i < 2; i++) {
            const bladeGeo = new THREE.BoxGeometry(0.9, 0.02, 0.15);
            const bladeMat = new THREE.MeshStandardMaterial({ 
                color: 0x333333,
                metalness: 0.5
            });
            const blade = new THREE.Mesh(bladeGeo, bladeMat);
            blade.rotation.y = (i * Math.PI / 2);
            rotorGroup.add(blade);
        }
        rotorGroup.position.set(pos.x, 0.15, pos.z);
        drone.add(rotorGroup);
        drone.userData[`rotor${armPositions.indexOf(pos)}`] = rotorGroup;
    });
    
    // Pressure hose system
    const hoseMount = new THREE.Group();
    
    const hoseGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.5, 12);
    const hoseMat = new THREE.MeshStandardMaterial({ 
        color: 0x444444,
        metalness: 0.6,
        roughness: 0.5
    });
    const hose = new THREE.Mesh(hoseGeo, hoseMat);
    hose.rotation.x = Math.PI / 2;
    hose.position.set(0, -0.3, -0.75);
    hoseMount.add(hose);
    
    const nozzleGeo = new THREE.ConeGeometry(0.12, 0.3, 12);
    const nozzleMat = new THREE.MeshStandardMaterial({ 
        color: 0x3498db,
        metalness: 0.8,
        roughness: 0.2
    });
    const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(0, -0.3, -1.65);
    hoseMount.add(nozzle);
    
    drone.add(hoseMount);
    drone.userData.nozzle = nozzle;
    
    // Water particle system
    const waterParticles = createWaterSpray();
    waterParticles.position.set(0, -0.3, -1.65);
    waterParticles.visible = false;
    drone.add(waterParticles);
    drone.userData.waterSpray = waterParticles;
    
    // LED indicators with different colors per drone
    const ledColors = [0x00ff00, 0x00ffff, 0xff00ff];
    const ledColor = ledColors[droneIndex % 3];
    
    [-0.5, 0.5].forEach(x => {
        const ledGeo = new THREE.SphereGeometry(0.08, 8, 8);
        const led = new THREE.Mesh(ledGeo, new THREE.MeshStandardMaterial({ 
            color: ledColor,
            emissive: ledColor,
            emissiveIntensity: 0.8
        }));
        led.position.set(x, 0.3, 0);
        drone.add(led);
    });
    
    // Position on landing pad
    const padSpacing = 10;
    let xOffset = 0;
    
    if (totalDrones === 1) {
        xOffset = 0;
    } else if (totalDrones === 2) {
        xOffset = (droneIndex - 0.5) * padSpacing;
    } else if (totalDrones === 3) {
        xOffset = (droneIndex - 1) * padSpacing;
    }
    
    drone.position.set(-60 + xOffset, 1, 0);
    drone.rotation.set(0, 0, 0);
    
    // Store drone metadata
    drone.userData.droneIndex = droneIndex;
    drone.userData.padX = -60 + xOffset;
    createResourceBars(drone);
    scene.add(drone);
    return drone;
}

function updateDroneResources(deltaTime) {
    if (!isAnimating || isPaused) return;
    
    drones.forEach((drone, index) => {
        const state = droneStates[index];
        if (!state || state.isComplete) return;
        
        // Calculate battery drain
        let batteryDrain = 0;
        if (state.isFlyingToArray || state.isReturning || state.isTransitioning) {
            // Hovering/flying drain
            batteryDrain = DRONE_SPECS.hoverBatteryDrain * deltaTime;
        } else if (!state.isFlyingToArray && !state.isReturning) {
            // Active cleaning drain
            batteryDrain = DRONE_SPECS.cleaningBatteryDrain * deltaTime;
        }
        
        // Calculate water drain (only when actively cleaning)
        let waterDrain = 0;
        if (!state.isFlyingToArray && !state.isReturning && !state.isTransitioning) {
            waterDrain = DRONE_SPECS.waterDrainRate * deltaTime;
        }
        
        // Update levels
        state.batteryLevel = Math.max(0, state.batteryLevel - batteryDrain);
        state.waterLevel = Math.max(0, state.waterLevel - waterDrain);
        
        // Update visual bars
        updateResourceBars(drone, state);
        
        // Check for critical levels (optional: force return if depleted)
        if (state.batteryLevel <= 0 || state.waterLevel <= 0) {
            if (!state.isReturning && !state.isComplete) {
                state.isReturning = true;
                console.log(`Drone ${index + 1} returning due to depleted resources`);
            }
        }
    });
}

function updateResourceBars(drone, state) {
    if (!drone.userData.batteryBar || !drone.userData.waterBar) return;
    
    // Update battery bar
    const batteryPercent = state.batteryLevel / 100;
    drone.userData.batteryBar.scale.x = batteryPercent;
    drone.userData.batteryBar.position.x = (batteryPercent - 1) * 1; // Anchor left
    
    // Update battery color based on level
    if (state.batteryLevel > 50) {
        drone.userData.batteryMaterial.color.setHex(0x00ff00); // Green
    } else if (state.batteryLevel > 20) {
        drone.userData.batteryMaterial.color.setHex(0xffaa00); // Orange
    } else {
        drone.userData.batteryMaterial.color.setHex(0xff0000); // Red
    }
    
    // Update water bar
    const waterPercent = state.waterLevel / DRONE_SPECS.waterCapacity;
    drone.userData.waterBar.scale.x = waterPercent;
    drone.userData.waterBar.position.x = (waterPercent - 1) * 1; // Anchor left
    
    // Update water color based on level
    if (state.waterLevel > 15) {
        drone.userData.waterMaterial.color.setHex(0x00aaff); // Blue
    } else if (state.waterLevel > 5) {
        drone.userData.waterMaterial.color.setHex(0x0066aa); // Dark blue
    } else {
        drone.userData.waterMaterial.color.setHex(0xff6600); // Orange (critical)
    }
    
    // Make bars face camera
    if (drone.userData.resourceBars) {
        drone.userData.resourceBars.quaternion.copy(camera.quaternion);
    }
}

function createDroneFleet(count) {
    // Remove existing drones
    drones.forEach(drone => scene.remove(drone));
    drones = [];
    droneStates = [];
    
    // Create new fleet
    for (let i = 0; i < count; i++) {
        const drone = createDrone(i, count);
        drones.push(drone);
        
        // Initialize state for each drone
        droneStates.push({
            currentArrayIndex: i < count ? i : -1,
            currentRow: 0,
            robotDirection: 1,
            isTransitioning: false,
            isFlyingToArray: false,
            isReturning: false,
            isComplete: false,
            assignedArrays: [],
            arrayQueueIndex: 0,
            batteryLevel: 100,
            waterLevel: 30
        });
    }
    
    // Create corresponding landing pads
    window.createLandingPads(count);
    
    activeDroneCount = count;
    document.getElementById('active-fleet').textContent = `${count} Drone${count > 1 ? 's' : ''}`;
    
    // Update efficiency display based on drone count
    updateEfficiencyDisplay(count);
}

function updateEfficiencyDisplay(droneCount) {
    const efficiencyData = {
        1: { time: '65%', water: '-60%', labor: '-45%', safety: '-80%' },
        2: { time: '80%', water: '-65%', labor: '-60%', safety: '-85%' },
        3: { time: '90%', water: '-70%', labor: '-75%', safety: '-90%' }
    };
    
    const data = efficiencyData[droneCount];
    
    // Update HTML values - need to find the compare items
    const compareItems = document.querySelectorAll('.compare-item .compare-value');
    if (compareItems.length >= 4) {
        compareItems[0].textContent = data.time;
        compareItems[1].textContent = data.water;
        compareItems[2].textContent = data.labor;
        compareItems[3].textContent = data.safety;
    }
}

function createResourceBars(drone) {
    const barGroup = new THREE.Group();
    barGroup.position.y = 2; // Position above drone
    
    // Battery bar background
    const batteryBgGeo = new THREE.PlaneGeometry(2, 0.15);
    const batteryBgMat = new THREE.MeshBasicMaterial({ 
        color: 0x333333,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide
    });
    const batteryBg = new THREE.Mesh(batteryBgGeo, batteryBgMat);
    batteryBg.position.y = 0.2;
    barGroup.add(batteryBg);
    
    // Battery bar fill
    const batteryFillGeo = new THREE.PlaneGeometry(2, 0.15);
    const batteryFillMat = new THREE.MeshBasicMaterial({ 
        color: 0x00ff00,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
    });
    const batteryFill = new THREE.Mesh(batteryFillGeo, batteryFillMat);
    batteryFill.position.y = 0.2;
    batteryFill.position.z = 0.01; // Slightly in front
    barGroup.add(batteryFill);
    
    // Battery icon/label
    const batteryIconGeo = new THREE.PlaneGeometry(0.2, 0.12);
    const batteryIconMat = new THREE.MeshBasicMaterial({ 
        color: 0xffff00,
        side: THREE.DoubleSide
    });
    const batteryIcon = new THREE.Mesh(batteryIconGeo, batteryIconMat);
    batteryIcon.position.set(-1.2, 0.2, 0.02);
    barGroup.add(batteryIcon);
    
    // Water bar background
    const waterBgGeo = new THREE.PlaneGeometry(2, 0.15);
    const waterBg = new THREE.Mesh(waterBgGeo, batteryBgMat);
    waterBg.position.y = -0.1;
    barGroup.add(waterBg);
    
    // Water bar fill
    const waterFillGeo = new THREE.PlaneGeometry(2, 0.15);
    const waterFillMat = new THREE.MeshBasicMaterial({ 
        color: 0x00aaff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
    });
    const waterFill = new THREE.Mesh(waterFillGeo, waterFillMat);
    waterFill.position.y = -0.1;
    waterFill.position.z = 0.01;
    barGroup.add(waterFill);
    
    // Water icon/label
    const waterIconGeo = new THREE.PlaneGeometry(0.15, 0.15);
    const waterIconMat = new THREE.MeshBasicMaterial({ 
        color: 0x0088ff,
        side: THREE.DoubleSide
    });
    const waterIcon = new THREE.Mesh(waterIconGeo, waterIconMat);
    waterIcon.position.set(-1.2, -0.1, 0.02);
    barGroup.add(waterIcon);
    
    // Store references for updates
    drone.userData.batteryBar = batteryFill;
    drone.userData.batteryMaterial = batteryFillMat;
    drone.userData.waterBar = waterFill;
    drone.userData.waterMaterial = waterFillMat;
    drone.userData.resourceBars = barGroup;
    
    drone.add(barGroup);
}

function createWaterSpray() {
    const particleCount = 500;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    
    for (let i = 0; i < particleCount * 3; i += 3) {
        positions[i] = (Math.random() - 0.5) * 0.3;
        positions[i + 1] = -Math.random() * 2;
        positions[i + 2] = -Math.random() * 0.5;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    
    const material = new THREE.PointsMaterial({
        color: 0xaaddff,
        size: 0.08,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending
    });
    
    return new THREE.Points(geometry, material);
}
function createWeatherEffects() {
const rainCount = 5000;
const rainGeo = new THREE.BufferGeometry();
const rainPositions = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount * 3; i += 3) {
    rainPositions[i] = Math.random() * 200 - 100;
    rainPositions[i + 1] = Math.random() * 50;
    rainPositions[i + 2] = Math.random() * 200 - 100;
}

rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rainMat = new THREE.PointsMaterial({ 
    color: 0xaaaaaa, 
    size: 0.2, 
    transparent: true, 
    opacity: 0.6 
});
rainParticles = new THREE.Points(rainGeo, rainMat);
rainParticles.visible = false;
scene.add(rainParticles);

const dustCount = 3000;
const dustGeo = new THREE.BufferGeometry();
const dustPositions = new Float32Array(dustCount * 3);

for (let i = 0; i < dustCount * 3; i += 3) {
    dustPositions[i] = Math.random() * 200 - 100;
    dustPositions[i + 1] = Math.random() * 30;
    dustPositions[i + 2] = Math.random() * 200 - 100;
}

dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
const dustMat = new THREE.PointsMaterial({ 
    color: 0xd4a574, 
    size: 0.5, 
    transparent: true, 
    opacity: 0.4 
});
dustParticles = new THREE.Points(dustGeo, dustMat);
dustParticles.visible = false;
scene.add(dustParticles);
}

function createEnvironment() {
const sunGeometry = new THREE.SphereGeometry(4, 32, 32);
const sunMaterial = new THREE.MeshBasicMaterial({
color: 0xffcc88,
fog: false
});
const sun = new THREE.Mesh(sunGeometry, sunMaterial);
sun.position.set(40, 45, -35);
scene.add(sun);
const glowGeo = new THREE.SphereGeometry(5, 32, 32);
const glowMat = new THREE.MeshBasicMaterial({ 
    color: 0xffaa55,
    transparent: true,
    opacity: 0.3,
    fog: false
});
const glow = new THREE.Mesh(glowGeo, glowMat);
glow.position.copy(sun.position);
scene.add(glow);

for (let i = 0; i < 20; i++) {
    const cloudGroup = new THREE.Group();
    const cloudCount = 4 + Math.floor(Math.random() * 3);
    
    for (let j = 0; j < cloudCount; j++) {
        const size = 2.5 + Math.random() * 2;
        const cloudGeo = new THREE.SphereGeometry(size, 12, 12);
        const cloudMat = new THREE.MeshStandardMaterial({ 
            color: 0xfff5e6,
            transparent: true,
            opacity: 0.85,
            roughness: 1,
            fog: false
        });
        const cloudPart = new THREE.Mesh(cloudGeo, cloudMat);
        cloudPart.position.set(
            j * (1.5 + Math.random()),
            Math.random() * 0.8,
            Math.random() * 1.2 - 0.6
        );
        cloudPart.scale.set(1, 0.6 + Math.random() * 0.3, 0.8 + Math.random() * 0.4);
        cloudGroup.add(cloudPart);
    }
    
    cloudGroup.position.set(
        Math.random() * 200 - 100,
        28 + Math.random() * 12,
        Math.random() * 200 - 100
    );
    scene.add(cloudGroup);
}

// Landing pads - will be created based on drone count
// This function will be called from init() after drone count is set
window.createLandingPads = function(count) {
    // Remove existing pads
    scene.children = scene.children.filter(child => !child.userData.isLandingPad);
    
    const padSpacing = 10;
    
    for (let i = 0; i < count; i++) {
        const padGroup = new THREE.Group();
        padGroup.userData.isLandingPad = true;

        // Main platform
        const padGeo = new THREE.CylinderGeometry(4, 4, 0.3, 32);
        const padMat = new THREE.MeshStandardMaterial({ 
            color: 0x333333,
            metalness: 0.5,
            roughness: 0.7
        });
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.y = 0.15;
        pad.castShadow = true;
        pad.receiveShadow = true;
        padGroup.add(pad);

        // Yellow circle marking
        const circleGeo = new THREE.RingGeometry(2.5, 3, 32);
        const circleMat = new THREE.MeshStandardMaterial({ 
            color: 0xffcc00,
            side: THREE.DoubleSide
        });
        const circle = new THREE.Mesh(circleGeo, circleMat);
        circle.rotation.x = -Math.PI / 2;
        circle.position.y = 0.31;
        padGroup.add(circle);

        // Support legs
        for (let j = 0; j < 4; j++) {
            const angle = (j / 4) * Math.PI * 2 + Math.PI / 4;
            const legGeo = new THREE.CylinderGeometry(0.1, 0.15, 0.5, 8);
            const leg = new THREE.Mesh(legGeo, new THREE.MeshStandardMaterial({ color: 0x555555 }));
            leg.position.set(
                Math.cos(angle) * 3,
                -0.25,
                Math.sin(angle) * 3
            );
            padGroup.add(leg);
        }

        // Position pads
        let xOffset = 0;
        if (count === 1) {
            xOffset = 0;
        } else if (count === 2) {
            xOffset = (i - 0.5) * padSpacing;
        } else if (count === 3) {
            xOffset = (i - 1) * padSpacing;
        }

        padGroup.position.set(-60 + xOffset, 0, 0);
        scene.add(padGroup);
    }
};

const containerGeo = new THREE.BoxGeometry(4, 3, 2);
const containerMat = new THREE.MeshStandardMaterial({ 
    color: 0xd46a3a,
    roughness: 0.7,
    metalness: 0.3
});
const container = new THREE.Mesh(containerGeo, containerMat);
container.position.set(25, 1.5, -12);
container.castShadow = true;
container.receiveShadow = true;
scene.add(container);

for (let i = 0; i < 8; i++) {
    const lineGeo = new THREE.BoxGeometry(4.05, 0.08, 2.05);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshStandardMaterial({ color: 0xb85528 }));
    line.position.set(25, 0.5 + i * 0.38, -12);
    scene.add(line);
}

const distantStructures = [
    { x: -60, z: -40, type: 'container' },
    { x: -80, z: 60, type: 'container' },
];

distantStructures.forEach(struct => {
    if (struct.type === 'container') {
        const dContainerGeo = new THREE.BoxGeometry(4, 3, 2);
        const dContainer = new THREE.Mesh(dContainerGeo, containerMat);
        dContainer.position.set(struct.x, 1.5, struct.z);
        dContainer.castShadow = true;
        scene.add(dContainer);
    }
});

const toolboxGeo = new THREE.BoxGeometry(1.2, 0.6, 0.5);
const toolboxMat = new THREE.MeshStandardMaterial({ 
    color: 0xcc3300,
    roughness: 0.5,
    metalness: 0.4
});
const toolbox = new THREE.Mesh(toolboxGeo, toolboxMat);
toolbox.position.set(-22, 0.3, -6);
toolbox.rotation.y = 0.5;
toolbox.castShadow = true;
scene.add(toolbox);

const signPoleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8);
const signPole = new THREE.Mesh(signPoleGeo, new THREE.MeshStandardMaterial({ color: 0x554433 }));
signPole.position.set(-20, 1.25, 8);
scene.add(signPole);

const signBoardGeo = new THREE.BoxGeometry(1.5, 1.5, 0.1);
const signBoardMat = new THREE.MeshStandardMaterial({ 
    color: 0xffcc44,
    roughness: 0.4
});
const signBoard = new THREE.Mesh(signBoardGeo, signBoardMat);
signBoard.position.set(-20, 3, 8);
scene.add(signBoard);

const cactiPositions = [];
for (let i = 0; i < 30; i++) {
    const x = (Math.random() - 0.5) * 250;
    const z = (Math.random() - 0.5) * 250;
    if (Math.abs(x) > 50 || Math.abs(z) > 25) {
        cactiPositions.push([x, 0, z]);
    }
}

cactiPositions.forEach(pos => {
    const cactusGroup = new THREE.Group();
    const cactusGreen = 0x4a6b2e;
    
    const trunkHeight = 2.5 + Math.random() * 1.5;
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.3, trunkHeight, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ 
        color: cactusGreen,
        roughness: 0.9
    });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = trunkHeight / 2;
    trunk.castShadow = true;
    cactusGroup.add(trunk);
    
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const ridgeGeo = new THREE.BoxGeometry(0.05, trunkHeight, 0.05);
        const ridge = new THREE.Mesh(ridgeGeo, new THREE.MeshStandardMaterial({ color: 0x3d5a24 }));
        ridge.position.set(
            Math.cos(angle) * 0.28,
            trunkHeight / 2,
            Math.sin(angle) * 0.28
        );
        cactusGroup.add(ridge);
    }
    
    const numArms = Math.random() > 0.3 ? (Math.random() > 0.5 ? 2 : 1) : 0;
    
    for (let i = 0; i < numArms; i++) {
        const armHeight = 1 + Math.random() * 1.2;
        const armGeo = new THREE.CylinderGeometry(0.18, 0.22, armHeight, 8);
        const arm = new THREE.Mesh(armGeo, trunkMat);
        
        const armYPos = trunkHeight * 0.4 + Math.random() * trunkHeight * 0.3;
        const side = i === 0 ? 1 : -1;
        
        arm.position.set(side * 0.4, armYPos, 0);
        arm.rotation.z = side * Math.PI / 2.5;
        arm.castShadow = true;
        cactusGroup.add(arm);
        
        const armUpGeo = new THREE.CylinderGeometry(0.18, 0.18, armHeight * 0.8, 8);
        const armUp = new THREE.Mesh(armUpGeo, trunkMat);
        armUp.position.set(side * (0.4 + armHeight * 0.4), armYPos + armHeight * 0.4, 0);
        armUp.castShadow = true;
        cactusGroup.add(armUp);
    }
    
    if (Math.random() > 0.6) {
        const flowerGeo = new THREE.SphereGeometry(0.15, 8, 8);
        const flowerMat = new THREE.MeshStandardMaterial({ 
            color: 0xff8866,
            emissive: 0xdd5533,
            emissiveIntensity: 0.2
        });
        const flower = new THREE.Mesh(flowerGeo, flowerMat);
        flower.position.y = trunkHeight + 0.1;
        cactusGroup.add(flower);
    }
    
    cactusGroup.position.set(pos[0], pos[1], pos[2]);
    cactusGroup.rotation.y = Math.random() * Math.PI * 2;
    scene.add(cactusGroup);
});

for (let i = 0; i < 60; i++) {
    const bushGroup = new THREE.Group();
    const bushCount = 3 + Math.floor(Math.random() * 4);
    const bushColors = [0x7a9955, 0x8b9968, 0x9aaa77];
    const bushColor = bushColors[Math.floor(Math.random() * bushColors.length)];
    
    for (let j = 0; j < bushCount; j++) {
        const bushGeo = new THREE.SphereGeometry(0.25 + Math.random() * 0.25, 6, 6);
        const bushMat = new THREE.MeshStandardMaterial({ 
            color: bushColor,
            roughness: 0.95
        });
        const bushPart = new THREE.Mesh(bushGeo, bushMat);
        bushPart.position.set(
            (Math.random() - 0.5) * 0.8,
            0.15 + Math.random() * 0.15,
            (Math.random() - 0.5) * 0.8
        );
        bushPart.scale.set(1, 0.7 + Math.random() * 0.3, 1);
        bushPart.castShadow = true;
        bushGroup.add(bushPart);
    }
    
    const x = (Math.random() - 0.5) * 250;
    const z = (Math.random() - 0.5) * 250;
    
    if (Math.abs(x) > 40 || Math.abs(z) > 20) {
        bushGroup.position.set(x, 0, z);
        scene.add(bushGroup);
    }
}

for (let arrayOffset of [-30, 0, 30]) {
    for (let row = 0; row < PANEL_CONFIG.rows; row++) {
        const conduitGeo = new THREE.CylinderGeometry(0.08, 0.08, PANEL_CONFIG.cols * 4.5, 12);
        const conduitMat = new THREE.MeshStandardMaterial({ 
            color: 0x665544,
            roughness: 0.6,
            metalness: 0.5
        });
        const conduit = new THREE.Mesh(conduitGeo, conduitMat);
        conduit.rotation.z = Math.PI / 2;
        const rowZ = (row - PANEL_CONFIG.rows / 2) * (PANEL_CONFIG.panelHeight + PANEL_CONFIG.spacing) + 
                     (PANEL_CONFIG.panelHeight + PANEL_CONFIG.spacing) / 2;
        conduit.position.set(arrayOffset, -0.5, rowZ);
        conduit.castShadow = true;
        scene.add(conduit);
    }
}

for (let i = 0; i < 40; i++) {
    const rockGeo = new THREE.SphereGeometry(0.3 + Math.random() * 0.5, 6, 5);
    const rockMat = new THREE.MeshStandardMaterial({ 
        color: 0xaa8866,
        roughness: 0.95
    });
    const rock = new THREE.Mesh(rockGeo, rockMat);
    
    const x = (Math.random() - 0.5) * 250;
    const z = (Math.random() - 0.5) * 250;
    
    if (Math.abs(x) > 40 || Math.abs(z) > 20) {
        rock.position.set(x, 0.2, z);
        rock.scale.set(1, 0.6 + Math.random() * 0.3, 1);
        rock.rotation.set(
            Math.random() * 0.3,
            Math.random() * Math.PI * 2,
            Math.random() * 0.3
        );
        rock.castShadow = true;
        scene.add(rock);
    }
}

for (let i = 0; i < 8; i++) {
    const mountainGeo = new THREE.ConeGeometry(15 + Math.random() * 10, 20 + Math.random() * 15, 4);
    const mountainMat = new THREE.MeshStandardMaterial({ 
        color: 0x8b7355,
        roughness: 0.95
    });
    const mountain = new THREE.Mesh(mountainGeo, mountainMat);
    
    const angle = (i / 8) * Math.PI * 2;
    const distance = 180 + Math.random() * 40;
    mountain.position.set(
        Math.cos(angle) * distance,
        10,
        Math.sin(angle) * distance
    );
    mountain.rotation.y = Math.random() * Math.PI * 2;
    scene.add(mountain);
}
}
function setupMouseControls() {
let isDragging = false;
let previousMousePosition = { x: 0, y: 0 };
renderer.domElement.addEventListener('mousedown', (e) => {
    isDragging = true;
    previousMousePosition = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('mousemove', (e) => {
    if (isDragging) {
        const deltaX = e.clientX - previousMousePosition.x;
        const deltaY = e.clientY - previousMousePosition.y;
        const rotationSpeed = 0.005;
        
        const radius = Math.sqrt(camera.position.x ** 2 + camera.position.z ** 2);
        let angle = Math.atan2(camera.position.z, camera.position.x);
        angle -= deltaX * rotationSpeed;
        
        camera.position.x = radius * Math.cos(angle);
        camera.position.z = radius * Math.sin(angle);
        camera.position.y = Math.max(5, camera.position.y - deltaY * 0.1);
        camera.lookAt(0, 0, 0);
        previousMousePosition = { x: e.clientX, y: e.clientY };
    }
});

renderer.domElement.addEventListener('mouseup', () => { isDragging = false; });

renderer.domElement.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomSpeed = 0.1;
    const direction = e.deltaY > 0 ? 1 : -1;
    const distance = Math.sqrt(camera.position.x ** 2 + camera.position.y ** 2 + camera.position.z ** 2);
    const newDistance = Math.max(15, Math.min(80, distance + direction * zoomSpeed * distance));
    const scale = newDistance / distance;
    camera.position.multiplyScalar(scale);
});
}
function animate() {
    animationId = requestAnimationFrame(animate);
    
    // Handle all drones
    drones.forEach((drone, index) => {
        const state = droneStates[index];
        if (!state) return;
        
        // Handle flying to array
        if (state.isFlyingToArray && drone.userData.targetX !== undefined) {
            const distX = drone.userData.targetX - drone.position.x;
            const distZ = drone.userData.targetZ - drone.position.z;
            const distY = drone.userData.targetY - drone.position.y;
            
            if (Math.abs(distX) > 0.5 || Math.abs(distZ) > 0.5 || Math.abs(distY) > 0.5) {
                drone.position.x += distX * 0.05;
                drone.position.z += distZ * 0.05;
                drone.position.y += distY * 0.05;
            } else {
                drone.position.set(drone.userData.targetX, drone.userData.targetY, drone.userData.targetZ);
                state.isFlyingToArray = false;
                state.isTransitioning = false;
                updateDroneStatus();
            }
        }
        
        // Handle returning to pad
        if (state.isReturning && !state.isComplete) {
            const padPos = { x: drone.userData.padX, y: 8, z: 0 };
            const distance = Math.sqrt(
                Math.pow(drone.position.x - padPos.x, 2) +
                Math.pow(drone.position.z - padPos.z, 2)
            );
            
            if (distance > 1) {
                const dirX = (padPos.x - drone.position.x) / distance;
                const dirZ = (padPos.z - drone.position.z) / distance;
                
                drone.position.x += dirX * ROBOT_SPEED * 2;
                drone.position.z += dirZ * ROBOT_SPEED * 2;
                drone.position.y = Math.max(5, drone.position.y);
            } else {
                // Land on pad
                if (drone.position.y > 1) {
                    drone.position.y -= 0.05;
                } else {
                    drone.position.set(drone.userData.padX, 1, 0);
                    state.isComplete = true;
                    state.isReturning = false;
                    checkAllDronesComplete();
                }
            }
        }
        
        // Spin drone rotors
        if (drone.userData.rotor0 && isAnimating && !isPaused) {
            for (let i = 0; i < 4; i++) {
                const rotor = drone.userData[`rotor${i}`];
                if (rotor) rotor.rotation.y += 0.5;
            }
            
            // Show water spray when cleaning
            if (drone.userData.waterSpray && !state.isTransitioning && !state.isFlyingToArray && !state.isReturning) {
                drone.userData.waterSpray.visible = true;
                animateWaterSpray(drone);
            }
        } else if (drone.userData.waterSpray) {
            drone.userData.waterSpray.visible = false;
        }
});
    
    if (isAnimating && !isPaused) {
        updateCleaning();
        updateTimer();
        updateDroneResources(0.016); // ~60fps = 16ms per frame
    }

    if (rainParticles && rainParticles.visible) {
        const positions = rainParticles.geometry.attributes.position.array;
        for (let i = 1; i < positions.length; i += 3) {
            positions[i] -= 0.5;
            if (positions[i] < 0) positions[i] = 50;
        }
        rainParticles.geometry.attributes.position.needsUpdate = true;
    }
    
    if (dustParticles && dustParticles.visible) {
        const positions = dustParticles.geometry.attributes.position.array;
        for (let i = 0; i < positions.length; i += 3) {
            positions[i] += Math.sin(Date.now() * 0.001 + i) * 0.05;
            positions[i + 2] += Math.cos(Date.now() * 0.001 + i) * 0.05;
            
            if (positions[i] > 100) positions[i] = -100;
            if (positions[i] < -100) positions[i] = 100;
            if (positions[i + 2] > 100) positions[i + 2] = -100;
            if (positions[i + 2] < -100) positions[i + 2] = 100;
        }
        dustParticles.geometry.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);
}

function animateWaterSpray(drone) {
    if (!drone) drone = drones[0]; // Fallback
    const spray = drone.userData.waterSpray;
    const positions = spray.geometry.attributes.position.array;
    
    for (let i = 0; i < positions.length; i += 3) {
        positions[i + 1] -= 0.15; // Move particles down
        
        // Reset particles that go too far
        if (positions[i + 1] < -2) {
            positions[i] = (Math.random() - 0.5) * 0.3;
            positions[i + 1] = 0;
            positions[i + 2] = -Math.random() * 0.5;
        }
    }
    
    spray.geometry.attributes.position.needsUpdate = true;
}

function updateCleaning() {
    // Don't clean while paused
    if (isPaused) return;
    
    const { rows, cols, panelWidth, panelHeight, spacing } = PANEL_CONFIG;
    
    // Update each active drone
    drones.forEach((drone, droneIndex) => {
        const state = droneStates[droneIndex];
        if (!state || state.isComplete || state.isReturning) return;
        
        // Skip if flying to array
        if (state.isFlyingToArray) return;
        
        const currentArrayIndex = state.currentArrayIndex;
        
        // Check if no work assigned or invalid array
        if (currentArrayIndex < 0 || currentArrayIndex >= totalArrays) {
            if (!state.isReturning) {
                state.isReturning = true;
            }
            return;
        }
        
        // Check if current array is complete
        if (state.currentRow >= rows) {
            if (!state.isReturning) {
                state.isReturning = true;
            }
            return;
        }
        
        if (state.isTransitioning) {
            handleRowTransition(drone, droneIndex);
            return;
        }
        
        // Get current array offset
        const arrayOffsets = [-30, 0, 30];
        const currentArrayOffset = arrayOffsets[currentArrayIndex];
        
        // Calculate array boundaries
        const arrayLeftEdge = currentArrayOffset + 
                              (-PANEL_CONFIG.cols / 2) * (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) - 3;
        
        const arrayRightEdge = currentArrayOffset + 
                               (PANEL_CONFIG.cols / 2) * (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) + 3;
        
        // Drone moves horizontally while hovering
        drone.position.x += ROBOT_SPEED * state.robotDirection;
        drone.position.y = 5 + Math.sin(Date.now() * 0.003) * 0.2;
        
        // Check if all panels in current row are fully cleaned
        let rowFullyCleaned = true;
        for (let col = 0; col < cols; col++) {
            const panelIndex = (currentArrayIndex * rows * cols) + (state.currentRow * cols) + col;
            const panel = solarPanels[panelIndex];
            
            if (panel && panel.arrayIndex === currentArrayIndex && panel.cleanProgress < 0.99) {
                rowFullyCleaned = false;
                break;
            }
        }
        
        // If row is complete, move to next row immediately
        if (rowFullyCleaned) {
            state.currentRow++;
            if (state.currentRow < rows) {
                state.isTransitioning = true;
            }
            return;
        }
        
        // Safety check: don't go beyond array boundaries
        if ((state.robotDirection === 1 && drone.position.x >= arrayRightEdge) ||
            (state.robotDirection === -1 && drone.position.x <= arrayLeftEdge)) {
            
            state.currentRow++;
            if (state.currentRow < rows) {
                state.isTransitioning = true;
            }
            return;
        }
        
        // Update cleaning for panels in current row
        for (let col = 0; col < cols; col++) {
            const panelIndex = (currentArrayIndex * rows * cols) + (state.currentRow * cols) + col;
            const panel = solarPanels[panelIndex];
            
            if (!panel || panel.arrayIndex !== currentArrayIndex) continue;
            
            const panelWorldPos = panel.group.position;
            const panelLeft = panelWorldPos.x - panelWidth / 2;
            const panelRight = panelWorldPos.x + panelWidth / 2;
            
            let cleanAmount = 0;
            
            if (state.robotDirection === 1) {
                if (drone.position.x >= panelLeft) {
                    cleanAmount = Math.min(1, (drone.position.x - panelLeft) / panelWidth);
                }
            } else {
                if (drone.position.x <= panelRight) {
                    cleanAmount = Math.min(1, (panelRight - drone.position.x) / panelWidth);
                }
            }
            
            if (cleanAmount > panel.cleanProgress) {
                panel.cleanProgress = cleanAmount;
                updatePanelDirt(panel);
            }
        }
    });
    
    // Handle drone array queue (for all modes)
    handleDroneArrayQueue();
    
    // Update overall progress
    updateOverallProgress();
}

function updateOverallProgress() {
    const { rows, cols } = PANEL_CONFIG;
    const totalPanels = rows * cols * totalArrays;
    
    let totalPanelsCleaned = 0;
    
    solarPanels.forEach(panel => {
        totalPanelsCleaned += panel.cleanProgress;
    });
    
    cleaningProgress = (totalPanelsCleaned / totalPanels) * 100;
    
    updateUI();
}

function updateDroneStatus() {
    let statusText = '';
    let detailText = '';
    
    let activeDrones = 0;
    drones.forEach((drone, index) => {
        const state = droneStates[index];
        if (!state.isComplete && !state.isReturning) {
            activeDrones++;
            if (detailText) detailText += ', ';
            detailText += `D${index + 1}: Array ${state.currentArrayIndex + 1} Row ${state.currentRow + 1}`;
        }
    });
    
    if (activeDrones > 0) {
        statusText = 'Cleaning...';
    } else {
        statusText = 'Returning to base...';
    }
    
    document.getElementById('status').textContent = statusText;
    document.getElementById('t1-status').textContent = detailText || 'All drones landed';
}

function checkAllDronesComplete() {
    const allComplete = droneStates.every(state => state.isComplete);
    
    if (allComplete) {
        stopCleaning();
    } else {
        updateDroneStatus();
    }
}

function handleRowTransition(drone, droneIndex) {
    const state = droneStates[droneIndex];
    const { rows, panelHeight, spacing } = PANEL_CONFIG;
    const TRANSITION_SPEED = 0.05;
    
    // Get the target Z position for the new row
    const targetZ = (state.currentRow - rows / 2) * (panelHeight + spacing) + (panelHeight + spacing) / 2;
    const distanceToTarget = Math.abs(drone.position.z - targetZ);
    
    if (distanceToTarget > 0.1) {
        const direction = targetZ > drone.position.z ? 1 : -1;
        drone.position.z += TRANSITION_SPEED * direction;
        document.getElementById('status').textContent = 'Moving to next row...';
    } else {
        drone.position.z = targetZ;
        
        // Reverse direction for next row
        state.robotDirection *= -1;
        
        // Get current array offset to position robot at row start
        const arrayOffsets = [-30, 0, 30];
        const currentArrayOffset = arrayOffsets[state.currentArrayIndex];
        
        if (state.robotDirection === 1) {
            // Starting from left
            drone.position.x = currentArrayOffset + 
                              (-PANEL_CONFIG.cols / 2) * (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) + 
                              (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) / 2 - 
                              PANEL_CONFIG.panelWidth / 2 - 2;
        } else {
            // Starting from right
            drone.position.x = currentArrayOffset + 
                              (PANEL_CONFIG.cols / 2) * (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) - 
                              (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) / 2 + 
                              PANEL_CONFIG.panelWidth / 2 + 2;
        }
        
        state.isTransitioning = false;
        document.getElementById('status').textContent = 'Cleaning...';
        document.getElementById('t1-status').textContent = 'Cleaning Array ' + (state.currentArrayIndex + 1) + ' - Row ' + (state.currentRow + 1);
    }
}
function updatePanelDirt(panel) {
const ctx = panel.dirtCtx;
const canvas = panel.dirtCanvas;
const panelRow = panel.row;
const isLeftToRight = panelRow % 2 === 0;
const cleanWidth = Math.floor(canvas.width * panel.cleanProgress);
if (isLeftToRight) {
    ctx.clearRect(0, 0, cleanWidth, canvas.height);
    ctx.fillStyle = WEATHER_SETTINGS[currentWeather].dirtColor;
    ctx.fillRect(cleanWidth, 0, canvas.width - cleanWidth, canvas.height);
} else {
    ctx.clearRect(canvas.width - cleanWidth, 0, cleanWidth, canvas.height);
    ctx.fillStyle = WEATHER_SETTINGS[currentWeather].dirtColor;
    ctx.fillRect(0, 0, canvas.width - cleanWidth, canvas.height);
}

panel.dirtTexture.needsUpdate = true;
}
function updateTimer() {
const currentTime = Date.now();
elapsedTime = Math.floor((currentTime - startTime - pausedTime) / 1000);
document.getElementById('time-elapsed').textContent = elapsedTime + 's';
calculateETC();
}
function updateUI() {
    const { rows, cols } = PANEL_CONFIG;
    const panelsPerArray = rows * cols;
    const totalPanels = panelsPerArray * totalArrays;
    
    // Count actual cleaned panels
    let cleanedCount = 0;
    solarPanels.forEach(panel => {
        if (panel.cleanProgress >= 0.99) {
            cleanedCount++;
        }
    });
    
    document.getElementById('panels-cleaned').textContent = `${cleanedCount} / ${totalPanels}`;
    document.getElementById('progress-fill').style.width = cleaningProgress + '%';
    document.getElementById('efficiency').textContent = Math.floor(cleaningProgress) + '%';
    
    // Update resource displays
    if (droneStates.length > 0) {
        let totalBattery = 0;
        let totalWater = 0;
        let activeDrones = 0;
        
        droneStates.forEach(state => {
            if (!state.isComplete) {
                totalBattery += state.batteryLevel;
                totalWater += state.waterLevel;
                activeDrones++;
            }
        });
        
        if (activeDrones > 0) {
            const avgBattery = totalBattery / activeDrones;
            const avgWater = totalWater / activeDrones;
            document.getElementById('avg-battery').textContent = Math.floor(avgBattery) + '%';
            document.getElementById('avg-water').textContent = avgWater.toFixed(1) + 'L';
        } else {
            document.getElementById('avg-battery').textContent = '100%';
            document.getElementById('avg-water').textContent = '30L';
        }
    }
}

function calculateETC() {
    if (!isAnimating || cleaningProgress >= 99) {
        document.getElementById('time-etc').textContent = '--';
        return;
    }
    
    // Calculate based on current progress rate
    if (elapsedTime > 5 && cleaningProgress > 5) {
        const progressRate = cleaningProgress / elapsedTime; // % per second
        const remainingProgress = 100 - cleaningProgress;
        const estimatedSecondsRemaining = remainingProgress / progressRate;
        
        const minutes = Math.floor(estimatedSecondsRemaining / 60);
        const seconds = Math.floor(estimatedSecondsRemaining % 60);
        
        document.getElementById('time-etc').textContent = `${minutes}m ${seconds}s`;
    } else {
        document.getElementById('time-etc').textContent = 'Calculating...';
    }
}
function startCleaning() {
    if (!isAnimating) {
        // Disable fleet selection
        document.querySelectorAll('.fleet-btn').forEach(btn => btn.disabled = true);
        
        // Reset all drone states
        droneStates.forEach((state, index) => {
            state.currentRow = 0;
            state.robotDirection = 1;
            state.isTransitioning = false;
            state.isFlyingToArray = false;
            state.isReturning = false;
            state.isComplete = false;
            state.batteryLevel = 100;
            state.waterLevel = 30;
            
            // Assign arrays to drones
            if (activeDroneCount === 1) {
                state.currentArrayIndex = 0;
                state.assignedArrays = [0, 1, 2]; // Single drone cleans all 3 arrays
                state.arrayQueueIndex = 0;
            } else if (activeDroneCount === 2) {
                // Drone 0 -> Array 0, Drone 1 -> Array 1
                // They will handle array 2 after finishing their first array
                state.currentArrayIndex = index;
                state.assignedArrays = index === 0 ? [0, 2] : [1]; // Drone 0 does arrays 0 & 2, Drone 1 does array 1
                state.arrayQueueIndex = 0;
            } else if (activeDroneCount === 3) {
                state.currentArrayIndex = index;
                state.assignedArrays = [index]; // Each drone gets one array
                state.arrayQueueIndex = 0;
            }
        });
        
        // Launch all drones
        drones.forEach((drone, index) => {
            const state = droneStates[index];
            if (state.currentArrayIndex >= 0 && state.currentArrayIndex < totalArrays) {
                flyToArray(drone, index, state.currentArrayIndex);
            }
        });
        
        isAnimating = true;
        startTime = Date.now();
        document.getElementById('status').textContent = 'Taking off...';
        document.getElementById('start-btn').disabled = true;
        document.getElementById('pause-btn').disabled = false;
    }
}

function flyToArray(drone, droneIndex, arrayIndex) {
    const state = droneStates[droneIndex];
    state.robotDirection = 1;
    state.isFlyingToArray = true;
    state.currentArrayIndex = arrayIndex;
    
    const arrayOffsets = [-30, 0, 30];
    const currentArrayOffset = arrayOffsets[arrayIndex];
    
    drone.userData.targetX = currentArrayOffset + 
                    (-PANEL_CONFIG.cols / 2) * (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) - 3;
    
    drone.userData.targetZ = (0 - PANEL_CONFIG.rows / 2) * (PANEL_CONFIG.panelHeight + PANEL_CONFIG.spacing) + 
                    (PANEL_CONFIG.panelHeight + PANEL_CONFIG.spacing) / 2;
    
    drone.userData.targetY = 5;
    drone.userData.currentArrayIndex = arrayIndex;
}
function pauseCleaning() {
if (isAnimating) {
if (!isPaused) {
isPaused = true;
lastPauseTime = Date.now();
document.getElementById('status').textContent = 'Paused';
document.getElementById('pause-btn').textContent = 'Resume';
} else {
isPaused = false;
pausedTime += Date.now() - lastPauseTime;
document.getElementById('status').textContent = 'Cleaning...';
document.getElementById('pause-btn').textContent = 'Pause';
}
}
}
function resetSimulation() {
    isAnimating = false;
    isPaused = false;
    cleaningProgress = 0;
    elapsedTime = 0;
    pausedTime = 0;
    
    // Re-enable fleet selection
    document.querySelectorAll('.fleet-btn').forEach(btn => btn.disabled = false);
    
    // Reset all drones
    drones.forEach((drone, index) => {
        drone.position.set(drone.userData.padX, 1, 0);
        drone.rotation.set(0, 0, 0);
        
        if (droneStates[index]) {
            droneStates[index].currentArrayIndex = index < activeDroneCount ? index : -1;
            droneStates[index].currentRow = 0;
            droneStates[index].robotDirection = 1;
            droneStates[index].isTransitioning = false;
            droneStates[index].isFlyingToArray = false;
            droneStates[index].isReturning = false;
            droneStates[index].isComplete = false;
            droneStates[index].assignedArrays = [];
            droneStates[index].arrayQueueIndex = 0;
            droneStates[index].batteryLevel = 100;
            droneStates[index].waterLevel = 30;
        }
    });
    
    // Reset panels...
    solarPanels.forEach(panel => {
        panel.cleanProgress = 0;
        const ctx = panel.dirtCtx;
        ctx.fillStyle = WEATHER_SETTINGS[currentWeather].dirtColor;
        ctx.fillRect(0, 0, panel.dirtCanvas.width, panel.dirtCanvas.height);
        panel.dirt.material.opacity = WEATHER_SETTINGS[currentWeather].dirtOpacity;
        panel.dirtTexture.needsUpdate = true;
    });
    
    document.getElementById('status').textContent = 'Ready';
    document.getElementById('t1-status').textContent = 'On Landing Pad';
    document.getElementById('time-elapsed').textContent = '0s';
    document.getElementById('efficiency').textContent = '0%';
    document.getElementById('progress-fill').style.width = '0%';
    document.getElementById('start-btn').disabled = false;
    document.getElementById('pause-btn').disabled = true;
}
function stopCleaning() {
    isAnimating = false;
    document.getElementById('status').textContent = 'Complete!';
    document.getElementById('t1-status').textContent = 'All drones landed';
    document.getElementById('start-btn').disabled = false;
    document.getElementById('pause-btn').disabled = true;
    
    // Re-enable fleet selection
    document.querySelectorAll('.fleet-btn').forEach(btn => btn.disabled = false);
}
function toggleComparison() {
solarPanels.forEach(panel => {
panel.dirt.visible = !panel.dirt.visible;
});
}
function changeWeather(weather) {
currentWeather = weather;
const settings = WEATHER_SETTINGS[weather];
scene.background = new THREE.Color(settings.skyColor);
scene.fog = new THREE.Fog(settings.fogColor, 100, 300);

rainParticles.visible = (weather === 'rainy');
dustParticles.visible = (weather === 'dusty');

solarPanels.forEach(panel => {
    if (panel.cleanProgress === 0) {
        const ctx = panel.dirtCtx;
        ctx.fillStyle = settings.dirtColor;
        ctx.fillRect(0, 0, panel.dirtCanvas.width, panel.dirtCanvas.height);
        panel.dirt.material.opacity = settings.dirtOpacity;
        panel.dirtTexture.needsUpdate = true;
    }
});

const messages = {
    clear: 'Even in clear weather, dust accumulates daily in desert environments.',
    dusty: 'Heavy dust accumulation can reduce panel efficiency by 40-60%!',
    rainy: 'Rain is falling, but panels still need cleaning...',
    postrain: 'Rainwater alone cannot remove mineral deposits, bird droppings, and stubborn grime. Specialized cleaning solutions and mechanical brushes are essential for optimal efficiency.',
    overcast: 'Humidity combines with dust to create stubborn grime that requires professional cleaning.'
};

showWeatherMessage(messages[weather]);

document.querySelectorAll('.weather-btn').forEach(btn => btn.classList.remove('active'));
document.querySelector(`[data-weather="${weather}"]`).classList.add('active');
}
function showWeatherMessage(message) {
const msgBox = document.getElementById('weather-message');
msgBox.textContent = message;
msgBox.style.display = 'block';
setTimeout(() => {
msgBox.style.display = 'none';
}, 5000);
}
function handleDroneArrayQueue() {
    drones.forEach((drone, index) => {
        const state = droneStates[index];
        
        // Skip if already returning or complete
        if (state.isReturning || state.isComplete) return;
        
        // Check if current array is complete
        if (state.currentRow >= PANEL_CONFIG.rows && !state.isFlyingToArray) {
            // Move to next array in queue
            state.arrayQueueIndex++;
            
            if (state.assignedArrays && state.arrayQueueIndex < state.assignedArrays.length) {
                // Get next array from queue
                const nextArray = state.assignedArrays[state.arrayQueueIndex];
                state.currentArrayIndex = nextArray;
                state.currentRow = 0;
                state.robotDirection = 1;
                flyToArray(drone, index, nextArray);
            } else {
                // All assigned arrays complete
                state.isReturning = true;
            }
        }
    });
}
function setCameraView(viewName) {
const view = cameraViews[viewName];
camera.position.set(view.x, view.y, view.z);
camera.lookAt(0, 0, 0);
document.querySelectorAll('.view-btn').forEach(btn => btn.classList.remove('active'));
document.querySelector(`[data-view="${viewName}"]`).classList.add('active');
}
function setupEventListeners() {
document.getElementById('start-btn').addEventListener('click', startCleaning);
document.getElementById('pause-btn').addEventListener('click', pauseCleaning);
document.getElementById('reset-btn').addEventListener('click', resetSimulation);
document.getElementById('compare-btn').addEventListener('click', toggleComparison);
document.querySelectorAll('.fleet-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        if (isAnimating) return; // Can't change during cleaning
        
        const droneCount = parseInt(btn.dataset.drones);
        createDroneFleet(droneCount);
        
        // Update active button
        document.querySelectorAll('.fleet-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Reset simulation with new fleet
        resetSimulation();
    });
});
document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => setCameraView(btn.dataset.view));
});

document.querySelectorAll('.weather-btn').forEach(btn => {
    btn.addEventListener('click', () => changeWeather(btn.dataset.weather));
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / (window.innerHeight - 69);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight - 69);
});
}

function getArrayPosition(arrayIndex) {
    const arrayOffsets = [-30, 0, 30];  // Just use this simple array
    const startX = arrayOffsets[arrayIndex] + 
                   (-PANEL_CONFIG.cols / 2) * (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) + 
                   (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing) / 2 - 
                   (PANEL_CONFIG.panelWidth + PANEL_CONFIG.spacing);
    const startZ = (0 - PANEL_CONFIG.rows / 2) * (PANEL_CONFIG.panelHeight + PANEL_CONFIG.spacing) + 
                   (PANEL_CONFIG.panelHeight + PANEL_CONFIG.spacing) / 2;
    const startY = 2 - (0 * 0.5) - 2;
    
    return { x: startX, y: startY, z: startZ };
}
window.addEventListener('load', init);