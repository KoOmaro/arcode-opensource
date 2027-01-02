/*
 * arcode-testing-addons/crtmode.js
 * "CRT Mode" addon: scanlines, vignette and a soft phosphor glow over the
 * whole UI. Pure overlay — pointer-events none. Respects reduced motion.
 * State in localStorage["arcode:testing:crtmode"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:crtmode";
  var STYLE_ID = "at-style-crtmode";
  var on = true, strength = 1;
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") { if (typeof raw.on === "boolean") on = raw.on; if (typeof raw.strength === "number") strength = Math.max(1, Math.min(3, raw.strength)); }
  } catch (e) {}

  function css() {
    var a = [0.10, 0.16, 0.22][strength - 1] || 0.16;
    var q = 'html[data-at-crtmode="on"] ';
    return q + 'body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:9991;' +
        'background:repeating-linear-gradient(0deg,rgba(0,0,0,' + a + ') 0 1px,transparent 1px 3px),' +
        'radial-gradient(120% 120% at 50% 50%,transparent 55%,rgba(0,0,0,' + (a * 3).toFixed(2) + ') 100%);' +
      '}' +
      q + 'body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:9990;' +
        'box-shadow:inset 0 0 90px rgba(80,255,160,.06);' +
      '}' +
      q + '*{text-shadow:0 0 1px rgba(120,255,180,.14)}' +
      '@media (prefers-reduced-motion: reduce){' + q + 'body::after{background:repeating-linear-gradient(0deg,rgba(0,0,0,' + a + ') 0 1px,transparent 1px 3px)}}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ on: on, strength: strength })); } catch (e) {} }
  function apply() { if (on) document.documentElement.setAttribute("data-at-crtmode", "on"); else document.documentElement.removeAttribute("data-at-crtmode"); ensureStyle(); save(); repaint(); }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="crtmode"]'); if (b) render(b); }
  function set(v) { on = !!v; apply(); return on; }
  function setStrength(n) { strength = Math.max(1, Math.min(3, Number(n) || 1)); apply(); return strength; }

  ensureStyle();
  if (on) document.documentElement.setAttribute("data-at-crtmode", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-crt">' +
        '<div class="at-row at-row-gap"><b>CRT Mode</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-crt-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Scanline overlay"><input type="checkbox" aria-label="Scanline overlay" data-at-crt-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-row at-row-gap" style="margin-top:6px"><span class="at-hint">strength</span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-crt-s="1">1</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-crt-s="2">2</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-crt-s="3">3</button>' +
          '<span class="at-hint" data-at-crt-sv>' + strength + '</span></div>' +
        '<div class="at-addon-desc">Scanlines, vignette and soft phosphor glow over the whole UI.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-crt-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("CRT Mode " + (on ? "on" : "off")); });
    var ss = box.querySelectorAll("[data-at-crt-s]");
    for (var i = 0; i < ss.length; i++) (function (b) { b.addEventListener("click", function () { setStrength(Number(b.getAttribute("data-at-crt-s"))); var v = box.querySelector("[data-at-crt-sv]"); if (v) v.textContent = String(strength); AT.toast("CRT strength " + strength); }); })(ss[i]);
  }

  var palette = [
    { id: "crtmode.toggle", title: "CRT Mode: Toggle scanlines", subtitle: "Scanlines, vignette, phosphor glow", keywords: "crt scanline retro monitor overlay", icon: "CR", run: function () { set(!on); AT.toast("CRT Mode " + (on ? "on" : "off")); } }
  ];

  AT.crtmode = { set: set, setStrength: setStrength, enabled: function () { return on; }, strength: function () { return strength; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "crtmode", name: "CRT Mode", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; document.documentElement.removeAttribute("data-at-crtmode"); var el = document.getElementById(STYLE_ID); if (el) el.remove(); }
  });
})();
