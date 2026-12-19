// Sill settings window.
(() => {
  const TAURI = window.__TAURI__;

  // A stand-in backend so the page can be previewed in a plain browser.
  const mock = {
    state: {
      config: {
        enabled: true, left: 'brightness', right: 'volume', top: 'none', bottom: 'tracks',
        tl: 'none', tr: 'mute', bl: 'none', br: 'playpause', edgeWidth: 'normal', activeArea: 1,
        precise: false, holdPointer: true, requireKey: 'none', hud: true, hudPosition: 'bottom',
        accent: 'ember', autostart: false,
      },
      version: '0.2.2', brightness: true, touchpad: !new URLSearchParams(location.search).has('nopad'),
      plugins: [
        { id: 'browser', name: 'Browser', version: '1.0.0', author: 'S3DLAB INNOVATION', description: 'Zoom, go back and forward, and manage tabs in any browser.',
          actions: [
            { id: 'zoom', name: 'Zoom', icon: 'zoom', description: 'Slide up to zoom in, down to zoom out.', up: {}, down: {} },
            { id: 'history', name: 'Back & forward', icon: 'swap', description: 'Swipe left to go back a page, right to go forward.', forward: {}, back: {} },
            { id: 'reopen-tab', name: 'Reopen closed tab', icon: 'tabs', run: {} },
          ] },
        { id: 'windows-tools', name: 'Windows tools', version: '1.0.0', author: 'S3DLAB INNOVATION', description: 'Clipboard history, emoji, mic, window snapping and more.',
          actions: [
            { id: 'clipboard', name: 'Clipboard history', icon: 'clipboard', run: {} },
            { id: 'emoji', name: 'Emoji', icon: 'emoji', run: {} },
            { id: 'snap', name: 'Snap window', icon: 'desktops', description: 'Swipe to snap the window to the left or right half.', forward: {}, back: {} },
          ] },
      ],
    },
    invoke: async (cmd, args) =>
      cmd === 'get_state' ? structuredClone(mock.state)
        : cmd === 'set_config' ? (mock.state.config = args.config)
        : cmd === 'reload_plugins' ? structuredClone(mock.state.plugins)
        : cmd === 'open_link' ? window.open({ github: 'https://github.com/Threel1ne/sill', tip: 'https://ko-fi.com/thx33lines', plugins: 'https://github.com/Threel1ne/sill/tree/main/plugins#readme' }[args.which], '_blank')
        : null,
    listen: async () => {},
  };
  const invoke = TAURI ? TAURI.core.invoke : mock.invoke;
  const listen = TAURI ? TAURI.event.listen : mock.listen;

  // ------------------------------------------------------------ vocabulary

  const SIDE = [
    { id: 'volume', name: 'Volume', icon: 'volume', desc: 'Slide up for louder. Hold Shift for 1% steps.' },
    { id: 'brightness', name: 'Brightness', icon: 'brightness', desc: 'Slide up for a brighter screen.' },
    { id: 'none', name: 'Nothing', icon: 'none', desc: 'Leave this edge alone.' },
  ];
  const FLAT = [
    { id: 'tracks', name: 'Tracks', icon: 'tracks', desc: 'Swipe right for the next song, left to go back.' },
    { id: 'desktops', name: 'Desktops', icon: 'desktops', desc: 'Swipe between your virtual desktops.' },
    { id: 'tabs', name: 'Tabs', icon: 'tabs', desc: 'Flip through tabs in browsers and editors.' },
    { id: 'none', name: 'Nothing', icon: 'none', desc: 'Leave this edge alone.' },
  ];
  const CORNER = [
    { id: 'none', name: 'Nothing', icon: 'none' },
    { id: 'mute', name: 'Mute', icon: 'mute' },
    { id: 'playpause', name: 'Play / Pause', icon: 'playpause' },
    { id: 'next', name: 'Next track', icon: 'next' },
    { id: 'prev', name: 'Previous', icon: 'prev' },
    { id: 'desktop', name: 'Show desktop', icon: 'desktop' },
    { id: 'taskview', name: 'Task view', icon: 'taskview' },
    { id: 'snip', name: 'Snip', icon: 'snip' },
    { id: 'quick', name: 'Quick settings', icon: 'quick' },
    { id: 'notifications', name: 'Notifications', icon: 'notifications' },
    { id: 'search', name: 'Search', icon: 'search' },
    { id: 'explorer', name: 'Explorer', icon: 'explorer' },
    { id: 'lock', name: 'Lock', icon: 'lock' },
  ];
  const TARGETS = {
    left: { title: 'Left edge', verb: 'slide up & down', kind: 'side' },
    right: { title: 'Right edge', verb: 'slide up & down', kind: 'side' },
    top: { title: 'Top edge', verb: 'swipe sideways', kind: 'flat' },
    bottom: { title: 'Bottom edge', verb: 'swipe sideways', kind: 'flat' },
    tl: { title: 'Top-left', verb: 'double-tap', kind: 'corner' },
    tr: { title: 'Top-right', verb: 'double-tap', kind: 'corner' },
    bl: { title: 'Bottom-left', verb: 'double-tap', kind: 'corner' },
    br: { title: 'Bottom-right', verb: 'double-tap', kind: 'corner' },
  };
  const ACCENTS = [
    { id: 'ember', name: 'Ember', s1: '#ff7a3d', s2: '#ffc46b' },
    { id: 'tide', name: 'Tide', s1: '#2fb8ff', s2: '#8ef0d6' },
    { id: 'moss', name: 'Moss', s1: '#7fcf4f', s2: '#e1f56d' },
    { id: 'bloom', name: 'Bloom', s1: '#ff4f86', s2: '#ffb36b' },
    { id: 'frost', name: 'Frost', s1: '#b9c6d8', s2: '#ffffff' },
  ];

  // Plugin actions that fit each kind of target: slides on the sides, swipes on
  // the top and bottom, taps in the corners.
  function pluginOptions(kind) {
    const out = [];
    for (const p of S.plugins || []) {
      if (p.error) continue;
      for (const a of p.actions || []) {
        const fits = kind === 'side' ? a.up || a.down : kind === 'flat' ? a.forward || a.back : a.run;
        if (fits) out.push({ id: `plugin:${p.id}:${a.id}`, name: a.name, icon: a.icon || 'plugin', desc: a.description || `From ${p.name}`, from: p.name });
      }
    }
    return out;
  }
  const builtIn = (t) => (TARGETS[t].kind === 'side' ? SIDE : TARGETS[t].kind === 'flat' ? FLAT : CORNER);
  const listFor = (t) => [...builtIn(t), ...pluginOptions(TARGETS[t].kind)];
  const find = (t, id) =>
    listFor(t).find((o) => o.id === id) ||
    (id.startsWith('plugin:') ? { id, name: 'Missing plugin', icon: 'plugin' } : builtIn(t).find((o) => o.id === 'none'));
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ------------------------------------------------------------ state

  let S = null;
  let selected = 'right';
  let tab = 'gestures';
  const $ = (q) => document.querySelector(q);
  const $$ = (q) => [...document.querySelectorAll(q)];

  const save = () => {
    invoke('set_config', { config: S.config });
    paint();
  };

  // ------------------------------------------------------------ painting

  function paint() {
    const c = S.config;
    document.body.dataset.accent = c.accent;
    document.body.classList.toggle('paused', !c.enabled);
    $('.power-text').textContent = c.enabled ? 'On' : 'Paused';

    const pad = $('#pad');
    const [wx, wy] = { thin: [0.05, 0.07], normal: [0.07, 0.1], wide: [0.1, 0.14] }[c.edgeWidth] || [0.07, 0.1];
    pad.style.setProperty('--wx', wx);
    pad.style.setProperty('--wy', wy);
    pad.style.setProperty('--active', c.activeArea);

    for (const t of Object.keys(TARGETS)) {
      const on = c[t] !== 'none';
      $$(`[data-select="${t}"]`).forEach((el) => {
        el.classList.toggle('on', on);
        el.classList.toggle('sel', t === selected);
      });
      const chip = $(`.chip-${t}`);
      if (chip) {
        const o = find(t, c[t]);
        chip.innerHTML = on ? `${icon(o.icon)}${esc(o.name)}` : `${icon('none')}Unused`;
      }
    }
    paintTouchpad();
    renderView();
    accentCache = null;
  }

  /** Shows or hides the "No touchpad found" message on the pad. */
  function paintTouchpad() {
    const none = !S.touchpad;
    document.body.classList.toggle('nopad-mode', none);
    const box = $('#nopad');
    box.hidden = !none;
    if (none && !box.dataset.ready) {
      box.querySelector('.nopad-ic').innerHTML = icon('touchpad');
      box.dataset.ready = '1';
    }
  }

  function renderView() {
    const v = $('#view');
    v.innerHTML = { gestures: viewGestures, feel: viewFeel, look: viewLook, plugins: viewPlugins, system: viewSystem }[tab]();
    v.style.animation = 'none';
    void v.offsetWidth;
    v.style.animation = '';
    moveInk();
  }

  function viewGestures() {
    const t = TARGETS[selected];
    const cur = S.config[selected];
    const name = find(selected, cur).name;
    let body;
    const extra = pluginOptions(t.kind);
    const more = extra.length
      ? ''
      : `<button class="ghost-btn" data-tab="plugins">${icon('plugin')}Get more actions with plugins</button>`;
    if (t.kind === 'corner') {
      const tile = (o) =>
        `<button class="tile ${o.id === cur ? 'sel' : ''}" data-assign="${esc(o.id)}" title="${esc(o.from || '')}">${icon(o.icon)}<span>${esc(o.name)}</span></button>`;
      body = `<div class="grid">${CORNER.map(tile).join('')}</div>
      ${extra.length ? `<div class="eyebrow mono sub">From plugins</div><div class="grid">${extra.map(tile).join('')}</div>` : more}
      <div class="note">Double-tap inside the corner. A single tap still clicks as usual, so the first tap of a double-tap clicks too. Pick corners you don't usually click in.</div>`;
    } else {
      const opt = (o) => `<button class="opt ${o.id === cur ? 'sel' : ''}" data-assign="${esc(o.id)}">
          <span class="glyph">${icon(o.icon)}</span>
          <span><b>${esc(o.name)}</b><small>${esc(o.desc)}</small></span>
          <span class="dot"></span>
        </button>`;
      body = `<div class="opts">${builtIn(selected).map(opt).join('')}</div>
      ${extra.length ? `<div class="eyebrow mono sub">From plugins</div><div class="opts">${extra.map(opt).join('')}</div>` : more}`;
      if (t.kind === 'side') body += `<button class="ghost-btn" data-action="swap">${icon('swap')}Swap left and right</button>`;
    }
    return `<div class="eyebrow mono">${t.title} · ${t.verb}</div>
      <h2>${cur === 'none' ? 'Unused' : `<em>${esc(name)}</em>`}</h2>${body}`;
  }

  const seg = (key, opts) =>
    `<div class="seg">${opts.map(([v, label]) => `<button class="${S.config[key] === v ? 'sel' : ''}" data-set="${key}" data-value="${v}">${label}</button>`).join('')}</div>`;
  const toggle = (key, title, sub) =>
    `<div class="row"><span><b>${title}</b><small>${sub}</small></span><button class="switch ${S.config[key] ? 'on' : ''}" data-toggle="${key}" aria-pressed="${!!S.config[key]}"></button></div>`;

  function viewFeel() {
    const zones = [[1, 'Anywhere'], [0.75, 'Lower ¾'], [0.5, 'Lower ½'], [0.25, 'Lower ¼']];
    return `<div class="eyebrow mono">How it responds</div><h2>Feel</h2>
      <div class="group"><div class="eyebrow mono">Edge width</div>${seg('edgeWidth', [['thin', 'Thin'], ['normal', 'Normal'], ['wide', 'Wide']])}</div>
      <div class="group"><div class="eyebrow mono">Side slides start</div>
        <div class="zones">${zones.map(([f, l]) => `<button class="zone ${S.config.activeArea === f ? 'sel' : ''}" data-set="activeArea" data-value="${f}" data-num><span class="mini" style="--f:${f}"></span>${l}</button>`).join('')}</div>
      </div>
      <div class="group">
        ${toggle('precise', 'Precise sliding', 'Always move in 1% steps instead of 4%.')}
        ${toggle('holdPointer', 'Hold the pointer still', 'The cursor stays put while you slide.')}
      </div>
      <div class="group"><div class="eyebrow mono">Only slide while holding</div>${seg('requireKey', [['none', 'No key'], ['ctrl', 'Ctrl'], ['alt', 'Alt']])}</div>`;
  }

  function viewLook() {
    return `<div class="eyebrow mono">Colour & overlay</div><h2>Look</h2>
      <div class="group"><div class="eyebrow mono">Accent</div>
        <div class="swatches">${ACCENTS.map((a) => `<button class="swatch ${S.config.accent === a.id ? 'sel' : ''}" data-set="accent" data-value="${a.id}" style="--s1:${a.s1};--s2:${a.s2}"><span></span>${a.name}</button>`).join('')}</div>
      </div>
      <div class="group">${toggle('hud', 'Show the overlay', 'A small pill shows the level as you slide.')}</div>
      <div class="group"><div class="eyebrow mono">Overlay position</div>${seg('hudPosition', [['bottom', 'Bottom'], ['top', 'Top']])}
        <div class="btns">
          <button class="btn" data-preview="volume">${icon('volume')}Preview</button>
          <button class="btn" data-preview="brightness">${icon('brightness')}Preview</button>
          <button class="btn" data-preview="action">${icon('next')}Preview</button>
        </div>
      </div>`;
  }

  function viewPlugins() {
    const list = S.plugins || [];
    const kinds = (a) =>
      [a.up || a.down ? 'Slide' : '', a.forward || a.back ? 'Swipe' : '', a.run ? 'Corner' : ''].filter(Boolean).join(' · ');
    const cards = list.length
      ? list.map((p) => `<div class="plug ${p.error ? 'bad' : ''}">
          <div class="plug-head">
            <span class="glyph">${icon('plugin')}</span>
            <span><b>${esc(p.name)}</b><small class="mono">${p.error ? 'Could not load' : [p.version && `v${esc(p.version)}`, p.author && `by ${esc(p.author)}`].filter(Boolean).join(' · ')}</small></span>
            <span class="pill ${p.error ? '' : 'ok'}">${p.error ? 'Error' : `${p.actions.length} action${p.actions.length === 1 ? '' : 's'}`}</span>
          </div>
          ${p.error ? `<div class="plug-err mono">${esc(p.error)}</div>` : `<p>${esc(p.description)}</p>
          <div class="plug-acts">${p.actions.map((a) => `<span title="${esc(kinds(a))}">${icon(a.icon || 'plugin')}${esc(a.name)}</span>`).join('')}</div>`}
        </div>`).join('')
      : `<div class="note">No plugins yet. Open the plugins folder and add one.</div>`;
    return `<div class="eyebrow mono">Add-ons</div><h2>Plugins</h2>
      <div class="plugs">${cards}</div>
      <div class="btns">
        <button class="btn" data-action="plugins-folder">${icon('explorer')}Open folder</button>
        <button class="btn" data-action="plugins-reload">${icon('refresh')}Reload</button>
        <button class="btn" data-link="plugins">${icon('link')}Make one</button>
      </div>
      <div class="note">A plugin is a folder with a <span class="mono">plugin.json</span>. It can press shortcuts and open apps, folders and links. Its actions show up when you pick what an edge or corner does. Only add plugins you trust.</div>`;
  }

  function viewSystem() {
    const pill = (ok, yes, no) => `<span class="pill ${ok ? 'ok' : ''}">${ok ? yes : no}</span>`;
    return `<div class="eyebrow mono">Sill ${S.version}</div><h2>System</h2>
      <div class="group">
        ${toggle('autostart', 'Start with Windows', 'Sill starts quietly in the tray.')}
        ${toggle('enabled', 'Gestures on', 'Turn off to pause every edge and corner.')}
      </div>
      <div class="group"><div class="eyebrow mono">This PC</div>
        <div class="stat">Precision touchpad ${pill(S.touchpad, 'Found', 'Not found')}</div>
        <div class="stat">Screen brightness ${pill(S.brightness, 'Controllable', 'Unavailable')}</div>
        <div class="stat">Data <span class="mono">never leaves this PC</span></div>
      </div>
      <div class="note">Closing this window keeps Sill running in the tray. Open it again from the tray icon.</div>
      <div class="group support"><div class="eyebrow mono">Support Sill</div>
        <p>Sill is free and open source. If it saves you a reach for the keyboard, a tip or a star keeps it going.</p>
        <div class="btns">
          <button class="btn tip" data-link="tip">${icon('heart')}Leave a tip</button>
          <button class="btn" data-link="github">${icon('star')}Star on GitHub</button>
        </div>
      </div>
      <div class="btns"><button class="btn danger" data-action="quit">Quit Sill</button></div>
      <div class="note mono">© 2026 S3DLAB INNOVATION · MIT License</div>`;
  }

  function moveInk() {
    const btn = $(`.tabs [data-tab="${tab}"]`);
    $$('.tabs [data-tab]').forEach((b) => b.classList.toggle('on', b === btn));
    const ink = $('#tabInk');
    ink.style.left = `${btn.offsetLeft + 10}px`;
    ink.style.width = `${btn.offsetWidth - 20}px`;
  }

  // ------------------------------------------------------------ input

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-select],[data-assign],[data-set],[data-toggle],[data-tab],[data-action],[data-preview],[data-link]');
    if (!el) return;
    // Still waiting for the backend: only the window buttons work yet.
    if (!S && !['close', 'minimize', 'quit'].includes(el.dataset.action)) return;
    const d = el.dataset;
    if (d.select) {
      selected = d.select;
      tab = 'gestures';
      ghostStart = performance.now();
      paint();
    } else if (d.assign) {
      S.config[selected] = d.assign;
      save();
      flash(selected);
    } else if (d.set) {
      S.config[d.set] = d.num !== undefined ? Number(d.value) : d.value;
      save();
    } else if (d.toggle) {
      S.config[d.toggle] = !S.config[d.toggle];
      save();
    } else if (d.tab) {
      tab = d.tab;
      renderView();
    } else if (d.preview) {
      invoke('preview_hud', { kind: d.preview });
    } else if (d.action === 'swap') {
      [S.config.left, S.config.right] = [S.config.right, S.config.left];
      save();
    } else if (d.action === 'power') {
      S.config.enabled = !S.config.enabled;
      save();
    } else if (d.link) {
      invoke('open_link', { which: d.link });
    } else if (d.action === 'plugins-folder') {
      invoke('open_plugins_folder');
    } else if (d.action === 'plugins-reload') {
      invoke('reload_plugins').then((list) => {
        S.plugins = list || [];
        paint();
      });
    } else if (d.action === 'close') invoke('hide_main');
    else if (d.action === 'minimize') invoke('minimize_main');
    else if (d.action === 'quit') invoke('quit');
  });

  function flash(target) {
    $$(`.edge[data-select="${target}"], .corner[data-select="${target}"]`).forEach((el) => {
      el.classList.remove('fire');
      void el.offsetWidth;
      el.classList.add('fire');
    });
  }

  // ------------------------------------------------------------ live trackpad

  const canvas = $('#trail');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0;
  let touches = [];
  let lastTouch = -1e9;
  let everTouched = false;
  let ghostStart = performance.now();
  let accentCache = null;

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    W = r.width;
    H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function accent() {
    if (!accentCache) {
      const cs = getComputedStyle(document.body);
      accentCache = { rgb: cs.getPropertyValue('--rgb').trim(), a2: cs.getPropertyValue('--a2').trim() };
    }
    return accentCache;
  }

  // A soft demo finger that acts out the selected gesture until you touch the pad.
  function ghost(t) {
    const kind = TARGETS[selected].kind;
    const c = S.config;
    const period = 2600;
    const p = ((t - ghostStart) % period) / period;
    if (kind === 'side') {
      if (c[selected] === 'none' || p > 0.62) return [];
      const k = easeInOut(Math.min(1, p / 0.55));
      const x = selected === 'left' ? 0.035 : 0.965;
      const y0 = 0.86, y1 = Math.max(1 - c.activeArea + 0.08, 0.14);
      return [{ x, y: y0 + (y1 - y0) * k, ghost: true }];
    }
    if (kind === 'flat') {
      if (c[selected] === 'none' || p > 0.5) return [];
      const k = easeInOut(Math.min(1, p / 0.45));
      const y = selected === 'top' ? 0.05 : 0.95;
      return [{ x: 0.32 + 0.36 * k, y, ghost: true }];
    }
    if (c[selected] === 'none') return [];
    const pos = { tl: [0.05, 0.08], tr: [0.95, 0.08], bl: [0.05, 0.92], br: [0.95, 0.92] }[selected];
    const tapOn = (p > 0.1 && p < 0.16) || (p > 0.24 && p < 0.3);
    return tapOn ? [{ x: pos[0], y: pos[1], ghost: true }] : [];
  }

  const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

  function frame(t) {
    if (!W) size();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    const live = t - lastTouch < 2200;
    const pts = live ? touches : ghost(t);
    const { rgb } = accent();
    for (const p of pts) {
      const x = p.x * W, y = p.y * H;
      const alpha = p.ghost ? 0.35 : 0.9;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 26);
      g.addColorStop(0, `rgba(${rgb},${alpha})`);
      g.addColorStop(0.35, `rgba(${rgb},${alpha * 0.35})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,248,238,${p.ghost ? 0.4 : 0.95})`;
      ctx.beginPath();
      ctx.arc(x, y, p.ghost ? 3 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const hint = $('#hint');
    const msg = live
      ? `${touches.length || 'No'} finger${touches.length === 1 ? '' : 's'} on the pad`
      : !S.touchpad
        ? 'Waiting for a touchpad…'
        : everTouched
        ? 'Showing what this edge does'
        : 'Put a finger on your touchpad. Sill shows it here.';
    if (hint.dataset.msg !== msg) {
      hint.dataset.msg = msg;
      hint.innerHTML = live ? `<b>●</b> ${msg}` : msg;
    }
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------ boot

  // The window can finish loading before Sill's backend is ready to answer
  // (on a warm start the page wins the race), so the first get_state may fail.
  // Keep asking until it answers instead of leaving the panel empty.
  async function loadState() {
    for (let tries = 0; ; tries++) {
      try {
        const s = await invoke('get_state');
        if (s && s.config) return s;
      } catch (err) {
        if (tries === 0) console.warn('Sill: backend not ready yet, retrying', err);
      }
      await new Promise((r) => setTimeout(r, tries < 40 ? 100 : 1000));
    }
  }

  async function boot() {
    S = await loadState();
    paint();
    size();
    requestAnimationFrame(frame);
    window.addEventListener('resize', size);

    await listen('touch', (e) => {
      touches = e.payload;
      lastTouch = performance.now();
      everTouched = true;
    });
    await listen('gesture', (e) => flash(e.payload.target));
    // A touchpad was plugged in or removed.
    await listen('touchpad', (e) => {
      S.touchpad = e.payload;
      if (!S.touchpad) touches = [];
      paintTouchpad();
      if (tab === 'system') renderView();
    });
    await listen('config', (e) => {
      S.config = e.payload;
      paint();
    });
    setInterval(async () => {
      const s = await invoke('get_state').catch(() => null);
      if (s && (s.touchpad !== S.touchpad || s.brightness !== S.brightness)) {
        S.touchpad = s.touchpad;
        S.brightness = s.brightness;
        paintTouchpad();
        if (tab === 'system') renderView();
      }
    }, 4000);
  }

  boot();
})();
