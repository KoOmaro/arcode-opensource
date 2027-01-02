/*
 * arcode-testing-addons/wallpaper.js
 * "Wallpaper" addon: an animated canvas behind the app — aurora, starfield,
 * matrix rain or particles — with an opacity control. pointer-events none,
 * pauses when hidden, respects prefers-reduced-motion.
 * State in localStorage["arcode:testing:wallpaper"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:wallpaper";
  var STYLE_ID = "at-style-wallpaper";
  var CANVAS_ID = "at-wallpaper-canvas";
  var KINDS = { aurora: "Aurora", starfield: "Starfield", matrix: "Matrix Rain", particles: "Particles" };
  var cfg = { kind: "aurora", opacity: 0.5, on: true };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") {
      if (raw.kind && KINDS[raw.kind]) cfg.kind = raw.kind;
      if (typeof raw.opacity === "number") cfg.opacity = Math.max(0.05, Math.min(1, raw.opacity));
      if (typeof raw.on === "boolean") cfg.on = raw.on;
    }
  } catch (e) {}
  var canvas = null, ctx = null, raf = 0, W = 0, H = 0, t = 0;
  var stars = [], drops = [], pts = [];

  function css() {
    return '#' + CANVAS_ID + '{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
  function reduced() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  function resize() {
    if (!canvas) return;
    W = window.innerWidth || 1280; H = window.innerHeight || 720;
    canvas.width = Math.round(W / 2); canvas.height = Math.round(H / 2);
    stars = []; pts = []; drops = [];
    for (var i = 0; i < 110; i++) stars.push({ x: Math.random() * W / 2, y: Math.random() * H / 2, r: Math.random() * 1.3 + .2, p: Math.random() * 6 });
    for (var j = 0; j < 64; j++) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .4, vy: (Math.random() - .5) * .4, r: Math.random() * 2 + .6 });
    var cols = Math.floor(W / 24);
    for (var k = 0; k < cols; k++) drops.push({ x: k * 24 + 6, y: Math.random() * H, v: 40 + Math.random() * 90, c: String.fromCharCode(0x30A0 + Math.floor(Math.random() * 90)) });
  }

  function draw() {
    raf = 0;
    if (!canvas || !ctx || !cfg.on) return;
    if (document.hidden || reduced()) return;
    t += 0.016;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (cfg.kind === "aurora") {
      var g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      g.addColorStop(0, "rgba(40,120,120,0.22)");
      g.addColorStop(0.5, "rgba(70,60,160,0.18)");
      g.addColorStop(1, "rgba(20,90,90,0.22)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        var base = canvas.height * (0.35 + i * 0.18);
        for (var x = 0; x <= canvas.width; x += 16) {
          var y = base + Math.sin(x * 0.01 + t * (0.5 + i * 0.2) + i) * 34 + Math.sin(x * 0.023 + t) * 14;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = ["rgba(110,255,210,0.22)", "rgba(140,140,255,0.18)", "rgba(90,220,255,0.16)"][i];
        ctx.lineWidth = 26 - i * 6; ctx.stroke();
      }
    } else if (cfg.kind === "starfield") {
      for (var s = 0; s < stars.length; s++) {
        var st = stars[s]; st.p += 0.03;
        var a = 0.35 + Math.sin(st.p) * 0.3;
        ctx.fillStyle = "rgba(220,235,255," + a.toFixed(2) + ")";
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.283); ctx.fill();
      }
    } else if (cfg.kind === "matrix") {
      ctx.font = "12px monospace"; ctx.fillStyle = "rgba(0,0,0,0)";
      for (var d = 0; d < drops.length; d++) {
        var dr = drops[d]; dr.y += dr.v * 0.016;
        if (dr.y > canvas.height + 20) { dr.y = -10; dr.v = 40 + Math.random() * 90; dr.c = String.fromCharCode(0x30A0 + Math.floor(Math.random() * 90)); }
        ctx.fillStyle = "rgba(80,255,150,0.5)";
        ctx.fillText(dr.c, dr.x, dr.y);
      }
    } else {
      for (var p = 0; p < pts.length; p++) {
        var pt = pts[p]; pt.x += pt.vx; pt.y += pt.vy;
        if (pt.x < 0 || pt.x > W || pt.y < 0 || pt.y > H) { pt.x = Math.random() * W; pt.y = Math.random() * H; }
        ctx.fillStyle = "rgba(180,210,255,0.45)";
        ctx.beginPath(); ctx.arc(pt.x / 2, pt.y / 2, pt.r / 2, 0, 6.283); ctx.fill();
      }
    }
    raf = requestAnimationFrame(draw);
  }

  function ensureCanvas() {
    ensureStyle();
    if (!canvas) {
      canvas = document.createElement("canvas"); canvas.id = CANVAS_ID;
      canvas.setAttribute("aria-hidden", "true");
      document.body.insertBefore(canvas, document.body.firstChild);
      ctx = canvas.getContext("2d");
    }
    resize();
    canvas.style.opacity = cfg.on ? String(cfg.opacity) : "0";
    canvas.style.display = cfg.on ? "block" : "none";
    if (cfg.on && !reduced() && !document.hidden && !raf) raf = requestAnimationFrame(draw);
  }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } if (ctx) { try { ctx.clearRect(0, 0, canvas.width, canvas.height); } catch (e) {} } }

  function set(v) { cfg.on = !!v; save(); if (cfg.on) ensureCanvas(); else { stop(); if (canvas) canvas.style.display = "none"; } repaint(); return cfg.on; }
  function setKind(k) { if (!KINDS[k]) return cfg.kind; cfg.kind = k; save(); if (canvas) { stop(); ensureCanvas(); } repaint(); return cfg.kind; }
  function setOpacity(o) { cfg.opacity = Math.max(0.05, Math.min(1, Number(o) || 0.5)); save(); if (canvas) canvas.style.opacity = String(cfg.opacity); repaint(); return cfg.opacity; }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="wallpaper"]'); if (b) render(b); }

  function onVis() { if (cfg.on) { if (document.hidden) stop(); else if (!raf) raf = requestAnimationFrame(draw); } }
  var resizeTimer = 0;
  function onResize() {
    if (!canvas || resizeTimer) return;
    resizeTimer = setTimeout(function () { resizeTimer = 0; if (canvas) resize(); }, 150);
  }

  ensureStyle();
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  if (cfg.on) ensureCanvas();

  function render(box) {
    box.innerHTML =
      '<div class="at-wp">' +
        '<div class="at-row at-row-gap"><b>Wallpaper</b>' +
          '<span class="at-chip" data-tone="' + (cfg.on ? "ok" : "muted") + '" data-at-wp-chip>' + (cfg.on ? KINDS[cfg.kind] : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Animated backdrop"><input type="checkbox" aria-label="Animated backdrop" data-at-wp-on' + (cfg.on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-row at-row-gap" style="margin-top:6px">' +
          Object.keys(KINDS).map(function (k) { return '<button type="button" class="at-btn at-btn-s" data-at-wp-kind="' + k + '">' + KINDS[k] + '</button>'; }).join("") +
        '</div>' +
        '<div class="at-row at-row-gap" style="margin-top:6px"><span class="at-hint">opacity</span>' +
          '<input type="range" min="5" max="100" step="5" value="' + Math.round(cfg.opacity * 100) + '" data-at-wp-op style="flex:1 1 120px" />' +
          '<span class="at-hint" data-at-wp-opv>' + Math.round(cfg.opacity * 100) + '%</span></div>' +
        '<div class="at-addon-desc">Animated backdrop behind the UI: aurora, starfield, matrix rain, particles. Pauses when hidden.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-wp-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Wallpaper " + (cfg.on ? "on: " + KINDS[cfg.kind] : "off")); });
    var ks = box.querySelectorAll("[data-at-wp-kind]");
    for (var i = 0; i < ks.length; i++) (function (b) { b.addEventListener("click", function () { if (!cfg.on) set(true); setKind(b.getAttribute("data-at-wp-kind")); AT.toast("Wallpaper: " + KINDS[cfg.kind]); }); })(ks[i]);
    var op = box.querySelector("[data-at-wp-op]");
    if (op) op.addEventListener("input", function () { setOpacity(Number(op.value) / 100); var v = box.querySelector("[data-at-wp-opv]"); if (v) v.textContent = Math.round(cfg.opacity * 100) + "%"; });
  }

  var palette = Object.keys(KINDS).map(function (k) {
    return { id: "wallpaper." + k, title: "Wallpaper: " + KINDS[k], subtitle: "Animated " + KINDS[k].toLowerCase() + " backdrop", keywords: "wallpaper background canvas " + k, icon: "WP", run: function () { if (!cfg.on) set(true); setKind(k); AT.toast("Wallpaper: " + KINDS[k]); } };
  });
  palette.push({ id: "wallpaper.toggle", title: "Wallpaper: Toggle", subtitle: "Turn the animated backdrop on or off", keywords: "wallpaper background toggle", icon: "WP", run: function () { set(!cfg.on); AT.toast("Wallpaper " + (cfg.on ? "on" : "off")); } });

  AT.wallpaper = { kinds: function () { return Object.keys(KINDS); }, current: function () { return { kind: cfg.kind, opacity: cfg.opacity, on: cfg.on }; }, set: set, setKind: setKind, setOpacity: setOpacity, toggle: function () { return set(!cfg.on); } };

  AT.addons.register({
    id: "wallpaper", name: "Wallpaper", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      if (canvas) { canvas.remove(); canvas = null; ctx = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
