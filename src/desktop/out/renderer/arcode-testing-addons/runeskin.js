/*
 * arcode-testing-addons/runeskin.js
 * "Rune Skin" addon: ten token-level skins that repaint the app by overriding
 * the --kit-* design tokens on <html>. Presets: gilded, stave, pine, abyss,
 * terminal, blueprint, pulp, vapor, pixel, holo.
 * State in localStorage["arcode:testing:runeskin"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runeskin";
  var STYLE_ID = "at-style-runeskin";
  var ORDER = ["gilded", "stave", "pine", "abyss", "terminal", "blueprint", "pulp", "vapor", "pixel", "holo"];
  var P = {
    gilded: { name: "Rune Gilded", blurb: "Warm brown-black, cream text, gold accent, engraved serif.", base: "#14100c", subtle: "#191410", l1: "#1e1813", l2: "#251d16", l3: "#2e241a", text: "#efe3c8", muted: "#c9b893", faint: "#8a7a5e", border: "#5c4a2c", bstrong: "#c79a3e", accent: "#d9a84e", on: "#1c1409", ok: "#7bbf6a", bad: "#d46a4a", warn: "#e0a23c", font: "Cinzel, Palatino, Georgia, serif" },
    stave: { name: "Rune Stave", blurb: "Iron granite, bone white, ochre-red pigment.", base: "#131416", subtle: "#181a1d", l1: "#1d2024", l2: "#24282d", l3: "#2d3238", text: "#e8e4d8", muted: "#b8b3a4", faint: "#7d7a70", border: "#3a3f46", bstrong: "#8d939c", accent: "#b5502f", on: "#f4efe2", ok: "#7aa86a", bad: "#c25a44", warn: "#c78d3a", font: "Palatino, Georgia, serif" },
    pine: { name: "Rune Pine", blurb: "Night pine, moss, snow text, ember accent.", base: "#0c1410", subtle: "#10201a", l1: "#12261f", l2: "#173128", l3: "#1e3d31", text: "#e6efe8", muted: "#a9c2b2", faint: "#6f8b7c", border: "#2a4a3c", bstrong: "#5d8f75", accent: "#e0703a", on: "#10140f", ok: "#8fd19a", bad: "#d3635a", warn: "#e5a44c", font: "Georgia, 'Times New Roman', serif" },
    abyss: { name: "Rune Abyss", blurb: "Abyss black, stone panels, cyan neon accent.", base: "#020406", subtle: "#070d13", l1: "#0d161f", l2: "#131f2b", l3: "#1b2a39", text: "#d8edf5", muted: "#8fb0c2", faint: "#5a7386", border: "#1c2b38", bstrong: "#2f6e86", accent: "#00ffcc", on: "#03110d", ok: "#3dffa5", bad: "#ff5d7a", warn: "#ffc857", font: "'Segoe UI', Roboto, sans-serif" },
    terminal: { name: "Terminal", blurb: "Phosphor green on black, monospace.", base: "#031006", subtle: "#05170a", l1: "#062010", l2: "#082a15", l3: "#0b371c", text: "#9dffbe", muted: "#63cf8c", faint: "#3d8f5c", border: "#155a2f", bstrong: "#2ba85d", accent: "#39ff88", on: "#02140a", ok: "#39ff88", bad: "#ff5a5a", warn: "#ffe066", font: "Consolas, 'Cascadia Mono', monospace" },
    blueprint: { name: "Blueprint", blurb: "Blue drafting paper, white linework.", base: "#0d2a57", subtle: "#103260", l1: "#143a6f", l2: "#194482", l3: "#205398", text: "#eaf2ff", muted: "#b4cdf2", faint: "#7ea1d6", border: "#3a6cb5", bstrong: "#7fb0ff", accent: "#ffffff", on: "#0d2a57", ok: "#9bf0c2", bad: "#ff9e9e", warn: "#ffe28a", font: "'Courier New', monospace" },
    pulp: { name: "Pulp", blurb: "Cream paper, ink black, red stamp.", base: "#f3ead6", subtle: "#ece1c9", l1: "#f7f0e0", l2: "#ffffff", l3: "#e9dcbf", text: "#1c1a16", muted: "#5a5346", faint: "#8a8272", border: "#c9bb9b", bstrong: "#8d7a56", accent: "#c0392b", on: "#fff7e8", ok: "#3f7d3a", bad: "#b03a2e", warn: "#b8860b", font: "Georgia, 'Times New Roman', serif" },
    vapor: { name: "Vapor", blurb: "Sunset gradients and chrome pink.", base: "#140b28", subtle: "#1c1036", l1: "#241446", l2: "#2e1a58", l3: "#3a2270", text: "#ffe6fb", muted: "#e0b8f0", faint: "#a57cc9", border: "#5b3390", bstrong: "#ff6ad5", accent: "#ff6ad5", on: "#190a2b", ok: "#6ff2c1", bad: "#ff5470", warn: "#ffd76a", font: "'Trebuchet MS', 'Segoe UI', sans-serif" },
    pixel: { name: "Pixel", blurb: "8-bit palette, hard edges, mono.", base: "#101018", subtle: "#181824", l1: "#1c1c2c", l2: "#242438", l3: "#2e2e48", text: "#f0f0e0", muted: "#a0a0c0", faint: "#6c6c90", border: "#3a3a5c", bstrong: "#7a7ab8", accent: "#ffcc00", on: "#1a1400", ok: "#54e06a", bad: "#ff5c5c", warn: "#ffb020", font: "'Courier New', monospace" },
    holo: { name: "Holo", blurb: "Iridescent glass with a cyan pinch.", base: "#0a1420", subtle: "#0f1e2e", l1: "#132738", l2: "#183247", l3: "#1f4059", text: "#eafcff", muted: "#a9d6e8", faint: "#6f9bb3", border: "#2e5a75", bstrong: "#5fd4ff", accent: "#7df9ff", on: "#04202b", ok: "#6bffc4", bad: "#ff7aa8", warn: "#ffe27a", font: "'Segoe UI', sans-serif" }
  };

  var cur = "";
  try { cur = localStorage.getItem(STORE) || ""; } catch (e) {}
  if (!P[cur]) cur = "";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function css() {
    var out = "";
    ORDER.forEach(function (id) {
      var p = P[id];
      out += 'html[data-at-runeskin="' + id + '"]{' +
        "--kit-bg-base:" + p.base + " !important;" +
        "--kit-bg-subtle:" + p.subtle + " !important;" +
        "--kit-bg-layer-01:" + p.l1 + " !important;" +
        "--kit-bg-layer-02:" + p.l2 + " !important;" +
        "--kit-bg-layer-03:" + p.l3 + " !important;" +
        "--kit-text-base:" + p.text + " !important;" +
        "--kit-text-muted:" + p.muted + " !important;" +
        "--kit-text-faint:" + p.faint + " !important;" +
        "--kit-border-base:" + p.border + " !important;" +
        "--kit-border-strong:" + p.bstrong + " !important;" +
        "--kit-accent:" + p.accent + " !important;" +
        "--kit-on-accent:" + p.on + " !important;" +
        "--kit-success:" + p.ok + " !important;" +
        "--kit-danger:" + p.bad + " !important;" +
        "--kit-warn:" + p.warn + " !important;" +
        "font-family:" + p.font + ";" +
        "}";
    });
    out += 'html[data-at-runeskin] body{font-family:inherit}';
    out += '.at-rsk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-top:6px}' +
      '.at-rsk-card{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--at-border-soft);border-radius:8px;background:var(--at-bg-2);color:inherit;cursor:pointer;text-align:left}' +
      '.at-rsk-card:hover{border-color:var(--at-border)}' +
      '.at-rsk-on{border-color:var(--kit-accent,#d9a84e);box-shadow:0 0 0 1px var(--kit-accent,#d9a84e)}' +
      '.at-rsk-sw{width:18px;height:18px;border-radius:5px;border:1px solid;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto}' +
      '.at-rsk-sw i{width:6px;height:6px;border-radius:50%;display:block}' +
      '.at-rsk-name{font-size:12px}';
    return out;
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

  function save() {
    try {
      if (cur) localStorage.setItem(STORE, cur);
      else localStorage.removeItem(STORE);
    } catch (e) {}
  }

  function apply(id) {
    cur = (id && P[id]) ? id : "";
    if (cur) document.documentElement.setAttribute("data-at-runeskin", cur);
    else document.documentElement.removeAttribute("data-at-runeskin");
    save();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runeskin"]');
    if (b) render(b);
    return cur;
  }

  ensureStyle();
  if (cur) document.documentElement.setAttribute("data-at-runeskin", cur);

  function render(box) {
    box.innerHTML =
      '<div class="at-rsk">' +
        '<div class="at-row at-row-gap"><b>Rune Skin</b>' +
          '<span class="at-chip" data-tone="' + (cur ? "ok" : "muted") + '" data-at-rsk-cur>' + esc(cur ? P[cur].name : "default theme") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-rsk-clear>Default</button>' +
        '</div>' +
        '<div class="at-rsk-grid">' +
          ORDER.map(function (id) {
            var p = P[id];
            return '<button type="button" class="at-rsk-card' + (cur === id ? " at-rsk-on" : "") + '" data-at-rsk="' + id + '" title="' + esc(p.blurb) + '">' +
              '<span class="at-rsk-sw" style="background:' + p.base + ';border-color:' + p.accent + '"><i style="background:' + p.accent + '"></i></span>' +
              '<span class="at-rsk-name">' + esc(p.name) + '</span></button>';
          }).join("") +
        '</div>' +
        '<div class="at-addon-desc">Ten token-level skins: Gilded, Stave, Pine, Abyss, Terminal, Blueprint, Pulp, Vapor, Pixel, Holo.</div>' +
      '</div>';
    var btns = box.querySelectorAll("[data-at-rsk]");
    for (var i = 0; i < btns.length; i++) {
      (function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-at-rsk");
          apply(id);
          AT.toast("Skin: " + P[id].name);
        });
      })(btns[i]);
    }
    var clr = box.querySelector("[data-at-rsk-clear]");
    if (clr) clr.addEventListener("click", function () { apply(""); AT.toast("Skin cleared"); });
  }

  var palette = ORDER.map(function (id) {
    return {
      id: "runeskin." + id,
      title: "Rune Skin: " + P[id].name,
      subtitle: P[id].blurb,
      keywords: "skin theme rune appearance " + id,
      icon: "RS",
      run: function () { apply(id); AT.toast("Skin: " + P[id].name); }
    };
  });
  palette.push({
    id: "runeskin.clear",
    title: "Rune Skin: Default",
    subtitle: "Remove the active rune skin",
    keywords: "skin theme default clear none appearance",
    icon: "RS",
    run: function () { apply(""); AT.toast("Skin cleared"); }
  });

  AT.runeskin = {
    presets: function () { return ORDER.map(function (id) { return { id: id, name: P[id].name }; }); },
    current: function () { return cur; },
    apply: apply,
    clear: function () { return apply(""); }
  };

  AT.addons.register({
    id: "runeskin",
    name: "Rune Skin",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.documentElement.removeAttribute("data-at-runeskin");
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
