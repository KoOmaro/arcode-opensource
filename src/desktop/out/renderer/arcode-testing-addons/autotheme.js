/*
 * arcode-testing-addons/autotheme.js
 * "Auto Theme" addon: switch the appearance by the clock — a light theme
 * during the day (07:00-19:00) and a dark theme at night. Picks the theme
 * cards in the Appearance dialog and checks once a minute.
 * State in localStorage["arcode:testing:autotheme"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:autotheme";
  var LIGHT = [["paper", "Paper"], ["porcelain", "Porcelain"], ["sakura", "Sakura"], ["linen", "Linen"]];
  var DARK = [["midnight", "Midnight"], ["obsidian", "Obsidian"], ["frost", "Frost"], ["phosphor", "Phosphor"], ["prism", "Prism"], ["vapor", "Vapor"], ["forest", "Forest"], ["ember", "Ember"], ["neon", "Neon"], ["slate", "Slate"], ["oxblood", "Oxblood"], ["espresso", "Espresso"]];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function defaults() { return { enabled: false, light: "paper", dark: "midnight" }; }
  function load() {
    var d = defaults();
    try {
      var raw = JSON.parse(localStorage.getItem(STORE) || "null");
      if (raw && typeof raw === "object") {
        // Only a versioned store records an explicit choice; the old unversioned
        // auto-save (enabled:true written on every boot) is ignored.
        if (raw.v === 2 && typeof raw.enabled === "boolean") d.enabled = raw.enabled;
        if (LIGHT.some(function (x) { return x[0] === raw.light; })) d.light = raw.light;
        if (DARK.some(function (x) { return x[0] === raw.dark; })) d.dark = raw.dark;
      }
    } catch (e) {}
    return d;
  }
  var cfg = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ v: 2, enabled: cfg.enabled, light: cfg.light, dark: cfg.dark })); } catch (e) {} }

  var timerId = 0;
  var applying = false;

  function setCfg(patch) {
    if (patch && typeof patch === "object") {
      if ("enabled" in patch) cfg.enabled = !!patch.enabled;
      if (LIGHT.some(function (x) { return x[0] === patch.light; })) cfg.light = patch.light;
      if (DARK.some(function (x) { return x[0] === patch.dark; })) cfg.dark = patch.dark;
    }
    save();
    paint();
    return { enabled: cfg.enabled, light: cfg.light, dark: cfg.dark };
  }

  function desired(d) {
    var h = (d || new Date()).getHours();
    return (h >= 7 && h < 19) ? cfg.light : cfg.dark;
  }
  function current() {
    try { return document.documentElement.dataset.arcodeTheme || ""; } catch (e) { return ""; }
  }
  function labelFor(id) {
    var all = LIGHT.concat(DARK);
    for (var i = 0; i < all.length; i++) if (all[i][0] === id) return all[i][1];
    return id;
  }

  function captionOf(card) {
    var el = card.querySelector ? card.querySelector(".oc-theme-caption strong") : null;
    return (el && el.textContent ? el.textContent : "").trim();
  }
  function findCard(idOrLabel) {
    var want = String(idOrLabel || "").toLowerCase();
    if (!want) return null;
    var cards = Array.prototype.slice.call(document.querySelectorAll(".oc-theme-card"));
    for (var i = 0; i < cards.length; i++) {
      var cap = captionOf(cards[i]).toLowerCase();
      if (cap === want || cap === labelFor(want).toLowerCase() || cap.replace(/\s+/g, "-") === want) return cards[i];
    }
    return null;
  }

  async function applyTheme(id) {
    var card = findCard(id);
    if (!card) return false;
    var dialog = document.querySelector(".oc-appearance");
    var wasOpen = !!(dialog && (dialog.open || dialog.getBoundingClientRect().width > 50));
    if (dialog && !wasOpen) {
      var trigger = document.querySelector(".oc-theme-trigger") || document.querySelector('[data-slot="arcode-theme-pill"]');
      if (trigger) trigger.click();
      await sleep(240);
    }
    var fresh = findCard(id) || card;
    try { fresh.click(); } catch (e) { return false; }
    await sleep(260);
    if (dialog && !wasOpen) {
      var close = dialog.querySelector(".oc-close");
      if (close) { try { close.click(); } catch (e) {} }
    }
    return true;
  }

  async function apply(force) {
    if (!cfg.enabled && !force) return { ok: false, reason: "disabled" };
    if (applying) return { ok: false, reason: "busy" };
    var want = desired(new Date());
    var cur = current();
    if (cur === want) return { ok: true, changed: false, theme: want };
    applying = true;
    try {
      var ok = await applyTheme(want);
      return { ok: ok, changed: ok && current() !== cur, theme: want, before: cur, after: current() };
    } finally {
      applying = false;
      paint();
    }
  }

  async function tick() {
    if (!cfg.enabled || applying) return;
    var want = desired(new Date());
    if (current() === want) return;
    await apply(false);
  }

  function paint() {
    var box = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="autotheme"]');
    if (!box) return;
    var cb = box.querySelector("[data-at-at-on]");
    if (cb) cb.checked = cfg.enabled;
    var chip = box.querySelector("[data-at-at-chip]");
    if (chip) {
      var cur = current();
      var want = desired(new Date());
      chip.textContent = (cfg.enabled ? "on" : "off") + " · now: " + (cur || "?") + " · want: " + want;
      chip.setAttribute("data-tone", cfg.enabled && cur === want ? "ok" : "muted");
    }
    var ls = box.querySelector("[data-at-at-light]");
    if (ls) ls.value = cfg.light;
    var ds = box.querySelector("[data-at-at-dark]");
    if (ds) ds.value = cfg.dark;
  }

  function optionList(list) {
    return list.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + '</option>'; }).join("");
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-at">' +
        '<div class="at-row at-row-gap"><b>Auto Theme</b>' +
          '<span class="at-chip" data-tone="muted" data-at-at-chip></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Enable auto theme"><input type="checkbox" aria-label="Enable auto theme" data-at-at-on' + (cfg.enabled ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-row at-row-gap">' +
          '<label class="at-addon-desc">Day (07:00–19:00)</label>' +
          '<select class="at-al-select" data-at-at-light>' + optionList(LIGHT) + '</select>' +
          '<label class="at-addon-desc">Night</label>' +
          '<select class="at-al-select" data-at-at-dark>' + optionList(DARK) + '</select>' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-at-apply>Apply now</button>' +
        '</div>' +
        '<div class="at-addon-desc">Checks every minute; switches only when the clock block does not match the current appearance.</div>' +
      '</div>';

    var cb = box.querySelector("[data-at-at-on]");
    if (cb) cb.addEventListener("change", function () {
      setCfg({ enabled: !!cb.checked });
      AT.toast("Auto Theme " + (cfg.enabled ? "on" : "off"));
      if (cfg.enabled) apply(false);
    });
    var ls = box.querySelector("[data-at-at-light]");
    if (ls) ls.addEventListener("change", function () { setCfg({ light: ls.value }); });
    var ds = box.querySelector("[data-at-at-dark]");
    if (ds) ds.addEventListener("change", function () { setCfg({ dark: ds.value }); });
    var ap = box.querySelector("[data-at-at-apply]");
    if (ap) ap.addEventListener("click", function () {
      apply(true).then(function (r) {
        AT.toast(r && r.ok ? ("Theme: " + (r.theme || "")) : "Theme switch failed");
      });
    });
    paint();
  }

  var palette = [
    {
      id: "autotheme.toggle",
      title: "Auto Theme: Toggle by clock",
      subtitle: "Switch light by day and dark by night automatically",
      keywords: "auto theme clock day night light dark appearance schedule",
      icon: "TH",
      run: function () {
        setCfg({ enabled: !cfg.enabled });
        AT.toast("Auto Theme " + (cfg.enabled ? "on" : "off"));
        if (cfg.enabled) apply(false);
      }
    },
    {
      id: "autotheme.apply",
      title: "Auto Theme: Apply now",
      subtitle: "Switch to the theme for the current hour",
      keywords: "auto theme apply now light dark clock",
      icon: "TH",
      run: function () {
        return apply(true).then(function (r) {
          AT.toast(r && r.ok ? ("Theme: " + (r.theme || "")) : "Theme switch failed");
        });
      }
    },
    {
      id: "autotheme.open",
      title: "Auto Theme: Open settings",
      subtitle: "Pick the day and night themes",
      keywords: "auto theme open settings appearance",
      icon: "TH",
      run: function () { AT.openAddons(); }
    }
  ];

  try {
    AT.autotheme = {
      state: function () { return { enabled: cfg.enabled, light: cfg.light, dark: cfg.dark }; },
      set: setCfg,
      apply: apply,
      tick: tick,
      desired: desired,
      current: current,
      themes: function () { return { light: LIGHT.slice(), dark: DARK.slice() }; }
    };
  } catch (e) {}

  if (!timerId) timerId = setInterval(tick, 60000);

  AT.addons.register({
    id: "autotheme",
    name: "Auto Theme",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      if (timerId) { clearInterval(timerId); timerId = 0; }
    }
  });
})();
