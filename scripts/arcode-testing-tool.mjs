#!/usr/bin/env node
/*
 * arcode-testing-tool.mjs
 * Self-check command for the experimental Arcode testing addon
 * (arcode-testing-features.js). It does NOT touch the app bundle.
 *
 *   node scripts/arcode-testing-tool.mjs           static checks + live run
 *   node scripts/arcode-testing-tool.mjs --quick   syntax + static checks only
 *   node scripts/arcode-testing-tool.mjs --json    machine-readable summary
 *   node scripts/arcode-testing-tool.mjs --live    static checks + boot an
 *                                                  isolated Electron profile,
 *                                                  drive the addon over CDP
 *   node scripts/arcode-testing-tool.mjs --exe     static checks + launch
 *                                                  "Arcode Testing.exe" against
 *                                                  a throwaway profile and
 *                                                  verify it over CDP
 *
 * Exit code 0 = all checks passed, 1 = at least one failure, 2 = setup error.
 * The isolated profile lives in a temp folder; the operator's own Arcode
 * window, profile and localStorage are never touched.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const SRC_RENDERER = path.join(REPO, "src", "desktop", "out", "renderer");
const APP_RENDERER = path.join(REPO, "app", "desktop-pkg", "out", "renderer");
const ELECTRON = path.join(REPO, "app", "electron", "electron.exe");
const APP_DIR = path.join(REPO, "app", "desktop-pkg");
const ADDON_JS = "arcode-testing-features.js";
const ADDON_CSS = "arcode-testing-features.css";
const ADDONS_DIR = "arcode-testing-addons";
const ADDON_FILES = [
  "auto-continue.js", "prompt-library.js", "usage-ledger.js", "session-exporter.js", "dom-xray.js", "selftest.js",
  "newyear.js", "wrapped.js", "resolutions.js", "backup.js", "focus.js", "chains.js",
  "expander.js", "clipbar.js", "aliases.js", "pins.js", "autotheme.js", "chimes.js",
  "runeskin.js", "runeframes.js", "runerarity.js", "runekeycaps.js", "runemotion.js", "runerunes.js",
  "runehud.js", "runeembers.js", "runecursor.js", "agenttheater.js", "themestudio.js", "wallpaper.js",
  "crtmode.js", "focusspotlight.js", "cursorfx.js", "chatoutline.js", "codeenhancer.js", "streammeter.js",
  "zenchat.js", "widechat.js", "turnstats.js", "quickdock.js", "radialmenu.js", "cheatsheet.js",
  "idlescreen.js", "soundscape.js", "bootsplash.js", "sessionboard.js", "agentconstellation.js", "promptpalette.js",
  "windowtitle.js", "addondock.js", "readingruler.js", "focuspeek.js", "opsdeck.js", "chatfind.js",
  "voicetype.js"
];
const NEWYEAR_FILES = ["happy-new-year.js", "happy-new-year.css"];
const BEGIN_MARK = "ARCODE TESTING ADDON (experimental; remove these lines to unload)";
const END_MARK = "/ARCODE TESTING ADDON";

const args = process.argv.slice(2);
const QUICK = args.includes("--quick");
const JSON_OUT = args.includes("--json");
const EXE_MODE = args.includes("--exe") && !QUICK;
const LIVE = args.includes("--live") && !QUICK && !EXE_MODE;
const PORT = Number((args.find((a) => a.startsWith("--port=")) || "").split("=")[1]) || 9470;
const TESTING_EXE = path.join(REPO, "Arcode Testing.exe");

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail ? String(detail).slice(0, 300) : "" });
  if (!JSON_OUT) {
    const tag = ok ? "[ok]  " : "[FAIL]";
    console.log(`${tag} ${name}${detail && !ok ? " — " + String(detail).slice(0, 240) : ""}`);
  }
  return !!ok;
}
function fileExists(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }
function read(p) { try { return fs.readFileSync(p, "utf8"); } catch { return null; } }

// --------------------------------------------------------------- static gates
function checkFiles() {
  const js = path.join(SRC_RENDERER, ADDON_JS);
  const css = path.join(SRC_RENDERER, ADDON_CSS);
  const manifest = path.join(SRC_RENDERER, ADDONS_DIR, "addons.json");
  const hello = path.join(SRC_RENDERER, ADDONS_DIR, "hello-world.js");
  const snippets = path.join(SRC_RENDERER, ADDONS_DIR, "composer-snippets.js");
  const template = path.join(SRC_RENDERER, ADDONS_DIR, "_template.js");
  const pack = {};
  for (const f of ADDON_FILES) pack[f] = path.join(SRC_RENDERER, ADDONS_DIR, f);
  const ny = {};
  for (const f of NEWYEAR_FILES) ny[f] = path.join(SRC_RENDERER, f);
  check("addon script exists (src)", fileExists(js), js);
  check("addon stylesheet exists (src)", fileExists(css), css);
  check("addon manifest exists (src)", fileExists(manifest), manifest);
  check("hello-world addon exists (src)", fileExists(hello), hello);
  check("snippets addon exists (src)", fileExists(snippets), snippets);
  check("addon template exists (src)", fileExists(template), template);
  for (const f of ADDON_FILES) check(`${f.replace(/\.js$/, "")} addon exists (src)`, fileExists(pack[f]), pack[f]);
  for (const f of NEWYEAR_FILES) check(`${f} (New Year intro) exists (src)`, fileExists(ny[f]), ny[f]);
  return { js, css, manifest, hello, snippets, template, pack, ny };
}
function checkSyntax(files) {
  for (const [label, p] of files) {
    if (!fileExists(p)) { check(`${label} syntax (node --check)`, false, "missing: " + p); continue; }
    const r = spawnSync(process.execPath, ["--check", p], { encoding: "utf8" });
    check(`${label} syntax (node --check)`, r.status === 0, (r.stderr || "").trim());
  }
}
function checkAddonSources(addonsDir) {
  const snip = read(path.join(addonsDir, "composer-snippets.js")) || "";
  check("snippets addon registers, stores and inserts via composer", snip.includes('id: "snippets"') && snip.includes("arcode:testing:snippets") && snip.includes("composer.fill") && snip.includes("slots"), "");
  const tpl = read(path.join(addonsDir, "_template.js")) || "";
  check("addon template carries register contract", tpl.includes("addons.register") && tpl.includes("slots:") && tpl.includes("dispose"), "");
  const sigs = [
    ["auto-continue", ["id: \"auto-continue\"", "arcode:testing:autocontinue", "composer.fill", "composer.submit", "addons.register"]],
    ["prompt-library", ["id: \"prompt-library\"", "arcode:testing:promptlib", "{{date}}", "addons.register"]],
    ["usage-ledger", ["id: \"usage-ledger\"", "arcode:testing:usage", "getFuel", "addons.register"]],
    ["session-exporter", ["id: \"session-exporter\"", "user-message", "session-turn", "addons.register"]],
    ["dom-xray", ["id: \"dom-xray\"", "data-component", "elementFromPoint", "addons.register"]],
    ["selftest", ["id: \"selftest\"", "ArcodeTesting", "addons.register", "dispose"]],
    ["newyear", ["id: \"newyear\"", "ArcodeNewYear", "at-ny-fireworks", "requestAnimationFrame", "addons.register"]],
    ["wrapped", ["id: \"wrapped\"", "arcode:testing:usage", "arcode:testing:queue", "addons.register"]],
    ["resolutions", ["id: \"resolutions\"", "arcode:testing:resolutions", "streak", "addons.register"]],
    ["backup", ["id: \"backup\"", "arcode:testing:", "state-backup", "addons.register"]],
    ["focus", ["id: \"focus\"", "arcode:testing:focus", "AudioContext", "addons.register"]],
    ["chains", ["id: \"chains\"", "arcode:testing:chains", "queue.add", "addons.register"]],
    ["expander", ["id: \"expander\"", "arcode:testing:expander", "composer-editor", "addons.register"]],
    ["clipbar", ["id: \"clipbar\"", "arcode:testing:clipbar", "composer.insert", "addons.register"]],
    ["aliases", ["id: \"aliases\"", "arcode:testing:aliases", "actions.run", "addons.register"]],
    ["pins", ["id: \"pins\"", "arcode:testing:pins", "user-message", "addons.register"]],
    ["autotheme", ["id: \"autotheme\"", "arcode:testing:autotheme", "oc-theme-card", "addons.register"]],
    ["chimes", ["id: \"chimes\"", "arcode:testing:chimes", "AudioContext", "addons.register"]],
    ["runeskin", ["id: \"runeskin\"", "arcode:testing:runeskin", "--kit-bg-base", "addons.register"]],
    ["runeframes", ["id: \"runeframes\"", "arcode:testing:runeframes", "data-at-runeframes", "addons.register"]],
    ["runerarity", ["id: \"runerarity\"", "arcode:testing:runerarity", "data-at-rarity", "addons.register"]],
    ["runekeycaps", ["id: \"runekeycaps\"", "arcode:testing:runekeycaps", "data-at-runekeycaps", "addons.register"]],
    ["runemotion", ["id: \"runemotion\"", "arcode:testing:runemotion", "prefers-reduced-motion", "addons.register"]],
    ["runerunes", ["id: \"runerunes\"", "arcode:testing:runerunes", "aria-hidden", "addons.register"]],
    ["runehud", ["id: \"runehud\"", "arcode:testing:runehud", "getFuel", "addons.register"]],
    ["runeembers", ["id: \"runeembers\"", "arcode:testing:runeembers", "requestAnimationFrame", "addons.register"]],
    ["runecursor", ["id: \"runecursor\"", "arcode:testing:runecursor", "data:image/svg", "addons.register"]],
    ["agenttheater", ["id: \"agenttheater\"", "arcode:testing:agenttheater", "session-turn", "addons.register"]],
    ["themestudio", ["id: \"themestudio\"", "arcode:testing:themestudio", "at-ts-user", "addons.register"]],
    ["wallpaper", ["id: \"wallpaper\"", "arcode:testing:wallpaper", "requestAnimationFrame", "addons.register"]],
    ["crtmode", ["id: \"crtmode\"", "arcode:testing:crtmode", "data-at-crtmode", "addons.register"]],
    ["focusspotlight", ["id: \"focusspotlight\"", "arcode:testing:focusspotlight", "focusin", "addons.register"]],
    ["cursorfx", ["id: \"cursorfx\"", "arcode:testing:cursorfx", "pointerdown", "addons.register"]],
    ["chatoutline", ["id: \"chatoutline\"", "arcode:testing:chatoutline", "user-message", "addons.register"]],
    ["codeenhancer", ["id: \"codeenhancer\"", "arcode:testing:codeenhancer", "language-", "addons.register"]],
    ["streammeter", ["id: \"streammeter\"", "arcode:testing:streammeter", "session-turn", "addons.register"]],
    ["zenchat", ["id: \"zenchat\"", "arcode:testing:zenchat", "focusin", "addons.register"]],
    ["widechat", ["id: \"widechat\"", "arcode:testing:widechat", "data-at-widechat", "addons.register"]],
    ["turnstats", ["id: \"turnstats\"", "arcode:testing:turnstats", "user-message", "addons.register"]],
    ["quickdock", ["id: \"quickdock\"", "arcode:testing:quickdock", "togglePalette", "addons.register"]],
    ["radialmenu", ["id: \"radialmenu\"", "arcode:testing:radialmenu", "pointermove", "addons.register"]],
    ["cheatsheet", ["id: \"cheatsheet\"", "arcode:testing:cheatsheet", "data-cs-close", "addons.register"]],
    ["idlescreen", ["id: \"idlescreen\"", "arcode:testing:idlescreen", "pointermove", "addons.register"]],
    ["soundscape", ["id: \"soundscape\"", "arcode:testing:soundscape", "AudioContext", "addons.register"]],
    ["bootsplash", ["id: \"bootsplash\"", "arcode:testing:bootsplash", "bs-fill", "addons.register"]],
    ["sessionboard", ["id: \"sessionboard\"", "arcode:testing:sessionboard", "queue.list", "addons.register"]],
    ["agentconstellation", ["id: \"agentconstellation\"", "arcode:testing:agentconstellation", "session-turn", "addons.register"]],
    ["promptpalette", ["id: \"promptpalette\"", "arcode:testing:promptpalette", "composer.fill", "addons.register"]],
    ["windowtitle", ["id: \"windowtitle\"", "arcode:testing:windowtitle", "document.title", "addons.register"]],
    ["addondock", ["id: \"addondock\"", "arcode:testing:addondock", "toggleQueue", "addons.register"]],
    ["readingruler", ["id: \"readingruler\"", "arcode:testing:readingruler", "pointermove", "addons.register"]],
    ["focuspeek", ["id: \"focuspeek\"", "arcode:testing:focuspeek", "Backquote", "addons.register"]],
    ["opsdeck", ["id: \"opsdeck\"", "arcode:testing:opsdeck", "composer.fill", "addons.register"]],
    ["chatfind", ["id: \"chatfind\"", "arcode:testing:chatfind", "TreeWalker", "addons.register"]],
    ["voicetype", ["id: \"voicetype\"", "arcode:testing:voicetype", "voiceStart", "onVoiceEvent", "composer.insert", "addons.register"]]
  ];
  for (const [id, needles] of sigs) {
    const src = read(path.join(addonsDir, `${id}.js`)) || "";
    const missing = needles.filter((n) => !src.includes(n));
    check(`${id} addon registers and carries its contract`, missing.length === 0, missing.length ? `missing: ${missing.join(" | ")}` : "");
  }
}
function checkCssBrace(cssText) {
  let depth = 0, min = 0;
  for (const ch of cssText) { if (ch === "{") depth++; else if (ch === "}") { depth--; if (depth < min) min = depth; } }
  check("stylesheet braces balanced", depth === 0 && min === 0, `depth=${depth} min=${min}`);
}
function checkHtmlLoader(html, requireBoth) {
  const begin = html.indexOf("ARCODE TESTING ADDON");
  const hasCss = /href="\.\/arcode-testing-features\.css(?:\?[^"]*)?"/.test(html);
  const hasJs = /src="\.\/arcode-testing-features\.js(?:\?[^"]*)?"/.test(html);
  const lastScript = html.lastIndexOf("arcode-testing-features.js");
  const moduleScript = html.indexOf('src="./assets/main-');
  const commentOpen = html.lastIndexOf("<!--", lastScript);
  const commentClose = html.lastIndexOf("-->", lastScript);
  const scriptInComment = lastScript >= 0 && commentOpen > commentClose;
  check("index.html loads addon stylesheet + script", (!requireBoth || (hasCss && hasJs)) && (requireBoth ? hasCss && hasJs && begin >= 0 : true), `css=${hasCss} js=${hasJs} marker=${begin >= 0}`);
  check("addon loader sits after the app module script", lastScript > moduleScript, `module=${moduleScript} addon=${lastScript}`);
  check("addon block carries begin/end markers", begin >= 0 && html.indexOf(END_MARK, begin) > begin, "");
  check("addon script tag is active (not inside an HTML comment)", lastScript >= 0 && !scriptInComment, `open=${commentOpen} close=${commentClose}`);
  check("Happy New Year intro loaded in index.html", /href="\.\/happy-new-year\.css"/.test(html) && /src="\.\/happy-new-year\.js"/.test(html) && html.includes("/HAPPY NEW YEAR 2027"), "");
  return { hasCss, hasJs, begin };
}
function checkManifest(manifestPath, addonsDir) {
  let text = "";
  try { text = fs.readFileSync(manifestPath, "utf8"); } catch { return; }
  let doc;
  try { doc = JSON.parse(text); } catch (e) { check("addon manifest parses as JSON", false, e.message); return; }
  check("addon manifest parses as JSON", true, "");
  const list = Array.isArray(doc) ? doc : (Array.isArray(doc.addons) ? doc.addons : []);
  check("addon manifest lists at least one addon", list.length > 0, `count=${list.length}`);
  for (const a of list) {
    const ok = a && typeof a.id === "string" && a.id && typeof a.entry === "string" && a.entry && fileExists(path.join(addonsDir, a.entry));
    check(`manifest addon entry present: ${a && a.id ? a.id : "?"}`, ok, a && a.entry);
  }
  const runeIds = ["runeskin", "runeframes", "runerarity", "runekeycaps", "runemotion", "runerunes", "runehud", "runeembers", "runecursor"];
  const packed = list.filter((a) => a && a.pack === "rune-ui").map((a) => a.id);
  check("manifest tags the Rune UI pack (9 addons)", runeIds.every((id) => packed.includes(id)) && packed.length === runeIds.length, JSON.stringify(packed));
}
function checkStatic(jsText) {
  const needles = [
    ["Command Center palette", "at-palette-input"],
    ["palette bar button label", 'mk("at-btn-palette", "Commands"'],
    ["Fuel Gauge HUD", "at-fuel"],
    ["Prompt Queue panel", "at-queue"],
    ["Addon Loader panel", "at-addons"],
    ["global Ctrl+K handler", 'key === "k"'],
    ["window.ArcodeTesting API", "window.ArcodeTesting = api"],
    ["queue persistence key", "arcode:testing:queue"],
    ["addon enable persistence key", "arcode:testing:addons"],
    ["settings persistence key", "arcode:testing:settings"],
    ["reset log key", "arcode:testing:reset-log"],
    ["double-load guard", "__ARCODE_TESTING_FEATURES__"],
    ["composer submit path", "composerSubmit"],
    ["addon register hook", "register: addonRegister"],
    ["addon reload palette action", 'id: "addon.reload"'],
    ["rune pack toggle action", 'id: "addon.runepack"'],
    ["rune pack toggle act handler", 'case "runepack-toggle"'],
    ["rune pack toolbar button", 'mk("at-btn-runepack"'],
    ["rune pack panel container", 'id="at-runepack"'],
    ["rune pack persistence key", "arcode:testing:runepack"],
    ["rune pack setter API", "setRunePack: setRunePack"],
    ["addons auto-load at boot", "bootAddons()"],
    ["rune pack ensures manifest before loading", "ensureAddonManifest()"],
    ["rune pack state ignores empty manifest fallback", "Manifest not loaded yet"],
    ["rune pack Alt+R shortcut", 'key === "r"'],
    ["Esc closes topmost panel (panel stack)", "panelStack"],
    ["addon loader filter field", 'id="at-addons-search"'],
    ["enable-all / disable-all controls", 'case "addons-all"'],
    ["addon copy-id control", "copyAddonId"],
    ["queue clear-all control", 'case "queue-clear-all"'],
    ["Alt shortcuts skip editable targets", "function isEditableTarget"],
    ["palette Home/End navigation", 'e.key === "Home"'],
    ["queue clear API helpers", "clearAll: queueClearAll"],
    ["addon switch aria-label", 'aria-label="Enable '],
    ["change handler passes target to handleAct", "handleAct(act, t,"],
    ["actions.run API (for command aliases)", "run: function (id)"]
  ];
  for (const [label, needle] of needles) check(`feature present: ${label}`, jsText.includes(needle), needle);
  check("no hardcoded secrets in addon", !/(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{12,})/.test(jsText), "");
  check("no external network calls in addon beyond local backend/static", !/https?:\/\/(?!127\.0\.0\.1|localhost)/.test(jsText.replace(/placeholder/g, "")), "");
}
function checkParity() {
  const pairs = [[ADDON_JS, ADDON_JS], [ADDON_CSS, ADDON_CSS], ["index.html", "index.html"], [path.join(ADDONS_DIR, "addons.json"), path.join(ADDONS_DIR, "addons.json")], [path.join(ADDONS_DIR, "hello-world.js"), path.join(ADDONS_DIR, "hello-world.js")], [path.join(ADDONS_DIR, "composer-snippets.js"), path.join(ADDONS_DIR, "composer-snippets.js")], [path.join(ADDONS_DIR, "_template.js"), path.join(ADDONS_DIR, "_template.js")], [path.join(ADDONS_DIR, "README.md"), path.join(ADDONS_DIR, "README.md")], ...ADDON_FILES.map((f) => [path.join(ADDONS_DIR, f), path.join(ADDONS_DIR, f)]), ...NEWYEAR_FILES.map((f) => [f, f])];
  for (const [a, b] of pairs) {
    const pa = path.join(SRC_RENDERER, a), pb = path.join(APP_RENDERER, b);
    const ea = fileExists(pa), eb = fileExists(pb);
    const same = ea && eb && fs.readFileSync(pa, "utf8") === fs.readFileSync(pb, "utf8");
    check(`staged copy in sync: ${a}`, same, `src=${ea} app=${eb}`);
  }
}
function checkNoMainEdits() {
  // Confirm the addon never appears inside the main bundle or glassmorphism.css.
  const bundle = path.join(SRC_RENDERER, "assets", "main-CfpkwrXc.js");
  const b = read(bundle) || "";
  check("main bundle untouched by addon", !b.includes("__ARCODE_TESTING_FEATURES__") && !b.includes("at-palette-input"), "");
  const gm = read(path.join(SRC_RENDERER, "glassmorphism.css")) || "";
  check("glassmorphism.css untouched by addon", !gm.includes("at-palette"), "");
}

// --------------------------------------------------------------- live check
function portIsFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, "127.0.0.1");
  });
}
async function pickFreePort(start) {
  for (let p = start; p < start + 60; p++) {
    if (await portIsFree(p)) return p;
  }
  return start;
}
// Kill leftover processes from the isolated test profile only: their command
// line carries the unique temp-folder marker (e.g. arcode-testing-live-abc123),
// so the operator's own Arcode window is never touched.
function killTestProcesses(marker) {
  if (process.platform !== "win32" || !marker) return;
  try {
    const safe = String(marker).replace(/[^a-zA-Z0-9._-]/g, "");
    const ps = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${safe}*' -and $_.ProcessId -ne $PID } | ForEach-Object { try { taskkill /PID $_.ProcessId /T /F | Out-Null } catch {} }`;
    spawnSync("powershell", ["-NoProfile", "-Command", ps], { stdio: "ignore", timeout: 20000, windowsHide: true });
  } catch {}
}
async function cdpCall(ws, seqRef, pending, method, params = {}) {
  const id = ++seqRef.n;
  return new Promise((resolve, reject) => {
    pending.set(id, (m) => (m.error ? reject(new Error(m.error.message || "cdp error")) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function runLive() {
  if (!fileExists(ELECTRON)) { check("Electron binary present for live test", false, ELECTRON); return; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "arcode-testing-live-"));
  const marker = path.basename(tmp);
  const appdata = path.join(tmp, "appdata");
  const userdata = path.join(tmp, "userdata");
  const tempt = path.join(tmp, "tmp");
  fs.mkdirSync(appdata, { recursive: true });
  fs.mkdirSync(userdata, { recursive: true });
  fs.mkdirSync(tempt, { recursive: true });
  const port = await pickFreePort(PORT);
  if (!JSON_OUT) console.log(`(isolated profile ${marker}, CDP port ${port})`);
  const env = { ...process.env, APPDATA: appdata, TEMP: tempt, TMP: tempt, ARCODE_ALLOW_DEVTOOLS: "1", OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT: String(port), OPENCODE_DESKTOP_USER_DATA: userdata };
  const child = spawn(ELECTRON, [APP_DIR], { cwd: path.join(REPO, "app"), env, stdio: "ignore" });
  let ws = null;
  try {
    let target = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 45000 && !target) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) });
        const list = await res.json();
        target = list.find((t) => t.type === "page" && !/devtools/i.test(t.url || ""));
      } catch {}
      if (!target) await new Promise((r) => setTimeout(r, 400));
    }
    if (!target) { check("isolated app exposed a CDP page target", false, `port ${port}`); return; }
    check("isolated app exposed a CDP page target", true, `port ${port}`);

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("ws")); });
    const pending = new Map();
    const seqRef = { n: 0 };
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    const send = (method, params) => cdpCall(ws, seqRef, pending, method, params);
    const evalJs = async (expression) => {
      const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || "eval error").slice(0, 300));
      return r.result?.value;
    };
    const waitAddonsLoaded = async (maxMs) => {
      const t0 = Date.now();
      const limit = maxMs || 30000;
      while (Date.now() - t0 < limit) {
        const settled = await evalJs(`(() => { const at = window.ArcodeTesting; const s = at && at.addons && at.addons.state ? at.addons.state() : null; if (!s || s.status !== "ready") return false; const ld = s.loaded || {}; const loading = Object.keys(ld).some((id) => ld[id] && ld[id].error === "loading"); const pend = (s.manifest || []).filter((e) => e && e.enabledByDefault !== false && !(ld[e.id] && ld[e.id].error !== "loading")).length; return !loading && pend === 0; })()`);
        if (settled) return Date.now() - t0;
        await new Promise((r) => setTimeout(r, 150));
      }
      return -1;
    };
    await send("Runtime.enable");

    let ready = false;
    const t1 = Date.now();
    while (Date.now() - t1 < 45000 && !ready) {
      try { ready = await evalJs(`!!document.querySelector('[data-component="composer"]') && !!window.ArcodeTesting`); } catch {}
      if (!ready) await new Promise((r) => setTimeout(r, 400));
    }
    if (!check("app + addon booted in isolated profile", ready, "")) return;

    // 0. fresh boot: enabled addons load without opening the Addon Loader, and
    //    the Rune toolbar button really loads the 9 rune addons (regression:
    //    the manifest used to stay empty until the loader panel opened, so
    //    clicking Rune toasted "on" but resolved every id to no manifest entry).
    const bootAddonsMs = await waitAddonsLoaded(45000);
    const bootAddons = await evalJs(`(() => { const at = window.ArcodeTesting; const s = at.addons.state(); const p = at.addons.runePack(); const b = document.getElementById('at-btn-runepack'); return { status: s.status, manifest: s.manifest.length, loaded: Object.keys(s.loaded || {}).length, pack: { on: p.on, total: p.total, active: p.active, full: p.full }, btn: b ? b.textContent : '' }; })()`);
    check("enabled addons auto-load at boot without opening the Addon Loader", bootAddonsMs >= 0 && bootAddons.status === "ready" && bootAddons.manifest === 57 && bootAddons.loaded >= 40, JSON.stringify({ ms: bootAddonsMs, status: bootAddons.status, manifest: bootAddons.manifest, loaded: bootAddons.loaded }));
    check("Rune button shows the real pack count on a fresh boot (7/9)", bootAddons.pack.on === 7 && bootAddons.pack.total === 9 && bootAddons.pack.active === true && bootAddons.pack.full === false && /7\/9/.test(bootAddons.btn || ''), JSON.stringify(bootAddons.pack) + ' btn=' + bootAddons.btn);
    const bootRune = await evalJs(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const at = window.ArcodeTesting;
      const ids = ['runeskin','runeframes','runerarity','runekeycaps','runemotion','runerunes','runehud','runeembers','runecursor'];
      const okIds = () => ids.filter((id) => { const l = at.addons.state().loaded[id]; return l && l.ok; });
      const btn = document.getElementById('at-btn-runepack');
      btn.click();
      await wait(900);
      const off = { pack: { ...at.addons.runePack() }, loaded: okIds().length, btn: btn.textContent, flag: localStorage.getItem('arcode:testing:runepack') };
      btn.click();
      const t0 = Date.now();
      while (Date.now() - t0 < 8000 && okIds().length < ids.length) await wait(100);
      const on = { pack: { ...at.addons.runePack() }, loaded: okIds().length, btn: btn.textContent, flag: localStorage.getItem('arcode:testing:runepack'), scripts: document.querySelectorAll('script[data-at-addon]').length };
      return { off, on };
    })()`);
    check("Rune toolbar button turns the pack off on fresh boot", bootRune.off.pack.on === 0 && bootRune.off.pack.active === false && bootRune.off.loaded === 0 && bootRune.off.flag === "0" && !/9\/9/.test(bootRune.off.btn || ""), JSON.stringify(bootRune.off));
    check("Rune toolbar button loads all 9 rune addons on fresh boot (no Addon Loader visit)", bootRune.on.pack.on === 9 && bootRune.on.pack.full === true && bootRune.on.loaded === 9 && bootRune.on.flag === "1", JSON.stringify(bootRune.on));

    // 1. bar buttons + panels
    const boot = await evalJs(`(() => {
      const ids = ['at-btn-palette','at-btn-fuel','at-btn-queue','at-btn-addons','at-palette-wrap','at-fuel','at-queue','at-addons','at-toast'];
      const present = {}; for (const id of ids) present[id] = !!document.getElementById(id);
      return { present, api: Object.keys(window.ArcodeTesting || {}), version: window.ArcodeTesting.version, theme: document.documentElement.dataset.arcodeTheme };
    })()`);
    check("toolbar buttons injected", boot.present["at-btn-palette"] && boot.present["at-btn-fuel"] && boot.present["at-btn-queue"] && boot.present["at-btn-addons"], JSON.stringify(boot.present));
    check("panel roots injected", boot.present["at-palette-wrap"] && boot.present["at-fuel"] && boot.present["at-queue"] && boot.present["at-addons"], "");
    check("window.ArcodeTesting API exposed", Array.isArray(boot.api) && boot.api.includes("openPalette") && boot.api.includes("queue") && boot.api.includes("addons"), (boot.api || []).join(","));

    // 2. keyboard: Ctrl+K opens palette, Esc closes
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 2 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 2 });
    await new Promise((r) => setTimeout(r, 350));
    let pal = await evalJs(`({ open: !document.getElementById('at-palette-wrap').hidden, items: document.querySelectorAll('#at-palette-list .at-pal-item').length, focus: document.activeElement && document.activeElement.id })`);
    check("Ctrl+K opens Command Center", pal.open && pal.items > 0, JSON.stringify(pal));
    check("palette input focused on open", pal.focus === "at-palette-input", pal.focus);

    // 3. search: type "theme" then "queue" via input event
    const search1 = await evalJs(`(async () => {
      const inp = document.getElementById('at-palette-input');
      inp.value = 'glass'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      const items = [...document.querySelectorAll('#at-palette-list .at-pal-title')].map(e => e.textContent);
      return { first: items.slice(0, 3), count: items.length };
    })()`);
    check("palette fuzzy search finds Glassmorphism", search1.count > 0 && /Glassmorphism/i.test(search1.first[0] || ""), JSON.stringify(search1));
    const search2 = await evalJs(`(async () => {
      const inp = document.getElementById('at-palette-input');
      inp.value = 'fuel'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      const items = [...document.querySelectorAll('#at-palette-list .at-pal-title')].map(e => e.textContent);
      return { first: items.slice(0, 2), count: items.length };
    })()`);
    check("palette fuzzy search finds Fuel Gauge", search2.count > 0 && /Fuel Gauge/i.test(search2.first[0] || ""), JSON.stringify(search2));

    // 4. keyboard navigation + Enter runs first action
    await evalJs(`(() => { const inp = document.getElementById('at-palette-input'); inp.value = 'fuel gauge'; inp.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await new Promise((r) => setTimeout(r, 150));
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    let fuelOpen = null;
    for (let i = 0; i < 30; i++) {
      fuelOpen = await evalJs(`({ paletteOpen: !document.getElementById('at-palette-wrap').hidden, fuelOpen: !document.getElementById('at-fuel').hidden, cards: document.querySelectorAll('#at-fuel .at-card').length })`);
      if (fuelOpen && fuelOpen.fuelOpen) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    check("Enter on palette action opens Fuel Gauge", !!fuelOpen && fuelOpen.fuelOpen && !fuelOpen.paletteOpen, JSON.stringify(fuelOpen));
    let fuelData = null;
    for (let i = 0; i < 30; i++) {
      fuelData = await evalJs(`(() => { const f = window.ArcodeTesting.getFuel(); return { status: f.status, hasNet: !!f.network && (typeof f.network.ip === 'string' || typeof f.network.hops === 'number'), hasFb: !!(f.freebuff && typeof f.freebuff === 'object' && 'connected' in f.freebuff), hasReset: !!(f.reset && typeof f.reset.lastResetAt === 'number'), errs: f.errors || [] }; })()`);
      if (fuelData && (fuelData.status === "ready" || fuelData.status === "partial")) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    check("Fuel Gauge gathered live data", !!fuelData && (fuelData.status === "ready" || fuelData.status === "partial") && fuelData.hasNet && fuelData.hasReset, JSON.stringify(fuelData));

    // 5. Esc closes panel
    await evalJs(`(async () => { window.ArcodeTesting.openQueue(); await new Promise(r => setTimeout(r, 150)); const q = document.getElementById('at-queue'); return !q.hidden; })()`);
    let qOpen = await evalJs(`!document.getElementById('at-queue').hidden && document.getElementById('at-fuel').hidden`);
    check("only one addon panel open at a time", qOpen, "");

    // 6. queue: add via input + Enter, reorder, dry-run stage
    const q1 = await evalJs(`(async () => {
      const ta = document.getElementById('at-queue-input');
      ta.value = 'Probe {{date}} for {{project}}';
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 250));
      const list = document.getElementById('at-queue-list');
      return { items: list.querySelectorAll('.at-q-item').length, text: (list.querySelector('.at-q-text') || {}).textContent || '' };
    })()`);
    check("queue adds prompt from input on Enter", q1.items === 1 && q1.text.length > 0 && !q1.text.includes("{{date}}"), JSON.stringify(q1));

    const q2 = await evalJs(`(async () => {
      const ta = document.getElementById('at-queue-input');
      ta.value = 'Second prompt';
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 200));
      const items = [...document.querySelectorAll('#at-queue-list .at-q-item')];
      const secondId = items[1].getAttribute('data-id');
      const up = items[1].querySelector('[data-at-act="queue-up"]');
      up.click(); await new Promise(r => setTimeout(r, 200));
      const order = [...document.querySelectorAll('#at-queue-list .at-q-text')].map(e => e.textContent);
      const dry = document.getElementById('at-queue-dry');
      dry.checked = true; dry.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 150));
      const again = [...document.querySelectorAll('#at-queue-list .at-q-item')].find(el => el.getAttribute('data-id') === secondId);
      again.querySelector('[data-at-act="queue-run-one"]').click();
      await new Promise(r => setTimeout(r, 500));
      return { order, staged: [...document.querySelectorAll('#at-queue-list .at-q-item')].map(el => el.getAttribute('data-status')), composer: window.ArcodeTesting.composer.text(), secondId };
    })()`);
    check("queue reorder works (up moves item to front)", /Second prompt/.test(q2.order[0] || ""), JSON.stringify(q2.order));
    check("dry run stages prompt in composer", q2.composer === "Second prompt", JSON.stringify(q2.composer));

    // 7. real send via composer (Submit) then clean up remaining queue item
    await evalJs(`(async () => { window.ArcodeTesting.composer.clear(); await new Promise(r => setTimeout(r, 100)); const d = document.getElementById('at-queue-dry'); if (d.checked) { d.checked = false; d.dispatchEvent(new Event('change', { bubbles: true })); } })()`);
    await new Promise((r) => setTimeout(r, 200));
    const realRun = await evalJs(`(async () => {
      const before = window.ArcodeTesting.composer.text();
      const r = await window.ArcodeTesting.queue.runNext();
      await new Promise(r2 => setTimeout(r2, 800));
      const after = window.ArcodeTesting.composer.text();
      return { before, r, after, statuses: window.ArcodeTesting.queue.list().map(q => q.status) };
    })()`);
    check("Run next submits pending prompt through composer", realRun.r && realRun.r.ok && realRun.statuses.includes("done"), JSON.stringify(realRun));

    // 8. addon loader: manifest + sample addon loaded, surface rendered
    await evalJs(`(async () => { window.ArcodeTesting.closeAll(); window.ArcodeTesting.openAddons(); await new Promise(r => setTimeout(r, 400)); })()`);
    await waitAddonsLoaded(45000);
    const addons = await evalJs(`(() => { const st = window.ArcodeTesting.state().addons; return { status: st.status, error: st.error, manifest: st.manifest, loaded: st.loaded, surfaces: document.querySelectorAll('#at-addons-surfaces .at-addon-surface').length, toggle: !!document.querySelector('[data-at-addon-toggle="hello-world"]') }; })()`);
    check("addon manifest loaded with hello-world", addons.status === "ready" && addons.manifest.includes("hello-world"), JSON.stringify(addons));
    check("sample addon loaded and rendered surface", addons.loaded.includes("hello-world") && addons.surfaces >= 1, JSON.stringify(addons));

    // 9. sample addon interaction inside surface
    const helloClick = await evalJs(`(async () => {
      const btn = document.querySelector('#at-addons-surfaces [data-at-sample-click]');
      if (!btn) return { err: 'no button' };
      const before = document.querySelector('[data-at-sample-count]').textContent;
      btn.click(); await new Promise(r => setTimeout(r, 100));
      return { before, after: document.querySelector('[data-at-sample-count]').textContent };
    })()`);
    check("sample addon surface interaction works", helloClick && helloClick.after !== helloClick.before, JSON.stringify(helloClick));

    // 9b. snippets addon: save composer text, insert it back, palette entry
    const snip = await evalJs(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const at = window.ArcodeTesting;
      const sample = 'Snippet probe alpha beta gamma';
      at.composer.clear(); await wait(80);
      at.composer.fill(sample); await wait(150);
      const nameInput = document.querySelector('#at-addons-surfaces [data-at-snip-name]');
      if (!nameInput) return { err: 'no snippet name input' };
      nameInput.value = 'probe snippet';
      document.querySelector('#at-addons-surfaces [data-at-snip-save]').click();
      await wait(250);
      const stored = JSON.parse(localStorage.getItem('arcode:testing:snippets') || '[]');
      const items = [...document.querySelectorAll('#at-addons-surfaces .at-snip-item b')].map(e => e.textContent);
      at.composer.clear(); await wait(80);
      const ins = document.querySelector('#at-addons-surfaces [data-at-snip-insert]');
      if (!ins) return { err: 'no insert button', stored, items };
      ins.click(); await wait(150);
      const inserted = at.composer.text();
      const inPalette = at.actions.list().some(a => /Snippet: probe snippet/.test(a.title));
      return { stored: stored.map(s => s.name), items, inserted, expected: sample, inPalette };
    })()`);
    check("snippets addon saves the composer text", !!snip && Array.isArray(snip.stored) && snip.stored.includes("probe snippet") && (snip.items || []).includes("probe snippet"), JSON.stringify(snip));
    check("snippets addon inserts a snippet into the composer", !!snip && snip.inserted === snip.expected, JSON.stringify(snip && { inserted: snip.inserted, expected: snip.expected }));
    check("snippets addon registers a Command Center command", !!snip && snip.inPalette === true, JSON.stringify(snip && snip.inPalette));

    // 9c. six-addon pack: every addon mounts and its main path works in-profile
    const pack = await evalJs(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const at = window.ArcodeTesting;
      at.openAddons();
      { const tb = Date.now(); while (Date.now() - tb < 30000) { const s = at.addons.state(); const ld = s.loaded || {}; const loading = Object.keys(ld).some((id) => ld[id] && ld[id].error === 'loading'); const pend = (s.manifest || []).filter((e) => e && e.enabledByDefault !== false && !(ld[e.id] && ld[e.id].error !== 'loading')).length; if (s.status === 'ready' && !loading && pend === 0) break; await wait(100); } }
      const want = ['auto-continue','prompt-library','usage-ledger','session-exporter','dom-xray','selftest'];
      const manifest = at.state().addons.manifest || [];
      const surfaces = want.map(id => document.querySelectorAll('#at-addons-surfaces .at-addon-surface[data-addon="' + id + '"]').length);
      const titles = at.actions.list().map(a => a.title || '').join('\\n');

      // self-test: run all in-app checks
      const sb = at.selftest ? await at.selftest.run() : [];
      const sbPass = sb.filter(x => x.ok).length;
      const sbFails = sb.filter(x => !x.ok).map(x => x.name + (x.detail ? (': ' + x.detail) : ''));

      // auto-continue: arm/disarm round trip (composer holds a foreign draft, so it must not fire)
      const ac = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="auto-continue"]');
      let acRes = { err: 'no surface' };
      if (ac) {
        const btn = ac.querySelector('[data-at-ac-toggle]');
        const chip = ac.querySelector('[data-at-ac-chip]');
        btn.click(); await wait(80);
        const armed = chip.textContent;
        const promptVal = ac.querySelector('[data-at-ac-prompt]').value;
        btn.click(); await wait(80);
        const disarmed = chip.textContent;
        acRes = { armed, disarmed, promptVal, palette: /Auto-Continue: Start \\/ stop/.test(titles) };
      }

      // prompt library: create a prompt in the editor, then Use -> composer gets expanded text
      const pl = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="prompt-library"]');
      let plRes = { err: 'no surface' };
      if (pl) {
        at.composer.clear(); await wait(80);
        pl.querySelector('[data-at-pl-new]').click(); await wait(120);
        pl.querySelector('[data-at-pl-name]').value = 'probe prompt';
        pl.querySelector('[data-at-pl-tags]').value = 'probe, test';
        pl.querySelector('[data-at-pl-text]').value = 'Prompt probe {{date}} omega';
        pl.querySelector('[data-at-pl-save]').click(); await wait(200);
        const stored = JSON.parse(localStorage.getItem('arcode:testing:promptlib') || '[]');
        const use = pl.querySelector('[data-at-pl-use]');
        if (use) use.click();
        await wait(180);
        const text = at.composer.text();
        const inPalette = at.actions.list().some(a => /^Prompt: probe prompt/.test(a.title || ''));
        plRes = { names: stored.map(s => s.name), text, inPalette };
      }

      // usage ledger: sample now -> stored row + sparkline
      const ul = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="usage-ledger"]');
      let ulRes = { err: 'no surface' };
      if (ul) {
        const sbtn = ul.querySelector('[data-at-ul-sample]');
        if (sbtn) sbtn.click();
        let rows = [];
        for (let i = 0; i < 24; i++) {
          await wait(500);
          try { rows = JSON.parse(localStorage.getItem('arcode:testing:usage') || '{"samples":[]}').samples || []; } catch (e) { rows = []; }
          if (rows.length >= 1) break;
        }
        ulRes = { rows: rows.length, hours: rows.length ? rows[rows.length - 1].hours : null, count: (ul.querySelector('[data-at-ul-count]') || {}).textContent };
      }

      // session exporter: preview renders markdown
      const sx = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="session-exporter"]');
      let sxRes = { err: 'no surface' };
      if (sx) {
        const rbtn = sx.querySelector('[data-at-x-refresh]');
        if (rbtn) rbtn.click();
        await wait(120);
        const ta = sx.querySelector('[data-at-x-preview]');
        const count = sx.querySelector('[data-at-x-count]');
        sxRes = { len: ta ? ta.value.length : 0, head: ta ? ta.value.slice(0, 26) : '', count: count ? count.textContent : '' };
      }

      // dom x-ray: start picker, hover, click-copy selector, Esc stops
      const xr = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="dom-xray"]');
      let xrRes = { err: 'no surface' };
      if (xr) {
        xr.querySelector('[data-at-xr-toggle]').click(); await wait(80);
        const ov = document.getElementById('at-xr-overlay');
        const box = document.querySelector('[data-component="composer"]') || document.body;
        const rc = box.getBoundingClientRect();
        const ex = rc.width ? rc.left + Math.min(24, rc.width / 2) : 30;
        const ey = rc.height ? rc.top + Math.min(12, rc.height / 2) : 30;
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: ex, clientY: ey, bubbles: true }));
        await wait(80);
        const shown = !!ov && ov.style.display === 'block';
        window.dispatchEvent(new MouseEvent('click', { clientX: ex, clientY: ey, bubbles: true }));
        await wait(150);
        const last = (xr.querySelector('[data-at-xr-last]') || {}).textContent || '';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await wait(60);
        const off = ((xr.querySelector('[data-at-xr-chip]') || {}).textContent || '') === 'off';
        xrRes = { shown, last: last.slice(0, 80), off };
      }

      return { manifest, surfaces, sbTotal: sb.length, sbPass, sbFails, acRes, plRes, ulRes, sxRes, xrRes };
    })()`);
    check("addon pack: all six addons listed in the manifest", !!pack && ["auto-continue","prompt-library","usage-ledger","session-exporter","dom-xray","selftest"].every((id) => pack.manifest.includes(id)), JSON.stringify(pack && pack.manifest));
    check("addon pack: every new addon renders a surface", !!pack && Array.isArray(pack.surfaces) && pack.surfaces.every((n) => n >= 1), JSON.stringify(pack && pack.surfaces));
    check("addon pack: in-app self-test passes all checks", !!pack && pack.sbTotal >= 12 && pack.sbFails.length === 0, JSON.stringify(pack && { total: pack.sbTotal, pass: pack.sbPass, fails: pack.sbFails }));
    check("auto-continue: arm/disarm round trip + palette command", !!pack && pack.acRes.armed === "armed" && pack.acRes.disarmed === "idle" && pack.acRes.promptVal === "continue" && pack.acRes.palette === true, JSON.stringify(pack && pack.acRes));
    check("prompt-library: save prompt, expand vars, insert into composer, palette entry", !!pack && pack.plRes.names && pack.plRes.names.includes("probe prompt") && /^Prompt probe /.test(pack.plRes.text || "") && !/\{\{/.test(pack.plRes.text || "") && pack.plRes.inPalette === true, JSON.stringify(pack && pack.plRes));
    check("usage-ledger: Sample now records a row", !!pack && pack.ulRes.rows >= 1, JSON.stringify(pack && pack.ulRes));
    check("session-exporter: preview renders markdown", !!pack && pack.sxRes.len > 0 && /Chat export/.test(pack.sxRes.head || "") && /\d+ turn/.test(pack.sxRes.count || ""), JSON.stringify(pack && pack.sxRes));
    check("dom-xray: picker highlights, copies selector, Esc stops", !!pack && pack.xrRes.shown === true && (pack.xrRes.last || "").length > 0 && pack.xrRes.off === true, JSON.stringify(pack && pack.xrRes));

    // 9d. 2027 New Year pack: 12 addons + Happy New Year opening animation
    const ny = await evalJs(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const at = window.ArcodeTesting;
      const ids = ['newyear','wrapped','resolutions','backup','focus','chains','expander','clipbar','aliases','pins','autotheme','chimes'];
      const manifest = at.state().addons.manifest || [];
      // Ambient/effect addons ship off by default; switch any not-yet-loaded
      // pack addon on here so the pack still exercises every surface and API path.
      {
        const have = at.state().addons.loaded || [];
        for (const id of ids) {
          if (!have.includes(id)) { try { await at.addons.setEnabled(id, true); } catch (err) {} }
        }
      }
      { const tb = Date.now(); while (Date.now() - tb < 20000) { const s = at.addons.state(); const ld = s.loaded || {}; const loading = ids.some(id => ld[id] && ld[id].error === 'loading'); const pend = ids.filter(id => !(ld[id] && ld[id].error !== 'loading')).length; if (!loading && pend === 0) break; await wait(100); } }
      if (at.openAddons) { try { at.openAddons(); } catch (err) {} await wait(300); }
      const surfaces = ids.map(id => document.querySelectorAll('#at-addons-surfaces .at-addon-surface[data-addon="' + id + '"]').length);
      const titles = at.actions.list().map(a => a.title || '');

      // Opening animation
      const nyApi = !!(window.ArcodeNewYear && typeof window.ArcodeNewYear.play === 'function' && typeof window.ArcodeNewYear.dismiss === 'function');
      let intro = { api: nyApi, played: false, node: false, yearText: '', dismissed: false };
      if (nyApi) {
        intro.played = window.ArcodeNewYear.play({ force: true, duration: 900 });
        intro.node = !!document.getElementById('ahn-overlay');
        intro.yearText = (document.querySelector('#ahn-overlay .ahn-year') || {}).textContent || '';
        window.ArcodeNewYear.dismiss();
        await wait(540);
        intro.dismissed = !document.getElementById('ahn-overlay');
      }

      // New Year Countdown: countdown + confetti canvas
      let nyRes = { err: 'no api' };
      if (at.newyear) {
        const st = at.newyear.status();
        const fired = at.newyear.fire(400);
        nyRes = { fired, canvas: !!document.getElementById('at-ny-fireworks'), celebrating: st.celebrating, year: st.year, countdown: at.newyear.formatRemaining(st.remaining) };
        at.newyear.stopFireworks();
      }

      // Arcode Wrapped: stats + markdown
      let wrRes = { err: 'no api' };
      if (at.wrapped) {
        const s = at.wrapped.stats();
        const md = at.wrapped.markdown();
        wrRes = { samples: s.samples, hasHeader: /Arcode Wrapped/.test(md), hasQueue: /Prompts queued/.test(md) };
      }

      // Resolution Tracker: check-in + add resolution
      let rsRes = { err: 'no api' };
      if (at.resolutions) {
        const before = at.resolutions.state().items.length;
        const firstId = at.resolutions.state().items[0].id;
        const key = at.resolutions.todayKey();
        at.resolutions.toggle(firstId, true);
        at.resolutions.add('probe resolution');
        const s = at.resolutions.state();
        rsRes = { before, today: key, checked: !!(s.items[0].days[key]), streak: at.resolutions.streak(s.items[0].days), added: s.items.some(x => x.text === 'probe resolution') };
      }

      // State Backup: snapshot + import roundtrip
      let bkRes = { err: 'no api' };
      if (at.backup) {
        const snap = at.backup.snapshot();
        const names = Object.keys(snap.keys);
        const imp = at.backup.importText(JSON.stringify(snap), { confirm: false });
        bkRes = { keys: names.length, hasSnippets: names.includes('arcode:testing:snippets'), imported: imp.imported || 0, ok: imp.ok };
      }

      // Pomodoro Focus: 1s block completes and switches to break
      let foRes = { err: 'no api' };
      if (at.focus) {
        at.focus.reset();
        at.focus.setRemaining(1);
        at.focus.start();
        await wait(1300);
        const s = at.focus.state();
        foRes = { phase: s.phase, sessions: s.sessions, remaining: s.remaining };
        at.focus.reset();
      }

      // Prompt Chains: save + queue steps
      let chRes = { err: 'no api' };
      if (at.chains) {
        const before = at.queue.list().length;
        const saved = at.chains.add('probe chain', 'probe step one' + '\\n' + 'probe step two');
        const n = await at.chains.queueChain(saved.id);
        const items = at.queue.list();
        chRes = { saved: saved.ok, added: n, queueGrew: items.length - before, hasStep: items.some(q => q.text === 'probe step one'), palette: at.actions.list().some(a => /Chain: Queue probe chain/.test(a.title || '')) };
      }

      // Text Expander: pure expansion
      let exRes = { err: 'no api' };
      if (at.expander) {
        const r = at.expander.expandText('ping ;sig ');
        exRes = { changed: r.changed, text: r.text, enabled: at.expander.enabled(), count: at.expander.list().length };
      }

      // Clipboard History: capture
      let cbRes = { err: 'no api' };
      if (at.clipbar) {
        at.clipbar.clear();
        at.clipbar.add('clip probe text');
        cbRes = { count: at.clipbar.list().length, first: (at.clipbar.list()[0] || {}).text, stored: JSON.parse(localStorage.getItem('arcode:testing:clipbar') || '[]').length };
      }

      // Command Aliases: save + run
      let alRes = { err: 'no api' };
      if (at.aliases) {
        const saved = at.aliases.save('probealias', 'hello-world.toast');
        const ran = at.aliases.run(saved.id);
        alRes = { saved: saved.ok, ran: !!ran, palette: at.actions.list().some(a => a.title === 'Alias: probealias') };
      }

      // Pinned Turns: pin the last visible turn when present, otherwise degrade gracefully
      let pnRes = { err: 'no api' };
      if (at.pins) {
        const t = at.pins.turns();
        const before = at.pins.list().length;
        const p = at.pins.pinLast();
        pnRes = { turns: t, pinned: !!p && at.pins.list().length === before + 1, jump: p ? at.pins.jump(p.id) : true, graceful: p === null, palette: titles.some(x => /Pins: Pin last visible turn/.test(x)) };
      }

      // Auto Theme: day/night mapping
      let atRes = { err: 'no api' };
      if (at.autotheme) {
        at.autotheme.set({ enabled: true });
        const st = at.autotheme.state();
        atRes = { enabled: st.enabled, day: at.autotheme.desired(new Date(2026, 0, 1, 12, 0)), night: at.autotheme.desired(new Date(2026, 0, 1, 22, 0)), lightOpts: at.autotheme.themes().light.length, darkOpts: at.autotheme.themes().dark.length };
        at.autotheme.set({ enabled: false });
      }

      // Queue Chimes: play test chime
      let cmRes = { err: 'no api' };
      if (at.chimes) {
        const before = at.chimes.getCount();
        at.chimes.play('test');
        cmRes = { before, after: at.chimes.getCount(), dom: (document.querySelector('#at-addons-surfaces [data-at-cm-count]') || {}).textContent || '' };
      }

      return { ids, manifest, surfaces, titles: titles.length, intro, nyRes, wrRes, rsRes, bkRes, foRes, chRes, exRes, cbRes, alRes, pnRes, atRes, cmRes };
    })()`);
    check("New Year pack: all 12 addons listed in the manifest", !!ny && ny.ids.every((id) => ny.manifest.includes(id)), JSON.stringify(ny && ny.manifest));
    check("New Year pack: every addon renders a surface", !!ny && Array.isArray(ny.surfaces) && ny.surfaces.every((n) => n >= 1), JSON.stringify(ny && ny.surfaces));
    check("Happy New Year intro plays and dismisses cleanly", !!ny && ny.intro.played === true && ny.intro.node === true && /2027/.test(ny.intro.yearText || "") && ny.intro.dismissed === true, JSON.stringify(ny && ny.intro));
    check("newyear: countdown + confetti canvas fire", !!ny && ny.nyRes.fired === true && ny.nyRes.canvas === true && ny.nyRes.countdown.length > 0, JSON.stringify(ny && ny.nyRes));
    check("wrapped: Markdown year-in-review renders stats", !!ny && ny.wrRes.hasHeader === true && ny.wrRes.hasQueue === true, JSON.stringify(ny && ny.wrRes));
    check("resolutions: check-in, streak and add work", !!ny && ny.rsRes.before === 3 && ny.rsRes.checked === true && ny.rsRes.streak >= 1 && ny.rsRes.added === true, JSON.stringify(ny && ny.rsRes));
    check("backup: snapshot + import round trip", !!ny && ny.bkRes.ok === true && ny.bkRes.keys >= 4 && ny.bkRes.hasSnippets === true && ny.bkRes.imported === ny.bkRes.keys, JSON.stringify(ny && ny.bkRes));
    check("focus: 25/5 timer completes a session and flips to break", !!ny && ny.foRes.phase === "break" && ny.foRes.sessions >= 1, JSON.stringify(ny && ny.foRes));
    check("chains: save chain, queue all steps, palette entry", !!ny && ny.chRes.saved === true && ny.chRes.added === 2 && ny.chRes.queueGrew === 2 && ny.chRes.hasStep === true && ny.chRes.palette === true, JSON.stringify(ny && ny.chRes));
    check("expander: ;sig expands in composer text", !!ny && ny.exRes.changed === true && /sent from Arcode/.test(ny.exRes.text || "") && ny.exRes.count >= 4, JSON.stringify(ny && ny.exRes));
    check("clipbar: captures text into storage and surface", !!ny && ny.cbRes.count === 1 && ny.cbRes.first === "clip probe text" && ny.cbRes.stored === 1, JSON.stringify(ny && ny.cbRes));
    check("aliases: save + run + palette command", !!ny && ny.alRes.saved === true && ny.alRes.ran === true && ny.alRes.palette === true, JSON.stringify(ny && ny.alRes));
    check("pins: pin + jump (or graceful when no turns) + palette command", !!ny && ny.pnRes.palette === true && (ny.pnRes.turns > 0 ? (ny.pnRes.pinned === true && ny.pnRes.jump === true) : ny.pnRes.graceful === true), JSON.stringify(ny && ny.pnRes));
    check("autotheme: day/night clock mapping + theme choices", !!ny && ny.atRes.enabled === true && ny.atRes.day === "paper" && ny.atRes.night === "midnight" && ny.atRes.lightOpts >= 4 && ny.atRes.darkOpts >= 8, JSON.stringify(ny && ny.atRes));
    check("chimes: test chime increments counter + surface", !!ny && ny.cmRes.after === ny.cmRes.before + 1 && /chime/.test(ny.cmRes.dom || ""), JSON.stringify(ny && ny.cmRes));

    // 10. addon palette command appears in Command Center
    const addonCmd = await evalJs(`(async () => {
      window.ArcodeTesting.openPalette();
      await new Promise(r => setTimeout(r, 250));
      const inp = document.getElementById('at-palette-input');
      inp.value = 'hello world'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 150));
      const titles = [...document.querySelectorAll('#at-palette-list .at-pal-title')].map(e => e.textContent);
      window.ArcodeTesting.closePalette();
      return titles.slice(0, 4);
    })()`);
    check("addon palette command shows in Command Center", addonCmd.some((t) => /Hello World/i.test(t)), JSON.stringify(addonCmd));

    // 11. addon disable + enable round trip (persists to localStorage)
    const toggle = await evalJs(`(async () => {
      const cb = document.querySelector('[data-at-addon-toggle="hello-world"]');
      const before = cb.checked;
      cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 450));
      const offSurfaces = document.querySelectorAll('#at-addons-surfaces .at-addon-surface[data-addon="hello-world"]').length;
      const offSnippets = document.querySelectorAll('#at-addons-surfaces .at-addon-surface[data-addon="snippets"]').length;
      const stored = JSON.parse(localStorage.getItem('arcode:testing:addons') || '{}');
      const cb2 = document.querySelector('[data-at-addon-toggle="hello-world"]');
      cb2.checked = true; cb2.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 600));
      const onSurfaces = document.querySelectorAll('#at-addons-surfaces .at-addon-surface[data-addon="hello-world"]').length;
      return { before, offSurfaces, onSurfaces, offSnippets, stored };
    })()`);
    check("addon disable unloads surfaces, enable reloads", toggle.offSurfaces === 0 && toggle.onSurfaces >= 1 && toggle.stored["hello-world"] === false, JSON.stringify(toggle));
    check("toggling one addon leaves the others mounted", toggle.offSnippets >= 1, JSON.stringify(toggle));

    // 11b. Rune UI pack master toggle: one button turns all 9 rune addons off and on
    const runePack = await evalJs(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const at = window.ArcodeTesting;
      const ids = ['runeskin','runeframes','runerarity','runekeycaps','runemotion','runerunes','runehud','runeembers','runecursor'];
      at.openAddons(); await wait(200);
      const btn = document.getElementById('at-runepack-toggle');
      const bar = document.getElementById('at-btn-runepack');
      const before = { ...at.addons.runePack() };
      const labelBefore = btn ? btn.textContent : '';
      const barBefore = bar ? bar.getAttribute('aria-pressed') : null;
      const storedBefore = localStorage.getItem('arcode:testing:runepack');
      if (btn) btn.click();
      await wait(900);
      const off = { pack: { ...at.addons.runePack() }, loaded: ids.filter(id => at.addons.state().loaded[id] && at.addons.state().loaded[id].ok), stored: JSON.parse(localStorage.getItem('arcode:testing:addons') || '{}'), flag: localStorage.getItem('arcode:testing:runepack'), label: (document.getElementById('at-runepack-toggle') || {}).textContent || '', bar: (document.getElementById('at-btn-runepack') || {}).getAttribute ? document.getElementById('at-btn-runepack').getAttribute('aria-pressed') : null, surfacesLeft: ids.reduce((n, id) => n + document.querySelectorAll('#at-addons-surfaces .at-addon-surface[data-addon="' + id + '"]').length, 0) };
      const btn2 = document.getElementById('at-runepack-toggle');
      if (btn2) btn2.click();
      // 9 scripts load sequentially after the click - poll instead of a fixed sleep
      const loadT0 = Date.now();
      while (Date.now() - loadT0 < 8000) {
        const okNow = ids.filter(id => at.addons.state().loaded[id] && at.addons.state().loaded[id].ok).length;
        if (okNow === ids.length) break;
        await wait(100);
      }
      const on = { pack: { ...at.addons.runePack() }, loaded: ids.filter(id => at.addons.state().loaded[id] && at.addons.state().loaded[id].ok), stored: JSON.parse(localStorage.getItem('arcode:testing:addons') || '{}'), flag: localStorage.getItem('arcode:testing:runepack'), label: (document.getElementById('at-runepack-toggle') || {}).textContent || '', bar: document.getElementById('at-btn-runepack').getAttribute('aria-pressed') };
      const actions = at.actions.list().map(a => a.id);
      at.closeAddons();
      return { before, labelBefore, barBefore, storedBefore, off, on, hasAction: actions.includes('addon.runepack'), barExists: !!bar };
    })()`);
    check("rune pack control present in Addon Loader", runePack.barExists && /Rune UI pack: (on|off)/.test(runePack.labelBefore), JSON.stringify({ barExists: runePack.barExists, labelBefore: runePack.labelBefore }));
    check("rune pack toggle action registered", runePack.hasAction, "");
    check("rune pack button turns all 9 rune addons off", runePack.off.pack.on === 0 && runePack.off.pack.active === false && runePack.off.loaded.length === 0 && runePack.off.flag === "0", JSON.stringify(runePack.off));
    check("rune pack off persists per-addon disable + surfaces gone", runePack.off.stored.runeskin === false && runePack.off.stored.runecursor === false && runePack.off.surfacesLeft === 0, JSON.stringify({ stored: { runeskin: runePack.off.stored.runeskin, runecursor: runePack.off.stored.runecursor }, surfacesLeft: runePack.off.surfacesLeft }));
    check("rune pack button turns all 9 rune addons back on", runePack.on.pack.on === 9 && runePack.on.pack.full === true && runePack.on.loaded.length === 9 && runePack.on.flag === "1", JSON.stringify(runePack.on));
    check("rune pack button label + bar state reflect pack", /off/.test(runePack.off.label) && /on/.test(runePack.on.label) && runePack.off.bar === "false" && runePack.on.bar === "true", JSON.stringify({ offLabel: runePack.off.label, onLabel: runePack.on.label, offBar: runePack.off.bar, onBar: runePack.on.bar }));

    // 12. reload persistence of queue + settings
    const beforeReload = await evalJs(`(() => ({ queue: JSON.parse(localStorage.getItem('arcode:testing:queue') || '[]').length, settings: localStorage.getItem('arcode:testing:settings'), panelsOpen: ['at-fuel','at-queue','at-addons'].map(id => !document.getElementById(id).hidden) }))()`);
    check("queue persisted to localStorage", beforeReload.queue >= 1, JSON.stringify(beforeReload));

    await send("Page.reload", { ignoreCache: false });
    await new Promise((r) => setTimeout(r, 3500));
    let reReady = false;
    const t2 = Date.now();
    while (Date.now() - t2 < 30000 && !reReady) {
      try { reReady = await evalJs(`!!window.ArcodeTesting && !!document.querySelector('[data-component="composer"]')`); } catch {}
      if (!reReady) await new Promise((r) => setTimeout(r, 400));
    }
    if (check("addon re-booted after reload", reReady, "")) {
      const afterReload = await evalJs(`({ queue: window.ArcodeTesting.queue.list().length, snippets: JSON.parse(localStorage.getItem('arcode:testing:snippets') || '[]').length, panelsClosed: ['at-palette-wrap','at-fuel','at-queue','at-addons'].every(id => document.getElementById(id).hidden), barBtn: !!document.getElementById('at-btn-palette'), addons: window.ArcodeTesting.addons.state().status })`);
      check("queue survives reload", afterReload.queue === beforeReload.queue, JSON.stringify(afterReload));
      check("snippets survive reload", afterReload.snippets >= 1, JSON.stringify(afterReload && { snippets: afterReload.snippets }));
      check("panels start closed after reload", afterReload.panelsClosed, "");
    }

    // 13. no uncaught page errors recorded while driving the addon
    const errs = await evalJs(`window.__atErrors || []`);
    check("no uncaught addon errors", !errs || errs.length === 0, JSON.stringify(errs || []).slice(0, 250));
  } catch (e) {
    check("live test completed without exception", false, e && e.message ? e.message : String(e));
  } finally {
    try { if (ws) ws.close(); } catch {}
    // Tree-kill while the parent link is still intact, then sweep any child
    // carrying the unique temp-folder marker, then remove the profile folder.
    try { if (child.pid) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", timeout: 15000, windowsHide: true }); } catch {}
    try { child.kill(); } catch {}
    killTestProcesses(marker);
    await new Promise((r) => setTimeout(r, 700));
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

// ------------------------------------------------------------- exe smoke
function waitExit(child, ms) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) { resolve(true); return; }
    const timer = setTimeout(() => resolve(child.exitCode !== null), ms);
    child.once("exit", () => { clearTimeout(timer); resolve(true); });
  });
}
async function runExe() {
  if (!fileExists(TESTING_EXE)) { check("Arcode Testing.exe present at repo root", false, TESTING_EXE); return; }
  check("Arcode Testing.exe present at repo root", true, `${fs.statSync(TESTING_EXE).size} bytes`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "arcode-testing-exe-"));
  const marker = path.basename(tmp);
  const profile = path.join(tmp, "profile");
  fs.mkdirSync(profile, { recursive: true });
  const port = await pickFreePort(PORT);
  if (!JSON_OUT) console.log(`(exe smoke: profile ${profile}, CDP port ${port})`);
  // Start from the operator's env minus anything that could pre-empt the
  // launcher's own profile/devtools/port decisions. The launcher itself sets
  // ARCODE_ALLOW_DEVTOOLS, APPDATA, OPENCODE_DESKTOP_USER_DATA and the port.
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.OPENCODE_DESKTOP_USER_DATA;
  delete env.OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT;
  delete env.ARCODE_ALLOW_DEVTOOLS;
  delete env.APPDATA;
  env.ARCODE_TESTING_PROFILE = profile;
  env.ARCODE_TESTING_DEBUG_PORT = String(port);
  const child = spawn(TESTING_EXE, [], { cwd: path.dirname(TESTING_EXE), env, stdio: "ignore" });
  let ws = null;
  try {
    let target = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 45000 && !target) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) });
        const list = await res.json();
        target = list.find((t) => t.type === "page" && !/devtools/i.test(t.url || ""));
      } catch {}
      if (!target) await new Promise((r) => setTimeout(r, 400));
    }
    if (!check("Arcode Testing.exe exposed a CDP page target", !!target, `port ${port}`)) return;

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("ws")); });
    const pending = new Map();
    const seqRef = { n: 0 };
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    const send = (method, params) => cdpCall(ws, seqRef, pending, method, params);
    const evalJs = async (expression) => {
      const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || "eval error").slice(0, 300));
      return r.result?.value;
    };
    await send("Runtime.enable");

    let ready = false;
    const t1 = Date.now();
    while (Date.now() - t1 < 45000 && !ready) {
      try { ready = await evalJs(`!!window.ArcodeTesting && !!document.querySelector('[data-component="composer"]')`); } catch {}
      if (!ready) await new Promise((r) => setTimeout(r, 400));
    }
    if (!check("exe build: app + testing addon booted", ready, "")) return;

    // Profile isolation: getInfo().userData and the appdata folder live inside
    // the throwaway ARCODE_TESTING_PROFILE, never the normal profile.
    const boot = await evalJs(`(async () => {
      const info = (window.electron && typeof window.electron.getInfo === 'function') ? await window.electron.getInfo() : null;
      return { userData: info && info.userData, version: info && info.version, bar: !!document.getElementById('at-btn-palette'), api: window.ArcodeTesting.version };
    })()`);
    const ud = String((boot && boot.userData) || "").toLowerCase().replace(/\\/g, "/");
    const prof = profile.toLowerCase().replace(/\\/g, "/");
    check("exe build: launcher profile override took effect", ud.startsWith(prof), ud || "no userData");
    check("exe build: appdata folder created inside testing profile", fs.existsSync(path.join(profile, "appdata")), path.join(profile, "appdata"));
    check("exe build: toolbar addon buttons injected", !!(boot && boot.bar), JSON.stringify(boot));

    // Real work: manifest loads from the exe build, queue and palette operate.
    const work = await evalJs(`(async () => {
      const at = window.ArcodeTesting;
      await at.addons.load();
      const st = at.state().addons;
      const item = await at.queue.add('exe smoke prompt');
      const titles = at.actions.list().map(a => a.title);
      return { addons: st, added: !!item, actionCount: titles.length, reloadAction: titles.includes('Reload Addons'), addonActions: titles.filter(t => /^(?:Snippets?|Hello World):/.test(t)).length };
    })()`);
    check("exe build: addon manifest loads both addons", !!work && work.addons.status === "ready" && work.addons.manifest.includes("hello-world") && work.addons.manifest.includes("snippets"), JSON.stringify(work && work.addons));
    check("exe build: queue adds + palette lists actions", !!work && work.added && work.actionCount > 20 && work.reloadAction, JSON.stringify(work && { added: work.added, actions: work.actionCount, reloadAction: work.reloadAction }));
    check("exe build: addon palette commands registered (Hello World x2 + Snippets)", !!work && work.addonActions >= 3, JSON.stringify(work && { addonActions: work.addonActions }));

    // DevTools: the shield refuses to start with a debug port and force-closes
    // devtools unless ARCODE_ALLOW_DEVTOOLS=1 reached the process. Attaching
    // over CDP and driving the page proves the launcher's flag took effect;
    // the View menu item (role toggleDevTools) is a native accelerator that
    // synthetic CDP key events cannot fire.
    check("exe build: ARCODE_ALLOW_DEVTOOLS=1 reached the app (debug port not shielded)", !!target, `attached on port ${port}`);

    // Close through CDP; the launcher should exit when the app does.
    try { ws.send(JSON.stringify({ id: ++seqRef.n, method: "Browser.close", params: {} })); } catch {}
    const exited = await waitExit(child, 12000);
    check("exe build: closing the app exits the launcher", exited, `launcher pid ${child.pid} exit=${child.exitCode}`);
  } catch (e) {
    check("exe smoke completed without exception", false, e && e.message ? e.message : String(e));
  } finally {
    try { if (ws) ws.close(); } catch {}
    try { if (child.pid && child.exitCode === null) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", timeout: 15000, windowsHide: true }); } catch {}
    killTestProcesses(marker);
    await new Promise((r) => setTimeout(r, 900));
    // Crashpad helpers can hold the profile for a beat after the app exits;
    // retry the sweep + removal until the folder is gone.
    for (let i = 0; i < 8 && fs.existsSync(tmp); i++) {
      try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 2, retryDelay: 150 }); } catch {}
      if (!fs.existsSync(tmp)) break;
      killTestProcesses(marker);
      await new Promise((r) => setTimeout(r, 500));
    }
    if (!JSON_OUT && fs.existsSync(tmp)) console.log(`(note: temp folder still locked: ${tmp})`);
  }
}

// --------------------------------------------------------------------- main
(async () => {
  if (!JSON_OUT) {
    console.log("Arcode testing addon — self-check tool");
    console.log(`repo: ${REPO}`);
    console.log("");
  }
  const files = checkFiles();
  if (!fileExists(files.js)) { finish(); return; }
  const jsText = fs.readFileSync(files.js, "utf8");
  const cssText = fs.readFileSync(files.css, "utf8");
  checkSyntax([
    ["addon script", files.js],
    ["hello-world addon", files.hello],
    ["snippets addon", files.snippets],
    ["addon template", files.template],
    ...ADDON_FILES.map((f) => [`${f.replace(/\.js$/, "")} addon`, files.pack[f]]),
    ["happy-new-year intro", files.ny["happy-new-year.js"]]
  ]);
  checkCssBrace(cssText);
  checkStatic(jsText);
  const srcIndex = path.join(SRC_RENDERER, "index.html");
  const html = read(srcIndex) || "";
  checkHtmlLoader(html, true);
  checkManifest(files.manifest, path.join(SRC_RENDERER, ADDONS_DIR));
  checkAddonSources(path.join(SRC_RENDERER, ADDONS_DIR));
  checkParity();
  checkNoMainEdits();
  if (!QUICK) {
    if (EXE_MODE) {
      if (!JSON_OUT) console.log("\n-- Arcode Testing.exe smoke (isolated profile) --");
      await runExe();
    } else {
      if (!JSON_OUT) console.log("\n-- live isolated-profile run --");
      await runLive();
    }
  }
  finish();
})();

function finish() {
  const failed = results.filter((r) => !r.ok);
  if (JSON_OUT) {
    console.log(JSON.stringify({ total: results.length, failed: failed.length, results }, null, 2));
  } else {
    console.log(`\n${failed.length === 0 ? "ALL CHECKS PASSED" : "CHECKS FAILED"} (${results.length - failed.length}/${results.length})`);
    if (failed.length) {
      console.log("Failures:");
      for (const f of failed) console.log(`  - ${f.name}${f.detail ? ": " + f.detail : ""}`);
    }
  }
  process.exit(failed.length === 0 ? 0 : 1);
}
