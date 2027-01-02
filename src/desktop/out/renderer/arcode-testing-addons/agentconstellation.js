/*
 * arcode-testing-addons/agentconstellation.js
 * "Agent Constellation" addon: an SVG map of the conversation — one node per
 * user prompt and agent turn, joined by a line — with click-to-jump. The
 * panel floats bottom-left and refreshes while open.
 * State in localStorage["arcode:testing:agentconstellation"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:agentconstellation";
  var STYLE_ID = "at-style-agentconstellation";
  var ROOT_ID = "at-agent-constellation";
  var SEL = '[data-component="user-message"], [data-component="session-turn"]';
  var on = false;
  try { if (localStorage.getItem(STORE) === "on") on = true; } catch (e) {}
  var root = null, poll = 0, lastKey = "";

  function oneLine(s, n) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, n || 60); }
  function css() {
    return '#' + ROOT_ID + '{position:fixed;left:10px;bottom:64px;z-index:54;width:380px;max-width:72vw;' +
        'background:rgba(10,14,22,.93);border:1px solid rgba(160,190,255,.2);border-radius:12px;padding:8px 10px;' +
        'color:#c9d6ee;font:10px/1.4 "Segoe UI",Roboto,sans-serif;box-shadow:0 16px 44px rgba(0,0,0,.5);backdrop-filter:blur(10px)}' +
      '#' + ROOT_ID + ' h4{margin:0 0 4px;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#8ea3c4;display:flex;align-items:center;gap:8px}' +
      '#' + ROOT_ID + ' svg{display:block;width:100%;height:120px;cursor:pointer}' +
      '#' + ROOT_ID + ' .ac-node{cursor:pointer}' +
      '#' + ROOT_ID + ' .ac-node:hover circle{stroke:#fff}' +
      '#' + ROOT_ID + ' .ac-empty{color:#5d7394;font-size:10px;padding:14px 2px;text-align:center}' +
      '#' + ROOT_ID + ' .ac-btn{border:1px solid rgba(160,190,255,.25);background:rgba(20,28,44,.85);color:#c9d6ee;border-radius:5px;padding:1px 7px;font:10px/1.4 inherit;cursor:pointer}' +
      '.at-ac-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="agentconstellation"]'); if (b) render(b); }

  function turns() { return Array.prototype.slice.call(document.querySelectorAll(SEL)); }

  function jump(el) {
    if (!el) return false;
    try {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      var old = el.style.boxShadow;
      el.style.transition = "box-shadow .25s";
      el.style.boxShadow = "0 0 0 2px rgba(217,168,78,.75)";
      setTimeout(function () { try { el.style.boxShadow = old || ""; } catch (e) {} }, 900);
      return true;
    } catch (e) { return false; }
  }

  function paint() {
    if (!root) return;
    var ts = turns();
    var key = ts.length + ":" + (ts.length ? (ts[ts.length - 1].innerText || "").length : 0);
    if (key === lastKey) return;
    lastKey = key;
    var host = root.querySelector("[data-ac-host]");
    if (!host) return;
    if (!ts.length) { host.innerHTML = '<div class="ac-empty">No turns yet — send a prompt to light the constellation.</div>'; return; }
    var W = 360, H = 120, n = Math.min(ts.length, 40), start = ts.length - n;
    var pts = [];
    for (var i = 0; i < n; i++) {
      var x = n === 1 ? W / 2 : 16 + (i * (W - 32)) / (n - 1);
      var y = H / 2 + Math.sin(i * 0.9) * 32 * (n > 2 ? 1 : 0);
      pts.push([Math.round(x), Math.round(y)]);
    }
    var path = pts.map(function (p, i) { return (i ? "L" : "M") + p[0] + " " + p[1]; }).join(" ");
    var nodes = "";
    for (var k = 0; k < n; k++) {
      var el = ts[start + k];
      var isUser = (el.getAttribute("data-component") || "") === "user-message";
      var tip = oneLine(el.innerText || el.textContent || "", 56);
      nodes += '<g class="ac-node" data-ac-i="' + (start + k) + '"><title>' + tip.replace(/&/g, "&amp;").replace(/</g, "&lt;") + '</title>' +
        '<circle cx="' + pts[k][0] + '" cy="' + pts[k][1] + '" r="' + (isUser ? 5 : 4) + '" fill="' + (isUser ? "#d9a84e" : "#5fd4ff") + '" stroke="rgba(255,255,255,.35)" stroke-width="1"/>' +
        (isUser ? "" : '<circle cx="' + pts[k][0] + '" cy="' + pts[k][1] + '" r="8" fill="none" stroke="rgba(95,212,255,.25)" stroke-width="1"/>') +
        '</g>';
    }
    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Conversation constellation">' +
      '<path d="' + path + '" fill="none" stroke="rgba(160,190,255,.22)" stroke-width="1"/>' + nodes + '</svg>';
    var svg = host.querySelector("svg");
    if (svg) svg.addEventListener("click", function (e) {
      var g = e.target && e.target.closest ? e.target.closest(".ac-node") : null;
      if (!g) return;
      var all = turns();
      jump(all[Number(g.getAttribute("data-ac-i")) | 0]);
    });
  }

  function build() {
    ensureStyle();
    if (root) return root;
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("aria-label", "Agent Constellation");
    root.innerHTML = '<h4><span>Agent Constellation</span><span data-ac-count style="color:#5d7394"></span><span style="flex:1 1 auto"></span>' +
      '<button type="button" class="ac-btn" data-ac-close>hide</button></h4><div data-ac-host></div>';
    document.body.appendChild(root);
    root.querySelector("[data-ac-close]").addEventListener("click", function () { set(false); });
    return root;
  }

  function start() { if (!poll) { poll = setInterval(function () { if (on) paint(); }, 1500); } lastKey = ""; paint(); }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } }

  function set(v) {
    on = !!v; save();
    if (on) { build(); root.hidden = false; start(); }
    else { stop(); if (root) root.hidden = true; }
    repaint(); return on;
  }

  ensureStyle();

  function render(box) {
    var n = turns().length;
    box.innerHTML =
      '<div class="at-ac">' +
        '<div class="at-row at-row-gap"><b>Agent Constellation</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-ac-chip>' + (on ? "shown" : "hidden") + '</span>' +
          '<span class="at-chip" data-tone="muted"><span data-at-ac-count>' + n + '</span> nodes</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Conversation node map"><input type="checkbox" aria-label="Conversation node map" data-at-ac-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-ac-row"><span class="at-chip" data-tone="muted">gold = prompt</span><span class="at-chip" data-tone="muted">cyan = agent turn</span></div>' +
        '<div class="at-addon-desc">SVG constellation of the conversation: one node per prompt and reply, click a node to jump to that turn.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-ac-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Agent Constellation " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "agentconstellation.toggle", title: "Agent Constellation: Toggle map", subtitle: "SVG node map of the conversation", keywords: "agent constellation graph svg turns nodes map", icon: "AC", run: function () { set(!on); AT.toast("Agent Constellation " + (on ? "on" : "off")); } },
    { id: "agentconstellation.refresh", title: "Agent Constellation: Refresh", subtitle: "Rebuild the node map", keywords: "agent constellation refresh rebuild", icon: "AC", run: function () { lastKey = ""; paint(); AT.toast("Constellation refreshed"); } }
  ];

  AT.agentconstellation = { set: set, refresh: paint, enabled: function () { return on; }, isOpen: function () { return !!(on && root && !root.hidden); }, count: function () { return turns().length; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "agentconstellation", name: "Agent Constellation", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      if (root) { root.remove(); root = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
