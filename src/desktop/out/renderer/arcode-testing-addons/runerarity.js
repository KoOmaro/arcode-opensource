/*
 * arcode-testing-addons/runerarity.js
 * "Rune Rarity" addon: deterministic rarity tiers (common, uncommon, rare,
 * epic, legendary) painted as a colored left rail + label on every Addon
 * Loader card. A MutationObserver repaints after each loader render.
 * State in localStorage["arcode:testing:runerarity"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runerarity";
  var STYLE_ID = "at-style-runerarity";
  var TIERS = ["common", "uncommon", "rare", "epic", "legendary"];
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var obs = null;
  var raf = 0;
  var waitTid = 0;

  function hash(s) {
    var h = 0;
    s = String(s || "");
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function tierOf(id) {
    var r = hash(id) % 100;
    if (r < 40) return "common";
    if (r < 70) return "uncommon";
    if (r < 88) return "rare";
    if (r < 97) return "epic";
    return "legendary";
  }

  function css() {
    var q = '#at-addons-body .at-addon';
    return q + '{position:relative;border-left:3px solid var(--at-rarity,transparent) !important;padding-left:9px}' +
      q + '::after{content:attr(data-at-rarity);position:absolute;right:9px;top:7px;font-size:9px;letter-spacing:.09em;text-transform:uppercase;color:var(--at-rarity);opacity:.8;pointer-events:none}' +
      q + '[data-at-rarity="common"]{--at-rarity:#9aa4b2}' +
      q + '[data-at-rarity="uncommon"]{--at-rarity:#5fd48a}' +
      q + '[data-at-rarity="rare"]{--at-rarity:#5aa9ff}' +
      q + '[data-at-rarity="epic"]{--at-rarity:#c48cff}' +
      q + '[data-at-rarity="legendary"]{--at-rarity:#ffc14d}' +
      '.at-rr-counts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}' +
      '.at-rr-counts .at-chip[data-rarity="common"]{color:#9aa4b2}' +
      '.at-rr-counts .at-chip[data-rarity="uncommon"]{color:#5fd48a}' +
      '.at-rr-counts .at-chip[data-rarity="rare"]{color:#5aa9ff}' +
      '.at-rr-counts .at-chip[data-rarity="epic"]{color:#c48cff}' +
      '.at-rr-counts .at-chip[data-rarity="legendary"]{color:#ffc14d}';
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

  function paint() {
    raf = 0;
    if (!on) return;
    var cards = document.querySelectorAll("#at-addons-body .at-addon");
    for (var i = 0; i < cards.length; i++) {
      var el = cards[i];
      var id = el.getAttribute("data-addon") || "";
      if (!id) {
        var nm = el.querySelector(".at-addon-name");
        id = nm ? (nm.textContent || "") : "";
      }
      var t = tierOf(id);
      if (el.getAttribute("data-at-rarity") !== t) el.setAttribute("data-at-rarity", t);
    }
    var counts = {};
    for (var j = 0; j < TIERS.length; j++) counts[TIERS[j]] = 0;
    for (var k = 0; k < cards.length; k++) {
      var tt = cards[k].getAttribute("data-at-rarity");
      if (counts[tt] != null) counts[tt]++;
    }
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runerarity"]');
    if (b) {
      for (var t2 in counts) {
        var n = b.querySelector('[data-at-rr-n="' + t2 + '"]');
        if (n) n.textContent = String(counts[t2]);
      }
    }
  }

  function schedule() {
    if (raf || !on) return;
    raf = requestAnimationFrame(paint);
  }

  function cancelPaint() {
    if (raf) { try { cancelAnimationFrame(raf); } catch (e) {} raf = 0; }
  }

  function stopWait() {
    if (waitTid) { clearInterval(waitTid); waitTid = 0; }
  }

  function observe() {
    if (obs) return;
    var body = document.getElementById("at-addons-body");
    if (!body) return;
    obs = new MutationObserver(schedule);
    obs.observe(body, { childList: true, subtree: true });
  }

  function stopObserve() {
    if (obs) { try { obs.disconnect(); } catch (e) {} obs = null; }
  }

  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }

  function set(v) {
    on = !!v;
    ensureStyle();
    save();
    if (on) {
      document.documentElement.setAttribute("data-at-runerarity", "on");
      observe();
      schedule();
    } else {
      document.documentElement.removeAttribute("data-at-runerarity");
      stopObserve();
      stopWait();
      cancelPaint();
      var cards = document.querySelectorAll("#at-addons-body .at-addon");
      for (var i = 0; i < cards.length; i++) cards[i].removeAttribute("data-at-rarity");
    }
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runerarity"]');
    if (b) render(b);
    return on;
  }

  ensureStyle();
  if (on) {
    document.documentElement.setAttribute("data-at-runerarity", "on");
    if (document.getElementById("at-addons-body")) observe();
    else {
      var tries = 0;
      stopWait();
      waitTid = setInterval(function () {
        if (!on || document.getElementById("at-addons-body") || ++tries > 40) {
          stopWait();
          if (on) { observe(); schedule(); }
        }
      }, 250);
    }
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-rr">' +
        '<div class="at-row at-row-gap"><b>Rune Rarity</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '">' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Tier rails on addon cards"><input type="checkbox" aria-label="Tier rails on addon cards" data-at-rr-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-rr-counts">' +
          TIERS.map(function (t) {
            return '<span class="at-chip" data-rarity="' + t + '" data-tone="muted">' + t + ' <b data-at-rr-n="' + t + '">0</b></span>';
          }).join("") +
        '</div>' +
        '<div class="at-addon-desc">Deterministic tiers (common to legendary) on every addon card: colored rail + label.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-rr-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Rune Rarity " + (on ? "on" : "off")); });
    paint();
  }

  var palette = [
    {
      id: "runerarity.toggle",
      title: "Rune Rarity: Toggle addon tiers",
      subtitle: "Colored rarity rails on Addon Loader cards",
      keywords: "rune rarity tier addon card badge skin",
      icon: "RR",
      run: function () { set(!on); AT.toast("Rune Rarity " + (on ? "on" : "off")); }
    }
  ];

  AT.runerarity = { tiers: TIERS.slice(), tierOf: tierOf, refresh: paint, set: set, enabled: function () { return on; } };

  AT.addons.register({
    id: "runerarity",
    name: "Rune Rarity",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      stopObserve();
      stopWait();
      cancelPaint();
      document.documentElement.removeAttribute("data-at-runerarity");
      var cards = document.querySelectorAll("#at-addons-body .at-addon");
      for (var i = 0; i < cards.length; i++) cards[i].removeAttribute("data-at-rarity");
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
