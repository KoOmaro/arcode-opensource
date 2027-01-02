/*
 * arcode-testing-addons/runemotion.js
 * "Rune Motion" addon: spring-feel entrances for panels, addon surfaces and
 * toasts via a single CSS layer; honours prefers-reduced-motion.
 * State in localStorage["arcode:testing:runemotion"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runemotion";
  var STYLE_ID = "at-style-runemotion";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}

  function css() {
    var q = 'html[data-at-runemotion="on"] ';
    return '@keyframes at-rm-in{0%{opacity:0;transform:translateY(6px) scale(.985)}55%{opacity:1;transform:translateY(-2px) scale(1.004)}80%{transform:translateY(1px) scale(.999)}100%{opacity:1;transform:none}}' +
      '@keyframes at-rm-pop{0%{opacity:0;transform:scale(.94)}70%{opacity:1;transform:scale(1.02)}100%{transform:none}}' +
      q + '.at-panel,' + q + '#at-palette-wrap{animation:at-rm-pop .24s cubic-bezier(.2,.9,.25,1) both}' +
      q + '.at-addon-surface{animation:at-rm-in .26s cubic-bezier(.2,.9,.25,1) both}' +
      q + '.at-toast{animation:at-rm-pop .22s cubic-bezier(.2,.9,.25,1) both}' +
      '@media (prefers-reduced-motion: reduce){' + q + '.at-panel,' + q + '#at-palette-wrap,' + q + '.at-addon-surface,' + q + '.at-toast{animation:none !important}}' +
      '.at-rm-preview{display:flex;gap:8px;align-items:center;margin-top:8px}' +
      '.at-rm-ball{width:26px;height:26px;border-radius:50%;background:var(--at-accent,#d9a84e);box-shadow:0 0 0 3px rgba(217,168,78,.18);cursor:pointer}' +
      '@keyframes at-rm-bounce{0%{transform:translateY(0)}30%{transform:translateY(-14px) scale(1.06,0.94)}55%{transform:translateY(0) scale(0.94,1.06)}75%{transform:translateY(-5px)}100%{transform:none}}' +
      '.at-rm-ball.at-rm-go{animation:at-rm-bounce .55s cubic-bezier(.3,.8,.3,1)}';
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

  function prefersReduced() {
    try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }

  function set(v) {
    on = !!v;
    if (on) document.documentElement.setAttribute("data-at-runemotion", "on");
    else document.documentElement.removeAttribute("data-at-runemotion");
    ensureStyle();
    save();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runemotion"]');
    if (b) render(b);
    return on;
  }

  ensureStyle();
  if (on) document.documentElement.setAttribute("data-at-runemotion", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-rm">' +
        '<div class="at-row at-row-gap"><b>Rune Motion</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-rm-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Spring entrances"><input type="checkbox" aria-label="Spring entrances" data-at-rm-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-rm-preview"><span class="at-rm-ball" data-at-rm-ball></span><span class="at-addon-desc">Click the orb: spring bounce preview (skipped under reduced motion).</span></div>' +
        '<div class="at-addon-desc">Spring entrances for panels, toasts and addon surfaces; respects prefers-reduced-motion.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-rm-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Rune Motion " + (on ? "on" : "off")); });
    var ball = box.querySelector("[data-at-rm-ball]");
    if (ball) ball.addEventListener("click", function () {
      ball.classList.remove("at-rm-go");
      void ball.offsetWidth;
      if (!prefersReduced()) ball.classList.add("at-rm-go");
      AT.toast(prefersReduced() ? "Reduced motion: bounce skipped" : "Spring bounce");
    });
  }

  var palette = [
    {
      id: "runemotion.toggle",
      title: "Rune Motion: Toggle spring entrances",
      subtitle: "Spring-feel entrances for panels, toasts, surfaces",
      keywords: "rune motion spring animation transition skin",
      icon: "RM",
      run: function () { set(!on); AT.toast("Rune Motion " + (on ? "on" : "off")); }
    }
  ];

  AT.runemotion = { set: set, enabled: function () { return on; }, reduced: prefersReduced, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "runemotion",
    name: "Rune Motion",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.documentElement.removeAttribute("data-at-runemotion");
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
