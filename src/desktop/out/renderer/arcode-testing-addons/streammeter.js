/*
 * arcode-testing-addons/streammeter.js
 * "Stream Meter" addon: a small floating gauge showing live chars/sec while
 * the agent streams a reply, plus a session peak. Polls the last session
 * turn; idle after 1.5 s. State in localStorage["arcode:testing:streammeter"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:streammeter";
  var STYLE_ID = "at-style-streammeter";
  var BOX_ID = "at-stream-meter";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var el = null, poll = 0, lastLen = -1, lastT = 0, cps = 0, peak = 0, active = false;

  function css() {
    return '#' + BOX_ID + '{position:fixed;right:12px;bottom:calc(58px + var(--at-rh-h,0px));z-index:56;display:flex;align-items:center;gap:8px;padding:4px 10px;' +
        'border-radius:999px;background:rgba(8,12,20,.88);border:1px solid rgba(160,190,255,.22);font:11px/1.4 ui-monospace,Consolas,monospace;color:#9fb4d6;' +
        'pointer-events:none;transition:opacity .25s}' +
      '#' + BOX_ID + '.at-sm-idle{opacity:.45}' +
      '#' + BOX_ID + ' b{color:#e6edf7}' +
      '#' + BOX_ID + ' .at-sm-bar{width:64px;height:4px;border-radius:2px;background:rgba(160,190,255,.15);overflow:hidden}' +
      '#' + BOX_ID + ' .at-sm-bar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#5fd4ff,#6ff2c1);transition:width .2s}';
  }
  function ensureStyle() {
    var s = document.getElementById(STYLE_ID);
    if (!s) { s = document.createElement("style"); s.id = STYLE_ID; (document.head || document.documentElement).appendChild(s); }
    s.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function lastTurnLen() {
    var t = document.querySelectorAll('[data-component="session-turn"]');
    if (!t.length) return 0;
    return (t[t.length - 1].innerText || t[t.length - 1].textContent || "").length;
  }
  function sample() {
    if (!on) return;
    var len = lastTurnLen();
    var now = Date.now();
    if (lastLen >= 0 && len > lastLen) {
      var dt = Math.max(100, now - lastT);
      var inst = ((len - lastLen) * 1000) / dt;
      cps = Math.round(cps * 0.45 + inst * 0.55);
      if (cps > peak) peak = cps;
      active = true;
    } else if (now - lastT > 1500) {
      cps = Math.round(cps * 0.6);
      if (cps < 5) { cps = 0; active = false; }
    }
    lastLen = len; lastT = now;
    paint();
  }
  function paint() {
    if (!el) return;
    el.classList.toggle("at-sm-idle", !active);
    var q = el.querySelector("[data-sm-cps]"); if (q) q.textContent = String(cps);
    var p = el.querySelector("[data-sm-peak]"); if (p) p.textContent = String(peak);
    var b = el.querySelector("[data-sm-bar]"); if (b) b.style.width = Math.min(100, Math.round((cps / 400) * 100)) + "%";
  }
  function build() {
    ensureStyle();
    if (el) return el;
    el = document.createElement("div");
    el.id = BOX_ID;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<span><b data-sm-cps>0</b> c/s</span><span class="at-sm-bar"><i data-sm-bar></i></span><span>peak <b data-sm-peak>0</b></span>';
    document.body.appendChild(el);
    return el;
  }
  function start() {
    if (poll) return;
    build(); poll = setInterval(sample, 250);
  }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } }
  function set(v) {
    on = !!v; save();
    if (on) start(); else { stop(); if (el) el.remove(); el = null; cps = 0; active = false; lastLen = -1; }
    repaint();
    return on;
  }
  function resetPeak() { peak = 0; paint(); return peak; }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="streammeter"]'); if (b) render(b); }

  ensureStyle();
  if (on) start();

  function render(box) {
    box.innerHTML =
      '<div class="at-sm">' +
        '<div class="at-row at-row-gap"><b>Stream Meter</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-sm-chip>' + (on ? "on" : "off") + '</span>' +
          '<span class="at-chip" data-tone="muted"><span data-at-sm-cps>0</span> c/s · peak <span data-at-sm-peak>' + peak + '</span></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-sm-peak>Reset peak</button>' +
          '<label class="at-switch" title="Live streaming gauge"><input type="checkbox" aria-label="Live streaming gauge" data-at-sm-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-addon-desc">Floating gauge: live chars/sec while a reply streams, plus the session peak. Idles to a dim chip.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-sm-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Stream Meter " + (on ? "on" : "off")); });
    var pk = box.querySelector("[data-at-sm-peak]");
    if (pk) pk.addEventListener("click", function () { resetPeak(); AT.toast("Peak reset"); });
    var a = box.querySelector("[data-at-sm-cps]"); if (a && a.tagName === "SPAN") a.textContent = String(cps);
    var b2 = box.querySelector("[data-at-sm-peak]"); if (b2 && b2.tagName === "SPAN") b2.textContent = String(peak);
  }

  var palette = [
    { id: "streammeter.toggle", title: "Stream Meter: Toggle gauge", subtitle: "Live chars/sec gauge while a reply streams", keywords: "stream meter speed tokens cps gauge", icon: "SM", run: function () { set(!on); AT.toast("Stream Meter " + (on ? "on" : "off")); } },
    { id: "streammeter.peak", title: "Stream Meter: Reset peak", subtitle: "Zero the session peak", keywords: "stream meter peak reset", icon: "SM", run: function () { resetPeak(); AT.toast("Peak reset"); } }
  ];

  AT.streammeter = { set: set, sample: sample, resetPeak: resetPeak, state: function () { return { on: on, cps: cps, peak: peak, active: active }; }, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "streammeter", name: "Stream Meter", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; stop(); if (el) { el.remove(); el = null; } var s = document.getElementById(STYLE_ID); if (s) s.remove(); }
  });
})();
