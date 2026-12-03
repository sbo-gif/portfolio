// Sandbox: the very first version (head profile), kept as-is for experiments.
// Shares project data with the main site (js/projects.js).
(() => {
  "use strict";

  const PROJECTS = window.PROJECTS || [];
  const canvas = document.getElementById("mind");
  const ctx = canvas.getContext("2d");
  const card = document.getElementById("card");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const PALETTE = ["#39e6ff", "#2bffb0", "#7a5cff", "#ff4fd8", "#e9f6ff", "#3b7bff", "#b6ff3b"];

  // Seeded RNG so the layout is the same on every visit.
  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Head silhouette (profile facing right, 1000-unit box) ----------
  const OUTLINE = [
    [420, 900], [410, 790], [385, 700], [330, 620], [300, 520], [305, 410], [350, 310],
    [430, 240], [530, 215], [630, 235], [705, 300], [740, 390], [745, 450], [733, 492],
    [748, 525], [792, 590], [782, 607], [745, 616], [752, 640], [740, 656], [748, 676],
    [738, 706], [718, 744], [680, 760], [625, 766], [600, 805], [605, 900],
  ];
  const HEAD_CENTER = [540, 500];

  // Catmull-Rom spline through the outline -> dense contour.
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
  const CONTOUR = spline(OUTLINE, 12);
  const headPath = new Path2D();
  CONTOUR.forEach(([x, y], i) => (i ? headPath.lineTo(x, y) : headPath.moveTo(x, y)));
  headPath.closePath();

  // Interior + contour points, coloured by "regions" for a patchy neural look.
  const R = rng(7);
  const blobs = Array.from({ length: 14 }, (_, i) => {
    let x, y;
    do { x = 300 + R() * 500; y = 215 + R() * 690; } while (!ctx.isPointInPath(headPath, x, y));
    return { x, y, r: 60 + R() * 90, c: PALETTE[i % PALETTE.length] };
  });
  const nearestBlob = (x, y) => blobs.reduce((b, o) => (Math.hypot(o.x - x, o.y - y) < Math.hypot(b.x - x, b.y - y) ? o : b));

  const points = [];
  while (points.length < 750) {
    const x = 300 + R() * 500, y = 215 + R() * 690;
    if (ctx.isPointInPath(headPath, x, y)) points.push({ x, y });
  }
  for (let i = 0; i < CONTOUR.length; i += 2) points.push({ x: CONTOUR[i][0], y: CONTOUR[i][1], edge: true });
  points.forEach(p => { p.c = nearestBlob(p.x, p.y).c; p.r = p.edge ? 1.1 : 0.6 + R() * 1.4; });

  const edges = [];
  points.forEach((p, i) => {
    const near = [];
    points.forEach((q, j) => {
      if (j <= i) return;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < 42) near.push([d, j]);
    });
    near.sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([, j]) => edges.push([i, j]));
  });

  // Fibre origins: upper part of the contour, with outward direction.
  const origins = CONTOUR.filter(([, y]) => y < 760).map(([x, y]) => {
    const dx = x - HEAD_CENTER[0], dy = y - HEAD_CENTER[1], L = Math.hypot(dx, dy);
    return { x, y, nx: dx / L, ny: dy / L, ang: Math.atan2(dy, dx) };
  });
  const originFor = ang => origins.reduce((b, o) =>
    (Math.abs(angDiff(o.ang, ang)) < Math.abs(angDiff(b.ang, ang)) ? o : b));
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  // ---------- Layout (recomputed on resize) ----------
  let W, H, DPR, dotK = 1, scale, cx, cy, headLayer, nodes = [], fibers = [];
  const toScreen = (u, v) => [cx + (u - 545) * scale, cy + (v - 560) * scale];

  function layout() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    const portrait = W < H;
    scale = Math.min((W * (portrait ? 0.56 : 0.36)) / 490, (H * (portrait ? 0.42 : 0.58)) / 685);
    cx = W / 2; cy = H * (portrait ? 0.6 : 0.55);
    dotK = Math.min(1, scale / 0.9);
    buildHeadLayer();
    buildNetwork();
  }

  function buildHeadLayer() {
    headLayer = document.createElement("canvas");
    headLayer.width = W * DPR; headLayer.height = H * DPR;
    const g = headLayer.getContext("2d");
    g.scale(DPR, DPR);

    // Faint background dust / plexus
    const r = rng(3);
    const dust = Array.from({ length: Math.round((W * H) / 9000) }, () => [r() * W, r() * H]);
    g.strokeStyle = "rgba(59,123,255,0.07)"; g.lineWidth = 0.5;
    dust.forEach((a, i) => dust.slice(i + 1).forEach(b => {
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 70) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    }));
    g.fillStyle = "rgba(90,140,255,0.35)";
    dust.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill(); });

    g.save();
    g.translate(cx - 545 * scale, cy - 560 * scale);
    g.scale(scale, scale);
    g.globalCompositeOperation = "lighter";

    // Coloured glow patches clipped to the head
    g.save(); g.clip(headPath);
    blobs.forEach(b => {
      const grd = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      grd.addColorStop(0, hexA(b.c, 0.28)); grd.addColorStop(1, hexA(b.c, 0));
      g.fillStyle = grd; g.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    });
    g.restore();

    // Mesh
    g.lineWidth = 0.7 / scale * 0.9;
    edges.forEach(([i, j]) => {
      const p = points[i], q = points[j];
      g.strokeStyle = hexA(p.c, 0.32);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    });
    // Outline
    g.strokeStyle = "rgba(57,230,255,0.45)"; g.lineWidth = 1.4 / scale;
    g.stroke(headPath);
    // Points
    points.forEach(p => {
      g.fillStyle = hexA(p.c, 0.9);
      g.beginPath(); g.arc(p.x, p.y, p.r * dotK / scale * 1.1, 0, 7); g.fill();
    });
    g.restore();
  }

  function buildNetwork() {
    const r = rng(11);
    const rx = W * 0.44, ry = H * (W < H ? 0.5 : 0.42);
    const [hcx, hcy] = toScreen(...HEAD_CENTER);
    const A0 = -Math.PI * 1.1, A1 = Math.PI * 0.1; // arc: left-low, over the top, to right-low
    const n = PROJECTS.length;

    nodes = PROJECTS.map((p, i) => {
      const a = A0 + (A1 - A0) * ((i + 0.5) / n) + (r() - 0.5) * 0.08;
      const k = i % 2 ? 0.98 : 0.8;
      let x = hcx + Math.cos(a) * rx * k, y = hcy + Math.sin(a) * ry * k * 1.15;
      x = clamp(x, 24, W - 24); y = clamp(y, 76, H - 60);
      return { p, i, a, bx: x, by: y, x, y, c: PALETTE[i % PALETTE.length], ph: r() * 6.28 };
    });

    // Fibres: one per project, plus many decorative ones
    fibers = nodes.map(nd => makeFiber(nd.bx, nd.by, nd.c, true, nd));
    const deco = Math.round(Math.min(260, (W * H) / 5000));
    for (let i = 0; i < deco; i++) {
      const a = A0 - 0.15 + (A1 - A0 + 0.3) * r();
      const k = 0.45 + r() * 0.75;
      makeFiber(hcx + Math.cos(a) * rx * k, hcy + Math.sin(a) * ry * k * 1.15,
        PALETTE[(r() * PALETTE.length) | 0], false);
    }

    function makeFiber(ex, ey, c, main, node) {
      const [hx, hy] = [hcx, hcy];
      const o = originFor(Math.atan2(ey - hy, ex - hx));
      const [ox, oy] = toScreen(o.x, o.y);
      const len = Math.hypot(ex - ox, ey - oy);
      const dx = (ex - ox) / len, dy = (ey - oy) / len;
      const mx = o.nx * 0.75 + dx * 0.25, my = o.ny * 0.75 + dy * 0.25;
      const f = { ox, oy, qx: ox + mx * len * 0.5, qy: oy + my * len * 0.5, ex, ey, c, main, node,
        ph: r(), sp: 0.12 + r() * 0.18, delay: r() * 0.6 };
      fibers.push(f);
      return f;
    }
  }

  // ---------- Drawing ----------
  let hovered = null, t0 = performance.now();

  function frame(now) {
    const t = (now - t0) / 1000;
    const grow = reduceMotion ? 1 : easeOut(clamp(t / 1.8, 0, 1));

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 0.8);
    ctx.drawImage(headLayer, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";

    // Node drift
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
      ctx.strokeStyle = hexA(f.c, hot ? 0.95 : f.main ? 0.5 : 0.22);
      ctx.lineWidth = hot ? 1.8 : f.main ? 1 : 0.6;
      ctx.beginPath(); ctx.moveTo(f.ox, f.oy);
      if (g >= 1) ctx.quadraticCurveTo(f.qx, f.qy, ex, ey);
      else { const s = splitQuad(f.ox, f.oy, f.qx, f.qy, ex, ey, g); ctx.quadraticCurveTo(s[0], s[1], s[2], s[3]); }
      ctx.stroke();

      if (g < 1) return;
      // End dot for decorative fibres
      if (!f.main) {
        ctx.fillStyle = hexA(f.c, 0.7);
        ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, 7); ctx.fill();
      }
      // Travelling signal
      if (!reduceMotion) {
        const s = ((t * f.sp + f.ph) % 1.6);
        if (s < 1) {
          const [px, py] = quadAt(f.ox, f.oy, f.qx, f.qy, ex, ey, s);
          ctx.fillStyle = hexA(f.c, f.main ? 0.95 : 0.6);
          ctx.beginPath(); ctx.arc(px, py, f.main ? 1.8 : 1.1, 0, 7); ctx.fill();
        }
      }
    });

    // Project nodes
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
    document.getElementById("card-desc").textContent = p.description;
    const link = document.getElementById("card-link");
    link.href = "../" + p.page;
    const img = document.getElementById("card-img");
    if (p.image) { img.className = "card-img"; img.style.backgroundImage = `url("../${p.image}")`; img.textContent = ""; }
    else {
      img.className = "card-img placeholder"; img.style.backgroundImage = "";
      img.style.setProperty("--c1", hexA(nd.c, 0.35)); img.style.setProperty("--c2", "#06061a");
      img.textContent = "Project image";
    }

    // Position next to the node, kept on screen.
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
    if (nd) { if (e.pointerType === "mouse" && nd === hovered) location.href = "../" + nd.p.page; else openCard(nd); }
    else closeCard(0);
  });
  card.addEventListener("pointerenter", () => clearTimeout(hideTimer));
  card.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") closeCard(); });
  addEventListener("keydown", e => { if (e.key === "Escape") closeCard(0); });

  // Accessible list mirrors the nodes (focus opens the card).
  const list = document.getElementById("project-list");
  PROJECTS.forEach((p, i) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = "../" + p.page; a.textContent = `${p.title}: ${p.description}`;
    a.addEventListener("focus", () => openCard(nodes[i]));
    a.addEventListener("blur", () => closeCard());
    li.appendChild(a); list.appendChild(li);
  });

  // ---------- Helpers ----------
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }
  function quadAt(x0, y0, x1, y1, x2, y2, t) {
    const u = 1 - t;
    return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2];
  }
  // Control + end point of the first part [0,t] of a quadratic curve.
  function splitQuad(x0, y0, x1, y1, x2, y2, t) {
    const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
    const [ex, ey] = quadAt(x0, y0, x1, y1, x2, y2, t);
    return [cx, cy, ex, ey];
  }

  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { layout(); closeCard(0); }, 120); });
  layout();
  requestAnimationFrame(frame);
})();
