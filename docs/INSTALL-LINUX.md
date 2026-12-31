# Installing on Linux

Two supported paths: the portable tarball, or the installer script against a
tree you built yourself.

## From the tarball

```bash
tar -xzf arcode-opensource-2027.2.28.6-v2-beta-linux-x64.tar.gz -C ~/.local/lib/arcode --strip-components=0
~/.local/lib/arcode/arcode
```

Or let the installer place it:

```bash
tar -xzf arcode-opensource-2027.2.28.6-v2-beta-linux-x64.tar.gz -C /tmp
bash /tmp/installer/linux/install.sh --from /tmp
```

Wait — the tarball contains the runtime, not the installer script. Extract it
anywhere and run the launcher directly, or copy it into `~/.local/lib/arcode`
and symlink:

```bash
mkdir -p ~/.local/lib ~/.local/bin
tar -xzf arcode-opensource-2027.2.28.6-v2-beta-linux-x64.tar.gz -C ~/.local/lib/arcode
ln -sfn ../lib/arcode/arcode ~/.local/bin/arcode
```

Then run `arcode` from a shell. For a menu entry, install the desktop files:

```bash
install -Dm644 installer/linux/ai.arcode.desktop ~/.local/share/applications/ai.arcode.desktop
install -Dm644 installer/linux/ai.arcode.desktop.metainfo.xml ~/.local/share/metainfo/ai.arcode.desktop.metainfo.xml
install -Dm644 ~/.local/lib/arcode/desktop-pkg/resources/icons/128x128.png \
    ~/.local/share/icons/hicolor/128x128/apps/ai.arcode.desktop.png
update-desktop-database ~/.local/share/applications
```

## From a source build

```bash
bash scripts/build-linux.sh
bash installer/linux/install.sh --from build/linux/arcode
```

See [BUILDING-LINUX.md](BUILDING-LINUX.md) for prerequisites and flags.

## Package installs

```bash
sudo apt install ./arcode-opensource-2027.2.28.6-v2-beta-linux-x64.deb
chmod +x arcode-opensource-2027.2.28.6-v2-beta-linux-x64.AppImage
./arcode-opensource-2027.2.28.6-v2-beta-linux-x64.AppImage
```

The `.deb` installs to `/opt/arcode` with `/usr/bin/arcode` as the entry point.
The AppImage needs `libfuse2` on Ubuntu 24.04 (`sudo apt install libfuse2t64`).

## Desktop theme (Matugen → GTK + Qt)

The tree ships a theme kit that drives GTK 3/4, KDE/Qt and Qt6CT from the
active Arcode theme via Matugen. It is opt-in; the launcher only syncs when
asked:

```bash
arcode --sync-desktop-theme               # active Arcode theme
arcode-theme --theme paper                # installed convenience symlink
arcode --sync-desktop-theme --restore     # put original files back
```

Set `ARCODE_DESKTOP_THEME=1` to sync on every launch. Existing GTK/Qt files
are backed up as `*.pre-arcode`; `matugen` must be on `PATH`. Full details
and flags: [DESKTOP-THEME.md](DESKTOP-THEME.md).

## Where state lives

| Path | Content |
| --- | --- |
| `~/.config/arcode-electron` | Electron `userData`: settings, window state, session index |
| `~/.cache/arcode-electron` | Chromium cache, GPU shader cache |
| `~/.config/arcode` | CLI configuration when the engine writes one |

Nothing is sent to a license server. There is no activation file.

## Uninstall

```bash
bash installer/linux/install.sh --uninstall
rm -rf ~/.config/arcode-electron ~/.cache/arcode-electron
```

Or, for a package install: `sudo apt remove arcode`.

## Requirements

- glibc distro, x64 or arm64
- A working GPU stack or software rendering (`ARCODE_DISABLE_GPU=1`)
- X11 or Wayland; Wayland is detected from `XDG_SESSION_TYPE`
- `libfuse2` only for the AppImage

## Known limits on this build

- Helper binaries: the Linux build can carry `deps/wireproxy` and
  `deps/impersonate` (fetched by `scripts/fetch-deps.mjs`); Tor comes from the
  distro package (`tor` on `PATH`) or a binary dropped in `deps/tor/`. The
  `freebuff/` auxiliary engine is Windows-only; Linux instead implements the
  public Freebuff CLI device-code sign-in in `egress-bridge.mjs` plus a local
  OpenAI-compatible proxy for the registered `freebuff` provider (credentials
  in `<config>/opencode/arcode-freebuff.json`, mode 0600). Qoder works the
  same way: the bridge adapts the vendored MIT Qoder protocol plugin
  (`qoder-protocol.mjs`) for device sign-in, quota usage and a local
  OpenAI-compatible proxy, registering the `qoder` provider in
  `opencode.json` (credentials in `<config>/opencode/arcode-qoder.json`, mode
  0600; proxy on `127.0.0.1:43190`, override with
  `ARCODE_QODER_PROXY_PORT`). The local "Reset limit" button zeroes the local
  usage ledger.
- Auto-update is not wired for Linux; replace the tree to upgrade.

## Engine binary

The engine (`resources/opencode-cli`) is resolved at build and install time
from npm (`opencode-linux-<arch>`), a GitHub release, or `vendor/`. If it is
missing after an upgrade the window still opens but sessions fail with
`spawn ... ENOENT`. Fix it in place:

```bash
node scripts/fetch-engine.mjs --target ~/.local/lib/arcode/desktop-pkg/resources
```

The launcher also seeds it from an `opencode` CLI on `PATH`.
