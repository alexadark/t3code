# fork/

Alexandra's customizations of T3 Code and the protocol that keeps them on top of upstream releases. Everything fork-specific lives in this folder or on the `custom` branch; nothing here exists upstream, so it never conflicts.

## Layout

| What                       | Where                                                                            |
| -------------------------- | -------------------------------------------------------------------------------- |
| Fork                       | `github.com/alexadark/t3code` (`origin`), branch `custom`                        |
| Upstream                   | `github.com/pingdotgg/t3code` (`upstream`), never pushed to                      |
| Checkout and builds        | Mac mini (`server` role), `~/DEV/personal-projects/t3code`                       |
| T3 Code server             | Mac mini, home `~/.t3code`, port 3774, LaunchAgent `com.alexandra.t3code`        |
| Desktop app                | MacBook (`primary` role), official T3 Code release                               |
| Fork UI in the desktop app | MacBook `~/t3code-frontend/dist`, chosen once in **View → Use Custom Frontend…** |

The desktop app stays the official build and updates itself. Only the web frontend comes from this fork, as documented upstream in `docs/user/custom-frontends.md`.

## Inputs

- The version shown in **About T3 Code** on the MacBook (read over SSH), or a version passed by hand.
- Commits on `custom`.

## Process

Run `fork/sync.sh` on the Mac mini whenever the desktop app updates, or after committing a customization.

1. Rebase `custom` onto the upstream tag `v<version>`. On conflicts the script stops: keep the fork's intent, adopt upstream's new APIs, `git rebase --continue`, rerun.
2. `vp i`, optional `vp run check` (`CHECK=1`), `vp build` in `apps/web`.
3. Move the Mac mini server to the same version and restart it.
4. Copy the build to the MacBook; the desktop window reloads by itself.
5. Push `custom` to `origin` with `--force-with-lease`.

## Automatic runs

The LaunchAgent `com.alexandra.t3code-fork-sync` (source: `fork/com.alexandra.t3code-fork-sync.plist`, installed in `~/Library/LaunchAgents/`) runs `fork/auto-sync.sh` at load and every 30 minutes. It reads the desktop app version on the MacBook and runs `fork/sync.sh` only for a version not yet synced.

- Logs and state in `~/logs/`: `t3-fork-sync.log` (runs), `.checked` (last check and version seen), `.synced` (last version synced), `.failed` (last version that failed).
- MacBook asleep or offline: nothing happens until the next run.
- Checkout not on `custom` or with uncommitted changes (an agent is customizing): the run is skipped and logged.
- Failure (rebase conflict, missing tag, build error): any rebase in progress is aborted so `custom` stays as it was, the version goes to `.failed`, and the MacBook gets one notification. Resolve by hand with `fork/sync.sh <version>`; success clears `.failed`.

## Outputs

- `custom` rebased on the release tag and pushed.
- `apps/web/dist` on the Mac mini, mirrored to the MacBook.
- Mac mini server on the same version as the desktop app.

## Check

`git merge-base --is-ancestor v<version> custom` succeeds, `t3 --version` on the Mac mini prints that version, and the desktop app shows the fork's UI after reload. Recover a broken UI with **View → Restore Bundled Frontend**.

## Rules

- Customize in small commits on `custom`; prefer new files over edits to upstream files to keep rebases cheap.
- Stay on the stable channel: every nightly would need its own rebase.
- Appearance-only changes belong in a theme (`~/.t3code/userdata/themes/`), not in the fork.
