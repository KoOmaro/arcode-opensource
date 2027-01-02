/*
 * arcode-testing-addons/runeembers.js
 * "Rune Embers" addon: a canvas particle layer behind the UI — drifting
 * embers, snow, dust or sparks, matching the active Rune Skin preset.
 * Pauses when the tab is hidden and honours prefers-reduced-motion.
 * State in localStorage["arcode:testing:runeembers"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runeembers";
  var STYLE_ID = "at-style-runeembers";
  var CANVAS_ID = "at-runeembers-canvas";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var canvas = null;
  var ctx = null;
  var raf = 0;
  var parts = [];
  var W = 0, H = 0;
  var MODES = {
    embers: { colors: ["#ffb347", "#ff8c42", "#ffd76a", "#ff6f3a"], vy: -0.35, sway: 0.5, size: [1.2, 3.0], alpha: [.25, .8], label: "embers" },
    snow: { colors: ["#ffffff", "#dbe9ff", "#c7dcff"], vy: 0.28, sway: 0.9, size: [1.0, 2.6], alpha: [.2, .75], label: "snow" },
    dust: { colors: ["#d9cbb0", "#b8a888", "#efe4cf"], vy: 0.08, sway: 0.35, size: [0.8, 1.8], alpha: [.15, .5], label: "dust" },
    sparks: { colors: ["#00ffcc", "#7df9ff", "#9d4eff", "#5fd4ff"], vy: -0.5, sway: 0.7, size: [1.0, 2.4], alpha: [.3, .85], label: "sparks" }
  };
  var mode = "embers";
  try { var m = localStorage.getItem("arcode:testing:runeembers:mode"); if (m && MODES[m]) mode = m; } catch (e) {}

  function css() {
    return '#' + CANVAS_ID + '{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;opacity:.55}' +
      '.at-re-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}' +
      '.at-re-row .at-btn[data-at-re-mode]{padding:2px 8px}';
  }

  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = css();
  }

  function reduced() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }

  function spawn(seed) {
    var m = MODES[mode] || MODES.embers;
    return {
      x: Math.random() * W,
      y: seed ? Math.random() * H : (mode === "snow" ? -10 : H + 10),
      s: m.size[0] + Math.random() * (m.size[1] - m.size[0]),
      vx: (Math.random() - 0.5) * m.sway,
      vy: m.vy * (0.6 + Math.random() * 0.8),
      c: m.colors[(Math.random() * m.colors.length) | 0],
      a: m.alpha[0] + Math.random() * (m.alpha[1] - m.alpha[0]),
      p: Math.random() * Math.PI * 2
    };
  }

  function resize() {
    if (!canvas) return;
    W = window.innerWidth || 1280;
    H = window.innerHeight || 720;
    canvas.width = W;
    canvas.height = H;
    var want = Math.max(40, Math.min(160, Math.round((W * H) / 14000)));
    parts = [];
    for (var i = 0; i < want; i++) parts.push(spawn(true));
  }

  function frame() {
    raf = 0;
    if (!on || !ctx) return;
    if (document.hidden || reduced()) { raf = 0; return; }
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.p += 0.02;
      p.x += p.vx + Math.sin(p.p) * 0.25;
      p.y += p.vy;
      if (p.y < -12 || p.y > H + 12 || p.x < -12 || p.x > W + 12) {
        parts[i] = spawn(false);
        continue;
      }
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }

  function ensureCanvas() {
    if (canvas) return;
    canvas = document.createElement("canvas");
    canvas.id = CANVAS_ID;
    canvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(canvas, document.body.firstChild);
    ctx = canvas.getContext("2d");
    resize();
  }

  function ensureRunning() {
    if (!on) return;
    ensureCanvas();
    if (!reduced() && !document.hidden && !raf) raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (ctx && canvas) { try { ctx.clearRect(0, 0, W, H); } catch (e) {} }
  }

  function set(v) {
    on = !!v;
    ensureStyle();
    save();
    if (on) ensureRunning(); else stop();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runeembers"]');
    if (b) render(b);
    return on;
  }

  function setMode(m) {
    if (!MODES[m]) return mode;
    mode = m;
    try { localStorage.setItem("arcode:testing:runeembers:mode", m); } catch (e) {}
    if (canvas) resize();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runeembers"]');
    if (b) render(b);
    return mode;
  }

  function onVis() { if (on) { if (document.hidden) stop(); else if (!raf) raf = requestAnimationFrame(frame); } }
  var resizeTimer = 0;
  function onResize() {
    if (!canvas || resizeTimer) return;
    resizeTimer = setTimeout(function () { resizeTimer = 0; if (canvas) resize(); }, 150);
  }

  ensureStyle();
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  if (on) ensureRunning();

  function render(box) {
    box.innerHTML =
      '<div class="at-re">' +
        '<div class="at-row at-row-gap"><b>Rune Embers</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-re-chip>' + (on ? MODES[mode].label : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Ambient particles"><input type="checkbox" aria-label="Ambient particles" data-at-re-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-re-row">' +
          Object.keys(MODES).map(function (k) {
            return '<button type="button" class="at-btn at-btn-s" data-at-re-mode="' + k + '">' + MODES[k].label + '</button>';
          }).join("") +
        '</div>' +
        (reduced() ? '<div class="at-addon-desc">Reduced motion is on: particles stay parked until it turns off.</div>' : '') +
        '<div class="at-addon-desc">Canvas particle layer behind the UI: embers, snow, dust or sparks. Pauses when the tab hides.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-re-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Rune Embers " + (on ? "on" : "off")); });
    var ms = box.querySelectorAll("[data-at-re-mode]");
    for (var i = 0; i < ms.length; i++) {
      (function (b) {
        b.addEventListener("click", function () { setMode(b.getAttribute("data-at-re-mode")); AT.toast("Embers: " + MODES[mode].label); });
      })(ms[i]);
    }
  }

  var palette = Object.keys(MODES).map(function (k) {
    return {
      id: "runeembers." + k,
      title: "Rune Embers: " + MODES[k].label,
      subtitle: "Ambient " + MODES[k].label + " particle layer",
      keywords: "rune embers particles canvas " + k + " skin",
      icon: "RE",
      run: function () { if (!on) set(true); setMode(k); AT.toast("Embers: " + MODES[k].label); }
    };
  });
  palette.push({
    id: "runeembers.toggle",
    title: "Rune Embers: Toggle particles",
    subtitle: "Turn the ambient particle layer on or off",
    keywords: "rune embers particles toggle skin",
    icon: "RE",
    run: function () { set(!on); AT.toast("Rune Embers " + (on ? "on" : "off")); }
  });

  AT.runeembers = { modes: Object.keys(MODES), mode: function () { return mode; }, setMode: setMode, set: set, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "runeembers",
    name: "Rune Embers",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      if (canvas) { canvas.remove(); canvas = null; ctx = null; }
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
