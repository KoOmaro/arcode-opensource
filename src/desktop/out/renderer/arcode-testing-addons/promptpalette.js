/*
 * arcode-testing-addons/promptpalette.js
 * "Prompt Palette" addon: a chip strip floating directly above the composer
 * with one-click prompts that fill the composer. Chips are editable — add
 * your own, remove built-ins. State in localStorage["arcode:testing:promptpalette"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:promptpalette";
  var STYLE_ID = "at-style-promptpalette";
  var BAR_ID = "at-prompt-palette-bar";
  var DEFAULTS = ["Explain this codebase", "Find bugs and risky code", "Write and run tests", "Refactor for clarity", "Summarize current work"];
  var cfg = { on: true, prompts: [] };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") {
      if (typeof raw.on === "boolean") cfg.on = raw.on;
      if (Array.isArray(raw.prompts)) cfg.prompts = raw.prompts.filter(function (p) { return typeof p === "string" && p.trim(); });
    }
  } catch (e) {}
  var bar = null, poll = 0;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function list() { return cfg.prompts.length ? cfg.prompts : DEFAULTS; }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="promptpalette"]'); if (b) render(b); }

  function css() {
    return '#' + BAR_ID + '{display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin:0 0 6px;padding:0 2px}' +
      '#' + BAR_ID + ' .pp-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;' +
        'border:1px solid rgba(160,190,255,.22);background:rgba(16,22,36,.78);color:#c9d6ee;font:11px/1.4 "Segoe UI",Roboto,sans-serif;cursor:pointer;white-space:nowrap}' +
      '#' + BAR_ID + ' .pp-chip:hover{border-color:var(--kit-accent,#d9a84e);color:#eef3ff}' +
      '.at-pp-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}' +
      '.at-pp-in{flex:1 1 160px;min-width:120px;background:var(--at-bg-solid,#0b0f18);color:var(--at-text,#e6edf7);border:1px solid var(--at-border-soft);border-radius:7px;padding:4px 8px;font:11px/1.4 inherit}' +
      '.at-pp-list{display:flex;flex-direction:column;gap:3px;margin-top:6px}' +
      '.at-pp-item{display:flex;align-items:center;gap:6px;font-size:11px}' +
      '.at-pp-item span{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.at-pp-del{border:0;background:none;color:#c9d6ee;cursor:pointer;font-size:11px;opacity:.7}' +
      '.at-pp-del:hover{opacity:1;color:#ff7a8a}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }

  function build() {
    ensureStyle();
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = BAR_ID;
    bar.setAttribute("aria-label", "Prompt Palette");
    var form = document.querySelector('[data-component="composer"]');
    if (form && form.parentNode) form.parentNode.insertBefore(bar, form);
    else document.body.appendChild(bar);
    bar.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest(".pp-chip") : null;
      if (!b) return;
      var t = b.getAttribute("data-pp-text") || "";
      if (AT.composer && AT.composer.fill) { AT.composer.fill(t); AT.toast("Prompt inserted"); }
    });
    paint();
    return bar;
  }

  function paint() {
    if (!bar) return;
    if (!cfg.on) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = list().map(function (p) { return '<button type="button" class="pp-chip" data-pp-text="' + esc(p) + '" title="Fill the composer">' + esc(p) + '</button>'; }).join("");
  }

  function ensureAttached() {
    if (!cfg.on) return;
    ensureStyle();
    var form = document.querySelector('[data-component="composer"]');
    if (!form) return;
    if (!bar) build();
    if (bar.parentNode !== form.parentNode || bar.nextSibling !== form) {
      if (form.parentNode) form.parentNode.insertBefore(bar, form);
    }
    paint();
  }

  function start() { if (!poll) poll = setInterval(ensureAttached, 1500); ensureAttached(); }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } if (bar) bar.hidden = true; }

  function set(v) {
    cfg.on = !!v; save();
    if (cfg.on) start(); else stop();
    repaint(); return cfg.on;
  }
  function addPrompt(text) {
    var t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 160);
    if (!t) return false;
    if (!cfg.prompts.length) cfg.prompts = DEFAULTS.slice();
    if (cfg.prompts.indexOf(t) < 0) cfg.prompts.push(t);
    save(); paint(); repaint(); return t;
  }
  function removePrompt(text) {
    if (!cfg.prompts.length) cfg.prompts = DEFAULTS.slice();
    var i = cfg.prompts.indexOf(String(text || ""));
    if (i < 0) return false;
    cfg.prompts.splice(i, 1);
    save(); paint(); repaint(); return true;
  }
  function resetPrompts() { cfg.prompts = []; save(); paint(); repaint(); return list().length; }

  ensureStyle();
  if (cfg.on) start();

  function render(box) {
    var ps = list();
    box.innerHTML =
      '<div class="at-pp">' +
        '<div class="at-row at-row-gap"><b>Prompt Palette</b>' +
          '<span class="at-chip" data-tone="' + (cfg.on ? "ok" : "muted") + '" data-at-pp-chip>' + (cfg.on ? ps.length + " chips" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-pp-reset>Reset</button>' +
          '<label class="at-switch" title="Chip strip above the composer"><input type="checkbox" aria-label="Chip strip above the composer" data-at-pp-on' + (cfg.on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-pp-row"><input class="at-pp-in" data-at-pp-in placeholder="Add a prompt chip…" maxlength="160" />' +
          '<button type="button" class="at-btn at-btn-s" data-at-pp-add>Add</button></div>' +
        '<div class="at-pp-list">' + ps.map(function (p, i) {
          return '<div class="at-pp-item"><span>' + esc(p) + '</span><button type="button" class="at-pp-del" data-at-pp-del="' + i + '" title="Remove chip">✕</button></div>';
        }).join("") + '</div>' +
        '<div class="at-addon-desc">Chip strip directly above the composer: one click fills the prompt. Add your own chips or remove them.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-pp-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Prompt Palette " + (cfg.on ? "on" : "off")); });
    var inp = box.querySelector("[data-at-pp-in]");
    var add = box.querySelector("[data-at-pp-add]");
    if (add && inp) add.addEventListener("click", function () {
      var t = addPrompt(inp.value);
      if (t) { inp.value = ""; AT.toast("Chip added"); }
    });
    var rs = box.querySelector("[data-at-pp-reset]");
    if (rs) rs.addEventListener("click", function () { resetPrompts(); AT.toast("Prompt chips reset"); });
    var dels = box.querySelectorAll("[data-at-pp-del]");
    for (var i = 0; i < dels.length; i++) (function (b) {
      b.addEventListener("click", function () {
        var cur = list();
        removePrompt(cur[Number(b.getAttribute("data-at-pp-del")) | 0]);
      });
    })(dels[i]);
  }

  var palette = [
    { id: "promptpalette.toggle", title: "Prompt Palette: Toggle chip strip", subtitle: "One-click prompts above the composer", keywords: "prompt palette chips composer quick insert", icon: "PP", run: function () { set(!cfg.on); AT.toast("Prompt Palette " + (cfg.on ? "on" : "off")); } },
    { id: "promptpalette.reset", title: "Prompt Palette: Reset chips", subtitle: "Restore the default prompt chips", keywords: "prompt palette reset chips default", icon: "PP", run: function () { resetPrompts(); AT.toast("Prompt chips reset"); } }
  ];
  list().forEach(function (p, i) {
    palette.push({
      id: "promptpalette.chip" + i,
      title: "Prompt: " + p.slice(0, 48),
      subtitle: "Fill the composer from the Prompt Palette",
      keywords: "prompt palette chip insert composer " + p,
      icon: "PP",
      run: function () { if (!cfg.on) set(true); if (AT.composer && AT.composer.fill) { AT.composer.fill(p); AT.toast("Prompt inserted"); } }
    });
  });

  AT.promptpalette = { set: set, prompts: function () { return list().slice(); }, add: addPrompt, remove: removePrompt, reset: resetPrompts, enabled: function () { return cfg.on; }, toggle: function () { return set(!cfg.on); } };

  AT.addons.register({
    id: "promptpalette", name: "Prompt Palette", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      if (bar) { bar.remove(); bar = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
