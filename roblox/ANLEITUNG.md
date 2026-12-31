# Roblox-Spiel testen

Braucht Roblox Studio mit offenem Spiel und verbundenem MCP-Server. Hole zuerst die `studio_id` mit `list_roblox_studios`. Ist die Liste leer, sag dem Nutzer, dass er Studio öffnen und den MCP-Server in den Assistant-Einstellungen einschalten muss. Bei mehreren offenen Spielen fragst du, welches.

Die `.luau`-Dateien liest du und führst sie mit `execute_luau` im genannten Datamodel aus. Einstellungen stehen oben in jeder Datei. Sie geben JSON zurück. Schlägt ein Aufruf fehl, passe ihn an die aktuelle Schnittstelle an und trage den Test sonst als `offen` ein.

## 1. Lesen (Edit)

`scan.luau` ausführen.

**Ist `echteDaten` wahr, halte an.** Der Playtest kann dann die Spielstände echter Spieler überschreiben. Der Nutzer schaltet entweder in den Experience Settings unter Security den Studio-Zugriff auf API-Dienste aus, oder er nimmt eine Testkopie. Treffer der Art `http` prüfst du ebenfalls vorher: Webhooks würden echte Nachrichten senden.

Jeder Treffer ist eine Lesestelle, kein Beweis. Lies den Code ringsum:

| Art | Frage |
|---|---|
| `remote` | Prüft der Server Typ, Bereich, NaN, Abstand, Besitz und Wartezeit? Bestimmt der Client Preis, Schaden oder Menge? |
| `hintertuer`, `verschleiert` | Virus aus einem kostenlosen Modell? Wer hat das Skript eingebaut, welche Asset-ID lädt es? Nichts davon ausführen. |
| `geheimnis-beim-client` | Jeder Spieler kann den Schlüssel lesen. Kritisch. |
| `geld-beim-client` | Ändert der Client Geld, das der Server übernimmt? |
| `datastore-ohne-pcall`, `kauf`, `speichern-beim-verlassen` | Gehen Daten oder bezahlte Käufe verloren? Fehlt das Speichern beim Verlassen ganz, obwohl DataStores benutzt werden, ist das ein Fund. |
| `server-wartet-auf-client` | Ein Spieler kann den Server mit `InvokeClient` hängen lassen. |
| `beruehrung` | Fehlt die Sperre gegen mehrfaches Auslösen? |
| `schleife-ohne-wait`, `veraltet` | Friert es ein, gibt es einen modernen Ersatz? |

`handy` zählt, was schwache Geräte bremst: Lichter mit Schatten, Partikel, genaue Kollisionen, fehlendes Streaming.

## 2. Angreifen (Playtest)

Starte mit `start_stop_play` und warte, bis der Charakter steht. Vor und nach jedem Schritt führst du `server.luau` (Server) aus und vergleichst. Setze `SEIT` auf die letzte `zeit`.

| Nr. | Test | Skript | Datamodel | Schlecht ist |
|---|---|---|---|---|
| 1 | Karte | `karte.luau` | Server | Löcher, Böden ohne Kollision, blockierte Spawns, Unerreichbares |
| 2 | Wilder Bot | `bot.luau` | Client | Stellen in `steckt` und `abgestuerzt`, neue Serverfehler |
| 3 | Gefälschte Remotes | `remotes.luau` | Client | Geld, Leben oder Tempo steigen, der Server wirft Fehler |
| 4 | Schummler | `schummler.luau` | Client | `nachher` höher als `vorher`, Server lässt Teleport und Fliegen zu |
| 5 | Sterben in Serie | `tode.luau` | Server | `haengt`, Werkzeuge oder Oberfläche wachsen, Werte verschwinden |
| 6 | Gegnerhorde | `horde.luau` | Server | `haelt` ist klein, `uebrigGeblieben` ist groß |
| 7 | Oberfläche | `oberflaeche.luau` | Client | Abgeschnittener Text, winzige oder verschwundene Knöpfe |
| 14 | Dauerlauf | `dauerlauf.luau` | Server | Einträge in `waechst`: Das räumt niemand auf |
| 15 | Serveraussetzer | `ruckler.luau` | Server | `takt` erholt sich nicht, Charaktere oder Teile sind weg oder versetzt |
| 16 | Werkzeuge | `werkzeuge.luau` | Server | Werkzeuge verschwinden oder werden mehr, `doppeltInDerHand` größer als 0 |
| 17 | Sturz ins Leere | `leere.luau` | Server | `lebtWieder` ist falsch, `werte` ändern sich ungewollt |
| 18 | Lange Texte | `langetexte.luau` | Client | Einträge in `funde`: Übersetzungen und große Zahlen passen nicht |

Die Skripte 14 bis 18 sind neu und liefen noch nirgends. Meldet eines einen Fehler im eigenen Code, behebe ihn und trage ihn nicht als Fund ein.

Dazu, was nur du kannst:

- **Zu 3:** Kreise ein auffälliges Remote mit `NUR` ein. Ein Fehler im Zeitfenster `von` bis `bis` gehört wahrscheinlich dazu, der Stacktrace entscheidet. Schicke danach passende, aber gelogene Werte, die du aus dem Code kennst: gültiger Gegenstand mit Preis 0, Ziel am anderen Ende der Karte.
- **Zu 4:** Ohne Wettbewerb zwischen Spielern sind Tempo und Fliegen höchstens `niedrig`. Geld aus der Ferne einsammeln ist es nicht.
- **Zu 6:** Trage in `VORLAGE` den echten Gegner des Spiels ein und wiederhole den Lauf.
- **8. Knöpfe:** Jedes Menü öffnen, jeden Knopf mit `user_mouse_input` schnell mehrfach drücken, mehrere Menüs zugleich. `oberflaeche.luau` bei jedem offenen Menü.
- **9. Falscher Moment:** Sterben während Kauf, Kampf, Teleport und Dialog.
- **10. Handy:** Skill `rbx-device-simulator-lua` laden, kleines Handy im Querformat, Schritt 7 und 8 wiederholen.
- **11. Schlechtes Netz:** Skill `rbx-network-simulator` laden, hohe Verzögerung und Paketverlust, Kernabläufe wiederholen.
- **12. Dauerlast:** Zehn Runden spielen, `server.luau` nach jeder. Wachsen `instanzen` und `speicherMb` jedes Mal, ist es ein Leck. Die Ursache findest du mit dem Skill `rbx-perf-profiling`.

Sieh nach jedem Schritt in `get_console_output` und halte Sichtbares mit `screen_capture` fest. Beende danach den Playtest.

**13. Mehrspieler:** `mehrspieler.luau` läuft im Edit-Datamodel, ohne offenen Playtest. Es startet vier Spieler, stapelt sie, lässt alle gleichzeitig sterben und wirft die Hälfte raus. Es legt dafür kurz das Skript `CrashtestMehrspieler` in ServerScriptService an. Prüfe hinterher, dass es weg ist.

## 3. Ergebnis

Lege `crashtest-bericht/lauf-N/ergebnis.json` an, N ist die nächste freie Zahl:

```json
{ "art": "roblox", "ziel": "Name des Spiels", "datum": "2026-01-31T12:00:00Z",
  "tests": [{ "id": "remotes", "name": "Gefälschte Remotes", "ergebnis": "fund", "info": "12 Remotes, je 11 Eingaben" }],
  "werte": [{ "name": "Gegner bis zum Einbruch", "wert": "200" }], "funde": [] }
```

Trage den Scan und alle 18 Tests unter `tests` ein, ausgelassene als `offen`. Volle Server mit echten Spielern bleiben immer `offen`.

Weiter mit Abschnitt 3 der [SKILL.md](../SKILL.md).
