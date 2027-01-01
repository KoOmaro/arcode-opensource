/*
 * arcode-testing-addons/runerunes.js
 * "Rune Runes" addon: Elder Futhark ornament layer — rune dividers above each
 * addon surface, a rune glyph strip in the addon loader header, and rune
 * state glyphs. All glyphs are aria-hidden so screen readers keep English.
 * State in localStorage["arcode:testing:runerunes"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runerunes";
  var STYLE_ID = "at-style-runerunes";
  var RUNES = ["ᚠ", "ᚢ", "ᚦ", "ᚨ", "ᚱ", "ᚲ", "ᚷ", "ᚹ", "ᚺ", "ᚾ", "ᛁ", "ᛃ", "ᛇ", "ᛈ", "ᛉ", "ᛊ", "ᛏ", "ᛒ", "ᛖ", "ᛗ", "ᛚ", "ᛜ", "ᛞ", "ᛟ"];
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var obs = null;
  var raf = 0;

  function css() {
    var q = 'html[data-at-runerunes="on"] ';
    return q + '.at-addon-surface{position:relative}' +
      q + '.at-addon-surface::after{content:"ᛟ ᚱ ᚲ";position:absolute;right:10px;bottom:6px;font-size:10px;letter-spacing:.35em;opacity:.28;pointer-events:none;color:var(--at-accent,#d9a84e)}' +
      q + '.at-panel-title::before{content:"ᛉ ";opacity:.55}' +
      q + '.at-panel-kicker::after{content:" ᛟ";opacity:.5}' +
      '.at-rn-strip{font-size:18px;letter-spacing:.22em;line-height:1.3;margin-top:6px;color:var(--at-accent,#d9a84e)}' +
      '.at-rn-strip span{opacity:.35;transition:opacity .15s}' +
      '.at-rn-strip span.on{opacity:1;text-shadow:0 0 10px var(--at-accent,#d9a84e)}' +
      '.at-rn-note{font-size:11px;color:var(--at-muted,#9aa4b2);margin-top:4px}';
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

  function stripHtml() {
    return '<div class="at-rn-strip" aria-hidden="true" data-at-rn-strip>' +
      RUNES.slice(0, 12).map(function (r, i) { return '<span data-at-rn-i="' + i + '">' + r + '</span>'; }).join(" ") +
      '</div>';
  }

  function light(i) {
    var st = document.querySelector('[data-at-rn-strip]');
    if (!st) return;
    var spans = st.querySelectorAll("span");
    for (var k = 0; k < spans.length; k++) spans[k].classList.toggle("on", k === (((i % spans.length) + spans.length) % spans.length));
  }

  function set(v) {
    on = !!v;
    if (on) document.documentElement.setAttribute("data-at-runerunes", "on");
    else document.documentElement.removeAttribute("data-at-runerunes");
    ensureStyle();
    save();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runerunes"]');
    if (b) render(b);
    return on;
  }

  ensureStyle();
  if (on) document.documentElement.setAttribute("data-at-runerunes", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-rn">' +
        '<div class="at-row at-row-gap"><b>Rune Runes</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-rn-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-rn-step>Step rune</button>' +
          '<label class="at-switch" title="Rune ornaments"><input type="checkbox" data-at-rn-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        stripHtml() +
        '<div class="at-rn-note">Elder Futhark glyphs are decorative only (aria-hidden). English labels stay readable.</div>' +
        '<div class="at-addon-desc">Rune dividers on surfaces and panels, plus a 12-rune glyph strip you can step through.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-rn-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Rune Runes " + (on ? "on" : "off")); });
    var step = box.querySelector("[data-at-rn-step]");
    if (step) step.addEventListener("click", function () {
      var i = Number(step.getAttribute("data-i") || "0") + 1;
      step.setAttribute("data-i", String(i));
      light(i);
    });
  }

  var palette = [
    {
      id: "runerunes.toggle",
      title: "Rune Runes: Toggle rune ornaments",
      subtitle: "Elder Futhark dividers and header glyphs",
      keywords: "rune runes futhark glyph ornament divider skin",
      icon: "RN",
      run: function () { set(!on); AT.toast("Rune Runes " + (on ? "on" : "off")); }
    }
  ];

  AT.runerunes = { glyphs: RUNES.slice(), set: set, light: light, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "runerunes",
    name: "Rune Runes",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      stopObserve();
      document.documentElement.removeAttribute("data-at-runerunes");
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });

  function schedule() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; }); }
  function observe() {
    if (obs) return;
    var root = document.getElementById("root");
    if (!root) return;
    obs = new MutationObserver(schedule);
    obs.observe(root, { childList: true, subtree: false });
  }
  function stopObserve() { if (obs) { try { obs.disconnect(); } catch (e) {} obs = null; } }
  observe();
})();
