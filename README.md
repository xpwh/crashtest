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

Crashtest is the worst visitor your project will ever get, on purpose. It clicks like mad, types garbage, cuts the internet, breaks saved data and shakes everything loose. Then it scores your project from 0 to 100 and lists every problem it caused, each with the exact steps to see it again. Claude reads your code and writes down the cause and the fix.

The point: find the bugs yourself, before a real user runs into them.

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

32 tests, run in a few browsers at the same time:

- **Clicks:** presses every button far too fast, over and over, even buttons buried inside other pages on the page. Does something get bought or sent twice?
- **Typing:** puts empty, giant and nasty text into every field and into the web address.
- **Uploads:** hands over empty, broken, huge and weirdly named files.
- **Things break:** no internet, a slow line that drops mid-load, a server that answers with errors, junk or nothing, a full phone, a dead graphics chip.
- **Clock games:** the device sleeps for a minute or a day, the clock runs backwards, and it jumps to New Year, 29 February, the daylight-saving switch and far-off time zones while the page is open.
- **Your own rules:** you write a line like `Münzen nie unter 0` (coins never below zero) into a file, and Crashtest checks it after every action.
- **Visitors who say no:** an ad blocker is on, and the user refuses the camera, microphone, location and clipboard.
- **Updates:** a new version goes live while someone still has the old page open.
- **Saved data:** it wrecks what the page saved in the browser, and lets a second tab change or wipe it.
- **Open doors:** secret files or passwords left in the page that any visitor could read.
- **Hardware:** a controller unplugged mid-game, no speakers, a window yanked through 15 sizes.
- **Phones:** five fingers at once, turning the phone sideways, keyboard only, another language, huge text.
- **The long haul:** random mashing while watching the frame rate, memory that keeps growing, many visitors at the same time.

Every serious problem is triggered a second time. If it does not happen again, the report marks it unsure, so you do not chase a fluke.

`--schnell` runs only the 12 most important tests for a quick check after a small change (about 26 seconds on my small solid page). `--krass` tries harder. `--zeigen` lets you watch it work.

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

This needs Roblox Studio open with the Studio MCP server on. It reads your scripts and plays your game like a cheater would:

- **Reads the code:** remotes the server trusts without checking, places where saves get lost, secret keys left in sight, the usual signs of viruses in free models.
- **Cheats:** sends every remote junk, tries to teleport, fly and grab things from across the map, to see what the server lets through.
- **The map:** holes, floors you fall through, spawns that are blocked, corners nobody can reach.
- **Load:** more and more enemies until the server slows, ten deaths in a row, four players at once, short server freezes.
- **Over time:** eight respawns looking for leaks, fast tool switching, falls into the void.
- **Text:** words 40% longer (as other languages are) and huge numbers, to see what no longer fits.
- **Save server down:** every load and save fails. Does the player still get in, and does the progress survive?
- **Leaving at the wrong moment:** quitting while loading, dying, sitting, holding a tool, or mid-purchase.
- **Joining late:** does the second player get everything the first one has?
- **Seats, sizes, distance:** every seat, tiny and huge avatars on every spawn, jumps across the whole map.
- **Missing files:** images, sounds and meshes that were deleted or never shared.
- **A bot** that runs, jumps and uses things on its own.

There are harder tests in `roblox/hart/` too: flooding every remote like a real cheater to see if the server holds, tearing down the map, an earthquake, a 20-second server stall, a memory climb, mass death, flipped gravity, and a packed eight-player server. These can crash the server or Studio, so each one stays locked until you, the owner, say yes to it in chat.

Crashtest stops before it starts if a test could overwrite the save data of real players.

## The report

<img src="media/funde.png" width="900" alt="The report wall: every test that broke something has its own blood splat with the number of problems in it.">

You get one HTML file. A big score from 0 to 100, painted in blood: the more broken, the more blood, and none left at 100. Below that is a wall where every test that broke something leaves its own splat, the bigger the worse. Click one to see its problems in plain words, with the steps to see them yourself and the cause and fix Claude found. One button copies everything as a task for Claude, and it shows how many points each repair wins back. Fix things, run it again, and it shows what you cleared and what is new. The picture above is the real report for a page I broke on purpose, [test/kaputt.html](test/kaputt.html).

## What can go wrong

- **The Roblox scripts have never run in a real Studio.** Most were only tried against stand-ins; the 21 newest (tests 14 to 26 and the eight in `roblox/hart/`) not even that. Expect some to need changes.
- The website part was tested on two small pages of mine, one broken and one solid, not on big projects.
- Browsers other than Chrome are barely tested; Firefox and its cousins are experimental. Crashtest blocks writes to outside servers and shuts new tabs, but that guard is only proven in Chrome.
- A few corners are left alone on purpose: buttons inside another site's frame, and slow (as opposed to failing) Roblox save servers.
- Your own rules only see text and values the page shows openly. Coins painted on a canvas stay hidden from them, and the report says so.
- **A score is not a clean bill of health.** 100 only means nothing broke in these tests, not that your project is bug-free or safe. The score counts only the tests that ran, so a short run can look good for the wrong reason.
- An "unsure" problem still costs full points until you or Claude confirms or drops it. The second check runs on the same computer right after, so a repeat is likely real but not certain.
- It really clicks everything and sends forms. Point it at a copy with test data, never at your live database.
- Reports and the Roblox guide are in German. macOS and Linux are untested; the installer is Windows only. Unity and Godot work only as a browser export.

Only test what is yours. A page that is not on your own computer needs an extra switch, writes to it are blocked, and the load test never runs against it.

## License

Free for yourself and inside your company. Do not pass it on or sell it. This is not open source. [Full text](LICENSE)
