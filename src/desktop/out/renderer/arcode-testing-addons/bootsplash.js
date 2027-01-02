/*
 * arcode-testing-addons/bootsplash.js
 * "Boot Splash" addon: a short title card on load — wordmark, thin progress
 * bar and a rune line — that fades away by itself. Replay on demand.
 * Overlay is pointer-events:none. State in localStorage["arcode:testing:bootsplash"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:bootsplash";
  var STYLE_ID = "at-style-bootsplash";
  var ROOT_ID = "at-bootsplash";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var root = null, t1 = 0, t2 = 0;

  function css() {
    return '#' + ROOT_ID + '{position:fixed;inset:0;z-index:95;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;' +
        'background:radial-gradient(900px 520px at 50% 42%,#101828,#04060a 72%);color:#e9eef8;pointer-events:none;' +
        'font-family:"Segoe UI",Roboto,sans-serif;transition:opacity .45s ease}' +
      '#' + ROOT_ID + '.out{opacity:0}' +
      '#' + ROOT_ID + ' .bs-mark{font-size:38px;letter-spacing:.42em;font-weight:200;text-transform:uppercase;padding-left:.42em}' +
      '#' + ROOT_ID + ' .bs-sub{font-size:11px;letter-spacing:.3em;text-transform:uppercase;color:#8ea3c4}' +
      '#' + ROOT_ID + ' .bs-bar{width:180px;height:2px;border-radius:2px;background:rgba(160,190,255,.18);overflow:hidden;margin-top:10px}' +
      '#' + ROOT_ID + ' .bs-bar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,var(--kit-accent,#d9a84e),#6ff2c1)}' +
      '@keyframes bs-fill{0%{width:0%}70%{width:82%}100%{width:100%}}' +
      '#' + ROOT_ID + ' .bs-bar i{animation:bs-fill 1.05s cubic-bezier(.2,.8,.3,1) forwards}' +
      '#' + ROOT_ID + ' .bs-runes{font-size:14px;letter-spacing:.55em;color:var(--kit-accent,#d9a84e);opacity:.6;margin-top:8px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="bootsplash"]'); if (b) render(b); }

  function remove() {
    clearTimeout(t1); clearTimeout(t2);
    if (root) { try { root.remove(); } catch (e) {} root = null; }
  }

  function play() {
    if (!on) return false;
    ensureStyle();
    remove();
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = '<div class="bs-mark">Arcode</div><div class="bs-sub">open source · 2027</div>' +
      '<div class="bs-bar"><i></i></div><div class="bs-runes">ᚨ ᚱ ᚲ ᛟ ᛞ ᛖ</div>';
    document.body.appendChild(root);
    t1 = setTimeout(function () { if (root) root.classList.add("out"); }, 1100);
    t2 = setTimeout(remove, 1600);
    return true;
  }

  function set(v) { on = !!v; if (!on) remove(); save(); repaint(); return on; }

  ensureStyle();
  if (on) play();

  function render(box) {
    box.innerHTML =
      '<div class="at-bs">' +
        '<div class="at-row at-row-gap"><b>Boot Splash</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-bs-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-bs-play>Replay</button>' +
          '<label class="at-switch" title="Title card on load"><input type="checkbox" aria-label="Title card on load" data-at-bs-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-addon-desc">Short title card on load: wordmark, thin progress bar, rune line, fades out in about 1.5 s. Replay any time.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-bs-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Boot Splash " + (on ? "on" : "off")); });
    var pb = box.querySelector("[data-at-bs-play]");
    if (pb) pb.addEventListener("click", function () { var was = on; on = true; play(); on = was; });
  }

  var palette = [
    { id: "bootsplash.play", title: "Boot Splash: Replay", subtitle: "Play the boot title card again", keywords: "boot splash start intro replay", icon: "BS", run: function () { var was = on; on = true; play(); on = was; } },
    { id: "bootsplash.toggle", title: "Boot Splash: Toggle", subtitle: "Enable or disable the boot title card", keywords: "boot splash toggle start intro", icon: "BS", run: function () { set(!on); AT.toast("Boot Splash " + (on ? "on" : "off")); } }
  ];

  AT.bootsplash = { play: play, set: set, enabled: function () { return on; }, isShowing: function () { return !!root; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "bootsplash", name: "Boot Splash", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; remove();
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
