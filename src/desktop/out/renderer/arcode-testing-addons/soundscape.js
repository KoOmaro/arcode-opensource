/*
 * arcode-testing-addons/soundscape.js
 * "Soundscape" addon: a small WebAudio ambience generator — rain, wind or a
 * low drone — built from filtered noise and oscillators. Off by default; the
 * AudioContext is created only on an explicit start. State in
 * localStorage["arcode:testing:soundscape"] = { on, mode, volume }.
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:soundscape";
  var STYLE_ID = "at-style-soundscape";
  var MODES = { rain: "Rain", wind: "Wind", drone: "Drone" };
  var cfg = { on: false, mode: "rain", volume: 0.35 };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") {
      if (typeof raw.on === "boolean") cfg.on = raw.on;
      if (raw.mode && MODES[raw.mode]) cfg.mode = raw.mode;
      if (typeof raw.volume === "number") cfg.volume = Math.max(0, Math.min(1, raw.volume));
    }
  } catch (e) {}
  var ac = null, master = null, nodes = [], timers = [], running = false;

  function css() {
    return '.at-ss-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}' +
      '.at-ss-row input[type=range]{flex:1 1 120px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="soundscape"]'); if (b) render(b); }

  function makeNoise(seconds) {
    var len = Math.floor(ac.sampleRate * seconds);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.0990460;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      last = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      d[i] = last;
    }
    return buf;
  }

  function teardown() {
    for (var i = 0; i < timers.length; i++) clearInterval(timers[i]);
    timers = [];
    for (var j = 0; j < nodes.length; j++) {
      try { if (nodes[j].stop) nodes[j].stop(); } catch (e) {}
      try { if (nodes[j].disconnect) nodes[j].disconnect(); } catch (e) {}
    }
    nodes = [];
    if (master) { try { master.disconnect(); } catch (e) {} master = null; }
  }

  function build() {
    if (!ac) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return false;
      try { ac = new C(); } catch (e) { ac = null; return false; }
    }
    if (ac.state === "suspended") { try { ac.resume(); } catch (e) {} }
    teardown();
    master = ac.createGain();
    master.gain.value = cfg.volume * 0.7;
    master.connect(ac.destination);

    if (cfg.mode === "rain" || cfg.mode === "wind") {
      var src = ac.createBufferSource();
      src.buffer = makeNoise(2.5);
      src.loop = true;
      var lp = ac.createBiquadFilter();
      var hp = ac.createBiquadFilter();
      hp.type = "highpass";
      if (cfg.mode === "rain") {
        lp.type = "lowpass"; lp.frequency.value = 5200; lp.Q.value = 0.4;
        hp.frequency.value = 420;
      } else {
        lp.type = "bandpass"; lp.frequency.value = 380; lp.Q.value = 1.2;
        hp.frequency.value = 60;
      }
      src.connect(hp); hp.connect(lp); lp.connect(master);
      src.start(0);
      nodes.push(src, lp, hp);
      if (cfg.mode === "wind") {
        var t = 0;
        timers.push(setInterval(function () {
          t += 0.1;
          try { lp.frequency.setTargetAtTime(320 + Math.sin(t) * 140, ac.currentTime, 0.4); } catch (e) {}
        }, 100));
      }
    } else {
      var freqs = [55, 82.5, 110];
      for (var i = 0; i < freqs.length; i++) {
        var o = ac.createOscillator();
        o.type = i === 0 ? "sine" : "triangle";
        o.frequency.value = freqs[i];
        var g = ac.createGain();
        g.gain.value = i === 0 ? 0.5 : 0.16;
        o.connect(g); g.connect(master);
        o.start(0);
        nodes.push(o, g);
      }
      var lfo = ac.createOscillator();
      lfo.frequency.value = 0.08;
      var lg = ac.createGain();
      lg.gain.value = 0.25;
      lfo.connect(lg); lg.connect(master.gain);
      lfo.start(0);
      nodes.push(lfo, lg);
    }
    running = true;
    return true;
  }

  function start() {
    ensureStyle();
    if (!build()) { cfg.on = false; save(); return false; }
    cfg.on = true;
    save(); repaint();
    return true;
  }
  function stop() {
    teardown();
    running = false;
    cfg.on = false;
    save(); repaint();
    return false;
  }
  function set(v) { return v ? start() : stop(); }
  function setMode(m) {
    if (!MODES[m]) return cfg.mode;
    cfg.mode = m; save();
    if (running) build();
    repaint();
    return cfg.mode;
  }
  function setVolume(v) {
    cfg.volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (master) { try { master.gain.value = cfg.volume * 0.7; } catch (e) {} }
    save();
    return cfg.volume;
  }

  ensureStyle();

  function render(box) {
    box.innerHTML =
      '<div class="at-ss">' +
        '<div class="at-row at-row-gap"><b>Soundscape</b>' +
          '<span class="at-chip" data-tone="' + (running ? "ok" : "muted") + '" data-at-ss-chip>' + (running ? MODES[cfg.mode] : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-ss-toggle>' + (running ? "Stop" : "Start") + '</button>' +
        '</div>' +
        '<div class="at-ss-row">' + Object.keys(MODES).map(function (k) {
          return '<button type="button" class="at-btn at-btn-s" data-at-ss-mode="' + k + '">' + MODES[k] + '</button>';
        }).join("") + '</div>' +
        '<div class="at-ss-row"><span class="at-hint">volume</span>' +
          '<input type="range" min="0" max="100" step="5" value="' + Math.round(cfg.volume * 100) + '" data-at-ss-vol />' +
          '<span class="at-hint" data-at-ss-volv>' + Math.round(cfg.volume * 100) + '%</span></div>' +
        '<div class="at-addon-desc">WebAudio ambience: rain, wind or a low drone, built from filtered noise and oscillators. Starts only on click.</div>' +
      '</div>';
    var tg = box.querySelector("[data-at-ss-toggle]");
    if (tg) tg.addEventListener("click", function () { if (running) stop(); else start(); AT.toast("Soundscape " + (running ? MODES[cfg.mode] : "off")); });
    var ms = box.querySelectorAll("[data-at-ss-mode]");
    for (var i = 0; i < ms.length; i++) (function (b) {
      b.addEventListener("click", function () { setMode(b.getAttribute("data-at-ss-mode")); if (!running) start(); AT.toast("Soundscape: " + MODES[cfg.mode]); });
    })(ms[i]);
    var vol = box.querySelector("[data-at-ss-vol]");
    if (vol) vol.addEventListener("input", function () {
      setVolume(Number(vol.value) / 100);
      var v = box.querySelector("[data-at-ss-volv]"); if (v) v.textContent = Math.round(cfg.volume * 100) + "%";
    });
  }

  var palette = Object.keys(MODES).map(function (k) {
    return { id: "soundscape." + k, title: "Soundscape: " + MODES[k], subtitle: "WebAudio " + k + " ambience", keywords: "soundscape audio ambience noise " + k, icon: "SS",
      run: function () { cfg.mode = k; save(); start(); AT.toast("Soundscape: " + MODES[k]); } };
  });
  palette.push({ id: "soundscape.stop", title: "Soundscape: Stop", subtitle: "Silence the ambience", keywords: "soundscape stop silence audio", icon: "SS", run: function () { stop(); AT.toast("Soundscape off"); } });

  AT.soundscape = { start: start, stop: stop, set: set, setMode: setMode, setVolume: setVolume, modes: function () { return Object.keys(MODES); }, state: function () { return { on: running, mode: cfg.mode, volume: cfg.volume }; } };

  AT.addons.register({
    id: "soundscape", name: "Soundscape", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; teardown();
      if (ac) { try { ac.close(); } catch (e) {} ac = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
