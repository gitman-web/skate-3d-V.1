const THREE = window.THREE;
if (!THREE) throw new Error("Could not load the local Three.js library.");

const $ = (selector) => document.querySelector(selector);
const world = $("#world");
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
let grindTime = 0;
const keys = new Set();
const clock = new THREE.Clock();
const obstacles = [];

const scene = new THREE.Scene();
scene.background = new THREE.Color("#a8bbb5");
scene.fog = new THREE.Fog("#a8bbb5", 26, 100);
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.1, 180);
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
sunlight.shadow.camera.left = -28;
sunlight.shadow.camera.right = 28;
sunlight.shadow.camera.top = 28;
sunlight.shadow.camera.bottom = -28;
scene.add(sunlight);

const materials = {
  concrete: new THREE.MeshStandardMaterial({ color: "#c5c6bb", roughness: 0.92 }),
  darkConcrete: new THREE.MeshStandardMaterial({ color: "#777d77", roughness: 0.9 }),
  paint: new THREE.MeshStandardMaterial({ color: "#e7d9bb", roughness: 0.9 }),
  orange: new THREE.MeshStandardMaterial({ color: "#ed603b", roughness: 0.82 }),
  steel: new THREE.MeshStandardMaterial({ color: "#7f8a88", metalness: 0.76, roughness: 0.28 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: "#3c4544", metalness: 0.66, roughness: 0.38 }),
  brick: new THREE.MeshStandardMaterial({ color: "#ad7960", roughness: 0.94 }),
  green: new THREE.MeshStandardMaterial({ color: "#516953", roughness: 1 }),
};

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

function makeBoard() {
  const group = new THREE.Group();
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

  const topGraphicMaterial = new THREE.MeshStandardMaterial({ color: "#222724", roughness: 0.8 });
  const graphic = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.56), topGraphicMaterial);
  graphic.position.set(0, 0.086, 0);
  group.add(graphic);
  const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.025), new THREE.MeshStandardMaterial({ color: colors.decks[selectedDeck].accent }));
  centerStripe.position.set(0, 0.088, -0.56);
  group.add(centerStripe);

  const truckMaterial = materials.darkSteel;
  for (const z of [-0.59, 0.59]) {
    box(group, [0.55, 0.045, 0.09], [0, -0.095, z], truckMaterial);
    box(group, [0.18, 0.055, 0.12], [0, -0.135, z], materials.steel);
    for (const x of [-0.39, 0.39]) {
      const wheelMaterial = new THREE.MeshStandardMaterial({ color: colors.wheels[selectedWheels].color, roughness: 0.55 });
      cylinder(group, 0.125, 0.125, 0.105, [x, -0.13, z], wheelMaterial, [0, 0, Math.PI / 2], 20);
      cylinder(group, 0.045, 0.045, 0.108, [x * 1.01, -0.13, z], materials.steel, [0, 0, Math.PI / 2], 16);
    }
    for (const x of [-0.22, 0.22]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 8), materials.steel);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(x, 0.092, z);
      group.add(bolt);
    }
  }
  group.userData.deckMaterial = deckMaterial;
  return group;
}

function applyBoardStyle() {
  const style = colors.decks[selectedDeck];
  for (const board of [lobbyBoard, rideBoard]) {
    board.userData.deckMaterial.color.set(style.color);
    board.children[2].material.color.set(style.accent);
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
player.position.set(0, 1.65, 10);
scene.add(player);
player.add(camera);
const rideBoard = makeBoard();
rideBoard.position.set(0, -1.35, -0.7);
rideBoard.rotation.set(0, 0, 0);
player.add(rideBoard);

function buildPark() {
  box(scene, [140, 0.7, 140], [0, -0.38, 0], materials.concrete, { castShadow: false });
  const lineMaterial = new THREE.MeshStandardMaterial({ color: "#a6aa9f", roughness: 1 });
  for (let i = -48; i <= 48; i += 4) {
    box(scene, [0.018, 0.008, 96], [i, 0.004, 0], lineMaterial, { castShadow: false, receiveShadow: false });
    box(scene, [96, 0.008, 0.018], [0, 0.004, i], lineMaterial, { castShadow: false, receiveShadow: false });
  }

  // Park boundary, worn brick walls, and scattered lights.
  box(scene, [90, 4, 0.8], [0, 1.6, -33], materials.brick);
  box(scene, [90, 4, 0.8], [0, 1.6, 33], materials.brick);
  box(scene, [0.8, 4, 66], [-45, 1.6, 0], materials.brick);
  box(scene, [0.8, 4, 66], [45, 1.6, 0], materials.brick);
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

  addBankRamp(-8.2, -3.2, 3.7, 3.6, 1.5);
  addBankRamp(7.5, -10.5, 3.2, 4.4, 1.25);
  addQuarterPipe(-13.5, -12.5, 4.2, 2.3, Math.PI / 2);
  addQuarterPipe(12.5, 5.2, 4.4, 2.4, -Math.PI / 2);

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
    cylinder(scene, 0.1, 0.16, 2.2, [x, 1.75, z], materials.brick, [0, 0, 0], 8);
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), materials.green);
    leaves.position.set(x, 3.2, z);
    leaves.castShadow = true;
    scene.add(leaves);
  }
}

function addBankRamp(x, z, width, run, height) {
  const ramp = new THREE.Group();
  const vertices = [];
  const indices = [];
  const steps = 20;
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
  ramp.rotation.y = Math.PI;
  scene.add(ramp);
}

function addQuarterPipe(x, z, width, height, rotation = 0) {
  const ramp = new THREE.Group();
  const vertices = [];
  const indices = [];
  const steps = 18;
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
  player.position.set(0, 1.65, 10);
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
  player.position.set(0, 1.65, 10);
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
  if (event.code === "Space" && !event.repeat && gameStarted && !paused && grounded) {
    verticalSpeed = 6.2 + Math.min(velocity.length() * 0.13, 1.5);
    grounded = false;
    jumpCount++;
    $("#game-toast").textContent = "OLLIE!";
    $("#game-toast").classList.remove("hidden");
    window.setTimeout(() => {
      if (pointerLocked) $("#game-toast").classList.add("hidden");
    }, 850);
  }
  if (event.code === "KeyE" && gameStarted && !paused) {
    const rail = obstacles.find((item) => {
      const local = new THREE.Vector3(player.position.x - item.x, 0, player.position.z - item.z);
      local.applyAxisAngle(new THREE.Vector3(0, 1, 0), -item.rotation);
      return Math.abs(local.x) < item.length / 2 + 0.8 && Math.abs(local.z) < 0.75 && player.position.y < item.height + 1.7 && player.position.y > item.height - 0.5;
    });
    if (rail && velocity.length() > 1) {
      grindTime = 1.6;
      score += Math.round(250 + velocity.length() * 20);
      $("#trick-score").textContent = score.toLocaleString();
      $("#game-toast").textContent = "CLEAN GRIND  +250";
      $("#game-toast").classList.remove("hidden");
      window.setTimeout(() => { if (pointerLocked) $("#game-toast").classList.add("hidden"); }, 1000);
    }
  }
});
document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

function terrainHeight(x, z) {
  let height = 0;
  for (const ramp of [
    { x: -8.2, z: -3.2, run: 3.7, width: 3.6, height: 1.5, angle: Math.PI },
    { x: 7.5, z: -10.5, run: 3.2, width: 4.4, height: 1.25, angle: Math.PI },
  ]) {
    const localX = (x - ramp.x) * Math.cos(ramp.angle) - (z - ramp.z) * Math.sin(ramp.angle);
    const localZ = (x - ramp.x) * Math.sin(ramp.angle) + (z - ramp.z) * Math.cos(ramp.angle);
    if (Math.abs(localZ) <= ramp.width / 2 && localX >= -ramp.run / 2 && localX <= ramp.run / 2) {
      const t = (localX + ramp.run / 2) / ramp.run;
      height = Math.max(height, ramp.height * t * t);
    }
  }
  for (const ramp of [
    { x: -13.5, z: -12.5, width: 4.2, height: 2.3, angle: Math.PI / 2 },
    { x: 12.5, z: 5.2, width: 4.4, height: 2.4, angle: -Math.PI / 2 },
  ]) {
    const dx = x - ramp.x;
    const dz = z - ramp.z;
    const localX = dx * Math.cos(ramp.angle) - dz * Math.sin(ramp.angle);
    const localZ = dx * Math.sin(ramp.angle) + dz * Math.cos(ramp.angle);
    if (Math.abs(localZ) <= ramp.width / 2 && localX >= 0 && localX <= ramp.height) {
      const progress = localX / ramp.height;
      height = Math.max(height, ramp.height * (1 - Math.sqrt(1 - progress * progress)));
    }
  }
  for (const pad of [{ x: 0, z: -3.5, w: 4.2, d: 2.5, h: 0.55 }, { x: -15.5, z: 4.5, w: 2.4, d: 1.8, h: 0.32 }, { x: 15.5, z: -3, w: 2.4, d: 1.8, h: 0.3 }]) {
    if (Math.abs(x - pad.x) < pad.w / 2 && Math.abs(z - pad.z) < pad.d / 2) height = Math.max(height, pad.h);
  }
  return height;
}

function updatePlayer(delta) {
  if (!gameStarted || paused) return;
  const forward = Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown"));
  const strafe = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  const direction = new THREE.Vector3(strafe, 0, -forward);
  if (direction.lengthSq()) direction.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y);
  const acceleration = keys.has("ShiftLeft") ? 16 : 9;
  velocity.x += direction.x * acceleration * delta;
  velocity.z += direction.z * acceleration * delta;
  const friction = direction.lengthSq() ? 0.994 : 0.975;
  velocity.multiplyScalar(Math.pow(friction, delta * 60));
  const maxSpeed = keys.has("ShiftLeft") ? 11 : 7.2;
  if (velocity.length() > maxSpeed) velocity.setLength(maxSpeed);
  player.position.x += velocity.x * delta;
  player.position.z += velocity.z * delta;
  player.position.x = THREE.MathUtils.clamp(player.position.x, -41, 41);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -30, 30);

  const floor = terrainHeight(player.position.x, player.position.z) + 1.65;
  if (!grounded) {
    verticalSpeed -= 17 * delta;
    player.position.y += verticalSpeed * delta;
    if (player.position.y <= floor) {
      player.position.y = floor;
      verticalSpeed = 0;
      grounded = true;
      if (jumpCount > 0) {
        score += Math.round(100 + velocity.length() * 18);
        $("#trick-score").textContent = score.toLocaleString();
        jumpCount = 0;
      }
    }
  } else {
    player.position.y += (floor - player.position.y) * Math.min(1, delta * 14);
  }
  if (grindTime > 0) grindTime -= delta;
  const speed = Math.round(velocity.length() * 3.6);
  $("#speed-value").textContent = String(speed).padStart(2, "0");
  $("#speed-bar").style.width = `${Math.min(100, speed / 36)}%`;
  rideBoard.rotation.z = THREE.MathUtils.damp(rideBoard.rotation.z, -strafe * 0.13, 6, delta);
  rideBoard.rotation.x = THREE.MathUtils.damp(rideBoard.rotation.x, grounded ? 0 : -verticalSpeed * 0.025, 5, delta);
}

let menuTime = 0;
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.04);
  if (!gameStarted) {
    menuTime += delta;
    lobbyBoard.rotation.y += delta * 0.22;
    lobbyBoard.position.y = 0.17 + Math.sin(menuTime * 1.4) * 0.045;
  }
  updatePlayer(delta);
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
