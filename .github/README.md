<p align="center">
  <img src="./readme/novadesk/novadesk-lockup.svg" width="520" alt="Novadesk: all your AI threads, one desk" />
</p>

# Novadesk

**An unofficial fork of T3 Code for running many AI threads at once.**

```text
                                                                ✦
                                                               ·  ✧
███╗   ██╗ ██████╗ ██╗   ██╗ █████╗ ██████╗ ███████╗███████╗██╗  ██╗
████╗  ██║██╔═══██╗██║   ██║██╔══██╗██╔══██╗██╔════╝██╔════╝██║ ██╔╝
██╔██╗ ██║██║   ██║██║   ██║███████║██║  ██║█████╗  ███████╗█████╔╝
██║╚██╗██║██║   ██║╚██╗ ██╔╝██╔══██║██║  ██║██╔══╝  ╚════██║██╔═██╗
██║ ╚████║╚██████╔╝ ╚████╔╝ ██║  ██║██████╔╝███████╗███████║██║  ██╗
╚═╝  ╚═══╝ ╚═════╝   ╚═══╝  ╚═╝  ╚═╝╚═════╝ ╚══════╝╚══════╝╚═╝  ╚═╝
  all your AI threads, one desk
```

Novadesk is a personal fork of [T3 Code](https://github.com/pingdotgg/t3code). It adds a layer for people who keep a lot of agent threads going at the same time: an agents dashboard, a Focus brief of recent work, thread tabs with split view, thread groups in the sidebar and spoken replies.

Only the **web frontend** changes. You keep the official desktop app and server, which keep updating themselves. The fork's UI loads on top of them through T3 Code's built-in [custom frontend](../docs/user/custom-frontends.md) support, and you can go back to the official UI in one click.

> **Unofficial.** This project is not affiliated with, endorsed by or maintained by T3 Tools, Inc. "T3 Code" is their trademark; see [TRADEMARK.md](../TRADEMARK.md). The upstream README is [here](../README.md).

![The agents dashboard: threads sorted into Needs you, Working, In progress and Finished, with project and group filters](./readme/fork/dashboard.jpg)

## Contents

- [What Novadesk adds](#what-novadesk-adds)
- [Install](#install)
  - [On your phone, as a home-screen app](#on-your-phone-as-a-home-screen-app)
- [Update to a new T3 Code release](#update-to-a-new-t3-code-release)
- [Make it yours](#make-it-yours)

## What Novadesk adds

| Feature                                                   | In short                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [Agents dashboard](#agents-dashboard)                     | Every thread in columns by state, with the thread open beside it. `Cmd+E` jumps to the next one. |
| [Focus brief](#focus-brief)                               | A short brief of the last 3 hours of work, rewritten in the background.                          |
| [Thread tabs and split view](#thread-tabs-and-split-view) | Tabs for the threads of the open group or project; two threads side by side.                     |
| [Sidebar](#sidebar)                                       | Thread groups inside project folders, an In progress marker, calmer folding.                     |
| [Voice mode](#voice-mode-in-progress) (in progress)       | Finished replies read aloud as a short summary, including on iPhone.                             |
| [Composer](#composer-and-threads)                         | Context usage, subscription limits, machine CPU and RAM, sub-thread button.                      |

The screenshots use demo projects and the free `Replay (dev)` provider.

### Agents dashboard

![The dashboard beside an open thread that waits for an answer, with the thread's group in the sidebar](./readme/fork/board-beside-thread.jpg)

- **Open it:** the **Dashboard** row at the top of the sidebar, the grid icon at the bottom, or **Open agents dashboard** in the command palette.
- **Columns:** Needs you, Working, In progress, Finished and Failed. Empty columns are hidden.
- **Cards:** each shows the thread's project and group. Chips at the top filter by project and by group; both filters are remembered.
- **Work beside the board:** click a card and the thread opens next to the columns. Drag the line between them to resize. ✕ on the thread goes back to the full board; ✕ on the board closes it.
- **Card actions on hover:** mark or unmark In progress, move to a group (new or existing), settle or delete.
- **Next (`Cmd+E`, or ⏭):** opens the next thread to work on, Needs you first, then In progress.
- **Counts:** the Dashboard row and the app badge show how many threads need you. The **Working only** button in the sidebar header lists only threads at work.

### Focus brief

- A pinned **Focus** row at the top of the sidebar, also **Open Focus** in the command palette.
- Every 15 minutes, when another thread got a message since the last run, a fresh session rewrites the brief from the threads active in the last 3 hours and those marked In progress: what to pick up next, what just finished, with links to each thread.
- Lines that start with a thread link have a **Done** box. Checking it settles the thread; unchecking reopens it.
- Runs on DeepSeek V4.1 Flash through a Command Code provider (instance id `commandcode`) when one is set up, otherwise Claude Haiku. The refresh button runs it right away.
- Ask follow-up questions in the Focus thread with the normal composer.
- The prompt is written for its author (French headings, first name). Edit `FOCUS_BRIEF_PROMPT` in [`forkFocus.logic.ts`](../apps/web/src/components/focus/forkFocus.logic.ts) to make it yours.

### Thread tabs and split view

![Two threads of the same group side by side, with the group's tabs above the left one](./readme/fork/split-view.jpg)

- Tabs under the header list the open thread's group, or its whole project when it has no group: unsettled and unsnoozed threads, oldest first.
- Clicking a group or project in the sidebar shows its threads as tabs.
- ✕ or middle-click hides a tab until you open that thread again. Right-click for **Close other tabs**.
- Hover another tab and click the columns icon (or right-click, **Open in split view**) to show it beside the current thread. Drag the divider to resize. Both threads must be on the same machine.

### Sidebar

- **Thread groups inside project folders.** Drag a thread onto a group to join it, onto its folder to leave it. **+** on a group heading starts a thread there. New groups get a random color. Thread groups are an upstream beta: turn them on in **Settings → Labs → Thread groups**.
- **One folder open at a time** (header toggle, on by default). An open folder lists all its groups, and one group is open at a time.
- **In progress marker:** an orange dot on threads you want to come back to, also shown on folded folders.
- Quiet projects and groups start folded; a green check on a folded folder means finished work you haven't read.
- Settled threads delete from the row without a confirmation dialog.
- Thread titles follow the conversation as it moves on.
- Global thread spacing setting.

### Voice mode (in progress)

Still rough: expect it not to work every time.

- Start a message with `voice`: every finished reply in that thread is read aloud as a short English summary. `normal` turns it off. The mode is per thread and per device.
- Dictated messages get a spoken summary automatically (**Settings → Voice → Read aloud**).
- Works on iPhone as a home-screen web app: any tap unlocks audio, so replies play without an extra tap.

### Composer and threads

- Context usage under the model name, measured against the auto-compact threshold when one is set.
- A card under the composer with subscription limits, the machine's name and its live CPU and RAM.
- A header button starts a sub-thread from any thread.
- Chat messages follow the prompt font size in every theme.

## Install

You need the official T3 Code desktop app and [Vite+](../docs/operations/00_development.md) (`vp`).

1. Note your app version in **About T3 Code**.
2. Clone the fork and build the frontend:

   ```sh
   git clone -b custom https://github.com/alexadark/novadesk.git
   cd novadesk
   vp i
   cd apps/web && vp build
   ```

3. In the desktop app, open **View → Use Custom Frontend…**, choose `apps/web/dist`, then **Trust and Use**.
4. To go back to the official UI: **View → Restore Bundled Frontend**.

The frontend must match the version of your desktop app and server. If this branch is on another release than your app, rebase it first (next section). Live editing and Tailscale setups are covered upstream in [custom-frontends.md](../docs/user/custom-frontends.md).

> **Only run code you trust.** A custom frontend runs with your desktop permissions: it can read your conversations and run commands on connected environments.

### On your phone, as a home-screen app

Novadesk also runs on iPhone and Android as a web app (PWA) installed on the home screen, with the dashboard and the Focus brief.

The custom frontend setting above only changes the desktop window. For a phone, the T3 Code server itself has to serve the fork's UI:

1. **Serve the build from your server.** The server serves the `client` folder next to its binary (`~/.t3code/runtime/versions/<version>/client`). Keep a copy of the original, then copy `apps/web/dist` over it. No restart needed. [`fork/server-ui.sh`](../fork/server-ui.sh) does this and `fork/server-ui.sh restore` puts the official UI back.
2. **Give it an HTTPS address.** Phones only allow the microphone (voice input) on HTTPS. With Tailscale, `tailscale serve --bg --https=8444 http://127.0.0.1:3774` gives the server a private address on your tailnet (use Serve, never Funnel).
3. **Pair the phone.** Run `t3 pair` on the server, replace the link's origin with your HTTPS address, and open it on the phone.
4. **Add it to the home screen.** iPhone: Safari → Share → **Add to Home Screen**. Android: Chrome menu → **Install app**.

A server update brings back the official UI, so copy the build again after each update (`fork/sync.sh` does it as one of its steps).

## Update to a new T3 Code release

When the desktop app updates, put the fork back on top of the matching release tag:

```sh
git remote add upstream https://github.com/pingdotgg/t3code.git  # once
git fetch upstream --tags
git checkout custom
git rebase v<version>        # the version shown in About T3 Code, e.g. v0.1.18
vp i
cd apps/web && vp build
```

- On conflicts, keep the fork's intent and adopt upstream's new APIs, then `git rebase --continue`.
- The desktop window reloads by itself when the new `index.html` lands.
- Or ask an agent in your checkout:

  ```text
  Update my T3 Code fork to match the desktop app I have installed,
  version <paste version>, following "Keep your fork up to date" in
  docs/user/custom-frontends.md. Keep my changes, and tell me about any
  conflicts you resolved before I reload.
  ```

**How the author automates it:** [`fork/sync.sh`](../fork/sync.sh) rebases onto the tag, builds, moves a Mac mini server to the same version, serves the fork UI from that server for phones and browsers, copies the build to the MacBook running the desktop app, and pushes. A LaunchAgent runs it every 30 minutes when the app version changes. Machine names and paths are specific to that setup; see [`fork/CONTEXT.md`](../fork/CONTEXT.md) before reusing it.

## Make it yours

- **Cherry-pick what you want.** Each feature is its own `feat(fork): …` commit on `custom` (`git log upstream/main..custom`).
- **Or fork and customize on your own branch**, starting from the release tag that matches your desktop app.
- Keep one small commit per change and prefer new files over edits to upstream files: rebases stay cheap.
- Stay on the stable channel; every nightly would need its own rebase.
- Appearance-only changes belong in a theme, not a fork.
- Ask an agent in T3 Code to build a feature, rebuild `apps/web`, and the window reloads.

## License

MIT, like upstream, for source code only. T3 Code's name, logos and branding are not covered; see [LICENSE](../LICENSE) and [TRADEMARK.md](../TRADEMARK.md).
