# Status Line for Claude Code

A status line that shows the model, the context, the plan limits, the cost, the folder and the machine, with bars that move smoothly and a small creature that says hello when a session opens.

```
🤖 Opus 5.6 high           │ ⏳ 5h ▆▆▆▆▆▆▆▆▆▆▆▆ 64%  ↻ 2h43m │ ⏱  2h10m  │ 📁 my-app · 🌿 main +2 ~5 ?1
🧠 ctx ▆▆▆▆▆▆▆▆▆▆▆▆ 36%    │ 📅 7d ▆▆▆▆▆▆▆▆▆▆▆▆ 82%  ↻ 4d15h │ 💰 $12.50 │ ram ▂ 24%  swap   0%   cpu ▄ 45%  disk ▄ 48%
```

It works on Linux, macOS and Windows. On Windows it needs [Git for Windows](https://git-scm.com/downloads/win).

## Install

In a terminal session of Claude Code:

```
/plugin install statusline --marketplace djimenezm2/claude-code-statusline
```

Or from a shell:

```
claude plugin install statusline --marketplace djimenezm2/claude-code-statusline
```

It is installed once per computer, for every project. Sessions that were already open show it after `/reload-plugins`.

It needs a version of Claude Code that runs plugins with a hooks module. It was built and tested with 2.1.355, so update Claude Code first if nothing appears.

### Ask Claude to install it

Paste this in Claude Code:

> Install the status line from https://github.com/djimenezm2/claude-code-statusline and turn on its automatic updates, following its README

Steps for Claude:

1. Run `claude plugin install statusline --marketplace djimenezm2/claude-code-statusline`.
2. If the person asked for automatic updates, add `"autoUpdate": true` to the marketplace in `~/.claude/settings.json` as shown below, keeping everything else in the file.
3. If the settings already have a `statusLine` command, tell the person that this plugin is drawn in its place, and ask before removing it.
4. Tell the person to run `/reload-plugins` in the sessions that are already open.

## Automatic updates

Claude Code leaves them off for marketplaces that are not its own. Turn them on in `/plugin`, under Marketplaces, or in `~/.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "claude-code-statusline": {
      "source": { "source": "github", "repo": "djimenezm2/claude-code-statusline" },
      "autoUpdate": true
    }
  }
}
```

Each new version is downloaded when a session starts. To update by hand:

```
claude plugin marketplace update claude-code-statusline
claude plugin update statusline@claude-code-statusline
```

## What it shows

| Figure | Meaning |
| --- | --- |
| 🤖 | The model, its effort, and `fast` when fast mode is on |
| 🧠 ctx | How much of the context is in use |
| ⏳ 5h, 📅 7d | How much of the plan limits is used and the time left until they start over, only when Claude Code sends them |
| ⏱, 💰 | How long the session has been open and what it cost |
| 📁, 🌿 | The folder and the branch, with staged `+`, modified `~` and untracked `?` files |
| ram, swap, cpu, disk | How busy the computer is, read every second, and the disk every 30 seconds |

Colors are green under 70%, yellow from 70% and red from 90%. Everything goes in two rows when it fits, and otherwise the folder takes a first row of its own. In a narrower terminal the bars get shorter and the figures move to more rows, and in a very narrow one the machine figures are left out.

`/hello` plays the greeting again with another creature, and `/hello 1` to `/hello 4` choose one. The greeting is not played when `prefersReducedMotion` is on in the settings.

## Privacy

Everything is read on your computer and nothing is sent anywhere.

Set the environment variable `CLAUDE_STATUSLINE_USAGE_DIR` to an existing folder if you want other tools to read your plan limits. The status line then writes one small JSON file per session there every 10 seconds.

## Uninstall

```
claude plugin uninstall statusline@claude-code-statusline
```

## Development

```
claude --plugin-dir .               # try it in a session
claude plugin validate .
claude plugin test .
node scripts/check-machine.mjs      # read this computer once, with Node 24
```

Changes go in a branch and a pull request, which runs the checks on Linux, macOS and Windows. Commits on `main` follow [Conventional Commits](https://www.conventionalcommits.org), and [release-please](https://github.com/googleapis/release-please) opens a pull request with the next version. That pull request only changes the version and the changelog, so it runs no checks. Merging it publishes the release, and installed copies update only when the version changes.

## License

[MIT](LICENSE)
