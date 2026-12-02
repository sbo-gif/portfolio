(() => {
  "use strict";

  const PROJECTS = window.PROJECTS || [];
  const canvas = document.getElementById("mind");
  const ctx = canvas.getContext("2d");
  const card = document.getElementById("card");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const PALETTE = ["#39e6ff", "#2bffb0", "#7a5cff", "#ff4fd8", "#e9f6ff", "#3b7bff", "#ffd23b", "#ff8a3b"];
  // Node colours per hemisphere: cool for analytical, warm for creative.
  const SIDE_COLORS = {
    analytical: ["#39e6ff", "#2bffb0", "#3b7bff", "#7a5cff", "#e9f6ff"],
    creative: ["#ff4fd8", "#ffd23b", "#ff8a3b", "#ff5f7e", "#c38bff"],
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
  // Outer edge of the LEFT hemisphere, from the front of the midline round to the back.
  const LEFT_EDGE = [
    [494, 182], [480, 142], [445, 126], [400, 130], [350, 150], [302, 190], [266, 246],
    [242, 312], [226, 388], [216, 468], [213, 548], [218, 624], [232, 694], [258, 756],
    [298, 810], [350, 848], [408, 870], [455, 874], [482, 862], [494, 836],
  ];
  // Midline (longitudinal fissure) from back to front, slightly wavy.
  const MIDLINE = [[494, 836], [491, 740], [495, 640], [491, 540], [495, 440], [491, 340], [495, 250], [494, 182]];
  const CENTER = [500, 495];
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

  // Bumpy outer edge (gyri seen from above), tapering to nothing at the midline.
  const leftEdge = spline(LEFT_EDGE, 10).map(([x, y], i, a) => {
    const dx = x - 500, dy = y - 500, L = Math.hypot(dx, dy);
    const taper = Math.min(1, i / 12, (a.length - 1 - i) / 12);
    const b = (4.5 * Math.sin(i * 0.55) + 2.5 * Math.sin(i * 1.7 + 1)) * taper;
    return [x + (dx / L) * b, y + (dy / L) * b];
  });
  const leftPath = toPath(leftEdge.concat(spline(MIDLINE, 6)));
  const rightEdge = mirror(leftEdge);
  const rightPath = toPath(rightEdge.concat(mirror(spline(MIDLINE, 6))));
  const HEMIS = [
    { side: "analytical", path: leftPath, edge: leftEdge },
    { side: "creative", path: rightPath, edge: rightEdge },
  ];
  const inside = (h, x, y) => ctx.isPointInPath(h.path, x, y);

  // Colour by position, like the reference: green/cyan front, blue middle,
  // gold/orange/red at the back, magenta along the midline.
  const STOPS = [[0, "#2bffb0"], [0.25, "#39e6ff"], [0.5, "#3b7bff"], [0.7, "#ffd23b"], [0.85, "#ff8a3b"], [1, "#ff4f7a"]];
  function colorAt(x, y, jitter) {
    const t = Math.min(1, Math.max(0, (y - BOX.y0) / (BOX.y1 - BOX.y0) + jitter));
    let i = 0; while (i < STOPS.length - 2 && t > STOPS[i + 1][0]) i++;
    const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1];
    let c = mix(ca, cb, (t - a) / (b - a));
    const mid = Math.max(0, 1 - Math.abs(x - 500) / 70);
    if (mid > 0 && y > 260 && y < 780) c = mix(c, "#ff4fd8", mid * 0.85);
    return c;
  }

  const R = rng(7);
  const points = [];
  HEMIS.forEach((h, hi) => {
    let n = 0;
    while (n < 430) {
      const x = BOX.x0 + R() * (BOX.x1 - BOX.x0), y = BOX.y0 + R() * (BOX.y1 - BOX.y0);
      if (inside(h, x, y)) { points.push({ x, y, h: hi }); n++; }
    }
    h.edge.forEach(([x, y], i) => { if (i % 2 === 0) points.push({ x, y, h: hi, edge: true }); });
  });
  points.forEach(p => {
    p.c = colorAt(p.x, p.y, (R() - 0.5) * 0.12);
    p.r = p.edge ? 1.1 : 0.5 + R() * 1.4;
    if (R() < 0.04) { p.r = 2.6; p.c = "#ffffff"; } // a few bright hubs
  });

  const edges = [];
  points.forEach((p, i) => {
    const near = [];
    points.forEach((q, j) => {
      if (j <= i || q.h !== p.h) return;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < 44) near.push([d, j]);
    });
    near.sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([, j]) => edges.push([i, j]));
  });

  // Gyri: meandering folds, generated separately for each hemisphere.
  const folds = [];
  HEMIS.forEach((h, hi) => {
    for (let k = 0; k < 46; k++) {
      let x, y;
      do { x = BOX.x0 + R() * (BOX.x1 - BOX.x0); y = BOX.y0 + R() * (BOX.y1 - BOX.y0); } while (!inside(h, x, y));
      // Folds run mostly sideways (away from the midline), with a wandering heading.
      let head = (hi ? 0 : Math.PI) + (R() - 0.5) * 1.6, turn = (R() - 0.5) * 0.2;
      const pts = [[x, y]];
      const steps = 10 + ((R() * 18) | 0);
      for (let s2 = 0; s2 < steps; s2++) {
        turn += (R() - 0.5) * 0.22; turn = Math.max(-0.22, Math.min(0.22, turn));
        head += turn;
        x += Math.cos(head) * 8; y += Math.sin(head) * 8;
        pts.push([x, y]);
      }
      folds.push(pts);
    }
  });

  // Fibre origins on the outer edge of each hemisphere.
  const origins = HEMIS.map(h => h.edge.filter((_, i) => i > 2 && i < h.edge.length - 3).map(([x, y]) => {
    const dx = x - CENTER[0], dy = y - CENTER[1], L = Math.hypot(dx, dy);
    return { x, y, nx: dx / L, ny: dy / L, ang: Math.atan2(dy, dx) };
  }));
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const originFor = (hi, ang) => origins[hi].reduce((b, o) =>
    (Math.abs(angDiff(o.ang, ang)) < Math.abs(angDiff(b.ang, ang)) ? o : b));

  // ---------- Layout (recomputed on resize) ----------
  let W, H, DPR, dotK = 1, scale, cx, cy, brainLayer, nodes = [], fibers = [];
  const toScreen = (u, v) => [cx + (u - CENTER[0]) * scale, cy + (v - CENTER[1]) * scale];
  const labels = [...document.querySelectorAll(".hemi-label")];

  function layout() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    const portrait = W < H;
    scale = Math.min((W * (portrait ? 0.62 : 0.34)) / 576, (H * (portrait ? 0.42 : 0.62)) / 728);
    cx = W / 2; cy = H * (portrait ? 0.53 : 0.53);
    dotK = Math.min(1, scale / 0.9);
    buildBrainLayer();
    buildNetwork();
    // Hemisphere labels sit just above each half of the brain.
    const [, top] = toScreen(0, BOX.y0);
    labels.forEach((el, i) => {
      const [x] = toScreen(i ? 640 : 360, 0);
      el.style.left = x + "px";
      el.style.top = Math.max(64, top - 34) + "px";
    });
  }

  function buildBrainLayer() {
    brainLayer = document.createElement("canvas");
    brainLayer.width = W * DPR; brainLayer.height = H * DPR;
    const g = brainLayer.getContext("2d");
    g.scale(DPR, DPR);

    // Faint background plexus
    const r = rng(3);
    const dust = Array.from({ length: Math.round((W * H) / 9000) }, () => [r() * W, r() * H]);
    g.strokeStyle = "rgba(59,123,255,0.07)"; g.lineWidth = 0.5;
    dust.forEach((a, i) => dust.slice(i + 1).forEach(b => {
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 70) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    }));
    g.fillStyle = "rgba(90,140,255,0.35)";
    dust.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill(); });

    // Halo behind the brain
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, 420 * scale);
    halo.addColorStop(0, "rgba(40,110,255,0.22)"); halo.addColorStop(1, "rgba(40,110,255,0)");
    g.fillStyle = halo; g.fillRect(0, 0, W, H);

    g.save();
    g.translate(cx - CENTER[0] * scale, cy - CENTER[1] * scale);
    g.scale(scale, scale);
    g.globalCompositeOperation = "lighter";
    const px = 1 / scale; // one screen pixel in brain units

    HEMIS.forEach(h => {
      g.save(); g.clip(h.path);
      // Soft colour fill
      for (let y = BOX.y0; y < BOX.y1; y += 40) for (let x = BOX.x0; x < BOX.x1; x += 40) {
        const c = colorAt(x + 20, y + 20, 0);
        const grd = g.createRadialGradient(x + 20, y + 20, 0, x + 20, y + 20, 55);
        grd.addColorStop(0, hexA(c, 0.07)); grd.addColorStop(1, hexA(c, 0));
        g.fillStyle = grd; g.fillRect(x - 35, y - 35, 110, 110);
      }
      // Folds
      g.lineWidth = 1.4 * px; g.lineCap = "round"; g.lineJoin = "round";
      folds.forEach(f => {
        g.strokeStyle = hexA(colorAt(f[0][0], f[0][1], 0), 0.3);
        g.beginPath(); g.moveTo(...f[0]);
        for (let i = 1; i < f.length - 1; i++) {
          const mx = (f[i][0] + f[i + 1][0]) / 2, my = (f[i][1] + f[i + 1][1]) / 2;
          g.quadraticCurveTo(f[i][0], f[i][1], mx, my);
        }
        g.stroke();
      });
      g.restore();
    });

    // Mesh
    g.lineWidth = 0.65 * px;
    edges.forEach(([i, j]) => {
      const p = points[i], q = points[j];
      g.strokeStyle = hexA(p.c, 0.34);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    });
    // Outlines
    g.lineWidth = 1.4 * px;
    HEMIS.forEach(h => { g.strokeStyle = "rgba(120,220,255,0.45)"; g.stroke(h.path); });
    // Points
    points.forEach(p => {
      g.fillStyle = hexA(p.c, 0.9);
      g.beginPath(); g.arc(p.x, p.y, p.r * dotK * px * 1.1, 0, 7); g.fill();
    });
    g.restore();
  }

  function buildNetwork() {
    const r = rng(11);
    const rx = W * 0.44, ry = H * (W < H ? 0.46 : 0.42);
    const portrait = W < H;
    // Angle ranges (screen coords, y down): left group wraps the left side, right group the right.
    // Small gaps at the top and bottom keep the two groups visibly apart.
    const RANGES = {
      analytical: [Math.PI * (portrait ? 1.42 : 1.36), Math.PI * (portrait ? 0.58 : 0.64)], // top-left -> bottom-left
      creative: [-Math.PI * (portrait ? 0.42 : 0.36), Math.PI * (portrait ? 0.42 : 0.36)],  // top-right -> bottom-right
    };

    nodes = [];
    ["analytical", "creative"].forEach((side, hi) => {
      const list = PROJECTS.filter(p => p.side === side);
      const [A0, A1] = RANGES[side];
      const cols = SIDE_COLORS[side];
      list.forEach((p, i) => {
        const a = A0 + (A1 - A0) * ((i + 0.5) / list.length) + (r() - 0.5) * 0.06;
        const k = i % 2 ? 0.98 : 0.8;
        const x = clamp(cx + Math.cos(a) * rx * k, 24, W - 24);
        const y = clamp(cy + Math.sin(a) * ry * k, 80, H - 60);
        nodes.push({ p, hi, bx: x, by: y, x, y, c: cols[i % cols.length], ph: r() * 6.28 });
      });
    });

    fibers = [];
    nodes.forEach(nd => makeFiber(nd.bx, nd.by, nd.c, true, nd, nd.hi));
    const deco = Math.round(Math.min(280, (W * H) / 4600));
    for (let i = 0; i < deco; i++) {
      const hi = i % 2;
      const [A0, A1] = hi ? RANGES.creative : RANGES.analytical;
      const a = A0 + (A1 - A0) * r() + (r() - 0.5) * 0.3;
      const k = 0.45 + r() * 0.8;
      const cols = SIDE_COLORS[hi ? "creative" : "analytical"];
      makeFiber(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, cols[(r() * cols.length) | 0], false, null, hi);
    }

    function makeFiber(ex, ey, c, main, node, hi) {
      const o = originFor(hi, Math.atan2(ey - cy, ex - cx));
      const [ox, oy] = toScreen(o.x, o.y);
      const len = Math.hypot(ex - ox, ey - oy);
      const dx = (ex - ox) / len, dy = (ey - oy) / len;
      const mx = o.nx * 0.7 + dx * 0.3, my = o.ny * 0.7 + dy * 0.3;
      fibers.push({ ox, oy, qx: ox + mx * len * 0.5, qy: oy + my * len * 0.5, ex, ey, c, main, node,
        ph: r(), sp: 0.12 + r() * 0.18, delay: r() * 0.6 });
    }
  }

  // ---------- Drawing ----------
  let hovered = null;
  const t0 = performance.now();

  function frame(now) {
    const t = (now - t0) / 1000;
    const grow = reduceMotion ? 1 : easeOut(clamp(t / 1.8, 0, 1));

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 0.8);
    ctx.drawImage(brainLayer, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";

    nodes.forEach(nd => {
      const d = reduceMotion ? 0 : 3;
      nd.x = nd.bx + Math.sin(t * 0.6 + nd.ph) * d;
      nd.y = nd.by + Math.cos(t * 0.5 + nd.ph) * d;
    });

    fibers.forEach(f => {
      const g = clamp((grow - f.delay * 0.4) / 0.6, 0, 1);
      if (g <= 0) return;
      const ex = f.node ? f.node.x : f.ex, ey = f.node ? f.node.y : f.ey;
      const hot = f.node && f.node === hovered;
      ctx.strokeStyle = hexA(f.c, hot ? 0.95 : f.main ? 0.5 : 0.2);
      ctx.lineWidth = hot ? 1.8 : f.main ? 1 : 0.6;
      ctx.beginPath(); ctx.moveTo(f.ox, f.oy);
      if (g >= 1) ctx.quadraticCurveTo(f.qx, f.qy, ex, ey);
      else { const s = splitQuad(f.ox, f.oy, f.qx, f.qy, ex, ey, g); ctx.quadraticCurveTo(s[0], s[1], s[2], s[3]); }
      ctx.stroke();
      if (g < 1) return;
      if (!f.main) {
        ctx.fillStyle = hexA(f.c, 0.7);
        ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, 7); ctx.fill();
      }
      if (!reduceMotion) {
        const s = (t * f.sp + f.ph) % 1.6;
        if (s < 1) {
          const [px, py] = quadAt(f.ox, f.oy, f.qx, f.qy, ex, ey, s);
          ctx.fillStyle = hexA(f.c, f.main ? 0.95 : 0.6);
          ctx.beginPath(); ctx.arc(px, py, f.main ? 1.8 : 1.1, 0, 7); ctx.fill();
        }
      }
    });

    if (grow >= 0.95) nodes.forEach(nd => {
      const hot = nd === hovered;
      const pulse = 1 + 0.15 * Math.sin(t * 2 + nd.ph);
      const rr = (hot ? 9 : 6) * pulse;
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
  function quadAt(x0, y0, x1, y1, x2, y2, t) {
    const u = 1 - t;
    return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2];
  }
  function splitQuad(x0, y0, x1, y1, x2, y2, t) {
    const [ex, ey] = quadAt(x0, y0, x1, y1, x2, y2, t);
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, ex, ey];
  }

  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { layout(); closeCard(0); }, 120); });
  layout();
  requestAnimationFrame(frame);
})();
