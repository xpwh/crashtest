<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="media/logo.svg">
    <img src="media/logo-splash.svg" width="240" alt="Crashtest logo: a drop of blood falls, splashes and runs down.">
  </picture>
</p>

<h1 align="center">Crashtest</h1>

<p align="center">Tries hard to break your website, browser game or Roblox game. A skill for Claude Code.</p>

<p align="center"><img src="media/beta.svg" width="104" alt="Beta"></p>

> [!CAUTION]
> **This is a beta.** Expect bugs, wrong findings and missed ones. The Roblox part has never run in a real Studio. Read [what can go wrong](#what-can-go-wrong) before you point it at anything you care about.

Crashtest behaves like the worst user you will ever have. It gives your project 0 to 100 points and lists every failure with the steps to repeat it. Claude then reads your code and adds the cause and the fix.

## Install

**Tell Claude Code:**

```
Install Crashtest for me. Follow https://raw.githubusercontent.com/xpwh/crashtest/main/INSTALL.md
```

**Or do it yourself,** in a terminal such as PowerShell or bash:

```bash
git clone https://github.com/xpwh/crashtest "$HOME/.claude/skills/crashtest"
```

**Optional, for Windows:** if you prefer clicking, download [Crashtest-Setup.exe](https://github.com/xpwh/crashtest/releases/download/v0.1.0-beta/Crashtest-Setup.exe) and click Install. You do not need it, it does the same as the ways above. It downloads this repository into `~/.claude/skills/crashtest` and does one short test run. It is not signed, so Windows may warn you about an unknown publisher. The source is in [installer/](installer/Setup.cs).

Start a new session and type `/crashtest`. It works in every project. Needs Node 22 and a browser.

## What it does to websites and browser games

32 tests in several browsers at once:

- **Clicks:** every button six times in a row, also inside iframes and shadow DOM, then all of them 50 times in the same instant.
- **Input:** empty, huge and hostile text, in forms and in the address.
- **Files:** empty, broken, oddly named and 20 MB uploads.
- **Failures:** no network, a slow one that breaks off while loading, a server that sends errors, garbage or nothing, full storage, a lost graphics card.
- **Time:** the device sleeps for a minute or a day, or the clock runs backwards. New Year, 29 February, both clock changes and odd time zones happen while the page is open.
- **Your own rules:** write `Münzen nie unter 0` (coins never below 0) into `crashtest-regeln.txt`, and random play checks it after every action.
- **Visitors who say no:** an ad blocker, and a user who refuses camera, microphone, location and clipboard.
- **Updates:** the server gets a new version while the old one is still open.
- **Saved games:** corrupted values in localStorage, cookies and IndexedDB, and a second tab that changes or deletes them.
- **Open doors:** readable `.env` and `.git` files, secret keys in the page source.
- **Hardware:** a controller unplugged mid-game, no sound output, a window dragged through 15 sizes.
- **Devices:** five fingers, rotation, keyboard only, Arabic locale, doubled text size.
- **Endurance:** random play with frame rate, memory leaks, many visitors at once.

Every serious finding is triggered a second time. If it does not come back, the report marks it as unsure.

`--schnell` runs only the 12 most important tests, plus your own rules. That took 26 seconds on my small solid page and about a minute on the broken one, because of the second check. `--krass` turns it up. `--zeigen` lets you watch.

### Browsers

`--browser brave` picks the browser, a path works too. Without it, Crashtest takes Chrome, then any other Chromium browser, then Firefox and its relatives.

| Browser | State |
|---|---|
| Chrome | Tested |
| Edge, Brave, Opera, Opera GX, Vivaldi, Yandex, Chromium | Same engine and same remote control as Chrome, but untested |
| Firefox, Mullvad, Zen, LibreWolf, Waterfox, Floorp | Experimental. A first try with Mullvad hung, the fix for that is untested. No memory leak test, no slow device test |
| Zephium, DuckDuckGo | Cannot be remote controlled. A Chromium browser stands in, without their own blockers |
| Safari | Not supported |

## What it does to Roblox games

Through the Roblox Studio MCP server:

- **Code scan:** unprotected remotes, data loss, leaked keys, typical traces of viruses in free models.
- **Exploiter:** nonsense sent to every remote, teleporting, flying, collecting everything from afar.
- **Map:** holes, floors you fall through, blocked spawns, places nobody can reach.
- **Load:** more and more enemies until the server slows down, ten deaths in a row, four players at once, server freezes of up to two seconds.
- **Endurance:** eight respawn rounds in search of leaks, hectic tool switching, falls into the void.
- **Text:** translations that are 40% longer and huge numbers in every visible label.
- **Data store outage:** every load and save fails. Does the player still get in, and is the progress safe?
- **Leaving at the wrong moment:** while loading, dying, sitting, holding a tool, or in the middle of a purchase or trade that you name.
- **Joining late:** does the second player get everything the first one has?
- **Seats, sizes, distance:** every seat, tiny and huge avatars on every spawn, jumps across the whole map.
- **Earthquake:** everything that is not anchored gets a push.
- **Missing files:** images, sounds, meshes and animations that are deleted or not shared.
- **Bot:** runs, jumps, uses tools and prompts on its own.

With the owner's explicit yes (see the [guide](roblox/ANLEITUNG.md)), harder tests in `roblox/hart/`: flooding every remote like an exploiter to see whether the server validates, dropping parts of the map, part floods, a 20 second server stall, a memory climb, mass death, gravity flips, and a full eight-player server with churn. Each one is locked until the owner confirms it in chat.

It stops first if the test could overwrite real player data.

## The report

<img src="media/funde.png" width="900" alt="Two findings from the report, each with steps to repeat it on the left and cause and fix on the right.">

The score is written in blood: the worse the project, the more of it. At 100 points there is none. The picture shows the real report for the deliberately broken page in [test/kaputt.html](test/kaputt.html).

One HTML file. Run it again after fixing and it shows what is gone and what is new.

## What can go wrong

- **The Roblox scripts have never run in a real Studio.** Most were only tested against stand-ins. The 21 newest (tests 14 to 26 and the eight in `roblox/hart/`) have never run at all, I only checked their structure and looked up the functions they use. Expect some of them to need changes.
- The website part is tested on two small pages of my own, one broken and one solid, not on large projects.
- Without `--schreiben`, Crashtest blocks form posts, WebSocket messages and other writes to foreign servers, and closes new tabs. This is tested in Chrome only, not in Firefox and its relatives.
- Your own rules read the visible text or global variables. Coins drawn on a canvas and kept in a module stay invisible to them, and the report then says so.
- Slow data stores cannot be simulated in Roblox, only failing ones.
- Buttons inside iframes from another site are not clicked on purpose.
- An unsure finding still costs full points until you or Claude confirm or delete it.
- The second check runs right after the first, on the same computer. A finding that comes back is repeatable, but can still be a false alarm.
- The score only counts tests that ran. A run with a single test can still look good.
- It clicks everything and submits forms. Point it at a local copy with test data, not at your real database.
- 100 points means that nothing broke in these tests, not that there are no bugs or security holes.
- Reports and instructions are in German.
- macOS and Linux are untested, and the installer is for Windows only. Unity and Godot only work as a browser export.

Test only what is yours. Addresses that are not local need an extra switch, writing requests to them are blocked, and the load test never runs against them.

## License

Free for yourself and inside your company. Do not pass it on or sell it. This is not open source. [Full text](LICENSE)
