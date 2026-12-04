# Goal Zero Yeti

Verfolge deine **Goal Zero Yeti** Powerstations in Gladys über dein lokales
WLAN: Batteriestand, verbleibende Energie, Ein- und Ausgangsleistung, Zeit
bis leer oder voll, Temperatur und den Zustand der **USB-, 12-V- und
AC-Anschlüsse**. Mit der Option „Portsteuerung erlauben“ kann Gladys die
Anschlüsse auch ein- und ausschalten, über das Dashboard oder in Szenen.

Die Integration spricht direkt mit dem Yeti in deinem Netz, wie Home
Assistant: kein Goal-Zero-Konto, keine Cloud.

> **Ohne die Hardware entwickelt**: Die Integration stützt sich auf echte Antworten des
> Yeti, veröffentlicht von der Home-Assistant-Integration `goalzero` und von
> Nicholas Andre. Rückmeldungen willkommen. Unabhängige Integration.
> Keine Verbindung zu Goal Zero.

## Überblick

- Ein Gladys-Gerät pro Yeti, erkannt an seiner MAC-Adresse: Eine neue
  IP-Adresse in der Konfiguration behält das Gerät und seinen Verlauf.
- Die Werte werden alle 30 Sekunden gelesen, und nur geänderte Werte gehen an
  Gladys.
- Ein Dashboard-Widget zeigt Akku, Leistungen, Restzeit und, wenn erlaubt,
  eine Taste pro Anschluss.
- Zwei Szenen-Auslöser (Akku schwach, Ladung abgeschlossen) und eine
  Szenen-Aktion (mehrere Anschlüsse auf einmal schalten).

## Voraussetzungen

- Gladys **5.1.0** oder neuer.
- Ein Yeti mit WLAN: Yeti Lithium **1400** und **3000** mit WLAN-Modul,
  **X**-Serie (1500X, 3000X, 6000X). Die Yeti **300, 500 und 700** und der
  Yeti **PRO** nutzen ein anderes Protokoll und werden nicht unterstützt.
- Der Yeti mit der Goal-Zero-App mit deinem WLAN verbunden, im selben Netz
  wie Gladys. Gib ihm im Router eine **feste IP-Adresse** (DHCP-Reservierung).

## Konfiguration

1. Installiere die Integration über **Integrationen → Von GitHub
   installieren** mit der Adresse `https://github.com/guim31/gladys-goalzero`.
2. Trage in der Konfiguration die **IP-Adresse** des Yeti ein (zum Beispiel
   `192.168.1.50`). Mehrere Yetis: Adressen durch Kommas trennen.
3. Wähle die **Sprache der Namen** der Funktionen (standardmäßig
   Französisch).
4. Aktiviere **Portsteuerung erlauben** nur, wenn Gladys die Anschlüsse
   schalten soll. Achte darauf, was angeschlossen ist: Ein Kühlschrank oder
   ein medizinisches Gerät darf nicht durch eine Szene abgeschaltet werden.
5. Klicke auf **Verbindung testen** und füge den Yeti dann im Tab
   **Entdeckung** hinzu.

## Geräte

| Funktion                | Gladys-Typ           | Hinweis                             |
| ----------------------- | -------------------- | ----------------------------------- |
| Batteriestand           | Batteriespeicher, %  | auf 100 % begrenzt                  |
| Verbleibende Energie    | Batteriespeicher, Wh | Energie im Akku                     |
| Eingangsleistung        | Leistung, W          | Solarmodule, Netzladegerät, Auto    |
| Ausgangsleistung        | Leistung, W          | alles, was angeschlossen ist        |
| Zeit bis leer oder voll | Dauer, Minuten       | bis voll beim Laden, sonst bis leer |
| Temperatur              | Gerätetemperatur, °C |                                     |
| Lädt                    | Batterie lädt        |                                     |
| Eingang erkannt         | Eingang              | nur neuere Firmware                 |
| USB, 12 V, AC           | Schalter             | braucht „Portsteuerung erlauben“    |

Die Zeit bis leer oder voll hat keinen Wert, solange nichts fließt (der Yeti
meldet -1).

## Widget

Das Widget **Goal Zero Yeti** zeigt einen Yeti: Akkuanzeige, Ein- und
Ausgangsleistung, dann den Zustand (lädt oder im Akkubetrieb), die Restzeit,
die verbleibende Energie und die Temperatur. Ist die Portsteuerung erlaubt
und der Yeti zu Gladys hinzugefügt, schaltet eine Taste pro Anschluss diesen:
Ein abgehakter Kreis bedeutet ein. Zwei Einstellungen blenden die Details
oder die Anschluss-Tasten aus.

## Szenen-Auslöser und -Aktionen

- **Yeti-Akku schwach**: Der Akku ist auf eine Schwelle gefallen (5 bis
  50 %). Einmal pro Entladung: erneut erst, wenn er wieder 5 Punkte darüber
  lag. Übergebene Informationen: Name des Yeti, Batteriestand, erreichte
  Schwelle.
- **Yeti-Ladung abgeschlossen**: Der Akku hat 100 % erreicht oder die Ladung
  hat bei 99 % mit weiterhin angeschlossenem Eingang aufgehört. Einmal pro
  Ladung, erneut nach einem Fall unter 95 %. Übergebene Informationen: Name
  des Yeti, Batteriestand, verbleibende Energie.
- **Yeti-Anschlüsse schalten** (Aktion): USB, 12 V und AC ein oder aus in
  einem Befehl; ein leerer Anschluss bleibt, wie er ist. Braucht
  „Portsteuerung erlauben“.

Für andere Schwellen nutze den Gladys-Auslöser „Gerätezustand geändert“ auf
der Funktion _Batteriestand_.

## Szenen-Beispiele

- **Stromausfall**: „Yeti-Akku schwach“ bei 20 % → Benachrichtigung „Yeti
  bei {{triggerEvent.data.battery_level}} %, schalte ab, was warten kann“.
- **Akku schonen**: „Yeti-Akku schwach“ bei 10 % → „Yeti-Anschlüsse
  schalten“, AC aus.
- **Solarladung fertig**: „Yeti-Ladung abgeschlossen“ → Benachrichtigung,
  dann die AC-Steckdose des Warmwasserbereiters einschalten.
- **Nachts**: um 23 Uhr → „Yeti-Anschlüsse schalten“, USB und 12 V aus.

## Fehlerbehebung

- **„Kein Yeti antwortet“**: Prüfe, ob der Yeti eingeschaltet, im WLAN
  (WLAN-Symbol auf seinem Display) und unter dieser Adresse ist; öffne
  `http://<adresse>/state` in einem Browser im selben Netz: Es muss JSON
  erscheinen. Die Integration versucht es alle 30 Sekunden erneut.
- **Die IP-Adresse hat sich geändert**: Trage die neue ein; das Gerät bleibt
  dasselbe.
- **Anschlussbefehl abgelehnt**: Aktiviere „Portsteuerung erlauben“ in der
  Konfiguration.
- **Ein Anschluss springt zurück**: Der Yeti lehnt ab (Akku leer,
  AC-Wechselrichter überlastet); der Befehl schlägt fehl und angezeigt wird der Zustand, den der
  Yeti meldet.
- Ausführliche Protokolle: Variable `LOG_LEVEL=debug` des Containers.

## Einschränkungen

- **Ohne die Hardware entwickelt**: getestet mit echten Antworten, die Home
  Assistant und Nicholas Andre veröffentlicht haben, nicht an einem Yeti.
  Rückmeldungen willkommen.
- Die lokale API des Yeti ist von Goal Zero nicht dokumentiert: Ein
  Firmware-Update kann sie ändern. Die API hat kein Passwort: Jeder in deinem
  Netz kann die Anschlüsse lesen und schalten, mit oder ohne Gladys.
- Eine Anfrage pro Yeti auf einmal, alle 30 Sekunden, wie Home Assistant:
  Das kleine WLAN-Modul des Yeti verträgt nicht mehr.
- Keine automatische Erkennung im Netz: Die Adresse wird von Hand
  eingetragen.

## Danksagung

- Das Format der Anfragen stammt aus der Bibliothek
  [`goalzero`](https://github.com/tkdrob/goalzero) von Robert Hillis (MIT)
  und der Home-Assistant-Integration `goalzero` (Apache-2.0), deren
  Testantworten in den Tests wiederverwendet werden.
- Beschreibung der API von [Nicholas Andre](https://blog.nicholasandre.com/goal-zero-yeti-local-wifi-rest-api/).
- Goal Zero und Yeti sind Marken ihres Inhabers.
  Keine Verbindung zu Goal Zero.
