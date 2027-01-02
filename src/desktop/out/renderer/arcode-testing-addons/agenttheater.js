/*
 * arcode-testing-addons/agenttheater.js
 * "Agent Theater" addon: a live mission-control showcase of the agent at
 * work. Overlay (full-screen) or dock (corner HUD) modes. Shows the state
 * ribbon (idle / thinking / streaming), agent cards with activity pulse,
 * a streaming ticker of the latest turn text, the queue lanes, and fuel.
 * Reads the DOM + ArcodeTesting.queue / getFuel only — no app bundle edits.
 * State in localStorage["arcode:testing:agenttheater"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:agenttheater";
  var STYLE_ID = "at-style-agenttheater";
  var ROOT_ID = "at-agent-theater";
  var TURN_SEL = '[data-component="session-turn"], [data-component="user-message"]';
  var cfg = { open: false, mode: "overlay" };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    // Only the mode persists. "open" is runtime state: restoring it would put a
    // full-screen blocking overlay back over the app on the next addon load.
    if (raw && typeof raw === "object") { if (raw.mode === "dock") cfg.mode = "dock"; }
  } catch (e) {}

  var root = null;
  var raf = 0;
  var poll = 0;
  var obs = null;
  var startedAt = 0;
  var lastLen = -1;
  var lastTick = Date.now();
  var speed = 0; // chars/sec
  var lanes = {}; // key -> { text, state, t0, chars }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ mode: cfg.mode })); } catch (e) {}
  }
  function oneLine(s, n) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, n || 90); }

  function css() {
    return '' +
      '#at-agent-theater{position:fixed;z-index:70;color:#e9eef8;font:12px/1.45 "Segoe UI",Roboto,sans-serif;pointer-events:none}' +
      '#at-agent-theater[data-mode="overlay"]{inset:0;background:radial-gradient(1200px 600px at 50% 20%,rgba(30,40,70,.55),rgba(4,6,10,.92) 70%);backdrop-filter:blur(6px);display:flex;flex-direction:column;gap:12px;padding:22px 26px;pointer-events:auto}' +
      '#at-agent-theater[data-mode="dock"]{right:16px;bottom:40px;width:300px;background:rgba(8,11,18,.9);border:1px solid rgba(160,190,255,.2);border-radius:12px;padding:10px 12px;box-shadow:0 12px 40px rgba(0,0,0,.5);max-height:60vh;overflow:hidden}' +
      '#at-agent-theater[hidden]{display:none !important}' +
      '.ath-ribbon{display:flex;align-items:center;gap:14px;flex-wrap:wrap}' +
      '.ath-state{display:inline-flex;align-items:center;gap:7px;padding:3px 10px;border-radius:999px;font-weight:600;letter-spacing:.06em;font-size:11px;text-transform:uppercase}' +
      '.ath-state i{width:8px;height:8px;border-radius:50%;display:block;background:currentColor}' +
      '.ath-state[data-s="idle"]{color:#8fb0c2;background:rgba(143,176,194,.12)}' +
      '.ath-state[data-s="thinking"]{color:#ffcc4d;background:rgba(255,204,77,.12)}' +
      '.ath-state[data-s="streaming"]{color:#5fd4ff;background:rgba(95,212,255,.14)}' +
      '.ath-state[data-s="streaming"] i{animation:ath-pulse .9s ease-in-out infinite}' +
      '@keyframes ath-pulse{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.15)}}' +
      '.ath-clock{font-family:ui-monospace,Consolas,monospace;color:#c9d6ee;font-size:12px}' +
      '.ath-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;flex:1 1 auto;min-height:0;overflow:auto}' +
      '#at-agent-theater[data-mode="dock"] .ath-grid{grid-template-columns:1fr;max-height:30vh}' +
      '.ath-card{border:1px solid rgba(160,190,255,.16);border-radius:10px;padding:10px 12px;background:rgba(14,19,30,.88);position:relative;overflow:hidden;min-height:74px}' +
      '.ath-card[data-s="streaming"]{border-color:rgba(95,212,255,.55);box-shadow:0 0 0 1px rgba(95,212,255,.18),0 0 22px rgba(95,212,255,.12) inset}' +
      '.ath-card[data-s="streaming"]::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(95,212,255,.14) 50%,transparent 70%);animation:ath-shimmer 1.6s linear infinite}' +
      '@keyframes ath-shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}' +
      '.ath-card[data-s="thinking"]{border-color:rgba(255,204,77,.45)}' +
      '.ath-card[data-s="done"]{border-color:rgba(111,242,193,.5)}' +
      '.ath-card h4{margin:0 0 4px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#9fb4d6;display:flex;align-items:center;gap:6px}' +
      '.ath-orb{width:10px;height:10px;border-radius:50%;display:inline-block;background:#8fb0c2}' +
      '.ath-card[data-s="thinking"] .ath-orb{background:#ffcc4d;animation:ath-pulse 1.2s ease-in-out infinite}' +
      '.ath-card[data-s="streaming"] .ath-orb{background:#5fd4ff;animation:ath-pulse .7s ease-in-out infinite}' +
      '.ath-card[data-s="done"] .ath-orb{background:#6ff2c1}' +
      '.ath-title{color:#e9eef8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}' +
      '.ath-meta{color:#8ea3c4;font-size:10px;margin-top:4px;font-family:ui-monospace,Consolas,monospace}' +
      '.ath-feed{border:1px solid rgba(160,190,255,.14);border-radius:10px;background:rgba(6,9,15,.86);padding:8px 12px;font-family:ui-monospace,Consolas,monospace;font-size:11px;color:#b8c7e4;max-height:76px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
      '#at-agent-theater[data-mode="dock"] .ath-feed{display:none}' +
      '.ath-foot{display:flex;gap:16px;align-items:center;flex-wrap:wrap;color:#8ea3c4;font-size:11px}' +
      '.ath-foot b{color:#e9eef8}' +
      '#at-agent-theater[data-mode="dock"] .ath-foot{flex-wrap:wrap;gap:8px}' +
      '.ath-meter{height:4px;border-radius:2px;background:rgba(160,190,255,.15);flex:1 1 60px;min-width:40px;overflow:hidden}' +
      '.ath-meter i{display:block;height:100%;background:linear-gradient(90deg,#5fd4ff,#6ff2c1);width:0%}' +
      '.ath-close{pointer-events:auto;cursor:pointer;border:1px solid rgba(160,190,255,.25);background:rgba(20,28,44,.8);color:#c9d6ee;border-radius:6px;padding:2px 8px;font-size:11px}' +
      '.ath-close:hover{border-color:rgba(160,190,255,.6)}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }

  function turns() { return Array.prototype.slice.call(document.querySelectorAll(TURN_SEL)); }

  function busyInfo() {
    var form = document.querySelector('[data-component="composer"]');
    if (!form) return { busy: false, streaming: false };
    var streaming = !!form.querySelector('[data-state="streaming"], [aria-label*="stop" i], [aria-label*="abort" i]');
    var send = form.querySelector('button[aria-label="Send"]');
    var hasText = !!(form.querySelector('[data-component="composer-editor"]') || {}).textContent;
    return { busy: streaming || !send, streaming: streaming };
  }

  function build() {
    ensureStyle();
    if (root) return root;
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.hidden = !cfg.open;
    root.setAttribute("data-mode", cfg.mode);
    root.innerHTML =
      '<div class="ath-ribbon">' +
        '<span class="ath-state" data-s="idle" data-ath-state><i></i><span data-ath-state-label>idle</span></span>' +
        '<span class="ath-clock" data-ath-clock>00:00</span>' +
        '<span class="ath-clock">queue <b data-ath-q>0</b></span>' +
        '<span class="ath-clock">fuel <b data-ath-fuel>--</b>%</span>' +
        '<span style="flex:1 1 auto"></span>' +
        '<button type="button" class="ath-close" data-ath-mode>Dock</button>' +
        '<button type="button" class="ath-close" data-ath-close title="Close (Esc)">Esc</button>' +
      '</div>' +
      '<div class="ath-grid" data-ath-grid></div>' +
      '<div class="ath-feed" data-ath-feed>waiting for agent activity…</div>' +
      '<div class="ath-foot">' +
        '<span><b data-ath-n>0</b> turns</span>' +
        '<span>speed <b data-ath-speed>0</b> c/s</span>' +
        '<span style="display:flex;align-items:center;gap:6px;min-width:120px">fuel <span class="ath-meter"><i data-ath-bar></i></span></span>' +
      '</div>';
    document.body.appendChild(root);
    root.querySelector("[data-ath-close]").addEventListener("click", function () { hide(); AT.toast("Agent Theater hidden"); });
    root.addEventListener("click", function (e) {
      var tg = e.target;
      if (tg && tg.closest && tg.closest("button, .ath-card, .ath-feed")) return;
      hide(); AT.toast("Agent Theater hidden");
    });
    root.querySelector("[data-ath-mode]").addEventListener("click", function () {
      cfg.mode = cfg.mode === "dock" ? "overlay" : "dock";
      root.setAttribute("data-mode", cfg.mode);
      root.querySelector("[data-ath-mode]").textContent = cfg.mode === "dock" ? "Overlay" : "Dock";
      save();
    });
    return root;
  }

  function stateOf() {
    var b = busyInfo();
    var ts = turns();
    var last = ts.length ? ts[ts.length - 1] : null;
    var len = last ? (last.innerText || last.textContent || "").length : 0;
    var now = Date.now();
    var dt = Math.max(50, now - lastTick);
    if (last && lastLen >= 0 && len > lastLen) {
      var delta = len - lastLen;
      speed = Math.round(speed * 0.5 + (delta / (dt / 1000)) * 0.5);
    } else if (now - lastTick > 1500) {
      speed = Math.round(speed * 0.7);
    }
    lastLen = len;
    lastTick = now;
    var s;
    if (b.streaming) s = "streaming";
    else if (b.busy) s = "thinking";
    else s = "idle";
    return { state: s, turns: ts, last: last, len: len, busy: b };
  }

  function paint() {
    if (!root || root.hidden) return;
    var st = stateOf();
    var now = Date.now();
    if (st.state !== "idle" && !startedAt) startedAt = now;
    if (st.state === "idle" && startedAt && now - startedAt > 4000) startedAt = 0;
    var elState = root.querySelector("[data-ath-state]");
    elState.setAttribute("data-s", st.state);
    elState.querySelector("[data-ath-state-label]").textContent = st.state;
    var clk = root.querySelector("[data-ath-clock]");
    var secs = Math.floor((startedAt ? now - startedAt : 0) / 1000);
    clk.textContent = (secs < 10 ? "0" : "") + secs + "s";
    root.querySelector("[data-ath-q]").textContent = String((AT.queue && AT.queue.list ? AT.queue.list().length : 0));
    var fp = "--";
    try {
      var f = AT.getFuel && AT.getFuel();
      if (f && f.limit) {
        var used = f.used != null ? f.used : (f.limit - (f.remaining || 0));
        fp = String(Math.max(0, Math.min(100, Math.round(100 - (used / f.limit) * 100))));
      }
    } catch (e) {}
    root.querySelector("[data-ath-fuel]").textContent = fp;
    var bar = root.querySelector("[data-ath-bar]");
    if (bar) bar.style.width = (fp === "--" ? "0" : fp) + "%";
    root.querySelector("[data-ath-n]").textContent = String(st.turns.length);
    root.querySelector("[data-ath-speed]").textContent = String(speed);

    // cards: main lane + queue lane(s)
    var grid = root.querySelector("[data-ath-grid]");
    var arr = [];
    var lastTxt = st.last ? oneLine(st.last.innerText || st.last.textContent || "", 140) : "";
    arr.push({ id: "main", title: "Main agent", s: st.state, text: lastTxt || (st.state === "idle" ? "standing by" : "working…"), meta: st.turns.length + " turns · " + speed + " c/s" });
    try {
      var q = AT.queue && AT.queue.list ? AT.queue.list() : [];
      for (var i = 0; i < Math.min(q.length, 6); i++) {
        var it = q[i];
        arr.push({ id: "q" + i, title: "Queue lane " + (i + 1), s: it.status === "done" ? "done" : (st.busy && i === 0 ? "thinking" : "idle"), text: oneLine(it.text, 100), meta: it.status || "pending" });
      }
    } catch (e) {}
    grid.innerHTML = arr.map(function (c) {
      return '<div class="ath-card" data-s="' + esc(c.s) + '">' +
        '<h4><span class="ath-orb"></span>' + esc(c.title) + '</h4>' +
        '<div class="ath-title">' + esc(c.text) + '</div>' +
        '<div class="ath-meta">' + esc(c.meta) + '</div></div>';
    }).join("");
    var feed = root.querySelector("[data-ath-feed]");
    if (feed) feed.textContent = st.last ? lastTxt : "waiting for agent activity…";
  }

  function loop() {
    raf = 0;
    if (!root || root.hidden) return;
    paint();
    raf = requestAnimationFrame(loop);
  }
  function startLoop() { if (!raf) raf = requestAnimationFrame(loop); }
  function stopLoop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  function show() {
    cfg.open = true; save();
    if (cfg.mode === "overlay") { try { if (AT.closeAll) AT.closeAll(); } catch (e) {} }
    build();
    root.hidden = false;
    startedAt = 0; lastLen = -1;
    startLoop();
    return true;
  }
  function hide() {
    cfg.open = false; save();
    if (root) root.hidden = true;
    stopLoop();
    return false;
  }
  function toggle() { return cfg.open ? hide() : show(); }
  function setMode(m) {
    cfg.mode = m === "dock" ? "dock" : "overlay";
    if (root) {
      root.setAttribute("data-mode", cfg.mode);
      var b = root.querySelector("[data-ath-mode]");
      if (b) b.textContent = cfg.mode === "dock" ? "Overlay" : "Dock";
    }
    save();
    return cfg.mode;
  }

  // Auto-open when the agent goes busy (optional? default off to avoid surprise)
  function onKey(e) {
    if (e.key === "Escape" && cfg.open && !e.ctrlKey && !e.altKey && !e.metaKey) {
      hide();
    }
  }

  ensureStyle();
  save();
  window.addEventListener("keydown", onKey);

  function render(box) {
    box.innerHTML =
      '<div class="at-ath">' +
        '<div class="at-row at-row-gap"><b>Agent Theater</b>' +
          '<span class="at-chip" data-tone="' + (cfg.open ? "ok" : "muted") + '" data-at-ath-chip>' + (cfg.open ? cfg.mode : "hidden") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-ath-mode>Dock</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-ath-toggle>' + (cfg.open ? "Hide" : "Show") + '</button>' +
        '</div>' +
        '<div class="at-addon-desc">Live mission-control showcase: state ribbon (idle / thinking / streaming), agent cards, ticker feed, queue lanes, fuel meter. Overlay or corner dock.</div>' +
      '</div>';
    var t = box.querySelector("[data-at-ath-toggle]");
    if (t) t.addEventListener("click", function () { toggle(); AT.toast("Agent Theater " + (cfg.open ? "shown" : "hidden")); });
    var m = box.querySelector("[data-at-ath-mode]");
    if (m) m.addEventListener("click", function () { setMode(cfg.mode === "dock" ? "overlay" : "dock"); AT.toast("Agent Theater: " + cfg.mode); });
  }

  var palette = [
    {
      id: "agenttheater.toggle",
      title: "Agent Theater: Toggle showcase",
      subtitle: "Live agent showcase — state ribbon, agent cards, feed, queue lanes",
      keywords: "agent theater showcase dashboard overlay dock hud live",
      icon: "AT",
      run: function () { toggle(); AT.toast("Agent Theater " + (cfg.open ? "shown" : "hidden")); }
    },
    {
      id: "agenttheater.dock",
      title: "Agent Theater: Dock mode",
      subtitle: "Corner HUD instead of full-screen overlay",
      keywords: "agent theater dock hud corner mode",
      icon: "AT",
      run: function () { show(); setMode(cfg.mode === "dock" ? "overlay" : "dock"); AT.toast("Agent Theater: " + cfg.mode); }
    }
  ];

  AT.agenttheater = {
    show: show, hide: hide, toggle: toggle, setMode: setMode,
    isOpen: function () { return !!cfg.open; },
    mode: function () { return cfg.mode; },
    state: function () { var s = stateOf(); return { state: s.state, turns: s.turns.length, speed: speed, open: cfg.open, mode: cfg.mode }; }
  };

  AT.addons.register({
    id: "agenttheater",
    name: "Agent Theater",
    version: "1.0.1",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      stopLoop();
      window.removeEventListener("keydown", onKey);
      if (obs) { try { obs.disconnect(); } catch (e) {} obs = null; }
      if (root) { root.remove(); root = null; }
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
