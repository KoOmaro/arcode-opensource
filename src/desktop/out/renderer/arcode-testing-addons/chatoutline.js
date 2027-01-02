/*
 * arcode-testing-addons/chatoutline.js
 * "Chat Outline" addon: a table of contents for the conversation — user
 * prompts and markdown headings — with click-to-jump. Scans the live DOM;
 * shows the outline in the addon surface and as a floating rail when on.
 * State in localStorage["arcode:testing:chatoutline"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:chatoutline";
  var STYLE_ID = "at-style-chatoutline";
  var RAIL_ID = "at-chat-outline";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var rail = null;
  var poll = 0;
  var lastKey = "";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function oneLine(s, n) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, n || 64); }

  function css() {
    return '#' + RAIL_ID + '{position:fixed;right:8px;top:88px;width:190px;max-height:56vh;overflow:auto;z-index:55;' +
        'background:rgba(10,14,22,.88);border:1px solid rgba(160,190,255,.18);border-radius:10px;padding:8px 8px 6px;' +
        'font:11px/1.35 "Segoe UI",Roboto,sans-serif;color:#c9d6ee;box-shadow:0 10px 30px rgba(0,0,0,.45);backdrop-filter:blur(8px)}' +
      '#' + RAIL_ID + ' h5{margin:0 0 6px;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#8ea3c4;display:flex;align-items:center;justify-content:space-between}' +
      '#' + RAIL_ID + ' .ath-oi{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;padding:3px 4px;border-radius:5px;cursor:pointer;font:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#' + RAIL_ID + ' .ath-oi:hover{background:rgba(160,190,255,.12)}' +
      '#' + RAIL_ID + ' .ath-oi[data-kind="heading"]{color:#9fd0ff;padding-left:12px}' +
      '#' + RAIL_ID + ' .ath-oi[data-kind="prompt"]{color:#ffd98a}' +
      '#' + RAIL_ID + ' .ath-empty{color:#6f86a8;padding:4px}' +
      '#' + RAIL_ID + ' .ath-close{background:none;border:0;color:#8ea3c4;cursor:pointer;font-size:11px}' +
      '.at-co-list{display:flex;flex-direction:column;gap:2px;margin-top:6px;max-height:180px;overflow:auto}' +
      '.at-co-item{display:flex;gap:6px;align-items:center;background:none;border:1px solid transparent;border-radius:6px;padding:3px 6px;color:inherit;cursor:pointer;text-align:left;font:11px/1.35 inherit}' +
      '.at-co-item:hover{border-color:var(--at-border-soft)}' +
      '.at-co-item[data-kind="prompt"]{color:var(--at-accent,#e8c36a)}' +
      '.at-co-empty{font-size:11px;color:var(--at-muted,#9aa4b2)}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }

  function outline() {
    var out = [];
    var prompts = document.querySelectorAll('[data-component="user-message"]');
    for (var i = 0; i < prompts.length; i++) {
      var p = prompts[i];
      var txt = oneLine(p.textContent, 56);
      if (txt) out.push({ kind: "prompt", text: txt, el: p });
    }
    var heads = document.querySelectorAll('[data-component="session-turn"] h1, [data-component="session-turn"] h2, [data-component="session-turn"] h3, [data-component="session-turn"] h4, main h1, main h2, main h3, main h4');
    var seen = [];
    for (var h = 0; h < heads.length && h < 60; h++) {
      var el = heads[h];
      if (el.closest("#" + RAIL_ID) || el.closest("#at-addons") || el.closest("#at-palette-wrap")) continue;
      var t = oneLine(el.textContent, 56);
      if (!t) continue;
      if (seen.indexOf(t) >= 0) continue;
      seen.push(t);
      out.push({ kind: "heading", text: t, el: el });
    }
    return out;
  }

  function jump(it) {
    if (!it || !it.el) return false;
    try {
      if (it.el.scrollIntoView) it.el.scrollIntoView({ block: "center", behavior: "smooth" });
      it.el.style.transition = "box-shadow .25s";
      var old = it.el.style.boxShadow;
      it.el.style.boxShadow = "0 0 0 2px rgba(217,168,78,.75)";
      setTimeout(function () { try { it.el.style.boxShadow = old || ""; } catch (e) {} }, 900);
      return true;
    } catch (e) { return false; }
  }

  function buildRail() {
    if (rail) return rail;
    rail = document.createElement("aside");
    rail.id = RAIL_ID;
    rail.setAttribute("aria-label", "Chat outline");
    rail.innerHTML = '<h5><span>Outline</span><button type="button" class="ath-close" data-co-close>hide</button></h5><div data-co-items></div>';
    document.body.appendChild(rail);
    rail.querySelector("[data-co-close]").addEventListener("click", function () { set(false); AT.toast("Chat Outline off"); });
    rail.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-co-jump]") : null;
      if (!b) return;
      var list = outline();
      var it = list[Number(b.getAttribute("data-co-jump"))];
      if (it) jump(it);
    });
    return rail;
  }

  function paint() {
    var list = outline();
    var key = list.map(function (x) { return x.kind + ":" + x.text; }).join("|");
    if (key === lastKey) return list;
    lastKey = key;
    if (rail) {
      var host = rail.querySelector("[data-co-items]");
      if (host) {
        host.innerHTML = list.length
          ? list.map(function (x, i) {
              return '<button type="button" class="ath-oi" data-kind="' + x.kind + '" data-co-jump="' + i + '" title="' + esc(x.text) + '">' +
                (x.kind === "prompt" ? "› " : "") + esc(x.text) + '</button>';
            }).join("")
          : '<div class="ath-empty">No prompts or headings yet.</div>';
      }
    }
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="chatoutline"]');
    if (b) {
      var cnt = b.querySelector("[data-co-count]");
      if (cnt) cnt.textContent = String(list.length);
      var host2 = b.querySelector("[data-co-list]");
      if (host2) {
        host2.innerHTML = list.length
          ? list.slice(0, 24).map(function (x, i) {
              return '<button type="button" class="at-co-item" data-kind="' + x.kind + '" data-co-go="' + i + '">' + esc(x.text) + '</button>';
            }).join("")
          : '<div class="at-co-empty">No prompts or headings yet.</div>';
      }
    }
    return list;
  }

  function startPoll() {
    if (poll) return;
    poll = setInterval(function () { if (on) paint(); }, 1400);
    paint();
  }
  function stopPoll() { if (poll) { clearInterval(poll); poll = 0; } }

  function set(v) {
    on = !!v;
    save();
    if (on) { ensureStyle(); buildRail(); rail.hidden = false; startPoll(); }
    else { stopPoll(); if (rail) rail.hidden = true; }
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="chatoutline"]');
    if (b) render(b);
    return on;
  }

  ensureStyle();

  function render(box) {
    box.innerHTML =
      '<div class="at-co">' +
        '<div class="at-row at-row-gap"><b>Chat Outline</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-co-chip>' + (on ? "on" : "off") + '</span>' +
          '<span class="at-chip" data-tone="muted"><span data-co-count>0</span> entries</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-co-scan>Scan</button>' +
          '<label class="at-switch" title="Floating outline rail"><input type="checkbox" aria-label="Floating outline rail" data-at-co-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-co-list" data-co-list></div>' +
        '<div class="at-addon-desc">Table of contents for the chat: user prompts and headings with click-to-jump. Floating rail on the right when on.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-co-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Chat Outline " + (on ? "on" : "off")); });
    var sc = box.querySelector("[data-at-co-scan]");
    if (sc) sc.addEventListener("click", function () { lastKey = ""; var n = paint().length; AT.toast("Outline: " + n + " entries"); });
    box.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-co-go]") : null;
      if (!b) return;
      var it = outline()[Number(b.getAttribute("data-co-go"))];
      if (it) jump(it);
    });
    paint();
  }

  var palette = [
    { id: "chatoutline.toggle", title: "Chat Outline: Toggle outline rail", subtitle: "Prompts + headings with click-to-jump", keywords: "outline toc chat headings prompts jump navigate", icon: "CO", run: function () { set(!on); AT.toast("Chat Outline " + (on ? "on" : "off")); } },
    { id: "chatoutline.scan", title: "Chat Outline: Rescan", subtitle: "Rebuild the outline from the visible chat", keywords: "outline toc rescan chat", icon: "CO", run: function () { lastKey = ""; var n = paint().length; AT.toast("Outline: " + n + " entries"); } }
  ];

  AT.chatoutline = { entries: function () { return outline().map(function (x) { return { kind: x.kind, text: x.text }; }); }, jump: function (i) { return jump(outline()[Number(i) || 0]); }, set: set, enabled: function () { return on; }, refresh: paint, toggle: function () { return set(!on); } };

  if (on) { buildRail(); startPoll(); }

  AT.addons.register({
    id: "chatoutline", name: "Chat Outline", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stopPoll();
      if (rail) { rail.remove(); rail = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
