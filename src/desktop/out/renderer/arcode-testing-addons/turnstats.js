/*
 * arcode-testing-addons/turnstats.js
 * "Turn Stats" addon: a session chip in the composer header area showing
 * user/agent turns, elapsed time, and characters in/out. Updates on a slow
 * poll. State in localStorage["arcode:testing:turnstats"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:turnstats";
  var STYLE_ID = "at-style-turnstats";
  var CHIP_ID = "at-turn-stats";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var chip = null, poll = 0, t0 = Date.now();

  function css() {
    return '#' + CHIP_ID + '{display:inline-flex;align-items:center;gap:8px;margin-left:8px;padding:2px 9px;border-radius:999px;' +
        'font:10px/1.5 ui-monospace,Consolas,monospace;color:#9fb4d6;background:rgba(10,14,22,.72);border:1px solid rgba(160,190,255,.18);' +
        'vertical-align:middle;white-space:nowrap}' +
      '#' + CHIP_ID + ' b{color:#e6edf7;font-weight:600}' +
      '#' + CHIP_ID + ' i{width:6px;height:6px;border-radius:50%;background:#5fd4ff;display:inline-block}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }

  function stats() {
    var u = document.querySelectorAll('[data-component="user-message"]').length;
    var a = document.querySelectorAll('[data-component="session-turn"]').length;
    var cin = 0, cout = 0;
    var us = document.querySelectorAll('[data-component="user-message"]');
    for (var i = 0; i < us.length; i++) cin += (us[i].innerText || "").length;
    var as = document.querySelectorAll('[data-component="session-turn"]');
    for (var j = 0; j < as.length; j++) cout += (as[j].innerText || "").length;
    var secs = Math.max(0, Math.floor((Date.now() - t0) / 1000));
    return { user: u, agent: a, elapsed: secs, charsIn: cin, charsOut: cout };
  }
  function fmt(secs) {
    var m = Math.floor(secs / 60), s = secs % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function paint() {
    if (!on) return;
    var st = stats();
    if (!chip) {
      var host = document.querySelector('[data-component="composer"]');
      if (!host) return;
      chip = document.createElement("span");
      chip.id = CHIP_ID;
      chip.setAttribute("aria-hidden", "true");
      host.parentNode.insertBefore(chip, host);
    }
    chip.innerHTML = '<i></i><span><b>' + st.user + '</b>u · <b>' + st.agent + '</b>a</span><span>' + fmt(st.elapsed) + '</span><span><b>' + st.charsIn + '</b>/<b>' + st.charsOut + '</b> ch</span>';
  }
  function start() { if (!poll) { poll = setInterval(paint, 1500); } ensureStyle(); paint(); }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } if (chip) { chip.remove(); chip = null; } }
  function reset() { t0 = Date.now(); paint(); return true; }
  function set(v) { on = !!v; save(); if (on) start(); else stop(); repaint(); return on; }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="turnstats"]'); if (b) render(b); }

  ensureStyle();
  if (on) start();

  function render(box) {
    var st = stats();
    box.innerHTML =
      '<div class="at-tsx">' +
        '<div class="at-row at-row-gap"><b>Turn Stats</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-tsx-chip>' + (on ? "on" : "off") + '</span>' +
          '<span class="at-chip" data-tone="muted"><span data-at-tsx-n>' + st.user + 'u · ' + st.agent + 'a</span></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-tsx-reset>Reset clock</button>' +
          '<label class="at-switch" title="Session chip"><input type="checkbox" aria-label="Session chip" data-at-tsx-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-addon-desc">Chip above the composer: user / agent turns, elapsed clock, chars in / out for the session.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-tsx-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Turn Stats " + (on ? "on" : "off")); });
    var rs = box.querySelector("[data-at-tsx-reset]");
    if (rs) rs.addEventListener("click", function () { reset(); AT.toast("Turn Stats clock reset"); });
  }

  var palette = [
    { id: "turnstats.toggle", title: "Turn Stats: Toggle session chip", subtitle: "Turns, elapsed time, chars in/out", keywords: "turn stats counter elapsed tokens chars", icon: "TN", run: function () { set(!on); AT.toast("Turn Stats " + (on ? "on" : "off")); } },
    { id: "turnstats.reset", title: "Turn Stats: Reset clock", subtitle: "Restart the elapsed timer", keywords: "turn stats reset clock timer", icon: "TN", run: function () { reset(); AT.toast("Turn Stats clock reset"); } }
  ];

  AT.turnstats = { stats: stats, reset: reset, set: set, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "turnstats", name: "Turn Stats", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; stop(); var el = document.getElementById(STYLE_ID); if (el) el.remove(); }
  });
})();
