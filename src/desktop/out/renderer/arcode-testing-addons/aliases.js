/*
 * arcode-testing-addons/aliases.js
 * "Command Aliases" addon: map a short keyword to any Command Center action
 * id. Each alias becomes its own palette entry ("Alias: <keyword>").
 * State in localStorage["arcode:testing:aliases"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:aliases";
  var DEFAULTS = [
    { id: "al-upd", trigger: "upd", actionId: "toolbar.update" },
    { id: "al-fuel", trigger: "fuel", actionId: "addon.fuel" }
  ];

  function uid() { return "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function cleanTrigger(t) { return String(t || "").trim().toLowerCase().replace(/\s+/g, "-").slice(0, 24); }
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { raw = null; }
    if (!Array.isArray(raw) || !raw.length) raw = DEFAULTS.map(function (a) { return { id: a.id, trigger: a.trigger, actionId: a.actionId }; });
    return raw.filter(function (a) { return a && cleanTrigger(a.trigger) && typeof a.actionId === "string"; }).map(function (a) {
      return { id: typeof a.id === "string" && a.id ? a.id : uid(), trigger: cleanTrigger(a.trigger), actionId: a.actionId };
    });
  }
  var aliases = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(aliases)); } catch (e) {} }
  save();

  function actionList() {
    try { return (AT.actions && AT.actions.list ? AT.actions.list() : []) || []; } catch (e) { return []; }
  }
  function actionTitle(id) {
    var list = actionList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].title || id;
    return id;
  }
  function byId(id) {
    for (var i = 0; i < aliases.length; i++) if (aliases[i].id === id) return aliases[i];
    return null;
  }
  function saveAlias(trigger, actionId) {
    var tr = cleanTrigger(trigger);
    var act = String(actionId || "").trim();
    if (!tr) return { ok: false, reason: "no-trigger" };
    if (!act) return { ok: false, reason: "no-action" };
    for (var i = 0; i < aliases.length; i++) {
      if (aliases[i].trigger === tr) { aliases[i].actionId = act; save(); rebuildPalette(); return { ok: true, id: aliases[i].id, updated: true }; }
    }
    var id = uid();
    aliases.push({ id: id, trigger: tr, actionId: act });
    save();
    rebuildPalette();
    return { ok: true, id: id };
  }
  function removeAlias(id) {
    var before = aliases.length;
    aliases = aliases.filter(function (a) { return a.id !== id; });
    if (aliases.length === before) return false;
    save();
    rebuildPalette();
    return true;
  }
  function run(id) {
    var a = byId(id);
    if (!a) return false;
    if (!AT.actions || typeof AT.actions.run !== "function") { AT.toast("Action runner unavailable"); return false; }
    AT.toast("Alias: " + a.trigger + " → " + actionTitle(a.actionId));
    try {
      var res = AT.actions.run(a.actionId);
      return res === undefined ? true : res;
    } catch (e) { AT.toast("Alias failed: " + (e && e.message ? e.message : e)); return false; }
  }

  function paint() {
    var box = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="aliases"]');
    if (!box) return;
    var list = box.querySelector("[data-at-al-list]");
    if (list) {
      list.innerHTML = aliases.length ? aliases.map(function (a) {
        return '<div class="at-al-item" data-at-al-item="' + esc(a.id) + '">' +
          '<div class="at-al-main"><b>' + esc(a.trigger) + '</b><span>→ ' + esc(actionTitle(a.actionId)) + ' <small>(' + esc(a.actionId) + ')</small></span></div>' +
          '<span class="at-al-actions">' +
            '<button type="button" class="at-btn at-btn-s" data-at-al-run="' + esc(a.id) + '">Run</button>' +
            '<button type="button" class="at-mini" data-at-al-del="' + esc(a.id) + '" title="Delete alias" aria-label="Delete alias">×</button>' +
          '</span>' +
        '</div>';
      }).join("") : '<div class="at-empty">No aliases. Add one above.</div>';
    }
    var cnt = box.querySelector("[data-at-al-count]");
    if (cnt) cnt.textContent = aliases.length + (aliases.length === 1 ? " alias" : " aliases");
    var sel = box.querySelector("[data-at-al-action]");
    if (sel && !sel.options.length) fillSelect(sel);
  }

  function fillSelect(sel) {
    var list = actionList().filter(function (a) { return a && a.id && !/^aliases\./.test(a.id); });
    sel.innerHTML = list.map(function (a) {
      return '<option value="' + esc(a.id) + '">' + esc(a.title || a.id) + '</option>';
    }).join("");
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-al">' +
        '<div class="at-row at-row-gap"><b>Command Aliases</b>' +
          '<span class="at-chip" data-tone="ok" data-at-al-count></span>' +
        '</div>' +
        '<div class="at-row at-row-gap">' +
          '<input type="text" class="at-snip-input" data-at-al-name placeholder="Alias keyword (e.g. upd)" maxlength="24" autocomplete="off" spellcheck="false" />' +
          '<select class="at-al-select" data-at-al-action></select>' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-al-save>Save alias</button>' +
        '</div>' +
        '<div class="at-al-list" data-at-al-list></div>' +
      '</div>';

    var nameEl = box.querySelector("[data-at-al-name]");
    var sel = box.querySelector("[data-at-al-action]");
    fillSelect(sel);
    var saveBtn = box.querySelector("[data-at-al-save]");
    if (saveBtn) saveBtn.addEventListener("click", function () {
      var r = saveAlias(nameEl ? nameEl.value : "", sel ? sel.value : "");
      if (!r.ok) { AT.toast("Alias needs a keyword and an action"); return; }
      if (nameEl) nameEl.value = "";
      AT.toast(r.updated ? "Alias updated" : "Alias saved");
      paint();
    });
    var list = box.querySelector("[data-at-al-list]");
    if (list) list.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var runBtn = t.closest("[data-at-al-run]");
      if (runBtn) { run(runBtn.getAttribute("data-at-al-run")); return; }
      var del = t.closest("[data-at-al-del]");
      if (del) { if (removeAlias(del.getAttribute("data-at-al-del"))) { AT.toast("Alias deleted"); paint(); } }
    });
    paint();
  }

  var palette = [];
  function rebuildPalette() {
    palette.length = 0;
    palette.push({
      id: "aliases.open",
      title: "Aliases: Open command aliases",
      subtitle: "Map short keywords to any Command Center action",
      keywords: "aliases shortcuts keywords command center",
      icon: "AL",
      run: function () { AT.openAddons(); }
    });
    for (var i = 0; i < aliases.length; i++) {
      (function (a) {
        palette.push({
          id: "aliases.run." + a.id,
          title: "Alias: " + a.trigger,
          subtitle: "Runs: " + actionTitle(a.actionId),
          keywords: "alias " + a.trigger + " " + a.actionId,
          icon: "AL",
          run: function () { return run(a.id); }
        });
      })(aliases[i]);
    }
  }
  rebuildPalette();

  try {
    AT.aliases = {
      list: function () { return aliases.map(function (a) { return { id: a.id, trigger: a.trigger, actionId: a.actionId }; }); },
      save: saveAlias,
      remove: removeAlias,
      run: run
    };
  } catch (e) {}

  AT.addons.register({
    id: "aliases",
    name: "Command Aliases",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; }
  });
})();
