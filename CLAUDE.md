# CLAUDE.md — SnowScape project instructions

Persistent instructions for every Claude Code session in this repository.

## Vision

SnowScape: "Bring winter to your desktop." A physics-based snowfall simulator that runs
as a native GNOME Shell extension. Snow falls, piles up on the desktop floor and on
exposed window top edges, moves with windows, sheds when they are shaken, and falls when they are
minimized or closed. It is not a wallpaper. Input must never be affected.

## Before modifying code

Read the relevant docs first:
- `docs/ARCHITECTURE.md`: layering, modules, GNOME integration points, decisions log
- `docs/PHYSICS.md`: simulation model (any `src/core/` change)
- `docs/PERFORMANCE.md`: budgets and the no-allocation rule
- `docs/TESTING.md`: validation, tests, nested shell, recovery
- `docs/IMPLEMENTATION_PLAN.md`: the current phase's scope and acceptance criteria

## Phase gates (mandatory)

- Work only on the **currently approved phase**. Do not implement features from later
  phases, even partially, without explicit owner approval.
- Current status: **Phases 0–7 complete (1.0.0 released). Desktop launcher (1.1.0) approved,
  implemented and verified in the nested shell. No further features are approved. First real-session measurement done
  (docs/PERFORMANCE.md); balanced-profile comparison and 1-hour soak still pending. No further phases are approved.**
- At the end of each phase: update the affected docs and `CHANGELOG.md`, and report
  static validation, automated tests and runtime tests **separately**. Never claim a
  runtime test passed unless it was actually run.

## Technology stack (approved)

- GNOME Shell 46 extension, ES modules, GJS 1.80, Wayland.
- Mutter/Meta, Clutter, St for desktop integration; flakes rendered as Cogl textured quads
  in a custom `Clutter.Actor.vfunc_paint` (Cairo full-surface rendering was replaced, see ARCHITECTURE D10).
- Pure JavaScript simulation in `src/core/` and `src/utils/` (no `gi://` imports there).
- GTK4 + Libadwaita for `prefs.js` (never import Shell/St/Clutter/Meta in prefs).
- GSettings schema `org.gnome.shell.extensions.snowscape`.
- Node.js 22 `node:test` for pure-logic tests. No npm dependencies unless approved.

## GNOME 46 compatibility

- `metadata.json` `shell-version: ["46"]`. Never disable extension version validation.
- Validate every API against the installed sources and typelibs (`/usr/share/gnome-shell/`,
  `/usr/lib/x86_64-linux-gnu/mutter-14/`) or the GNOME 46 docs. Never invent APIs; no
  legacy `imports.*` or `init()`-style extension code.
- Create nothing in the constructor or at module load that needs cleanup. Build in
  `enable()` and destroy everything in `disable()`.

## Resource cleanup (mandatory)

- Every `connect()` has a matching `disconnect()`; every `GLib.timeout_add`/`idle_add`
  has a `GLib.Source.remove`; every actor is `destroy()`ed; every `Gio.Settings` and D-Bus
  proxy reference is dropped. Use a central disposer and dispose in reverse order.
- Null out references in `disable()`. No module-level state that holds GObjects.
- Overlay actors must be `reactive: false` and must never add input regions or struts.
- Wrap per-frame work in try/catch; after repeated errors, stop the simulation and log once.

## Coding conventions

- ES modules, 4-space indent, single quotes, semicolons, `const`/`let` (never `var`).
- Classes in PascalCase files (`ParticlePool.js`), one main export per file.
- Steady-state frame path: no object/array/closure allocation; use typed arrays and pools.
- Logging: `console.debug` behind the debug setting; `console.warn`/`error` sparingly.
  Never log in a per-frame loop.

## Testing

```bash
./scripts/validate.sh      # static checks
node --test         # pure-logic tests
./scripts/install-dev.sh   # install into user dir (does not enable)
./scripts/nested-shell.sh  # nested GNOME Shell for runtime tests
```

Never enable the extension in the owner's live session, and never restart/kill gnome-shell.

## Extension identity

- UUID `snowscape@pushkar1510.github.io` (changed from the provisional `snowscape@pushkar.github`
  in 1.0.0). License GPL-2.0-or-later; keep the SPDX header in every source file.
- Release: `./scripts/package.sh`, then follow `docs/RELEASE.md`.

## Git identity restrictions (personal project)

- Use only the personal GitHub account **Pushkar1510**. Repo:
  https://github.com/Pushkar1510/SnowScape (public).
- Repo-local identity and the HTTPS credential helper are already configured; see
  `docs/GITHUB_SETUP.md`. Verify before every push.
- Never modify global Git config, never run `gh auth switch`, never use
  `~/.ssh/id_ed25519` or `git@github.com:` remotes here (they are the work account).
- Never expose or commit tokens, keys or credentials.
- **Commit messages and PRs must not mention Claude or AI tools: no Co-Authored-By or
  "Generated with" lines.**
- Commit or push only when the owner asks. No destructive Git operations (force push,
  reset --hard, history rewrites).

## Safety

No sudo, no system-wide config changes, and no dependency installs without explaining why
and getting approval. Do not touch other repositories on this machine.
