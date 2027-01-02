/*
 * arcode-testing-addons/opsdeck.js
 * "Ops Deck" addon: a landing card grid on an empty chat — quick actions to
 * open Palette, Fuel, Queue, Addons, start a fresh session or drop a starter
 * prompt into the composer. Hides itself once the conversation has turns.
 * State in localStorage["arcode:testing:opsdeck"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:opsdeck";
  var STYLE_ID = "at-style-opsdeck";
  var DECK_ID = "at-opsdeck";
  var SEL = '[data-component="user-message"], [data-component="session-turn"]';
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var deck = null, poll = 0;

  var CARDS = [
    { title: "Command Center", blurb: "Search every action", glyph: "⌘", run: function () { AT.openPalette(); } },
    { title: "Fuel Gauge", blurb: "Usage at a glance", glyph: "%", run: function () { AT.openFuel(); } },
    { title: "Prompt Queue", blurb: "Stage a run of prompts", glyph: "≡", run: function () { AT.openQueue(); } },
    { title: "Addon Loader", blurb: "Search and toggle addons", glyph: "◇", run: function () { AT.openAddons(); } },
    { title: "Agent Theater", blurb: "Watch the agent work", glyph: "▣", run: function () { if (AT.agenttheater) AT.agenttheater.toggle(); } },
    { title: "Starter prompt", blurb: "Explain this codebase", glyph: "✎", run: function () { if (AT.composer && AT.composer.fill) { AT.composer.fill("Explain this codebase"); AT.toast("Starter prompt inserted"); } } }
  ];

  function css() {
    return '#' + DECK_ID + '{position:fixed;left:22px;top:96px;width:252px;z-index:5;display:flex;flex-direction:column;gap:6px;' +
        'font-family:"Segoe UI",Roboto,sans-serif;pointer-events:none}' +
      '#' + DECK_ID + ' h4{margin:0 0 2px;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:var(--at-muted,#8ea3c4);' +
        'padding-left:2px;text-shadow:0 1px 6px rgba(0,0,0,.5)}' +
      '#' + DECK_ID + ' button{pointer-events:auto;display:flex;align-items:center;gap:9px;text-align:left;padding:8px 10px;' +
        'border-radius:10px;border:1px solid var(--at-border-soft,rgba(160,190,255,.16));background:var(--at-bg-2,rgba(12,17,28,.78));' +
        'color:var(--at-text,#dbe6f8);cursor:pointer;backdrop-filter:blur(8px);transition:border-color .15s,transform .15s}' +
      '#' + DECK_ID + ' button:hover{border-color:var(--kit-accent,#d9a84e);transform:translateX(2px)}' +
      '#' + DECK_ID + ' .od-g{flex:0 0 22px;width:22px;height:22px;border-radius:7px;display:flex;align-items:center;justify-content:center;' +
        'background:rgba(160,190,255,.12);color:var(--kit-accent,#d9a84e);font-size:13px}' +
      '#' + DECK_ID + ' .od-t{font-size:12px;font-weight:600;line-height:1.2}' +
      '#' + DECK_ID + ' .od-b{font-size:10px;color:var(--at-muted,#8ea3c4);line-height:1.25}' +
      '@media (prefers-reduced-motion: reduce){#' + DECK_ID + ' button{transition:none}}' +
      '.at-od-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="opsdeck"]'); if (b) render(b); }

  function isEmptyChat() {
    try {
      if (document.querySelectorAll(SEL).length > 0) return false;
      return !!document.querySelector('[data-component="composer"]');
    } catch (e) { return false; }
  }

  function packCountText() {
    var n = 0;
    try { n = (AT.addons && AT.addons.list ? AT.addons.list().length : 0) || 0; } catch (e) { n = 0; }
    return n ? n + " packs to toggle" : "Browse and toggle addons";
  }

  function build() {
    ensureStyle();
    if (deck) return deck;
    deck = document.createElement("div");
    deck.id = DECK_ID;
    deck.setAttribute("aria-label", "Ops Deck");
    deck.innerHTML = '<h4>Ops Deck</h4>' + CARDS.map(function (c, i) {
      return '<button type="button" data-od="' + i + '"><span class="od-g">' + c.glyph + '</span>' +
        '<span><span class="od-t">' + c.title + '</span><br><span class="od-b">' + (c.title === "Addon Loader" ? packCountText() : c.blurb) + '</span></span></button>';
    }).join("");
    document.body.appendChild(deck);
    deck.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-od]") : null;
      if (!b) return;
      var c = CARDS[Number(b.getAttribute("data-od")) | 0];
      if (c) c.run();
      paint();
    });
    return deck;
  }

  function paint() {
    if (!on) { if (deck) deck.hidden = true; return; }
    var empty = isEmptyChat();
    if (!empty) { if (deck) deck.hidden = true; return; }
    build();
    deck.hidden = false;
  }

  function start() { if (!poll) poll = setInterval(paint, 1500); paint(); }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } if (deck) deck.hidden = true; }

  function set(v) {
    on = !!v; save();
    if (on) start(); else stop();
    repaint(); return on;
  }

  ensureStyle();
  if (on) start();

  function render(box) {
    box.innerHTML =
      '<div class="at-od">' +
        '<div class="at-row at-row-gap"><b>Ops Deck</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-od-chip>' + (on ? (isEmptyChat() ? "showing" : "idle") : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Empty-chat landing deck"><input type="checkbox" aria-label="Empty-chat landing deck" data-at-od-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-od-row">' + CARDS.map(function (c) { return '<span class="at-chip" data-tone="muted">' + c.glyph + ' ' + c.title + '</span>'; }).join("") + '</div>' +
        '<div class="at-addon-desc">Landing card grid on an empty chat: Palette, Fuel, Queue, Addons, Agent Theater, starter prompt. Hides once the chat has turns.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-od-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Ops Deck " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "opsdeck.toggle", title: "Ops Deck: Toggle landing cards", subtitle: "Landing card grid on an empty chat", keywords: "ops deck landing home cards new session start", icon: "OD", run: function () { set(!on); AT.toast("Ops Deck " + (on ? "on" : "off")); } }
  ];

  AT.opsdeck = { set: set, enabled: function () { return on; }, visible: function () { return !!(on && deck && !deck.hidden); }, refresh: paint, cards: CARDS.map(function (c) { return c.title; }), toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "opsdeck", name: "Ops Deck", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      if (deck) { deck.remove(); deck = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
