/*
 * arcode-testing-addons/idlescreen.js
 * "Idle Screen" addon: after N minutes with no pointer or keyboard input, a
 * full-screen clock overlay (screensaver) fades in. Any input wakes the app.
 * State in localStorage["arcode:testing:idlescreen"] = { on, minutes }.
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:idlescreen";
  var STYLE_ID = "at-style-idlescreen";
  var ROOT_ID = "at-idlescreen";
  var CHOICES = [1, 5, 10, 30];
  var cfg = { on: true, minutes: 10 };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") {
      if (typeof raw.on === "boolean") cfg.on = raw.on;
      if (typeof raw.minutes === "number" && raw.minutes >= 1) cfg.minutes = raw.minutes;
    }
  } catch (e) {}
  var root = null, active = false, timer = 0, last = Date.now();

  function css() {
    return '#' + ROOT_ID + '{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;' +
        'background:radial-gradient(900px 500px at 50% 45%,rgba(18,26,40,.92),rgba(3,5,9,.97));color:#e9eef8;' +
        'font-family:"Segoe UI",Roboto,sans-serif;opacity:0;transition:opacity .5s ease;pointer-events:none}' +
      '#' + ROOT_ID + '.on{opacity:1}' +
      '#' + ROOT_ID + ' .is-clock{font-size:84px;font-weight:200;letter-spacing:.06em;font-variant-numeric:tabular-nums;line-height:1;' +
        'text-shadow:0 0 40px rgba(120,190,255,.25)}' +
      '#' + ROOT_ID + ' .is-date{font-size:14px;letter-spacing:.22em;text-transform:uppercase;color:#8ea3c4}' +
      '#' + ROOT_ID + ' .is-runes{font-size:22px;letter-spacing:.5em;color:var(--kit-accent,#d9a84e);opacity:.55;margin-top:10px}' +
      '#' + ROOT_ID + ' .is-hint{font-size:11px;color:#5d7394;margin-top:6px;letter-spacing:.08em}' +
      '.at-is-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="idlescreen"]'); if (b) render(b); }

  function paintClock() {
    if (!root) return;
    var d = new Date();
    var hh = d.getHours(), mm = d.getMinutes();
    var clk = root.querySelector(".is-clock");
    if (clk) clk.textContent = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
    var dt = root.querySelector(".is-date");
    if (dt) {
      try { dt.textContent = d.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }); }
      catch (e) { dt.textContent = d.toDateString(); }
    }
  }

  function show() {
    if (active || !cfg.on) return false;
    ensureStyle();
    if (root) root.remove();
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = '<div class="is-clock">--:--</div><div class="is-date"></div>' +
      '<div class="is-runes">ᛟ ᚱ ᚲ ᛉ</div><div class="is-hint">move the pointer or press a key to wake</div>';
    document.body.appendChild(root);
    paintClock();
    void root.offsetWidth;
    root.classList.add("on");
    active = true;
    return true;
  }
  function wake() {
    last = Date.now();
    if (!active) return false;
    active = false;
    if (root) { root.classList.remove("on"); var r = root; root = null; setTimeout(function () { try { r.remove(); } catch (e) {} }, 520); }
    return true;
  }
  function onInput() { last = Date.now(); if (active) wake(); }

  function tick() {
    if (!cfg.on) return;
    if (active) { paintClock(); return; }
    if (Date.now() - last >= cfg.minutes * 60000) show();
  }

  function start() { if (!timer) timer = setInterval(tick, 4000); }
  function stop() { if (timer) { clearInterval(timer); timer = 0; } wake(); }

  function set(v) {
    cfg.on = !!v;
    if (cfg.on) start(); else stop();
    save(); repaint();
    return cfg.on;
  }
  function setMinutes(n) {
    n = Number(n);
    if (!(n >= 1)) return cfg.minutes;
    cfg.minutes = Math.min(240, n);
    save(); repaint();
    return cfg.minutes;
  }

  ensureStyle();
  window.addEventListener("pointermove", onInput, true);
  window.addEventListener("pointerdown", onInput, true);
  window.addEventListener("keydown", onInput, true);
  window.addEventListener("wheel", onInput, { capture: true, passive: true });
  if (cfg.on) start();

  function render(box) {
    box.innerHTML =
      '<div class="at-is">' +
        '<div class="at-row at-row-gap"><b>Idle Screen</b>' +
          '<span class="at-chip" data-tone="' + (cfg.on ? "ok" : "muted") + '" data-at-is-chip>' + (cfg.on ? cfg.minutes + " min" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-is-preview>Preview</button>' +
          '<label class="at-switch" title="Idle clock overlay"><input type="checkbox" aria-label="Idle clock overlay" data-at-is-on' + (cfg.on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-is-row">' + CHOICES.map(function (m) {
          return '<button type="button" class="at-btn at-btn-s" data-at-is-min="' + m + '">' + m + ' min</button>';
        }).join("") + '</div>' +
        '<div class="at-addon-desc">After the chosen idle time, a full-screen clock fades in. Any pointer or key input wakes the app.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-is-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Idle Screen " + (cfg.on ? "on" : "off")); });
    var ms = box.querySelectorAll("[data-at-is-min]");
    for (var i = 0; i < ms.length; i++) (function (b) {
      b.addEventListener("click", function () { setMinutes(Number(b.getAttribute("data-at-is-min"))); AT.toast("Idle after " + cfg.minutes + " min"); });
    })(ms[i]);
    var pv = box.querySelector("[data-at-is-preview]");
    if (pv) pv.addEventListener("click", function () { show(); setTimeout(wake, 1600); });
  }

  var palette = [
    { id: "idlescreen.toggle", title: "Idle Screen: Toggle clock overlay", subtitle: "Full-screen clock after idle time", keywords: "idle screen saver clock screensaver away", icon: "IS", run: function () { set(!cfg.on); AT.toast("Idle Screen " + (cfg.on ? "on" : "off")); } },
    { id: "idlescreen.preview", title: "Idle Screen: Preview", subtitle: "Show the clock overlay for a moment", keywords: "idle screen preview clock", icon: "IS", run: function () { show(); setTimeout(wake, 1600); } }
  ];

  AT.idlescreen = { set: set, setMinutes: setMinutes, show: show, wake: wake, enabled: function () { return cfg.on; }, isActive: function () { return active; }, minutes: function () { return cfg.minutes; }, toggle: function () { return set(!cfg.on); } };

  AT.addons.register({
    id: "idlescreen", name: "Idle Screen", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      window.removeEventListener("pointermove", onInput, true);
      window.removeEventListener("pointerdown", onInput, true);
      window.removeEventListener("keydown", onInput, true);
      window.removeEventListener("wheel", onInput, true);
      if (root) { root.remove(); root = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
