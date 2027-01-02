/*
 * arcode-testing-addons/runehud.js
 * "Rune HUD" addon: a slim bottom status bar with clock, queue depth,
 * fuel percentage and live stream speed. Toggle with the surface switch or
 * the palette command. State in localStorage["arcode:testing:runehud"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runehud";
  var STYLE_ID = "at-style-runehud";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var bar = null;
  var tick = 0;
  var lastStream = 0;

  function css() {
    return '#at-runehud{position:fixed;left:0;right:0;bottom:0;height:24px;display:flex;align-items:center;gap:14px;padding:0 12px;' +
      'font:11px/1 ui-monospace,Consolas,monospace;letter-spacing:.04em;color:var(--kit-text-muted,#9aa4b2);' +
      'background:linear-gradient(180deg,rgba(10,12,18,.92),rgba(6,8,12,.97));border-top:1px solid var(--kit-border-base,#2a3140);' +
      'z-index:60;pointer-events:none;user-select:none}' +
      '#at-runehud b{color:var(--kit-text-base,#e6edf7);font-weight:600}' +
      '#at-runehud .rh-dot{width:7px;height:7px;border-radius:50%;background:#5fd48a;display:inline-block;margin-right:4px}' +
      '#at-runehud .rh-live{width:7px;height:7px;border-radius:50%;background:#ffcc4d;display:inline-block;opacity:0;transition:opacity .2s}' +
      '#at-runehud .rh-live.on{opacity:1;animation:rh-pulse 1s ease-in-out infinite}' +
      '@keyframes rh-pulse{0%,100%{opacity:.35}50%{opacity:1}}' +
      'body.at-rh-on{--at-rh-h:24px}' +
      'body.at-rh-on .oc-toolbar{bottom:24px}' +
      'body.at-rh-on #ui-bar{bottom:24px}' +
      'body.at-rh-on #root{padding-bottom:calc(var(--oc-toolbar-height,48px) + 24px)}' +
      'body.at-rh-on #ui-toast{bottom:76px}' +
      '.at-rh-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}' +
      '.at-rh-row .at-chip{font-family:ui-monospace,Consolas,monospace}';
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

  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }

  function ensureBar() {
    if (!on) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "at-runehud";
      bar.setAttribute("aria-hidden", "true");
      bar.innerHTML = '<span data-rh-spring>ᛟᚱᚲ</span>' +
        '<span><b data-rh-clock>--:--</b></span>' +
        '<span>queue <b data-rh-queue>0</b></span>' +
        '<span>fuel <b data-rh-fuel>--</b>%</span>' +
        '<span><i class="rh-live" data-rh-live></i><b data-rh-speed>idle</b></span>' +
        '<span style="flex:1 1 auto"></span>' +
        '<span data-rh-theme></span>';
      document.body.appendChild(bar);
    }
    bar.hidden = false;
    document.body.classList.add("at-rh-on");
  }

  function hideBar() {
    if (bar) bar.hidden = true;
    document.body.classList.remove("at-rh-on");
  }

  function fuelPct() {
    try {
      var f = AT.getFuel && AT.getFuel();
      if (!f) return "--";
      var n = f.used != null && f.limit ? Math.round(100 - (f.used / f.limit) * 100) : (f.remaining != null && f.limit ? Math.round((f.remaining / f.limit) * 100) : null);
      return n == null ? "--" : String(Math.max(0, Math.min(100, n)));
    } catch (e) { return "--"; }
  }

  function paint() {
    if (!on || !bar) return;
    var c = new Date();
    var clock = (c.getHours() < 10 ? "0" : "") + c.getHours() + ":" + (c.getMinutes() < 10 ? "0" : "") + c.getMinutes();
    var qc = document.querySelector("[data-rh-clock]"); if (qc) qc.textContent = clock;
    var qn = document.querySelector("[data-rh-queue]"); if (qn) qn.textContent = String((AT.queue && AT.queue.list ? AT.queue.list().length : 0));
    var qf = document.querySelector("[data-rh-fuel]"); if (qf) qf.textContent = fuelPct();
    var qs = document.querySelector("[data-rh-speed]");
    var ql = document.querySelector("[data-rh-live]");
    var bodyNow = (document.body.innerText || "").length;
    var stream = 0;
    try {
      var t = document.querySelectorAll('[data-component="session-turn"]');
      if (t.length) stream = t[t.length - 1].innerText.length;
    } catch (e) {}
    var busy = false;
    try {
      var form = document.querySelector('[data-component="composer"]');
      busy = !!form && !form.querySelector('button[aria-label="Send"]');
    } catch (e) {}
    if (qs) qs.textContent = busy ? "streaming" : "idle";
    if (ql) ql.classList.toggle("on", busy);
  }

  function startClock() {
    if (tick) return;
    tick = setInterval(paint, 1000);
    paint();
  }
  function stopClock() { if (tick) { clearInterval(tick); tick = 0; } }

  function set(v) {
    on = !!v;
    ensureStyle();
    save();
    if (on) { ensureBar(); startClock(); }
    else { stopClock(); hideBar(); }
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runehud"]');
    if (b) render(b);
    return on;
  }

  ensureStyle();
  if (on) { ensureBar(); startClock(); }

  function render(box) {
    box.innerHTML =
      '<div class="at-rh">' +
        '<div class="at-row at-row-gap"><b>Rune HUD</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-rh-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Bottom status bar"><input type="checkbox" aria-label="Bottom status bar" data-at-rh-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-rh-row"><span class="at-chip">clock</span><span class="at-chip">queue depth</span><span class="at-chip">fuel %</span><span class="at-chip">stream speed</span></div>' +
        '<div class="at-addon-desc">Slim bottom bar: clock, queue count, fuel percentage and idle/streaming indicator.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-rh-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Rune HUD " + (on ? "on" : "off")); });
  }

  var palette = [
    {
      id: "runehud.toggle",
      title: "Rune HUD: Toggle status bar",
      subtitle: "Bottom bar: clock, queue, fuel, streaming state",
      keywords: "rune hud status bar clock queue fuel skin",
      icon: "RH",
      run: function () { set(!on); AT.toast("Rune HUD " + (on ? "on" : "off")); }
    }
  ];

  AT.runehud = { set: set, paint: paint, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "runehud",
    name: "Rune HUD",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      stopClock();
      hideBar();
      if (bar) { bar.remove(); bar = null; }
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
