<p align="center">
  <img src="assets/blink.svg" width="168" alt="Blink, a small round creature with a light on its head">
</p>

# Status Line for Claude Code

A status line that shows the model, the context, the plan limits, the cost, the folder and the machine, with bars that move smoothly and Blink, a small creature that says hello when a session opens. It has two styles. Every computer starts with the cards, where Blink stays as a companion:

```
                                                                      ~/code/my-app │ main +2 ~5 ?1

────────────────────────────────────────────────────────────────────────────────────────────────────
  ▄▀▀▄   Opus 5.6 high   2h10m up   5h ▆▆▆▆▆▆▆▆▆▆▆▆ 64% ↻ 2h43m   cpu ▃▄▄▅▄▃▄▄▅▄▄▃▄▄▄ 45%  swap ▁  8%
 ▀▀▀▀▀▀  ctx ▆▆▆▆▆▆▆▆▆▆ 36%  $12.50   7d ▆▆▆▆▆▆▆▆▆▆▆▆ 82% ↻ 4d15h   ram ▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂ 24%  disk ▄ 48%
```

The original style keeps everything in rows with aligned columns:

```
                                                                      ~/code/my-app │ main +2 ~5 ?1

────────────────────────────────────────────────────────────────────────────────────────────────────
🤖 Opus 5.6 high           │ ⏳ 5h ▆▆▆▆▆▆▆▆▆▆▆▆ 64% ↻ 2h43m │ ⏱  2h10m  │ ram ▁ 24%  swap ▁ 8%
🧠 ctx ▆▆▆▆▆▆▆▆▆▆▆▆ 36%    │ 📅 7d ▆▆▆▆▆▆▆▆▆▆▆▆ 82% ↻ 4d15h │ 💰 $12.50 │ cpu ▃ 45%  disk ▃ 48%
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
4. Ask the person if they want you to watch their plan limits. If they do, follow [Let Claude watch your plan limits](#let-claude-watch-your-plan-limits).
5. Tell the person to run `/reload-plugins` in the sessions that are already open.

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
| The row over the prompt | The folder and the branch, with staged `+`, modified `~` and untracked `?` files |
| ram, swap, cpu, disk | How busy the computer is, read every second, and the disk every 30 seconds |

Colors are green under 70%, yellow from 70% and red from 90%. In the bars that lie down, a darker cell at the end is half a cell. In the original style the figures go in two rows. In a narrower terminal the bars get shorter and the figures move to more rows, and in a very narrow one the machine figures are left out.

The time left until a limit starts over is written as `<1m` in its last minute.

## Styles and commands

| Command | What it does |
| --- | --- |
| `/statusline style` | Lists the styles and marks the one in use |
| `/statusline style cards` | Blocks of color, with the last fifteen seconds of the processor and the memory, and Blink as a companion, which is the style everyone starts with |
| `/statusline style original` | Rows with aligned columns |
| `/statusline companion off` | Hides the companion of the cards, and `on` brings it back |
| `/statusline weather <city>` | Shows the time and the weather of a city, such as `/statusline weather Cartagena, Colombia`. It answers with the city it found, and `off` hides the weather |
| `/statusline icons nerd` | Draws the clock and the weather with the icons of the [Nerd Fonts](https://www.nerdfonts.com/), and `simple` with plain symbols |
| `/statusline hello` | Plays the greeting again |

A choice counts for every session of the computer, also the ones already open. Anything else after `/statusline` still goes to the command of Claude Code with that name.

The cards take four rows and the whole width of the terminal, with the name of the session and the one of the computer at the top right, such as `Payments │ office-desktop`. Below go the time and, once you choose a city, its weather in degrees Celsius. The clock and the weather have the icons of the Nerd Fonts when the computer has one of them installed, from version 3, and plain symbols when it does not. If you see empty boxes, your terminal uses another font, and `/statusline icons simple` draws the symbols. Over SSH the fonts of your computer cannot be seen from the other one, so turn the icons on there with `/statusline icons nerd`.

In a narrower terminal the names are cut first, then the charts show ten seconds, then Blink leaves and then the names. Under about 95 columns the original style is drawn.

In both styles the folder with its branch goes at the right over the prompt, and the row between them is where Claude Code writes its notices.

### Blink, the companion

Blink keeps you company in the style `cards`. It shows what the session does, and moves from one thing to the next step by step:

| While | Blink |
| --- | --- |
| Claude uses tools | Puts on a helmet, with its light as the lamp, and types on its computer |
| Claude thinks | Thinks with a graduation cap |
| Claude ends | Waves and calls you for five seconds, and then stays up for a minute |
| Claude waits for your answer in the middle of its work | Keeps calling you until you answer |
| It is quiet | Looks around, and now and then walks, plays with a ball, follows a firefly, hums or drinks coffee |
| You write | Wakes up, says something, and stays up until a minute after your last letter |
| A minute passes with nothing to do | Puts on its nightcap and sleeps |

Blink says a different short word each time. The words are only for company and do not tell what Claude is doing.

When the session changes in the middle of a move, Blink goes back from where it is.

When `prefersReducedMotion` is on in the settings, sessions open without the greeting, and Blink stays still and changes at once.

## Let Claude watch your plan limits

The status line can save your plan limits in files, so Claude reads them instead of asking you to run `/usage`. Ask Claude to set it up with this section.

With those files every session shows the newest limits any session of its account received, so a session you left open is up to date too. Sessions in different accounts never mix. After you change to an account without figures yet, the limits stay empty until its first message. A session that signs in with a token, a key or another provider shows only its own.

Steps for Claude:

1. Create the folder `~/.local/state/claude-usage` and set `CLAUDE_STATUSLINE_USAGE_DIR` to its absolute path under `env` in `~/.claude/settings.json`, keeping everything else in the file.
2. Save the rules below as a memory for all projects, and tell the person where you saved them.

Rules to save:

- The status line writes `<session>.json` in that folder every 10 seconds, one file per open session, with `five_hour_pct`, `five_hour_resets_at`, `seven_day_pct`, `seven_day_resets_at`, `model`, `session`, `account`, `organization`, `received_at` and `written_at`. The times are in seconds since 1970, and a limit the account does not have is empty.
- Read those files to know how much of the plan is used, and never ask the person to run `/usage`.
- `account` is the email the limits belong to and `received_at` is when they arrived. For each `account` and `organization` use the file with the newest `received_at` whose reset is still ahead, also when its percentage is lower. `written_at` only tells that the session is open.
- A file with an empty `account` has limits from an unknown account, so use it only when no other file has them.
- The figures belong to the account, so other sessions move them too. When one goes down, look at which session and model wrote it before explaining it.
- Read them before and after launching agents or long work, and tell the person the change.
- When the person allows work up to a percentage, it is the figure the limit reaches and not that many points more. At that figure start nothing new and let what is running finish.

## Privacy

The status line reads everything on your computer and sends nothing anywhere, except when you choose a city for the weather. Then it asks [Open-Meteo](https://open-meteo.com/) for that city, or for similar names when it finds none, and for the weather of its coordinates every half hour while a session is open, once for the whole computer. Open-Meteo receives the city, the coordinates and the internet address of the computer. It is free for non-commercial use, under [its terms](https://open-meteo.com/en/terms), and `/statusline weather off` stops it.

Weather data by [Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The temperature is rounded.

The name of the session is read from the files Claude Code keeps about the open sessions in `~/.claude/sessions`. A session without a name there shows only the name of the computer.

The plan limits are saved in files on your computer only when `CLAUDE_STATUSLINE_USAGE_DIR` is set, as described above. Only then the email and the organization of your account are read from `.claude.json`, the file where Claude Code keeps your sign-in, and written in those files to tell your accounts apart. The status line does not show them or send them anywhere, but what Claude reads from those files becomes part of its conversation. The status line also checks whether the variables that sign in with a token, a key or another provider are set, and does not keep or show their values.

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

Changes go in a branch and a pull request, which runs the checks on Linux, macOS and Windows. Commits on `main` follow [Conventional Commits](https://www.conventionalcommits.org), and [release-please](https://github.com/googleapis/release-please) opens a pull request with the next version. GitHub holds its checks until someone presses "Approve and run" there. Merging it publishes the release, and installed copies update only when the version changes.

## License

[MIT](LICENSE)
