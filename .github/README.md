# T3 Code, Alexandra's fork

A personal fork of [T3 Code](https://github.com/pingdotgg/t3code) that adds a layer for running many agent threads in parallel: a Focus brief, an agents dashboard, voice replies, a calmer sidebar and a richer composer.

Only the **web frontend** changes. You keep the official desktop app and server, which update themselves; the fork's UI loads on top of them through T3 Code's built-in custom frontend support.

> Not affiliated with or endorsed by T3 Tools. "T3 Code" is their trademark; see [TRADEMARK.md](../TRADEMARK.md). The upstream README is [here](../README.md).

All fork work lives on the `custom` branch, one small commit per feature (`git log upstream/main..custom`). The fork's own sync scripts live in [`fork/`](../fork).

## Features

### Focus: a brief of your recent work

- Pinned **Focus** row at the top of the sidebar, also in the command palette (**Open Focus**).
- A scheduled task rewrites the brief every 15 minutes in a fresh session, and only when another thread got a message since the last one.
- It reads the threads active in the last 3 hours plus those marked In progress, and lists what you need to pick up, what just finished, with thread links.
- Each brief line starting with a thread link has a **Done** box: checking it settles the thread; unchecking reopens it.
- Runs on DeepSeek V4.1 Flash through OpenCode when available, otherwise Claude Haiku. The refresh button runs it immediately.
- Ask follow-up questions in the Focus thread with the normal composer.
- The prompt is written for its author (French section headings, first name). Edit `FOCUS_BRIEF_PROMPT` in `apps/web/src/components/focus/forkFocus.logic.ts` to make it yours.

### Agents dashboard

- **Agents** dashboard: the grid icon in the row of icons at the bottom of the sidebar, between Pull requests and Usage (Issues is removed from that row) (or **Open agents dashboard** in the command palette). It groups threads into Needs you, Working, In progress (orange dot), Finished and Failed. Cards show the thread's group as a colored tag; the chips at the top filter by group. Click to open a thread; hover a card to settle (✓) or delete it.
- **Projects | Dashboard** switch at the top of the sidebar: Dashboard shows the same threads by state in the sidebar itself, so the list stays visible beside the open thread. The count on the switch is the number of threads in Needs you; the app badge shows it too. The group filter is shared with the full dashboard and remembered.
- **Next** (the ⏭ button beside the switch, or `Cmd+E`): opens the next thread that waits for you, Needs you first, then finished runs not opened yet.
- **Working only** button in the sidebar header lists only threads at work; its badge counts them.

### Voice mode

- Start a message with `voice` to have every finished reply in that thread spoken as a short English summary, typed or dictated.
- `normal` turns it off. The mode is per thread and per device.
- Dictated messages trigger a spoken summary automatically (toggle in **Settings → Voice → Read aloud**).
- Works on iPhone as a home-screen web app: any tap unlocks audio so replies play without an extra tap.

### Sidebar

- Thread groups shown inside project folders; drag a thread onto a group to join it, onto its folder to leave it; **+** on a group heading starts a thread there. A new group gets a random color.
- Single-folder mode: opening a project folder closes the others (header toggle, on by default).
- Quiet projects and groups start folded; folded folders show a green check for unread finished work.
- **In progress** marker (orange dot) keeps threads you want to come back to, visible on folded folders too.
- Delete settled threads from the row without a confirmation dialog.
- Thread titles follow the conversation as it moves on.
- Global thread spacing setting.

### Composer and threads

- Context usage under the model name, measured against the auto-compact threshold when one is set.
- Card under the composer: subscription limits with small progress bars, machine name (local projects too), live CPU and RAM.
- Header button starts a sub-thread from any thread.
- Chat messages follow the prompt font size, for every theme.

## Use it

You need the official T3 Code desktop app and [Vite+](../docs/operations/00_development.md) (`vp`).

1. Check your version in **About T3 Code**.
2. Clone the fork and build the frontend:

   ```sh
   git clone -b custom https://github.com/alexadark/t3code.git
   cd t3code
   vp i
   cd apps/web && vp build
   ```

3. In the desktop app, open **View → Use Custom Frontend…**, browse to `apps/web/dist`, and choose **Trust and Use**.
4. To go back to the official UI: **View → Restore Bundled Frontend**.

The frontend must match the version of your desktop app and servers. If this branch is on a newer or older release than your app, rebase it first (next section).

Full upstream guide, including live editing and Tailscale: [docs/user/custom-frontends.md](../docs/user/custom-frontends.md).

> **Only run code you trust.** A custom frontend runs with your desktop permissions: it can read conversations and run commands on connected environments.

## Update to a new T3 Code release

When the desktop app updates, put the fork back on top of the matching release tag:

```sh
git remote add upstream https://github.com/pingdotgg/t3code.git  # once
git fetch upstream --tags
git checkout custom
git rebase v<version>        # e.g. v0.1.18, as shown in About T3 Code
vp i
cd apps/web && vp build
```

- On conflicts: keep the fork's intent, adopt upstream's new APIs, `git rebase --continue`.
- The desktop window reloads by itself when the new `index.html` lands.
- Or paste this into an agent thread in your checkout:

  ```text
  Update my T3 Code fork to match the desktop app I have installed,
  version <paste version>, following "Keep your fork up to date" in
  docs/user/custom-frontends.md. Keep my changes, and tell me about any
  conflicts you resolved before I reload.
  ```

### How this fork automates it

[`fork/sync.sh`](../fork/sync.sh) does the whole loop on the author's setup (a Mac mini server plus a MacBook running the desktop app): rebase onto the tag, build, move the server to the same version, serve the fork UI from the server for phones and browsers, copy the build to the MacBook, push. A LaunchAgent runs it every 30 minutes when the desktop app version changes. Details in [`fork/CONTEXT.md`](../fork/CONTEXT.md). Machine names and paths are specific to that setup; adapt them before reusing.

## Fork it and make it yours

Fork this repository (or upstream directly) and customize on your own branch.

- Start from the release tag that matches your desktop app.
- Keep one small commit per change, and prefer new files over edits to upstream files: rebases stay cheap.
- Stay on the stable channel; every nightly would need its own rebase.
- Appearance-only changes belong in a theme, not in a fork.
- Ask an agent in T3 Code to build features for you, then rebuild `apps/web` and the window reloads.
- Cherry-pick only the features you want from `custom`: each is its own `feat(fork): …` commit.

## License

MIT, like upstream, for source code only. See [LICENSE](../LICENSE) and [TRADEMARK.md](../TRADEMARK.md).
