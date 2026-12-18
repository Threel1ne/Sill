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
    const w = wall.getContext('2d');
    const { width: cw, height: ch } = wall;
    const g = w.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#1b1226');
    g.addColorStop(0.38, '#4a1f37');
    g.addColorStop(0.66, '#a8413a');
    g.addColorStop(0.84, '#f08a44');
    g.addColorStop(1, '#ffc27a');
    w.fillStyle = g;
    w.fillRect(0, 0, cw, ch);
    // light shafts
    w.save();
    w.globalCompositeOperation = 'lighter';
    for (const [x, wd, a] of [[0.2, 0.16, 0.07], [0.32, 0.06, 0.05], [0.7, 0.1, 0.04]]) {
      const lg = w.createLinearGradient(0, 0, 0, ch);
      lg.addColorStop(0, `rgba(255,220,180,${a})`);
      lg.addColorStop(1, 'rgba(255,220,180,0)');
      w.fillStyle = lg;
      w.beginPath();
      w.moveTo(cw * x, 0);
      w.lineTo(cw * (x + wd), 0);
      w.lineTo(cw * (x + wd - 0.25), ch);
      w.lineTo(cw * (x - 0.25), ch);
      w.fill();
    }
    w.restore();
    // sun
    const sy = ch * 0.8, r = 150;
    w.save();
    w.shadowColor = 'rgba(255,150,80,0.8)';
    w.shadowBlur = 120;
    const sg = w.createLinearGradient(0, sy - r, 0, sy);
    sg.addColorStop(0, '#ffe7b0');
    sg.addColorStop(1, '#ff8a45');
    w.fillStyle = sg;
    w.beginPath();
    w.arc(cw / 2, sy, r, Math.PI, 0);
    w.fill();
    w.restore();
    // sill
    w.fillStyle = '#ffe9cc';
    w.fillRect(0, sy, cw, 10);
    const bg = w.createLinearGradient(0, sy + 10, 0, ch);
    bg.addColorStop(0, '#3a2230');
    bg.addColorStop(1, '#140d18');
    w.fillStyle = bg;
    w.fillRect(0, sy + 10, cw, ch - sy - 10);
  })();

  const PATHS = {
    volume: ['M4 9.5h3l4-3.5v12l-4-3.5H4z', 'M15 9.2a4 4 0 0 1 0 5.6', 'M17.6 6.6a7.6 7.6 0 0 1 0 10.8'],
    mute: ['M4 9.5h3l4-3.5v12l-4-3.5H4z', 'M15.5 9.5l5 5M20.5 9.5l-5 5'],
    brightness: ['M12 8.4a3.6 3.6 0 1 0 0.01 0z', 'M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M5.8 18.2l1.4-1.4M16.8 7.2l1.4-1.4'],
    next: ['M6 6.5l8 5.5-8 5.5z', 'M18 6.5v11'],
  };
  const path2d = Object.fromEntries(Object.entries(PATHS).map(([k, v]) => [k, v.map((d) => new Path2D(d))]));

  function roundRect(x, y, w, h, r) {
    sx.beginPath();
    sx.roundRect(x, y, w, h, r);
  }
  const SONGS = ['Low Sun', 'Window Seat', 'Dusk Loop', 'Amber Hour', 'Late Light'];
  const scr = { bri: 0.85, hudA: 0, hud: { kind: 'volume', label: 'Volume', value: 40, muted: false }, song: 0, songA: 1, on: 0 };
  let lastKey = '';

  function drawScreen() {
    const h = scr.hud;
    const keyStr = [scr.bri.toFixed(3), scr.hudA.toFixed(3), h.kind, h.label, h.value, h.muted, scr.song, scr.songA.toFixed(2), scr.on.toFixed(3)].join('|');
    if (keyStr === lastKey) return;
    lastKey = keyStr;
    const cw = SC.width, ch = SC.height;
    sx.globalAlpha = 1;
    sx.drawImage(wall, 0, 0);
    sx.fillStyle = `rgba(0,0,0,${(1 - scr.bri) * 0.78})`;
    sx.fillRect(0, 0, cw, ch);

    // now playing
    roundRect(cw - 400, 34, 366, 92, 20);
    sx.fillStyle = 'rgba(14,12,16,0.72)';
    sx.fill();
    const ag = sx.createLinearGradient(cw - 384, 50, cw - 324, 110);
    ag.addColorStop(0, '#ffb057');
    ag.addColorStop(1, '#ff6a2b');
    roundRect(cw - 386, 48, 64, 64, 14);
    sx.fillStyle = ag;
    sx.fill();
    sx.globalAlpha = scr.songA;
    sx.fillStyle = '#f6efe6';
    sx.font = '600 28px "Instrument Sans", "Segoe UI", sans-serif';
    sx.fillText(SONGS[scr.song], cw - 302, 78);
    sx.globalAlpha = 1;
    sx.fillStyle = '#a99f94';
    sx.font = '500 21px "Instrument Sans", "Segoe UI", sans-serif';
    sx.fillText('Now playing', cw - 302, 106);

    // taskbar
    sx.fillStyle = 'rgba(14,12,16,0.82)';
    sx.fillRect(0, ch - 52, cw, 52);
    for (let i = 0; i < 6; i++) {
      roundRect(cw / 2 - 150 + i * 52, ch - 40, 28, 28, 7);
      sx.fillStyle = i === 0 ? '#ff6a2b' : 'rgba(255,255,255,0.24)';
      sx.fill();
    }

    // HUD
    if (scr.hudA > 0.01) {
      const action = h.value == null;
      const hw = action ? 380 : 520, hh = 104;
      const hx = cw / 2 - hw / 2, hy = ch - 210 + (1 - scr.hudA) * 24;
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
      // icon tile
      const ix = hx + 18, iy = hy + 18;
      const ig = sx.createLinearGradient(ix, iy, ix + 68, iy + 68);
      ig.addColorStop(0, h.muted ? '#45423e' : '#ffb057');
      ig.addColorStop(1, h.muted ? '#34322f' : '#ff6a2b');
      roundRect(ix, iy, 68, 68, 20);
      sx.fillStyle = ig;
      sx.fill();
      sx.save();
      sx.translate(ix + 34 - 20, iy + 34 - 20);
      sx.scale(40 / 24, 40 / 24);
      sx.strokeStyle = h.muted ? '#c9c4bc' : '#1a0d05';
      sx.lineWidth = 1.9;
      sx.lineCap = 'round';
      sx.lineJoin = 'round';
      for (const p of path2d[h.kind] || path2d.volume) sx.stroke(p);
      sx.restore();
      // label
      sx.fillStyle = '#f3efe8';
      sx.font = '600 28px "Instrument Sans", "Segoe UI", sans-serif';
      sx.fillText(h.label, ix + 90, action ? hy + 62 : hy + 48);
      if (!action) {
        const bx = ix + 90, bw = hw - 90 - 18 - 18 - 80, segs = 20, gap = 5;
        const sw = (bw - gap * (segs - 1)) / segs;
        const lit = Math.round((h.value / 100) * segs);
        for (let i = 0; i < segs; i++) {
          roundRect(bx + i * (sw + gap), hy + 66, sw, 10, 4);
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
