(() => {
  "use strict";

  // Main page: single-screen brain map. Hovering a project opens a large image beside
  // the brain and pushes nearby nodes aside; "Read more" swaps the brain for a
  // condensed project view on the same page. (Scrolling version: sandbox/v2-main.js.)

  const PROJECTS = window.PROJECTS || [];
  const $ = id => document.getElementById(id);
  const stage = $("stage"), canvas = $("mind"), ctx = canvas.getContext("2d");
  const focusEl = $("focus"), titleEl = $("brain-title"), detailEl = $("detail"), identity = $("identity");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WHITE = "#ffffff";

  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Brain, top view, frontal lobe up (1000-unit box) ----------
  const LEFT_EDGE = [
    [494, 182], [480, 142], [445, 126], [400, 130], [350, 150], [302, 190], [266, 246],
    [242, 312], [226, 388], [216, 468], [213, 548], [218, 624], [232, 694], [258, 756],
    [298, 810], [350, 848], [408, 870], [455, 874], [482, 862], [494, 836],
  ];
  const MIDLINE = [[494, 836], [491, 740], [495, 640], [491, 540], [495, 440], [491, 340], [495, 250], [494, 182]];
  const CENTER = [500, 500];
  const BOX = { x0: 205, x1: 795, y0: 118, y1: 884 };

  function spline(pts, steps) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  const mirror = pts => pts.map(([x, y]) => [1000 - x, y]);
  const toPath = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
  const leftEdge = spline(LEFT_EDGE, 10);
  const HEMIS = [
    { path: toPath(leftEdge.concat(spline(MIDLINE, 6))), edge: leftEdge },
    { path: toPath(mirror(leftEdge).concat(mirror(spline(MIDLINE, 6)))), edge: mirror(leftEdge) },
  ];
  const inside = (h, x, y) => ctx.isPointInPath(h.path, x, y);

  // Constellation stars (the outline is never drawn).
  const R0 = rng(7);
  const stars = [];
  const farEnough = (x, y, d) => stars.every(s => (s.x - x) ** 2 + (s.y - y) ** 2 > d * d);
  HEMIS.forEach((h, hi) => {
    h.edge.forEach(([x, y], i) => {
      if (i % 3) return;
      const dx = 500 - x, dy = 500 - y, L = Math.hypot(dx, dy), k = 4 + R0() * 16;
      const sx = x + (dx / L) * k, sy = y + (dy / L) * k;
      if (inside(h, sx, sy) && farEnough(sx, sy, 16)) stars.push({ x: sx, y: sy, h: hi });
    });
    let tries = 0, n = 0;
    while (n < 240 && tries++ < 20000) {
      const x = BOX.x0 + R0() * (BOX.x1 - BOX.x0), y = BOX.y0 + R0() * (BOX.y1 - BOX.y0);
      if (inside(h, x, y) && farEnough(x, y, 22)) { stars.push({ x, y, h: hi }); n++; }
    }
  });
  stars.forEach(s => {
    s.r = 0.7 + R0() * 1.3;
    s.a = 0.5 + R0() * 0.5;
    if (R0() < 0.06) { s.r = 2.4; s.a = 1; }
    s.fq = 9 + R0() * 14; s.ph = R0() * 6.28; // flicker rhythm
  });
  const links = [];
  stars.forEach((p, i) => {
    const near = [];
    stars.forEach((q, j) => {
      if (j <= i || q.h !== p.h) return;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < 52) near.push([d, j]);
    });
    near.sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([, j]) => links.push([i, j]));
  });
  const rim = [0, 1].map(hi => stars.filter(s => s.h === hi).map(s => {
    const dx = s.x - CENTER[0], dy = s.y - CENTER[1];
    return { s, ang: Math.atan2(dy, dx), d: Math.hypot(dx, dy) };
  }));
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  function originFor(hi, ang) {
    const score = o => o.d - Math.abs(angDiff(o.ang, ang)) * 400;
    return rim[hi].reduce((b, o) => (score(o) > score(b) ? o : b)).s;
  }

  // ---------- Layout ----------
  const TITLE_BAND = 100;
  let W, H, DPR, scale, cx, cy, leftPad, desk, bgLayer, brainLayer, titleY;
  let bx0, bx1, by0, by1;
  let nodes = [], fibers = [], autoOrder = [];
  const toScreen = (u, v) => [cx + (u - CENTER[0]) * scale, cy + (v - CENTER[1]) * scale];

  function layout() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    desk = W >= 900;
    leftPad = desk ? identity.getBoundingClientRect().right + 32 : 0;
    stage.style.setProperty("--left-pad", (desk ? leftPad : 0) + "px");
    const areaW = W - leftPad;
    scale = desk ? Math.min((areaW * 0.26) / 590, (H * 0.44) / 766) : Math.min((W * 0.42) / 590, (H * 0.27) / 766);
    // Mobile: the focus opens in a slot above or below the brain, which sits mid-screen.
    cx = leftPad + areaW / 2; cy = H * (desk ? 0.44 : 0.5);
    [bx0, by0] = toScreen(BOX.x0, BOX.y0); [bx1, by1] = toScreen(BOX.x1, BOX.y1);
    titleY = H - TITLE_BAND + 16;
    titleEl.style.left = cx + "px";
    titleEl.style.top = titleY + "px";
    stars.forEach(s => { [s.bx, s.by] = toScreen(s.x, s.y); });
    buildBackground();
    brainLayer = renderBrain(null);
    buildNetwork();
    buildWaves();
    autoOrder = nodes.slice().sort((a, b) => clockwise(a) - clockwise(b));
  }
  const clockwise = nd => (Math.atan2(nd.bx - cx, -(nd.by - cy)) + Math.PI * 2) % (Math.PI * 2);

  function buildBackground() {
    bgLayer = document.createElement("canvas");
    bgLayer.width = W * DPR; bgLayer.height = H * DPR;
    const g = bgLayer.getContext("2d");
    g.scale(DPR, DPR);
    const r = rng(3);
    const dust = Array.from({ length: Math.round((W * H) / 9000) }, () => [r() * W, r() * H]);
    g.strokeStyle = "rgba(120,140,200,0.06)"; g.lineWidth = 0.5;
    dust.forEach((a, i) => dust.slice(i + 1).forEach(b => {
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 70) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    }));
    g.fillStyle = "rgba(150,170,230,0.3)";
    dust.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill(); });
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, 460 * scale);
    halo.addColorStop(0, "rgba(40,90,200,0.12)"); halo.addColorStop(1, "rgba(40,90,200,0)");
    g.fillStyle = halo; g.fillRect(0, 0, W, H);
  }

  // Draws the static brain into a cached canvas.
  function renderBrain(_unused, target) {
    let g = target, out = null;
    if (!g) {
      out = document.createElement("canvas");
      out.width = W * DPR; out.height = H * DPR;
      g = out.getContext("2d"); g.scale(DPR, DPR);
    }
    const pos = stars.map(s => [s.bx, s.by]);
    g.lineWidth = 0.7;
    g.strokeStyle = "rgba(255,255,255,0.2)";
    g.beginPath();
    links.forEach(([i, j]) => { g.moveTo(...pos[i]); g.lineTo(...pos[j]); });
    g.stroke();
    const k = clamp(scale * 1.6, 0.7, 1.2);
    stars.forEach((s, i) => {
      g.fillStyle = `rgba(255,255,255,${s.a})`;
      g.beginPath(); g.arc(pos[i][0], pos[i][1], s.r * k, 0, 7); g.fill();
    });
    return out;
  }

  function buildNetwork() {
    const r = rng(11);
    const areaW = W - leftPad;
    const rx = areaW * (desk ? 0.42 : 0.44), ry = H * 0.4;
    const deg = d => (d * Math.PI) / 180;
    const RANGES = { analytical: [deg(250), deg(125)], creative: [deg(-70), deg(55)] };
    const clearOfBrain = (x, y) => x < bx0 - 40 || x > bx1 + 40 || y < by0 - 40 || y > by1 + 30;
    const minGap = Math.min(areaW, H) * 0.12;
    const yMax = H - TITLE_BAND - 24;

    nodes = [];
    ["analytical", "creative", "integrative"].forEach(side => {
      const list = PROJECTS.filter(p => p.side === side);
      list.forEach((p, i) => {
        let x, y;
        if (side === "integrative") {
          const spread = Math.min(areaW * 0.4, 420);
          x = cx + ((i + 0.5) / list.length - 0.5) * spread;
          y = by1 + (yMax - by1) * (i % 2 ? 0.7 : 0.45);
        } else {
          const [A0, A1] = RANGES[side];
          let best = null;
          for (let tries = 0; tries < 80; tries++) {
            const a = A0 + (A1 - A0) * ((i + 0.2 + r() * 0.6) / list.length);
            const k = 0.6 + r() * 0.4;
            const px = clamp(cx + Math.cos(a) * rx * k, leftPad + 30, W - 30);
            const py = clamp(cy + Math.sin(a) * ry * k, 40, yMax);
            if (!clearOfBrain(px, py)) continue;
            best = [px, py];
            if (nodes.every(n => Math.hypot(n.bx - px, n.by - py) > minGap)) break;
          }
          [x, y] = best || [cx + Math.cos((A0 + A1) / 2) * rx, cy + Math.sin((A0 + A1) / 2) * ry];
        }
        nodes.push({ p, side, bx: x, by: y, x, y });
      });
    });

    fibers = [];
    nodes.forEach(nd => {
      const ang = Math.atan2(nd.by - cy, nd.bx - cx);
      const his = nd.side === "integrative" ? [0, 1] : [nd.side === "analytical" ? 0 : 1];
      his.forEach(hi => {
        const a = nd.side === "integrative" ? Math.PI / 2 + (hi ? -1 : 1) * 0.22 + (ang - Math.PI / 2) * 0.6 : ang;
        const st = originFor(hi, a);
        const mx = (st.bx + nd.bx) / 2, my = (st.by + nd.by) / 2;
        const dx = mx - cx, dy = my - cy, L = Math.hypot(dx, dy) || 1;
        const len = Math.hypot(nd.bx - st.bx, nd.by - st.by);
        fibers.push({ st, node: nd, qx: mx + (dx / L) * len * 0.12, qy: my + (dy / L) * len * 0.12 });
      });
    });
  }

  // ---------- Sound -> brain waves (occasional, faint, white) ----------
  // A tight ribbon of sine waves enters from the left (sound). Behind the brain it
  // fans out into five bands of irregular rhythms (brain waves: gamma at the top,
  // delta at the bottom) that leave on the right. While the wave front crosses the
  // brain, the stars it touches flicker.
  const BANDS = [
    { k: 0.105, w: 3.2, a: 7 },   // gamma: fast, small
    { k: 0.07, w: 2.5, a: 9 },    // beta
    { k: 0.042, w: 1.9, a: 12 },  // alpha
    { k: 0.026, w: 1.4, a: 11 },  // theta
    { k: 0.015, w: 1.0, a: 9 },   // delta: slow
  ];
  const PER_BAND = 5, PASS = 6.5;
  let waves = [], passStart = 2.5;

  function buildWaves() {
    const hb = by1 - by0, wb = bx1 - bx0;
    const ribbonA = hb * 0.13, ribbonW = Math.max(16, hb * 0.1), bandGap = hb * 0.15;
    const xIn = bx0 + wb * 0.15, xOut = bx1 - wb * 0.15; // transformation zone
    waves = [];
    BANDS.forEach((band, b) => {
      for (let m = 0; m < PER_BAND; m++) {
        const j = b * PER_BAND + m, u = j / (BANDS.length * PER_BAND - 1) - 0.5;
        waves.push({ band, m, u, main: m === 2, ribbonA, ribbonW, bandY: cy + (b - 2) * bandGap, xIn, xOut });
      }
    });
  }
  function baseAlpha(wv, x) {
    const aL = 0.11, aR = wv.main ? 0.2 : 0.05;
    const edge = clamp((x - leftPad) / 80, 0, 1) * clamp((W - x) / 80, 0, 1);
    const s = clamp((x - bx0) / (bx1 - bx0), 0, 1), behind = Math.sin(Math.PI * s);
    return edge * ((x < (bx0 + bx1) / 2 ? aL : aR) * (1 - behind) + 0.03 * behind);
  }
  const frontX = p => leftPad - 0.4 * W + 1.8 * W * p; // centre of the travelling pass
  const passWindow = (x, p) => Math.exp(-(((x - frontX(p)) / (W * 0.3)) ** 2));
  function waveY(wv, x, t) {
    const ph = x * 0.022 - t * 1.4;
    const twist = 0.3 + 0.7 * Math.cos(x * 0.008 - t * 0.5);
    const yL = cy + Math.sin(ph + wv.u * 0.5) * wv.ribbonA + wv.u * wv.ribbonW * twist * 2;
    const { k, w, a } = wv.band, o = wv.m * 0.18;
    const e = (Math.sin(k * x - w * t + o) + 0.45 * Math.sin(2.3 * k * x - 1.4 * w * t + 1.3 + o)
      + 0.25 * Math.sin(4.1 * k * x - 0.8 * w * t + 2 + o)) / 1.7;
    const yR = wv.bandY + (wv.m - 2) * 2.2 + e * a * (wv.main ? 1 : 0.85);
    const sn = clamp((x - wv.xIn) / (wv.xOut - wv.xIn), 0, 1), blend = sn * sn * (3 - 2 * sn);
    return yL + (yR - yL) * blend;
  }
  function drawWaves(t, pass) {
    waves.forEach(wv => {
      const grd = ctx.createLinearGradient(0, 0, W, 0);
      for (let i = 0; i <= 24; i++) {
        const x = (i / 24) * W;
        grd.addColorStop(i / 24, `rgba(255,255,255,${(baseAlpha(wv, x) * passWindow(x, pass)).toFixed(3)})`);
      }
      ctx.strokeStyle = grd;
      ctx.lineWidth = wv.main ? 1.2 : 0.8;
      ctx.beginPath();
      for (let x = leftPad; x <= W; x += 3) {
        const y = waveY(wv, x, t);
        x === leftPad ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
  }
  // Stars near the wave front light up in short, irregular bursts.
  function drawFlicker(t, pass) {
    const fx = frontX(pass), band = Math.max(30, (bx1 - bx0) * 0.22);
    if (fx < bx0 - band * 2 || fx > bx1 + band * 2) return;
    const k = clamp(scale * 1.6, 0.7, 1.2);
    stars.forEach(s => {
      const g = Math.exp(-(((s.bx - fx) / band) ** 2));
      if (g < 0.05) return;
      const f = Math.max(0, Math.sin(t * s.fq + s.ph)) ** 6; // brief spikes
      const a = g * f;
      if (a < 0.03) return;
      const r = s.r * k * 4;
      const grd = ctx.createRadialGradient(s.bx, s.by, 0, s.bx, s.by, r);
      grd.addColorStop(0, `rgba(255,255,255,${(0.9 * a).toFixed(3)})`); grd.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.bx, s.by, r, 0, 7); ctx.fill();
    });
  }

  // ---------- Focus ----------
  // The spotlight never distorts the brain: it opens beside it, and only the project
  // nodes that would sit underneath are pushed just outside its edge.
  const focus = { x: 0, y: 0, tx: 0, ty: 0, R: 180, k: 0, target: 0 };

  // ---------- Drawing ----------
  let hovered = null, detailOpen = false;
  const t0 = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    if (detailOpen && !desk) return;
    const t = reduceMotion ? 2 : (now - t0) / 1000;

    const ease = reduceMotion ? 1 : 0.14;
    focus.k += (focus.target - focus.k) * ease;
    if (Math.abs(focus.target - focus.k) < 0.001) focus.k = focus.target;
    focus.x += (focus.tx - focus.x) * ease;
    focus.y += (focus.ty - focus.y) * ease;
    focusEl.style.transform = `translate(${focus.x - focus.R}px, ${focus.y - focus.R}px)`;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(bgLayer, 0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    // 1. Occasional pass of sound waves turning into brain waves
    let pass = -1;
    if (!reduceMotion) {
      if (t > passStart + PASS) passStart = t + 9 + Math.random() * 7;
      if (t >= passStart) pass = (t - passStart) / PASS;
    }
    if (pass >= 0) drawWaves(t, pass);

    // 2. Static brain, flickering where the wave goes through it
    ctx.drawImage(brainLayer, 0, 0, W, H);
    if (pass >= 0) drawFlicker(t, pass);

    // 3. Node positions: the focused node glides to the spotlight centre; nodes that
    //    would sit under the spotlight are pushed just outside it.
    const need = focus.R + 26;
    nodes.forEach(nd => {
      nd.tx = nd.bx; nd.ty = nd.by; nd.pushed = false;
      if (nd === hovered) { nd.tx = focus.x; nd.ty = focus.y; return; }
      if (focus.k < 0.001) return;
      const ox = nd.bx - focus.x, oy = nd.by - focus.y, d = Math.hypot(ox, oy) || 1;
      if (d < need) {
        nd.tx = nd.bx + (ox / d) * (need - d) * focus.k; nd.ty = nd.by + (oy / d) * (need - d) * focus.k;
        nd.pushed = true;
      }
    });
    // Pushed nodes must not pile up on each other: separate them along the spotlight's edge.
    for (let it = 0; it < 4; it++) nodes.forEach(a => {
      if (!a.pushed) return;
      nodes.forEach(b => {
        if (b === a || b === hovered) return;
        const dx = a.tx - b.tx, dy = a.ty - b.ty, d = Math.hypot(dx, dy), min = 40;
        if (d >= min) return;
        // slide around the spotlight (tangent), away from the other node
        let tx = -(a.ty - focus.y), ty = a.tx - focus.x; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const sgn = (dx * tx + dy * ty) >= 0 ? 1 : -1;
        a.tx += tx * sgn * (min - d) * focus.k; a.ty += ty * sgn * (min - d) * focus.k;
      });
    });
    nodes.forEach(nd => {
      if (nd !== hovered) { nd.tx = clamp(nd.tx, leftPad + 14, W - 14); nd.ty = clamp(nd.ty, 14, H - 14); }
      nd.x += (nd.tx - nd.x) * (reduceMotion ? 1 : 0.16);
      nd.y += (nd.ty - nd.y) * (reduceMotion ? 1 : 0.16);
    });

    // 4. Fibres (the focused one stops at the edge of the spotlight)
    const stopR = focus.R * 0.98;
    fibers.forEach(f => {
      const hot = f.node === hovered;
      const ox = f.st.bx, oy = f.st.by, ex = f.node.x, ey = f.node.y;
      ctx.strokeStyle = hot ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.3)";
      ctx.lineWidth = hot ? 1.4 : 0.8;
      ctx.beginPath(); ctx.moveTo(ox, oy);
      if (!hot) ctx.quadraticCurveTo(f.qx, f.qy, ex, ey);
      else for (let i = 1; i <= 28; i++) {
        const tt = i / 28, u = 1 - tt;
        const x = u * u * ox + 2 * u * tt * f.qx + tt * tt * ex, y = u * u * oy + 2 * u * tt * f.qy + tt * tt * ey;
        if (Math.hypot(x - focus.x, y - focus.y) < stopR) break;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    // 5. Project nodes (the focused one is hidden under its image)
    nodes.forEach(nd => {
      if (nd === hovered && focus.k > 0.5) return;
      const rr = 6;
      const grd = ctx.createRadialGradient(nd.x, nd.y, 0, nd.x, nd.y, rr * 3.2);
      grd.addColorStop(0, "rgba(255,255,255,0.4)"); grd.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(nd.x, nd.y, rr * 3.2, 0, 7); ctx.fill();
      ctx.fillStyle = WHITE; ctx.beginPath(); ctx.arc(nd.x, nd.y, rr * 0.5, 0, 7); ctx.fill();
    });
  }

  // ---------- Focus (hover) ----------
  let hideTimer = null, titleTimer = null;

  function setTitle(p) {
    if (titleEl.dataset.id === p.id) return;
    titleEl.dataset.id = p.id;
    titleEl.classList.add("fading");
    clearTimeout(titleTimer);
    titleTimer = setTimeout(() => {
      $("bt-tag").textContent = p.tag;
      $("bt-name").textContent = p.title;
      titleEl.classList.remove("fading", "empty");
    }, 250);
  }

  function focusSize() {
    const areaW = W - leftPad;
    return desk ? clamp(Math.min(H * 0.21, areaW * 0.18), 130, 190) : clamp(W * 0.34, 110, 140);
  }

  function openFocus(nd, fromUser = true) {
    clearTimeout(hideTimer);
    const first = !hovered && focus.k < 0.05;
    hovered = nd;
    mode = fromUser ? "user" : "auto";
    if (fromUser) clearTimeout(autoTimer);
    const p = nd.p;
    setTitle(p);

    $("focus-tag").textContent = p.tag;
    $("focus-title").textContent = p.title;
    $("focus-desc").textContent = p.description;
    const img = $("focus-img");
    img.classList.toggle("placeholder", !p.image);
    img.style.backgroundImage = p.image ? `url("${p.image}")` : "";

    // Size and place the spotlight: around the node, nudged outward, kept on screen.
    const R = focusSize();
    focus.R = R;
    const d = R * 2;
    focusEl.style.width = focusEl.style.height = d + "px";
    focusEl.style.padding = `0 ${Math.round(R * 0.22)}px`;
    img.style.width = img.style.height = Math.round(R * 1.08) + "px";
    // Start at the node and move away from the brain until the disc only grazes it.
    let dx = nd.bx - cx, dy = nd.by - cy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const ea = (bx1 - bx0) / 2, eb = (by1 - by0) / 2;
    let fx = nd.bx, fy = nd.by;
    const touchesBrain = (x, y) => {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, px = x + Math.cos(a) * R * 0.92, py = y + Math.sin(a) * R * 0.92;
        if (((px - cx) / ea) ** 4 + ((py - cy) / eb) ** 4 < 1.15) return true; // squarish brain outline
      }
      return false;
    };
    for (let step = 0; step < 150 && touchesBrain(fx, fy); step++) { fx += dx * 4; fy += dy * 4; }
    fx = clamp(fx, leftPad + R + 8, W - R - 8);
    fy = clamp(fy, R + 12, H - R - 12);
    // Mobile: a slot above the brain for upper projects, below it for lower ones,
    // so the highlighted line never crosses the brain.
    if (!desk) { fx = cx; fy = nd.by < cy ? R + 16 : H - R - 16; }
    focus.tx = fx; focus.ty = fy;
    if (first) { focus.x = fx; focus.y = fy; }
    focus.target = 1;
    focusEl.classList.add("open");
    titleEl.classList.toggle("covered", Math.hypot(cx - fx, titleY + 20 - fy) < R + 20);
  }

  function closeFocus(delay = 220) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hovered = null;
      focus.target = 0;
      focusEl.classList.remove("open");
      titleEl.classList.remove("covered");
      if (mode === "user") scheduleAuto(RESUME);
      mode = null;
    }, delay);
  }

  // ---------- Spontaneous focus every 15 s ----------
  const ROTATE = 15000, RESUME = 5000;
  let mode = null, autoTimer = null, autoIdx = -1;
  function scheduleAuto(delay) { clearTimeout(autoTimer); autoTimer = setTimeout(autoStep, delay); }
  function autoStep() {
    if (mode === "user" || detailOpen) return;
    if (document.hidden || (!desk && scrollY > H * 0.5)) { scheduleAuto(2000); return; }
    autoIdx = (autoIdx + 1) % autoOrder.length;
    openFocus(autoOrder[autoIdx], false);
    scheduleAuto(ROTATE);
  }

  // ---------- Pointer ----------
  function nodeAt(x, y) {
    const hitR = matchMedia("(pointer: coarse)").matches ? 26 : 16;
    let best = null, bd = hitR;
    nodes.forEach(nd => {
      if (nd === hovered) return;
      const d = Math.hypot(nd.x - x, nd.y - y); if (d < bd) { bd = d; best = nd; }
    });
    return best;
  }
  canvas.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || detailOpen) return;
    const nd = nodeAt(e.offsetX, e.offsetY);
    canvas.classList.toggle("pointer", !!nd);
    if (nd) openFocus(nd, true);
    else if (hovered && mode === "user") closeFocus();
  });
  canvas.addEventListener("pointerdown", e => {
    if (detailOpen) return;
    const nd = nodeAt(e.offsetX, e.offsetY);
    if (nd) openFocus(nd, true);
    else if (mode === "user") closeFocus(0);
  });
  focusEl.addEventListener("pointerenter", e => {
    clearTimeout(hideTimer);
    if (e.pointerType === "mouse" && mode === "auto") { mode = "user"; clearTimeout(autoTimer); }
  });
  focusEl.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && mode === "user" && !detailOpen) closeFocus(); });
  $("focus-more").addEventListener("click", () => hovered && go(hovered.p.id));
  titleEl.addEventListener("click", () => titleEl.dataset.id && go(titleEl.dataset.id));

  // ---------- In-page project view ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const go = id => { location.hash = "#/" + id; };

  function renderDetail(p) {
    const d = p.detail || {};
    const figs = d.figures && d.figures.length ? d.figures : (p.image ? [{ src: p.image, caption: "" }] : []);
    const idx = PROJECTS.indexOf(p) + 1;
    let i = 0;
    const R = () => `style="--i:${i++}"`;
    detailEl.innerHTML = `
      <div class="d-top reveal" ${R()}>
        <button class="d-back" type="button" data-act="back">← Back to the map</button>
        <div class="d-nav">
          <button type="button" data-act="prev" aria-label="Previous project">←</button>
          <span>${String(idx).padStart(2, "0")} / ${String(PROJECTS.length).padStart(2, "0")}</span>
          <button type="button" data-act="next" aria-label="Next project">→</button>
        </div>
      </div>
      <div class="d-body">
        <div class="d-media">
          <div class="d-main" id="d-main">${figs.length
            ? `<img id="d-img" src="${esc(figs[0].src)}" alt="${esc(figs[0].caption || p.title)}">`
            : `<div class="placeholder" id="d-img">Project image</div>`}</div>
          <p class="d-cap reveal" ${R()} id="d-cap">${figs[0] && figs[0].caption ? esc(figs[0].caption) : ""}</p>
          ${figs.length > 1 ? `<div class="d-thumbs reveal" ${R()}>${figs.map((f, n) =>
            `<button type="button" data-fig="${n}" aria-label="${esc(f.caption || "Figure " + (n + 1))}" aria-current="${n === 0}" style="background-image:url('${esc(f.src)}')"></button>`).join("")}</div>` : ""}
          ${d.figureCredit ? `<p class="d-cap reveal" ${R()}>${esc(d.figureCredit)}</p>` : ""}
        </div>
        <div class="d-text">
          <p class="d-tag reveal" ${R()}>${esc(p.tag)}</p>
          <h2 class="d-title reveal" ${R()} id="d-title">${esc(p.title)}</h2>
          ${d.subtitle ? `<p class="d-sub reveal" ${R()}>${esc(d.subtitle)}</p>` : ""}
          ${d.meta && d.meta.length ? `<dl class="d-meta reveal" ${R()}>${d.meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
          ${d.summary ? `<p class="d-summary reveal" ${R()}>${esc(d.summary)}</p>` : ""}
          ${d.highlights && d.highlights.length ? `<ul class="d-highlights reveal" ${R()}>${d.highlights.map(h => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
          ${d.links && d.links.length ? `<ul class="d-links reveal" ${R()}>${d.links.map(l =>
            `<li><span>${esc(l.type)}</span><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a></li>`).join("")}</ul>` : ""}
          ${p.page ? `<a class="d-full reveal" ${R()} href="${esc(p.page)}">Full write-up →</a>` : ""}
        </div>
      </div>`;
    detailEl.querySelectorAll("[data-fig]").forEach(b => b.addEventListener("click", () => {
      const f = figs[+b.dataset.fig];
      $("d-img").src = f.src; $("d-img").alt = f.caption || p.title;
      $("d-cap").textContent = f.caption || "";
      detailEl.querySelectorAll("[data-fig]").forEach(o => o.setAttribute("aria-current", o === b));
    }));
  }

  detailEl.addEventListener("click", e => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (!act) return;
    if (act === "back") { history.pushState(null, "", location.pathname + location.search); onRoute(); return; }
    const i = PROJECTS.findIndex(p => p.id === detailEl.dataset.id);
    const n = (i + (act === "next" ? 1 : -1) + PROJECTS.length) % PROJECTS.length;
    go(PROJECTS[n].id);
  });

  // The focus image flies to its place in the project view (FLIP).
  function flyImage(fromEl, toEl) {
    if (reduceMotion || !fromEl || !toEl || !fromEl.style.backgroundImage) return;
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const ghost = document.createElement("div");
    ghost.className = "flip-ghost";
    ghost.style.backgroundImage = fromEl.style.backgroundImage;
    Object.assign(ghost.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
    document.body.appendChild(ghost);
    toEl.style.opacity = "0";
    const anim = ghost.animate([
      { transform: "none", borderRadius: "50%" },
      { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width}, ${b.height / a.height})`, borderRadius: "12px" },
    ], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
    anim.onfinish = () => {
      toEl.style.transition = "opacity .25s ease"; toEl.style.opacity = "1";
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }).onfinish = () => ghost.remove();
    };
  }

  function openDetail(p) {
    const wasOpen = detailOpen;
    const fromImg = !wasOpen && hovered && hovered.p === p ? $("focus-img") : null;
    detailOpen = true;
    clearTimeout(autoTimer); clearTimeout(hideTimer);
    detailEl.dataset.id = p.id;
    document.title = `${p.title} · Sarah Barreto Ornellas`;
    if (wasOpen) document.body.classList.remove("detail-open"); // restart the staggered entrance
    renderDetail(p);
    detailEl.setAttribute("aria-hidden", "false");
    void detailEl.offsetWidth;
    document.body.classList.add("detail-open");
    const target = $("d-img");
    if (fromImg && target && target.tagName === "IMG") {
      const run = () => flyImage(fromImg, target);
      target.complete ? run() : target.addEventListener("load", run, { once: true });
    }
    if (!desk) stage.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  }

  function closeDetail() {
    if (!detailOpen) return;
    const id = detailEl.dataset.id;
    detailOpen = false;
    document.body.classList.remove("detail-open");
    detailEl.setAttribute("aria-hidden", "true");
    document.title = "Sarah Barreto Ornellas · Portfolio";
    // Return to the map with the same project in focus.
    const nd = nodes.find(n => n.p.id === id);
    if (nd) { openFocus(nd, false); scheduleAuto(ROTATE); }
  }

  function onRoute() {
    const m = location.hash.match(/^#\/(.+)$/);
    const p = m && PROJECTS.find(x => x.id === decodeURIComponent(m[1]));
    if (p) openDetail(p); else closeDetail();
  }
  addEventListener("hashchange", onRoute);
  addEventListener("popstate", onRoute);
  addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (detailOpen) { history.pushState(null, "", location.pathname + location.search); onRoute(); }
    else if (mode === "user") closeFocus(0);
  });

  // Accessible list
  const list = $("project-list");
  PROJECTS.forEach(p => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = "#/" + p.id; a.textContent = `${p.title} (${p.tag}): ${p.description}`;
    a.addEventListener("focus", () => { const nd = nodes.find(n => n.p === p); if (nd && !detailOpen) openFocus(nd, true); });
    li.appendChild(a); list.appendChild(li);
  });

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (stage.clientWidth === W && Math.abs(stage.clientHeight - H) < 120) return;
      const keep = hovered;
      layout();
      if (keep) { hovered = null; focus.k = 0; openFocus(nodes.find(n => n.p === keep.p), mode === "user"); }
    }, 150);
  });

  layout();
  requestAnimationFrame(frame);
  onRoute();
  if (!detailOpen) scheduleAuto(1000);
})();
