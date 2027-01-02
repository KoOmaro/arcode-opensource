/*
 * arcode-testing-addons/readingruler.js
 * "Reading Ruler" addon: a translucent horizontal band that follows the
 * cursor down the page to keep the eye on one line of a long answer. Pure
 * CSS layer on <html data-at-readingruler="on"> over a fixed div.
 * State in localStorage["arcode:testing:readingruler"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:readingruler";
  var STYLE_ID = "at-style-readingruler";
  var BAND_ID = "at-reading-ruler";
  var on = false, height = 36;
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") {
      if (typeof raw.on === "boolean") on = raw.on;
      if (typeof raw.height === "number" && raw.height >= 18) height = Math.min(120, raw.height);
    }
  } catch (e) {}
  var band = null, raf = 0, px = 0, py = 0;

  function css() {
    return '#' + BAND_ID + '{position:fixed;left:0;right:0;height:' + height + 'px;pointer-events:none;z-index:3;' +
        'background:linear-gradient(180deg,rgba(95,212,255,.07),rgba(95,212,255,.03));' +
        'border-top:1px solid rgba(95,212,255,.28);border-bottom:1px solid rgba(95,212,255,.28);' +
        'box-shadow:0 0 0 1px rgba(95,212,255,.05) inset;transition:opacity .2s;opacity:0}' +
      '#' + BAND_ID + '.on{opacity:1}' +
      '.at-rr-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ on: on, height: height })); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="readingruler"]'); if (b) render(b); }

  function ensureBand() {
    ensureStyle();
    if (!band) {
      band = document.createElement("div");
      band.id = BAND_ID;
      band.setAttribute("aria-hidden", "true");
      document.body.appendChild(band);
    }
    band.style.height = height + "px";
    band.classList.toggle("on", !!on);
    return band;
  }
  function place() {
    raf = 0;
    if (!band || !on) return;
    band.style.top = Math.max(0, Math.round(py - height / 2)) + "px";
  }
  function onMove(e) {
    px = e.clientX; py = e.clientY;
    if (on && !raf) raf = requestAnimationFrame(place);
  }
  function set(v) {
    on = !!v; save();
    if (on) { ensureBand(); place(); } else if (band) band.classList.remove("on");
    repaint(); return on;
  }
  function setHeight(n) {
    height = Math.max(18, Math.min(120, Number(n) || 36));
    save();
    if (band) { ensureStyle(); band.style.height = height + "px"; place(); }
    repaint(); return height;
  }

  ensureStyle();
  window.addEventListener("pointermove", onMove, true);
  if (on) ensureBand();

  function render(box) {
    box.innerHTML =
      '<div class="at-rr">' +
        '<div class="at-row at-row-gap"><b>Reading Ruler</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-rr-chip>' + (on ? height + "px" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Cursor-following band"><input type="checkbox" aria-label="Cursor-following band" data-at-rr-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-rr-row"><span class="at-hint">height</span>' +
          '<input type="range" min="18" max="120" step="6" value="' + height + '" data-at-rr-h style="flex:1 1 120px" />' +
          '<span class="at-hint" data-at-rr-hv>' + height + 'px</span></div>' +
        '<div class="at-addon-desc">A translucent band follows the cursor across the window so the eye tracks one line of a long answer.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-rr-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Reading Ruler " + (on ? "on" : "off")); });
    var rg = box.querySelector("[data-at-rr-h]");
    if (rg) rg.addEventListener("input", function () { setHeight(Number(rg.value)); var v = box.querySelector("[data-at-rr-hv]"); if (v) v.textContent = height + "px"; });
  }

  var palette = [
    { id: "readingruler.toggle", title: "Reading Ruler: Toggle band", subtitle: "Horizontal band that follows the cursor", keywords: "reading ruler guide line focus band", icon: "RR", run: function () { set(!on); AT.toast("Reading Ruler " + (on ? "on" : "off")); } }
  ];

  AT.readingruler = { set: set, setHeight: setHeight, enabled: function () { return on; }, height: function () { return height; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "readingruler", name: "Reading Ruler", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      window.removeEventListener("pointermove", onMove, true);
      if (raf) cancelAnimationFrame(raf);
      if (band) { band.remove(); band = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
