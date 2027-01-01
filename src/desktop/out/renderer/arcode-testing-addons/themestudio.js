/*
 * arcode-testing-addons/themestudio.js
 * "Theme Studio" addon: paste custom CSS or pick a built-in skin preset
 * (Glass, Neon Grid, CRT Green, Paper) and keep it applied across boots.
 * CSS goes into one injected <style id="at-ts-user">; dispose removes it.
 * State in localStorage["arcode:testing:themestudio"] = { preset, css }.
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:themestudio";
  var STYLE_ID = "at-style-themestudio";
  var USER_ID = "at-ts-user";
  var PRESETS = {
    glass: { name: "Glass", blurb: "Translucent panels, soft blur, thin borders.", css:
      ".at-panel,.at-addon-surface,#at-palette-wrap{backdrop-filter:blur(14px) saturate(1.2) !important;background:rgba(16,22,34,.62) !important;border-color:rgba(160,200,255,.22) !important}" +
      ".at-card{background:rgba(16,22,34,.5) !important}" },
    neongrid: { name: "Neon Grid", blurb: "Magenta/cyan glow with a faint grid backdrop.", css:
      "body{background-image:linear-gradient(rgba(255,60,200,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(0,240,255,.06) 1px,transparent 1px) !important;background-size:28px 28px !important}" +
      ".at-panel,.at-addon-surface,#at-palette-wrap{box-shadow:0 0 0 1px rgba(255,60,200,.5),0 0 24px rgba(0,240,255,.12) !important}" +
      ".at-btn-primary{background:linear-gradient(90deg,#ff3cc8,#00f0ff) !important;color:#08080c !important}" },
    crtgreen: { name: "CRT Green", blurb: "Phosphor green on black, scanlines.", css:
      "body{background:#030a05 !important;color:#8dffb0 !important;text-shadow:0 0 1px rgba(80,255,150,.5)}" +
      "body::after{content:\"\";position:fixed;inset:0;pointer-events:none;z-index:9990;background:repeating-linear-gradient(0deg,rgba(0,0,0,.18) 0 1px,transparent 1px 3px)}" +
      ".at-panel,.at-addon-surface,#at-palette-wrap{background:rgba(2,12,6,.94) !important;border-color:rgba(60,255,140,.35) !important}" },
    paper: { name: "Paper", blurb: "Warm paper surface, ink text, rules.", css:
      "body{background:#f4ecd8 !important;color:#221f18 !important}" +
      ".at-panel,.at-addon-surface,#at-palette-wrap{background:#fbf5e6 !important;color:#221f18 !important;border-color:#c8b88f !important}" +
      ".at-addon-desc,.at-hint{color:#6b5f49 !important}" }
  };

  var state = { preset: "", css: "" };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") { state.preset = raw.preset || ""; state.css = raw.css || ""; }
  } catch (e) {}

  function css() {
    return '.at-ts-body{display:flex;flex-direction:column;gap:6px;margin-top:6px}' +
      '.at-ts-chips{display:flex;gap:6px;flex-wrap:wrap}' +
      '.at-ts-ta{width:100%;min-height:76px;resize:vertical;font:11px/1.4 ui-monospace,Consolas,monospace;background:var(--at-bg-solid,#0b0f18);color:var(--at-text,#e6edf7);border:1px solid var(--at-border-soft);border-radius:8px;padding:6px 8px}' +
      '.at-ts-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }

  function activeCss() {
    var out = state.css || "";
    if (state.preset && PRESETS[state.preset]) out = PRESETS[state.preset].css + "\n" + out;
    return out;
  }

  function applyCss() {
    var el = document.getElementById(USER_ID);
    var body = activeCss();
    if (!body) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("style"); el.id = USER_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = body;
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ preset: state.preset, css: state.css })); } catch (e) {}
  }

  function setPreset(id) {
    state.preset = (id && PRESETS[id]) ? id : "";
    applyCss(); save();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="themestudio"]');
    if (b) render(b);
    return state.preset;
  }

  function setCss(text) {
    state.css = String(text || "").slice(0, 40000);
    applyCss(); save();
    return state.css.length;
  }

  function clearAll() { state.preset = ""; state.css = ""; applyCss(); save(); var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="themestudio"]'); if (b) render(b); }

  ensureStyle();
  applyCss();

  function render(box) {
    box.innerHTML =
      '<div class="at-ts">' +
        '<div class="at-row at-row-gap"><b>Theme Studio</b>' +
          '<span class="at-chip" data-tone="' + ((state.preset || state.css) ? "ok" : "muted") + '" data-at-ts-chip>' + (state.preset ? PRESETS[state.preset].name : (state.css ? "custom css" : "off")) + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-ts-clear>Clear</button>' +
        '</div>' +
        '<div class="at-ts-body">' +
          '<div class="at-ts-chips">' + Object.keys(PRESETS).map(function (k) {
            return '<button type="button" class="at-btn at-btn-s" data-at-ts-preset="' + k + '">' + PRESETS[k].name + '</button>';
          }).join("") + '</div>' +
          '<textarea class="at-ts-ta" data-at-ts-css spellcheck="false" placeholder="Custom CSS (pasted over the app)">' + (state.css || "").replace(/</g, "&lt;") + '</textarea>' +
          '<div class="at-ts-row"><button type="button" class="at-btn at-btn-s" data-at-ts-apply>Apply CSS</button><span class="at-hint" data-at-ts-status>' + (state.css.length + " chars") + '</span></div>' +
          '<div class="at-addon-desc">Built-in skins: Glass, Neon Grid, CRT Green, Paper — plus your own CSS, kept across boots.</div>' +
        '</div>' +
      '</div>';
    var ps = box.querySelectorAll("[data-at-ts-preset]");
    for (var i = 0; i < ps.length; i++) (function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-at-ts-preset");
        setPreset(state.preset === id ? "" : id);
        AT.toast("Theme Studio: " + (state.preset ? PRESETS[state.preset].name : "off"));
      });
    })(ps[i]);
    var ap = box.querySelector("[data-at-ts-apply]");
    var ta = box.querySelector("[data-at-ts-css]");
    if (ap && ta) ap.addEventListener("click", function () {
      setCss(ta.value);
      var st = box.querySelector("[data-at-ts-status]");
      if (st) st.textContent = state.css.length + " chars";
      AT.toast("Theme Studio CSS applied");
    });
    var cl = box.querySelector("[data-at-ts-clear]");
    if (cl) cl.addEventListener("click", function () { clearAll(); AT.toast("Theme Studio cleared"); });
  }

  var palette = Object.keys(PRESETS).map(function (k) {
    return {
      id: "themestudio." + k,
      title: "Theme Studio: " + PRESETS[k].name,
      subtitle: PRESETS[k].blurb,
      keywords: "theme studio skin css " + k + " preset",
      icon: "TS",
      run: function () { setPreset(state.preset === k ? "" : k); AT.toast("Theme Studio: " + (state.preset ? PRESETS[state.preset].name : "off")); }
    };
  });
  palette.push({
    id: "themestudio.clear",
    title: "Theme Studio: Clear",
    subtitle: "Remove preset and custom CSS",
    keywords: "theme studio clear css reset",
    icon: "TS",
    run: function () { clearAll(); AT.toast("Theme Studio cleared"); }
  });

  AT.themestudio = {
    presets: function () { return Object.keys(PRESETS); },
    current: function () { return { preset: state.preset, css: state.css }; },
    setPreset: setPreset, setCss: setCss, clear: clearAll,
    applied: function () { var el = document.getElementById(USER_ID); return el ? el.textContent.length : 0; }
  };

  AT.addons.register({
    id: "themestudio",
    name: "Theme Studio",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      var el = document.getElementById(USER_ID);
      if (el) el.remove();
      var st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }
  });
})();
