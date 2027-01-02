/*
 * arcode-testing-addons/expander.js
 * "Text Expander" addon: typing a shortcut followed by a space in the
 * composer expands it (for example ";sig " → "— sent from Arcode").
 * State: arcode:testing:expander (rules), arcode:testing:expander:on (flag).
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:expander";
  var ON_KEY = "arcode:testing:expander:on";
  var DEFAULTS = [
    { id: "ex-sig", trigger: ";sig", text: "— sent from Arcode" },
    { id: "ex-brb", trigger: ";brb", text: "be right back" },
    { id: "ex-lgtm", trigger: ";lgtm", text: "looks good to me — ship it." },
    { id: "ex-todo", trigger: ";todo", text: "TODO:\n- " }
  ];

  function uid() { return "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function cleanTrigger(t) {
    return String(t || "").trim().replace(/\s+/g, "").slice(0, 16);
  }
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { raw = null; }
    if (!Array.isArray(raw) || !raw.length) raw = DEFAULTS.map(function (r) { return { id: r.id, trigger: r.trigger, text: r.text }; });
    return raw.filter(function (r) { return r && cleanTrigger(r.trigger) && typeof r.text === "string"; }).map(function (r) {
      return { id: typeof r.id === "string" && r.id ? r.id : uid(), trigger: cleanTrigger(r.trigger), text: r.text };
    });
  }
  var rules = load();
  var enabled = true;
  try { enabled = localStorage.getItem(ON_KEY) !== "0"; } catch (e) {}
  var applying = false;

  function save() { try { localStorage.setItem(STORE, JSON.stringify(rules)); } catch (e) {} }
  function saveOn() { try { localStorage.setItem(ON_KEY, enabled ? "1" : "0"); } catch (e) {} }
  save();

  // Pure expansion: given the composer text, return { text, changed, trigger }.
  function expandText(text) {
    var str = String(text == null ? "" : text);
    if (!str || str.length < 2) return { text: str, changed: false, trigger: "" };
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (!r.trigger) continue;
      var idx = str.lastIndexOf(r.trigger);
      if (idx < 0) continue;
      var before = str.slice(0, idx);
      var after = str.slice(idx + r.trigger.length);
      // The shortcut must end the text (optionally followed by whitespace)
      // and sit at a word boundary.
      if (after.length > 0 && !/^[\s\u00a0]+$/.test(after)) continue;
      if (after.length === 0 && idx + r.trigger.length !== str.length) continue;
      if (before && !/[\s\u00a0]$/.test(before)) continue;
      if (after.length === 0) continue; // expand on space/tab only
      var lead = before.replace(/[\s\u00a0]+$/, "");
      var out = lead ? (lead + " " + r.text) : r.text;
      return { text: out, changed: true, trigger: r.trigger };
    }
    return { text: str, changed: false, trigger: "" };
  }

  function onInput(e) {
    if (!enabled || applying) return;
    var t = e.target && e.target.closest ? e.target.closest('[data-component="composer-editor"]') : null;
    if (!t) return;
    var cur = AT.composer.text();
    var res = expandText(cur);
    if (!res.changed) return;
    applying = true;
    try {
      AT.composer.fill(res.text);
      AT.toast("Expanded " + res.trigger);
    } finally {
      setTimeout(function () { applying = false; }, 80);
    }
  }
  document.addEventListener("input", onInput, true);

  function paint() {
    var box = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="expander"]');
    if (!box) return;
    var cb = box.querySelector("[data-at-ex-on]");
    if (cb) cb.checked = enabled;
    var chip = box.querySelector("[data-at-ex-chip]");
    if (chip) { chip.textContent = enabled ? "on" : "off"; chip.setAttribute("data-tone", enabled ? "ok" : "muted"); }
    var cnt = box.querySelector("[data-at-ex-count]");
    if (cnt) cnt.textContent = rules.length + " shortcuts";
    var list = box.querySelector("[data-at-ex-list]");
    if (!list) return;
    list.innerHTML = rules.length ? rules.map(function (r) {
      return '<div class="at-ex-item" data-at-ex-item="' + esc(r.id) + '">' +
        '<input type="text" class="at-ex-trig" data-at-ex-trig="' + esc(r.id) + '" value="' + esc(r.trigger) + '" maxlength="16" spellcheck="false" />' +
        '<input type="text" class="at-ex-txt" data-at-ex-text="' + esc(r.id) + '" value="' + esc(r.text) + '" />' +
        '<button type="button" class="at-mini" data-at-ex-del="' + esc(r.id) + '" title="Delete shortcut" aria-label="Delete shortcut">×</button>' +
      '</div>';
    }).join("") : '<div class="at-empty">No shortcuts. Add one below.</div>';
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-ex">' +
        '<div class="at-row at-row-gap"><b>Text Expander</b>' +
          '<span class="at-chip" data-tone="ok" data-at-ex-chip>' + (enabled ? "on" : "off") + '</span>' +
          '<span class="at-addon-ver" data-at-ex-count></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Enable expansion"><input type="checkbox" aria-label="Enable expansion" data-at-ex-on' + (enabled ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-ex-list" data-at-ex-list></div>' +
        '<div class="at-row at-row-gap">' +
          '<input type="text" class="at-ex-trig" data-at-ex-new-trig placeholder=";key" maxlength="16" spellcheck="false" />' +
          '<input type="text" class="at-ex-txt" data-at-ex-new-text placeholder="Expansion text" />' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-ex-add>Add</button>' +
        '</div>' +
        '<div class="at-addon-desc">Type a shortcut in the composer and press space — it expands in place.</div>' +
      '</div>';

    var list = box.querySelector("[data-at-ex-list]");
    var cb = box.querySelector("[data-at-ex-on]");
    if (cb) cb.addEventListener("change", function () {
      enabled = !!cb.checked;
      saveOn();
      paint();
      AT.toast("Text Expander " + (enabled ? "on" : "off"));
    });
    if (list) {
      list.addEventListener("change", function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var row = t.closest("[data-at-ex-item]");
        if (!row) return;
        var id = row.getAttribute("data-at-ex-item");
        for (var i = 0; i < rules.length; i++) {
          if (rules[i].id !== id) continue;
          var tr = row.querySelector("[data-at-ex-trig]");
          var tx = row.querySelector("[data-at-ex-text]");
          if (tr) rules[i].trigger = cleanTrigger(tr.value) || rules[i].trigger;
          if (tx) rules[i].text = tx.value;
          save();
          break;
        }
      });
      list.addEventListener("click", function (e) {
        var del = e.target && e.target.closest ? e.target.closest("[data-at-ex-del]") : null;
        if (!del) return;
        var id = del.getAttribute("data-at-ex-del");
        rules = rules.filter(function (r) { return r.id !== id; });
        save();
        paint();
        AT.toast("Shortcut deleted");
      });
    }
    var addBtn = box.querySelector("[data-at-ex-add]");
    if (addBtn) addBtn.addEventListener("click", function () {
      var tr = box.querySelector("[data-at-ex-new-trig]");
      var tx = box.querySelector("[data-at-ex-new-text]");
      var trig = cleanTrigger(tr && tr.value);
      if (!trig) { AT.toast("Shortcut key is empty"); return; }
      if (!tx || !tx.value) { AT.toast("Expansion text is empty"); return; }
      for (var i = 0; i < rules.length; i++) {
        if (rules[i].trigger === trig) { rules[i].text = tx.value; save(); tx.value = ""; paint(); AT.toast("Shortcut updated: " + trig); return; }
      }
      rules.push({ id: uid(), trigger: trig, text: tx.value });
      save();
      tr.value = ""; tx.value = "";
      paint();
      AT.toast("Shortcut added: " + trig);
    });
  }

  var palette = [
    {
      id: "expander.toggle",
      title: "Expander: Toggle on/off",
      subtitle: "Turn composer shortcut expansion on or off",
      keywords: "expander text shortcut snippet toggle on off",
      icon: "EX",
      run: function () { enabled = !enabled; saveOn(); paint(); AT.toast("Text Expander " + (enabled ? "on" : "off")); }
    },
    {
      id: "expander.open",
      title: "Expander: Open shortcuts",
      subtitle: "Edit text-expander shortcuts",
      keywords: "expander text shortcut snippets open edit",
      icon: "EX",
      run: function () { AT.openAddons(); }
    }
  ];

  try {
    AT.expander = {
      list: function () { return rules.map(function (r) { return { id: r.id, trigger: r.trigger, text: r.text }; }); },
      enabled: function () { return enabled; },
      setEnabled: function (on) { enabled = !!on; saveOn(); paint(); return enabled; },
      expandText: expandText
    };
  } catch (e) {}

  AT.addons.register({
    id: "expander",
    name: "Text Expander",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.removeEventListener("input", onInput, true);
    }
  });
})();
