/*
 * arcode-testing-addons/newyear.js
 * "New Year Countdown" addon: live countdown to Jan 1 00:00 (or a
 * "Happy New Year" state on Jan 1), a full-screen confetti/fireworks burst
 * on demand, and a replay button for the opening animation
 * (window.ArcodeNewYear). No storage.
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var COLORS = ["#ffd76a", "#ff9a6a", "#ff6f91", "#b18cff", "#7fd3ff", "#6ff2c1", "#ffffff"];
  var activeFw = null; // { canvas, raf, stop }
  var tickId = 0;

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function status(d) {
    d = d || new Date();
    if (d.getMonth() === 0 && d.getDate() === 1) {
      return { celebrating: true, year: d.getFullYear(), remaining: 0 };
    }
    var year = d.getFullYear() + 1;
    var target = new Date(year, 0, 1, 0, 0, 0, 0);
    return { celebrating: false, year: year, target: target, remaining: Math.max(0, target.getTime() - d.getTime()) };
  }

  function formatRemaining(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var days = Math.floor(total / 86400);
    var hours = Math.floor((total % 86400) / 3600);
    var mins = Math.floor((total % 3600) / 60);
    var secs = total % 60;
    return days + "d " + pad(hours) + ":" + pad(mins) + ":" + pad(secs);
  }

  function stopFireworks() {
    if (!activeFw) return;
    try { cancelAnimationFrame(activeFw.raf); } catch (e) {}
    try { if (activeFw.canvas && activeFw.canvas.parentNode) activeFw.canvas.parentNode.removeChild(activeFw.canvas); } catch (e) {}
    activeFw = null;
  }

  function fire(duration) {
    stopFireworks();
    var cv = document.createElement("canvas");
    cv.id = "at-ny-fireworks";
    cv.className = "at-ny-fw";
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483450;display:block";
    (document.body || document.documentElement).appendChild(cv);
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) { try { cv.parentNode.removeChild(cv); } catch (e) {} return false; }

    var W = 0, H = 0, dpr = 1;
    function size() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth || 1280;
      H = window.innerHeight || 720;
      cv.width = Math.floor(W * dpr);
      cv.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();

    var confetti = [];
    var bursts = [];
    var n = Math.min(150, Math.max(70, Math.round(W / 10)));
    for (var i = 0; i < n; i++) {
      confetti.push({
        x: Math.random() * W, y: -20 - Math.random() * H * 0.6,
        vx: (Math.random() - 0.5) * 1.8, vy: 1.4 + Math.random() * 2.8,
        s: 4 + Math.random() * 6, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.24,
        c: COLORS[i % COLORS.length], round: Math.random() < 0.3
      });
    }
    var stopAt = performance.now() + (typeof duration === "number" ? duration : 3200);
    var lastBurst = 0;
    var handle = { canvas: cv, raf: 0 };
    activeFw = handle;

    function burst(bx, by) {
      var c = COLORS[Math.floor(Math.random() * COLORS.length)];
      var count = 24 + Math.floor(Math.random() * 16);
      for (var k = 0; k < count; k++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 1.4 + Math.random() * 3.6;
        bursts.push({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: c });
      }
    }

    function frame(t) {
      if (activeFw !== handle) return;
      ctx.clearRect(0, 0, W, H);
      if (t - lastBurst > 360) {
        lastBurst = t;
        burst(W * (0.12 + Math.random() * 0.76), H * (0.12 + Math.random() * 0.4));
      }
      for (var i = 0; i < confetti.length; i++) {
        var p = confetti[i];
        p.x += p.vx + Math.sin((t + i * 31) / 700) * 0.45;
        p.y += p.vy;
        p.r += p.vr;
        if (p.y > H + 24) { p.y = -20; p.x = Math.random() * W; }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.globalAlpha = 0.92;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s * 0.45, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }
      for (var b = bursts.length - 1; b >= 0; b--) {
        var q = bursts[b];
        q.x += q.vx; q.y += q.vy; q.vy += 0.045; q.vx *= 0.985; q.life -= 0.014;
        if (q.life <= 0) { bursts.splice(b, 1); continue; }
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = q.c;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 1.6 + q.life * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (t < stopAt) handle.raf = requestAnimationFrame(frame);
      else { stopFireworks(); }
    }
    handle.raf = requestAnimationFrame(frame);
    return true;
  }

  function update() {
    var els = document.querySelectorAll("[data-at-ny-time]");
    if (!els.length) return;
    var st = status();
    var text = st.celebrating ? "Happy New Year " + st.year + "!" : formatRemaining(st.remaining);
    var chips = document.querySelectorAll("[data-at-ny-chip]");
    for (var i = 0; i < els.length; i++) els[i].textContent = text;
    for (var j = 0; j < chips.length; j++) chips[j].textContent = st.celebrating ? "celebrating" : "ready";
    var yearEls = document.querySelectorAll("[data-at-ny-year]");
    for (var y = 0; y < yearEls.length; y++) yearEls[y].textContent = String(st.year);
  }

  function ensureTick() {
    if (tickId) return;
    tickId = setInterval(update, 1000);
  }

  function render(box) {
    var st = status();
    box.innerHTML =
      '<div class="at-ny">' +
        '<div class="at-row at-row-gap"><b>New Year Countdown</b>' +
          '<span class="at-chip" data-tone="ok" data-at-ny-chip>' + (st.celebrating ? "celebrating" : "ready") + '</span>' +
          '<span class="at-addon-ver">to Jan 1, <span data-at-ny-year>' + st.year + '</span></span>' +
        '</div>' +
        '<div class="at-ny-time" data-at-ny-time>' + (st.celebrating ? "Happy New Year " + st.year + "!" : formatRemaining(st.remaining)) + '</div>' +
        '<div class="at-row at-row-gap">' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-ny-fire>Fire confetti</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-ny-replay>Replay intro</button>' +
          '<span class="at-addon-desc">Countdown ticks live. Confetti draws above the app for ~3s.</span>' +
        '</div>' +
      '</div>';

    var fireBtn = box.querySelector("[data-at-ny-fire]");
    if (fireBtn) fireBtn.addEventListener("click", function () {
      fire(3200);
      AT.toast("Happy New Year!");
    });
    var replayBtn = box.querySelector("[data-at-ny-replay]");
    if (replayBtn) replayBtn.addEventListener("click", function () {
      if (window.ArcodeNewYear && typeof window.ArcodeNewYear.play === "function") {
        window.ArcodeNewYear.play({ force: true });
      } else {
        AT.toast("Opening animation is not loaded");
      }
    });
    update();
  }

  var palette = [
    {
      id: "newyear.fire",
      title: "New Year: Fire confetti",
      subtitle: "Blast confetti and fireworks over the app",
      keywords: "new year confetti fireworks celebrate party 2027",
      icon: "NY",
      run: function () { fire(3200); AT.toast("Happy New Year!"); }
    },
    {
      id: "newyear.countdown",
      title: "New Year: Countdown",
      subtitle: "Open the New Year Countdown surface",
      keywords: "new year countdown timer january 2027",
      icon: "NY",
      run: function () { AT.openAddons(); AT.toast("New Year countdown in the Addon Loader"); }
    },
    {
      id: "newyear.intro",
      title: "New Year: Replay intro animation",
      subtitle: "Play the Happy New Year opening animation again",
      keywords: "new year happy intro animation overlay opening fireworks",
      icon: "NY",
      run: function () {
        if (window.ArcodeNewYear && typeof window.ArcodeNewYear.play === "function") window.ArcodeNewYear.play({ force: true });
        else AT.toast("Opening animation is not loaded");
      }
    }
  ];

  try {
    AT.newyear = {
      status: status,
      fire: fire,
      stopFireworks: stopFireworks,
      formatRemaining: formatRemaining
    };
  } catch (e) {}

  ensureTick();

  AT.addons.register({
    id: "newyear",
    name: "New Year Countdown",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      if (tickId) { clearInterval(tickId); tickId = 0; }
      stopFireworks();
    }
  });
})();
