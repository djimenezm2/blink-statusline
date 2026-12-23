---
name: usage
description: How much of the Claude plan limits is used, for five hours and for the week, read from files on this computer. Use when the person asks how much of the plan is used or left, before and after launching several agents or long work, and when work has to stop at a percentage, and never ask the person to run /usage.
---

# Plan limits

The Blink status line saves the plan limits of every open session. The folder is the one in the variable `CLAUDE_STATUSLINE_USAGE_DIR` when it is set, and `${CLAUDE_PLUGIN_DATA}/usage` when it is not.

Each session writes `<session>.json` there every 10 seconds, with `five_hour_pct`, `five_hour_resets_at`, `seven_day_pct`, `seven_day_resets_at`, `model`, `session`, `account`, `organization`, `received_at` and `written_at`. The times are in seconds since 1970, and a limit the account does not have is empty.

## Read them

1. Group the files by `account` and `organization`. `account` is the email the limits belong to, and the file of this session, `${CLAUDE_SESSION_ID}.json`, tells which account it uses.
2. In each group use the file with the newest `received_at` whose reset is still ahead, also when its percentage is lower. `written_at` only tells that the session is open.
3. When no file has a `written_at` of the last minute, the saving is off and the figures are old, so do not give them as current.
4. Use a file with an empty `account` only when no other file has limits, because nobody knows whose they are.

When the saving is off, the person turns it on with `/blink usage on`.

## Use them

- The figures belong to the account, so other sessions move them too. When one goes down, look at which session and model wrote it before explaining it.
- After launching agents or long work, tell the person how much the figure changed.
- When the person allows work up to a percentage, it is the figure the limit reaches and not that many points more. At that figure start nothing new and let what is running finish.
- Tell the person the percentages and when they start over. Do not write the email of an account anywhere they did not ask for.
