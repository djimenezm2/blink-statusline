<p align="center">
  <img src="assets/blink.svg" width="168" alt="Blink, a small round creature with a light on its head">
</p>

# Blink Status Line

A status line for Claude Code that shows the model, the context, the plan limits, the cost, the folder and the machine, with bars that move smoothly and Blink, a small creature that says hello when a session opens. It has two styles. Every computer starts with the cards, where Blink stays as a companion:

```
  ▄▀▀▄   Opus 5.6 high     2h10m UP   5h ██████▍░░░ 64%  7d ████████▎░ 82%    CPU ▃▄▄▅▄▃▄▄▅▄▄▃▄▄▄ 45%  SWP ▁  8%
 ▀▀▀▀▀▀  CTX ███▋░░░░░░ 36%  $12.50       ↻ 2h43m            ↻ 4d15h          RAM ▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂ 24%  DSK ▄ 48%
```

At the right of the cards go the session with the computer, the time with the weather and the city, and the folder with its branch:

```
    Payments │ office-desktop
 ◷ 14:32 · ☼ 19° · Lima, Peru

~/code/my-app │ main +2 ~5 ?1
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
/plugin install blink-statusline --marketplace djimenezm2/blink-statusline
```

Or from a shell:

```
claude plugin install blink-statusline --marketplace djimenezm2/blink-statusline
```

It is installed once per computer, for every project. Sessions that were already open show it after `/reload-plugins`.

It needs a version of Claude Code that runs plugins with a hooks module. It was built and tested with 2.1.355, so update Claude Code first if nothing appears.

### Ask Claude to install it

Paste this in Claude Code:

> Install the status line from https://github.com/djimenezm2/blink-statusline and turn on its automatic updates, following its README

Steps for Claude:

1. Run `claude plugin install blink-statusline --marketplace djimenezm2/blink-statusline`.
2. If the person asked for automatic updates, add `"autoUpdate": true` to the marketplace in `~/.claude/settings.json` as shown below, keeping everything else in the file.
3. If the settings already have a `statusLine` command, tell the person that this plugin is drawn in its place, and ask before removing it.
4. Tell the person to run `/reload-plugins` in the sessions that are already open.

## If you had it with its old name

It was called `statusline`. It changes to its new name when it updates, and keeps your choices. To update by hand, run `claude plugin marketplace update claude-code-statusline` and open a session. The first session after the update opens without the status line, which appears with `/reload-plugins`. The **Update now** of `/plugin` answers `Plugin "statusline" not found` that one time, and the update is done with `/reload-plugins` after it. The commands that began with `/statusline` now begin with `/blink`.

## Automatic updates

Claude Code leaves them off for marketplaces that are not its own. Turn them on in `/plugin`, under Marketplaces, or in `~/.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "claude-code-statusline": {
      "source": { "source": "github", "repo": "djimenezm2/blink-statusline" },
      "autoUpdate": true
    }
  }
}
```

Each new version is downloaded when a session starts. To update by hand:

```
claude plugin marketplace update claude-code-statusline
claude plugin update blink-statusline@claude-code-statusline
```

## What it shows

| Figure | Meaning |
| --- | --- |
| 🤖 | The model, its effort, and `fast` when fast mode is on |
| 🧠 ctx, or CTX in the cards | How much of the context is in use |
| ⏳ 5h, 📅 7d | How much of the plan limits is used and the time left until they start over, only when Claude Code sends them |
| ⏱, 💰 | How long the session has been open and what it cost |
| The last row beside the cards, or the one over the prompt | The folder and the branch, with staged `+`, modified `~` and untracked `?` files |
| ram, swap, cpu, disk, or RAM, SWP, CPU, DSK in the cards | How busy the computer is, read every second, and the disk every 30 seconds |

Colors are green under 70%, yellow from 70% and red from 90%. Each color goes from a light tone to a full one as the next color gets nearer. In the cards, the bars that lie down fill up little by little in one tone, and every number has the color of its bar, or gray while nothing of it is in use. In the original style the figures go in two rows, and the last cell of those bars is lighter while it fills up and gives its color to the number. Only 100% fills a whole lying bar. In a narrower terminal the bars get shorter and the figures move to more rows, and in a very narrow one the machine figures are left out.

The time left until a limit starts over is written as `<1m` in its last minute.

## Styles and commands

| Command | What it does |
| --- | --- |
| `/blink style` | Lists the styles and marks the one in use |
| `/blink style cards` | Blocks of color, with the last fifteen seconds of the processor and the memory, and Blink as a companion, which is the style everyone starts with |
| `/blink style original` | Rows with aligned columns |
| `/blink companion off` | Hides the companion of the cards, and `on` brings it back |
| `/blink weather here` | Finds your city by your internet connection, and shows its time and weather. With a VPN it can be the city of the VPN, and over SSH the city is written by hand |
| `/blink weather <city>` | Shows the time and the weather of a city, such as `/blink weather Cartagena, Colombia`. It answers with the city it found, and `off` hides the weather |
| `/blink icons nerd` | Draws the clock and the weather with the icons of the [Nerd Fonts](https://www.nerdfonts.com/), and `simple` with plain symbols |
| `/blink usage off` | Stops saving the plan limits in files and removes the ones in the folder of the plugin, and `on` saves them again |
| `/blink hello` | Plays the greeting again |

A choice counts for every session of the computer, also the ones already open. `/blink` alone lists the commands, and Claude knows them too, so you can ask how to change something.

The cards take four rows and the whole width of the terminal, with the name of the session and the one of the computer at the top right, such as `Payments │ office-desktop`. Below goes the time and, once you choose a city, its weather in degrees Celsius and its name. The clock and the weather have the icons of the Nerd Fonts when the computer has one of them installed, from version 3, and plain symbols when it does not. If you see empty boxes, your terminal uses another font, and `/blink icons simple` draws the symbols. Over SSH the fonts of your computer cannot be seen from the other one, so turn the icons on there with `/blink icons nerd`.

In a narrower terminal the names are cut first, then the charts show ten seconds, then Blink leaves and then the names. Under about 105 columns the original style is drawn.

In the cards, the folder with its branch goes at the right in their last row, and is cut where it is long. In the original style, and where the window is too narrow for it, it goes at the right over the prompt, and the row between them is where Claude Code writes its notices.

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

The status line saves your plan limits in files on your computer, and Claude reads them with a skill, so you can ask how much of the week is left without running `/usage`. There is nothing to set up.

With those files every session shows the newest limits any session of its account received, so a session you left open is up to date too. Sessions in different accounts never mix. After you change to an account without figures yet, the limits stay empty until its first message. A session that signs in with a token, a key or another provider shows only its own.

- Claude opens the skill when it needs the figures. To have it look at them always at some moment, such as before launching agents, ask Claude to keep that as a memory.
- Files that nobody wrote for 15 days are removed, and `/blink usage off` stops the saving and removes them all. After you turn it on again, the limits show from the next message.
- To keep the files in a folder of yours, set `CLAUDE_STATUSLINE_USAGE_DIR` to its absolute path under `env` in `~/.claude/settings.json`. Nothing is removed from that folder.

## Privacy

The status line reads everything on your computer and sends nothing anywhere, except when you choose a city for the weather. With `/blink weather here` it asks [GeoJS](https://www.geojs.io/) once where your internet address is, and only when you write it. With a city you write it asks [Open-Meteo](https://open-meteo.com/) for it, or for similar names when it finds none. Then it asks Open-Meteo for the weather of its coordinates every half hour while a session is open, once for the whole computer. Open-Meteo receives the city, the coordinates and the internet address of the computer. It is free for non-commercial use, under [its terms](https://open-meteo.com/en/terms), and `/blink weather off` stops it.

Weather data by [Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The temperature is rounded.

The name of the session is read from the files Claude Code keeps about the open sessions in `~/.claude/sessions`. A session without a name there shows only the name of the computer.

The plan limits are saved in files on your computer, until you turn it off with `/blink usage off`. To tell your accounts apart, those files have the email and the organization of your account, read from `.claude.json`, the file where Claude Code keeps your sign-in. The status line does not show them or send them anywhere, but what Claude reads from those files becomes part of its conversation. The status line also checks whether the variables that sign in with a token, a key or another provider are set, and does not keep or show their values.

## Uninstall

```
claude plugin uninstall blink-statusline@claude-code-statusline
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
