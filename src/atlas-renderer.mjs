/* Renderer source for the self-contained assets/atlas/atlas-engine.js bundle. */
import {
  WebGLRenderer, Scene, OrthographicCamera, BufferGeometry, BufferAttribute,
  Mesh, MeshStandardMaterial, DirectionalLight, HemisphereLight, Color, Vector3,
  ACESFilmicToneMapping, SRGBColorSpace, DoubleSide
} from "three";

const baseColors = {
  "left-frontal": 0x8f91cf, "left-parietal": 0xaaa2d7, "left-temporal": 0x9183bb,
  "left-occipital": 0x848bb4, "left-hippocampus": 0x9e95be, "left-amygdala": 0xf089a1,
  "left-insula": 0x77669a, "left-white-matter": 0x70638c
};
const cortexHighlight = { dlpfc: "left-frontal", ifg: "left-frontal", ag: "left-parietal", mtg: "left-temporal" };
const deepNames = new Set(["left-amygdala", "left-hippocampus"]);
const presets = { surface: { yaw: -.05, pitch: .14 }, deep: { yaw: .38, pitch: .05 } };
const viewCenter = new Vector3(.45, .5, .03);
const limit = (value, min, max) => Math.max(min, Math.min(max, value));
const interpolation = (from, to, amount) => from + (to - from) * amount;
const asBytes = (encoded) => Uint8Array.from(atob(encoded), (element) => element.charCodeAt(0)).buffer;

function createGeometry(item, scale) {
  const source = new Int16Array(asBytes(item.vertices));
  const positions = Float32Array.from(source, (value) => value / scale);
  const indices = new Uint16Array(asBytes(item.faces));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function materialTarget(name, options) {
  const base = new Color(baseColors[name]);
  if (name === "left-amygdala") {
    return { opacity: options.view === "deep" ? 1 : 0, tint: new Color(options.focus === "amy" ? 0xffa8ab : 0xf38da7),
      emission: options.focus === "amy" ? .48 : .2 };
  }
  if (name === "left-white-matter") return { opacity: options.view === "deep" ? .09 : 1, tint: base, emission: 0 };
  if (name === "left-hippocampus") return { opacity: options.view === "deep" ? .35 : 0, tint: base, emission: 0 };
  const focal = options.focus && cortexHighlight[options.focus] === name;
  const relevant = options.regions.some((id) => cortexHighlight[id] === name);
  const tint = base.lerp(new Color(options.regions.includes("mtg") ? 0xcb91eb : 0x9da8ff), focal ? .65 : relevant ? .24 : 0);
  return { opacity: options.view === "deep" ? .19 : 1, tint, emission: focal ? .16 : 0 };
}

function create({ target, frame, onProject, onFallback }) {
  const data = window.RethinkBrainAsset;
  if (!data?.meshes?.length || !target || !frame) return;
  let renderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;
  target.append(renderer.domElement);
  const canvas = renderer.domElement;
  const scene = new Scene();
  const camera = new OrthographicCamera(-2,2,1.5,-1.5,.1,25);

  const fill = new HemisphereLight(0xceceff, 0x35264a, 1.46);
  const key = new DirectionalLight(0xdce8ff, 2.72);
  key.position.set(5, 6, 2);
  const rim = new DirectionalLight(0xfbd5ff, 1.66);
  rim.position.set(1.5, -1, -4);
  scene.add(fill, key, rim);

  const meshes = data.meshes.map((item) => {
    const material = new MeshStandardMaterial({ color: baseColors[item.name], roughness: .78, metalness: .04,
      emissive: baseColors[item.name], emissiveIntensity: 0, side: DoubleSide, transparent: true });
    const mesh = new Mesh(createGeometry(item, data.scale), material);
    if (deepNames.has(item.name)) mesh.renderOrder = item.name === "left-amygdala" ? 10 : 5;
    scene.add(mesh);
    return { name: item.name, mesh, material, target: materialTarget(item.name, { view: "surface", regions: [] }) };
  });

  const pins = Object.fromEntries(Object.entries(data.pins).map(([key, vector]) => [key, new Vector3(...vector)]));
  let requested = null;
  let disposed = false;
  let pointer = null;
  let animate = false;
  let yaw = presets.surface.yaw;
  let pitch = presets.surface.pitch;
  let yawTarget = yaw;
  let pitchTarget = pitch;
  let previousTime;
  let options = { view: "surface", regions: [], focus: "" };

  function render(now = performance.now()) {
    requested = null;
    if (disposed) return;
    const dt = Math.min(.048, Math.max(.016,(now - (previousTime || now)) / 1000));
    previousTime = now;
    const amount = animate ? 1 - Math.exp(-dt * 11) : 1;
    yaw = interpolation(yaw, yawTarget, amount);
    pitch = interpolation(pitch, pitchTarget, amount);
    const distance = 7.3;
    camera.position.set(
      viewCenter.x + Math.cos(yaw) * Math.cos(pitch) * distance,
      viewCenter.y + Math.sin(pitch) * distance,
      viewCenter.z + Math.sin(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(viewCenter);
    camera.updateMatrixWorld();
    let moving = Math.abs(yaw - yawTarget) + Math.abs(pitch - pitchTarget) > .001;
    for (const { mesh, material, target: goal, name } of meshes) {
      material.opacity = interpolation(material.opacity, goal.opacity, amount);
      material.color.lerp(goal.tint, amount);
      material.emissive.copy(material.color);
      material.emissiveIntensity = interpolation(material.emissiveIntensity,goal.emission,amount);
      material.depthWrite = options.view === "surface" && !deepNames.has(name);
      mesh.visible = material.opacity > .008;
      moving ||= Math.abs(material.opacity - goal.opacity) > .01 ||
        Math.abs(material.emissiveIntensity - goal.emission) > .007 ||
        Math.abs(material.color.r - goal.tint.r) + Math.abs(material.color.b - goal.tint.b) > .008;
    }
    renderer.render(scene, camera);
    const screen = {};
    for (const [name, point] of Object.entries(pins)) {
      const projected = point.clone().project(camera);
      screen[name] = [(1 + projected.x) * 50, (1 - projected.y) * 50];
    }
    onProject(screen);
    if (moving) schedule();
  }

  function schedule() {
    if (!disposed && requested === null) requested = requestAnimationFrame(render);
  }

  function resize() {
    const { clientWidth, clientHeight } = frame;
    if (!clientWidth || !clientHeight) return;
    const aspect = clientWidth / clientHeight;
    const height = Math.max(2.78, 4.05 / aspect);
    camera.left = -height * aspect / 2;
    camera.right = height * aspect / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
    schedule();
  }

  function present(next) {
    const switched = next.view !== options.view;
    options = next;
    animate = Boolean(next.animate);
    if (switched) pose(next.view);
    for (const row of meshes) row.target = materialTarget(row.name, next);
    schedule();
  }

  function pose(view) {
    yawTarget = presets[view].yaw;
    pitchTarget = presets[view].pitch;
    schedule();
  }

  const events = new AbortController();
  const eventOptions = { signal: events.signal };
  target.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    target.setPointerCapture(event.pointerId);
  }, eventOptions);
  target.addEventListener("pointermove", (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    yawTarget = limit(yawTarget + (event.clientX - pointer.x) * .0068, -.63, .80);
    if (event.pointerType !== "touch") pitchTarget = limit(pitchTarget + (event.clientY - pointer.y) * .0048, -.28, .43);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    schedule();
  }, eventOptions);
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) target.addEventListener(event, () => { pointer = null; }, eventOptions);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    dispose(false);
    onFallback?.();
  }, eventOptions);
  const observer = new ResizeObserver(resize);
  observer.observe(frame);
  resize();

  function dispose(releaseContext = true) {
    if (disposed) return;
    disposed = true;
    if (requested !== null) cancelAnimationFrame(requested);
    observer.disconnect();
    events.abort();
    for (const { mesh, material } of meshes) {
      mesh.geometry.dispose();
      material.dispose();
    }
    renderer.dispose();
    if (releaseContext) renderer.forceContextLoss();
    canvas.remove();
  }
  return { present, reset: (move) => { animate = move; pose(options.view); }, dispose };
}

window.RethinkAtlas3D = { create };
