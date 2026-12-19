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

  const aluminium = new THREE.MeshPhysicalMaterial({ color: '#2f2f31', metalness: 0.88, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1c1b1a', metalness: 0.8, roughness: 0.45 });
  const wellMat = new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.85, metalness: 0.2 });
  const keyMat = new THREE.MeshStandardMaterial({ color: '#131315', roughness: 0.5, metalness: 0.15 });
  const padMat = new THREE.MeshPhysicalMaterial({ color: '#2a2928', metalness: 0.45, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.18 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#060606', metalness: 0.2, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });

  /* ---------------------------------------------------------------- body */

  const W = 30, D = 21, T = 1.0, TOP = T / 2;
  const laptop = new THREE.Group();
  scene.add(laptop);

  laptop.add(new THREE.Mesh(new RoundedBoxGeometry(W, T, D, 6, 0.48), aluminium));

  // Contact shadow and a warm bounce under the machine.
  const shadow = lay(new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false })));
  shadow.scale.set(44, 32, 1);
  shadow.position.y = -TOP - 0.03;
  laptop.add(shadow);
  const bounce = lay(new THREE.Mesh(plane, additive(0.07)));
  bounce.scale.set(46, 34, 1);
  bounce.position.set(0, -TOP - 0.05, 4);
  laptop.add(bounce);

  // Keyboard well, backlight and keys.
  const well = lay(new THREE.Mesh(rrect(27, 9.7, 0.55), wellMat));
  well.position.set(0, TOP + 0.002, -4.55);
  laptop.add(well);
  const backlightMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const backlight = lay(new THREE.Mesh(rrect(26.4, 9.2, 0.4), backlightMat));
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
  const KW = 26.2, GAP = 0.22;
  const m4 = new THREE.Matrix4();
  let n = 0;
  let z = -9.25;
  for (const row of ROWS) {
    const unit = (KW - GAP * (row.k.length - 1)) / row.k.reduce((a, b) => a + b, 0);
    let x = -KW / 2;
    for (const w of row.k) {
      const kw = w * unit;
      m4.compose(new THREE.Vector3(x + kw / 2, TOP + 0.1, z + row.d / 2), new THREE.Quaternion(), new THREE.Vector3(kw, 1, row.d));
      keys.setMatrixAt(n++, m4);
      x += kw + GAP;
    }
    z += row.d + GAP;
  }
  laptop.add(keys);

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
  const LD = D - 0.3, LT = 0.46;
  const lid = new THREE.Mesh(new RoundedBoxGeometry(W, LT, LD, 6, 0.22), aluminium);
  lid.position.set(0, LT / 2, LD / 2);
  hinge.add(lid);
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

  const screenLight = new THREE.PointLight('#ffb27a', 0, 60, 1.6);
  screenLight.position.set(0, -6, LD / 2 + 2);
  hinge.add(screenLight);

  // Lights.
  const key = new THREE.DirectionalLight('#fff4ea', 2.2);
  key.position.set(20, 34, 28);
  const rim = new THREE.DirectionalLight('#ff6a2b', 3.2);
  rim.position.set(-28, 12, -34);
  const rim2 = new THREE.DirectionalLight('#ffb057', 1.1);
  rim2.position.set(30, 8, -30);
  const fill = new THREE.DirectionalLight('#9fb2ff', 0.8);
  fill.position.set(-30, 10, 30);
  scene.add(key, rim, rim2, fill);

  /* ---------------------------------------------------------------- screen drawing */

  const wall = document.createElement('canvas');
  wall.width = SC.width;
  wall.height = SC.height;
  (() => {
    // An original soft "ribbons of light" wallpaper in Sill's warm tones.
    const w = wall.getContext('2d');
    const { width: cw, height: ch } = wall;
    const g = w.createLinearGradient(0, 0, cw, ch);
    g.addColorStop(0, '#120d1c');
    g.addColorStop(0.55, '#2a1426');
    g.addColorStop(1, '#3d1a1f');
    w.fillStyle = g;
    w.fillRect(0, 0, cw, ch);
    const glow = (x, y, r, c) => {
      const rg = w.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, c);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      w.fillStyle = rg;
      w.fillRect(0, 0, cw, ch);
    };
    glow(cw * 0.62, ch * 0.62, 620, 'rgba(255,110,50,0.35)');
    glow(cw * 0.2, ch * 0.15, 420, 'rgba(120,70,200,0.22)');
    const ribbon = (y0, amp, thick, c0, c1, blur) => {
      w.save();
      w.filter = `blur(${blur}px)`;
      const lg = w.createLinearGradient(0, 0, cw, 0);
      lg.addColorStop(0, c0);
      lg.addColorStop(1, c1);
      w.fillStyle = lg;
      w.beginPath();
      w.moveTo(-80, y0);
      w.bezierCurveTo(cw * 0.3, y0 - amp, cw * 0.6, y0 + amp * 1.2, cw + 80, y0 - amp * 0.6);
      w.lineTo(cw + 80, y0 - amp * 0.6 + thick);
      w.bezierCurveTo(cw * 0.6, y0 + amp * 1.2 + thick * 1.4, cw * 0.3, y0 - amp + thick * 0.6, -80, y0 + thick);
      w.closePath();
      w.fill();
      w.restore();
    };
    w.globalCompositeOperation = 'lighter';
    ribbon(ch * 0.58, 160, 70, 'rgba(255,90,60,0.05)', 'rgba(255,150,70,0.55)', 18);
    ribbon(ch * 0.66, 120, 46, 'rgba(255,120,60,0.1)', 'rgba(255,200,120,0.6)', 8);
    ribbon(ch * 0.5, 200, 110, 'rgba(160,70,220,0.25)', 'rgba(255,80,110,0.18)', 30);
    ribbon(ch * 0.72, 90, 22, 'rgba(255,220,170,0.0)', 'rgba(255,230,190,0.55)', 3);
    w.globalCompositeOperation = 'source-over';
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
    } else if (kind === 'settings') {
      sx.fillStyle = '#5b5e66';
      roundRect(x, y, s, s, 8);
      sx.fill();
      glyph('gear', x + s * 0.14, y + s * 0.14, s * 0.72, '#f1f1f3', 2);
    } else if (kind === 'taskview') {
      glyph('taskview', x, y, s, '#e9e9ee', 1.7);
    }
  }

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
    [['Recycle Bin', 'bin'], ['Projects', 'folder']].forEach(([name, kind], i) => {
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

    // Music app window
    const wx = 200, wy = 70, ww = 700, wh = 430;
    sx.save();
    sx.shadowColor = 'rgba(0,0,0,0.5)';
    sx.shadowBlur = 50;
    sx.shadowOffsetY = 18;
    roundRect(wx, wy, ww, wh, 14);
    sx.fillStyle = 'rgba(32,30,34,0.94)';
    sx.fill();
    sx.restore();
    roundRect(wx, wy, ww, wh, 14);
    sx.strokeStyle = 'rgba(255,255,255,0.1)';
    sx.lineWidth = 1.5;
    sx.stroke();
    // title bar
    appIcon('music', wx + 18, wy + 14, 22);
    sx.fillStyle = '#e8e6e3';
    sx.font = `400 17px ${UI}`;
    sx.fillText('Music', wx + 52, wy + 31);
    sx.strokeStyle = '#cfcdca';
    sx.lineWidth = 1.5;
    const cy = wy + 25;
    sx.beginPath();
    sx.moveTo(wx + ww - 150, cy); sx.lineTo(wx + ww - 136, cy);
    sx.strokeRect(wx + ww - 97, cy - 7, 14, 14);
    sx.moveTo(wx + ww - 42, cy - 7); sx.lineTo(wx + ww - 28, cy + 7);
    sx.moveTo(wx + ww - 28, cy - 7); sx.lineTo(wx + ww - 42, cy + 7);
    sx.stroke();
    // album art
    const ax = wx + 36, ay = wy + 78, as = 250;
    const ag = sx.createLinearGradient(0, ay, 0, ay + as);
    ag.addColorStop(0, '#3a1a3a');
    ag.addColorStop(0.6, '#d0583a');
    ag.addColorStop(1, '#ffc27a');
    roundRect(ax, ay, as, as, 12);
    sx.fillStyle = ag;
    sx.fill();
    sx.save();
    roundRect(ax, ay, as, as, 12);
    sx.clip();
    sx.fillStyle = '#ffe2b0';
    sx.beginPath();
    sx.arc(ax + as / 2, ay + as * 0.74, 64, Math.PI, 0);
    sx.fill();
    sx.fillStyle = '#ffeedd';
    sx.fillRect(ax, ay + as * 0.74, as, 5);
    sx.fillStyle = '#2a1622';
    sx.fillRect(ax, ay + as * 0.74 + 5, as, as);
    sx.restore();
    // track info
    const tx = ax + as + 40;
    sx.fillStyle = '#a19c97';
    sx.font = `600 15px ${UI}`;
    sx.fillText('NOW PLAYING', tx, ay + 30);
    sx.globalAlpha = scr.songA;
    sx.fillStyle = '#f6f3ef';
    sx.font = `600 40px ${UI}`;
    sx.fillText(SONGS[scr.song], tx, ay + 82);
    sx.globalAlpha = 1;
    sx.fillStyle = '#b8b2ac';
    sx.font = `400 20px ${UI}`;
    sx.fillText('Golden Hour Radio', tx, ay + 114);
    // progress
    const px = tx, py = ay + 170, pw = wx + ww - 40 - tx;
    roundRect(px, py, pw, 5, 3);
    sx.fillStyle = 'rgba(255,255,255,0.16)';
    sx.fill();
    roundRect(px, py, pw * 0.38, 5, 3);
    sx.fillStyle = '#ff8a45';
    sx.fill();
    sx.beginPath();
    sx.arc(px + pw * 0.38, py + 2.5, 8, 0, Math.PI * 2);
    sx.fillStyle = '#ffd2a8';
    sx.fill();
    sx.fillStyle = '#9b958f';
    sx.font = `400 15px ${UI}`;
    sx.fillText('1:24', px, py + 30);
    sx.textAlign = 'right';
    sx.fillText('3:42', px + pw, py + 30);
    sx.textAlign = 'left';
    // controls
    const mid = px + pw / 2, by = py + 72;
    glyph('prev', mid - 92, by - 15, 30, '#e8e4df', 1.8);
    sx.beginPath();
    sx.arc(mid, by, 30, 0, Math.PI * 2);
    sx.fillStyle = '#ff8a45';
    sx.fill();
    glyph('pause', mid - 14, by - 14, 28, '#2a1006', 2.4);
    glyph('next', mid + 62, by - 15, 30, '#e8e4df', 1.8);

    // taskbar
    sx.fillStyle = 'rgba(28,27,32,0.86)';
    sx.fillRect(0, ch - TB, cw, TB);
    sx.fillStyle = 'rgba(255,255,255,0.08)';
    sx.fillRect(0, ch - TB, cw, 1);
    const ty = ch - TB / 2;
    const items = ['start', 'search', 'taskview', 'explorer', 'browser', 'music', 'settings'];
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
      if (it === 'music') {
        roundRect(x + 4, ty - 24, iw - 8, 48, 8);
        sx.fillStyle = 'rgba(255,255,255,0.1)';
        sx.fill();
      }
      appIcon(it, x + (iw - s) / 2, ty - s / 2 - 2, s);
      if (it === 'music' || it === 'explorer' || it === 'browser') {
        roundRect(x + iw / 2 - (it === 'music' ? 10 : 4), ch - 7, it === 'music' ? 20 : 8, 4, 2);
        sx.fillStyle = it === 'music' ? '#ff8a45' : 'rgba(255,255,255,0.5)';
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
    screenLight.intensity = 90 * scr.bri * scr.on;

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

    // keyboard backlight breathes gently, brighter with the screen
    backlightMat.opacity = (0.14 + 0.06 * Math.sin(now / 900)) * scr.on + 0.04;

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
