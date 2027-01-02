# Arcode Testing Addon (experimental)

Standalone feature bundle for side-by-side testing before anything is merged into
the main app bundle. `assets/main-*.js` is untouched; the addon lives in its own
files and is loaded by two lines in `index.html` between the markers
`<!-- ARCODE TESTING ADDON … -->` and `<!-- /ARCODE TESTING ADDON -->`.

## Run it: `Arcode Testing.exe`

Double-click **`Arcode Testing.exe`** in the repo root. It is a native 130 KB
launcher (Arcode icon + version resource) that starts
`app\electron\electron.exe` with `app\desktop-pkg` and the testing addon

- **Isolated testing profile:** `%LOCALAPPDATA%\ArcodeTesting\{appdata,userdata,tmp}` — queue, snippets, addon toggles, themes and sessions stay out of your normal Arcode profile. Delete `%LOCALAPPDATA%\ArcodeTesting` to reset the testing state.
- **DevTools enabled:** `ARCODE_ALLOW_DEVTOOLS=1` is set for this instance only — use `View → Toggle Developer Tools` or `Ctrl+Shift+I` in the focused window to inspect `window.ArcodeTesting`.
- **Separate debug port:** `9223` on `127.0.0.1` by default (the normal dev instance uses `9222`), so both can run side by side.
- **Clean lifecycle:** waits for the app and exits with it; extra CLI arguments are forwarded to Electron.

Environment overrides (only if you want them):

| Variable | Meaning |
|---|---|
| `ARCODE_TESTING_PROFILE` | Profile root instead of `%LOCALAPPDATA%\ArcodeTesting`. |
| `ARCODE_TESTING_DEBUG_PORT` | CDP port instead of `9223`. |
| `ARCODE_TESTING_APP_DIR` | Explicit `desktop-pkg` directory (use if you move the exe away from the app tree). |

Keep the exe in the repo root next to `app\`, or copy it into `app\` next to
`arcode.exe`. Rebuild it after editing `launcher/windows/arcode-testing.c`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-testing-exe.ps1
```

## Files

| Path | What it is |
|---|---|
| `Arcode Testing.exe` | Native double-click launcher for the isolated testing build. |
| `launcher/windows/arcode-testing.c`, `launcher/windows/arcode-testing.rc` | Launcher source + icon/version resource. |
| `scripts/build-testing-exe.ps1` | Rebuilds `Arcode Testing.exe` with LLVM-MinGW clang + windres. |
| `src/desktop/out/renderer/arcode-testing-features.js` | All four core features + `window.ArcodeTesting` API. |
| `src/desktop/out/renderer/arcode-testing-features.css` | Panel, palette, toast and toolbar-button styles (falls back to `--kit-*` tokens; glass-enhanced under `data-arcode-theme="glassmorphism"`). |
| `src/desktop/out/renderer/arcode-testing-addons/addons.json` | Addon manifest. |
| `src/desktop/out/renderer/arcode-testing-addons/hello-world.js` | Sample addon (counter surface + 2 palette commands). |
| `src/desktop/out/renderer/arcode-testing-addons/composer-snippets.js` | Composer Snippets addon (save/insert named prompt snippets). |
| `src/desktop/out/renderer/arcode-testing-addons/_template.js` | Copy-ready starter for writing a new addon. |
| `src/desktop/out/renderer/arcode-testing-addons/README.md` | Addon contract. |
| `scripts/arcode-testing-tool.mjs` | Self-check tool: static gates + live isolated-profile run + `--exe` smoke. |
| `scripts/arcode-testing-tool.cmd` | Double-click launcher for the tool. |
| `ARCODE-TESTING-EXE.txt` | Short quickstart next to the exe. |

The renderer files are mirrored in `app/desktop-pkg/out/renderer/` (the staged
copy the Electron app serves). `scripts/verify.ps1` or the tool's parity checks
confirm they match.

## Features

| Feature | Open with | What it does |
|---|---|---|
| **Command Center** | `Ctrl+K` (or the `Commands` toolbar button) | Fuzzy palette over actions: open/close addon panels, navigate (Home / New Session / Search Sessions), toolbar controls (Reset limit, Auto-rotate, Update, Community, Shield, Appearance), every open session tab, every theme in Appearance (applies it), prompt templates, **Reload Addons**, and addon-provided palette commands. `↑/↓` (or `Tab`) to move, `Enter` to run, `Esc` to close. |
| **Fuel Gauge HUD** | `Alt+F` (or `Fuel` button) | Cards for Network (Shield mode, location, IP, hops, rotating, auto), Freebuff (hours left / limit, freebucks, reset time, tier), Qoder usage, Reset history (last reset, cooldown, tracked count, auto-rotate), Update state, App/engine status. `Refresh`, `Reveal sensitive` (unmasks IP/email), `Copy diagnostics`. |
| **Prompt Queue** | `Alt+Q` (or `Queue` button + pending count) | Multi-prompt queue stored in `localStorage`. Add with `Enter` in the textarea; `↑/↓` reorder, run one, remove; `Run next`, `Run all` (waits for the agent to go idle between prompts), `Pause`, `Clear done` (confirms first), `Clear all`. Dry-run mode stages the prompt in the composer instead of sending. Supports `{{date}}`, `{{project}}`, `{{branch}}`, `{{version}}`, `{{clipboard}}` variables expanded when added. |
| **Addon Loader** | `Alt+A` (or `Addons` button + `on/total` badge) | Reads `arcode-testing-addons/addons.json`, loads enabled addons as `<script>` tags, renders their `render(box)` surfaces, registers their palette commands, and lets you toggle enable/disable (persisted in `localStorage`), filter the list, `All on` / `All off`, copy an addon id, `Reload addons`, and flip the whole Rune UI pack with one button (`Alt+R`). |

### Bundled addons — and how to add more

| Addon | What it gives you |
|---|---|
| **Hello World** (`hello-world.js`) | Counter surface in the Addon Loader + 2 Command Center commands. |
| **Composer Snippets** (`composer-snippets.js`) | Type a name in the surface and click **Save composer** to store the current prompt; **Insert** puts it back into the composer, and every saved snippet also appears as a `Snippet: <name>` Command Center command. Saved in `localStorage["arcode:testing:snippets"]`. |
| **Auto-Continue** (`auto-continue.js`) | Arm it (surface button or `Auto-Continue: Start / stop` in Ctrl+K). When the agent goes idle for N seconds (default 6), it fills and submits the prompt (default `continue`), up to the max-loop cap (default 8). Stops itself on a foreign draft in the composer, a send failure, or the cap. Config in `localStorage["arcode:testing:autocontinue"]`. |
| **Prompt Library** (`prompt-library.js`) | Named prompt templates with tags, search, variable expansion (`{{date}}`, `{{time}}`, `{{iso}}`, `{{project}}`), JSON export/import, and one Ctrl+K entry per prompt (`Prompt: <name>`). Prompts in `localStorage["arcode:testing:promptlib"]`. |
| **Usage Ledger** (`usage-ledger.js`) | Samples the Fuel snapshot every 30 s (and on demand) into a ring buffer, draws an hours-left sparkline, copies a CSV. Ledger in `localStorage["arcode:testing:usage"]`. |
| **Session Exporter** (`session-exporter.js`) | Collects the visible chat turns (`user-message` / `session-turn`) and copies or downloads them as Markdown, JSON or single-file HTML. |
| **DOM X-Ray** (`dom-xray.js`) | Picker mode: hover highlights the element and shows its `data-component`/`data-slot` selector; click copies the selector. Esc stops. App clicks are swallowed while picking. |
| **Self-Test** (`selftest.js`) | One-click smoke checks of the testing stack in the loaded profile: API, composer, toolbar/panels, manifest, addon load state, fuel snapshot, queue store, localStorage, Electron bridge, clipboard, theme, surfaces, addon errors. `window.ArcodeTesting.selftest.run()`. |

#### New Year 2027 pack (12 addons + opening animation)

| Addon | What it gives you |
|---|---|
| **New Year Countdown** (`newyear.js`) | Live `Xd HH:MM:SS` countdown to Jan 1 (celebration state on the day), one-click confetti/fireworks canvas, replay of the intro. `ArcodeTesting.newyear`. |
| **Arcode Wrapped** (`wrapped.js`) | Year-in-review card from local usage samples, queue, snippets, prompt library, addon toggles and resolutions; copy/download Markdown. `ArcodeTesting.wrapped`. |
| **Resolution Tracker** (`resolutions.js`) | Editable resolutions, daily check-in, per-resolution streak, "Day N of 2027" header. `ArcodeTesting.resolutions`. |
| **State Backup** (`backup.js`) | Export every `arcode:testing:*` key to one JSON file and import it back (confirm dialog). `ArcodeTesting.backup`. |
| **Pomodoro Focus** (`focus.js`) | 25/5 timer, phase-end WebAudio chime, sessions-today counter. `ArcodeTesting.focus`. |
| **Prompt Chains** (`chains.js`) | Named multi-step chains; Queue pushes every step into the Prompt Queue, Run executes them. `ArcodeTesting.chains`. |
| **Text Expander** (`expander.js`) | `;sig`, `;brb`, `;lgtm`, `;todo` (editable) expand on trailing space in the composer. `ArcodeTesting.expander`. |
| **Clipboard History** (`clipbar.js`) | Ring buffer of copied text (copy events + `navigator.clipboard.writeText` hook), insert/copy/delete. `ArcodeTesting.clipbar`. |
| **Command Aliases** (`aliases.js`) | Map a keyword to any Command Center action id; each alias becomes an `Alias: <keyword>` command. `ArcodeTesting.aliases`. |
| **Pinned Turns** (`pins.js`) | Pin visible chat turns; palette/surface jump scrolls to and flashes the turn. `ArcodeTesting.pins`. |
| **Auto Theme** (`autotheme.js`) | Light theme 07:00-19:00, dark theme at night, via the Appearance theme cards; configurable day/night themes. `ArcodeTesting.autotheme`. |
| **Queue Chimes** (`chimes.js`) | Three-note chime when a queued prompt completes, low tone on failure, played counter. `ArcodeTesting.chimes`. |

The seasonal intro (`happy-new-year.js` / `.css`, loaded directly by
`index.html`) plays once per window session during Dec 31 - Jan 2: a staggered
**HAPPY NEW YEAR / 2027** title over canvas confetti and fireworks. Click to
skip; it never binds keyboard keys. Replay with
`window.ArcodeNewYear.play({ force: true })`.

To add your own feature: copy `arcode-testing-addons/_template.js` to a new
file, set a unique `id`, append an entry to `addons.json` with the same `id`,
mirror both files to `app/desktop-pkg/out/renderer/arcode-testing-addons/`, and
click **Reload addons** (or run `Reload Addons` in `Ctrl+K`). Full contract in
`arcode-testing-addons/README.md`.

Panel rule: only one addon panel is open at a time. `Esc` closes the topmost
open panel (palette, Fuel, Queue or Addon Loader); panels close via their ✕,
by opening another panel, or `window.ArcodeTesting.closeAll()`.

## Console API (`window.ArcodeTesting`)

- `openPalette/closePalette/togglePalette`, `openFuel/closeFuel/toggleFuel`, `openQueue/closeQueue/toggleQueue`, `openAddons/closeAddons/toggleAddons`, `closeAll`
- `refreshFuel()`, `getFuel()`, `copyDiagnostics()`, `toast(msg)`
- `queue.{list, add, remove, move, clearDone, clearAll, runNext, runAll, runItem}`
- `addons.{state, list, load, reload, setEnabled, setAll, register, runePack, setRunePack}`
- `actions.list()`, `actions.run(id)` (invoke any Command Center action by id — used by Command Aliases)
- `settings.{get, set}`
- `composer.{text, fill, insert, clear, submit}`
- `state()`, `version`

`localStorage` keys: `arcode:testing:queue`, `arcode:testing:settings`,
`arcode:testing:addons`, `arcode:testing:snippets`, `arcode:testing:reset-log`,
`arcode:testing:runepack`.

Keyboard: `Ctrl+K` Command Center, `Alt+F` Fuel, `Alt+Q` Queue, `Alt+A` Addon
Loader, `Alt+R` Rune UI pack, `Alt+H` Cheatsheet; the Alt shortcuts are skipped
while typing in an input, textarea, select or contenteditable element.

## Test tool

```powershell
node scripts\arcode-testing-tool.mjs            # static checks + live isolated-profile run
node scripts\arcode-testing-tool.mjs --quick    # syntax + static checks only
node scripts\arcode-testing-tool.mjs --json     # machine-readable summary
node scripts\arcode-testing-tool.mjs --live --port=9470
node scripts\arcode-testing-tool.mjs --exe      # launch Arcode Testing.exe itself and verify over CDP
node scripts\arcode-testing.cmd                 # double-click launcher
```

The `--live` run spawns `app/electron/electron.exe app/desktop-pkg` with a
throwaway `APPDATA`/`TEMP`/user-data folder (`%TEMP%\arcode-testing-live-*`),
picks a free CDP port, then drives the real UI: Ctrl+K palette
open/focus/search/Enter, Fuel data gather, queue add/reorder/dry-run/real send,
addon load/render/interaction/disable/enable, snippets save/insert, reload
persistence. The `--exe` run launches `Arcode Testing.exe` itself with a
throwaway `ARCODE_TESTING_PROFILE` and verifies profile isolation, DevTools
gate, both addons, queue and palette. Teardown tree-kills only the spawned
process tree and deletes the temp folder. The operator's running Arcode window
is never used.

Exit code 0 = all checks passed.

## Removing / merging later

- **Unload from the app:** delete the lines between `<!-- ARCODE TESTING ADDON … -->`
  and `<!-- /ARCODE TESTING ADDON -->` in `src/desktop/out/renderer/index.html` (and the
  staged `app/desktop-pkg/out/renderer/index.html`). The addon files can stay on disk.
- **Merge into main:** move the code from `arcode-testing-features.js` / `.css` into the
  renderer sources, keep the addon manifest contract, and bump the addon ids.
- `npm run check` and `scripts/verify.ps1` pass with the addon in place; the main bundle
  is unchanged by it.
