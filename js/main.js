(() => {
  "use strict";

  // Main page: single-screen brain map. Hovering a project bends the whole network
  // away from it to make room for a large image; "Read more" swaps the brain for a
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
    // Mobile: the focus has its own slot at the top, so the brain sits lower.
    cx = leftPad + areaW / 2; cy = H * (desk ? 0.44 : 0.57);
    [bx0, by0] = toScreen(BOX.x0, BOX.y0); [bx1, by1] = toScreen(BOX.x1, BOX.y1);
    titleY = H - TITLE_BAND + 16;
    titleEl.style.left = cx + "px";
    titleEl.style.top = titleY + "px";
    stars.forEach(s => { [s.bx, s.by] = toScreen(s.x, s.y); });
    buildBackground();
    brainLayer = renderBrain(null);
    buildNetwork();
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

  // Draws the brain, optionally through the focus warp. Returns a cached canvas when unwarped.
  function renderBrain(warpFn, target) {
    let g = target, out = null;
    if (!g) {
      out = document.createElement("canvas");
      out.width = W * DPR; out.height = H * DPR;
      g = out.getContext("2d"); g.scale(DPR, DPR);
    }
    const pos = stars.map(s => (warpFn ? warpFn(s.bx, s.by, 0) : [s.bx, s.by]));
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

  // ---------- Focus warp ----------
  // Everything near the focus centre is pushed outward with a smooth falloff
  // (d' = d + R·(1 − d/lim)²), so the network bends around an empty disc of radius R
  // and is untouched beyond lim. Needs lim ≥ 2R to stay monotonic.
  const focus = { x: 0, y: 0, tx: 0, ty: 0, R: 180, F: 200, k: 0, target: 0 };
  function warp(x, y, margin) {
    if (focus.k < 0.001) return [x, y];
    const R = focus.R + margin, lim = Math.max(R + focus.F, 2 * R);
    let dx = x - focus.x, dy = y - focus.y, d = Math.hypot(dx, dy);
    if (d >= lim) return [x, y];
    if (d < 0.01) { dx = 0; dy = 1; d = 0.01; }
    const d2 = d + R * (1 - d / lim) ** 2;
    const nd = d + (d2 - d) * focus.k;
    return [focus.x + (dx / d) * nd, focus.y + (dy / d) * nd];
  }

  // ---------- Drawing ----------
  let hovered = null, detailOpen = false;

  function frame() {
    requestAnimationFrame(frame);
    if (detailOpen && !desk) return;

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

    // Brain (bent around the focus when one is open)
    if (focus.k > 0.001) renderBrain(warp, ctx);
    else ctx.drawImage(brainLayer, 0, 0, W, H);

    // Node positions: the focused node glides to the centre, the rest are pushed aside.
    nodes.forEach(nd => {
      let [tx, ty] = nd === hovered ? [focus.x, focus.y] : warp(nd.bx, nd.by, 26);
      if (nd !== hovered) { tx = clamp(tx, leftPad + 14, W - 14); ty = clamp(ty, 14, H - 14); }
      nd.x += (tx - nd.x) * (reduceMotion ? 1 : 0.2);
      nd.y += (ty - nd.y) * (reduceMotion ? 1 : 0.2);
    });

    // Fibres, sampled and bent through the same warp
    const stopR = focus.R * 0.98; // hovered fibre stops at the edge of the spotlight
    fibers.forEach(f => {
      const [ox, oy] = warp(f.st.bx, f.st.by, 0);
      const hot = f.node === hovered;
      const [qx, qy] = hot ? [f.qx, f.qy] : warp(f.qx, f.qy, 0);
      const ex = f.node.x, ey = f.node.y;
      ctx.strokeStyle = hot ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.3)";
      ctx.lineWidth = hot ? 1.4 : 0.8;
      ctx.beginPath(); ctx.moveTo(ox, oy);
      const N = 28;
      for (let i = 1; i <= N; i++) {
        const t = i / N, u = 1 - t;
        let x = u * u * ox + 2 * u * t * qx + t * t * ex, y = u * u * oy + 2 * u * t * qy + t * t * ey;
        if (hot) {
          if (Math.hypot(x - focus.x, y - focus.y) < stopR) break;
        } else if (i < N) [x, y] = warp(x, y, 0);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    // Project nodes (the focused one is hidden under its image)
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
    focus.R = R; focus.F = R * 1.15;
    const d = R * 2;
    focusEl.style.width = focusEl.style.height = d + "px";
    focusEl.style.padding = `0 ${Math.round(R * 0.22)}px`;
    img.style.width = img.style.height = Math.round(R * 1.08) + "px";
    // Start at the node and move away from the brain until the disc only grazes it.
    let dx = nd.bx - cx, dy = nd.by - cy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const ea = (bx1 - bx0) / 2, eb = (by1 - by0) / 2;
    let fx = nd.bx, fy = nd.by;
    for (let s = 0; s < 300; s += 4) {
      const px = fx - dx * R * 0.8, py = fy - dy * R * 0.8; // disc edge nearest the brain
      if (((px - cx) / ea) ** 2 + ((py - cy) / eb) ** 2 > 1) break;
      fx += dx * 4; fy += dy * 4;
    }
    fx = clamp(fx, leftPad + R + 8, W - R - 8);
    fy = clamp(fy, R + 12, H - R - 12);
    if (!desk) { fx = cx; fy = R + 16; } // mobile: fixed slot above the brain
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
