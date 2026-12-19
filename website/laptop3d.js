// Sill website: the 3D laptop in the "edges" tour, drawn with Three.js.
// main.js publishes the tour state on window.sillTour; this file only draws.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.getElementById('stage');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2);
const lerp = (a, b, k) => a + (b - a) * k;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch {
  renderer = null; // the CSS laptop stays as the fallback
}
if (renderer && stage) build();

function build() {
  const ACCENT = new THREE.Color('#ff6a2b');
  const WHITE = new THREE.Color('#ffffff');

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const canvas = renderer.domElement;
  canvas.className = 'lap3d';
  stage.appendChild(canvas);
  stage.classList.add('gl');

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;

  const camera = new THREE.PerspectiveCamera(26, 1, 1, 500);

  /* ---------------------------------------------------------------- helpers */

  function rrect(w, h, r) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return new THREE.ShapeGeometry(s, 10);
  }
  // Lay a flat shape on a surface, facing up (+y) or down (-y).
  function lay(mesh, up = true) {
    mesh.rotation.x = up ? -Math.PI / 2 : Math.PI / 2;
    return mesh;
  }
  function softTexture(inner, outer = 'rgba(255,255,255,0)', size = 128) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const glowTex = softTexture('rgba(255,255,255,1)');
  const shadowTex = softTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)', 256);
  const plane = new THREE.PlaneGeometry(1, 1);
  const additive = (opacity = 1, color = ACCENT) =>
    new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });

  /* ---------------------------------------------------------------- materials */

  const chassis = new THREE.MeshPhysicalMaterial({ color: '#0d0e12', metalness: 0.3, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const chassisDark = new THREE.MeshStandardMaterial({ color: '#07080a', metalness: 0.3, roughness: 0.6 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#202126', metalness: 0.85, roughness: 0.32 });
  const ventMat = new THREE.MeshStandardMaterial({ color: '#030304', roughness: 0.95, metalness: 0 });
  const wellMat = new THREE.MeshStandardMaterial({ color: '#060607', roughness: 0.9, metalness: 0.1 });
  const keyMat = new THREE.MeshStandardMaterial({ color: '#0d0e11', roughness: 0.55, metalness: 0.1 });
  const padMat = new THREE.MeshPhysicalMaterial({ color: '#16171c', metalness: 0.25, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#060606', metalness: 0.2, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });

  // RGB lighting: one looping rainbow strip. Scrolling each texture's offset makes the colours flow,
  // and hueAt() gives the same colour at a point so lights that aren't textured stay in step.
  const rgbC = document.createElement('canvas');
  rgbC.width = 512;
  rgbC.height = 4;
  {
    const c = rgbC.getContext('2d');
    for (let i = 0; i < 512; i++) {
      c.fillStyle = `hsl(${(i / 512) * 360}, 100%, 58%)`;
      c.fillRect(i, 0, 1, 4);
    }
  }
  const rgbTextures = [];
  function rgbTexture(base = 0) {
    const t = new THREE.CanvasTexture(rgbC);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.userData.base = base;
    rgbTextures.push(t);
    return t;
  }
  const rgbMat = (opacity = 1) => new THREE.MeshBasicMaterial({ map: rgbTexture(), transparent: opacity < 1, opacity, toneMapped: false });
  let rgbPhase = 0;
  const rgbColor = new THREE.Color();
  const hueAt = (u) => (((u - rgbPhase) % 1) + 1) % 1;

  /* ---------------------------------------------------------------- body */

  const W = 30, D = 21, T = 1.6, TOP = T / 2;
  const laptop = new THREE.Group();
  scene.add(laptop);

  // A stepped chassis: the deck slab sits on a slightly inset base, with a light strip in the step.
  const SLAB = T * 0.68, SKIRT = T - SLAB;
  const slab = new THREE.Mesh(new RoundedBoxGeometry(W, SLAB, D, 4, 0.16), chassis);
  slab.position.y = TOP - SLAB / 2;
  const skirt = new THREE.Mesh(new RoundedBoxGeometry(W - 0.9, SKIRT, D - 0.9, 3, 0.1), chassisDark);
  skirt.position.y = -TOP + SKIRT / 2;
  laptop.add(slab, skirt);

  const stripY = -TOP + SKIRT * 0.6;
  const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(W - 2.4, 0.13, 0.04), rgbMat());
  frontStrip.position.set(0, stripY, (D - 0.9) / 2 + 0.02);
  const sideStripGeo = new THREE.BoxGeometry(0.04, 0.13, D * 0.55);
  const leftStrip = new THREE.Mesh(sideStripGeo, rgbMat());
  leftStrip.position.set(-(W - 0.9) / 2 - 0.02, stripY, D * 0.12);
  const rightStrip = new THREE.Mesh(sideStripGeo, rgbMat());
  rightStrip.position.set((W - 0.9) / 2 + 0.02, stripY, D * 0.12);
  laptop.add(frontStrip, leftStrip, rightStrip);

  // Rear thermal shelf with backlit exhaust grilles.
  const SHD = 2.6, SHH = T * 0.8;
  const shelf = new THREE.Mesh(new RoundedBoxGeometry(W * 0.86, SHH, SHD, 3, 0.14), chassisDark);
  shelf.position.set(0, -TOP + SHH / 2, -D / 2 - SHD / 2 + 0.3);
  laptop.add(shelf);
  const rearZ = -D / 2 - SHD + 0.3 - 0.012;
  const grilleGlow = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.72, SHH * 0.5), rgbMat(0.95));
  grilleGlow.rotation.y = Math.PI;
  grilleGlow.position.set(0, -TOP + SHH * 0.5, rearZ);
  laptop.add(grilleGlow);
  const REAR_SLATS = 60;
  const rearSlats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, SHH * 0.56, 0.07), darkMetal, REAR_SLATS);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < REAR_SLATS; i++) {
    m4.makeTranslation(-W * 0.36 + (W * 0.72 * (i + 0.5)) / REAR_SLATS, -TOP + SHH * 0.5, rearZ - 0.04);
    rearSlats.setMatrixAt(i, m4);
  }
  laptop.add(rearSlats);

  // Side intake vents near the back.
  const SIDE_SLATS = 22;
  const sideSlats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, SLAB * 0.46, 0.12), darkMetal, SIDE_SLATS * 2);
  const ventGeo = new THREE.PlaneGeometry(6.6, SLAB * 0.48);
  let si = 0;
  for (const s of [-1, 1]) {
    const v = new THREE.Mesh(ventGeo, ventMat);
    v.rotation.y = (s * Math.PI) / 2;
    v.position.set(s * (W / 2 + 0.006), TOP - SLAB / 2, -D / 2 + 4.6);
    laptop.add(v);
    for (let i = 0; i < SIDE_SLATS; i++) {
      m4.makeTranslation(s * (W / 2 + 0.02), TOP - SLAB / 2, -D / 2 + 1.45 + i * 0.3);
      sideSlats.setMatrixAt(si++, m4);
    }
  }
  laptop.add(sideSlats);

  // Contact shadow, a warm bounce, and coloured light spilling onto the desk.
  const shadow = lay(new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false })));
  shadow.scale.set(46, 36, 1);
  shadow.position.y = -TOP - 0.03;
  laptop.add(shadow);
  const bounce = lay(new THREE.Mesh(plane, additive(0.05)));
  bounce.scale.set(46, 34, 1);
  bounce.position.set(0, -TOP - 0.05, 4);
  laptop.add(bounce);
  const frontGlows = [-0.36, 0, 0.36].map((u) => {
    const g = lay(new THREE.Mesh(plane, additive(0, new THREE.Color('#ffffff'))));
    g.scale.set(21, 6.5, 1);
    g.position.set(u * W, -TOP - 0.04, D / 2 + 1.1);
    g.userData.u = 0.5 + (u * W) / (W - 2.4);
    laptop.add(g);
    return g;
  });
  const rearGlow = lay(new THREE.Mesh(plane, additive(0, new THREE.Color('#ffffff'))));
  rearGlow.scale.set(W + 12, 13, 1);
  rearGlow.position.set(0, -TOP - 0.05, -D / 2 - 4);
  laptop.add(rearGlow);

  // Keyboard well, RGB backlight and keys.
  const well = lay(new THREE.Mesh(rrect(27, 9.7, 0.4), wellMat));
  well.position.set(0, TOP + 0.002, -4.55);
  laptop.add(well);
  const backMap = rgbTexture(0.5);
  backMap.repeat.set(1 / 26.4, 0);
  backMap.offset.y = 0.5;
  const backlightMat = new THREE.MeshBasicMaterial({ map: backMap, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const backlight = lay(new THREE.Mesh(rrect(26.4, 9.2, 0.3), backlightMat));
  backlight.position.set(0, TOP + 0.004, -4.55);
  laptop.add(backlight);

  const ROWS = [
    { d: 0.8, k: Array(14).fill(1) },
    { d: 1.42, k: [...Array(13).fill(1), 1.6] },
    { d: 1.42, k: [1.6, ...Array(13).fill(1)] },
    { d: 1.42, k: [1.9, ...Array(11).fill(1), 1.7] },
    { d: 1.42, k: [2.4, ...Array(10).fill(1), 2.2] },
    { d: 1.42, k: [1, 1, 1, 1.3, 5.4, 1.3, 1, 1, 1, 1] },
  ];
  const keyCount = ROWS.reduce((s, r) => s + r.k.length, 0);
  const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 0.2, 1, 2, 0.08), keyMat, keyCount);
  // A glowing legend on every key, coloured per key.
  const legendTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    x.strokeStyle = '#ffffff';
    x.lineWidth = 4.5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(24, 26); x.lineTo(40, 26);
    x.moveTo(32, 26); x.lineTo(32, 40);
    x.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const legends = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: legendTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    keyCount,
  );
  const keyU = new Float32Array(keyCount);
  const wasd = new Set();
  const KW = 26.2, GAP = 0.22;
  const one = new THREE.Quaternion();
  let n = 0;
  let z = -9.25;
  ROWS.forEach((row, ri) => {
    const unit = (KW - GAP * (row.k.length - 1)) / row.k.reduce((a, b) => a + b, 0);
    let x = -KW / 2;
    row.k.forEach((w, ki) => {
      const kw = w * unit;
      const cx = x + kw / 2, cz = z + row.d / 2;
      m4.compose(new THREE.Vector3(cx, TOP + 0.1, cz), one, new THREE.Vector3(kw, 1, row.d));
      keys.setMatrixAt(n, m4);
      const ls = Math.min(kw, row.d) * 0.74;
      m4.compose(new THREE.Vector3(cx, TOP + 0.205, cz), one, new THREE.Vector3(ls, 1, ls));
      legends.setMatrixAt(n, m4);
      legends.setColorAt(n, rgbColor.set('#ffffff'));
      keyU[n] = (cx + KW / 2) / KW;
      if ((ri === 2 && ki === 2) || (ri === 3 && ki >= 1 && ki <= 3)) wasd.add(n);
      n++;
      x += kw + GAP;
    });
    z += row.d + GAP;
  });
  laptop.add(keys, legends);

  // Trackpad.
  const PW = 13, PD = 7.8, PZ = 5.1;
  const padRim = lay(new THREE.Mesh(rrect(PW + 0.24, PD + 0.24, 0.75), darkMetal));
  padRim.position.set(0, TOP + 0.002, PZ);
  laptop.add(padRim);
  const pad = lay(new THREE.Mesh(rrect(PW, PD, 0.65), padMat));
  pad.position.set(0, TOP + 0.004, PZ);
  laptop.add(pad);
  const padPos = (u, v, y = TOP + 0.02) => new THREE.Vector3(-PW / 2 + PW * u, y, PZ - PD / 2 + PD * v);

  // Edge rails with soft glows.
  function makeRail(u0, v0, u1, v1) {
    const a = padPos(u0, v0), b = padPos(u1, v1);
    const w = Math.max(0.12, Math.abs(b.x - a.x)), d = Math.max(0.12, Math.abs(b.z - a.z));
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.28, toneMapped: false });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), mat);
    bar.position.set((a.x + b.x) / 2, TOP + 0.014, (a.z + b.z) / 2);
    const glow = lay(new THREE.Mesh(plane, additive(0)));
    glow.scale.set(w + 2.2, d + 2.2, 1);
    glow.position.set(bar.position.x, TOP + 0.02, bar.position.z);
    laptop.add(bar, glow);
    return { bar, glow, a: 0 };
  }
  const rails = {
    left: makeRail(0.035, 0.2, 0.035, 0.8),
    right: makeRail(0.965, 0.2, 0.965, 0.8),
    top: makeRail(0.2, 0.045, 0.8, 0.045),
    bottom: makeRail(0.2, 0.955, 0.8, 0.955),
  };
  function makeCorner(u, v) {
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, toneMapped: false });
    const dot = lay(new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), mat));
    dot.position.copy(padPos(u, v, TOP + 0.012));
    const glow = lay(new THREE.Mesh(plane, additive(0)));
    glow.scale.set(2.4, 2.4, 1);
    glow.position.copy(padPos(u, v, TOP + 0.02));
    laptop.add(dot, glow);
    return { dot, glow, a: 0 };
  }
  const corners = { tl: makeCorner(0.04, 0.07), tr: makeCorner(0.96, 0.07), bl: makeCorner(0.04, 0.93), br: makeCorner(0.96, 0.93) };

  // The touch: glow on the glass, a bright core and a soft floating fingertip.
  const touchGlow = lay(new THREE.Mesh(plane, additive(0)));
  touchGlow.scale.set(3.6, 3.6, 1);
  const touchCore = lay(new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ color: '#fff4e8', transparent: true, opacity: 0, toneMapped: false })));
  const tipMat = new THREE.MeshPhysicalMaterial({ color: '#f3e2d2', roughness: 0.38, metalness: 0, clearcoat: 0.5, emissive: '#ff8a4c', emissiveIntensity: 0.18, transparent: true, opacity: 0 });
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.6, 40, 20), tipMat);
  laptop.add(touchGlow, touchCore, tip);

  const ripples = [];
  const rippleGeo = new THREE.RingGeometry(0.42, 0.56, 48);
  function ripple(pos) {
    const r = lay(new THREE.Mesh(rippleGeo, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    r.position.set(pos.x, TOP + 0.03, pos.z);
    r.userData.t = 0;
    laptop.add(r);
    ripples.push(r);
  }

  // Hinge and lid.
  const hingeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, W * 0.74, 28), darkMetal);
  hingeBar.rotation.z = Math.PI / 2;
  hingeBar.position.set(0, TOP + 0.02, -D / 2 + 0.32);
  laptop.add(hingeBar);

  const hinge = new THREE.Group();
  hinge.position.set(0, TOP, -D / 2 + 0.3);
  laptop.add(hinge);
  const LD = D - 0.3, LT = 0.6;
  const lid = new THREE.Mesh(new RoundedBoxGeometry(W, LT, LD, 4, 0.16), chassis);
  lid.position.set(0, LT / 2, LD / 2);
  hinge.add(lid);

  // Back of the lid: RGB racing stripes with angled ends and a glowing hex badge.
  const stripeMat = rgbMat();
  const stripeGeo = new THREE.BoxGeometry(0.16, 0.03, LD * 0.6);
  const cutGeo = new THREE.BoxGeometry(0.16, 0.03, 2.6);
  for (const s of [-1, 1]) {
    const sxp = s * (W / 2 - 1.7);
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(sxp, LT + 0.01, LD * 0.5);
    const ang = Math.atan2(-s * 0.7, 0.72);
    const cut = new THREE.Mesh(cutGeo, stripeMat);
    cut.rotation.y = ang;
    cut.position.set(sxp + Math.sin(ang) * 1.3, LT + 0.01, LD * 0.8 + Math.cos(ang) * 1.3 - 0.05);
    hinge.add(stripe, cut);
  }
  const badgeRing = lay(new THREE.Mesh(new THREE.RingGeometry(1.05, 1.32, 6), new THREE.MeshBasicMaterial({ color: '#ff8a45', toneMapped: false })));
  badgeRing.rotation.z = Math.PI / 6;
  badgeRing.position.set(0, LT + 0.006, LD * 0.5);
  const badgeCore = lay(new THREE.Mesh(new THREE.CircleGeometry(0.62, 6), new THREE.MeshBasicMaterial({ color: '#ffb057', toneMapped: false })));
  badgeCore.rotation.z = Math.PI / 6;
  badgeCore.position.set(0, LT + 0.007, LD * 0.5);
  const badgeGlow = lay(new THREE.Mesh(plane, additive(0.55)));
  badgeGlow.scale.set(6, 6, 1);
  badgeGlow.position.set(0, LT + 0.012, LD * 0.5);
  hinge.add(badgeRing, badgeCore, badgeGlow);
  const bezel = lay(new THREE.Mesh(rrect(W - 0.5, LD - 0.5, 0.55), glassMat), false);
  bezel.position.set(0, -0.004, LD / 2);
  hinge.add(bezel);

  // Screen: a canvas drawn every time something on it changes.
  const SC = document.createElement('canvas');
  SC.width = 1280;
  SC.height = 810;
  const sx = SC.getContext('2d');
  const screenTex = new THREE.CanvasTexture(SC);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 8;
  const SW = 27.4, SH = SW * (SC.height / SC.width);
  const screen = lay(new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })), false);
  screen.position.set(0, -0.012, LD / 2 + 0.45);
  hinge.add(screen);

  // A faint diagonal reflection across the glass.
  const sheenC = document.createElement('canvas');
  sheenC.width = 512;
  sheenC.height = 324;
  {
    const c = sheenC.getContext('2d');
    const g = c.createLinearGradient(0, 0, 512, 324);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.3, 'rgba(255,255,255,0)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.07)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.7, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 324);
  }
  const sheenTex = new THREE.CanvasTexture(sheenC);
  const sheen = lay(new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: sheenTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })), false);
  sheen.position.set(0, -0.02, LD / 2 + 0.45);
  hinge.add(sheen);

  const screenLight = new THREE.PointLight('#c27bff', 0, 60, 1.6);
  screenLight.position.set(0, -6, LD / 2 + 2);
  hinge.add(screenLight);

  // Lights.
  const key = new THREE.DirectionalLight('#f4f2ff', 2.0);
  key.position.set(20, 34, 28);
  const rim = new THREE.DirectionalLight('#ff6a2b', 2.2);
  rim.position.set(-28, 12, -34);
  const rim2 = new THREE.DirectionalLight('#ffb057', 1.1);
  rim2.position.set(30, 8, -30);
  const fill = new THREE.DirectionalLight('#8a6bff', 1.1);
  fill.position.set(-30, 10, 30);
  scene.add(key, rim, rim2, fill);

  /* ---------------------------------------------------------------- screen drawing */

  const wall = document.createElement('canvas');
  wall.width = SC.width;
  wall.height = SC.height;
  (() => {
    // An original neon "retro horizon" wallpaper: a striped sun, mountains and a glowing grid.
    const w = wall.getContext('2d');
    const { width: cw, height: ch } = wall;
    const hz = ch * 0.6, vx = cw * 0.6;
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const glow = (x, y, r, c) => {
      const rg = w.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, c);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      w.fillStyle = rg;
      w.fillRect(0, 0, cw, ch);
    };

    const sky = w.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#04030b');
    sky.addColorStop(0.55, '#1b0a35');
    sky.addColorStop(1, '#6a1a5c');
    w.fillStyle = sky;
    w.fillRect(0, 0, cw, hz);
    for (let i = 0; i < 150; i++) {
      w.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.6})`;
      w.beginPath();
      w.arc(rnd() * cw, rnd() * hz * 0.75, rnd() < 0.12 ? 1.6 : 0.9, 0, Math.PI * 2);
      w.fill();
    }
    glow(vx, hz - 60, 560, 'rgba(255,70,150,0.35)');

    // striped sun, drawn apart so its gaps show the sky
    const R = 190;
    const sun = document.createElement('canvas');
    sun.width = sun.height = R * 2;
    {
      const c = sun.getContext('2d');
      const g = c.createLinearGradient(0, 0, 0, R * 2);
      g.addColorStop(0, '#fff2a8');
      g.addColorStop(0.45, '#ffb04a');
      g.addColorStop(1, '#ff2d7a');
      c.fillStyle = g;
      c.beginPath();
      c.arc(R, R, R, 0, Math.PI * 2);
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 8; i++) c.fillRect(0, R + 8 + i * 24, R * 2, 3 + i * 1.8);
    }
    w.drawImage(sun, vx - R, hz - 30 - R);

    const ridge = (base, minH, maxH, step, fill, edge) => {
      w.beginPath();
      w.moveTo(-20, hz);
      for (let x = -20; x <= cw + 40; x += step) {
        const near = Math.abs(x - vx) < 170 ? 0.45 : 1;
        w.lineTo(x, base - (minH + rnd() * (maxH - minH)) * near);
      }
      w.lineTo(cw + 40, hz);
      w.closePath();
      w.fillStyle = fill;
      w.fill();
      w.save();
      w.shadowColor = edge;
      w.shadowBlur = 10;
      w.strokeStyle = edge;
      w.lineWidth = 1.6;
      w.stroke();
      w.restore();
    };
    ridge(hz, 40, 150, 70, '#22103d', 'rgba(170,90,255,0.6)');
    ridge(hz, 15, 85, 48, '#0d0619', 'rgba(255,61,189,0.8)');

    const floor = w.createLinearGradient(0, hz, 0, ch);
    floor.addColorStop(0, '#1d0934');
    floor.addColorStop(1, '#050309');
    w.fillStyle = floor;
    w.fillRect(0, hz, cw, ch - hz);
    w.save();
    w.strokeStyle = '#ff3dbd';
    w.shadowColor = '#ff3dbd';
    w.shadowBlur = 8;
    w.lineWidth = 1.5;
    for (let i = 1; i <= 16; i++) {
      const k = i / 16;
      const y = hz + (ch - hz) * k * k;
      w.globalAlpha = 0.2 + k * 0.7;
      w.beginPath();
      w.moveTo(0, y);
      w.lineTo(cw, y);
      w.stroke();
    }
    w.globalAlpha = 0.75;
    for (let i = -20; i <= 20; i++) {
      w.beginPath();
      w.moveTo(vx + i * 8, hz);
      w.lineTo(vx + i * 130, ch);
      w.stroke();
    }
    w.restore();
    glow(vx, hz, 640, 'rgba(255,80,180,0.22)');
    w.fillStyle = 'rgba(255,170,230,0.85)';
    w.fillRect(0, hz - 1, cw, 2);
  })();

  const PATHS = {
    volume: ['M4 9.5h3l4-3.5v12l-4-3.5H4z', 'M15 9.2a4 4 0 0 1 0 5.6', 'M17.6 6.6a7.6 7.6 0 0 1 0 10.8'],
    mute: ['M4 9.5h3l4-3.5v12l-4-3.5H4z', 'M15.5 9.5l5 5M20.5 9.5l-5 5'],
    brightness: ['M12 8.4a3.6 3.6 0 1 0 0.01 0z', 'M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M5.8 18.2l1.4-1.4M16.8 7.2l1.4-1.4'],
    next: ['M6 6.5l8 5.5-8 5.5z', 'M18 6.5v11'],
    prev: ['M18 6.5l-8 5.5 8 5.5z', 'M6 6.5v11'],
    pause: ['M9 6.5v11M15 6.5v11'],
    search: ['M10.5 4.5a6 6 0 1 0 0.01 0z', 'M15 15l4.5 4.5'],
    taskview: ['M3.5 6.5h11v8h-11z', 'M9.5 10.5h11v8h-11z'],
    gear: ['M12 7a5 5 0 1 0 0.01 0z', 'M12 10a2 2 0 1 0 0.01 0z', 'M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7'],
    wifi: ['M3.5 9.5a12 12 0 0 1 17 0', 'M6.8 12.8a7.4 7.4 0 0 1 10.4 0', 'M10 16a3 3 0 0 1 4 0'],
    chevron: ['M7.5 14.5l4.5-4.5 4.5 4.5'],
    note: ['M9 17.5V6l10-2v11.5', 'M9 17.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0z', 'M19 15.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0z'],
  };
  const path2d = Object.fromEntries(Object.entries(PATHS).map(([k, v]) => [k, v.map((d) => new Path2D(d))]));

  function roundRect(x, y, w, h, r) {
    sx.beginPath();
    sx.roundRect(x, y, w, h, r);
  }
  // Stroke a 24-unit line icon at (x, y) with the given size.
  function glyph(name, x, y, size, color, lw = 1.8) {
    sx.save();
    sx.translate(x, y);
    sx.scale(size / 24, size / 24);
    sx.strokeStyle = color;
    sx.lineWidth = lw;
    sx.lineCap = 'round';
    sx.lineJoin = 'round';
    for (const p of path2d[name]) sx.stroke(p);
    sx.restore();
  }
  const UI = '"Segoe UI Variable Text", "Segoe UI", "Instrument Sans", system-ui, sans-serif';
  const SONGS = ['Low Sun', 'Window Seat', 'Dusk Loop', 'Amber Hour', 'Late Light'];
  const scr = { bri: 0.85, hudA: 0, hud: { kind: 'volume', label: 'Volume', value: 40, muted: false }, song: 0, songA: 1, on: 0 };
  let lastKey = '';

  // Taskbar app tiles, drawn as simple generic shapes.
  function appIcon(kind, x, y, s) {
    if (kind === 'start') {
      const g = sx.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, '#7fd3ff');
      g.addColorStop(1, '#2b8cff');
      sx.fillStyle = g;
      const q = s * 0.46, gap = s * 0.08;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        sx.fillRect(x + dx * (q + gap), y + dy * (q + gap), q, q);
      }
    } else if (kind === 'explorer') {
      sx.fillStyle = '#e8a93a';
      roundRect(x, y + s * 0.12, s * 0.5, s * 0.3, 3);
      sx.fill();
      const g = sx.createLinearGradient(0, y + s * 0.2, 0, y + s * 0.9);
      g.addColorStop(0, '#ffd66b');
      g.addColorStop(1, '#f2b233');
      sx.fillStyle = g;
      roundRect(x, y + s * 0.24, s, s * 0.66, 4);
      sx.fill();
    } else if (kind === 'browser') {
      const g = sx.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, '#3ee0b5');
      g.addColorStop(0.5, '#1fa2e8');
      g.addColorStop(1, '#2468d8');
      sx.fillStyle = g;
      sx.beginPath();
      sx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2);
      sx.fill();
      sx.strokeStyle = 'rgba(255,255,255,0.55)';
      sx.lineWidth = 1.6;
      sx.beginPath();
      sx.ellipse(x + s / 2, y + s / 2, s * 0.2, s / 2 - 1, 0, 0, Math.PI * 2);
      sx.moveTo(x + 1, y + s / 2);
      sx.lineTo(x + s - 1, y + s / 2);
      sx.stroke();
    } else if (kind === 'music') {
      const g = sx.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, '#ffb057');
      g.addColorStop(1, '#ff5a2b');
      sx.fillStyle = g;
      roundRect(x, y, s, s, 8);
      sx.fill();
      glyph('note', x + s * 0.16, y + s * 0.16, s * 0.68, '#2a1006', 2.2);
    } else if (kind === 'game') {
      const g = sx.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, '#8b5cff');
      g.addColorStop(1, '#ff3d9a');
      sx.fillStyle = g;
      roundRect(x, y, s, s, s * 0.26);
      sx.fill();
      sx.fillStyle = '#ffffff';
      roundRect(x + s * 0.13, y + s * 0.33, s * 0.74, s * 0.38, s * 0.19);
      sx.fill();
      sx.fillStyle = '#5a2a9a';
      sx.fillRect(x + s * 0.23, y + s * 0.49, s * 0.17, s * 0.06);
      sx.fillRect(x + s * 0.285, y + s * 0.435, s * 0.06, s * 0.17);
      for (const [dx, dy] of [[0.65, 0.47], [0.74, 0.56]]) {
        sx.beginPath();
        sx.arc(x + s * dx, y + s * dy, s * 0.045, 0, Math.PI * 2);
        sx.fill();
      }
    } else if (kind === 'settings') {
      sx.fillStyle = '#5b5e66';
      roundRect(x, y, s, s, 8);
      sx.fill();
      glyph('gear', x + s * 0.14, y + s * 0.14, s * 0.72, '#f1f1f3', 2);
    } else if (kind === 'taskview') {
      glyph('taskview', x, y, s, '#e9e9ee', 1.7);
    }
  }

  // Album art: a low sun over the water.
  function sunsetArt(x, y, s, r) {
    const g = sx.createLinearGradient(0, y, 0, y + s);
    g.addColorStop(0, '#3a1a3a');
    g.addColorStop(0.6, '#d0583a');
    g.addColorStop(1, '#ffc27a');
    sx.save();
    roundRect(x, y, s, s, r);
    sx.fillStyle = g;
    sx.fill();
    sx.clip();
    sx.fillStyle = '#ffe2b0';
    sx.beginPath();
    sx.arc(x + s / 2, y + s * 0.74, s * 0.256, Math.PI, 0);
    sx.fill();
    sx.fillStyle = '#ffeedd';
    sx.fillRect(x, y + s * 0.74, s, Math.max(2, s * 0.02));
    sx.fillStyle = '#2a1622';
    sx.fillRect(x, y + s * 0.74 + Math.max(2, s * 0.02), s, s);
    sx.restore();
  }

  // Cover art for a made-up racing game: a neon road into a night city.
  function driftArt(x, y, w, h) {
    sx.save();
    roundRect(x, y, w, h, 12);
    sx.clip();
    const hz = y + h * 0.56, cx = x + w * 0.5;
    const g = sx.createLinearGradient(0, y, 0, hz);
    g.addColorStop(0, '#0b1640');
    g.addColorStop(1, '#8a2c8c');
    sx.fillStyle = g;
    sx.fillRect(x, y, w, h);
    sx.fillStyle = '#ffd36b';
    sx.beginPath();
    sx.arc(cx + w * 0.22, hz - 8, 46, Math.PI, 0);
    sx.fill();
    let s2 = 5;
    let bx = x - 6;
    while (bx < x + w) {
      s2 = (s2 * 9301 + 49297) % 233280;
      const bw = 20 + (s2 / 233280) * 34, bh = 24 + (s2 % 84);
      sx.fillStyle = '#170b2b';
      sx.fillRect(bx, hz - bh, bw - 3, bh);
      sx.fillStyle = 'rgba(120,220,255,0.55)';
      for (let wy = hz - bh + 8; wy < hz - 6; wy += 12) {
        if ((wy + bx) % 3 < 1.6) sx.fillRect(bx + 5, wy, 4, 4);
      }
      bx += bw;
    }
    const fg = sx.createLinearGradient(0, hz, 0, y + h);
    fg.addColorStop(0, '#1a0a2a');
    fg.addColorStop(1, '#060309');
    sx.fillStyle = fg;
    sx.fillRect(x, hz, w, h);
    sx.fillStyle = '#100816';
    sx.beginPath();
    sx.moveTo(cx - 10, hz);
    sx.lineTo(cx + 10, hz);
    sx.lineTo(cx + w * 0.44, y + h);
    sx.lineTo(cx - w * 0.44, y + h);
    sx.fill();
    sx.lineWidth = 3;
    sx.strokeStyle = '#2de2ff';
    sx.shadowColor = '#2de2ff';
    sx.shadowBlur = 14;
    sx.beginPath();
    sx.moveTo(cx - 10, hz); sx.lineTo(cx - w * 0.44, y + h);
    sx.moveTo(cx + 10, hz); sx.lineTo(cx + w * 0.44, y + h);
    sx.stroke();
    sx.strokeStyle = '#ffd36b';
    sx.shadowColor = '#ffb04a';
    for (const [a, b] of [[0.04, 0.1], [0.18, 0.28], [0.42, 0.58], [0.78, 1]]) {
      const ya = hz + (y + h - hz) * a, yb = hz + (y + h - hz) * b;
      sx.lineWidth = 2 + b * 5;
      sx.beginPath();
      sx.moveTo(cx, ya);
      sx.lineTo(cx, yb);
      sx.stroke();
    }
    sx.shadowBlur = 0;
    sx.fillStyle = '#0a0710';
    roundRect(cx - 70, y + h - 64, 140, 46, 12);
    sx.fill();
    sx.fillStyle = '#1c1426';
    roundRect(cx - 52, y + h - 84, 104, 28, 10);
    sx.fill();
    sx.fillStyle = '#ff2d55';
    sx.shadowColor = '#ff2d55';
    sx.shadowBlur = 20;
    sx.fillRect(cx - 62, y + h - 52, 36, 8);
    sx.fillRect(cx + 26, y + h - 52, 36, 8);
    sx.restore();
  }

  function panel(x, y, w, h, r = 14, fill = 'rgba(17,14,25,0.9)') {
    sx.save();
    sx.shadowColor = 'rgba(0,0,0,0.55)';
    sx.shadowBlur = 44;
    sx.shadowOffsetY = 16;
    roundRect(x, y, w, h, r);
    sx.fillStyle = fill;
    sx.fill();
    sx.restore();
    roundRect(x, y, w, h, r);
    sx.strokeStyle = 'rgba(255,255,255,0.1)';
    sx.lineWidth = 1.5;
    sx.stroke();
  }
  const label = (text, x, y) => {
    sx.fillStyle = '#8f8aa3';
    sx.font = `600 13px ${UI}`;
    sx.fillText(text, x, y);
  };

  function drawScreen() {
    const h = scr.hud;
    const keyStr = [scr.bri.toFixed(3), scr.hudA.toFixed(3), h.kind, h.label, h.value, h.muted, scr.song, scr.songA.toFixed(2), scr.on.toFixed(3)].join('|');
    if (keyStr === lastKey) return;
    lastKey = keyStr;
    const cw = SC.width, ch = SC.height;
    const TB = 62;
    sx.globalAlpha = 1;
    sx.drawImage(wall, 0, 0);

    // desktop icons
    sx.textAlign = 'center';
    sx.font = `400 16px ${UI}`;
    [['Recycle Bin', 'bin'], ['Games', 'folder']].forEach(([name, kind], i) => {
      const x = 34, y = 26 + i * 108;
      if (kind === 'folder') appIcon('explorer', x + 4, y, 52);
      else {
        sx.fillStyle = 'rgba(220,235,255,0.85)';
        roundRect(x + 10, y + 10, 40, 46, 5);
        sx.fill();
        sx.fillStyle = 'rgba(150,180,215,0.9)';
        sx.fillRect(x + 6, y + 4, 48, 7);
      }
      sx.fillStyle = '#ffffff';
      sx.shadowColor = 'rgba(0,0,0,0.7)';
      sx.shadowBlur = 4;
      sx.fillText(name, x + 30, y + 80);
      sx.shadowBlur = 0;
    });
    sx.textAlign = 'left';

    // Game library window
    const wx = 146, wy = 44, ww = 766, wh = 476;
    panel(wx, wy, ww, wh, 14, 'rgba(15,12,22,0.95)');
    appIcon('game', wx + 18, wy + 14, 22);
    sx.fillStyle = '#e8e6f0';
    sx.font = `400 17px ${UI}`;
    sx.fillText('Game Library', wx + 52, wy + 31);
    sx.strokeStyle = '#cfcdd8';
    sx.lineWidth = 1.5;
    const cy = wy + 25;
    sx.beginPath();
    sx.moveTo(wx + ww - 150, cy); sx.lineTo(wx + ww - 136, cy);
    sx.strokeRect(wx + ww - 97, cy - 7, 14, 14);
    sx.moveTo(wx + ww - 42, cy - 7); sx.lineTo(wx + ww - 28, cy + 7);
    sx.moveTo(wx + ww - 28, cy - 7); sx.lineTo(wx + ww - 42, cy + 7);
    sx.stroke();
    // sidebar
    const sbx = wx + 12, sby = wy + 58;
    label('LIBRARY', sbx + 12, sby + 12);
    const games = [['Neon Drift', '#2de2ff', '#7b2a8c'], ['Starfall', '#ffd36b', '#ff5a2b'], ['Ironclad', '#aab3c6', '#343c52'], ['Last Orbit', '#8b5cff', '#1d1450'], ['Pixel Rally', '#7dff9a', '#127a5a']];
    games.forEach(([name, c0, c1], i) => {
      const gy = sby + 32 + i * 54;
      if (i === 0) {
        roundRect(sbx, gy - 7, 184, 48, 8);
        sx.fillStyle = 'rgba(255,255,255,0.08)';
        sx.fill();
        roundRect(sbx, gy + 6, 3, 22, 2);
        sx.fillStyle = '#ff8a45';
        sx.fill();
      }
      const tg = sx.createLinearGradient(sbx + 12, gy, sbx + 46, gy + 34);
      tg.addColorStop(0, c0);
      tg.addColorStop(1, c1);
      roundRect(sbx + 12, gy, 34, 34, 7);
      sx.fillStyle = tg;
      sx.fill();
      sx.fillStyle = i === 0 ? '#f6f3ff' : '#c4bfd4';
      sx.font = `${i === 0 ? 600 : 400} 16px ${UI}`;
      sx.fillText(name, sbx + 58, gy + 23);
    });
    // featured game
    const fx = wx + 212, fy = wy + 58, fw = ww - 230, fh = 236;
    driftArt(fx, fy, fw, fh);
    sx.save();
    sx.fillStyle = '#ffffff';
    sx.shadowColor = 'rgba(0,0,0,0.8)';
    sx.shadowBlur = 16;
    sx.font = `800 40px ${UI}`;
    sx.fillText('NEON DRIFT', fx + 24, fy + 54);
    sx.restore();
    const py0 = fy + fh + 22;
    const pg = sx.createLinearGradient(0, py0, 0, py0 + 52);
    pg.addColorStop(0, '#ffb057');
    pg.addColorStop(1, '#ff6a2b');
    roundRect(fx, py0, 152, 52, 10);
    sx.fillStyle = pg;
    sx.fill();
    sx.fillStyle = '#1a0d05';
    sx.beginPath();
    sx.moveTo(fx + 30, py0 + 16); sx.lineTo(fx + 48, py0 + 26); sx.lineTo(fx + 30, py0 + 36);
    sx.fill();
    sx.font = `700 21px ${UI}`;
    sx.fillText('PLAY', fx + 62, py0 + 34);
    [['LAST PLAYED', 'Today'], ['PLAY TIME', '42 hours'], ['ACHIEVEMENTS', '38 / 50']].forEach(([k, v], i) => {
      const x = fx + 186 + i * 118;
      label(k, x, py0 + 19);
      sx.fillStyle = '#ece8f6';
      sx.font = `500 18px ${UI}`;
      sx.fillText(v, x, py0 + 44);
    });
    // recent screenshots
    label('RECENT CLIPS', fx, py0 + 84);
    const clips = [['#2de2ff', '#3a1660'], ['#ff5a8a', '#2a0c3a'], ['#ffd36b', '#5a1a2a'], ['#8b5cff', '#0d1a4a']];
    clips.forEach(([c0, c1], i) => {
      const tw = (fw - 3 * 12) / 4, tx = fx + i * (tw + 12), ty = py0 + 94;
      const cg = sx.createLinearGradient(tx, ty, tx + tw, ty + 58);
      cg.addColorStop(0, c1);
      cg.addColorStop(1, c0);
      roundRect(tx, ty, tw, 58, 8);
      sx.fillStyle = cg;
      sx.fill();
      sx.fillStyle = 'rgba(0,0,0,0.35)';
      sx.fillRect(tx, ty + 38, tw, 20);
    });

    // Performance widget
    const gx = 932, gw = 318;
    panel(gx, 44, gw, 170);
    label('PERFORMANCE', gx + 20, 44 + 30);
    sx.fillStyle = '#7dff9a';
    sx.font = `700 46px ${UI}`;
    sx.fillText('144', gx + 20, 44 + 88);
    sx.font = `600 16px ${UI}`;
    sx.fillText('FPS', gx + 108, 44 + 88);
    sx.beginPath();
    let s3 = 3;
    for (let i = 0; i <= 24; i++) {
      s3 = (s3 * 9301 + 49297) % 233280;
      const x = gx + 160 + i * 6, y = 44 + 70 - (s3 / 233280) * 22;
      if (i === 0) sx.moveTo(x, y);
      else sx.lineTo(x, y);
    }
    sx.strokeStyle = 'rgba(125,255,154,0.85)';
    sx.lineWidth = 2;
    sx.stroke();
    [['GPU', '64°C'], ['CPU', '21%'], ['RAM', '9.1 GB']].forEach(([k, v], i) => {
      const x = gx + 20 + i * 98;
      label(k, x, 44 + 126);
      sx.fillStyle = '#ece8f6';
      sx.font = `500 19px ${UI}`;
      sx.fillText(v, x, 44 + 152);
    });

    // Now playing widget
    const ny = 230;
    panel(gx, ny, gw, 196);
    sunsetArt(gx + 20, ny + 20, 88, 10);
    label('NOW PLAYING', gx + 124, ny + 40);
    sx.globalAlpha = scr.songA;
    sx.fillStyle = '#f6f3ef';
    sx.font = `600 26px ${UI}`;
    sx.fillText(SONGS[scr.song], gx + 124, ny + 74);
    sx.globalAlpha = 1;
    sx.fillStyle = '#b8b2c4';
    sx.font = `400 15px ${UI}`;
    sx.fillText('Golden Hour Radio', gx + 124, ny + 98);
    const ppx = gx + 20, ppy = ny + 130, ppw = gw - 40;
    roundRect(ppx, ppy, ppw, 4, 2);
    sx.fillStyle = 'rgba(255,255,255,0.16)';
    sx.fill();
    roundRect(ppx, ppy, ppw * 0.38, 4, 2);
    sx.fillStyle = '#ff8a45';
    sx.fill();
    const mid = gx + gw / 2, by = ny + 166;
    glyph('prev', mid - 70, by - 12, 24, '#e8e4df', 1.8);
    sx.beginPath();
    sx.arc(mid, by, 21, 0, Math.PI * 2);
    sx.fillStyle = '#ff8a45';
    sx.fill();
    glyph('pause', mid - 11, by - 11, 22, '#2a1006', 2.4);
    glyph('next', mid + 46, by - 12, 24, '#e8e4df', 1.8);

    // taskbar
    sx.fillStyle = 'rgba(20,17,28,0.88)';
    sx.fillRect(0, ch - TB, cw, TB);
    sx.fillStyle = 'rgba(255,255,255,0.08)';
    sx.fillRect(0, ch - TB, cw, 1);
    const ty = ch - TB / 2;
    const items = ['start', 'search', 'taskview', 'explorer', 'browser', 'game', 'music', 'settings'];
    const iw = 56, sw = 170;
    let x = cw / 2 - (iw * (items.length - 1) + sw) / 2;
    for (const it of items) {
      if (it === 'search') {
        roundRect(x + 4, ty - 18, sw - 12, 36, 18);
        sx.fillStyle = 'rgba(255,255,255,0.09)';
        sx.fill();
        sx.strokeStyle = 'rgba(255,255,255,0.08)';
        sx.lineWidth = 1;
        sx.stroke();
        glyph('search', x + 16, ty - 11, 22, '#e8e8ec', 2);
        sx.fillStyle = '#c9c9cf';
        sx.font = `400 17px ${UI}`;
        sx.fillText('Search', x + 46, ty + 6);
        x += sw;
        continue;
      }
      const s = 30;
      if (it === 'game') {
        roundRect(x + 4, ty - 24, iw - 8, 48, 8);
        sx.fillStyle = 'rgba(255,255,255,0.1)';
        sx.fill();
      }
      appIcon(it, x + (iw - s) / 2, ty - s / 2 - 2, s);
      if (['game', 'music', 'explorer', 'browser'].includes(it)) {
        const active = it === 'game';
        roundRect(x + iw / 2 - (active ? 10 : 4), ch - 7, active ? 20 : 8, 4, 2);
        sx.fillStyle = active ? '#ff8a45' : 'rgba(255,255,255,0.5)';
        sx.fill();
      }
      x += iw;
    }
    // system tray
    const muted = h.kind === 'mute' && h.muted && scr.hudA > 0.01;
    let rx = cw - 30;
    sx.fillStyle = '#ececf0';
    sx.font = `400 16px ${UI}`;
    sx.textAlign = 'right';
    sx.fillText('9:41 AM', rx, ty - 3);
    sx.fillText('12/19/2026', rx, ty + 18);
    sx.textAlign = 'left';
    rx -= 120;
    roundRect(rx - 4, ty - 12, 34, 20, 4);
    sx.strokeStyle = '#ececf0';
    sx.lineWidth = 1.6;
    sx.stroke();
    sx.fillStyle = '#ececf0';
    sx.fillRect(rx, ty - 8, 20, 12);
    sx.fillRect(rx + 31, ty - 6, 3, 8);
    glyph(muted ? 'mute' : 'volume', rx - 42, ty - 13, 26, '#ececf0', 1.7);
    glyph('wifi', rx - 80, ty - 13, 26, '#ececf0', 1.8);
    glyph('chevron', rx - 122, ty - 13, 24, '#ececf0', 1.8);

    // Sill's overlay
    if (scr.hudA > 0.01) {
      const action = h.value == null;
      const hw = action ? 380 : 520, hh = 104;
      const hx = cw / 2 - hw / 2, hy = ch - TB - 140 + (1 - scr.hudA) * 24;
      sx.save();
      sx.globalAlpha = scr.hudA;
      sx.shadowColor = 'rgba(0,0,0,0.55)';
      sx.shadowBlur = 40;
      sx.shadowOffsetY = 14;
      const hg = sx.createLinearGradient(0, hy, 0, hy + hh);
      hg.addColorStop(0, 'rgba(38,36,33,0.97)');
      hg.addColorStop(1, 'rgba(18,17,15,0.98)');
      roundRect(hx, hy, hw, hh, 34);
      sx.fillStyle = hg;
      sx.fill();
      sx.shadowColor = 'transparent';
      sx.strokeStyle = 'rgba(255,255,255,0.08)';
      sx.lineWidth = 2;
      sx.stroke();
      const ix = hx + 18, iy = hy + 18;
      const ig = sx.createLinearGradient(ix, iy, ix + 68, iy + 68);
      ig.addColorStop(0, h.muted ? '#45423e' : '#ffb057');
      ig.addColorStop(1, h.muted ? '#34322f' : '#ff6a2b');
      roundRect(ix, iy, 68, 68, 20);
      sx.fillStyle = ig;
      sx.fill();
      glyph(path2d[h.kind] ? h.kind : 'volume', ix + 14, iy + 14, 40, h.muted ? '#c9c4bc' : '#1a0d05', 1.9);
      sx.fillStyle = '#f3efe8';
      sx.font = `600 28px ${UI}`;
      sx.fillText(h.label, ix + 90, action ? hy + 62 : hy + 48);
      if (!action) {
        const bx = ix + 90, bw = hw - 90 - 18 - 18 - 80, segs = 20, gap = 5;
        const sgw = (bw - gap * (segs - 1)) / segs;
        const lit = Math.round((h.value / 100) * segs);
        for (let i = 0; i < segs; i++) {
          roundRect(bx + i * (sgw + gap), hy + 66, sgw, 10, 4);
          if (i < lit && !h.muted) {
            sx.fillStyle = i === lit - 1 ? '#ffc27a' : '#ff8a45';
            if (i === lit - 1) {
              sx.shadowColor = 'rgba(255,120,60,0.9)';
              sx.shadowBlur = 16;
            }
          } else {
            sx.fillStyle = 'rgba(255,255,255,0.1)';
          }
          sx.fill();
          sx.shadowBlur = 0;
        }
        sx.fillStyle = '#f3efe8';
        sx.font = '500 34px "JetBrains Mono", "Cascadia Mono", monospace';
        sx.textAlign = 'right';
        sx.fillText(String(Math.round(h.value)), hx + hw - 24, hy + 66);
        sx.textAlign = 'left';
      }
      sx.restore();
    }

    // brightness and power
    sx.fillStyle = `rgba(0,0,0,${(1 - scr.bri) * 0.78})`;
    sx.fillRect(0, 0, cw, ch);
    if (scr.on < 1) {
      sx.fillStyle = `rgba(4,4,5,${1 - scr.on})`;
      sx.fillRect(0, 0, cw, ch);
    }
    screenTex.needsUpdate = true;
  }
  document.fonts?.ready.then(() => { lastKey = ''; });

  /* ---------------------------------------------------------------- gesture timeline */

  // Each tour step loops one gesture every 2.9 s.
  const LOOP = 2900;
  let loopId = -1;
  let fired = false;
  function timeline(step, ms) {
    const id = step * 1e6 + Math.floor(ms / LOOP);
    const t = ms % LOOP;
    if (id !== loopId) {
      loopId = id;
      fired = false;
    }
    const land = clamp(t / 300), lift = clamp((t - 2100) / 300);
    const o = {
      u: 0.5, v: 0.5,
      h: 1 - ease(land) + ease(lift),
      show: t < 2400 ? 1 : 0,
      rail: null, corner: null, hudOn: false, event: null,
    };
    const down = t > 250 && t < 2150;
    if (step === 0 || step === 1) {
      const k = ease(clamp((t - 300) / 1600));
      o.u = step === 0 ? 0.965 : 0.035;
      o.v = 0.8 - 0.6 * k;
      if (down) o.rail = step === 0 ? 'right' : 'left';
      if (step === 0) {
        scr.hud = { kind: 'volume', label: 'Volume', value: Math.round((28 + 52 * k) / 4) * 4, muted: false };
        scr.bri = 0.88;
      } else {
        const v = Math.round((32 + 64 * k) / 4) * 4;
        scr.hud = { kind: 'brightness', label: 'Brightness', value: v, muted: false };
        scr.bri = 0.28 + 0.72 * (v / 100);
      }
      o.hudOn = t > 350 && t < 2700;
    } else if (step === 2) {
      const k = ease(clamp((t - 300) / 1100));
      o.u = 0.3 + 0.42 * k;
      o.v = 0.955;
      if (down) o.rail = 'bottom';
      if (!fired && k > 0.55) {
        fired = true;
        o.event = 'next';
      }
      if (fired) scr.hud = { kind: 'next', label: 'Next track', value: null, muted: false };
      o.hudOn = fired && t < 2600;
    } else {
      o.u = 0.955;
      o.v = 0.075;
      const tap = (a) => clamp(1 - Math.abs(t - a) / 140);
      const press = Math.max(tap(700), tap(1050));
      o.h = t < 300 ? 1 - ease(land) * 0.6 : t > 1400 ? 0.4 + ease(clamp((t - 1400) / 400)) * 0.6 : 0.45 - press * 0.45;
      o.show = t < 1900 ? 1 : 0;
      if (press > 0.5) o.corner = 'tr';
      if (!fired && t > 1050) {
        fired = true;
        o.event = 'tap';
      }
      if (fired) scr.hud = { kind: 'mute', label: 'Muted', value: 80, muted: true };
      o.hudOn = fired && t < 2600;
    }
    return o;
  }

  /* ---------------------------------------------------------------- camera */

  const SHOTS = [
    { yaw: -0.5, pitch: 0.36, r: 1 },
    { yaw: 0.5, pitch: 0.36, r: 1 },
    { yaw: -0.14, pitch: 0.58, r: 1.06 },
    { yaw: 0.32, pitch: 0.48, r: 1.0 },
  ];
  const cam = { yaw: -0.7, pitch: 0.7, r: 1.4 };
  const target = new THREE.Vector3(0, 5.4, 0);
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', (e) => {
    mouse.x = e.clientX / innerWidth - 0.5;
    mouse.y = e.clientY / innerHeight - 0.5;
  }, { passive: true });

  let baseDist = 70;
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    baseDist = Math.max(17 / tanV, 21 / (tanV * camera.aspect));
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  /* ---------------------------------------------------------------- loop */

  let visible = false;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '100px' }).observe(stage);

  let last = performance.now();
  let songShown = 0;
  let songSwap = -1;
  const tipPos = new THREE.Vector3();

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const tour = window.sillTour || { step: 0, t0: now, p: 0, enter: 1 };
    const step = tour.step;
    const ms = reduce ? 1500 : now - tour.t0;
    const enter = ease(clamp(tour.enter));

    // lid opens as the section scrolls in
    hinge.rotation.x = -lerp(0.04, 1.86, enter);
    scr.on = clamp((enter - 0.35) / 0.5);

    const o = timeline(step, ms);

    if (o.event === 'next') {
      songSwap = now;
      ripple(padPos(o.u, o.v));
    }
    if (o.event === 'tap') ripple(padPos(o.u, o.v));
    if (songSwap > 0) {
      const k = (now - songSwap) / 400;
      if (k < 0.5) scr.songA = 1 - k * 2;
      else {
        if (songShown === scr.song) scr.song = (scr.song + 1) % SONGS.length;
        scr.songA = clamp((k - 0.5) * 2);
        if (k >= 1) {
          songSwap = -1;
          songShown = scr.song;
        }
      }
    }
    scr.hudA = damp(scr.hudA, o.hudOn ? 1 : 0, 14, dt);
    drawScreen();
    screenLight.intensity = 70 * scr.bri * scr.on;

    // rails and corners
    for (const [k, r] of Object.entries(rails)) {
      r.a = damp(r.a, o.rail === k ? 1 : 0, 16, dt);
      r.bar.material.color.copy(WHITE).lerp(ACCENT, r.a);
      r.bar.material.opacity = 0.28 + r.a * 0.72;
      r.glow.material.opacity = r.a * 0.9;
    }
    for (const [k, c] of Object.entries(corners)) {
      c.a = damp(c.a, o.corner === k ? 1 : 0, 20, dt);
      c.dot.material.color.copy(WHITE).lerp(ACCENT, c.a);
      c.dot.material.opacity = 0.22 + c.a * 0.78;
      c.dot.scale.setScalar(1 + c.a * 0.6);
      c.glow.material.opacity = c.a;
    }

    // touch
    const pos = padPos(o.u, o.v);
    const contact = (1 - o.h) * o.show;
    touchGlow.position.set(pos.x, TOP + 0.022, pos.z);
    touchGlow.material.opacity = contact * 0.75;
    touchGlow.scale.setScalar(2.6 + contact * 1.4);
    touchCore.position.set(pos.x, TOP + 0.024, pos.z);
    touchCore.material.opacity = contact;
    tipPos.set(pos.x, TOP + 0.5 + o.h * 2.6, pos.z + 0.1);
    tip.position.lerp(tipPos, reduce ? 1 : 1 - Math.exp(-30 * dt));
    tip.scale.set(1.06 + contact * 0.1, 0.82 + o.h * 0.16, 1.2);
    tipMat.opacity = damp(tipMat.opacity, o.show * 0.95, 18, dt);

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.userData.t += dt;
      const k = r.userData.t / 0.7;
      r.scale.setScalar(1 + k * 5);
      r.material.opacity = 1 - k;
      if (k >= 1) {
        laptop.remove(r);
        r.material.dispose();
        ripples.splice(i, 1);
      }
    }

    // RGB lighting flows slowly across the keyboard, strips, vents and desk glow
    if (!reduce) rgbPhase = (now / 9000) % 1;
    for (const t of rgbTextures) t.offset.x = t.userData.base - rgbPhase;
    const lit = 0.3 + 0.7 * scr.on;
    backlightMat.opacity = 0.08 + 0.4 * scr.on;
    for (let i = 0; i < keyCount; i++) {
      if (wasd.has(i)) rgbColor.set('#ff8a45');
      else rgbColor.setHSL(hueAt(keyU[i]), 1, 0.6);
      legends.setColorAt(i, rgbColor.multiplyScalar(0.2 + 0.8 * scr.on));
    }
    legends.instanceColor.needsUpdate = true;
    for (const g of frontGlows) {
      g.material.color.setHSL(hueAt(g.userData.u), 0.95, 0.5);
      g.material.opacity = 0.3 * lit;
    }
    rearGlow.material.color.setHSL(hueAt(0.5), 0.9, 0.5);
    rearGlow.material.opacity = 0.5 * lit;

    // camera glides to each step's shot, with a little mouse parallax and float
    const shot = SHOTS[step] || SHOTS[0];
    const k = reduce ? 1 : 3.2;
    const wantYaw = lerp(-0.85, shot.yaw, enter);
    const wantPitch = lerp(0.78, shot.pitch, enter);
    const wantR = lerp(1.35, shot.r, enter);
    cam.yaw = reduce ? wantYaw : damp(cam.yaw, wantYaw, k, dt);
    cam.pitch = reduce ? wantPitch : damp(cam.pitch, wantPitch, k, dt);
    cam.r = reduce ? wantR : damp(cam.r, wantR, k, dt);
    mouse.sx = damp(mouse.sx, mouse.x, 4, dt);
    mouse.sy = damp(mouse.sy, mouse.y, 4, dt);
    const yaw = cam.yaw + (reduce ? 0 : mouse.sx * 0.22);
    const pitch = clamp(cam.pitch + (reduce ? 0 : mouse.sy * 0.12), 0.15, 1.2);
    const dist = baseDist * cam.r;
    camera.position.set(
      target.x + dist * Math.cos(pitch) * Math.sin(yaw),
      target.y + dist * Math.sin(pitch),
      target.z + dist * Math.cos(pitch) * Math.cos(yaw),
    );
    laptop.position.y = reduce ? 0 : Math.sin(now / 1400) * 0.25;
    camera.lookAt(target);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
