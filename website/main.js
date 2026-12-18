{
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2);

  const ICONS = {
    volume: '<path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15 9.2a4 4 0 0 1 0 5.6"/><path d="M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/>',
    mute: '<path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    brightness: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M5.8 18.2l1.4-1.4M16.8 7.2l1.4-1.4"/>',
    next: '<path d="M6 6.5l8 5.5-8 5.5z"/><path d="M18 6.5v11"/>',
    prev: '<path d="M18 6.5l-8 5.5 8 5.5z"/><path d="M6 6.5v11"/>',
    playpause: '<path d="M4.5 6.5l7 5.5-7 5.5z"/><path d="M15 6.5v11M19.5 6.5v11"/>',
    desktops: '<rect x="3" y="7.5" width="13" height="10" rx="1.6"/><path d="M7.5 4.5h12A1.5 1.5 0 0 1 21 6v8.5"/>',
    desktop: '<rect x="3" y="4.5" width="18" height="12" rx="1.6"/><path d="M8.5 20h7M12 16.5V20"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

  const SONGS = ['Low Sun', 'Window Seat', 'Dusk Loop', 'Amber Hour', 'Late Light'];

  /* ================================================================ shared state */

  const state = { vol: 0.45, bri: 0.7, muted: false, song: 0, desk: 0 };
  const bigpad = $('bigpad');
  const volSlider = $('volSlider');
  const briSlider = $('briSlider');

  function setVol(v) {
    state.vol = clamp(v, 0, 1);
    bigpad.style.setProperty('--vol', state.vol);
    volSlider.style.setProperty('--v', state.vol);
    volSlider.setAttribute('aria-valuenow', Math.round(state.vol * 100));
    $('volVal').textContent = state.muted ? 'muted' : Math.round(state.vol * 100);
  }
  function setBri(v) {
    state.bri = clamp(v, 0, 1);
    bigpad.style.setProperty('--bri', state.bri);
    briSlider.style.setProperty('--v', state.bri);
    briSlider.setAttribute('aria-valuenow', Math.round(state.bri * 100));
    root.style.setProperty('--lum', state.bri.toFixed(3));
    $('briVal').textContent = Math.round(state.bri * 100);
  }
  function nextSong(dir) {
    state.song = (state.song + dir + SONGS.length) % SONGS.length;
    const np = $('np');
    np.classList.add('swap');
    setTimeout(() => {
      $('npTitle').textContent = SONGS[state.song];
      np.classList.remove('swap');
    }, 180);
    $('trackVal').textContent = SONGS[state.song];
  }
  setVol(state.vol);
  setBri(state.bri);

  /* ================================================================ nav */

  const nav = $('nav');
  const onNav = () => nav.classList.toggle('scrolled', scrollY > 40);
  addEventListener('scroll', onNav, { passive: true });
  onNav();

  /* ================================================================ big pad HUD */

  const hud = $('hud');
  const SEGS = 20;
  const barHtml = (v) => {
    const lit = Math.round(v * SEGS);
    return Array.from({ length: SEGS }, (_, i) => `<i class="${i < lit ? 'f' : ''}${i === lit - 1 ? ' t' : ''}"></i>`).join('');
  };
  let hudKey = '';
  function showHud(kind, value, label, muted) {
    const key = kind + label + !!muted;
    if (key !== hudKey) {
      hudKey = key;
      $('hudIco').innerHTML = icon(kind);
      $('hudLabel').textContent = label;
      hud.classList.toggle('action', value == null);
      hud.classList.toggle('muted', !!muted);
    }
    if (value != null) {
      $('hudBar').innerHTML = barHtml(value);
      $('hudVal').textContent = Math.round(value * 100);
    }
    hud.classList.remove('idle');
    clearTimeout(showHud.t);
    showHud.t = setTimeout(() => hud.classList.add('idle'), 1500);
  }
  hud.classList.add('idle');

  const labels = Object.fromEntries([...document.querySelectorAll('.elabel')].map((el) => [el.dataset.e, el]));
  const padRails = Object.fromEntries(['left', 'right', 'top', 'bottom'].map((e) => [e, bigpad.querySelector('.r-' + e)]));
  const padCorners = Object.fromEntries(['tl', 'tr', 'bl', 'br'].map((c) => [c, bigpad.querySelector('.c-' + c)]));
  function lightEdge(edge) {
    Object.entries(padRails).forEach(([k, el]) => el.classList.toggle('act', k === edge));
    Object.entries(labels).forEach(([k, el]) => el.classList.toggle('on', k === edge));
  }
  function flashCorner(c) {
    const el = padCorners[c];
    el.classList.add('act');
    setTimeout(() => el.classList.remove('act'), 450);
  }

  const CORNER_ACT = {
    tl: () => showHud('desktop', null, 'Show desktop'),
    tr: () => {
      state.muted = !state.muted;
      setVol(state.vol);
      showHud(state.muted ? 'mute' : 'volume', state.vol, state.muted ? 'Muted' : 'Volume', state.muted);
    },
    bl: () => showHud('lock', null, 'Lock'),
    br: () => showHud('playpause', null, 'Play / Pause'),
  };

  // Edge actions used by both the person and the demo.
  function slideTo(edge, v) {
    const s = Math.round(v * 25) / 25;
    if (edge === 'right') {
      if (s > state.vol) state.muted = false;
      setVol(s);
      showHud(state.muted ? 'mute' : 'volume', state.vol, 'Volume', state.muted);
    } else {
      setBri(s);
      showHud('brightness', state.bri, 'Brightness');
    }
  }
  function swipe(edge, dir) {
    if (edge === 'bottom') {
      nextSong(dir);
      showHud(dir > 0 ? 'next' : 'prev', null, dir > 0 ? 'Next track' : 'Previous track');
    } else {
      state.desk = clamp(state.desk + dir, 0, 2);
      deskUpdate();
      showHud('desktops', null, `Desktop ${state.desk + 1}`);
    }
  }

  /* ================================================================ big pad: pointer */

  const finger = $('pfinger');
  let g = null;
  let lastTap = null;
  let lastUser = -1e9;
  const point = { x: 0, y: 0, down: false };

  const norm = (e) => {
    const r = bigpad.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) };
  };
  const cornerAt = ({ x, y }) => {
    const l = x < 0.1, r = x > 0.9, t = y < 0.16, b = y > 0.84;
    return l && t ? 'tl' : r && t ? 'tr' : l && b ? 'bl' : r && b ? 'br' : null;
  };

  bigpad.addEventListener('pointerdown', (e) => {
    const p = norm(e);
    try { bigpad.setPointerCapture(e.pointerId); } catch {}
    bigpad.classList.add('used');
    stopDemo();
    lastUser = performance.now();
    Object.assign(point, p, { down: true });
    g = {
      sx: p.x, sy: p.y, t0: performance.now(), mode: 'pending', travel: 0,
      side: p.x < 0.07 ? 'left' : p.x > 0.93 ? 'right' : null,
      flat: p.y < 0.11 ? 'top' : p.y > 0.89 ? 'bottom' : null,
      corner: cornerAt(p),
    };
  });

  bigpad.addEventListener('pointermove', (e) => {
    if (!g) return;
    const p = norm(e);
    Object.assign(point, p);
    lastUser = performance.now();
    const dx = p.x - g.sx, dy = p.y - g.sy;
    g.travel = Math.max(g.travel, Math.hypot(dx, dy));
    if (g.mode === 'pending' && g.travel > 0.022) {
      if (Math.abs(dy) > Math.abs(dx) && g.side) {
        g.mode = 'slide';
        g.base = g.side === 'right' ? state.vol : state.bri;
        lightEdge(g.side);
      } else if (Math.abs(dx) >= Math.abs(dy) && g.flat) {
        g.mode = 'swipe';
        lightEdge(g.flat);
      } else {
        g.mode = 'none';
      }
    }
    if (g.mode === 'slide') {
      const fine = e.shiftKey;
      let v = g.base + (g.sy - p.y) * 1.25;
      v = fine ? Math.round(v * 100) / 100 : v;
      if (g.side === 'right') {
        const s = fine ? clamp(v, 0, 1) : Math.round(clamp(v, 0, 1) * 25) / 25;
        if (s !== state.vol) {
          if (s > state.vol) state.muted = false;
          setVol(s);
          showHud(state.muted ? 'mute' : 'volume', state.vol, fine ? 'Volume · fine' : 'Volume', state.muted);
        }
      } else {
        const s = fine ? clamp(v, 0, 1) : Math.round(clamp(v, 0, 1) * 25) / 25;
        if (s !== state.bri) {
          setBri(s);
          showHud('brightness', state.bri, fine ? 'Brightness · fine' : 'Brightness');
        }
      }
    } else if (g.mode === 'swipe' && Math.abs(dx) > 0.12) {
      g.mode = 'done';
      swipe(g.flat, dx > 0 ? 1 : -1);
    }
  });

  function endPad() {
    if (!g) return;
    point.down = false;
    lightEdge(null);
    const quick = performance.now() - g.t0 < 320 && g.travel < 0.03;
    if (g.mode === 'pending' && quick && g.corner) {
      const now = performance.now();
      if (lastTap && lastTap.c === g.corner && now - lastTap.t < 450) {
        lastTap = null;
        flashCorner(g.corner);
        CORNER_ACT[g.corner]();
      } else {
        lastTap = { c: g.corner, t: now };
      }
    }
    g = null;
  }
  bigpad.addEventListener('pointerup', endPad);
  bigpad.addEventListener('pointercancel', endPad);

  /* ================================================================ big pad: demo */

  // A ghost finger plays through each gesture until someone touches the pad.
  const DEMO = [
    { dur: 2600, edge: 'right' },
    { dur: 2600, edge: 'left' },
    { dur: 2200, edge: 'bottom' },
    { dur: 2200, edge: 'tr' },
  ];
  const DEMO_TOTAL = DEMO.reduce((s, d) => s + d.dur, 0);
  let demoOn = !reduce;
  let demoT0 = 0;
  let demoPhase = -1;
  let demoFired = 0;

  function stopDemo() {
    if (!demoOn) return;
    demoOn = false;
    finger.classList.remove('on', 'up');
    lightEdge(null);
    point.down = false;
  }

  function demoAt(ms) {
    let t = ms % DEMO_TOTAL;
    let i = 0;
    while (t >= DEMO[i].dur) t -= DEMO[i++].dur;
    const ph = DEMO[i];
    if (i !== demoPhase) {
      demoPhase = i;
      demoFired = 0;
      if (ph.edge === 'right') setVol(0.3);
      if (ph.edge === 'left') setBri(0.35);
    }
    const down = t > 220 && t < 1950;
    let x = 0.5, y = 0.5;
    if (ph.edge === 'right' || ph.edge === 'left') {
      const k = ease(clamp((t - 300) / 1500, 0, 1));
      x = ph.edge === 'right' ? 0.972 : 0.028;
      y = 0.76 - 0.46 * k;
      if (down) {
        lightEdge(ph.edge);
        slideTo(ph.edge, (ph.edge === 'right' ? 0.3 : 0.35) + k * 0.5);
      }
    } else if (ph.edge === 'bottom') {
      const k = ease(clamp((t - 300) / 1000, 0, 1));
      x = 0.36 + 0.3 * k;
      y = 0.962;
      if (down) lightEdge('bottom');
      if (!demoFired && k > 0.6) {
        demoFired = 1;
        swipe('bottom', 1);
      }
    } else {
      x = 0.962;
      y = 0.06;
      const tap = (a) => t > a && t < a + 130;
      const pressed = tap(600) || tap(880);
      finger.classList.toggle('up', !pressed);
      if (pressed) padCorners.tr.classList.add('act');
      if (demoFired === 0 && t > 900) {
        demoFired = 1;
        CORNER_ACT.tr();
        setTimeout(() => padCorners.tr.classList.remove('act'), 380);
      }
      if (demoFired === 1 && t > 1800) {
        demoFired = 2;
        if (state.muted) {
          state.muted = false;
          setVol(state.vol);
        }
      }
    }
    if (!down && ph.edge !== 'tr') lightEdge(null);
    finger.style.left = x * 100 + '%';
    finger.style.top = y * 100 + '%';
    const visible = ph.edge === 'tr' ? t > 200 && t < 1500 : t > 120 && t < 2150;
    finger.classList.toggle('on', visible);
    if (ph.edge !== 'tr') finger.classList.toggle('up', !down);
    Object.assign(point, { x, y, down: down && ph.edge !== 'tr' });
  }

  // Trail
  const trail = $('trail');
  const tctx = trail.getContext('2d');
  function sizeTrail() {
    const dpr = devicePixelRatio || 1;
    trail.width = Math.round(bigpad.offsetWidth * dpr);
    trail.height = Math.round(bigpad.offsetHeight * dpr);
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(sizeTrail).observe(bigpad);
  function drawTrail() {
    const w = bigpad.offsetWidth, h = bigpad.offsetHeight;
    tctx.globalCompositeOperation = 'destination-out';
    tctx.fillStyle = 'rgba(0,0,0,0.12)';
    tctx.fillRect(0, 0, w, h);
    if (!point.down) return;
    tctx.globalCompositeOperation = 'lighter';
    const x = point.x * w, y = point.y * h;
    const gr = tctx.createRadialGradient(x, y, 0, x, y, 40);
    gr.addColorStop(0, 'rgba(255,150,90,0.55)');
    gr.addColorStop(0.5, 'rgba(255,106,43,0.18)');
    gr.addColorStop(1, 'rgba(255,106,43,0)');
    tctx.fillStyle = gr;
    tctx.beginPath();
    tctx.arc(x, y, 40, 0, Math.PI * 2);
    tctx.fill();
  }

  /* ================================================================ tour laptop */

  $('keys').innerHTML = '<i></i>'.repeat(56) + '<i></i><i></i><i></i><i></i><i class="w6"></i><i></i><i></i><i></i><i></i>';
  const tour = $('edges');
  const rig = $('rig');
  const stageEl = $('stage');
  const tip = $('tip');
  const lapPad = $('lapPad');
  const screen = $('screen');
  const miniHud = $('miniHud');
  const player = $('player');
  const lapRails = Object.fromEntries(['left', 'right', 'top', 'bottom'].map((e) => [e, lapPad.querySelector('.r-' + e)]));
  const lapTr = lapPad.querySelector('.c-tr');
  const stepEls = [...document.querySelectorAll('.step')];
  const tabEls = [...document.querySelectorAll('#tabs button')];
  let step = -1;
  let stepT0 = 0;
  let lapLoop = -1;
  let lapFired = false;
  let lapSong = 0;
  let mhKey = '';

  function miniHudSet(kind, value, label, muted) {
    const key = kind + label + !!muted;
    if (key !== mhKey) {
      mhKey = key;
      $('mhIco').innerHTML = icon(kind);
      miniHud.classList.toggle('action', value == null);
      miniHud.classList.toggle('muted', !!muted);
      $('mhLabel').textContent = label;
    }
    if (value != null) {
      $('mhFill').style.width = value + '%';
      $('mhVal').textContent = Math.round(value);
    }
  }

  function setFinger(x, y, lift, show) {
    tip.style.setProperty('--fx', x);
    tip.style.setProperty('--fy', y);
    tip.style.setProperty('--fz', 2 + lift * 26 + 'px');
    tip.style.setProperty('--fg', ((1 - lift) * 0.95).toFixed(3));
    tip.style.setProperty('--fo', show);
  }

  function lapAt(s, ms) {
    const LOOP = 2900;
    const loop = Math.floor(ms / LOOP);
    const t = ms % LOOP;
    if (loop !== lapLoop) {
      lapLoop = loop;
      lapFired = false;
    }
    const land = clamp(t / 300, 0, 1);
    const lift = clamp((t - 2100) / 300, 0, 1);
    const height = 1 - ease(land) + ease(lift);
    const show = t < 2400 ? 1 : 0;
    const down = t > 250 && t < 2150;
    Object.values(lapRails).forEach((r) => r.classList.remove('act'));
    lapTr.classList.remove('act');

    if (s === 0 || s === 1) {
      const k = ease(clamp((t - 300) / 1600, 0, 1));
      const edge = s === 0 ? 'right' : 'left';
      setFinger(s === 0 ? 0.955 : 0.045, 0.8 - 0.58 * k, height, show);
      if (down) lapRails[edge].classList.add('act');
      if (s === 0) {
        miniHudSet('volume', Math.round((28 + 52 * k) / 4) * 4, 'Volume');
        screen.style.setProperty('--bri', 0.85);
      } else {
        const v = Math.round((36 + 60 * k) / 4) * 4;
        screen.style.setProperty('--bri', (0.3 + 0.7 * (v / 100)).toFixed(3));
        miniHudSet('brightness', v, 'Brightness');
      }
      miniHud.classList.toggle('show', t > 350 && t < 2700);
    } else if (s === 2) {
      const k = ease(clamp((t - 300) / 1100, 0, 1));
      setFinger(0.3 + 0.42 * k, 0.94, height, show);
      if (down) lapRails.bottom.classList.add('act');
      if (!lapFired && k > 0.55) {
        lapFired = true;
        player.classList.add('swap');
        setTimeout(() => {
          lapSong = (lapSong + 1) % SONGS.length;
          $('track').textContent = SONGS[lapSong];
          player.classList.remove('swap');
        }, 200);
      }
      if (lapFired) miniHudSet('next', null, 'Next track');
      miniHud.classList.toggle('show', lapFired && t < 2600);
    } else {
      const tap = (a) => clamp(1 - Math.abs(t - a) / 140, 0, 1);
      const press = Math.max(tap(700), tap(1050));
      const lifted = t < 300 ? 1 - ease(land) * 0.6 : t > 1400 ? 0.4 + ease(clamp((t - 1400) / 400, 0, 1)) * 0.6 : 0.45 - press * 0.45;
      setFinger(0.94, 0.09, lifted, t < 1900 ? 1 : 0);
      if (press > 0.5) lapTr.classList.add('act');
      if (!lapFired && t > 1100) lapFired = true;
      if (lapFired) miniHudSet('mute', 80, 'Muted', true);
      miniHud.classList.toggle('show', lapFired && t < 2600);
    }
  }

  function sizeRig() {
    const w = stageEl.clientWidth, h = stageEl.clientHeight;
    rig.style.setProperty('--sc', clamp(Math.min(w / 700, h / 640), 0.42, 1.1).toFixed(3));
  }
  new ResizeObserver(sizeRig).observe(stageEl);

  const tourSpan = () => tour.offsetHeight - innerHeight;
  tabEls.forEach((b, i) => b.addEventListener('click', () => {
    scrollTo({ top: tour.offsetTop + ((i + 0.5) / 4) * tourSpan(), behavior: reduce ? 'auto' : 'smooth' });
  }));

  function tourUpdate(now) {
    const r = tour.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const p = clamp(-r.top / tourSpan(), 0, 0.9999);
    const s = Math.floor(p * 4);
    const local = p * 4 - s;
    if (s !== step) {
      step = s;
      stepT0 = now;
      lapLoop = -1;
      stepEls.forEach((el, i) => {
        el.classList.toggle('on', i === s);
        el.classList.toggle('out', i < s);
      });
      tabEls.forEach((b, i) => {
        b.classList.toggle('on', i === s);
        b.classList.toggle('done', i < s);
      });
      if (reduce) lapAt(s, 1500);
    }
    tabEls[s].querySelector('b').style.width = local * 100 + '%';
    tabEls.forEach((b, i) => { if (i !== s) b.querySelector('b').style.width = i < s ? '100%' : '0%'; });
    // The WebGL laptop (laptop3d.js) reads this; the CSS laptop is only a fallback.
    window.sillTour = { step: s, t0: stepT0, p, enter: clamp(1 - r.top / innerHeight, 0, 1) };
    if (stageEl.classList.contains('gl')) return;
    rig.style.setProperty('--ry', -32 + p * 22 + 'deg');
    rig.style.setProperty('--rx', -26 + Math.sin(p * Math.PI) * 6 + 'deg');
    if (!reduce) lapAt(s, now - stepT0);
  }

  /* ================================================================ bento */

  const bentoLog = $('bentoLog');
  function log(msg) {
    bentoLog.textContent = msg;
  }

  function vslider(el, get, set, name) {
    const fromY = (e) => {
      const r = el.getBoundingClientRect();
      return 1 - clamp((e.clientY - r.top) / r.height, 0, 1);
    };
    let dragging = false;
    el.addEventListener('pointerdown', (e) => {
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch {}
      set(Math.round(fromY(e) * 100) / 100);
      log(`${name}: ${Math.round(get() * 100)}%`);
    });
    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      set(Math.round(fromY(e) * 100) / 100);
      log(`${name}: ${Math.round(get() * 100)}%`);
    });
    const stop = () => { dragging = false; };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.04 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.04 : 0;
      if (!d) return;
      e.preventDefault();
      set(Math.round((get() + d) * 25) / 25);
      log(`${name}: ${Math.round(get() * 100)}%`);
    });
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
  }
  vslider(volSlider, () => state.vol, (v) => { if (v > state.vol) state.muted = false; setVol(v); }, 'Volume');
  vslider(briSlider, () => state.bri, setBri, 'Brightness');

  function deskUpdate() {
    [...$('deskDots').children].forEach((d, i) => d.classList.toggle('on', i === state.desk));
    $('deskVal').textContent = `${state.desk + 1} / 3`;
  }

  document.querySelectorAll('.swipe').forEach((sw) => {
    const knob = sw.querySelector('.knob');
    let sx = 0, dx = 0, on = false;
    knob.addEventListener('pointerdown', (e) => {
      on = true;
      sx = e.clientX;
      dx = 0;
      sw.classList.add('drag');
      try { knob.setPointerCapture(e.pointerId); } catch {}
    });
    knob.addEventListener('pointermove', (e) => {
      if (!on) return;
      const max = sw.clientWidth / 2 - 30;
      dx = clamp(e.clientX - sx, -max, max);
      knob.style.setProperty('--x', dx + 'px');
    });
    const release = () => {
      if (!on) return;
      on = false;
      sw.classList.remove('drag');
      knob.style.setProperty('--x', '0px');
      const max = sw.clientWidth / 2 - 30;
      if (Math.abs(dx) < max * 0.45) return;
      const dir = dx > 0 ? 1 : -1;
      if (sw.dataset.kind === 'track') {
        nextSong(dir);
        log(dir > 0 ? 'Next track.' : 'Previous track.');
      } else {
        const before = state.desk;
        state.desk = clamp(state.desk + dir, 0, 2);
        deskUpdate();
        log(state.desk === before ? 'No more desktops that way.' : `Desktop ${state.desk + 1}.`);
      }
    };
    knob.addEventListener('pointerup', release);
    knob.addEventListener('pointercancel', release);
    knob.tabIndex = 0;
    knob.setAttribute('role', 'button');
    knob.setAttribute('aria-label', sw.dataset.kind === 'track' ? 'Next track' : 'Next desktop');
    knob.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Enter') return;
      e.preventDefault();
      dx = (e.key === 'ArrowLeft' ? -1 : 1) * sw.clientWidth;
      on = true;
      release();
    });
  });

  const CORNER_TEXT = {
    tl: () => 'Show desktop.',
    tr: () => {
      state.muted = !state.muted;
      setVol(state.vol);
      return state.muted ? 'Muted.' : 'Sound back on.';
    },
    bl: () => 'Locked. (Not really.)',
    br: () => 'Play / Pause.',
  };
  document.querySelectorAll('.tile.corner').forEach((tile) => {
    tile.querySelector('.t-ico').innerHTML = icon(tile.querySelector('.t-ico').dataset.icon);
    tile.tabIndex = 0;
    tile.setAttribute('role', 'button');
    let last = 0;
    const fire = () => {
      tile.classList.remove('half');
      tile.classList.add('fire');
      log(CORNER_TEXT[tile.dataset.corner]());
      setTimeout(() => tile.classList.remove('fire'), 900);
    };
    tile.addEventListener('click', () => {
      const now = performance.now();
      if (now - last < 450) {
        last = 0;
        fire();
      } else {
        last = now;
        tile.classList.add('half');
        log('Once more, quickly.');
        setTimeout(() => tile.classList.remove('half'), 450);
      }
    });
    tile.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fire();
      }
    });
  });

  /* ================================================================ feel rows */

  const ROWS = [
    ['Fine control', 'Hold Shift while you slide and each step drops from 4% to 1%. Or turn on precise sliding and leave it on.', '<div class="v-ticks">' + '<i></i>'.repeat(14) + '</div>'],
    ['The pointer stays put', 'While your finger runs along an edge the cursor holds still, then carries on when you let go.', '<div class="v-cursor"><svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L9.6 19z"/></svg><i></i></div>'],
    ['Scrolling still scrolls', 'Two-finger scrolls, taps and clicks near an edge work as always. Only a one-finger slide that starts on the edge counts.', '<div class="v-two"><i></i><i></i></div>'],
    ['A start zone you choose', 'Keep side slides to the lower part of the pad, where your thumb rests, so the top stays free for pointing.', '<div class="v-zone"></div>'],
    ['A key, if you want one', 'Make the edges listen only while Ctrl or Alt is held. Handy if your palm rests on the pad as you type.', '<div class="v-key">Ctrl</div>'],
    ['Small and private', 'Written in Rust, with no account, no telemetry and no network access at all.', '<div class="v-size">4.6<small>MB</small></div>'],
  ];
  const rowsEl = $('rows');
  rowsEl.innerHTML = ROWS.map(([t, d, v], i) => `<li class="row"><span class="row-n">0${i + 1}</span><h3>${t}</h3><p>${d}</p><div class="viz" aria-hidden="true">${v}</div></li>`).join('');
  rowsEl.querySelectorAll('.v-ticks i').forEach((el, i) => { el.style.animationDelay = i * 0.12 + 's'; });
  const rowEls = [...rowsEl.children];
  rowEls[0].classList.add('on');
  const rowObserver = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) rowEls.forEach((r) => r.classList.toggle('on', r === en.target));
    });
  }, { rootMargin: '-42% 0px -42% 0px' });
  rowEls.forEach((r) => rowObserver.observe(r));

  /* ================================================================ app window */

  const win = $('win');
  new ResizeObserver(() => win.style.setProperty('--ws', (win.clientWidth / 960).toFixed(4))).observe(win);

  /* ================================================================ free sunrise */

  const freeMark = $('freeMark');
  function freeUpdate() {
    const r = freeMark.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) return;
    const p = clamp((innerHeight - r.top) / (innerHeight * 0.75), 0, 1);
    freeMark.style.setProperty('--rise', (1 - ease(p)).toFixed(3));
  }

  /* ================================================================ faq */

  const FAQ = [
    ['Will it work on my laptop?', 'Sill needs a Precision Touchpad, which most Windows laptops from the last several years have. If Windows lists three- and four-finger gestures under Settings › Bluetooth & devices › Touchpad, you have one. The app’s System tab also tells you.'],
    ['Will it get in the way of scrolling and clicking?', 'No. Only a one-finger slide that starts in the thin strip along an edge counts. Two-finger scrolling, taps and clicks behave as usual. You can make the strip thinner, keep side slides to the lower part of the pad, or require Ctrl or Alt.'],
    ['Does brightness work on an external monitor?', 'Laptop screens work out of the box. External monitors work when they support DDC/CI, which many do. It is often a switch in the monitor’s own menu.'],
    ['What does it collect?', 'Nothing. Sill makes no network requests and has no account. Its settings are one small file in your AppData folder.'],
    ['Why does Windows warn me when I open it?', 'Sill isn’t code-signed yet, so SmartScreen may say “Windows protected your PC” the first time. Choose More info, then Run anyway.'],
    ['What about the keyboard backlight?', 'Windows has no standard way for apps to control it, so Sill leaves it out rather than guess per laptop brand.'],
    ['Can I add my own actions?', 'Yes, with plugins. A plugin is one small JSON file that can press shortcuts and open apps, folders and links. Sill comes with three, for browsers, Windows tools and quick links, and the guide on GitHub shows how to make your own. No coding needed.'],
    ['How much does it cost?', 'Nothing. Sill is free and open source under the MIT License. If you want to support it, you can leave a tip or star it on GitHub.'],
  ];
  $('faqList').innerHTML = FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('');

  /* ================================================================ reveal */

  const revealEls = document.querySelectorAll('.tile, .feel-head, .app-copy, .app-stage, .free-copy, .faq-head, details, .rows');
  revealEls.forEach((el) => el.classList.add('reveal'));
  document.querySelectorAll('.tile').forEach((el, i) => { el.style.transitionDelay = (i % 3) * 0.08 + 's'; });
  const revealer = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) {
        en.target.classList.add('in');
        revealer.unobserve(en.target);
      }
    });
  }, { threshold: 0.12 });
  revealEls.forEach((el) => revealer.observe(el));

  /* ================================================================ main loop */

  const padstage = $('padstage');
  const padTilt = $('padTilt');
  function padTiltUpdate() {
    const r = padstage.getBoundingClientRect();
    const p = clamp(1 - r.top / (innerHeight * 0.85), 0, 1);
    const k = ease(p);
    padTilt.style.setProperty('--tx', (46 * (1 - k)).toFixed(2) + 'deg');
    padTilt.style.setProperty('--ts', (0.86 + 0.14 * k).toFixed(3));
    return r;
  }

  function frame(now) {
    const pr = padTiltUpdate();
    const padVisible = pr.top < innerHeight && pr.bottom > 0;
    if (!demoOn && !reduce && !g && now - lastUser > 7000 && padVisible) {
      demoOn = true;
      demoT0 = now;
      demoPhase = -1;
    }
    if (demoOn && padVisible) demoAt(now - demoT0);
    if (padVisible) drawTrail();
    tourUpdate(now);
    freeUpdate();
    requestAnimationFrame(frame);
  }
  if (reduce) {
    const still = () => {
      tourUpdate(0);
      freeMark.style.setProperty('--rise', '0');
    };
    addEventListener('scroll', still, { passive: true });
    still();
  } else {
    demoT0 = performance.now() + 900;
    requestAnimationFrame(frame);
  }
}
