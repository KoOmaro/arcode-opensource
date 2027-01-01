/*
 * happy-new-year.js
 * Seasonal "Happy New Year" opening animation. Loaded from index.html right
 * before the testing addon block. Plays once per window session during the
 * New Year window (Dec 31 - Jan 2, local time): confetti + fireworks on a
 * canvas behind a staggered HAPPY NEW YEAR / <year> title. Click, Esc or any
 * key dismisses it early; it auto-dismisses after ~4s.
 *
 * API: window.ArcodeNewYear = { play, dismiss, isActive, isNewYearWindow,
 *                               hasPlayed, resetPlayed, targetYear }
 */
(function () {
  "use strict";
  if (window.__ARCODE_NEW_YEAR__) return;
  window.__ARCODE_NEW_YEAR__ = true;

  var PLAYED_KEY = "arcode:ny:played";
  var OVERLAY_ID = "ahn-overlay";
  var COLORS = ["#ffd76a", "#ff9a6a", "#ff6f91", "#b18cff", "#7fd3ff", "#6ff2c1", "#ffffff"];
  var state = { raf: 0, timer: 0, removeTimer: 0, listeners: null, played: false, canvas: null };

  function now() { return new Date(); }
  function targetYear(d) {
    d = d || now();
    return d.getMonth() === 0 ? d.getFullYear() : d.getFullYear() + 1;
  }
  function isNewYearWindow(d) {
    d = d || now();
    var m = d.getMonth(), day = d.getDate();
    if (m === 11 && day === 31) return true;
    if (m === 0 && day <= 2) return true;
    return false;
  }
  function hasPlayed() {
    try { return sessionStorage.getItem(PLAYED_KEY) === "1"; } catch (e) { return false; }
  }
  function markPlayed() {
    try { sessionStorage.setItem(PLAYED_KEY, "1"); } catch (e) {}
  }
  function resetPlayed() {
    try { sessionStorage.removeItem(PLAYED_KEY); } catch (e) {}
  }
  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function letterSpans(text) {
    var out = "";
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === " ") { out += '<span class="ahn-letter ahn-space" style="--i:' + i + '">&nbsp;</span>'; continue; }
      out += '<span class="ahn-letter" style="--i:' + i + '">' + esc(ch) + "</span>";
    }
    return out;
  }

  function buildOverlay(year) {
    var root = document.createElement("div");
    root.id = OVERLAY_ID;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Happy New Year " + year);
    root.setAttribute("data-component", "happy-new-year");
    root.innerHTML =
      '<canvas id="ahn-canvas" aria-hidden="true"></canvas>' +
      '<div class="ahn-card">' +
        '<div class="ahn-kicker">' + esc(year - 1) + ' &rarr; ' + esc(year) + '</div>' +
        '<span class="ahn-happy" aria-hidden="true">' + letterSpans("HAPPY") + " " + letterSpans("NEW YEAR") + '</span>' +
        '<span class="ahn-year" aria-hidden="true">' + esc(year) + '</span>' +
        '<div class="ahn-sub">A new year, a new build &mdash; <b>Arcode</b> is ready.</div>' +
      '</div>' +
      '<div class="ahn-hint">Click anywhere to continue</div>';
    return root;
  }

  // ------------------------------------------------------------- particles
  function startParticles(canvas) {
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return;
    var W = 0, H = 0, dpr = 1;
    function size() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth || 1280;
      H = window.innerHeight || 720;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();

    var confetti = [];
    var bursts = [];
    var n = Math.min(170, Math.max(80, Math.round(W / 9)));
    for (var i = 0; i < n; i++) {
      confetti.push({
        x: Math.random() * W,
        y: -30 - Math.random() * H * 0.7,
        vx: (Math.random() - 0.5) * 1.5,
        vy: 1.3 + Math.random() * 2.4,
        s: 4 + Math.random() * 6,
        r: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.22,
        c: COLORS[i % COLORS.length],
        round: Math.random() < 0.3
      });
    }
    var t0 = performance.now();
    var lastBurst = 0;
    var duration = 5200;

    function burst(bx, by) {
      var c = COLORS[Math.floor(Math.random() * COLORS.length)];
      var count = 26 + Math.floor(Math.random() * 16);
      for (var k = 0; k < count; k++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 1.4 + Math.random() * 3.6;
        bursts.push({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: c });
      }
    }

    function frame(t) {
      var elapsed = t - t0;
      ctx.clearRect(0, 0, W, H);

      if (elapsed > 250 && elapsed - lastBurst > 420 && elapsed < duration - 1400) {
        lastBurst = elapsed;
        burst(W * (0.14 + Math.random() * 0.72), H * (0.14 + Math.random() * 0.34));
      }

      for (var i = 0; i < confetti.length; i++) {
        var p = confetti[i];
        p.x += p.vx + Math.sin((elapsed + i * 37) / 620) * 0.5;
        p.y += p.vy;
        p.r += p.vr;
        if (p.y > H + 24) { p.y = -20; p.x = Math.random() * W; }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.globalAlpha = 0.92;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.s * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        }
        ctx.restore();
      }

      for (var b = bursts.length - 1; b >= 0; b--) {
        var q = bursts[b];
        q.x += q.vx;
        q.y += q.vy;
        q.vy += 0.045;
        q.vx *= 0.985;
        q.life -= 0.013;
        if (q.life <= 0) { bursts.splice(b, 1); continue; }
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = q.c;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 1.6 + q.life * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (elapsed < duration) state.raf = requestAnimationFrame(frame);
    }
    state.raf = requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- overlay
  function detachListeners() {
    var L = state.listeners;
    if (!L) return;
    window.removeEventListener("resize", L.resize);
    state.listeners = null;
  }

  function dismiss() {
    var root = document.getElementById(OVERLAY_ID);
    if (state.raf) { try { cancelAnimationFrame(state.raf); } catch (e) {} state.raf = 0; }
    clearTimeout(state.timer); state.timer = 0;
    clearTimeout(state.removeTimer); state.removeTimer = 0;
    detachListeners();
    state.canvas = null;
    if (!root) return false;
    if (root.classList.contains("ahn-leave")) return true;
    root.classList.add("ahn-leave");
    state.removeTimer = setTimeout(function () {
      if (root && root.parentNode) root.parentNode.removeChild(root);
    }, 460);
    return true;
  }

  function play(opts) {
    opts = opts || {};
    var force = !!opts.force;
    if (!force && !isNewYearWindow()) return false;
    var existing = document.getElementById(OVERLAY_ID);
    if (existing) {
      try { existing.parentNode.removeChild(existing); } catch (e) {}
    }
    if (state.raf) { try { cancelAnimationFrame(state.raf); } catch (e) {} state.raf = 0; }
    clearTimeout(state.timer); clearTimeout(state.removeTimer);
    detachListeners();

    var year = opts.year || targetYear();
    var reduced = reducedMotion();
    var duration = typeof opts.duration === "number" ? opts.duration : (reduced ? 2200 : 4300);
    var root = buildOverlay(year);
    (document.body || document.documentElement).appendChild(root);
    state.played = true;
    markPlayed();

    var canvas = root.querySelector("#ahn-canvas");
    state.canvas = canvas;
    if (canvas && !reduced) startParticles(canvas);

    var resizeTimer = 0;
    var L = {
      resize: function () {
        if (resizeTimer) return;
        resizeTimer = setTimeout(function () {
          resizeTimer = 0;
          var c = document.getElementById("ahn-canvas");
          if (!c) return;
          var dpr = Math.min(2, window.devicePixelRatio || 1);
          var w = Math.max(1, Math.floor((window.innerWidth || 1280) * dpr));
          var h = Math.max(1, Math.floor((window.innerHeight || 720) * dpr));
          if (c.width !== w) c.width = w;
          if (c.height !== h) c.height = h;
          var ctx = c.getContext && c.getContext("2d");
          if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }, 150);
      }
    };
    state.listeners = L;
    window.addEventListener("resize", L.resize);
    root.addEventListener("click", function () { dismiss(); });

    state.timer = setTimeout(dismiss, Math.max(300, duration));
    return true;
  }

  window.ArcodeNewYear = {
    play: play,
    dismiss: dismiss,
    isActive: function () { return !!document.getElementById(OVERLAY_ID); },
    isNewYearWindow: isNewYearWindow,
    hasPlayed: hasPlayed,
    resetPlayed: resetPlayed,
    targetYear: targetYear
  };

  function boot() {
    if (!document.body) return;
    if (isNewYearWindow() && !hasPlayed()) play();
  }
  if (document.readyState === "loading" && !document.body) {
    window.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
