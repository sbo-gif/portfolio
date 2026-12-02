(() => {
  "use strict";

  const PROJECTS = window.PROJECTS || [];
  const canvas = document.getElementById("mind");
  const ctx = canvas.getContext("2d");
  const card = document.getElementById("card");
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
    s.c = colorAt(s.x, s.y, (R() - 0.5) * 0.12);
    s.r = 0.7 + R() * 1.3;
    if (R() < 0.06) { s.r = 2.4; s.c = mix(s.c, "#ffffff", 0.7); }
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
  const toScreen = (u, v) => [cx + (u - CENTER[0]) * scale, cy + (v - CENTER[1]) * scale];

  function layout() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    const portrait = W < H;
    scale = Math.min((W * (portrait ? 0.48 : 0.24)) / 590, (H * (portrait ? 0.34 : 0.46)) / 766);
    cx = W / 2; cy = H * 0.46;
    [bx0, by0] = toScreen(BOX.x0, BOX.y0); [bx1, by1] = toScreen(BOX.x1, BOX.y1);
    buildBackground();
    buildBrain();
    buildWaves();
    buildNetwork();
  }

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
      g.strokeStyle = hexA(p.c, 0.4);
      g.beginPath(); g.moveTo(p.sx, p.sy); g.lineTo(q.sx, q.sy); g.stroke();
    });
    const starK = clamp(scale * 1.6, 0.7, 1.2);
    stars.forEach(st => {
      g.fillStyle = hexA(st.c, 0.95);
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
        // Alpha along x: fade in at the left edge, dim behind the brain, fade out at the right edge.
        const aL = 0.42, aR = main ? 0.8 : 0.14;
        const grd = ctx.createLinearGradient(0, 0, W, 0);
        const stop = (x, a) => grd.addColorStop(clamp(x / W, 0, 1), hexA(band.c, a));
        stop(0, 0); stop(Math.min(70, bx0 * 0.4), aL); stop(bx0, aL * 0.8);
        stop((bx0 + bx1) / 2, 0.12); stop(bx1, aR * 0.8); stop(W - Math.min(70, (W - bx1) * 0.4), aR); stop(W, 0);
        waves.push({ band, m, u, grd, main, ribbonA, ribbonW, bandY: cy + (b - 2) * bandGap, xIn, xOut });
      }
    });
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
          const top = by1 + 50, bottom = H - 40;
          const y = top + (bottom - top) * (i % 2 ? 0.75 : 0.3) + (r() - 0.5) * 20;
          nodes.push({ p, side, bx: x, by: y, x, y, c: cols[i % cols.length], ph: r() * 6.28 });
          return;
        }
        let best = null;
        for (let tries = 0; tries < 80; tries++) {
          const a = A0 + (A1 - A0) * ((i + 0.15 + r() * 0.7) / list.length);
          const k = 0.55 + r() * 0.45;
          const x = clamp(cx + Math.cos(a) * rx * k, 28, W - 28);
          const y = clamp(cy + Math.sin(a) * ry * k * (side === "integrative" ? 1.25 : 1), 84, H - 36);
          if (!clearOfBrain(x, y)) continue;
          best = { x, y };
          if (nodes.every(n => Math.hypot(n.bx - x, n.by - y) > minGap)) break;
        }
        if (!best) best = { x: cx + Math.cos((A0 + A1) / 2) * rx, y: cy + Math.sin((A0 + A1) / 2) * ry };
        nodes.push({ p, side, bx: best.x, by: best.y, x: best.x, y: best.y, c: cols[i % cols.length], ph: r() * 6.28 });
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
    const t = reduceMotion ? 2 : (now - t0) / 1000;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(bgLayer, 0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    // 1. The only animation: sound waves turning into brain waves
    waves.forEach(wv => {
      ctx.strokeStyle = wv.grd;
      ctx.lineWidth = wv.main ? 1.3 : 0.8;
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

    // 4. Static project nodes
    nodes.forEach(nd => {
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

  function openCard(nd) {
    clearTimeout(hideTimer);
    hovered = nd;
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
    card.style.borderColor = hexA(nd.c, 0.4);

    const cw = card.offsetWidth || 280, ch = card.offsetHeight || 320, gap = 22;
    let x = nd.x < W / 2 ? nd.x + gap : nd.x - cw - gap;
    let y = nd.y - ch / 2;
    if (nd.side === "integrative") { x = nd.x - cw / 2; y = nd.y - ch - gap; }
    if (W <= 600) { x = 16; y = nd.y < H / 2 ? nd.y + gap : nd.y - ch - gap; }
    card.style.left = clamp(x, 12, W - cw - 12) + "px";
    card.style.top = clamp(y, 64, H - ch - 12) + "px";
    card.classList.add("open");
    card.setAttribute("aria-hidden", "false");
  }

  function closeCard(delay = 220) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hovered = null;
      card.classList.remove("open");
      card.setAttribute("aria-hidden", "true");
    }, delay);
  }

  canvas.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const nd = nodeAt(e.clientX, e.clientY);
    canvas.classList.toggle("pointer", !!nd);
    if (nd && nd !== hovered) openCard(nd);
    else if (nd) clearTimeout(hideTimer);
    else if (hovered) closeCard();
  });
  canvas.addEventListener("pointerdown", e => {
    const nd = nodeAt(e.clientX, e.clientY);
    if (nd) { if (e.pointerType === "mouse" && nd === hovered) location.href = nd.p.page; else openCard(nd); }
    else closeCard(0);
  });
  card.addEventListener("pointerenter", () => clearTimeout(hideTimer));
  card.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") closeCard(); });
  addEventListener("keydown", e => { if (e.key === "Escape") closeCard(0); });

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
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { layout(); closeCard(0); }, 120); });
  layout();
  requestAnimationFrame(frame);
})();
