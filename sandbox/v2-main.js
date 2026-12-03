// Sandbox copy of the scrolling version (brain map + About/Contact, "Read more" opens full pages).
// Independent of js/main.js, which drives the main page.
(() => {
  "use strict";

  const PROJECTS = window.PROJECTS || [];
  const canvas = document.getElementById("mind");
  const ctx = canvas.getContext("2d");
  const card = document.getElementById("card");
  const hero = canvas.parentElement;
  const titleEl = document.getElementById("brain-title");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Node colours per group: cool = analytical, warm = creative, violet = integrative.
  const SIDE_COLORS = {
    analytical: ["#39e6ff", "#2bffb0", "#3b7bff", "#7a5cff", "#e9f6ff"],
    creative: ["#ff4fd8", "#ffd23b", "#ff8a3b", "#ff5f7e", "#c38bff"],
    integrative: ["#b48cff", "#e9f6ff", "#8f9bff", "#d6a8ff"],
  };

  // Seeded RNG so the layout is the same on every visit.
  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Brain, top view, frontal lobe up (1000-unit box) ----------
  // The outline is only used to place stars; it is never drawn.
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
  const rightEdge = mirror(leftEdge);
  const HEMIS = [
    { path: toPath(leftEdge.concat(spline(MIDLINE, 6))), edge: leftEdge },
    { path: toPath(rightEdge.concat(mirror(spline(MIDLINE, 6)))), edge: rightEdge },
  ];
  const inside = (h, x, y) => ctx.isPointInPath(h.path, x, y);

  // Colour by position, like the reference: green/cyan front, blue middle,
  // gold/orange/red at the back, magenta near the midline.
  const STOPS = [[0, "#2bffb0"], [0.25, "#39e6ff"], [0.5, "#3b7bff"], [0.7, "#ffd23b"], [0.85, "#ff8a3b"], [1, "#ff4f7a"]];
  function colorAt(x, y, jitter) {
    const t = Math.min(1, Math.max(0, (y - BOX.y0) / (BOX.y1 - BOX.y0) + jitter));
    let i = 0; while (i < STOPS.length - 2 && t > STOPS[i + 1][0]) i++;
    const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1];
    let c = mix(ca, cb, (t - a) / (b - a));
    const mid = Math.max(0, 1 - Math.abs(x - 500) / 70);
    if (mid > 0 && y > 260 && y < 780) c = mix(c, "#ff4fd8", mid * 0.8);
    return c;
  }

  // Constellation stars: evenly spaced (minimum distance), slightly denser near the
  // edge so the shape emerges from the stars without an outline.
  const R = rng(7);
  const stars = [];
  const farEnough = (x, y, d) => stars.every(s => (s.x - x) ** 2 + (s.y - y) ** 2 > d * d);
  HEMIS.forEach((h, hi) => {
    h.edge.forEach(([x, y], i) => {
      if (i % 3) return;
      // pull rim stars inward by a random amount so the edge is ragged, not traced
      const dx = 500 - x, dy = 500 - y, L = Math.hypot(dx, dy), k = 4 + R() * 16;
      const sx = x + (dx / L) * k, sy = y + (dy / L) * k;
      if (inside(h, sx, sy) && farEnough(sx, sy, 16)) stars.push({ x: sx, y: sy, h: hi });
    });
    let tries = 0, n = 0;
    while (n < 240 && tries++ < 20000) {
      const x = BOX.x0 + R() * (BOX.x1 - BOX.x0), y = BOX.y0 + R() * (BOX.y1 - BOX.y0);
      if (inside(h, x, y) && farEnough(x, y, 22)) { stars.push({ x, y, h: hi }); n++; }
    }
  });
  stars.forEach(s => {
    s.c = "#ffffff"; // all white for now (colorAt() kept for later)
    s.a = 0.5 + R() * 0.5;
    s.r = 0.7 + R() * 1.3;
    if (R() < 0.06) { s.r = 2.4; s.a = 1; }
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

  // Fibre origins: the outermost star of a hemisphere roughly towards the target.
  const rim = [0, 1].map(hi => stars.filter(s => s.h === hi).map(s => {
    const dx = s.x - CENTER[0], dy = s.y - CENTER[1];
    return { s, ang: Math.atan2(dy, dx), d: Math.hypot(dx, dy) };
  }));
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  function originFor(hi, ang) {
    const score = o => o.d - Math.abs(angDiff(o.ang, ang)) * 400;
    return rim[hi].reduce((b, o) => (score(o) > score(b) ? o : b)).s;
  }

  // ---------- Layout (recomputed on resize) ----------
  let W, H, DPR, scale, cx, cy, bgLayer, brainLayer, waves = [], nodes = [], fibers = [];
  let bx0, bx1, by0, by1; // brain bounds on screen
  const TITLE_BAND = 110; // strip at the bottom of the landing reserved for the project title
  let titleY = 0;
  const toScreen = (u, v) => [cx + (u - CENTER[0]) * scale, cy + (v - CENTER[1]) * scale];

  function layout() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = hero.clientWidth; H = hero.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    const portrait = W < H;
    scale = Math.min((W * (portrait ? 0.48 : 0.24)) / 590, (H * (portrait ? 0.34 : 0.46)) / 766);
    cx = W / 2; cy = H * 0.43;
    titleY = H - TITLE_BAND + 18; // title sits below every node
    [bx0, by0] = toScreen(BOX.x0, BOX.y0); [bx1, by1] = toScreen(BOX.x1, BOX.y1);
    buildBackground();
    buildBrain();
    buildWaves();
    buildNetwork();
    titleEl.style.left = cx + "px";
    titleEl.style.top = titleY + "px";
    autoOrder = nodes.slice().sort((a, b) => angleFromTop(a) - angleFromTop(b));
  }
  // Clockwise angle from 12 o'clock, used to rotate through projects in a circle.
  const angleFromTop = nd => (Math.atan2(nd.bx - cx, -(nd.by - cy)) + Math.PI * 2) % (Math.PI * 2);

  function buildBackground() {
    bgLayer = document.createElement("canvas");
    bgLayer.width = W * DPR; bgLayer.height = H * DPR;
    const g = bgLayer.getContext("2d");
    g.scale(DPR, DPR);
    const r = rng(3);
    const dust = Array.from({ length: Math.round((W * H) / 9000) }, () => [r() * W, r() * H]);
    g.strokeStyle = "rgba(59,123,255,0.06)"; g.lineWidth = 0.5;
    dust.forEach((a, i) => dust.slice(i + 1).forEach(b => {
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 70) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    }));
    g.fillStyle = "rgba(90,140,255,0.3)";
    dust.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill(); });
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, 460 * scale);
    halo.addColorStop(0, "rgba(40,110,255,0.14)"); halo.addColorStop(1, "rgba(40,110,255,0)");
    g.fillStyle = halo; g.fillRect(0, 0, W, H);
  }

  // Static brain constellation, drawn once per resize.
  function buildBrain() {
    brainLayer = document.createElement("canvas");
    brainLayer.width = W * DPR; brainLayer.height = H * DPR;
    const g = brainLayer.getContext("2d");
    g.scale(DPR, DPR);
    stars.forEach(st => { [st.sx, st.sy] = toScreen(st.x, st.y); });
    g.lineWidth = 0.7;
    links.forEach(([i, j]) => {
      const p = stars[i], q = stars[j];
      g.strokeStyle = hexA(p.c, 0.2);
      g.beginPath(); g.moveTo(p.sx, p.sy); g.lineTo(q.sx, q.sy); g.stroke();
    });
    const starK = clamp(scale * 1.6, 0.7, 1.2);
    stars.forEach(st => {
      g.fillStyle = hexA(st.c, st.a);
      g.beginPath(); g.arc(st.sx, st.sy, st.r * starK, 0, 7); g.fill();
    });
  }

  // ---------- Sound -> brain waves ----------
  // A tight ribbon of sine waves enters from the left (sound). Behind the brain it
  // fans out into five bands of irregular rhythms (brain waves: gamma at the top,
  // delta at the bottom) that leave on the right.
  const BANDS = [
    { c: "#8a93ff", k: 0.105, w: 3.2, a: 7 },   // gamma: fast, small
    { c: "#5fd8ff", k: 0.07, w: 2.5, a: 9 },    // beta
    { c: "#6fe08a", k: 0.042, w: 1.9, a: 12 },  // alpha
    { c: "#ffc85a", k: 0.026, w: 1.4, a: 11 },  // theta
    { c: "#ff6f86", k: 0.015, w: 1.0, a: 9 },   // delta: slow
  ];
  const PER_BAND = 5;

  function buildWaves() {
    const hb = by1 - by0, wb = bx1 - bx0;
    const ribbonA = hb * 0.13, ribbonW = Math.max(16, hb * 0.1), bandGap = hb * 0.15;
    const xIn = bx0 + wb * 0.15, xOut = bx1 - wb * 0.15; // transformation zone
    waves = [];
    BANDS.forEach((band, b) => {
      for (let m = 0; m < PER_BAND; m++) {
        const j = b * PER_BAND + m, u = j / (BANDS.length * PER_BAND - 1) - 0.5;
        const main = m === 2;
        waves.push({ band, m, u, main, ribbonA, ribbonW, bandY: cy + (b - 2) * bandGap, xIn, xOut });
      }
    });
  }

  // Faint white, and only now and then: one pass every 9-16 s, lasting PASS seconds.
  const PASS = 6.5;
  let passStart = 2.5;
  function baseAlpha(wv, x) {
    // fade at the screen edges, dim behind the brain
    const aL = 0.11, aR = wv.main ? 0.2 : 0.05;
    const edge = clamp(x / 80, 0, 1) * clamp((W - x) / 80, 0, 1);
    const s = clamp((x - bx0) / (bx1 - bx0), 0, 1);
    const behind = Math.sin(Math.PI * s);
    return edge * ((x < (bx0 + bx1) / 2 ? aL : aR) * (1 - behind) + 0.03 * behind);
  }
  function passWindow(x, p) { // p: 0..1 progress of the pass
    const pos = -0.4 * W + 1.8 * W * p;
    return Math.exp(-(((x - pos) / (W * 0.3)) ** 2));
  }

  function waveY(wv, x, t) {
    // Sound side: one smooth sine, the lines twisting around each other as a ribbon.
    const ph = x * 0.022 - t * 1.4;
    const twist = 0.3 + 0.7 * Math.cos(x * 0.008 - t * 0.5); // slow twist, independent of the sine
    const yL = cy + Math.sin(ph + wv.u * 0.5) * wv.ribbonA + wv.u * wv.ribbonW * twist * 2;
    // Brain side: band-specific, slightly irregular rhythm (sum of incommensurate sines).
    const { k, w, a } = wv.band, o = wv.m * 0.18;
    const e = (Math.sin(k * x - w * t + o) + 0.45 * Math.sin(2.3 * k * x - 1.4 * w * t + 1.3 + o)
      + 0.25 * Math.sin(4.1 * k * x - 0.8 * w * t + 2 + o)) / 1.7;
    const yR = wv.bandY + (wv.m - 2) * 2.2 + e * a * (wv.main ? 1 : 0.85);
    const s = clamp((x - wv.xIn) / (wv.xOut - wv.xIn), 0, 1), blend = s * s * (3 - 2 * s);
    return yL + (yR - yL) * blend;
  }

  function buildNetwork() {
    const r = rng(11);
    const portrait = W < H;
    const rx = W * (portrait ? 0.42 : 0.44), ry = H * 0.44;
    const deg = d => (d * Math.PI) / 180;
    // Screen angles (y down: 90° = straight down).
    const RANGES = {
      analytical: [deg(250), deg(122)],  // top-left round to lower-left
      creative: [deg(-70), deg(58)],     // top-right round to lower-right
      integrative: [deg(70), deg(110)],  // below the brain (placed as a row, see below)
    };
    const clearOfBrain = (x, y) => x < bx0 - 40 || x > bx1 + 40 || y < by0 - 40 || y > by1 + 30;
    const minGap = Math.min(W, H) * 0.09;

    nodes = [];
    Object.keys(RANGES).forEach(side => {
      const list = PROJECTS.filter(p => p.side === side);
      const [A0, A1] = RANGES[side];
      const cols = SIDE_COLORS[side];
      list.forEach((p, i) => {
        if (side === "integrative") {
          // Spread evenly in a loose row below the brain, staggered in height.
          const spread = Math.min(W * 0.5, 560);
          const x = cx + ((i + 0.5) / list.length - 0.5) * spread + (r() - 0.5) * 20;
          const top = by1 + 45, bottom = H - TITLE_BAND - 25; // stay above the title band
          const y = top + (bottom - top) * (i % 2 ? 0.75 : 0.3) + (r() - 0.5) * 20;
          nodes.push({ p, side, bx: x, by: y, x, y, c: "#ffffff", ph: r() * 6.28 });
          return;
        }
        let best = null;
        for (let tries = 0; tries < 80; tries++) {
          const a = A0 + (A1 - A0) * ((i + 0.15 + r() * 0.7) / list.length);
          const k = 0.55 + r() * 0.45;
          const x = clamp(cx + Math.cos(a) * rx * k, 28, W - 28);
          const y = clamp(cy + Math.sin(a) * ry * k * (side === "integrative" ? 1.25 : 1), 84, H - TITLE_BAND - 25);
          if (!clearOfBrain(x, y)) continue;
          best = { x, y };
          if (nodes.every(n => Math.hypot(n.bx - x, n.by - y) > minGap)) break;
        }
        if (!best) best = { x: cx + Math.cos((A0 + A1) / 2) * rx, y: cy + Math.sin((A0 + A1) / 2) * ry };
        nodes.push({ p, side, bx: best.x, by: best.y, x: best.x, y: best.y, c: "#ffffff", ph: r() * 6.28 });
      });
    });

    // One fibre per project; integrative projects draw from both hemispheres.
    fibers = [];
    nodes.forEach(nd => {
      const ang = Math.atan2(nd.by - cy, nd.bx - cx);
      const his = nd.side === "integrative" ? [0, 1] : [nd.side === "analytical" ? 0 : 1];
      his.forEach(hi => {
        // Integrative fibres leave from the back of each hemisphere, fanned out so they don't bundle.
        // (from near the back of the midline, so each pair forms a converging "Y")
        const a = nd.side === "integrative" ? Math.PI / 2 + (hi ? -1 : 1) * 0.22 + (ang - Math.PI / 2) * 0.6 : ang;
        const st = originFor(hi, a);
        // Gentle static curve, bowed away from the brain's centre.
        const mx = (st.sx + nd.bx) / 2, my = (st.sy + nd.by) / 2;
        const dx = mx - cx, dy = my - cy, L = Math.hypot(dx, dy) || 1;
        const len = Math.hypot(nd.bx - st.sx, nd.by - st.sy);
        fibers.push({ ox: st.sx, oy: st.sy, qx: mx + (dx / L) * len * 0.12, qy: my + (dy / L) * len * 0.12, node: nd, c: nd.c });
      });
    });
  }

  // ---------- Drawing ----------
  let hovered = null;
  const t0 = performance.now();

  function frame(now) {
    if (scrollY > H) { requestAnimationFrame(frame); return; }
    const t = reduceMotion ? 2 : (now - t0) / 1000;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(bgLayer, 0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    // 1. The only animation: an occasional faint pass of sound waves turning into brain waves
    let pass = -1;
    if (!reduceMotion) {
      if (t > passStart + PASS) passStart = t + 9 + Math.random() * 7;
      if (t >= passStart) pass = (t - passStart) / PASS;
    }
    if (pass >= 0) waves.forEach(wv => {
      const grd = ctx.createLinearGradient(0, 0, W, 0);
      for (let i = 0; i <= 24; i++) {
        const x = (i / 24) * W;
        grd.addColorStop(i / 24, `rgba(255,255,255,${(baseAlpha(wv, x) * passWindow(x, pass)).toFixed(3)})`);
      }
      ctx.strokeStyle = grd;
      ctx.lineWidth = wv.main ? 1.2 : 0.8;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 3) {
        const y = waveY(wv, x, t);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    });

    // 2. Static brain
    ctx.drawImage(brainLayer, 0, 0, W, H);

    // 3. Static fibres
    fibers.forEach(f => {
      const hot = f.node === hovered;
      ctx.strokeStyle = hexA(f.c, hot ? 0.95 : 0.35);
      ctx.lineWidth = hot ? 1.6 : 0.8;
      ctx.beginPath(); ctx.moveTo(f.ox, f.oy); ctx.quadraticCurveTo(f.qx, f.qy, f.node.x, f.node.y); ctx.stroke();
    });

    // 4. Project nodes (static, except when pushed aside by the open circle)
    nodes.forEach(nd => {
      const tx = nd.tx ?? nd.bx, ty = nd.ty ?? nd.by;
      nd.x += (tx - nd.x) * (reduceMotion ? 1 : 0.16);
      nd.y += (ty - nd.y) * (reduceMotion ? 1 : 0.16);
      const hot = nd === hovered;
      const rr = hot ? 9 : 6;
      const grd = ctx.createRadialGradient(nd.x, nd.y, 0, nd.x, nd.y, rr * 3.2);
      grd.addColorStop(0, hexA(nd.c, hot ? 0.7 : 0.45)); grd.addColorStop(1, hexA(nd.c, 0));
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(nd.x, nd.y, rr * 3.2, 0, 7); ctx.fill();
      ctx.fillStyle = hexA(nd.c, 1); ctx.beginPath(); ctx.arc(nd.x, nd.y, rr * 0.55, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.beginPath(); ctx.arc(nd.x, nd.y, rr * 0.25, 0, 7); ctx.fill();
      if (hot) {
        ctx.strokeStyle = hexA(nd.c, 0.8); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(nd.x, nd.y, rr * 1.7, 0, 7); ctx.stroke();
      }
    });

    requestAnimationFrame(frame);
  }

  // ---------- Interaction ----------
  let hideTimer = null;

  function nodeAt(x, y) {
    const hitR = matchMedia("(pointer: coarse)").matches ? 26 : 16;
    let best = null, bd = hitR;
    nodes.forEach(nd => { const d = Math.hypot(nd.x - x, nd.y - y); if (d < bd) { bd = d; best = nd; } });
    return best;
  }

  // Title under the brain: cross-fades to the current project.
  let titleTimer = null;
  function setTitle(nd) {
    if (titleEl.dataset.id === nd.p.id) return;
    titleEl.dataset.id = nd.p.id;
    titleEl.classList.add("fading");
    clearTimeout(titleTimer);
    titleTimer = setTimeout(() => {
      document.getElementById("bt-tag").textContent = nd.p.tag;
      document.getElementById("bt-name").textContent = nd.p.title;
      titleEl.href = nd.p.page;
      titleEl.classList.remove("fading", "empty");
    }, 250);
  }

  function openCard(nd, fromUser = true) {
    clearTimeout(hideTimer);
    hovered = nd;
    mode = fromUser ? "user" : "auto";
    if (fromUser) clearTimeout(autoTimer);
    setTitle(nd);
    const p = nd.p;
    document.getElementById("card-title").textContent = p.title;
    document.getElementById("card-tag").textContent = p.tag;
    document.getElementById("card-tag").style.color = nd.c;
    document.getElementById("card-desc").textContent = p.description;
    document.getElementById("card-link").href = p.page;
    const img = document.getElementById("card-img");
    if (p.image) { img.className = "card-img"; img.style.backgroundImage = `url("${p.image}")`; img.textContent = ""; }
    else {
      img.className = "card-img placeholder"; img.style.backgroundImage = "";
      img.style.setProperty("--c1", hexA(nd.c, 0.35)); img.style.setProperty("--c2", "#06061a");
      img.textContent = "Project image";
    }
    card.style.borderColor = hexA(nd.c, 0.55);
    card.style.boxShadow = `0 0 50px ${hexA(nd.c, 0.25)}`;

    // The circle opens around the node, nudged away from the brain so it does not
    // cover it, and kept on screen. The node itself sits at the circle's centre.
    const Rc = Math.min(150, W * 0.42);
    const ecx = (bx0 + bx1) / 2, ecy = (by0 + by1) / 2, ea = (bx1 - bx0) / 2, eb = (by1 - by0) / 2;
    let dx = nd.bx - ecx, dy = nd.by - ecy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    let ccx = nd.bx, ccy = nd.by;
    for (let k = 0; k < Rc - 30; k += 4) {
      const px = ccx - dx * Rc, py = ccy - dy * Rc; // circle point nearest the brain
      if (((px - ecx) / ea) ** 2 + ((py - ecy) / eb) ** 2 > 1.1) break;
      ccx += dx * 4; ccy += dy * 4;
    }
    ccx = clamp(ccx, Rc + 8, W - Rc - 8);
    ccy = clamp(ccy, Rc + 60, H - Rc - 8);

    nodes.forEach(o => {
      if (o === nd) { o.tx = ccx; o.ty = ccy; return; }
      const ox = o.bx - ccx, oy = o.by - ccy, d = Math.hypot(ox, oy) || 1, need = Rc + 26;
      if (d < need) { o.tx = ccx + (ox / d) * need; o.ty = ccy + (oy / d) * need; }
      else { o.tx = o.bx; o.ty = o.by; }
    });

    card.style.width = card.style.height = Rc * 2 + "px";
    card.style.padding = `0 ${Math.round(Rc * 0.28)}px`;
    card.style.left = ccx - Rc + "px";
    card.style.top = ccy - Rc + "px";
    card.classList.add("open");
    card.setAttribute("aria-hidden", "false");

    // Hide the title while the circle sits on top of it.
    const tr = { x: cx, y: titleY + 20 };
    titleEl.classList.toggle("covered", Math.hypot(tr.x - ccx, tr.y - ccy) < Rc + 30);
  }

  function closeCard(delay = 220) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hovered = null;
      nodes.forEach(o => { o.tx = o.bx; o.ty = o.by; });
      card.classList.remove("open");
      card.setAttribute("aria-hidden", "true");
      titleEl.classList.remove("covered");
      if (mode === "user") scheduleAuto(RESUME);
      mode = null;
    }, delay);
  }

  // ---------- Spontaneous hovering ----------
  // While nobody is on a node, the map opens one project after another, going
  // round the brain clockwise. A real hover (or tap) takes over; the rotation
  // resumes a few seconds after the pointer leaves.
  const ROTATE = 15000, RESUME = 5000;
  let mode = null, autoTimer = null, autoOrder = [], autoIdx = -1;
  function scheduleAuto(delay) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(autoStep, delay);
  }
  function autoStep() {
    if (mode === "user") return;
    if (scrollY > H * 0.5 || document.hidden || !autoOrder.length) { scheduleAuto(2000); return; }
    autoIdx = (autoIdx + 1) % autoOrder.length;
    openCard(autoOrder[autoIdx], false);
    scheduleAuto(ROTATE);
  }

  canvas.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const nd = nodeAt(e.offsetX, e.offsetY);
    canvas.classList.toggle("pointer", !!nd);
    if (nd && (nd !== hovered || mode !== "user")) openCard(nd, true);
    else if (nd) clearTimeout(hideTimer);
    else if (hovered && mode === "user") closeCard();
  });
  canvas.addEventListener("pointerdown", e => {
    const nd = nodeAt(e.offsetX, e.offsetY);
    if (nd) { if (e.pointerType === "mouse" && nd === hovered) location.href = nd.p.page; else openCard(nd, true); }
    else if (mode === "user") closeCard(0);
  });
  card.addEventListener("pointerenter", e => {
    clearTimeout(hideTimer);
    // Reaching an auto-opened circle with the mouse holds it open like a real hover.
    if (e.pointerType === "mouse" && mode === "auto") { mode = "user"; clearTimeout(autoTimer); }
  });
  card.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && mode === "user") closeCard(); });
  addEventListener("keydown", e => { if (e.key === "Escape") closeCard(0); });

  // Header gets a backdrop once the page scrolls.
  const header = document.getElementById("site-header");
  addEventListener("scroll", () => header.classList.toggle("scrolled", scrollY > 40), { passive: true });

  // Accessible list mirrors the nodes (focus opens the card).
  const list = document.getElementById("project-list");
  PROJECTS.forEach(p => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = p.page; a.textContent = `${p.title} (${p.tag}): ${p.description}`;
    a.addEventListener("focus", () => { const nd = nodes.find(n => n.p === p); if (nd) openCard(nd); });
    a.addEventListener("blur", () => closeCard());
    li.appendChild(a); list.appendChild(li);
  });

  // ---------- Helpers ----------
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function mix(h1, h2, t) {
    const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
    const ch = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
    return "#" + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0");
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }

  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (hero.clientWidth === W && Math.abs(hero.clientHeight - H) < 120) return;
      const keep = hovered;
      layout();
      if (keep) openCard(nodes.find(n => n.p === keep.p) || nodes[0], mode === "user");
    }, 150);
  });
  layout();
  requestAnimationFrame(frame);
  scheduleAuto(1200);
})();
