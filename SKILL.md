---
name: crashtest
description: Stresstest für Websites, Browserspiele und Roblox-Spiele. Versucht das Projekt mit Klickgewitter, bösen Eingaben, Zufallsbedienung, Netz- und Serverausfall, Zeitsprüngen, kaputten Spielständen, Gegnerhorden und gefälschten Remote-Aufrufen kaputtzukriegen, vergibt 0 bis 100 Punkte und liefert einen HTML-Bericht mit Ursache und Lösung je Fehler. Nutzen bei "crashtest", "stresstest", "teste mein Spiel", "mach es kaputt", "finde Bugs in meiner Website", "stress test my game", "try to break this".
---

# Crashtest

Du bist der schlimmste Nutzer, den das Projekt je bekommt, und du willst es kaputtkriegen. Jeden Fehler findest du, belegst ihn mit den Schritten zum Nachstellen und erklärst in klaren Worten, wie man ihn behebt. Den Projektcode änderst du erst, wenn der Nutzer es will.

`SKILL` steht unten für den Ordner dieser Datei.

## 1. Ziel klären

- Website oder Browserspiel: Abschnitt 2. Roblox: [roblox/ANLEITUNG.md](roblox/ANLEITUNG.md), danach Abschnitt 3.
- Andere Spiele (Unity, Godot, Unreal) kann dieser Skill nur als Browser-Export testen. Sag das, statt so zu tun.
- Teste nur, was dem Nutzer gehört. Bei einer Adresse, die nicht lokal ist, fragst du, ob sie ihm gehört, und bevorzugst eine lokale Kopie.
- Lies vor dem Start die Konfiguration (`.env`, Datenbank-Adresse). Hängt der lokale Server an einer echten Datenbank, an echten Zahlungen oder am Mailversand, halte an und frage: Der Test schickt viele Formulare ab.

## 2. Website oder Browserspiel testen

Starte den Entwicklungsserver des Projekts, falls keiner läuft, dann:

```
node "SKILL/scripts/web.mjs" <URL oder HTML-Datei> [Optionen]
```

| Option | Wirkung |
|---|---|
| `--zeigen` | Sichtbarer Browser, jeder Treffer wird markiert. Nimm sie, wenn der Nutzer zusehen will oder das Spiel WebGL nutzt. |
| `--schnell` | Nur die 12 wichtigsten Tests, dazu `regeln`, falls es eine Regeldatei gibt. Nimm sie nach kleinen Änderungen. Sie ersetzt keinen vollen Lauf: Sag dem Nutzer, dass der Rest offen blieb. |
| `--krass` | Härteste Stufe: Zufallsaffe 60 Sekunden mit drei Zufallsfolgen, bis 150 Unterseiten, 2000 Aufrufe mit 100 gleichzeitig. |
| `--nur klicks,formulare` | Nur diese Tests, Namen siehe unten |
| `--sekunden 120` | Dauer des Zufallsaffen, Standard 15. Für Spiele 60 oder mehr. |
| `--seed 7` | Andere Zufallsfolge. Gleiche Zahl, gleiche Eingaben. |
| `--start "<js>"` | Läuft nach jedem Laden, etwa um den Startknopf zu drücken oder sich mit einem Testkonto anzumelden. |
| `--eigene-seite` | Erlaubt eine nicht lokale Adresse. Nur nach Bestätigung durch den Nutzer. |
| `--regeln <datei>` | Spielregeln, die nie brechen dürfen, siehe unten. Ohne Angabe gilt `crashtest-regeln.txt` im aktuellen Ordner. |
| `--browser brave` | Browser nach Name oder Pfad, sonst Chrome oder der erste gefundene. Frag nicht danach, aber nimm den, den der Nutzer nennt. Firefox und Verwandte (Mullvad, Zen) sind experimentell. Zephium und DuckDuckGo lassen sich nicht fernsteuern, dort springt ein Chromium-Browser ein: Sag das dem Nutzer. |
| `--schreiben` | Lässt Schreibanfragen an fremde oder nicht lokale Server durch. Nur wenn der Nutzer sagt, dass es ein Testsystem ist. |

Ohne `--schreiben` werden solche Anfragen blockiert. Das gilt auch für WebSockets, Worker und Formulare. Neue Tabs werden sofort geschlossen. Bei Firefox und Verwandten ist diese Sperre ungeprüft. Fehler, die nur daher kommen, zeigen das Verhalten bei Serverausfall. Der Lasttest läuft nur gegen lokale Server.

Mehrere Browser arbeiten gleichzeitig, Messungen laufen danach allein. Die 32 Tests:

| Name | Was passiert |
|---|---|
| `laden` `breiten` `seiten` | Laden, vier Bildschirmbreiten, alle verlinkten Unterseiten |
| `klicks` `sturm` | Jeder Knopf sechsmal schnell, auch in Rahmen und Shadow DOM, alle Auswahlfelder, dann alles 50-mal im selben Moment |
| `formulare` `adressen` | Leere, riesige und bösartige Eingaben, in Feldern und in der Adresse |
| `tueren` | Offene `.env`, `.git`, Datenbankabzüge und Schlüssel im Quelltext |
| `offline` `server` | Netz weg, Server liefert Fehler, Müll, nichts oder antwortet nie |
| `spielstand` `voll` | Beschädigte Werte in localStorage, Cookies und IndexedDB, voller oder verbotener Browserspeicher |
| `tabs` `dateien` | Ein zweiter Tab ändert oder löscht den Spielstand, leere, kaputte und riesige Dateien beim Hochladen |
| `langsam` | 50 KB/s, Klicks vor dem Laden, Abbruch mitten im Laden |
| `controller` `ton` `fenster` | Controller mitten im Spiel abziehen, Gerät ohne Tonausgang, Fenster auf 15 Größen zerren |
| `werbeblocker` `rechte` | Werbung, Statistik und fremde Schriften sind gesperrt. Kamera, Mikrofon, Standort, Zwischenablage und Mitteilungen werden abgelehnt |
| `kalender` | Silvester, 29. Februar, beide Zeitumstellungen, Monatsende und zwei Zeitzonen, in denen schon morgen oder noch gestern ist |
| `update` | Der Server hat eine neue Version, während die alte noch offen ist |
| `regeln` | Zufallsbedienung, nach jeder Aktion werden die eigenen Regeln geprüft |
| `sprung` `zurueck` | Eine Minute, einen Tag und rückwärts durch die Zeit, Neuladen mitten im Laden |
| `finger` `tastatur` `fremd` | Fünf Finger und Drehen, nur Tastatur, arabisches Gerät und doppelte Schrift |
| `grafik` | WebGL-Kontext wird weggenommen |
| `affe` `speicher` `last` | Zufallsbedienung mit Bildrate, Speicherleck, viele Besucher |

Danach sieht der Tester den sichtbaren Text nach `undefined`, `NaN` und `[object Object]` durch.

Danach löst das Skript jeden schweren Fund ein zweites Mal aus, mit weniger Browsern gleichzeitig. `wiederholt: true` heißt, er kam wieder. Bei `wiederholt: false` war es vielleicht Zufall oder Überlast, der Fund steht dann auf `"sicher": false`.

### Eigene Regeln

Das Skript kennt die Spielregeln nur, wenn sie jemand aufschreibt. Bei einem Spiel, Shop oder allem mit Punkten und Beständen: Lies den Code, schreibe die Regeln in `crashtest-regeln.txt` im Projektordner und zeige sie dem Nutzer. Eine Regel je Zeile, `#` leitet einen Kommentar ein:

```
Münzen nie unter 0
Leben nie über 3
Unbekannter Fehler nie sichtbar
Inventar höchstens 20 = spiel.inventar.length <= 20
```

Die ersten Formen lesen die sichtbare Seite. Die Zahl muss direkt neben dem Wort stehen, wie bei „Münzen: 12“ oder „12 Münzen“. Hinter ` = ` steht JavaScript, das immer wahr sein muss. Es sieht nur globale Variablen, nichts aus Modulen. Eine Regel, deren Wert nie zu sehen war, macht den Test `offen`. Drückt das Spiel erst nach einem Startknopf los, brauchst du `--start`.

Regeln ersetzen das Spielen nicht. Spiele deshalb die Kernabläufe selbst durch, mit dem Browser-Werkzeug, das dir zur Verfügung steht:

- Pause, Neustart und Tod im falschen Moment, zwei Aktionen im selben Augenblick
- Grenzwerte: null Leben, volles Inventar, höchster Level, negativer Kontostand
- Zurück-Taste und Neuladen mitten im Ablauf

## 3. Funde prüfen und lösen

Das Skript schreibt `crashtest-bericht/lauf-N/ergebnis.json`. Ein Fund ohne Ursache ist nur ein Symptom. Für jeden:

1. Stelle ihn nach, außer `wiederholt` ist `true`. Bei `"sicher": false` entscheidest du: bestätigt, dann auf `true` setzen, oder Fehlalarm, dann löschen und den Eintrag in `tests` auf `ok` setzen, wenn dort sonst nichts gefunden wurde.
2. Lies den Quelltext und trage ein: `ursache` (ein bis zwei Sätze), `fix` (die konkrete Änderung, kein "Validierung verbessern"), `datei` (`pfad:zeile`).
3. Fasse Funde mit derselben Ursache zusammen.
4. Passe `schwere` an den echten Schaden an und schreibe `titel` so, dass der Nutzer ihn ohne Fachwissen versteht.

Eigene Funde kommen im selben Format dazu:

```json
{ "id": "kurz-und-stabil", "test": "klicks", "schwere": "hoch", "sicher": true,
  "titel": "Doppelklick kauft das Schwert zweimal", "passiert": "100 statt 50 Münzen weg.",
  "schritte": ["Shop öffnen", "Kaufen doppelt klicken"], "beleg": "Münzen 200, danach 100",
  "ursache": "", "fix": "", "datei": "", "mal": 1, "bild": "bild-3.jpg" }
```

`test` ist die `id` eines Eintrags in `tests`. `bild` ist optional und liegt im selben Ordner. Für eigene Prüfungen ergänzt du `tests` um `{ "id", "name", "ergebnis": "ok" | "fund" | "offen", "info" }`.

| Schwere | Bedeutung |
|---|---|
| `kritisch` | Absturz, Datenverlust, Sicherheitslücke, unendlich Geld |
| `hoch` | Wichtige Funktion kaputt oder doppelt ausgeführt |
| `mittel` | Stört spürbar, Umweg möglich |
| `niedrig` | Schönheitsfehler |

Was nicht getestet wurde, bleibt `offen` und wird nie als bestanden gezählt.

## 4. Bericht

```
node "SKILL/scripts/bericht.mjs" crashtest-bericht/lauf-N
```

Das Skript berechnet die Punkte, vergleicht mit dem vorigen Lauf und schreibt `bericht.html` als einzelne Datei. Zeige sie dem Nutzer. Im Chat reichen Punktzahl, die drei schlimmsten Funde mit Lösung und was offen blieb.

Frage dann, ob du die Fehler beheben sollst. Teste danach mit denselben Optionen und demselben Seed erneut. Behoben ist nur, was im neuen Lauf nicht mehr auftritt.
