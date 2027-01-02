/*
 * arcode-testing-addons/cursorfx.js
 * "Cursor FX" addon: click ripples and a soft cursor glow. A single layer on
 * <html data-at-cursorfx="on">; ripples are transient DOM nodes.
 * State in localStorage["arcode:testing:cursorfx"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:cursorfx";
  var STYLE_ID = "at-style-cursorfx";
  var on = true, ripples = true, glow = true;
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") {
      if (typeof raw.on === "boolean") on = raw.on;
      if (typeof raw.ripples === "boolean") ripples = raw.ripples;
      if (typeof raw.glow === "boolean") glow = raw.glow;
    }
  } catch (e) {}
  var glowEl = null;

  function css() {
    return '@keyframes at-cfx-rip{0%{transform:translate(-50%,-50%) scale(.2);opacity:.75}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}' +
      '.at-cfx-ripple{position:fixed;width:32px;height:32px;margin:0;border-radius:50%;pointer-events:none;z-index:9999;' +
        'border:2px solid rgba(217,168,78,.85);background:radial-gradient(circle,rgba(217,168,78,.25),transparent 65%);' +
        'animation:at-cfx-rip .55s ease-out forwards;transform:translate(-50%,-50%)}' +
      'html[data-at-cursorfx-glow="on"] body{cursor:crosshair}' +
      'html[data-at-cursorfx-glow="on"] a,html[data-at-cursorfx-glow="on"] button{cursor:pointer}' +
      '.at-cfx-glow{position:fixed;width:180px;height:180px;margin:0;border-radius:50%;pointer-events:none;z-index:0;' +
        'background:radial-gradient(circle,rgba(120,190,255,.16),transparent 70%);transform:translate(-50%,-50%);transition:opacity .2s}' +
      '.at-cfx-row{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ on: on, ripples: ripples, glow: glow })); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="cursorfx"]'); if (b) render(b); }
  function reduced() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  function onDown(e) {
    if (!on || !ripples || reduced()) return;
    if (e.button != null && e.button !== 0) return;
    var r = document.createElement("span");
    r.className = "at-cfx-ripple";
    r.style.left = (e.clientX || 0) + "px";
    r.style.top = (e.clientY || 0) + "px";
    document.body.appendChild(r);
    setTimeout(function () { try { r.remove(); } catch (err) {} }, 600);
    AT.__cfxRipples = (AT.__cfxRipples || 0) + 1;
  }
  function onMove(e) {
    if (!on || !glow) return;
    if (!glowEl) return;
    glowEl.style.left = (e.clientX || 0) + "px";
    glowEl.style.top = (e.clientY || 0) + "px";
  }
  function ensureGlow() {
    if (!glow) { if (glowEl) { glowEl.remove(); glowEl = null; } document.documentElement.removeAttribute("data-at-cursorfx-glow"); return; }
    if (!glowEl) {
      glowEl = document.createElement("div");
      glowEl.className = "at-cfx-glow";
      glowEl.setAttribute("aria-hidden", "true");
      document.body.appendChild(glowEl);
    }
    document.documentElement.setAttribute("data-at-cursorfx-glow", "on");
  }

  function apply() {
    if (on) document.documentElement.setAttribute("data-at-cursorfx", "on"); else document.documentElement.removeAttribute("data-at-cursorfx");
    ensureStyle(); save();
    if (!on && glowEl) { glowEl.remove(); glowEl = null; }
    if (on) ensureGlow(); else document.documentElement.removeAttribute("data-at-cursorfx-glow");
    repaint();
  }

  function set(v) { on = !!v; apply(); return on; }
  function setPart(part, v) { if (part === "ripples") ripples = !!v; if (part === "glow") glow = !!v; apply(); return { ripples: ripples, glow: glow }; }
  function burst(x, y) { onDown({ clientX: x, clientY: y, button: 0 }); return true; }

  ensureStyle();
  document.addEventListener("pointerdown", onDown, true);
  document.addEventListener("pointermove", onMove, true);
  if (on) document.documentElement.setAttribute("data-at-cursorfx", "on");
  if (on && glow) ensureGlow();

  function render(box) {
    box.innerHTML =
      '<div class="at-cfx">' +
        '<div class="at-row at-row-gap"><b>Cursor FX</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-cfx-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Click ripples + glow"><input type="checkbox" aria-label="Click ripples + glow" data-at-cfx-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-cfx-row">' +
          '<label class="at-check"><input type="checkbox" aria-label="click ripples" data-at-cfx-rip' + (ripples ? " checked" : "") + ' /> click ripples</label>' +
          '<label class="at-check"><input type="checkbox" aria-label="cursor glow" data-at-cfx-glow' + (glow ? " checked" : "") + ' /> cursor glow</label>' +
          '<button type="button" class="at-btn at-btn-s" data-at-cfx-burst>Test ripple</button>' +
        '</div>' +
        '<div class="at-addon-desc">Gold click ripples and a soft glow that follows the cursor.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-cfx-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Cursor FX " + (on ? "on" : "off")); });
    var rp = box.querySelector("[data-at-cfx-rip]");
    if (rp) rp.addEventListener("change", function () { setPart("ripples", rp.checked); });
    var gl = box.querySelector("[data-at-cfx-glow]");
    if (gl) gl.addEventListener("change", function () { setPart("glow", gl.checked); });
    var bt = box.querySelector("[data-at-cfx-burst]");
    if (bt) bt.addEventListener("click", function () { var r = bt.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2); AT.toast("Ripple fired"); });
  }

  var palette = [
    { id: "cursorfx.toggle", title: "Cursor FX: Toggle click ripples", subtitle: "Ripples on click and a cursor glow", keywords: "cursor fx ripple glow click pointer", icon: "CX", run: function () { set(!on); AT.toast("Cursor FX " + (on ? "on" : "off")); } },
    { id: "cursorfx.burst", title: "Cursor FX: Test ripple", subtitle: "Fire a ripple at the centre of the screen", keywords: "cursor fx ripple test burst", icon: "CX", run: function () { burst(Math.round((window.innerWidth || 800) / 2), Math.round((window.innerHeight || 600) / 2)); AT.toast("Ripple fired"); } }
  ];

  AT.cursorfx = { set: set, setPart: setPart, burst: burst, enabled: function () { return on; }, parts: function () { return { ripples: ripples, glow: glow }; }, ripplesFired: function () { return AT.__cfxRipples || 0; } };

  AT.addons.register({
    id: "cursorfx", name: "Cursor FX", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.documentElement.removeAttribute("data-at-cursorfx");
      document.documentElement.removeAttribute("data-at-cursorfx-glow");
      if (glowEl) { glowEl.remove(); glowEl = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
