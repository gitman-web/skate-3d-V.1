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

const scene = new THREE.Scene();
scene.background = new THREE.Color("#a8bbb5");
scene.fog = new THREE.Fog("#a8bbb5", 75, 280);
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.1, 420);
camera.rotation.order = "YXZ";

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
world.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight("#e3eee4", "#56514a", 2.1));
const sunlight = new THREE.DirectionalLight("#fff0d3", 3.2);
sunlight.position.set(-12, 19, 9);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -155;
sunlight.shadow.camera.right = 155;
sunlight.shadow.camera.top = 155;
sunlight.shadow.camera.bottom = -155;
sunlight.shadow.camera.updateProjectionMatrix();
scene.add(sunlight);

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

function makeBoard() {
  const group = new THREE.Group();
  const wheels = [];
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-0.3, -0.88);
  deckShape.quadraticCurveTo(-0.38, -0.99, -0.25, -1.02);
  deckShape.quadraticCurveTo(0, -1.06, 0.25, -1.02);
  deckShape.quadraticCurveTo(0.38, -0.99, 0.3, -0.88);
  deckShape.lineTo(0.3, 0.88);
  deckShape.quadraticCurveTo(0.38, 0.99, 0.25, 1.02);
  deckShape.quadraticCurveTo(0, 1.06, -0.25, 1.02);
  deckShape.quadraticCurveTo(-0.38, 0.99, -0.3, 0.88);
  deckShape.closePath();
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.095, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.035, bevelThickness: 0.035 });
  deckGeo.translate(0, 0, -0.0475);
  deckGeo.rotateX(-Math.PI / 2);
  const deckMaterial = new THREE.MeshStandardMaterial({ color: colors.decks[selectedDeck].color, roughness: 0.5, metalness: 0.03 });
  const deck = new THREE.Mesh(deckGeo, deckMaterial);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const graphicDarkMaterial = new THREE.MeshStandardMaterial({ color: "#222724", roughness: 0.82 });
  const addGraphicShape = (shape, material, y) => {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    mesh.geometry.rotateX(-Math.PI / 2);
    mesh.position.y = y;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    return mesh;
  };
  const roundedPanel = (width, length, radius) => {
    const shape = new THREE.Shape();
    const x = width / 2;
    const z = length / 2;
    shape.moveTo(-x + radius, -z);
    shape.lineTo(x - radius, -z);
    shape.quadraticCurveTo(x, -z, x, -z + radius);
    shape.lineTo(x, z - radius);
    shape.quadraticCurveTo(x, z, x - radius, z);
    shape.lineTo(-x + radius, z);
    shape.quadraticCurveTo(-x, z, -x, z - radius);
    shape.lineTo(-x, -z + radius);
    shape.quadraticCurveTo(-x, -z, -x + radius, -z);
    return shape;
  };
  const graphicWidth = 0.455;
  const graphicLength = 1.605;
  const graphicCanvas = document.createElement("canvas");
  graphicCanvas.width = 512;
  graphicCanvas.height = 1792;
  const graphicContext = graphicCanvas.getContext("2d");
  if (!graphicContext) throw new Error("Could not create the skateboard graphic canvas.");
  drawDeckGraphic(graphicContext, colors.decks[selectedDeck]);
  const graphicTexture = new THREE.CanvasTexture(graphicCanvas);
  graphicTexture.colorSpace = THREE.SRGBColorSpace;
  const graphicGeometry = new THREE.ShapeGeometry(roundedPanel(graphicWidth, graphicLength, 0.17));
  const positions = graphicGeometry.attributes.position;
  const uvs = graphicGeometry.attributes.uv;
  for (let i = 0; i < positions.count; i++) {
    uvs.setXY(
      i,
      (positions.getX(i) + graphicWidth / 2) / graphicWidth,
      (positions.getY(i) + graphicLength / 2) / graphicLength,
    );
  }
  graphicGeometry.rotateX(-Math.PI / 2);
  const graphic = new THREE.Mesh(
    graphicGeometry,
    new THREE.MeshStandardMaterial({ map: graphicTexture, roughness: 0.82 }),
  );
  graphic.position.y = 0.091;
  graphic.castShadow = false;
  graphic.receiveShadow = false;
  group.add(graphic);

  const truckMaterial = materials.darkSteel;
  for (const z of [-0.59, 0.59]) {
    box(group, [0.55, 0.045, 0.09], [0, -0.095, z], truckMaterial);
    box(group, [0.18, 0.055, 0.12], [0, -0.135, z], materials.steel);
    for (const x of [-0.39, 0.39]) {
      const wheelMaterial = new THREE.MeshStandardMaterial({ color: colors.wheels[selectedWheels].color, roughness: 0.55 });
      wheels.push(cylinder(group, 0.125, 0.125, 0.105, [x, -0.13, z], wheelMaterial, [0, 0, Math.PI / 2], 20));
      wheels.push(cylinder(group, 0.045, 0.045, 0.108, [x * 1.01, -0.13, z], materials.steel, [0, 0, Math.PI / 2], 16));
    }
    for (const x of [-0.22, 0.22]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 8), materials.steel);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(x, 0.092, z);
      group.add(bolt);
    }
  }
  group.userData.deckMaterial = deckMaterial;
  group.userData.updateGraphic = (style) => {
    drawDeckGraphic(graphicContext, style);
    graphicTexture.needsUpdate = true;
  };
  group.userData.wheels = wheels;
  return group;
}

function applyBoardStyle() {
  const style = colors.decks[selectedDeck];
  for (const board of [lobbyBoard, rideBoard]) {
    board.userData.deckMaterial.color.set(style.color);
    board.userData.updateGraphic(style);
    for (let i = 0; i < board.children.length; i++) {
      const child = board.children[i];
      if (child.geometry?.type === "CylinderGeometry" && child.geometry.parameters.radiusTop > 0.1) {
        child.material.color.set(colors.wheels[selectedWheels].color);
      }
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
  gameStarted = true;
  $("#lobby").classList.add("hidden");
  $("#game-hud").classList.remove("hidden");
  $("#game-toast").classList.remove("hidden");
  player.position.copy(PLAYER_SPAWN);
  velocity.set(0, 0, 0);
  verticalSpeed = 0;
  grounded = true;
  jumpCount = 0;
  activeGrind = null;
  jumpBufferTime = 0;
  coyoteTime = 0;
  olliePop = 0;
  landingCompression = 0;
  tricksThisAir.clear();
  trickAnimations.length = 0;
  completedTricks.length = 0;
  pendingTrickScore = 0;
  player.rotation.y = 0;
  rideBoard.position.y = -1.35;
  rideBoard.rotation.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);
  renderer.domElement.requestPointerLock();
});
$("#leave-game").addEventListener("click", showPause);
$("#resume-button").addEventListener("click", resumeGame);
$("#lobby-button").addEventListener("click", () => {
  paused = false;
  gameStarted = false;
  $("#pause-screen").classList.add("hidden");
  $("#game-hud").classList.add("hidden");
  $("#lobby").classList.remove("hidden");
  player.position.copy(PLAYER_SPAWN);
  velocity.set(0, 0, 0);
  verticalSpeed = 0;
  grounded = true;
  jumpCount = 0;
  activeGrind = null;
  jumpBufferTime = 0;
  coyoteTime = 0;
  olliePop = 0;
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

function performJump() {
  if (activeGrind) finishGrind();
  verticalSpeed = 7.6 + Math.min(velocity.length() * 0.13, 2.2);
  grounded = false;
  coyoteTime = 0;
  jumpBufferTime = 0;
  olliePop = 0.18;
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
      const turnRate = grounded ? speedFactor * (1.05 + Math.min(velocity.length(), 8) * 0.075) : 0.28;
      player.rotation.y -= steer * turnRate * delta;
    }
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      player.rotation.y,
    );
    if (forwardInput) {
      const alongSpeed = velocity.dot(forward);
      const acceleration = pushing ? 10 : 7;
      const longitudinalAcceleration = forwardInput > 0
        ? acceleration
        : alongSpeed > 0.25 ? -Math.min(14, alongSpeed * 5) : -4.5;
      velocity.addScaledVector(forward, longitudinalAcceleration * delta);
    }
    if (grounded) {
      const gradient = terrainGradient(player.position.x, player.position.z);
      velocity.x -= gradient.x * 9.81 * delta;
      velocity.z -= gradient.y * 9.81 * delta;
    } else if (forwardInput) {
      velocity.addScaledVector(forward, forwardInput * 1.2 * delta);
    }

    const lateral = velocity.clone().addScaledVector(forward, -velocity.dot(forward));
    velocity.addScaledVector(lateral, Math.pow(0.985, delta * 60) - 1);
    const rollingResistance = forwardInput ? 0.9994 : 0.9975;
    velocity.multiplyScalar(Math.pow(rollingResistance, delta * 60));
    const maxSpeed = pushing ? 11.5 : 8.5;
    if (velocity.length() > maxSpeed) velocity.setLength(maxSpeed);
    player.position.x += velocity.x * delta;
    player.position.z += velocity.z * delta;
  }
  resolveVillageCollisions();
  player.position.x = THREE.MathUtils.clamp(player.position.x, -WORLD_LIMIT, WORLD_LIMIT);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -WORLD_LIMIT, WORLD_LIMIT);

  const floor = terrainHeight(player.position.x, player.position.z) + 1.65;
  if (!grounded) {
    if (!activeGrind) verticalSpeed -= 19.5 * delta;
    player.position.y += verticalSpeed * delta;
    if (!activeGrind && velocity.length() > 1.5) {
      const rail = findGrindRail(true);
      if (rail) startGrind(rail);
    }
    if (player.position.y <= floor) {
      player.position.y = floor;
      if (verticalSpeed < -1) landingCompression = Math.min(1, -verticalSpeed / 8);
      verticalSpeed = 0;
      grounded = true;
      if (jumpCount > 0) {
        const landingScore = Math.round(100 + velocity.length() * 18 + pendingTrickScore);
        score += landingScore;
        $("#trick-score").textContent = score.toLocaleString();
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
  landingCompression = Math.max(0, landingCompression - delta * 8);
  if (grounded && jumpBufferTime > 0) performJump();
  const speed = Math.round(velocity.length() * 3.6);
  $("#speed-value").textContent = String(speed).padStart(2, "0");
  $("#speed-bar").style.width = `${Math.min(100, speed / 36)}%`;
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
    : -verticalSpeed * 0.022 + olliePop;
  rideBoard.position.y = -1.35 - landingCompression * 0.08;
  rideBoard.rotation.x = THREE.MathUtils.damp(rideBoard.rotation.x, boardPitch, 5, delta);
  const grindYaw = activeGrind ? activeGrind.rail.rotation + Math.PI / 2 - player.rotation.y : 0;
  rideBoard.rotation.y = grindYaw + (grounded ? 0 : trickPose.yaw);
  const rollingSpeed = activeGrind ? activeGrind.speed : velocity.dot(boardForward);
  for (const wheel of rideBoard.userData.wheels) wheel.rotateY(-rollingSpeed * delta / 0.125);
}

function drawMinimap() {
  const context = minimapContext;
  const size = MINIMAP_SIZE;
  const margin = 12;
  const scale = (size - margin * 2) / (WORLD_LIMIT * 2);
  const project = (x, z) => [size / 2 + x * scale, size / 2 + z * scale];
  const drawRect = (x, z, width, depth, color) => {
    const [left, top] = project(x - width / 2, z - depth / 2);
    const [right, bottom] = project(x + width / 2, z + depth / 2);
    context.fillStyle = color;
    context.fillRect(left, top, right - left, bottom - top);
  };
  const drawRoad = (x1, z1, x2, z2, width, color) => {
    const [startX, startY] = project(x1, z1);
    const [endX, endY] = project(x2, z2);
    context.strokeStyle = color;
    context.lineWidth = width * scale;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(endX, endY);
    context.stroke();
  };

  context.clearRect(0, 0, size, size);
  context.fillStyle = "#79856f";
  context.fillRect(0, 0, size, size);
  drawRect(0, 0, 92, 70, "#646d60");
  drawRect(107, 0, 99, 164, "#879078");

  for (const x of [62, 92, 122, 152]) drawRoad(x, -78, x, 78, 6.5, "#b8b39f");
  for (const z of [-72, -48, -24, 0, 24, 48, 72]) drawRoad(58, z, 156, z, z === 0 ? 9.5 : 6.5, "#b8b39f");

  context.strokeStyle = "#d8d0b8";
  context.lineWidth = 1.5;
  const [parkLeft, parkTop] = project(-45, -33);
  const [parkRight, parkBottom] = project(45, 33);
  context.strokeRect(parkLeft, parkTop, parkRight - parkLeft, parkBottom - parkTop);
  drawRect(0, -3.5, 4.2, 2.5, "#bdc0b1");
  drawRect(-8, -8, 4, 3.6, "#d7d0bc");
  drawRect(8, -10.5, 3.2, 4.4, "#d7d0bc");
  drawRect(0, 23, 11.6, 16, "#a9aa9a");

  for (const x of [77, 107, 137]) {
    for (const z of [-60, -36, -12, 12, 36, 60]) {
      if (x === 107 && z === 12) continue;
      drawRect(x, z, x === 107 && z === -12 ? 12 : 9.5, x === 107 && z === -12 ? 9.5 : 8.5, "#b58064");
    }
  }
  drawRect(107, 12, 20, 18, "#c5c6b7");

  context.fillStyle = "#f3dfb2";
  context.font = "700 8px ui-monospace, monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  const [parkLabelX, parkLabelY] = project(0, -27);
  context.fillText("PARK", parkLabelX, parkLabelY);
  const [villageLabelX, villageLabelY] = project(107, 4);
  context.fillText("VILLAGE", villageLabelX, villageLabelY);

  const [playerX, playerY] = project(player.position.x, player.position.z);
  context.save();
  context.translate(playerX, playerY);
  context.rotate(-player.rotation.y);
  context.fillStyle = "#f05a35";
  context.strokeStyle = "#fff4df";
  context.lineWidth = 1.4;
  context.beginPath();
  context.moveTo(0, -7);
  context.lineTo(5, 5);
  context.lineTo(0, 3);
  context.lineTo(-5, 5);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();

  context.strokeStyle = "rgba(245, 239, 218, 0.75)";
  context.lineWidth = 1;
  context.strokeRect(0.5, 0.5, size - 1, size - 1);

  const district = Math.abs(player.position.x) < 46 && Math.abs(player.position.z) < 35
    ? "EAST YARD"
    : player.position.x > 55 && Math.abs(player.position.z) < 85
      ? "VILLAGE"
      : "OPEN WORLD";
  const districtLabel = $("#hud-district");
  if (districtLabel && districtLabel.textContent !== district) districtLabel.textContent = district;
}

let menuTime = 0;
let minimapTimer = 0;
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.04);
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
