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
| `datastore-schluessel-name` | Hängt der Schlüssel am Namen statt an der `UserId`? Nach einer Umbenennung ist der Spielstand weg. |
| `datastore-ueberschreibt` | `SetAsync` schreibt blind drüber. Was passiert, wenn das Laden vorher gescheitert ist oder zwei Server gleichzeitig speichern? |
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
| 19 | Speicher-Ausfall | `speicher.luau` | Server | `charakterDa` oder `lebtWieder` ist falsch, `verschwunden` ist nicht leer, `meldungenJeAbschnitt` hört nicht auf |
| 20 | Sitze | `sitze.luau` | Server | Einträge in `funde`, `lebtNachTodImSitz` ist falsch, `tempo` ist danach anders |
| 21 | Kleine und große Avatare | `groessen.luau` | Server | Einträge in `funde`: steckt fest oder fällt durch |
| 22 | Weite Sprünge | `weite.luau` | Server | `gestuerzt` größer als 0, lange `ladepause`, neue Fehler beim Client |
| 23 | Erdbeben | `erdbeben.luau` | Server | Wichtiges in `verschwunden` oder `weitWeg`, `nachher` erholt sich nicht |

Die Skripte 14 bis 26 sind neu und liefen noch nirgends. Meldet eines einen Fehler im eigenen Code, behebe ihn und trage ihn nicht als Fund ein.

Dazu, was nur du kannst:

- **Zu 3:** Kreise ein auffälliges Remote mit `NUR` ein. Ein Fehler im Zeitfenster `von` bis `bis` gehört wahrscheinlich dazu, der Stacktrace entscheidet. Schicke danach passende, aber gelogene Werte, die du aus dem Code kennst: gültiger Gegenstand mit Preis 0, Ziel am anderen Ende der Karte.
- **Zu 4:** Ohne Wettbewerb zwischen Spielern sind Tempo und Fliegen höchstens `niedrig`. Geld aus der Ferne einsammeln ist es nicht.
- **Zu 6:** Trage in `VORLAGE` den echten Gegner des Spiels ein und wiederhole den Lauf.
- **Zu 19:** Das Skript braucht den ausgeschalteten API-Zugriff aus Abschnitt 1. Sieh mit `screen_capture` nach, ob das Spiel dem Spieler den Ausfall überhaupt sagt. Die wichtigste Frage beantwortet nur der Code: Merkt sich das Spiel, dass das Laden gescheitert ist, und speichert dann nicht? Sonst überschreibt es beim Verlassen den echten Fortschritt mit Startwerten, und das ist `kritisch`. Langsame Antworten kann das Skript nicht erzeugen. Setze dafür in einer Testkopie `task.wait(10)` vor das Laden und spiele in dieser Zeit: kaufen, sterben, gehen.
- **Zu 21:** Größe 0,6 und 1,6 sind absichtlich extrem. Lässt das Spiel nur eine feste Größe zu, zählt allein Größe 1.
- **Zu 23:** Zerstörbares darf wegfliegen. Ein Fund ist es, wenn das Spiel danach nicht mehr weitergeht.
- **8. Knöpfe:** Jedes Menü öffnen, jeden Knopf mit `user_mouse_input` schnell mehrfach drücken, mehrere Menüs zugleich. `oberflaeche.luau` bei jedem offenen Menü.
- **9. Falscher Moment:** Sterben während Kauf, Kampf, Teleport und Dialog.
- **10. Handy:** Skill `rbx-device-simulator-lua` laden, kleines Handy im Querformat, Schritt 7 und 8 wiederholen.
- **11. Schlechtes Netz:** Skill `rbx-network-simulator` laden, hohe Verzögerung und Paketverlust, Kernabläufe wiederholen.
- **12. Dauerlast:** Zehn Runden spielen, `server.luau` nach jeder. Wachsen `instanzen` und `speicherMb` jedes Mal, ist es ein Leck. Die Ursache findest du mit dem Skill `rbx-perf-profiling`.

Sieh nach jedem Schritt in `get_console_output` und halte Sichtbares mit `screen_capture` fest. Beende danach den Playtest.

**13. Mehrspieler:** `mehrspieler.luau` läuft im Edit-Datamodel, ohne offenen Playtest. Es startet vier Spieler, stapelt sie, lässt alle gleichzeitig sterben und wirft die Hälfte raus. Es legt dafür kurz das Skript `CrashtestMehrspieler` in ServerScriptService an. Prüfe hinterher, dass es weg ist.

Diese Tests laufen ebenfalls im Edit-Datamodel ohne offenen Playtest. 25 und 26 legen kurz `CrashtestVerlassen` und `CrashtestSpaet` in ServerScriptService an, auch die müssen hinterher weg sein.

| Nr. | Test | Skript | Schlecht ist |
|---|---|---|---|
| 24 | Fehlende Dateien | `dateien.luau` | Einträge in `kaputt`: gelöschte, gesperrte oder nicht freigegebene Bilder, Töne, Meshes und Animationen. `TimedOut` wiederholst du erst. |
| 25 | Verlassen im falschen Moment | `verlassen.luau` | `fehler` oder `uebrig` bei einem Moment: Der Server rechnet mit jemandem, der weg ist |
| 26 | Später Einstieg | `spaet.luau` | `fehltDemZweiten`, `zweiterStehtNach` fehlt oder ist viel länger als beim ersten |

**Zu 25:** Das Skript kennt Kauf, Tausch und Rundenstart des Spiels nicht. Suche die Serverfunktion dafür im Code und trage ihren Aufruf in `EIGENER_MOMENT` ein, etwa `require(game.ServerScriptService.Shop).kaufen(player, "Schwert")`. Wiederhole den Lauf für jede. Prüfe danach im Code: Ist das Geld weg und der Gegenstand nie angekommen? Hat beim Tausch einer beides und der andere nichts? Wartet die Runde ewig auf den, der fehlt? Bleibt `EIGENER_MOMENT` leer, trage diesen Teil als `offen` ein.

## Harte Tests (nur mit Zustimmung des Besitzers)

Die Skripte in [hart/](hart/) können den Server überlasten, Studio zum Hängen bringen oder deinen PC an die Speichergrenze treiben. `remoteflut.luau` lässt sich außerdem wie ein Exploiter aufführen und macht den Charakter des Testers kurz unspielbar. Darum ist das genau der Teil, der Angriffe aus Spielersicht abdeckt und zeigt, wie gut sich dein Spiel schützt.

Jedes dieser Skripte ist gesperrt und gibt nur eine `Gesperrt: ...`-Meldung zurück, bis **der Besitzer des Spiels im Chat ausdrücklich Ja zu genau diesem Test sagt.** Erst dann trägst du oben in der Datei `BESTAETIGT = "JA"` und `PLATZ = <PlaceId aus scan.luau>` ein. Starte sie nie von allein und nie, wenn jemand anderes als der Besitzer zustimmt. Lass den Nutzer vorher speichern. Solange ein Test nicht bestätigt ist, bleibt er `offen`.

| Nr. | Test | Skript | Datamodel | Was passiert |
|---|---|---|---|---|
| 27 | Remote-Flut | `hart/remoteflut.luau` | Client | Feuert alle Remotes gleichzeitig und ohne Pause mit Unsinn. Schlecht: `geaendert` ist nicht leer, `charakterLebt` ist falsch, der Server wirft Fehler oder `takt` bricht ein |
| 28 | Teileflut | `hart/teileflut.luau` | Server | Immer mehr lose Teile, bis der Takt einbricht. Schlecht: `eingebrochenBei` ist klein, `nachher` erholt sich nicht |
| 29 | Abriss | `hart/abriss.luau` | Server | Löscht wellenweise zufällige Teile der Karte. Schlecht: `steigtNochEin` ist falsch, `fehler` ist nicht leer |
| 30 | Stillstand | `hart/stillstand.luau` | Server | Hält den Server bis zu 20 s an. Schlecht: `lebt` ist falsch, `takt` erholt sich nicht |
| 31 | Speicherfresser | `hart/speicherfresser.luau` | Server | Belegt stufenweise Arbeitsspeicher. Schlecht: `takt` bricht lange vor `HOECHSTENS_MB` ein, `nachher` bleibt unten |
| 32 | Massensterben | `hart/massensterben.luau` | Server | Tötet zehnmal alles Lebende zugleich. Schlecht: `haengt`, `instanzen` wächst jede Runde |
| 33 | Naturgewalt | `hart/naturgewalt.luau` | Server | Keine, zehnfache und umgekehrte Schwerkraft. Schlecht: `lebtDanach` ist falsch, `nachher` erholt sich nicht |
| 34 | Voller Server | `hart/vollerserver.luau` | Edit, KEIN Playtest | Acht Spieler, dann wechselt mehrmals die Hälfte. Schlecht: `angekommen` kleiner als erwartet, `takt` bricht ein, `problem` gesetzt |

**Zu 27:** Führe `server.luau` davor und danach aus und vergleiche. Der eigentliche Fund steckt dort: Ändern sich Geld, Leben oder Tempo durch die Flut, bestimmt der Client Werte, die der Server übernehmen muss. Das ist `kritisch`. Kreise das Remote danach mit `remotes.luau` und `NUR` ein.

`vollerserver.luau` legt kurz `CrashtestVoll` in ServerScriptService an, prüfe hinterher, dass es weg ist.

## 3. Ergebnis

Lege `crashtest-bericht/lauf-N/ergebnis.json` an, N ist die nächste freie Zahl:

```json
{ "art": "roblox", "ziel": "Name des Spiels", "datum": "2026-01-31T12:00:00Z",
  "tests": [{ "id": "remotes", "name": "Gefälschte Remotes", "ergebnis": "fund", "info": "12 Remotes, je 11 Eingaben" }],
  "werte": [{ "name": "Gegner bis zum Einbruch", "wert": "200" }], "funde": [] }
```

Trage den Scan, alle 26 Tests und die bestätigten harten Tests unter `tests` ein, ausgelassene als `offen`. Volle Server mit echten Spielern bleiben immer `offen`.

Weiter mit Abschnitt 3 der [SKILL.md](../SKILL.md).
