const THREE = window.THREE;
if (!THREE) throw new Error("Could not load the local Three.js library.");

const $ = (selector) => document.querySelector(selector);
const world = $("#world");
const minimapCanvas = $("#minimap-canvas");
const minimapContext = minimapCanvas.getContext("2d");
if (!minimapContext) throw new Error("Could not create the minimap canvas.");
const colors = {
  decks: [
    { name: "NIGHT SHIFT", color: "#e95a37", accent: "#f6d565" },
    { name: "POOL BLUE", color: "#3d8793", accent: "#f1dfbf" },
    { name: "PURPLE HAZE", color: "#7651a1", accent: "#f5b04a" },
    { name: "BONE CLUB", color: "#ddd1b8", accent: "#e95a37" },
    { name: "PARK GREEN", color: "#657c54", accent: "#e2d18a" },
    { name: "INK BLACK", color: "#282d2c", accent: "#f05a35" },
  ],
  wheels: [
    { name: "orange", color: "#f05a35" },
    { name: "cream", color: "#efe3c9" },
    { name: "mint", color: "#8cc9ad" },
    { name: "lilac", color: "#a99bd2" },
    { name: "black", color: "#282d2c" },
  ],
};

const settings = { sensitivity: 1, fov: 78, invert: false };
let selectedDeck = 0;
let selectedWheels = 0;
let gameStarted = false;
let paused = false;
let pointerLocked = false;
let score = 0;
let velocity = new THREE.Vector3();
let verticalSpeed = 0;
let grounded = true;
let jumpCount = 0;
let activeGrind = null;
let grindDistance = 0;
let jumpBufferTime = 0;
let coyoteTime = 0;
let olliePop = 0;
let landingCompression = 0;
let jumpHoldTime = 0;
let cameraShake = 0;
let sessionTime = 0;
let comboTime = 0;
let bestScore = Number(localStorage.getItem("concrete-dreams-best") || 0);
let audioContext = null;
let masterGain = null;
let dustTimer = 0;
let rideCameraRoll = 0;
let pushCooldown = 0;
let pushStrokeTime = 1;
const tricksThisAir = new Set();
const trickAnimations = [];
const completedTricks = [];
let pendingTrickScore = 0;
const keys = new Set();
const clock = new THREE.Clock();
const obstacles = [];
const villageColliders = [];
const WORLD_LIMIT = 155;
const MINIMAP_SIZE = 220;
const MAP_EXTENT = 165;
const JUMP_GRAVITY = 19.5;
const OLLIE_POP_DURATION = 0.24;
const JUMP_HOLD_DURATION = 0.14;
const JUMP_HOLD_ACCELERATION = 8.5;
const MOTION_SUBSTEP = 0.018;
const PUSH_STROKE_DURATION = 0.58;
const PUSH_CONTACT_TIME = 0.31;
const PLAYER_SPAWN = new THREE.Vector3(107, 1.65, 12);
const bankRampLayouts = [
  { x: -8.2, z: -3.2, width: 3.7, run: 3.6, height: 1.5, rotation: Math.PI },
  { x: 7.5, z: -10.5, width: 3.2, run: 4.4, height: 1.25, rotation: Math.PI },
];
const quarterPipeLayouts = [
  { x: -13.5, z: -12.5, width: 4.2, height: 2.3, rotation: Math.PI / 2 },
  { x: 12.5, z: 5.2, width: 4.4, height: 2.4, rotation: -Math.PI / 2 },
];
const halfPipeLayout = {
  x: 0,
  z: 23,
  length: 16,
  flatHalfWidth: 2.2,
  radius: 2.4,
  platformWidth: 1.2,
  rotation: 0,
};
const mapAreas = [
  { id: "downtown", name: "DOWNTOWN", subtitle: "THE CITY PLAZA", minX: -145, maxX: -25, minZ: -155, maxZ: -55, color: "#d99b59" },
  { id: "boardwalk", name: "RIVERFRONT", subtitle: "THE BOARDWALK", minX: -24, maxX: 155, minZ: -155, maxZ: -88, color: "#63b6b0" },
  { id: "village", name: "OLD TOWN", subtitle: "THE VILLAGE", minX: 52, maxX: 160, minZ: -86, maxZ: 88, color: "#e5bd70" },
  { id: "east-yard", name: "EAST YARD", subtitle: "THE SKATEPARK", minX: -50, maxX: 50, minZ: -40, maxZ: 40, color: "#ed603b" },
];
const outskirtsArea = { id: "outskirts", name: "OPEN COUNTRY", subtitle: "MAKE YOUR OWN LINE", color: "#8da377" };
let currentAreaId = null;
let areaBannerTime = 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#a8bbb5");
scene.fog = new THREE.Fog("#a8bbb5", 95, 260);
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.1, 420);
camera.rotation.order = "YXZ";
const cameraDirection = new THREE.Vector3();

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
  logarithmicDepthBuffer: true,
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setClearColor("#a8bbb5", 1);
world.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight("#d9ede7", "#5b5548", 1.8));
const sunlight = new THREE.DirectionalLight("#fff1cf", 3.35);
sunlight.position.set(-12, 19, 9);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(4096, 4096);
sunlight.shadow.camera.left = -115;
sunlight.shadow.camera.right = 115;
sunlight.shadow.camera.top = 115;
sunlight.shadow.camera.bottom = -115;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 180;
sunlight.shadow.bias = -0.00018;
sunlight.shadow.normalBias = 0.025;
sunlight.shadow.camera.updateProjectionMatrix();
scene.add(sunlight);
scene.add(sunlight.target);

const fillLight = new THREE.DirectionalLight("#9fc3b7", 0.55);
fillLight.position.set(18, 8, -22);
scene.add(fillLight);

function makeSky() {
  const geometry = new THREE.SphereGeometry(340, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color("#75a0a5") },
      horizonColor: { value: new THREE.Color("#d7d9c7") },
      bottomColor: { value: new THREE.Color("#eee9d6") },
      offset: { value: 12 },
      exponent: { value: 0.72 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        float upperMix = pow(max(h, 0.0), exponent);
        float lowerMix = smoothstep(-0.35, 0.08, h);
        vec3 color = mix(bottomColor, horizonColor, lowerMix);
        color = mix(color, topColor, upperMix);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(geometry, material);
  sky.renderOrder = -100;
  scene.add(sky);
  return sky;
}
const sky = makeSky();

const sunDisc = new THREE.Mesh(
  new THREE.SphereGeometry(4.8, 24, 12),
  new THREE.MeshBasicMaterial({ color: "#fff2c7", fog: false }),
);
sunDisc.position.set(-82, 68, -140);
scene.add(sunDisc);

function makeAsphaltTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d");
  let state = 837421;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  context.fillStyle = "#777a74";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 110; i++) {
    const shade = random() > 0.5 ? "38,40,37" : "220,215,199";
    context.fillStyle = `rgba(${shade},${0.018 + random() * 0.035})`;
    context.beginPath();
    context.ellipse(random() * 512, random() * 512, 8 + random() * 28, 4 + random() * 17, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
  for (let i = 0; i < 15000; i++) {
    const shade = Math.floor(88 + random() * 112);
    const alpha = 0.08 + random() * 0.24;
    context.fillStyle = `rgba(${shade},${shade},${shade - 3},${alpha})`;
    const size = 0.35 + random() * 1.5;
    context.fillRect(random() * 512, random() * 512, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 18);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function makeGrassTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d");
  let state = 476921;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  context.fillStyle = "#79856e";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 9000; i++) {
    const shade = random() > 0.52 ? "44,59,43" : "221,210,165";
    context.fillStyle = `rgba(${shade},${0.04 + random() * 0.16})`;
    context.fillRect(random() * 512, random() * 512, 0.5 + random() * 1.3, 1 + random() * 3);
  }
  for (let i = 0; i < 90; i++) {
    context.fillStyle = `rgba(59, 49, 37, ${0.025 + random() * 0.04})`;
    context.beginPath();
    context.ellipse(random() * 512, random() * 512, 8 + random() * 24, 4 + random() * 13, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(32, 32);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

const materials = {
  asphalt: new THREE.MeshStandardMaterial({ map: makeAsphaltTexture(), roughness: 0.98 }),
  grass: new THREE.MeshStandardMaterial({ map: makeGrassTexture(), roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ color: "#c5c6bb", roughness: 0.92 }),
  darkConcrete: new THREE.MeshStandardMaterial({ color: "#777d77", roughness: 0.9 }),
  paint: new THREE.MeshStandardMaterial({ color: "#e7d9bb", roughness: 0.9 }),
  orange: new THREE.MeshStandardMaterial({ color: "#ed603b", roughness: 0.82 }),
  steel: new THREE.MeshStandardMaterial({ color: "#7f8a88", metalness: 0.76, roughness: 0.28 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: "#3c4544", metalness: 0.66, roughness: 0.38 }),
  brick: new THREE.MeshStandardMaterial({ color: "#ad7960", roughness: 0.94 }),
  green: new THREE.MeshStandardMaterial({ color: "#516953", roughness: 1 }),
  bark: new THREE.MeshStandardMaterial({ color: "#554437", roughness: 1 }),
  leafDeep: new THREE.MeshStandardMaterial({ color: "#435d48", roughness: 1 }),
  leafGreen: new THREE.MeshStandardMaterial({ color: "#5e7650", roughness: 1 }),
  leafLight: new THREE.MeshStandardMaterial({ color: "#798458", roughness: 1 }),
};
const treeLeafShape = new THREE.IcosahedronGeometry(1, 1);
const treeFoliage = [materials.leafDeep, materials.leafGreen, materials.leafLight];

function box(parent, size, position, material, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, radiusTop, radiusBottom, height, position, material, rotation = [0, 0, 0], segments = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addGroundMark(points, material, radius, segments = 28) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0.035, z)));
  const mark = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 4, false), material);
  mark.receiveShadow = false;
  mark.castShadow = false;
  scene.add(mark);
}

function addStreetWear() {
  const crackMaterial = new THREE.MeshStandardMaterial({ color: "#464944", roughness: 1 });
  const skidMaterial = new THREE.MeshStandardMaterial({ color: "#454742", roughness: 1, transparent: true, opacity: 0.34, depthWrite: false });
  const cracks = [
    [[-21, 17], [-20.7, 16.4], [-21.2, 15.7], [-20.8, 14.8], [-21.5, 14.1], [-21.2, 13.2]],
    [[-20.8, 15.7], [-20.1, 15.5], [-19.6, 14.9]],
    [[-3.7, 19], [-3.3, 18.1], [-3.8, 17.4], [-3.4, 16.5], [-4.1, 15.8]],
    [[-3.5, 17.7], [-2.7, 17.4], [-2.2, 16.8]],
    [[18, 14], [17.6, 13.1], [18.2, 12.2], [17.8, 11.3], [18.5, 10.5]],
    [[18, 12.3], [17.1, 12], [16.5, 11.2]],
    [[-24, -4], [-23.3, -4.7], [-23.8, -5.5], [-23, -6.2], [-23.4, -7.1]],
    [[9, 20], [9.5, 19.2], [9.1, 18.5], [9.8, 17.7], [9.4, 16.8]],
    [[26, -11], [25.4, -11.8], [26, -12.6], [25.5, -13.4]],
    [[-13, 24], [-12.4, 23.2], [-12.8, 22.4], [-12, 21.7]],
  ];
  for (const crack of cracks) addGroundMark(crack, crackMaterial, 0.012, 24);

  const skidMarks = [
    [[-9, 7], [-7.8, 6.7], [-6.4, 6.8], [-5.2, 7.3]],
    [[5, 17], [6.4, 16.8], [7.6, 16.1], [8.8, 15.9]],
    [[13, -17], [14.2, -16.8], [15.2, -16.2], [16.5, -16.1]],
    [[-19, 9], [-18, 9.4], [-16.7, 9.3], [-15.5, 8.8]],
  ];
  for (const skid of skidMarks) addGroundMark(skid, skidMaterial, 0.024, 36);
}

function addGroundLabel(text, x, z, width, y = 0.022) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  context.font = `bold ${Math.min(62, 470 / (text.length * 0.62))}px monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "rgba(35, 40, 37, 0.48)";
  context.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 1.2),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  label.rotation.x = -Math.PI / 2;
  label.position.set(x, y, z);
  label.receiveShadow = false;
  label.castShadow = false;
  scene.add(label);
}

function addParkLayout() {
  const addStripe = (x, z, length, width, rotation = 0) => {
    const stripe = box(
      scene,
      [width, 0.012, length],
      [x, 0.026, z],
      materials.paint,
      { castShadow: false, receiveShadow: false },
    );
    stripe.rotation.y = rotation;
  };

  for (const x of [-10.2, 10.2]) {
    for (let z = -19; z < 12; z += 3.8) addStripe(x, z + 1, 2.1, 0.065);
  }
  for (const [left, right, back, front] of [
    [-22, -10.2, -18, 12],
    [-9.8, 9.8, -20, 12],
    [10.2, 22, -16, 14],
  ]) {
    addStripe((left + right) / 2, back, right - left, 0.065, Math.PI / 2);
    addStripe((left + right) / 2, front, right - left, 0.065, Math.PI / 2);
  }

  addGroundLabel("TRANSITION", -16, 8, 7.6);
  addGroundLabel("STREET", 0, 8, 4.8);
  addGroundLabel("TRANSITION", 16, 10, 7.6);
  addGroundLabel("HALF PIPE", 0, 14.2, 5.2);
  addGroundLabel("EAST YARD SKATEPARK", 0, -26, 13);
}

function addTree(x, z, scale, seed, castShadow = true) {
  let state = seed >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  const trunk = cylinder(tree, 0.11 * scale, 0.22 * scale, 3.8 * scale, [0, 1.9 * scale, 0], materials.bark, [0, 0, 0], 9);
  trunk.castShadow = castShadow;
  for (const direction of [-1, 1]) {
    const branch = cylinder(
      tree, 0.035 * scale, 0.075 * scale, 1.8 * scale,
      [direction * 0.44 * scale, 2.5 * scale, 0],
      materials.bark, [0, 0, direction * -0.58], 7,
    );
    branch.castShadow = castShadow;
  }

  for (let i = 0; i < 13; i++) {
    const leaf = new THREE.Mesh(treeLeafShape, treeFoliage[Math.floor(random() * treeFoliage.length)]);
    leaf.position.set(
      (random() - 0.5) * 2.4 * scale,
      (3.15 + random() * 2.3) * scale,
      (random() - 0.5) * 2.2 * scale,
    );
    leaf.scale.set(
      (0.72 + random() * 0.62) * scale,
      (0.78 + random() * 0.68) * scale,
      (0.72 + random() * 0.62) * scale,
    );
    leaf.rotation.set(random() * 0.4, random() * Math.PI, random() * 0.35);
    leaf.castShadow = castShadow;
    leaf.receiveShadow = true;
    tree.add(leaf);
  }
  scene.add(tree);
}

function drawDeckGraphic(context, style) {
  const { width, height } = context.canvas;
  const roundedPath = (inset, radius) => {
    context.beginPath();
    context.moveTo(inset + radius, inset);
    context.lineTo(width - inset - radius, inset);
    context.quadraticCurveTo(width - inset, inset, width - inset, inset + radius);
    context.lineTo(width - inset, height - inset - radius);
    context.quadraticCurveTo(width - inset, height - inset, width - inset - radius, height - inset);
    context.lineTo(inset + radius, height - inset);
    context.quadraticCurveTo(inset, height - inset, inset, height - inset - radius);
    context.lineTo(inset, inset + radius);
    context.quadraticCurveTo(inset, inset, inset + radius, inset);
    context.closePath();
  };

  context.clearRect(0, 0, width, height);
  context.save();
  roundedPath(0, 24);
  context.clip();

  const background = context.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, "#202b28");
  background.addColorStop(0.52, "#29302b");
  background.addColorStop(1, "#161d1b");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#f0e2c2";
  context.font = "700 30px Arial, sans-serif";
  context.fillText("CONCRETE", width / 2, 115);
  context.fillStyle = style.accent;
  context.font = "900 53px Arial, sans-serif";
  context.fillText("DREAMS", width / 2, 177);
  context.fillStyle = "#c5b99c";
  context.font = "600 17px Arial, sans-serif";
  context.fillText("SKATEBOARD CO.  /  CITY SERIES", width / 2, 229);

  context.strokeStyle = style.accent;
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(92, 267);
  context.lineTo(width - 92, 267);
  context.stroke();

  const sunX = width / 2;
  const sunY = 695;
  const sunRadius = 182;
  const sun = context.createRadialGradient(sunX - 40, sunY - 55, 8, sunX, sunY, sunRadius);
  sun.addColorStop(0, "#f5e3b7");
  sun.addColorStop(0.45, style.accent);
  sun.addColorStop(1, style.color);
  context.fillStyle = sun;
  context.beginPath();
  context.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
  context.fill();

  context.save();
  context.beginPath();
  context.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = "rgba(30, 39, 36, 0.72)";
  for (let i = 0; i < 7; i++) {
    const stripeY = sunY + 36 + i * 22;
    context.fillRect(sunX - sunRadius, stripeY, sunRadius * 2, 8 + i);
  }
  context.restore();

  context.fillStyle = "#1c2522";
  const buildings = [
    [24, 927, 61, 190], [91, 985, 46, 132], [145, 889, 72, 228],
    [221, 963, 57, 155], [285, 915, 68, 204], [359, 974, 51, 142], [416, 901, 72, 215],
  ];
  for (const [x, y, buildingWidth, buildingHeight] of buildings) {
    context.fillRect(x, y, buildingWidth, buildingHeight);
    context.fillStyle = style.accent;
    context.globalAlpha = 0.72;
    for (let row = y + 22; row < y + buildingHeight - 12; row += 31) {
      for (let col = x + 12; col < x + buildingWidth - 8; col += 22) {
        context.fillRect(col, row, 7, 10);
      }
    }
    context.globalAlpha = 1;
    context.fillStyle = "#1c2522";
  }

  context.fillStyle = "#35403b";
  context.beginPath();
  context.moveTo(34, 1095);
  context.lineTo(34, 1307);
  context.bezierCurveTo(34, 1398, 151, 1392, 187, 1293);
  context.bezierCurveTo(207, 1235, 226, 1214, 256, 1214);
  context.bezierCurveTo(286, 1214, 305, 1235, 325, 1293);
  context.bezierCurveTo(361, 1392, 478, 1398, 478, 1307);
  context.lineTo(478, 1095);
  context.lineTo(447, 1095);
  context.lineTo(447, 1294);
  context.bezierCurveTo(447, 1341, 393, 1349, 365, 1277);
  context.bezierCurveTo(336, 1203, 307, 1178, 256, 1178);
  context.bezierCurveTo(205, 1178, 176, 1203, 147, 1277);
  context.bezierCurveTo(119, 1349, 65, 1341, 65, 1294);
  context.lineTo(65, 1095);
  context.closePath();
  context.fill();

  context.strokeStyle = style.accent;
  context.lineWidth = 9;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(49, 1101);
  context.lineTo(49, 1306);
  context.bezierCurveTo(49, 1370, 143, 1371, 172, 1285);
  context.moveTo(463, 1101);
  context.lineTo(463, 1306);
  context.bezierCurveTo(463, 1370, 369, 1371, 340, 1285);
  context.stroke();

  context.strokeStyle = "#e9dec6";
  context.lineWidth = 17;
  context.beginPath();
  context.moveTo(256, 1066);
  context.lineTo(239, 1128);
  context.lineTo(265, 1167);
  context.moveTo(244, 1093);
  context.lineTo(213, 1121);
  context.moveTo(246, 1157);
  context.lineTo(226, 1200);
  context.moveTo(262, 1164);
  context.lineTo(286, 1195);
  context.stroke();
  context.fillStyle = "#e9dec6";
  context.beginPath();
  context.arc(260, 1044, 18, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#e9dec6";
  context.lineWidth = 9;
  context.beginPath();
  context.moveTo(211, 1210);
  context.lineTo(292, 1210);
  context.stroke();
  for (const wheelX of [224, 279]) {
    context.fillStyle = style.accent;
    context.beginPath();
    context.arc(wheelX, 1221, 8, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = "#f0e2c2";
  context.font = "700 29px Arial, sans-serif";
  context.fillText("EAST YARD", width / 2, 1483);
  context.fillStyle = style.accent;
  context.font = "600 17px Arial, sans-serif";
  context.fillText("AFTER HOURS  /  7-PLY MAPLE", width / 2, 1532);

  for (let i = 0; i < 90; i++) {
    const x = (i * 173) % width;
    const y = (i * 317) % height;
    context.fillStyle = i % 2 ? "rgba(255, 246, 222, 0.035)" : "rgba(0, 0, 0, 0.045)";
    context.fillRect(x, y, 2 + i % 4, 2 + (i * 3) % 5);
  }
  context.restore();

  context.save();
  roundedPath(13, 30);
  context.strokeStyle = style.accent;
  context.lineWidth = 7;
  context.stroke();
  roundedPath(25, 34);
  context.strokeStyle = "rgba(240, 226, 194, 0.68)";
  context.lineWidth = 2;
  context.stroke();
  context.restore();
}

function makeGripTapeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the skateboard grip texture.");
  context.fillStyle = "#252a28";
  context.fillRect(0, 0, canvas.width, canvas.height);
  let state = 19463;
  for (let i = 0; i < 5200; i++) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const x = state % canvas.width;
    state = (state * 1664525 + 1013904223) >>> 0;
    const y = state % canvas.height;
    context.fillStyle = state & 1 ? "rgba(255,255,255,.11)" : "rgba(0,0,0,.2)";
    context.fillRect(x, y, 1, 1);
  }
  context.fillStyle = "rgba(226,216,190,.58)";
  context.font = "700 18px Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("CD", canvas.width / 2, canvas.height / 2);
  context.fillStyle = "rgba(226,216,190,.32)";
  context.font = "8px monospace";
  context.fillText("CONCRETE DREAMS", canvas.width / 2, canvas.height / 2 + 17);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeWoodPlyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the skateboard ply texture.");
  for (let ply = 0; ply < 7; ply++) {
    context.fillStyle = ply % 2 ? "#e1c49a" : "#b98757";
    context.fillRect(0, ply * 18, canvas.width, 18);
    context.fillStyle = "rgba(75, 48, 30, .32)";
    context.fillRect(0, ply * 18, canvas.width, 2);
  }
  context.fillStyle = "#7a5035";
  context.fillRect(0, 126, canvas.width, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const gripTapeTexture = makeGripTapeTexture();
const woodPlyTexture = makeWoodPlyTexture();

function makeBoard() {
  const group = new THREE.Group();
  const wheels = [];
  const deckLength = 2.08;
  const deckHalfWidth = 0.39;
  const thickness = 0.095;
  const lengthSegments = 48;
  const widthSegments = 12;
  const vertices = [];
  const uvs = [];
  const indices = [];
  const gridSize = (lengthSegments + 1) * (widthSegments + 1);

  for (let surface = 0; surface < 2; surface++) {
    for (let row = 0; row <= lengthSegments; row++) {
      const t = row / lengthSegments;
      const longitudinal = t * 2 - 1;
      const endProgress = Math.max(0, (Math.abs(longitudinal) - 0.68) / 0.32);
      const kickHeight = endProgress * endProgress * (longitudinal < 0 ? 0.14 : 0.105);
      const halfWidth = deckHalfWidth * (1 - 0.19 * Math.pow(Math.abs(longitudinal), 5));
      for (let column = 0; column <= widthSegments; column++) {
        const across = column / widthSegments * 2 - 1;
        const y = 0.04 + across * across * 0.055 + kickHeight - surface * thickness;
        vertices.push(across * halfWidth, y, longitudinal * deckLength / 2);
        uvs.push(column / widthSegments, 1 - t);
      }
    }
  }

  const topStart = indices.length;
  for (let row = 0; row < lengthSegments; row++) {
    for (let column = 0; column < widthSegments; column++) {
      const a = row * (widthSegments + 1) + column;
      const b = a + 1;
      const c = a + widthSegments + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const topCount = indices.length - topStart;
  const bottomStart = indices.length;
  for (let row = 0; row < lengthSegments; row++) {
    for (let column = 0; column < widthSegments; column++) {
      const a = gridSize + row * (widthSegments + 1) + column;
      const b = a + 1;
      const c = a + widthSegments + 1;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const bottomCount = indices.length - bottomStart;
  const sideStart = indices.length;
  const addSide = (topA, topB, bottomB, bottomA) => {
    const start = vertices.length / 3;
    for (const [index, u, v] of [[topA, 0, 0], [topB, 1, 0], [bottomB, 1, 1], [bottomA, 0, 1]]) {
      vertices.push(vertices[index * 3], vertices[index * 3 + 1], vertices[index * 3 + 2]);
      uvs.push(u, v);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  for (let row = 0; row < lengthSegments; row++) {
    const left = row * (widthSegments + 1);
    const right = left + widthSegments;
    addSide(left, left + widthSegments + 1, gridSize + left + widthSegments + 1, gridSize + left);
    addSide(right + widthSegments + 1, right, gridSize + right, gridSize + right + widthSegments + 1);
  }
  for (let column = 0; column < widthSegments; column++) {
    const front = lengthSegments * (widthSegments + 1) + column;
    const back = column;
    addSide(front, front + 1, gridSize + front + 1, gridSize + front);
    addSide(back + 1, back, gridSize + back, gridSize + back + 1);
  }

  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  deckGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  deckGeo.setIndex(indices);
  deckGeo.addGroup(topStart, topCount, 0);
  deckGeo.addGroup(bottomStart, bottomCount, 1);
  deckGeo.addGroup(sideStart, indices.length - sideStart, 2);
  deckGeo.computeVertexNormals();
  deckGeo.computeBoundingSphere();

  const deckMaterials = [
    new THREE.MeshStandardMaterial({ map: gripTapeTexture, roughness: 0.98 }),
    new THREE.MeshStandardMaterial({ map: null, roughness: 0.82, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: woodPlyTexture, roughness: 0.74, side: THREE.DoubleSide }),
  ];
  const deck = new THREE.Mesh(deckGeo, deckMaterials);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const graphicCanvas = document.createElement("canvas");
  graphicCanvas.width = 512;
  graphicCanvas.height = 1792;
  const graphicContext = graphicCanvas.getContext("2d");
  if (!graphicContext) throw new Error("Could not create the skateboard graphic canvas.");
  drawDeckGraphic(graphicContext, colors.decks[selectedDeck]);
  const graphicTexture = new THREE.CanvasTexture(graphicCanvas);
  graphicTexture.colorSpace = THREE.SRGBColorSpace;
  deckMaterials[1].map = graphicTexture;
  deckMaterials[1].needsUpdate = true;

  const truckMaterial = materials.darkSteel;
  const wheelMaterials = [];
  for (const z of [-0.59, 0.59]) {
    box(group, [0.48, 0.035, 0.24], [0, -0.085, z], truckMaterial, { castShadow: false });
    cylinder(group, 0.045, 0.045, 0.68, [0, -0.145, z], truckMaterial, [0, 0, Math.PI / 2], 12);
    cylinder(group, 0.055, 0.045, 0.09, [0, -0.085, z], materials.steel, [0, 0, 0], 10);
    cylinder(group, 0.025, 0.025, 0.12, [0, -0.105, z], materials.darkSteel, [0, 0, 0], 8);
    for (const x of [-0.17, 0.17]) {
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.012, 8),
        materials.steel,
      );
      screw.position.set(x, 0.06, z);
      group.add(screw);
    }
    for (const x of [-0.39, 0.39]) {
      const wheelMaterial = new THREE.MeshStandardMaterial({ color: colors.wheels[selectedWheels].color, roughness: 0.48 });
      wheelMaterials.push(wheelMaterial);
      wheels.push(cylinder(group, 0.13, 0.13, 0.11, [x, -0.16, z], wheelMaterial, [0, 0, Math.PI / 2], 24));
      cylinder(group, 0.035, 0.035, 0.02, [x * 1.15, -0.16, z], materials.steel, [0, 0, Math.PI / 2], 12);
      const sidewall = new THREE.Mesh(
        new THREE.TorusGeometry(0.083, 0.006, 5, 16),
        materials.steel,
      );
      sidewall.rotation.y = Math.PI / 2;
      sidewall.position.set(x * 1.14, -0.16, z);
      sidewall.castShadow = false;
      group.add(sidewall);
    }
  }
  group.userData.updateGraphic = (style) => {
    drawDeckGraphic(graphicContext, style);
    graphicTexture.needsUpdate = true;
  };
  group.userData.wheelMaterials = wheelMaterials;
  group.userData.wheels = wheels;
  return group;
}

function applyBoardStyle() {
  const style = colors.decks[selectedDeck];
  for (const board of [lobbyBoard, rideBoard]) {
    board.userData.updateGraphic(style);
    for (const wheelMaterial of board.userData.wheelMaterials) {
      wheelMaterial.color.set(colors.wheels[selectedWheels].color);
    }
  }
  $("#board-name").textContent = style.name;
}

const lobbyBoard = makeBoard();
lobbyBoard.position.set(0.2, 0.17, 1.8);
lobbyBoard.rotation.set(0.04, -0.48, -0.08);
scene.add(lobbyBoard);

const player = new THREE.Group();
player.position.copy(PLAYER_SPAWN);
scene.add(player);
player.add(camera);
const rideBoard = makeBoard();
rideBoard.position.set(0, -1.35, -0.7);
rideBoard.rotation.set(0, 0, 0);
player.add(rideBoard);

function makeRiderLegs() {
  const makeWovenTexture = (base, thread) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create the rider fabric texture.");
    context.fillStyle = base;
    context.fillRect(0, 0, 128, 128);
    context.lineWidth = 1;
    for (let offset = -128; offset < 256; offset += 6) {
      context.strokeStyle = thread;
      context.beginPath();
      context.moveTo(offset, 0);
      context.lineTo(offset + 128, 128);
      context.stroke();
    }
    let state = 75421;
    for (let i = 0; i < 1400; i++) {
      state = (state * 1664525 + 1013904223) >>> 0;
      const x = state % 128;
      state = (state * 1664525 + 1013904223) >>> 0;
      const y = state % 128;
      context.fillStyle = state & 1 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.08)";
      context.fillRect(x, y, 1, 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    return texture;
  };
  const pantsMaterial = new THREE.MeshStandardMaterial({
    map: makeWovenTexture("#344d6a", "rgba(193,207,222,.09)"),
    roughness: 0.98,
  });
  const seamMaterial = new THREE.MeshStandardMaterial({ color: "#506985", roughness: 0.98 });
  const stitchMaterial = new THREE.MeshStandardMaterial({ color: "#8da0b4", roughness: 0.98 });
  const pocketMaterial = new THREE.MeshStandardMaterial({ color: "#2c415b", roughness: 0.98 });
  const shoeMaterial = new THREE.MeshStandardMaterial({
    map: makeWovenTexture("#8e8d82", "rgba(230,225,207,.07)"),
    roughness: 0.86,
  });
  const shoeAccent = new THREE.MeshStandardMaterial({ color: "#687471", roughness: 0.82 });
  const soleMaterial = new THREE.MeshStandardMaterial({ color: "#363835", roughness: 0.96 });
  const laceMaterial = new THREE.MeshStandardMaterial({ color: "#aaa99c", roughness: 0.9 });

  const makeLeg = (x, z, footYaw) => {
    const root = new THREE.Group();
    root.position.set(x, -0.4, z);
    root.scale.setScalar(0.91);
    player.add(root);
    cylinder(root, 0.125, 0.103, 0.46, [0, -0.22, 0], pantsMaterial, [0, 0, 0], 16);
    const outerSide = x < 0 ? -1 : 1;
    box(root, [0.008, 0.28, 0.004], [outerSide * 0.07, -0.23, -0.102], seamMaterial, { castShadow: false });
    box(root, [0.003, 0.26, 0.003], [outerSide * 0.055, -0.23, -0.112], stitchMaterial, { castShadow: false });
    box(root, [0.066, 0.078, 0.006], [0, -0.105, -0.122], pocketMaterial, { castShadow: false });
    box(root, [0.068, 0.003, 0.003], [0, -0.066, -0.126], stitchMaterial, { castShadow: false });
    box(root, [0.003, 0.072, 0.003], [-0.032, -0.105, -0.126], stitchMaterial, { castShadow: false });
    box(root, [0.003, 0.072, 0.003], [0.032, -0.105, -0.126], stitchMaterial, { castShadow: false });

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    root.add(knee);
    const kneeShape = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 10),
      pantsMaterial,
    );
    kneeShape.scale.set(0.102, 0.12, 0.09);
    kneeShape.position.set(0, -0.025, 0);
    knee.add(kneeShape);
    const shin = cylinder(knee, 0.102, 0.072, 0.4, [0, -0.2, 0], pantsMaterial, [0, 0, 0], 16);
    const cuff = cylinder(knee, 0.074, 0.075, 0.065, [0, -0.38, 0], seamMaterial, [0, 0, 0], 16);

    const foot = new THREE.Group();
    foot.position.set(0, -0.39, 0);
    foot.rotation.y = footYaw;
    knee.add(foot);
    const makeShoePart = (material, scale, position) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), material);
      mesh.scale.set(...scale);
      mesh.position.set(...position);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      foot.add(mesh);
      return mesh;
    };
    makeShoePart(soleMaterial, [0.13, 0.027, 0.185], [0, -0.095, -0.025]);
    makeShoePart(shoeMaterial, [0.118, 0.06, 0.17], [0, -0.037, -0.028]);
    makeShoePart(shoeMaterial, [0.104, 0.044, 0.075], [0, -0.025, -0.14]);
    box(foot, [0.014, 0.034, 0.11], [0.113, -0.012, -0.035], shoeAccent, { castShadow: false });
    box(foot, [0.014, 0.034, 0.11], [-0.113, -0.012, -0.035], shoeAccent, { castShadow: false });
    box(foot, [0.065, 0.012, 0.085], [0, 0.017, 0.105], shoeAccent, { castShadow: false });
    for (let lace = 0; lace < 3; lace++) {
      const laceBar = box(
        foot,
        [0.07, 0.006, 0.009],
        [0, 0.022, -0.092 + lace * 0.032],
        laceMaterial,
        { castShadow: false },
      );
      laceBar.rotation.y = lace % 2 ? -0.32 : 0.32;
    }
    return { root, knee, foot, shin, cuff };
  };

  return {
    front: makeLeg(-0.13, -0.93, 1.14),
    rear: makeLeg(0.13, -0.18, 1.52),
  };
}
const riderLegs = makeRiderLegs();

const particleCount = 180;
const particlePositions = new Float32Array(particleCount * 3);
const particleVelocities = Array.from({ length: particleCount }, () => new THREE.Vector3());
const particleLife = new Float32Array(particleCount);
const particleGeometry = new THREE.BufferGeometry();
particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
const particleMaterial = new THREE.PointsMaterial({
  color: "#d8d1bc",
  size: 0.09,
  transparent: true,
  opacity: 0.72,
  depthWrite: false,
  sizeAttenuation: true,
});
const particles = new THREE.Points(particleGeometry, particleMaterial);
particles.frustumCulled = false;
scene.add(particles);

function spawnDust(count = 8, intensity = 1, origin = player.position, drop = 1.42) {
  for (let i = 0; i < particleCount && count > 0; i++, count--) {
    if (particleLife[i] > 0) continue;
    particleLife[i] = 0.55 + Math.random() * 0.5;
    particlePositions[i * 3] = origin.x + (Math.random() - 0.5) * 0.7;
    particlePositions[i * 3 + 1] = origin.y - drop + Math.random() * 0.12;
    particlePositions[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.7;
    particleVelocities[i].set(
      (Math.random() - 0.5) * 0.9 * intensity - velocity.x * 0.12,
      0.25 + Math.random() * 0.45,
      (Math.random() - 0.5) * 0.9 * intensity - velocity.z * 0.12,
    );
  }
  particleGeometry.attributes.position.needsUpdate = true;
}

function updateParticles(delta) {
  for (let i = 0; i < particleCount; i++) {
    if (particleLife[i] <= 0) continue;
    particleLife[i] -= delta;
    if (particleLife[i] <= 0) {
      particlePositions[i * 3 + 1] = -100;
      continue;
    }
    particlePositions[i * 3] += particleVelocities[i].x * delta;
    particlePositions[i * 3 + 1] += particleVelocities[i].y * delta;
    particlePositions[i * 3 + 2] += particleVelocities[i].z * delta;
    particleVelocities[i].y -= 0.7 * delta;
  }
  particleGeometry.attributes.position.needsUpdate = true;
}

function buildPark() {
  box(scene, [340, 0.7, 340], [0, -0.38, 0], materials.grass, { castShadow: false });
  box(scene, [100, 0.04, 80], [0, -0.044, 0], materials.asphalt, { castShadow: false });
  addStreetWear();
  addParkLayout();

  // Open park edges keep the old yard connected to the rest of the town.
  for (const x of [-28, -14, 14, 28]) {
    box(scene, [0.13, 6, 0.13], [x, 3, -26], materials.darkSteel);
    box(scene, [5, 0.11, 0.16], [x, 6, -26], materials.darkSteel);
    const lamp = new THREE.PointLight("#ffe1a6", 22, 14, 2);
    lamp.position.set(x, 5.75, -25.6);
    scene.add(lamp);
    box(scene, [4.5, 0.06, 0.22], [x, 5.8, -25.6], new THREE.MeshBasicMaterial({ color: "#f5d69c" }), { castShadow: false });
  }
  // Background rooftops beyond the yard.
  for (let i = 0; i < 13; i++) {
    const x = -52 + i * 8.7;
    const height = 5 + (i % 4) * 2.1;
    const buildingMat = i % 2 ? materials.brick : materials.darkConcrete;
    box(scene, [7.6, height, 5], [x, height / 2 - 0.5, -42], buildingMat);
    box(scene, [7.6, 0.25, 5.1], [x, height - 0.38, -42], materials.darkSteel);
  }
  for (let i = 0; i < 9; i++) {
    const x = -41 + i * 10.25;
    addTree(x, -36 + (i % 2) * 1.8, 1.05 + (i % 3) * 0.16, 300 + i, false);
    if (i % 2 === 0) addTree(x + 2.8, 37, 1.08 + (i % 3) * 0.15, 340 + i, false);
  }
  for (let i = 0; i < 4; i++) {
    const z = -23 + i * 15;
    addTree(-49, z, 1.1 + (i % 2) * 0.18, 380 + i, false);
  }

  for (const ramp of bankRampLayouts) {
    addBankRamp(ramp.x, ramp.z, ramp.width, ramp.run, ramp.height, ramp.rotation);
  }
  for (const ramp of quarterPipeLayouts) {
    addQuarterPipe(ramp.x, ramp.z, ramp.width, ramp.height, ramp.rotation);
  }
  addHalfPipe(halfPipeLayout);

  // Low manual pad and a pair of launch platforms.
  box(scene, [4.2, 0.52, 2.5], [0, 0.26, -3.5], materials.darkConcrete);
  box(scene, [4.3, 0.055, 2.58], [0, 0.55, -3.5], materials.paint);
  box(scene, [2.4, 0.3, 1.8], [-15.5, 0.15, 4.5], materials.darkConcrete);
  box(scene, [2.5, 0.06, 1.9], [-15.5, 0.32, 4.5], materials.orange);
  box(scene, [2.4, 0.3, 1.8], [15.5, 0.15, -3], materials.darkConcrete);

  addRail(-4.3, 0, -3.5, 6.4, 1.05, 0.12);
  addRail(4.6, 0, 4, 5.6, 0.72, -0.1);
  addRail(0, 0, -15.5, 6.4, 1.0, 0.42);
  addRail(-18, 0, -2, 5.2, 0.65, -0.55);

  // Benches, planters and trees give the yard some scale.
  for (const z of [8, -19]) {
    box(scene, [4.4, 0.16, 0.58], [22, 0.52, z], materials.brick);
    box(scene, [0.16, 0.52, 0.16], [20.4, 0.26, z], materials.darkSteel);
    box(scene, [0.16, 0.52, 0.16], [23.6, 0.26, z], materials.darkSteel);
  }
  for (const [x, z] of [[-25, -9], [25, 19], [-31, 18], [31, -15]]) {
    box(scene, [2.1, 0.7, 2.1], [x, 0.35, z], materials.green);
    addTree(x, z, 0.82, Math.round(x * 13 + z * 7));
  }
}

function buildVillage() {
  const wallMaterials = ["#c18a6b", "#d4c6a6", "#82928a", "#b8a188"].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.94 }),
  );
  const roofMaterials = [
    new THREE.MeshStandardMaterial({ color: "#454a45", roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: "#76594b", roughness: 0.94 }),
    new THREE.MeshStandardMaterial({ color: "#59645e", roughness: 0.96 }),
  ];
  const windowMaterial = new THREE.MeshStandardMaterial({ color: "#849d98", roughness: 0.3, metalness: 0.12 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: "#e5d7b9", roughness: 0.9 });
  const doorMaterial = new THREE.MeshStandardMaterial({ color: "#4b5048", roughness: 0.88 });
  const signMaterial = new THREE.MeshStandardMaterial({ color: "#e6c777", roughness: 0.8 });

  const addHouse = (x, z, index, isShop = false) => {
    const width = isShop ? 12 : 9.5;
    const depth = isShop ? 9.5 : 8.5;
    const wallHeight = isShop ? 4.8 : 4.15;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    box(group, [width, wallHeight, depth], [0, wallHeight / 2, 0], isShop ? wallMaterials[1] : wallMaterials[index % wallMaterials.length]);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-width / 2 - 0.35, 0);
    roofShape.lineTo(width / 2 + 0.35, 0);
    roofShape.lineTo(0, isShop ? 1.6 : 2.35);
    roofShape.closePath();
    const roofGeometry = new THREE.ExtrudeGeometry(roofShape, { depth: depth + 0.7, bevelEnabled: false });
    roofGeometry.translate(0, wallHeight, -(depth + 0.7) / 2);
    const roof = new THREE.Mesh(roofGeometry, roofMaterials[index % roofMaterials.length]);
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    const front = depth / 2 + 0.065;
    if (isShop) {
      box(group, [3.7, 2.7, 0.12], [-3.6, 1.85, front], windowMaterial);
      box(group, [3.7, 2.7, 0.12], [3.6, 1.85, front], windowMaterial);
      box(group, [1.35, 2.4, 0.14], [0, 1.25, front], doorMaterial);
      box(group, [width + 0.15, 0.72, 0.26], [0, 4.1, front + 0.05], materials.darkSteel);
      box(group, [width - 0.5, 0.52, 0.05], [0, 4.1, front + 0.2], signMaterial);
      addGroundLabel("CORNER SHOP", x, z + depth / 2 + 1.3, 5);
    } else {
      box(group, [1.55, 1.3, 0.12], [-2.25, 2.72, front], trimMaterial);
      box(group, [1.35, 1.1, 0.14], [-2.25, 2.72, front + 0.04], windowMaterial);
      box(group, [1.55, 1.3, 0.12], [2.25, 2.72, front], trimMaterial);
      box(group, [1.35, 1.1, 0.14], [2.25, 2.72, front + 0.04], windowMaterial);
      box(group, [1.15, 2.35, 0.14], [0, 1.15, front], doorMaterial);
      box(group, [1.65, 0.12, 0.9], [0, 0.06, depth / 2 + 0.42], materials.concrete);
    }

    scene.add(group);
    villageColliders.push({ x, z, halfWidth: width / 2 + 0.25, halfDepth: depth / 2 + 0.25 });
  };

  for (const z of [-72, -48, -24, 0, 24, 48, 72]) {
    box(scene, [96, 0.025, 6.5], [106, -0.014, z], materials.asphalt, { castShadow: false, receiveShadow: false });
  }
  for (const x of [62, 92, 122, 152]) {
    box(scene, [6.5, 0.025, 150], [x, -0.014, 0], materials.asphalt, { castShadow: false, receiveShadow: false });
  }
  box(scene, [110, 0.03, 9.5], [99, -0.008, 0], materials.darkConcrete, { castShadow: false, receiveShadow: false });

  for (const x of [62, 92, 122, 152]) {
    for (let z = -65; z <= 65; z += 13) {
      box(scene, [0.14, 0.012, 3.2], [x, 0.006, z], materials.paint, { castShadow: false, receiveShadow: false });
    }
  }
  for (let x = 53; x <= 145; x += 12) {
    box(scene, [4.5, 0.012, 0.16], [x, 0.006, 0], materials.paint, { castShadow: false, receiveShadow: false });
  }

  for (const x of [77, 107, 137]) {
    for (const z of [-60, -36, -12, 12, 36, 60]) {
      if (x === 107 && z === 12) continue;
      addHouse(x, z, Math.round((x + z) / 12), x === 107 && z === -12);
    }
  }

  box(scene, [20, 0.06, 18], [107, 0.005, 12], materials.concrete, { castShadow: false });
  box(scene, [1.2, 0.12, 1.2], [98, 0.095, 5], materials.brick);
  box(scene, [1.2, 0.12, 1.2], [116, 0.095, 5], materials.brick);
  box(scene, [1.2, 0.12, 1.2], [98, 0.095, 19], materials.brick);
  box(scene, [1.2, 0.12, 1.2], [116, 0.095, 19], materials.brick);
  addGroundLabel("VILLAGE SQUARE", 107, 12, 9, 0.04);

  for (const z of [-60, -30, 30, 60]) {
    const poleX = 56;
    box(scene, [0.16, 5.4, 0.16], [poleX, 2.7, z], materials.darkSteel);
    box(scene, [1.1, 0.16, 0.2], [poleX + 0.42, 5.25, z], materials.darkSteel);
    box(scene, [0.42, 0.12, 0.24], [poleX + 0.82, 5.18, z], materials.orange, { castShadow: false });
    villageColliders.push({ x: poleX, z, halfWidth: 0.3, halfDepth: 0.3 });
  }

  for (let i = 0; i < 8; i++) {
    const offset = -126 + i * 36;
    addTree(offset, -145, 1.05 + (i % 3) * 0.12, 700 + i, false);
    addTree(offset, 145, 1.08 + (i % 2) * 0.14, 730 + i, false);
    if (i % 2 === 0) {
      addTree(-145, offset, 1.08 + (i % 3) * 0.12, 760 + i, false);
      addTree(145, offset, 1.05 + (i % 2) * 0.16, 790 + i, false);
    }
  }
}

function addRoadBetween(startX, startZ, endX, endZ, width) {
  const deltaX = endX - startX;
  const deltaZ = endZ - startZ;
  const road = box(
    scene,
    [width, 0.045, Math.hypot(deltaX, deltaZ)],
    [(startX + endX) / 2, -0.005, (startZ + endZ) / 2],
    materials.asphalt,
    { castShadow: false, receiveShadow: false },
  );
  road.rotation.y = Math.atan2(deltaX, deltaZ);
  return road;
}

function makeDowntownFacade() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the downtown facade texture.");
  context.fillStyle = "#b8b2a1";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 4; column++) {
      const x = 10 + column * 30;
      const y = 10 + row * 30;
      context.fillStyle = (row + column) % 4 === 0 ? "#e5bd70" : "#526e75";
      context.fillRect(x, y, 18, 19);
      context.fillStyle = "rgba(240, 233, 207, 0.45)";
      context.fillRect(x + 2, y + 2, 14, 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildDowntown() {
  const facadeTexture = makeDowntownFacade();
  const cityFacadeMaterials = ["#d0c3a9", "#a9b5ad", "#bf8e70"].map((color) => (
    new THREE.MeshStandardMaterial({ color, map: facadeTexture, roughness: 0.92 })
  ));
  const roofMaterials = [materials.darkConcrete, materials.brick, materials.green];

  box(scene, [120, 0.06, 100], [-85, -0.03, -105], materials.concrete, { castShadow: false });
  addRoadBetween(-23, -38, -73, -66, 12);
  box(scene, [12, 0.045, 82], [-73, -0.005, -109], materials.asphalt, { castShadow: false, receiveShadow: false });
  box(scene, [128, 0.045, 11], [-75, -0.005, -91], materials.asphalt, { castShadow: false, receiveShadow: false });
  box(scene, [12, 0.045, 54], [-119, -0.005, -119], materials.asphalt, { castShadow: false, receiveShadow: false });
  box(scene, [12, 0.045, 54], [-29, -0.005, -119], materials.asphalt, { castShadow: false, receiveShadow: false });
  for (let x = -132; x <= -18; x += 16) {
    box(scene, [7, 0.012, 0.12], [x, 0.025, -91], materials.paint, { castShadow: false, receiveShadow: false });
  }
  for (let z = -143; z <= -61; z += 13) {
    box(scene, [0.12, 0.012, 6], [-73, 0.025, z], materials.paint, { castShadow: false, receiveShadow: false });
  }
  addRoadBetween(22, -91, 62, -72, 9);

  box(scene, [34, 0.08, 34], [-73, 0.025, -113], materials.concrete, { castShadow: false });
  box(scene, [30, 0.06, 28], [-73, 0.09, -113], materials.darkConcrete, { castShadow: false });
  box(scene, [0.3, 0.11, 24], [-73, 0.14, -113], materials.orange, { castShadow: false });
  box(scene, [24, 0.22, 1.2], [-73, 0.2, -113], materials.brick);
  box(scene, [1.2, 0.22, 16], [-84, 0.2, -113], materials.brick);
  box(scene, [1.2, 0.22, 16], [-62, 0.2, -113], materials.brick);
  addRail(-73, 0, -117, 8, 0.68, 0);
  addRail(-83, 0, -106, 6, 0.48, Math.PI / 2);
  addGroundLabel("CITY PLAZA", -73, -128, 9, 0.035);
  addGroundLabel("DOWNTOWN", -73, -72, 10, 0.035);

  const buildings = [
    { x: -98, z: -132, w: 17, d: 17, h: 12, color: 0 },
    { x: -98, z: -104, w: 16, d: 17, h: 17, color: 1 },
    { x: -98, z: -72, w: 17, d: 15, h: 10, color: 2 },
    { x: -48, z: -134, w: 18, d: 17, h: 20, color: 1 },
    { x: -48, z: -104, w: 17, d: 17, h: 15, color: 2 },
    { x: -48, z: -72, w: 18, d: 15, h: 11, color: 0 },
    { x: -97, z: -148, w: 23, d: 9, h: 9, color: 2 },
    { x: -97, z: -62, w: 23, d: 8, h: 8, color: 0 },
  ];
  for (const [index, building] of buildings.entries()) {
    const geometry = new THREE.BoxGeometry(building.w, building.h, building.d);
    const facade = cityFacadeMaterials[building.color];
    const roof = roofMaterials[index % roofMaterials.length];
    const mesh = new THREE.Mesh(geometry, [facade, facade, roof, roof, facade, facade]);
    mesh.position.set(building.x, building.h / 2, building.z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    villageColliders.push({
      x: building.x,
      z: building.z,
      halfWidth: building.w / 2 + 0.6,
      halfDepth: building.d / 2 + 0.6,
    });
    box(scene, [building.w + 0.5, 0.35, building.d + 0.5], [building.x, building.h + 0.1, building.z], materials.darkSteel, {
      castShadow: false,
      receiveShadow: false,
    });
  }
}

function buildRiverfront() {
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: "#5c9293",
    roughness: 0.32,
    metalness: 0.12,
  });
  const boardwalkMaterial = new THREE.MeshStandardMaterial({ color: "#b28a60", roughness: 0.92 });
  box(scene, [180, 0.025, 13], [66, -0.016, -157], waterMaterial, { castShadow: false, receiveShadow: false });
  box(scene, [154, 0.1, 55], [66, 0.015, -119], materials.concrete, { castShadow: false });
  box(scene, [120, 0.06, 44], [66, 0.095, -119], materials.darkConcrete, { castShadow: false });
  for (let x = 8; x <= 124; x += 5) {
    box(scene, [0.08, 0.018, 43], [x, 0.14, -119], boardwalkMaterial, { castShadow: false, receiveShadow: false });
  }
  box(scene, [126, 0.08, 1.1], [66, 0.2, -141], materials.brick, { castShadow: false });
  box(scene, [126, 0.08, 1.1], [66, 0.2, -97], materials.brick, { castShadow: false });
  addRail(66, 0, -139, 112, 0.88, 0);
  addRoadBetween(-11, -91, 22, -91, 10);
  addGroundLabel("RIVERFRONT", 66, -104, 11, 0.17);

  for (const x of [18, 46, 74, 102, 130]) {
    cylinder(scene, 0.09, 0.14, 4.8, [x, 2.4, -101], materials.darkSteel, [0, 0, 0], 10);
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 10, 8),
      new THREE.MeshBasicMaterial({ color: "#f6d69a" }),
    );
    lantern.position.set(x, 4.65, -101);
    scene.add(lantern);
  }
  for (const x of [30, 66, 102]) {
    box(scene, [5.2, 0.15, 0.6], [x, 0.55, -108], materials.brick);
    box(scene, [0.14, 0.55, 0.14], [x - 2.2, 0.28, -108], materials.darkSteel);
    box(scene, [0.14, 0.55, 0.14], [x + 2.2, 0.28, -108], materials.darkSteel);
  }
}

function addBankRamp(x, z, width, run, height, rotation = Math.PI) {
  const ramp = new THREE.Group();
  const vertices = [];
  const indices = [];
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = height * t * t;
    const xx = run * (t - 0.5);
    vertices.push(xx, y, -width / 2, xx, y, width / 2);
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo, materials.darkConcrete);
  surface.material = materials.darkConcrete;
  surface.castShadow = true;
  surface.receiveShadow = true;
  ramp.add(surface);
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-run / 2, 0);
  sideShape.lineTo(run / 2, 0);
  sideShape.lineTo(run / 2, height);
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    sideShape.lineTo(run * (t - 0.5), height * t * t);
  }
  sideShape.closePath();
  const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.06, bevelEnabled: false });
  for (const sideZ of [-width / 2 - 0.06, width / 2]) {
    const side = new THREE.Mesh(sideGeo, materials.concrete);
    side.position.z = sideZ;
    side.castShadow = true;
    ramp.add(side);
  }
  const coping = cylinder(ramp, 0.055, 0.055, width, [run / 2, height + 0.03, 0], materials.steel, [Math.PI / 2, 0, 0], 12);
  coping.castShadow = true;
  ramp.position.set(x, 0, z);
  ramp.rotation.y = rotation;
  scene.add(ramp);
}

function addQuarterPipe(x, z, width, height, rotation = 0) {
  const ramp = new THREE.Group();
  const vertices = [];
  const indices = [];
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * Math.PI / 2;
    const y = height * (1 - Math.cos(angle));
    const run = height * Math.sin(angle);
    vertices.push(run, y, -width / 2, run, y, width / 2);
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo, materials.darkConcrete);
  surface.castShadow = true;
  surface.receiveShadow = true;
  ramp.add(surface);
  const sideShape = new THREE.Shape();
  sideShape.moveTo(0, 0);
  sideShape.lineTo(height, height);
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    sideShape.lineTo(height * Math.sin(t * Math.PI / 2), height * (1 - Math.cos(t * Math.PI / 2)));
  }
  sideShape.closePath();
  const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.08, bevelEnabled: false });
  for (const sideZ of [-width / 2 - 0.08, width / 2]) {
    const side = new THREE.Mesh(sideGeo, materials.concrete);
    side.position.z = sideZ;
    side.castShadow = true;
    ramp.add(side);
  }
  cylinder(ramp, 0.055, 0.055, width, [height, height + 0.04, 0], materials.steel, [Math.PI / 2, 0, 0], 12);
  ramp.position.set(x, 0, z);
  ramp.rotation.y = rotation;
  scene.add(ramp);
}

function halfPipeSurfaceHeight(localX, layout) {
  const distanceFromFlat = Math.abs(localX) - layout.flatHalfWidth;
  if (distanceFromFlat <= 0) return 0;
  if (distanceFromFlat <= layout.radius) {
    return layout.radius - Math.sqrt(Math.max(0, layout.radius ** 2 - distanceFromFlat ** 2));
  }
  if (distanceFromFlat <= layout.radius + layout.platformWidth) return layout.radius;
  return null;
}

function reachedHalfPipeLip(previousX, previousZ, currentX, currentZ, layout) {
  const toLocal = (x, z) => {
    const dx = x - layout.x;
    const dz = z - layout.z;
    return {
      x: dx * Math.cos(layout.rotation) - dz * Math.sin(layout.rotation),
      z: dx * Math.sin(layout.rotation) + dz * Math.cos(layout.rotation),
    };
  };
  const previous = toLocal(previousX, previousZ);
  const current = toLocal(currentX, currentZ);
  if (Math.abs(previous.z) > layout.length / 2 || Math.abs(current.z) > layout.length / 2) return false;
  const previousDistance = Math.abs(previous.x);
  const currentDistance = Math.abs(current.x);
  const lipDistance = layout.flatHalfWidth + layout.radius;
  return previousDistance < lipDistance
    && currentDistance >= lipDistance - 0.16
    && currentDistance > previousDistance;
}

function addHalfPipe(layout) {
  const ramp = new THREE.Group();
  const steps = 48;
  const profile = [];
  for (let i = steps; i >= 0; i--) {
    const angle = (i / steps) * Math.PI / 2;
    profile.push([
      -(layout.flatHalfWidth + layout.radius * Math.sin(angle)),
      layout.radius * (1 - Math.cos(angle)),
    ]);
  }
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI / 2;
    profile.push([
      layout.flatHalfWidth + layout.radius * Math.sin(angle),
      layout.radius * (1 - Math.cos(angle)),
    ]);
  }

  const vertices = [];
  const indices = [];
  for (let i = 0; i < profile.length; i++) {
    const [x, y] = profile[i];
    vertices.push(x, y, -layout.length / 2, x, y, layout.length / 2);
    if (i < profile.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const surface = new THREE.Mesh(geometry, materials.darkConcrete);
  surface.castShadow = true;
  surface.receiveShadow = true;
  ramp.add(surface);

  const outerEdge = layout.flatHalfWidth + layout.radius;
  for (const side of [-1, 1]) {
    box(
      ramp,
      [layout.platformWidth + 0.04, 0.18, layout.length],
      [side * (outerEdge + layout.platformWidth / 2 - 0.02), layout.radius - 0.09, 0],
      materials.concrete,
    );
    box(
      ramp,
      [0.12, layout.radius, layout.length],
      [side * (outerEdge + layout.platformWidth), layout.radius / 2, 0],
      materials.darkSteel,
    );
    box(
      ramp,
      [0.055, 0.018, layout.length],
      [side * (outerEdge + 0.22), layout.radius + 0.01, 0],
      materials.orange,
      { castShadow: false, receiveShadow: false },
    );
    cylinder(
      ramp,
      0.06,
      0.06,
      layout.length + 0.08,
      [side * outerEdge, layout.radius + 0.035, 0],
      materials.steel,
      [Math.PI / 2, 0, 0],
      16,
    );
  }

  ramp.position.set(layout.x, 0, layout.z);
  ramp.rotation.y = layout.rotation;
  scene.add(ramp);
}

function addRail(x, y, z, length, height, rotation = 0) {
  const rail = new THREE.Group();
  cylinder(rail, 0.065, 0.065, length, [0, height, 0], materials.steel, [0, 0, Math.PI / 2], 12);
  const supportCount = Math.max(2, Math.floor(length / 1.8));
  for (let i = 0; i < supportCount; i++) {
    const offset = -length / 2 + (length / (supportCount - 1)) * i;
    box(rail, [0.11, height, 0.11], [offset, height / 2, 0], materials.darkSteel);
    box(rail, [0.35, 0.08, 0.35], [offset, 0.04, 0], materials.darkSteel);
  }
  rail.position.set(x, y, z);
  rail.rotation.y = rotation;
  scene.add(rail);
  obstacles.push({ type: "rail", x, y, z, length, height, rotation });
}

buildPark();
buildVillage();
buildDowntown();
buildRiverfront();
applyBoardStyle();

const deckSwatches = $("#deck-swatches");
colors.decks.forEach((deck, index) => {
  const button = document.createElement("button");
  button.className = `swatch${index === selectedDeck ? " selected" : ""}`;
  button.style.background = deck.color;
  button.title = deck.name;
  button.setAttribute("aria-label", `${deck.name} deck`);
  button.addEventListener("click", () => {
    selectedDeck = index;
    deckSwatches.querySelectorAll(".swatch").forEach((swatch, i) => swatch.classList.toggle("selected", i === index));
    applyBoardStyle();
  });
  deckSwatches.appendChild(button);
});
const wheelSwatches = $("#wheel-swatches");
colors.wheels.forEach((wheel, index) => {
  const button = document.createElement("button");
  button.className = `swatch${index === selectedWheels ? " selected" : ""}`;
  button.style.background = wheel.color;
  button.title = `${wheel.name} wheels`;
  button.setAttribute("aria-label", `${wheel.name} wheels`);
  button.addEventListener("click", () => {
    selectedWheels = index;
    wheelSwatches.querySelectorAll(".swatch").forEach((swatch, i) => swatch.classList.toggle("selected", i === index));
    applyBoardStyle();
  });
  wheelSwatches.appendChild(button);
});

function showPause() {
  paused = true;
  $("#pause-screen").classList.remove("hidden");
  $("#game-toast").classList.add("hidden");
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  paused = false;
  $("#pause-screen").classList.add("hidden");
  $("#game-toast").classList.remove("hidden");
  renderer.domElement.requestPointerLock();
}

$("#start-button").addEventListener("click", () => {
  initAudio();
  score = 0;
  comboTime = 0;
  sessionTime = 0;
  $("#trick-score").textContent = "0";
  gameStarted = true;
  $("#game-root").classList.add("is-playing");
  $(".vignette").classList.add("hidden");
  $("#lobby").classList.add("hidden");
  $("#game-hud").classList.remove("hidden");
  $("#game-toast").classList.remove("hidden");
  player.position.copy(PLAYER_SPAWN);
  currentAreaId = getMapArea(player.position.x, player.position.z).id;
  $("#hud-district").textContent = getMapArea(player.position.x, player.position.z).name;
  velocity.set(0, 0, 0);
  pushCooldown = 0;
  pushStrokeTime = 1;
  verticalSpeed = 0;
  grounded = true;
  jumpCount = 0;
  activeGrind = null;
  jumpBufferTime = 0;
  coyoteTime = 0;
  olliePop = 0;
  jumpHoldTime = 0;
  landingCompression = 0;
  tricksThisAir.clear();
  trickAnimations.length = 0;
  completedTricks.length = 0;
  pendingTrickScore = 0;
  player.rotation.y = 0;
  rideBoard.position.y = -1.35;
  rideBoard.rotation.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);
  camera.position.set(0, 0, 0);
  camera.position.set(0, 0, 0);
  cameraShake = 0;
  renderer.domElement.requestPointerLock();
});
$("#leave-game").addEventListener("click", showPause);
$("#resume-button").addEventListener("click", resumeGame);
$("#lobby-button").addEventListener("click", () => {
  paused = false;
  gameStarted = false;
  $("#game-root").classList.remove("is-playing");
  $(".vignette").classList.remove("hidden");
  $("#pause-screen").classList.add("hidden");
  $("#game-hud").classList.add("hidden");
  $("#lobby").classList.remove("hidden");
  player.position.copy(PLAYER_SPAWN);
  velocity.set(0, 0, 0);
  pushCooldown = 0;
  pushStrokeTime = 1;
  verticalSpeed = 0;
  grounded = true;
  jumpCount = 0;
  activeGrind = null;
  jumpBufferTime = 0;
  coyoteTime = 0;
  olliePop = 0;
  jumpHoldTime = 0;
  landingCompression = 0;
  tricksThisAir.clear();
  trickAnimations.length = 0;
  completedTricks.length = 0;
  pendingTrickScore = 0;
  player.rotation.y = 0;
  rideBoard.position.y = -1.35;
  rideBoard.rotation.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);
});

const modal = $("#settings-modal");
$("#settings-button").addEventListener("click", () => modal.classList.remove("hidden"));
$("#close-settings").addEventListener("click", () => modal.classList.add("hidden"));
$("#done-settings").addEventListener("click", () => modal.classList.add("hidden"));
modal.addEventListener("click", (event) => {
  if (event.target === modal) modal.classList.add("hidden");
});
$("#sensitivity-input").addEventListener("input", (event) => {
  settings.sensitivity = Number(event.target.value);
  $("#sensitivity-value").value = `${settings.sensitivity.toFixed(1)}×`;
});
$("#fov-input").addEventListener("input", (event) => {
  settings.fov = Number(event.target.value);
  $("#fov-value").value = `${settings.fov}°`;
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
});
$("#invert-input").addEventListener("change", (event) => { settings.invert = event.target.checked; });
document.addEventListener("pointerlockchange", () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (pointerLocked) {
    paused = false;
    $("#pause-screen").classList.add("hidden");
    $("#game-toast").classList.add("hidden");
  } else if (gameStarted && !paused) {
    $("#game-toast").classList.remove("hidden");
  }
});
renderer.domElement.addEventListener("click", () => {
  if (gameStarted && !paused && !pointerLocked) renderer.domElement.requestPointerLock();
});
document.addEventListener("mousemove", (event) => {
  if (!pointerLocked || !gameStarted) return;
  const factor = 0.002 * settings.sensitivity;
  player.rotation.y -= event.movementX * factor;
  camera.rotation.x += event.movementY * factor * (settings.invert ? -1 : 1);
  camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x, -1.48, 1.48);
});
document.addEventListener("keydown", (event) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (event.code === "Escape" && gameStarted && !paused) showPause();
  if (event.code === "Space" && !event.repeat && gameStarted && !paused) requestJump();
  if (event.code === "KeyQ" && !event.repeat && gameStarted && !paused) performBoardTrick("kickflip");
  if (event.code === "KeyE" && !event.repeat && gameStarted && !paused) {
    if (activeGrind || !grounded) performBoardTrick("360 shuvit");
    else startGrind();
  }
});
document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

function resolveVillageCollisions() {
  const clearance = 0.55;
  for (const collider of villageColliders) {
    const dx = player.position.x - collider.x;
    const dz = player.position.z - collider.z;
    const overlapX = collider.halfWidth + clearance - Math.abs(dx);
    const overlapZ = collider.halfDepth + clearance - Math.abs(dz);
    if (overlapX <= 0 || overlapZ <= 0) continue;

    if (overlapX < overlapZ) {
      const direction = Math.sign(dx) || -Math.sign(velocity.x) || 1;
      player.position.x = collider.x + direction * (collider.halfWidth + clearance);
      velocity.x = 0;
    } else {
      const direction = Math.sign(dz) || -Math.sign(velocity.z) || 1;
      player.position.z = collider.z + direction * (collider.halfDepth + clearance);
      velocity.z = 0;
    }
  }
}

function terrainHeight(x, z) {
  let height = 0;
  for (const ramp of bankRampLayouts) {
    const localX = (x - ramp.x) * Math.cos(ramp.rotation) - (z - ramp.z) * Math.sin(ramp.rotation);
    const localZ = (x - ramp.x) * Math.sin(ramp.rotation) + (z - ramp.z) * Math.cos(ramp.rotation);
    if (Math.abs(localZ) <= ramp.width / 2 && localX >= -ramp.run / 2 && localX <= ramp.run / 2) {
      const t = (localX + ramp.run / 2) / ramp.run;
      height = Math.max(height, ramp.height * t * t);
    }
  }
  for (const ramp of quarterPipeLayouts) {
    const dx = x - ramp.x;
    const dz = z - ramp.z;
    const localX = dx * Math.cos(ramp.rotation) - dz * Math.sin(ramp.rotation);
    const localZ = dx * Math.sin(ramp.rotation) + dz * Math.cos(ramp.rotation);
    if (Math.abs(localZ) <= ramp.width / 2 && localX >= 0 && localX <= ramp.height) {
      const progress = localX / ramp.height;
      height = Math.max(height, ramp.height * (1 - Math.sqrt(1 - progress * progress)));
    }
  }
  const halfPipeX = (x - halfPipeLayout.x) * Math.cos(halfPipeLayout.rotation)
    - (z - halfPipeLayout.z) * Math.sin(halfPipeLayout.rotation);
  const halfPipeZ = (x - halfPipeLayout.x) * Math.sin(halfPipeLayout.rotation)
    + (z - halfPipeLayout.z) * Math.cos(halfPipeLayout.rotation);
  if (Math.abs(halfPipeZ) <= halfPipeLayout.length / 2) {
    const halfPipeHeight = halfPipeSurfaceHeight(halfPipeX, halfPipeLayout);
    if (halfPipeHeight !== null) height = Math.max(height, halfPipeHeight);
  }
  for (const pad of [{ x: 0, z: -3.5, w: 4.2, d: 2.5, h: 0.55 }, { x: -15.5, z: 4.5, w: 2.4, d: 1.8, h: 0.32 }, { x: 15.5, z: -3, w: 2.4, d: 1.8, h: 0.3 }]) {
    if (Math.abs(x - pad.x) < pad.w / 2 && Math.abs(z - pad.z) < pad.d / 2) height = Math.max(height, pad.h);
  }
  return height;
}

function terrainGradient(x, z) {
  const sample = 0.2;
  return new THREE.Vector2(
    (terrainHeight(x + sample, z) - terrainHeight(x - sample, z)) / (sample * 2),
    (terrainHeight(x, z + sample) - terrainHeight(x, z - sample)) / (sample * 2),
  );
}

function requestJump() {
  jumpBufferTime = 0.16;
  if (grounded || coyoteTime > 0 || activeGrind) performJump();
}

function initAudio() {
  if (audioContext) {
    if (audioContext.state === "suspended") audioContext.resume();
    return;
  }
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = audioContext.createGain();
  masterGain.gain.value = 0.16;
  masterGain.connect(audioContext.destination);
}

function playTone(frequency, duration, type = "sine", volume = 0.25, slide = 0) {
  if (!audioContext || !masterGain) return;
  const now = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, frequency + slide), now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  oscillator.connect(gain);
  gain.connect(masterGain);
  oscillator.start(now);
  oscillator.stop(now + duration);
}

function performJump() {
  initAudio();
  playTone(95, 0.16, "triangle", 0.22, 125);
  cameraShake = Math.max(cameraShake, 0.08);
  if (activeGrind) finishGrind();
  verticalSpeed = 8.2 + Math.min(velocity.length() * 0.13, 2.2);
  grounded = false;
  coyoteTime = 0;
  jumpBufferTime = 0;
  jumpHoldTime = JUMP_HOLD_DURATION;
  olliePop = OLLIE_POP_DURATION;
  landingCompression = 0;
  jumpCount++;
  $("#game-toast").textContent = "OLLIE!";
  $("#game-toast").classList.remove("hidden");
  window.setTimeout(() => {
    if (pointerLocked) $("#game-toast").classList.add("hidden");
  }, 850);
}

function performBoardTrick(name) {
  const tricks = {
    kickflip: { label: "KICKFLIP", axis: "roll", angle: Math.PI * 2, duration: 0.62, points: 180 },
    "360 shuvit": { label: "360 SHUVIT", axis: "yaw", angle: Math.PI * 2, duration: 0.7, points: 240 },
  };
  const trick = tricks[name];
  if (grounded && !activeGrind) {
    $("#game-toast").textContent = "OLLIE FIRST, THEN TRICK";
    $("#game-toast").classList.remove("hidden");
    return;
  }
  if (tricksThisAir.has(name)) return;
  if (activeGrind) {
    finishGrind();
    grounded = false;
    verticalSpeed = Math.max(verticalSpeed, 4.2);
  }
  tricksThisAir.add(name);
  trickAnimations.push({ ...trick, elapsed: 0 });
  jumpCount = Math.max(1, jumpCount);
  $("#game-toast").textContent = trick.label;
  $("#game-toast").classList.remove("hidden");
}

function advanceTrickAnimations(delta) {
  let roll = 0;
  let yaw = 0;
  let animating = false;
  let completed = false;
  for (let i = trickAnimations.length - 1; i >= 0; i--) {
    const trick = trickAnimations[i];
    trick.elapsed += delta;
    const progress = Math.min(1, trick.elapsed / trick.duration);
    if (progress === 1) {
      const comboMultiplier = 1 + (tricksThisAir.size - 1) * 0.5;
      pendingTrickScore += Math.round(trick.points * comboMultiplier);
      completedTricks.unshift(trick.label);
      comboTime = 2.8;
      playTone(trick.axis === "roll" ? 220 : 180, 0.09, "square", 0.12, 180);
      trickAnimations.splice(i, 1);
      completed = true;
      continue;
    }
    const easedProgress = progress * progress * (3 - 2 * progress);
    if (trick.axis === "roll") roll += trick.angle * easedProgress;
    else yaw += trick.angle * easedProgress;
    animating = true;
  }
  return { roll, yaw, animating, completed };
}

function findGrindRail(automatic = false) {
  const boardHeight = player.position.y - 1.35;
  for (const rail of obstacles) {
    const local = new THREE.Vector3(player.position.x - rail.x, 0, player.position.z - rail.z)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), -rail.rotation);
    if (
      Math.abs(local.x) > rail.length / 2 + (automatic ? 0.2 : 0.65)
      || Math.abs(local.z) > (automatic ? 0.7 : 1.2)
      || Math.abs(boardHeight - (rail.y + rail.height)) > (automatic ? 0.35 : 1.35)
    ) continue;
    return rail;
  }
  return null;
}

function startGrind(rail = findGrindRail()) {
  if (velocity.length() < 1.5) {
    $("#game-toast").textContent = "BUILD SPEED TO GRIND";
    $("#game-toast").classList.remove("hidden");
    return false;
  }
  if (!rail) {
    $("#game-toast").textContent = "OLLIE OVER A RAIL OR MOVE CLOSER";
    $("#game-toast").classList.remove("hidden");
    return false;
  }

  const local = new THREE.Vector3(player.position.x - rail.x, 0, player.position.z - rail.z)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), -rail.rotation);
  const tangent = new THREE.Vector3(Math.cos(rail.rotation), 0, -Math.sin(rail.rotation));
  const projectedSpeed = velocity.dot(tangent);
  const facing = new THREE.Vector3(0, 0, -1).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    player.rotation.y,
  );
  const direction = Math.abs(projectedSpeed) > 0.25
    ? Math.sign(projectedSpeed)
    : Math.sign(facing.dot(tangent)) || 1;
  const localPosition = new THREE.Vector3(
    THREE.MathUtils.clamp(local.x, -rail.length / 2 + 0.12, rail.length / 2 - 0.12),
    0,
    0,
  ).applyAxisAngle(new THREE.Vector3(0, 1, 0), rail.rotation);

  activeGrind = { rail, direction, speed: THREE.MathUtils.clamp(Math.abs(projectedSpeed), 3, 9) };
  initAudio();
  playTone(145, 0.12, "triangle", 0.13, -40);
  grindDistance = 0;
  grounded = false;
  verticalSpeed = 0;
  player.position.x = rail.x + localPosition.x;
  player.position.z = rail.z + localPosition.z;
  player.position.y = rail.y + rail.height + 1.605;
  velocity.copy(tangent).multiplyScalar(direction * activeGrind.speed);
  rideBoard.rotation.y = rail.rotation + Math.PI / 2 - player.rotation.y;
  $("#game-toast").textContent = "GRINDING  ·  SPACE TO OLLIE";
  $("#game-toast").classList.remove("hidden");
  return true;
}

function finishGrind() {
  if (!activeGrind) return;
  const points = Math.round(100 + grindDistance * 55);
  if (grindDistance > 0.2) {
    score += points;
    $("#trick-score").textContent = score.toLocaleString();
    $("#game-toast").textContent = `CLEAN GRIND  +${points}`;
    $("#game-toast").classList.remove("hidden");
    window.setTimeout(() => {
      if (pointerLocked) $("#game-toast").classList.add("hidden");
    }, 1000);
  }
  activeGrind = null;
  rideBoard.rotation.y = 0;
}

function updatePlayer(delta) {
  camera.getWorldDirection(cameraDirection);
  const lookingDown = cameraDirection.y < -0.34;
  riderLegs.front.root.visible = lookingDown;
  riderLegs.rear.root.visible = lookingDown;
  if (!gameStarted || paused) return;
  if (grounded) coyoteTime = 0.12;
  else coyoteTime = Math.max(0, coyoteTime - delta);
  const trickPose = advanceTrickAnimations(delta);
  const previousX = player.position.x;
  const previousZ = player.position.z;
  const previousTerrain = terrainHeight(previousX, previousZ);
  const forwardInput = Number(keys.has("KeyW") || keys.has("ArrowUp"))
    - Number(keys.has("KeyS") || keys.has("ArrowDown"));
  const steer = Number(keys.has("KeyD") || keys.has("ArrowRight"))
    - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  const pushing = keys.has("ShiftLeft") || keys.has("ShiftRight");

  if (activeGrind) {
    const { rail, direction, speed } = activeGrind;
    const local = new THREE.Vector3(player.position.x - rail.x, 0, player.position.z - rail.z)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), -rail.rotation);
    const nextX = local.x + direction * speed * delta;
    const end = rail.length / 2 - 0.12;
    const reachedEnd = nextX >= end || nextX <= -end;
    local.set(THREE.MathUtils.clamp(nextX, -end, end), 0, 0)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rail.rotation);
    player.position.x = rail.x + local.x;
    player.position.z = rail.z + local.z;
    player.position.y = rail.y + rail.height + 1.605;
    grindDistance += speed * delta;
    if (reachedEnd) {
      finishGrind();
      verticalSpeed = 1.5;
    }
  } else {
    if (steer) {
      const speedFactor = Math.min(1, velocity.length() / 2.5);
      const turnRate = grounded ? speedFactor * (0.62 + Math.min(velocity.length(), 10) * 0.065) : 0.24;
      player.rotation.y -= steer * turnRate * delta;
    }
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      player.rotation.y,
    );
    if (forwardInput > 0 && grounded) {
      pushCooldown -= delta;
      if (pushCooldown <= 0) {
        pushCooldown = pushing ? 0.68 : 0.78;
        pushStrokeTime = 0;
      }
      const previousPushTime = pushStrokeTime;
      pushStrokeTime = Math.min(PUSH_STROKE_DURATION, pushStrokeTime + delta);
      if (previousPushTime < PUSH_CONTACT_TIME && pushStrokeTime >= PUSH_CONTACT_TIME) {
        velocity.addScaledVector(forward, pushing ? 1.08 : 0.78);
        const pushPoint = new THREE.Vector3(0.55, 0, -0.18)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y)
          .add(player.position);
        spawnDust(5, 0.4, pushPoint, 1.61);
        cameraShake = Math.max(cameraShake, 0.025);
        playTone(76, 0.07, "triangle", 0.05, -16);
      }
    } else {
      pushCooldown = 0;
      pushStrokeTime = 1;
      if (forwardInput < 0 && grounded) {
        const alongSpeed = velocity.dot(forward);
        const longitudinalAcceleration = alongSpeed > 0.25
          ? -Math.min(14, alongSpeed * 5)
          : -4.5;
        velocity.addScaledVector(forward, longitudinalAcceleration * delta);
      }
    }
    if (grounded) {
      const gradient = terrainGradient(player.position.x, player.position.z);
      velocity.x -= gradient.x * 9.81 * delta;
      velocity.z -= gradient.y * 9.81 * delta;
    } else if (forwardInput) {
      velocity.addScaledVector(forward, forwardInput * 1.2 * delta);
    }

    const lateral = velocity.clone().addScaledVector(forward, -velocity.dot(forward));
    velocity.addScaledVector(lateral, Math.pow(0.99, delta * 60) - 1);
    const rollingResistance = forwardInput > 0 ? 0.9997 : 0.999;
    velocity.multiplyScalar(Math.pow(rollingResistance, delta * 60));
    const maxSpeed = pushing ? 11.5 : 8.5;
    if (velocity.length() > maxSpeed) velocity.setLength(maxSpeed);
    const horizontalDistance = velocity.length() * delta;
    const horizontalSteps = Math.max(1, Math.ceil(horizontalDistance / MOTION_SUBSTEP));
    const horizontalDelta = delta / horizontalSteps;
    for (let step = 0; step < horizontalSteps; step++) {
      player.position.x += velocity.x * horizontalDelta;
      player.position.z += velocity.z * horizontalDelta;
      resolveVillageCollisions();
    }
  }
  resolveVillageCollisions();
  player.position.x = THREE.MathUtils.clamp(player.position.x, -WORLD_LIMIT, WORLD_LIMIT);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -WORLD_LIMIT, WORLD_LIMIT);

  const floor = terrainHeight(player.position.x, player.position.z) + 1.65;
  if (!grounded) {
    if (!activeGrind) {
      const verticalSteps = Math.max(1, Math.ceil(delta / MOTION_SUBSTEP));
      const verticalDelta = delta / verticalSteps;
      for (let step = 0; step < verticalSteps && !grounded; step++) {
        if (jumpHoldTime > 0 && keys.has("Space") && verticalSpeed > 0) {
          verticalSpeed += JUMP_HOLD_ACCELERATION * verticalDelta;
          jumpHoldTime = Math.max(0, jumpHoldTime - verticalDelta);
        } else {
          jumpHoldTime = 0;
        }
        verticalSpeed -= JUMP_GRAVITY * verticalDelta;
        player.position.y += verticalSpeed * verticalDelta;

        const subFloor = terrainHeight(player.position.x, player.position.z) + 1.65;
        if (player.position.y <= subFloor) {
          player.position.y = subFloor;
          if (verticalSpeed < -1) {
            landingCompression = Math.min(1, -verticalSpeed / 8);
            cameraShake = Math.max(cameraShake, landingCompression * 0.15);
            spawnDust(18, 1.4);
            playTone(58, 0.18, "triangle", 0.18 + landingCompression * 0.12, -25);
          }
          verticalSpeed = 0;
          grounded = true;
          jumpHoldTime = 0;
          if (jumpCount > 0) {
            const landingScore = Math.round(100 + velocity.length() * 18 + pendingTrickScore);
            score += landingScore;
            $("#trick-score").textContent = score.toLocaleString();
            if (score > bestScore) {
              bestScore = score;
              localStorage.setItem("concrete-dreams-best", String(bestScore));
            }
            if (completedTricks.length) {
              $("#game-toast").textContent = `${completedTricks.join(" + ")}  +${landingScore}`;
              $("#game-toast").classList.remove("hidden");
            }
            jumpCount = 0;
            pendingTrickScore = 0;
            completedTricks.length = 0;
            tricksThisAir.clear();
            trickAnimations.length = 0;
          }
          break;
        }
      }
    }
    if (!activeGrind && velocity.length() > 1.5) {
      const rail = findGrindRail(true);
      if (rail) startGrind(rail);
    }
  } else {
    const currentTerrain = floor - 1.65;
    const rampLipDrop = previousTerrain - currentTerrain;
    const horizontalSpeed = velocity.length();
    const halfPipeTakeoff = horizontalSpeed > 2 && reachedHalfPipeLip(
      previousX,
      previousZ,
      player.position.x,
      player.position.z,
      halfPipeLayout,
    );
    if (halfPipeTakeoff) {
      player.position.y = floor;
      verticalSpeed = Math.min(8, horizontalSpeed * 0.62);
      grounded = false;
      jumpCount = Math.max(1, jumpCount);
      spawnDust(10, 1.2);
    } else if (rampLipDrop > 0.08 && horizontalSpeed > 2) {
      const directionX = velocity.x / horizontalSpeed;
      const directionZ = velocity.z / horizontalSpeed;
      const approachDistance = 0.25;
      const heightBehind = terrainHeight(
        previousX - directionX * approachDistance,
        previousZ - directionZ * approachDistance,
      );
      const heightAhead = terrainHeight(
        previousX + directionX * approachDistance,
        previousZ + directionZ * approachDistance,
      );
      const movingUphill = previousTerrain > heightBehind + 0.02 || heightAhead > previousTerrain + 0.02;
      if (movingUphill) {
        player.position.y = previousTerrain + 1.65;
        verticalSpeed = Math.min(6.5, velocity.length() * 0.55);
        grounded = false;
        jumpCount = Math.max(1, jumpCount);
      } else {
        player.position.y = floor;
      }
    } else {
      player.position.y = floor;
    }
  }
  jumpBufferTime = Math.max(0, jumpBufferTime - delta);
  olliePop = Math.max(0, olliePop - delta);
  landingCompression *= Math.exp(-delta * 11);
  if (landingCompression < 0.01) landingCompression = 0;
  if (grounded && jumpBufferTime > 0) performJump();
  const ollieProgress = 1 - olliePop / OLLIE_POP_DURATION;
  const ollieEnvelope = Math.sin(Math.PI * THREE.MathUtils.clamp(ollieProgress, 0, 1));
  const speed = Math.round(velocity.length() * 3.6);
  $("#speed-value").textContent = String(speed).padStart(2, "0");
  $("#speed-bar").style.width = `${Math.min(100, speed / 36)}%`;
  const trickLabel = $(".trick-label");
  if (trickLabel) trickLabel.textContent = `SESSION SCORE · BEST ${bestScore.toLocaleString()}`;
  const lateralSpeed = velocity.x * Math.cos(player.rotation.y) - velocity.z * Math.sin(player.rotation.y);
  const boardLean = THREE.MathUtils.clamp(-steer * 0.1 - lateralSpeed * 0.02, -0.25, 0.25);
  if (grounded || trickPose.completed) rideBoard.rotation.z = boardLean;
  else if (trickPose.animating) rideBoard.rotation.z = boardLean + trickPose.roll;
  else rideBoard.rotation.z = THREE.MathUtils.damp(rideBoard.rotation.z, boardLean, 6, delta);
  const boardForward = new THREE.Vector3(0, 0, -1).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    player.rotation.y,
  );
  const gradient = terrainGradient(player.position.x, player.position.z);
  const slope = gradient.x * boardForward.x + gradient.y * boardForward.z;
  const boardPitch = grounded
    ? Math.atan(slope) + landingCompression * 0.08
    : -verticalSpeed * 0.022 + ollieEnvelope * 0.12;
  rideBoard.position.y = -1.35 - landingCompression * 0.08 + ollieEnvelope * 0.045;
  rideBoard.rotation.x = THREE.MathUtils.damp(rideBoard.rotation.x, boardPitch, 5, delta);
  const grindYaw = activeGrind ? activeGrind.rail.rotation + Math.PI / 2 - player.rotation.y : 0;
  rideBoard.rotation.y = grindYaw + (grounded ? 0 : trickPose.yaw);
  const rollingSpeed = activeGrind ? activeGrind.speed : velocity.dot(boardForward);
  for (const wheel of rideBoard.userData.wheels) wheel.rotateY(-rollingSpeed * delta / 0.125);

  const smoothPush = (start, end, value) => {
    const t = THREE.MathUtils.clamp((value - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const pushProgress = THREE.MathUtils.clamp(pushStrokeTime / PUSH_STROKE_DURATION, 0, 1);
  const activePush = grounded && forwardInput > 0;
  const liftPose = activePush
    ? smoothPush(0, 0.18, pushProgress) * (1 - smoothPush(0.2, 0.48, pushProgress))
    : 0;
  const plantPose = activePush
    ? smoothPush(0.3, 0.53, pushProgress) * (1 - smoothPush(0.84, 1, pushProgress))
    : 0;
  const pushTravel = activePush
    ? smoothPush(0.52, 0.82, pushProgress) * plantPose
    : 0;
  const rearLeg = riderLegs.rear;
  rearLeg.root.position.y = THREE.MathUtils.damp(
    rearLeg.root.position.y,
    -0.4 - plantPose * 0.3 + liftPose * 0.08,
    14,
    delta,
  );
  rearLeg.root.position.z = THREE.MathUtils.damp(
    rearLeg.root.position.z,
    -0.18 + plantPose * 0.38 + pushTravel * 0.12 + liftPose * 0.02,
    14,
    delta,
  );
  rearLeg.root.rotation.x = THREE.MathUtils.damp(rearLeg.root.rotation.x, -plantPose * 0.06, 12, delta);
  rearLeg.root.rotation.z = THREE.MathUtils.damp(rearLeg.root.rotation.z, plantPose * 0.32, 12, delta);
  rearLeg.knee.position.y = THREE.MathUtils.damp(rearLeg.knee.position.y, -0.44 - plantPose * 0.05, 14, delta);
  rearLeg.shin.scale.y = THREE.MathUtils.damp(rearLeg.shin.scale.y, 1 + plantPose * 0.43, 14, delta);
  rearLeg.shin.position.y = -0.2 * rearLeg.shin.scale.y;
  rearLeg.cuff.position.y = -0.38 * rearLeg.shin.scale.y;
  rearLeg.foot.position.y = THREE.MathUtils.damp(rearLeg.foot.position.y, -0.39 - plantPose * 0.22, 14, delta);
  rearLeg.knee.rotation.x = THREE.MathUtils.damp(
    rearLeg.knee.rotation.x,
    -liftPose * 0.28 - plantPose * 0.14,
    12,
    delta,
  );
  rearLeg.knee.rotation.z = THREE.MathUtils.damp(rearLeg.knee.rotation.z, plantPose * 0.25, 12, delta);
  rearLeg.foot.rotation.x = THREE.MathUtils.damp(
    rearLeg.foot.rotation.x,
    liftPose * 0.08 + plantPose * 0.2,
    12,
    delta,
  );
  rearLeg.foot.rotation.z = THREE.MathUtils.damp(rearLeg.foot.rotation.z, -plantPose * 0.57, 12, delta);
  riderLegs.front.knee.rotation.x = THREE.MathUtils.damp(
    riderLegs.front.knee.rotation.x,
    grounded ? 0 : -0.08,
    10,
    delta,
  );

  sessionTime += delta;
  comboTime = Math.max(0, comboTime - delta);
  dustTimer -= delta;
  if (grounded && velocity.length() > 3.2 && forwardInput && dustTimer <= 0) {
    spawnDust(2, 0.65);
    dustTimer = 0.08;
  }

  const targetFov = settings.fov + Math.min(7, velocity.length() * 0.55);
  const lookDownZoom = THREE.MathUtils.smoothstep(-cameraDirection.y, 0.34, 0.82) * 3.5;
  camera.fov = THREE.MathUtils.damp(camera.fov, targetFov - lookDownZoom, 5, delta);
  camera.updateProjectionMatrix();
  const rideSpeed = velocity.length();
  const pushSquat = plantPose * 0.035;
  const cameraBob = grounded && rideSpeed > 1
    ? Math.sin(sessionTime * (7 + rideSpeed * 0.55)) * Math.min(0.028, rideSpeed * 0.003)
    : 0;
  camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraBob - pushSquat, 10, delta);
  rideCameraRoll = THREE.MathUtils.damp(rideCameraRoll, -steer * Math.min(0.035, rideSpeed * 0.004), 7, delta);
  cameraShake *= Math.exp(-delta * 12);
  if (cameraShake < 0.002) cameraShake = 0;
  camera.rotation.z = rideCameraRoll + (cameraShake
    ? (Math.random() - 0.5) * cameraShake
    : 0);
}

function getMapArea(x, z) {
  return mapAreas.find((area) => (
    x >= area.minX && x <= area.maxX && z >= area.minZ && z <= area.maxZ
  )) || outskirtsArea;
}

function enterMapArea(area) {
  if (!gameStarted || currentAreaId === area.id) return;
  currentAreaId = area.id;
  $("#hud-district").textContent = area.name;
  const banner = $("#area-banner");
  banner.style.setProperty("--area-color", area.color);
  $("#area-banner-name").textContent = area.name;
  $("#area-banner-subtitle").textContent = area.subtitle;
  banner.classList.remove("show");
  void banner.offsetWidth;
  banner.classList.add("show");
  playTone(440, 0.18, "sine", 0.1, 150);
  window.setTimeout(() => playTone(660, 0.16, "sine", 0.08, 100), 110);
}

function drawMinimap() {
  const context = minimapContext;
  const size = MINIMAP_SIZE;
  const margin = 11;
  const scale = (size - margin * 2) / (MAP_EXTENT * 2);
  const project = (x, z) => [size / 2 + x * scale, size / 2 + z * scale];
  const drawRect = (x, z, width, depth, color) => {
    const [left, top] = project(x - width / 2, z - depth / 2);
    const [right, bottom] = project(x + width / 2, z + depth / 2);
    context.fillStyle = color;
    context.fillRect(left, top, right - left, bottom - top);
  };
  const drawRoad = (x1, z1, x2, z2, width, color = "#c8c0a9") => {
    const [startX, startY] = project(x1, z1);
    const [endX, endY] = project(x2, z2);
    context.strokeStyle = color;
    context.lineWidth = Math.max(1.3, width * scale);
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(endX, endY);
    context.stroke();
  };
  const drawLabel = (text, x, z, color = "#eee4cc") => {
    const [labelX, labelY] = project(x, z);
    context.fillStyle = color;
    context.font = "700 5.5px ui-monospace, monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, labelX, labelY);
  };

  context.clearRect(0, 0, size, size);
  context.fillStyle = "#313c37";
  context.fillRect(0, 0, size, size);
  context.save();
  context.beginPath();
  context.rect(margin, margin, size - margin * 2, size - margin * 2);
  context.clip();

  for (let x = -150; x <= 150; x += 30) {
    drawRoad(x, -MAP_EXTENT, x, MAP_EXTENT, 0.35, "rgba(221,225,199,.045)");
  }
  for (let z = -150; z <= 150; z += 30) {
    drawRoad(-MAP_EXTENT, z, MAP_EXTENT, z, 0.35, "rgba(221,225,199,.045)");
  }

  drawRect(0, 0, 98, 82, "#536453");
  drawRect(-85, -105, 120, 100, "#686c61");
  drawRect(66, -119, 154, 55, "#68695d");
  drawRect(66, -157, 180, 13, "#477b7d");
  drawRect(107, 0, 99, 164, "#777e6b");
  for (const x of [62, 92, 122, 152]) drawRoad(x, -78, x, 78, 6.5);
  for (const z of [-72, -48, -24, 0, 24, 48, 72]) {
    drawRoad(58, z, 156, z, z === 0 ? 9.5 : 6.5);
  }
  drawRoad(-73, -150, -73, -68, 12, "#c4bca6");
  for (const x of [-119, -29]) drawRoad(x, -146, x, -92, 12, "#c4bca6");
  drawRoad(-140, -91, -10, -91, 9, "#c4bca6");
  drawRoad(-23, -38, -73, -66, 12, "#c4bca6");
  drawRoad(-11, -91, 22, -91, 10, "#c4bca6");
  drawRoad(22, -91, 62, -72, 9, "#c4bca6");

  context.strokeStyle = "rgba(232, 224, 194, .8)";
  context.lineWidth = 1;
  const [parkLeft, parkTop] = project(-45, -33);
  const [parkRight, parkBottom] = project(45, 33);
  context.strokeRect(parkLeft, parkTop, parkRight - parkLeft, parkBottom - parkTop);
  drawRect(0, -3.5, 4.2, 2.5, "#c8c8b7");
  drawRect(-8, -8, 4, 3.6, "#ddd4bd");
  drawRect(8, -10.5, 3.2, 4.4, "#ddd4bd");
  drawRect(0, 23, 11.6, 16, "#aaa995");
  drawRect(-73, -113, 34, 34, "#999783");
  drawRect(-73, -113, 30, 28, "#777c70");
  for (const building of [
    [-98, -132, 17, 17], [-98, -104, 16, 17], [-98, -72, 17, 15],
    [-48, -134, 18, 17], [-48, -104, 17, 17], [-48, -72, 18, 15],
    [-97, -148, 23, 9], [-97, -62, 23, 8],
  ]) drawRect(building[0], building[1], building[2], building[3], "#a98167");

  for (const x of [77, 107, 137]) {
    for (const z of [-60, -36, -12, 12, 36, 60]) {
      if (x === 107 && z === 12) continue;
      drawRect(x, z, x === 107 && z === -12 ? 12 : 9.5, x === 107 && z === -12 ? 9.5 : 8.5, "#a98268");
    }
  }
  drawRect(107, 12, 20, 18, "#c5c6b7");
  for (const x of [18, 46, 74, 102, 130]) drawRect(x, -101, 2.4, 2.4, "#e1bc76");

  for (const area of mapAreas) {
    const [left, top] = project(area.minX, area.minZ);
    const [right, bottom] = project(area.maxX, area.maxZ);
    context.strokeStyle = area.id === currentAreaId ? area.color : "rgba(240,232,207,.24)";
    context.lineWidth = area.id === currentAreaId ? 1.5 : 0.7;
    context.setLineDash(area.id === currentAreaId ? [3, 2] : []);
    context.strokeRect(left, top, right - left, bottom - top);
  }
  context.setLineDash([]);

  drawLabel("EAST YARD", 0, -28);
  drawLabel("DOWNTOWN", -73, -135);
  drawLabel("RIVERFRONT", 66, -127);
  drawLabel("OLD TOWN", 107, 82);
  drawLabel("OPEN COUNTRY", -73, 118);
  drawLabel("PLAZA", -73, -112, "#fff1bd");
  drawLabel("PARK", 0, -3, "#fff1bd");

  const [playerX, playerY] = project(player.position.x, player.position.z);
  const pulse = 4.5 + Math.sin(sessionTime * 5) * 1.1;
  context.beginPath();
  context.arc(playerX, playerY, pulse, 0, Math.PI * 2);
  context.fillStyle = "rgba(240,90,53,.28)";
  context.fill();
  context.save();
  context.translate(playerX, playerY);
  context.rotate(-player.rotation.y);
  context.fillStyle = "#f05a35";
  context.strokeStyle = "#fff4df";
  context.lineWidth = 1.4;
  context.beginPath();
  context.moveTo(0, -6);
  context.lineTo(4.5, 4);
  context.lineTo(0, 2.5);
  context.lineTo(-4.5, 4);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();
  context.restore();

  context.strokeStyle = "rgba(245, 239, 218, 0.75)";
  context.lineWidth = 1;
  context.strokeRect(0.5, 0.5, size - 1, size - 1);

  if (gameStarted) enterMapArea(getMapArea(player.position.x, player.position.z));
}

let menuTime = 0;
let minimapTimer = 0;
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.04);
  updateParticles(delta);
  sky.position.set(player.position.x, 0, player.position.z);
  sunDisc.position.set(player.position.x - 82, 68, player.position.z - 140);
  sunlight.target.position.set(player.position.x, player.position.y, player.position.z);
  sunlight.position.set(
    player.position.x - 12,
    player.position.y + 19,
    player.position.z + 9,
  );
  if (!gameStarted) {
    menuTime += delta;
    lobbyBoard.rotation.y += delta * 0.22;
    lobbyBoard.position.y = 0.17 + Math.sin(menuTime * 1.4) * 0.045;
  }
  updatePlayer(delta);
  minimapTimer -= delta;
  if (minimapTimer <= 0) {
    drawMinimap();
    minimapTimer = 0.1;
  }
  renderer.render(scene, camera);
}
animate();

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
});

const hideLoading = () => {
  $("#loading").classList.add("hidden");
};
if (document.readyState === "complete") {
  hideLoading();
} else {
  window.addEventListener("load", hideLoading, { once: true });
}
