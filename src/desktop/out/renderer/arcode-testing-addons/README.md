# Arcode Testing Addons

Experimental testing addons for Arcode, loaded by `../arcode-testing-features.js`.
Nothing here touches the app bundle.

## Files

| File | Purpose |
|---|---|
| `addons.json` | Manifest: list of addons (`id`, `name`, `description`, `entry`, `version`, `enabledByDefault`). |
| `hello-world.js` | Sample addon: renders a counter surface in the Addon Loader and adds two Command Center commands. |
| `composer-snippets.js` | Composer Snippets: save the current composer prompt under a name, insert it from the Addon Loader surface or Command Center. State in `localStorage["arcode:testing:snippets"]`. |
| `auto-continue.js` | Auto-Continue: when armed, sends a follow-up prompt (default `continue`) each time the agent goes idle, up to a loop cap. State in `localStorage["arcode:testing:autocontinue"]`. |
| `prompt-library.js` | Prompt Library: named prompt templates with tags, search, `{{date}} {{time}} {{iso}} {{project}}` vars, JSON export/import, and a Command Center entry per prompt. State in `localStorage["arcode:testing:promptlib"]`. |
| `usage-ledger.js` | Usage Ledger: samples the Fuel snapshot into a ring buffer, draws a sparkline, copies CSV. State in `localStorage["arcode:testing:usage"]`. |
| `session-exporter.js` | Session Exporter: visible chat turns → Markdown / JSON / single-file HTML (copy or download). No storage. |
| `dom-xray.js` | DOM X-Ray: picker mode — highlights the hovered element, shows its `data-component`/`data-slot` selector, copies it on click. Esc stops. No storage. |
| `selftest.js` | Self-Test: one-click smoke checks for the testing stack (API, composer, toolbar, panels, manifest, addon load state, fuel, storage, bridge, clipboard, theme, errors). Exposes `window.ArcodeTesting.selftest.run()`. |
| `newyear.js` | **New Year pack.** Live countdown to Jan 1, full-screen confetti/fireworks burst, replay of the Happy New Year intro. Exposes `ArcodeTesting.newyear`. |
| `wrapped.js` | **New Year pack.** Arcode Wrapped year-in-review card from local usage/queue/snippets/prompts/addons/resolutions state; copies or downloads Markdown. Exposes `ArcodeTesting.wrapped`. |
| `resolutions.js` | **New Year pack.** Editable resolutions with daily check-ins, streaks and a Day N of year header. Key `arcode:testing:resolutions`. Exposes `ArcodeTesting.resolutions`. |
| `backup.js` | **New Year pack.** Export/import every `arcode:testing:*` key as one JSON file (import confirms). Exposes `ArcodeTesting.backup`. |
| `focus.js` | **New Year pack.** 25/5 Pomodoro timer with WebAudio chime and daily session count. Key `arcode:testing:focus`. Exposes `ArcodeTesting.focus`. |
| `chains.js` | **New Year pack.** Named multi-step prompt chains; each chain queues (or runs) its steps. Key `arcode:testing:chains`. Exposes `ArcodeTesting.chains`. |
| `expander.js` | **New Year pack.** Composer text shortcuts (`;sig`, `;brb`, `;lgtm`, `;todo`, editable) expanded on space. Keys `arcode:testing:expander[:on]`. Exposes `ArcodeTesting.expander`. |
| `clipbar.js` | **New Year pack.** Clipboard history ring buffer (copy events + `writeText` hook) with insert/copy/delete. Key `arcode:testing:clipbar`. Exposes `ArcodeTesting.clipbar`. |
| `aliases.js` | **New Year pack.** Map a keyword to any Command Center action id; each alias gets a palette command. Key `arcode:testing:aliases`. Exposes `ArcodeTesting.aliases`. |
| `pins.js` | **New Year pack.** Pin visible chat turns and jump/flash them from the surface or palette. Key `arcode:testing:pins`. Exposes `ArcodeTesting.pins`. |
| `autotheme.js` | **New Year pack.** Clock-based appearance switching (light 07:00-19:00, dark at night) via the Appearance theme cards. Key `arcode:testing:autotheme`. Exposes `ArcodeTesting.autotheme`. |
| `chimes.js` | **New Year pack.** WebAudio chime on queue item done/failed with a played counter. Key `arcode:testing:chimes`. Exposes `ArcodeTesting.chimes`. |
| `voicetype.js` | Voice Type: speak and the words land in the composer (Windows System.Speech via the desktop bridge `arcode:voice-*`). Draggable mic orb, click / Alt+V to start-stop, interim text bubble, language picker, palette commands. Keys `arcode:testing:voicetype[.lang|.pos]`. Exposes `ArcodeTesting.voicetype`. |
| `_template.js` | Copy-ready starter addon with a working surface + palette command. Not listed in `addons.json`, so the loader ignores it until you add an entry. |

### Happy New Year opening animation

`../happy-new-year.js` + `../happy-new-year.css` (loaded from `index.html`,
outside the addon loader) play a one-session seasonal intro during Dec 31 -
Jan 2: staggered **HAPPY NEW YEAR / `<year>`** title over a canvas confetti +
fireworks field. Click to skip; it auto-dismisses after ~4 s and never binds
keyboard shortcuts, so `Ctrl+K` / `Enter` / `Esc` keep working. Replay it from
the **New Year: Replay intro animation** palette command or
`window.ArcodeNewYear.play({ force: true })`. Session flag:
`sessionStorage["arcode:ny:played"]`.

## Addon contract

An addon is a plain script loaded with a `<script>` tag. It registers itself with:

```js
window.ArcodeTesting.addons.register({
  id: "my-addon",
  name: "My Addon",
  version: "1.0.0",
  slots: {
    render: function (box) { /* build DOM inside box */ },
    palette: [
      { id: "my-addon.cmd", title: "Do the thing", subtitle: "...", keywords: "...", icon: "◇", run: function () {} }
    ]
  },
  dispose: function () { /* optional cleanup */ }
});
```

- `id` must match the `id` in `addons.json` (that's how the loader looks up the registered definition).
- `render(box)` is called whenever the Addon Loader surface renders and the addon is enabled. `box` is a fresh `<div class="at-addon-surface">`.
- `palette[]` entries appear in the Command Center (`Ctrl+K`) under the "Addon" group while the addon is enabled. You can mutate this array at runtime (see `composer-snippets.js`); the palette re-reads it on open.
- `dispose()` runs when the addon is disabled or reloaded. The loader also removes the addon's `<script>` node and surface.
- Enable/disable state is stored in `localStorage["arcode:testing:addons"]`.

## Adding a new addon

1. Copy `_template.js` to `my-addon.js`, change its `id`, `name` and `slots`.
2. Add an entry to `addons.json` with the same `id`:
   ```json
   { "id": "my-addon", "name": "My Addon", "entry": "my-addon.js", "version": "1.0.0", "enabledByDefault": true }
   ```
3. In the app: Addon Loader (`Alt+A` or toolbar button) → **Reload addons**, or Command Center (`Ctrl+K`) → **Reload Addons**.

Useful APIs (see `../arcode-testing-features.js`): `window.ArcodeTesting.composer.{text,fill,insert,clear,submit}`, `queue.{add,runNext,runAll,list,clearDone,clearAll}`, `addons.{runePack,setRunePack,setAll}`, `toggleRunePack()`, `toast(msg)`, `openPalette()`, `openFuel()`, `openQueue()`, `openAddons()`, `refreshFuel()`, `settings.{get,set}`.

Accessibility + lifecycle rules: give every checkbox an `aria-label` (the switch title or visible label text), and in `dispose()` cancel every `requestAnimationFrame`, `clearInterval`/`clearTimeout` and `MutationObserver.disconnect()` you created — the loader removes the script tag and surface, not your timers.

Mirror any new or edited addon file into `app/desktop-pkg/out/renderer/arcode-testing-addons/` — that's the copy the exe and app serve. The self-check tool verifies parity: `node scripts/arcode-testing-tool.mjs --quick`.
