# Installing Crashtest: steps for an AI agent

You are reading this because someone asked you to install Crashtest for them. It is a skill for Claude Code: a folder with instructions and scripts. It has no hooks, no background process and no packages to download.

Install it globally, for this user and every project, never only for the current project. Run only the commands below.

## 1. Check what is there

```bash
node --version
git --version
```

- Node must be 22 or newer. If Node or Git is missing or too old, say so and ask before you install or update it.
- Look at `~/.claude/skills/crashtest`. If it exists and `git -C "$HOME/.claude/skills/crashtest" remote get-url origin` names `xpwh/crashtest`, go to "Update". If it exists and is something else, stop and ask. Never overwrite or delete it.
- Website tests need a browser. Chrome is tested, other Chromium browsers should work, Firefox and its relatives are experimental. `CHROME=<path>` or `--browser <name or path>` picks one.
- On Windows, `Crashtest-Setup.exe` from the releases page does the same for people who do not want a terminal. A folder that contains `.crashtest-setup` came from it: update by running it again, not with Git.

## 2. Install

The same command works in PowerShell and bash:

```bash
git clone https://github.com/xpwh/crashtest "$HOME/.claude/skills/crashtest"
```

If the user keeps Claude Code's settings elsewhere through `CLAUDE_CONFIG_DIR`, use `skills/crashtest` in that folder.

## 3. Check it

Run this in a temporary folder, because it writes a report into the current one:

```bash
node "$HOME/.claude/skills/crashtest/scripts/web.mjs" "$HOME/.claude/skills/crashtest/test/heil.html" --nur laden
```

It must end with `0 Funde`. Anything else: show the user the message, do not claim that it works.

## 4. Tell the user

- What was installed, where, and what you could not check.
- The skill appears in new sessions, in every project. They type `/crashtest` or ask for a stress test.
- It clicks everything and submits forms, so it belongs on a local copy with test data.
- Crashtest is a beta. Reports are in German. The Roblox scripts have not been tested in a real Studio yet.
- For Roblox, Studio must be open with a place, and its MCP server connected to Claude Code. `claude mcp list` shows whether it is. Do not set it up without asking.
- Crashtest may be used and changed for oneself and inside a company, but not passed on. See [LICENSE](LICENSE).

## Using it

Read [SKILL.md](SKILL.md) and follow it. For Roblox also read [roblox/ANLEITUNG.md](roblox/ANLEITUNG.md). Do not test a site that does not belong to the user.

## Update

```bash
git -C "$HOME/.claude/skills/crashtest" pull --ff-only
```

If that fails because the user changed files, show them the changes and ask. Do not reset.

## Remove

Ask first, then delete the folder `~/.claude/skills/crashtest`. If it is a link, remove only the link. Nothing else was installed.
