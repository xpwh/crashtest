<h1 align="center">Crashtest</h1>

<p align="center">Tries hard to break your website, browser game or Roblox game. A skill for Claude Code.</p>

<p align="center">
  <img src="media/aufprall.gif" width="900" alt="A Crashtest report opens: the score 50 races into a wall, splinters and stays crumpled. Verdict: heavily damaged.">
</p>

<p align="center"><sub>Real report for the deliberately broken page in <a href="test/kaputt.html">test/kaputt.html</a>. The worse the project, the more crumpled the number.</sub></p>

Crashtest behaves like the worst user you will ever have. It gives your project 0 to 100 points and lists every failure with the steps to repeat it. Claude then reads your code and adds the cause and the fix.

## Install

Tell Claude Code:

```
Install Crashtest for me. Follow https://raw.githubusercontent.com/xpwh/crashtest/main/INSTALL.md
```

Or do it yourself, in a terminal such as PowerShell or bash:

```bash
git clone https://github.com/xpwh/crashtest "$HOME/.claude/skills/crashtest"
```

Start a new session and type `/crashtest`. It works in every project. Needs Node 22 and Chrome or Edge.

## What it does to websites and browser games

21 tests in several browsers at once:

- **Clicks:** every button six times in a row, then all of them 50 times in the same instant.
- **Input:** empty, huge and hostile text, in forms and in the address.
- **Failures:** no network, a server that sends errors, garbage or nothing, full storage, a lost graphics card.
- **Time:** the device sleeps for a minute or a day, or the clock runs backwards.
- **Saved games:** every stored value gets corrupted.
- **Open doors:** readable `.env` and `.git` files, secret keys in the page source.
- **Devices:** five fingers, rotation, keyboard only, Arabic locale, doubled text size.
- **Endurance:** random play with frame rate, memory leaks, many visitors at once.

`--krass` turns it up. `--zeigen` lets you watch.

## What it does to Roblox games

Through the Roblox Studio MCP server:

- **Code scan:** unprotected remotes, data loss, leaked keys, typical traces of viruses in free models.
- **Exploiter:** nonsense sent to every remote, teleporting, flying, collecting everything from afar.
- **Map:** holes, floors you fall through, blocked spawns, places nobody can reach.
- **Load:** more and more enemies until the server slows down, ten deaths in a row, four players at once.
- **Bot:** runs, jumps, uses tools and prompts on its own.

It stops first if the test could overwrite real player data.

## The report

<img src="media/funde.png" width="900" alt="Two findings from the report, each with steps to repeat it on the left and cause and fix on the right.">

One HTML file. Run it again after fixing and it shows what is gone and what is new.

## What can go wrong

- **The Roblox scripts have never run in a real Studio.** I only tested them against stand-ins. Expect some of them to need changes.
- The website part is tested on two small pages of my own, one broken and one solid, not on large projects.
- It clicks everything and submits forms. Point it at a local copy with test data, not at your real database.
- 100 points means that nothing broke in these tests, not that there are no bugs or security holes.
- Reports and instructions are in German.
- macOS and Linux are untested. Unity and Godot only work as a browser export.

Test only what is yours. Addresses that are not local need an extra switch, writing requests to them are blocked, and the load test never runs against them.

## License

Free for yourself and inside your company. Do not pass it on or sell it. This is not open source. [Full text](LICENSE)
