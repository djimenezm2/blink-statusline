---
name: commands
description: Every /blink command of the Blink status line. Use when the person asks how to change the status line, its style, its companion, the city or the weather, the icons or the saving of the plan limits, or sees empty boxes in it.
---

# Commands of the Blink status line

The person types these commands in Claude Code. Give them the one that does what they ask, ready to copy. A choice counts for every session of the computer, also the ones already open.

| Command | What it does |
| --- | --- |
| `/blink` | Lists the commands |
| `/blink hello` | Plays the greeting again |
| `/blink style` | Lists the styles and marks the one in use |
| `/blink style cards` | Blocks of color, with Blink as a companion |
| `/blink style original` | Rows with aligned columns |
| `/blink companion on` or `off` | Shows or hides Blink in the cards |
| `/blink weather here` | Finds the city by the internet connection, and shows its time and weather |
| `/blink weather <city>` | Shows the time and the weather of a city, such as `/blink weather Cartagena, Colombia` |
| `/blink weather off` | Hides the weather |
| `/blink icons nerd` or `simple` | Draws the clock and the weather with the icons of the Nerd Fonts or with plain symbols |
| `/blink usage on` or `off` | Saves the plan limits in files for Claude to read, or stops and removes the ones in the folder of the plugin |

- The time, the weather, the names and the companion are drawn only in the cards.
- `/blink weather here` can give the city of a VPN, and over SSH the city has to be written.
- `/blink weather <city>` looks for the name as it is written, so tell the person to look at the city it answers with. When it is another one, add the country after a comma.
- Empty boxes in the place of the icons mean that the terminal does not use a Nerd Font, and `/blink icons simple` changes them.
- Over SSH the icons of the Nerd Fonts are turned on once in the other computer, with `/blink icons nerd`.
