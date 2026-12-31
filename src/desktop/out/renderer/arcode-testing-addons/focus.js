/*
 * arcode-testing-addons/focus.js
 * "Focus" addon: 25/5 Pomodoro timer with a soft WebAudio chime and a
 * per-day completed-session counter. State in localStorage["arcode:testing:focus"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:focus";
  var WORK_SEC = 25 * 60;
  var BREAK_SEC = 5 * 60;

  var phase = "focus"; // "focus" | "break"
  var remaining = WORK_SEC;
  var running = false;
  var timerId = 0;
  var audioCtx = null;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function load() {
    var doc = null;
    try { doc = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) {}
    if (!doc || typeof doc !== "object" || doc.day !== todayKey()) doc = { day: todayKey(), sessions: 0 };
    doc.sessions = Math.max(0, Number(doc.sessions) || 0);
    return doc;
  }
  var doc = load();
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(doc)); } catch (e) {}
  }
  save();

  function chime(high) {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") { try { audioCtx.resume(); } catch (e) {} }
      var t0 = audioCtx.currentTime;
      var notes = high ? [659.25, 880] : [523.25, 659.25, 783.99];
      for (var i = 0; i < notes.length; i++) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        var start = t0 + i * 0.14;
        osc.type = "sine";
        osc.frequency.setValueAtTime(notes[i], start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.46);
      }
    } catch (e) {}
  }

  function finishPhase() {
    running = false;
    clearInterval(timerId); timerId = 0;
    if (phase === "focus") {
      doc.day = todayKey();
      doc.sessions = (Number(doc.sessions) || 0) + 1;
      save();
      phase = "break";
      remaining = BREAK_SEC;
      AT.toast("Focus session complete — take 5 minutes");
      chime(false);
    } else {
      phase = "focus";
      remaining = WORK_SEC;
      AT.toast("Break over — ready for the next focus block");
      chime(true);
    }
    paint();
  }

  function tick() {
    if (!running) return;
    remaining--;
    if (remaining <= 0) { remaining = 0; finishPhase(); return; }
    paint();
  }

  function start() {
    if (running) return;
    running = true;
    if (!timerId) timerId = setInterval(tick, 1000);
    paint();
  }
  function pause() {
    running = false;
    if (timerId) { clearInterval(timerId); timerId = 0; }
    paint();
  }
  function toggle() { if (running) pause(); else start(); }
  function reset() {
    pause();
    phase = "focus";
    remaining = WORK_SEC;
    paint();
  }
  function skip() {
    pause();
    if (phase === "focus") { phase = "break"; remaining = BREAK_SEC; } else { phase = "focus"; remaining = WORK_SEC; }
    paint();
  }
  function setRemaining(sec) {
    remaining = Math.max(0, Math.floor(Number(sec) || 0));
    paint();
  }

  function timeText() { return pad(Math.floor(remaining / 60)) + ":" + pad(remaining % 60); }
  function chipText() {
    if (phase === "focus") return running ? "focusing" : "focus";
    return running ? "on break" : "break";
  }
  function refreshDocDay() {
    if (doc.day !== todayKey()) { doc = { day: todayKey(), sessions: 0 }; save(); }
  }

  function paint() {
    var boxes = document.querySelectorAll('#at-addons-surfaces .at-addon-surface[data-addon="focus"]');
    refreshDocDay();
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      var timeEl = b.querySelector("[data-at-fo-time]");
      if (timeEl) timeEl.textContent = timeText();
      var chip = b.querySelector("[data-at-fo-chip]");
      if (chip) { chip.textContent = chipText(); chip.setAttribute("data-tone", phase === "focus" ? "ok" : "warn"); }
      var cnt = b.querySelector("[data-at-fo-count]");
      if (cnt) cnt.textContent = doc.sessions + (doc.sessions === 1 ? " session today" : " sessions today");
      var btn = b.querySelector("[data-at-fo-toggle]");
      if (btn) btn.textContent = running ? "Pause" : "Start";
      var dots = b.querySelector("[data-at-fo-dots]");
      if (dots) {
        var html = "";
        for (var d = 0; d < 4; d++) {
          html += '<i data-on="' + (d < Math.min(doc.sessions, 4) ? "1" : "0") + '"></i>';
        }
        dots.innerHTML = html;
      }
    }
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-fo">' +
        '<div class="at-row at-row-gap"><b>Pomodoro Focus</b>' +
          '<span class="at-chip" data-tone="ok" data-at-fo-chip>' + esc(chipText()) + '</span>' +
          '<span class="at-addon-ver">25 / 5</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<span class="at-fo-count" data-at-fo-count></span>' +
        '</div>' +
        '<div class="at-row at-row-gap">' +
          '<div class="at-fo-time" data-at-fo-time>' + timeText() + '</div>' +
          '<span class="at-fo-dots" data-at-fo-dots></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-fo-toggle>Start</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-fo-skip>Skip</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-fo-reset>Reset</button>' +
        '</div>' +
      '</div>';

    function esc(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
      });
    }
    var tBtn = box.querySelector("[data-at-fo-toggle]");
    if (tBtn) tBtn.addEventListener("click", toggle);
    var sBtn = box.querySelector("[data-at-fo-skip]");
    if (sBtn) sBtn.addEventListener("click", skip);
    var rBtn = box.querySelector("[data-at-fo-reset]");
    if (rBtn) rBtn.addEventListener("click", reset);
    paint();
  }

  var palette = [
    {
      id: "focus.toggle",
      title: "Focus: Start / pause timer",
      subtitle: "Toggle the 25-minute Pomodoro timer",
      keywords: "focus pomodoro timer deep work 25 minutes break",
      icon: "FO",
      run: function () { toggle(); AT.toast("Focus timer: " + (running ? "running" : "paused")); }
    },
    {
      id: "focus.skip",
      title: "Focus: Skip phase",
      subtitle: "Jump between focus and break",
      keywords: "focus pomodoro skip phase break",
      icon: "FO",
      run: function () { skip(); }
    },
    {
      id: "focus.reset",
      title: "Focus: Reset timer",
      subtitle: "Back to a fresh 25:00 focus block",
      keywords: "focus pomodoro reset timer",
      icon: "FO",
      run: function () { reset(); AT.toast("Focus timer reset"); }
    },
    {
      id: "focus.open",
      title: "Focus: Open timer",
      subtitle: "Show the Pomodoro surface",
      keywords: "focus pomodoro open timer surface",
      icon: "FO",
      run: function () { AT.openAddons(); }
    }
  ];

  try {
    AT.focus = {
      state: function () { return { phase: phase, remaining: remaining, running: running, sessions: doc.sessions, day: doc.day }; },
      start: start,
      pause: pause,
      toggle: toggle,
      reset: reset,
      skip: skip,
      setRemaining: setRemaining
    };
  } catch (e) {}

  AT.addons.register({
    id: "focus",
    name: "Pomodoro Focus",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      if (timerId) { clearInterval(timerId); timerId = 0; }
      running = false;
      try { if (audioCtx && audioCtx.close) audioCtx.close(); } catch (e) {}
      audioCtx = null;
    }
  });
})();
