/*
 * arcode-testing-addons/chimes.js
 * "Queue Chimes" addon: plays a soft WebAudio chime when a Prompt Queue
 * item finishes ("done") or fails, and counts how many chimes fired.
 * State in localStorage["arcode:testing:chimes"] (enabled flag).
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:chimes";
  var ctx = null;
  var cfg = { enabled: true };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "null");
    if (raw && typeof raw === "object") cfg.enabled = raw.enabled !== false;
  } catch (e) {}
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
  save();

  var lastStatus = {};
  var count = 0;
  var pollId = 0;

  function ensureCtx() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!ctx) ctx = new Ctx();
      if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
      return ctx;
    } catch (e) { return null; }
  }
  function note(c, freq, start, dur, type, vol) {
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol || 0.16, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }
  function play(kind) {
    count++;
    var c = ensureCtx();
    if (c) {
      try {
        var t = c.currentTime + 0.02;
        if (kind === "failed") {
          note(c, 233.08, t, 0.22, "triangle", 0.12);
          note(c, 185.0, t + 0.16, 0.3, "triangle", 0.12);
        } else if (kind === "test") {
          note(c, 523.25, t, 0.24);
          note(c, 783.99, t + 0.05, 0.3);
        } else {
          note(c, 523.25, t, 0.22);
          note(c, 659.25, t + 0.09, 0.24);
          note(c, 783.99, t + 0.18, 0.34);
        }
      } catch (e) {}
    }
    paint();
    return true;
  }

  function poll() {
    var list = [];
    try { list = (AT.queue && typeof AT.queue.list === "function") ? AT.queue.list() : []; } catch (e) { list = []; }
    var next = {};
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || !it.id) continue;
      next[it.id] = it.status;
      var prev = lastStatus[it.id];
      if (prev && prev !== it.status && (it.status === "done" || it.status === "failed")) {
        if (cfg.enabled) play(it.status === "done" ? "done" : "failed");
      }
    }
    lastStatus = next;
    return count;
  }

  function paint() {
    var box = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="chimes"]');
    if (!box) return;
    var cb = box.querySelector("[data-at-cm-on]");
    if (cb) cb.checked = cfg.enabled;
    var chip = box.querySelector("[data-at-cm-chip]");
    if (chip) { chip.textContent = cfg.enabled ? "on" : "off"; chip.setAttribute("data-tone", cfg.enabled ? "ok" : "muted"); }
    var cnt = box.querySelector("[data-at-cm-count]");
    if (cnt) cnt.textContent = count + (count === 1 ? " chime played" : " chimes played");
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-cm">' +
        '<div class="at-row at-row-gap"><b>Queue Chimes</b>' +
          '<span class="at-chip" data-tone="ok" data-at-cm-chip>' + (cfg.enabled ? "on" : "off") + '</span>' +
          '<span class="at-addon-ver" data-at-cm-count></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-cm-test>Test chime</button>' +
          '<label class="at-switch" title="Play chimes on queue completion"><input type="checkbox" aria-label="Play chimes on queue completion" data-at-cm-on' + (cfg.enabled ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-addon-desc">Three-note chime when a queued prompt finishes; low two-note tone on failure.</div>' +
      '</div>';

    var cb = box.querySelector("[data-at-cm-on]");
    if (cb) cb.addEventListener("change", function () {
      cfg.enabled = !!cb.checked;
      save();
      paint();
      AT.toast("Queue Chimes " + (cfg.enabled ? "on" : "off"));
    });
    var tb = box.querySelector("[data-at-cm-test]");
    if (tb) tb.addEventListener("click", function () { play("test"); AT.toast("Chime played"); });
    paint();
  }

  var palette = [
    {
      id: "chimes.toggle",
      title: "Chimes: Toggle queue chimes",
      subtitle: "Play a chime when a queued prompt finishes",
      keywords: "chimes sound audio queue done complete notification",
      icon: "CM",
      run: function () {
        cfg.enabled = !cfg.enabled;
        save();
        paint();
        AT.toast("Queue Chimes " + (cfg.enabled ? "on" : "off"));
      }
    },
    {
      id: "chimes.test",
      title: "Chimes: Play test chime",
      subtitle: "Hear the completion chime now",
      keywords: "chimes test sound audio play",
      icon: "CM",
      run: function () { play("test"); AT.toast("Chime played"); }
    },
    {
      id: "chimes.open",
      title: "Chimes: Open settings",
      subtitle: "Toggle queue completion chimes",
      keywords: "chimes open settings sound",
      icon: "CM",
      run: function () { AT.openAddons(); }
    }
  ];

  try {
    AT.chimes = {
      play: play,
      poll: poll,
      getCount: function () { return count; },
      state: function () { return { enabled: cfg.enabled, count: count }; }
    };
  } catch (e) {}

  if (!pollId) pollId = setInterval(poll, 700);

  AT.addons.register({
    id: "chimes",
    name: "Queue Chimes",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      if (pollId) { clearInterval(pollId); pollId = 0; }
      try { if (ctx && ctx.close) ctx.close(); } catch (e) {}
      ctx = null;
    }
  });
})();
