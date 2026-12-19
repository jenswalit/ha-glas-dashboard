# Glas Dashboard für Home Assistant

Ein ganzes Dashboard als **eine Karte**: Glasflächen, ein langsam wanderndes Licht, runde Glas-Knöpfe, **hell und dunkel**, deutsche Oberfläche. Eine einzige JavaScript-Datei ohne fremde Pakete.

*A complete Home Assistant dashboard in a frosted-glass style, light and dark, German UI, as a single card without dependencies.*

<table>
  <tr>
    <td width="50%"><img src="docs/hell.jpg" alt="Übersicht hell"><br><sub>Übersicht, hell</sub></td>
    <td width="50%"><img src="docs/dunkel.jpg" alt="Übersicht dunkel"><br><sub>Übersicht, dunkel</sub></td>
  </tr>
  <tr>
    <td><img src="docs/eg.jpg" alt="Etagenseite"><br><sub>Etagenseite mit Licht, Rollo, Heizung, Medien, Szenen und Haushaltsgeräten</sub></td>
    <td align="center"><img src="docs/handy.jpg" alt="Handy" width="60%"><br><sub>Auf dem Handy</sub></td>
  </tr>
</table>

<sub>Die Bilder zeigen den Demo-Modus mit einem erfundenen Haus.</sub>

## Was drin ist

- **Übersicht**
  - Begrüßung mit Datum, Uhrzeit und Wetter. Personen mit Punkt, wenn sie zu Hause sind.
  - Kapseln „Gerade los“: Lichter an (mit „alle aus“), laufende Medien, offene Türen, Fenster und Tore, heizende Heizungen, Rauch-, CO- und Wasseralarm. Dazu eigene Hinweise, z. B. Post, Müll morgen oder Waschmaschine.
  - Wetter mit Stunden- und 6-Tage-Vorhersage.
  - Energie jetzt (PV, Haus, Netz, Akku), alle Heizungen auf einen Blick, „Alle Rollos auf/zu“.
  - Räume nach Etage, mit Temperatur, Lichtstatus und Lichtknopf.
- **Seiten** nach Etagen oder Themen, mit gleitender Auswahl-Pille und roter Zahl bei Alarmen.
- **Kacheln für alle gängigen Entitätsarten:**
  - Licht mit Helligkeitsregler und Leuchtfarbe
  - Schalter, Eingabe-Schalter, Lüfter, Sirene, Schloss
  - Abdeckung (auf, stopp, zu), Klima (−/+ mit Ist- und Sollwert), Mediaplayer (Cover, Steuerung, Lautstärke)
  - Sensor, Binärsensor (deutsche Zustände je Geräteklasse), Skript, Szene, Taste, Auswahl, Zahl (−/+, z. B. Sollwerte einer Zentralheizung), Kamera, Alarmanlage
  - Haushaltsgerät („läuft seit …“, „fertig seit …“, Leistung)
  - Müll mit allen Tonnen und Tagen bis zur Abholung
  - WLAN-Access-Point (Geräte, Zustand und Firmware auf einer Kachel)
  - Rollo über drei Skripte (auf, halb, zu)
  - beliebige andere Lovelace-Karte im Glasrahmen
- **Lange drücken** oder Rechtsklick öffnet bei jeder Kachel das Detailfenster von Home Assistant.
- Knöpfe für **hell, dunkel oder wie Home Assistant** und für vier Hintergründe (warm, bunt, Stein, Nacht). Die Wahl wird pro Gerät gespeichert.
- Berücksichtigt „Bewegung reduzieren“ und „Transparenz reduzieren“. `blur: false` schaltet die Unschärfe für schwache Tablets ab.

## Installation

### 1. Datei installieren

**Über den Marketplace (empfohlen):** Marketplace → ⋮ → **Benutzerdefinierte Repositories** → `https://github.com/jenswalit/ha-glas-dashboard`, Typ **Dashboard** → „Glas Dashboard“ suchen → **Herunterladen**. Der Marketplace trägt die Ressource selbst ein. (In älteren Home-Assistant-Versionen heißt der Marketplace noch HACS, der Weg ist derselbe.)

**Oder von Hand:** `ha-glas-dashboard.js` nach `/config/www/` kopieren, dann Einstellungen → Dashboards → ⋮ → Ressourcen → `/local/ha-glas-dashboard.js?v=1`, Typ **JavaScript-Modul**. Bei jedem Update die Zahl hinter `?v=` erhöhen.

### 2. Dashboard anlegen (zwei Zeilen)

Einstellungen → Dashboards → **Dashboard hinzufügen** → „Neues Dashboard von Grund auf“ → öffnen → ⋮ → Bearbeiten → ⋮ → **Raw-Konfigurationseditor**. Alles löschen, diese zwei Zeilen einfügen, speichern:

```yaml
strategy:
  type: custom:glas-dashboard
```

Fertig. Die Karte baut sich ihre Seiten selbst aus den **Etagen und Bereichen** von Home Assistant:
- eine Seite pro Etage, darin ein Abschnitt pro Bereich mit Licht, Schaltern, Rollos, Heizung, Medien, Kameras, Türen und Fenstern sowie der Raumtemperatur. Bereiche ohne Etage landen auf „Räume“.
- eine Seite **Sicherheit** mit allen Türen, Fenstern, Rauch-, CO- und Wassermeldern, Schlössern und Kameras
- in der Übersicht Wetter, Personen und Heizungen

Damit das gut aussieht, sollten die Geräte in HA Bereichen zugeordnet sein und die Bereiche Etagen (Einstellungen → Bereiche, Etagen und Labels). Fehlt die Ebene einer Etage, leitet die Karte die Reihenfolge aus dem Namen ab (Keller, EG, OG, Dach). Ausgeblendete Entitäten, Diagnose-Entitäten und Handys erscheinen nicht.

### 3. Anpassen

Oben rechts auf den **Stift** tippen, dann **Speichern**. Damit wird der automatische Aufbau zu einer festen Konfiguration, die du frei bearbeiten kannst: Kacheln verschieben, umbenennen, entfernen, hinzufügen, Abschnitte ändern, Energie-Sensoren und Müll eintragen (siehe [Bearbeiten im Dashboard](#bearbeiten-im-dashboard)). Ohne Speichern bleibt das Dashboard automatisch und passt sich neuen Geräten von selbst an.

Optionen gehen auch direkt in die Strategie, zum Beispiel:

```yaml
strategy:
  type: custom:glas-dashboard
  name: Alex
  blur: false
```

**Andere Wege:** Die Karte lässt sich auch über „Karte hinzufügen“ → „Glas Dashboard“ in eine bestehende Ansicht setzen (am besten eine Ansicht vom Typ **Panel**). Wer alles selbst festlegen will, findet in [`beispiel.yaml`](beispiel.yaml) eine vollständige Konfiguration zum Einfügen in den Raw-Konfigurationseditor.

## Bearbeiten im Dashboard

Admins sehen oben rechts einen **Stift**. Damit wechselt das Dashboard in den Bearbeiten-Modus:

- **Kacheln:** ‹ › verschieben, ✎ bearbeiten (Entität, Name, Symbol, Breite, Dauerlicht, alle Optionen als JSON), ✕ entfernen. „+ Kachel“ sucht in allen Entitäten. Rollo, Haushaltsgerät, Müll und fremde Karten gibt es als Vorlage.
- **Abschnitte/Räume:** umbenennen, Symbol, „als Raum in der Übersicht“, Temperatur, nach oben/unten, löschen. „+ Abschnitt / Raum hinzufügen“ am Seitenende. In der Übersicht ist „Auf einen Blick“ ebenso bearbeitbar.
- **Einstellungen:** Begrüßung, Personen, Wetter, Heizungen in der Übersicht, Glas-Unschärfe, was am Tablet ausgeblendet wird, Energie-Sensoren, gesamte Konfiguration als JSON.
- **Speichern** schreibt die Konfiguration in das Dashboard. Vorher wird die bisherige Fassung als Sicherung im Browser abgelegt (die letzten 5). „Letzte gespeicherte Fassung wiederherstellen“ steht in den Einstellungen.

Schalten ist im Bearbeiten-Modus gesperrt. Nicht-Admins sehen den Stift nicht. Mit `editors: [<Benutzer-ID>, …]` (in den Einstellungen per Häkchen) dürfen nur bestimmte Admins bearbeiten, zum Beispiel damit ein als Admin angemeldetes Wandtablet keinen Stift zeigt. Hängt `noedit=1` an der Adresse (z. B. `…/glas?kiosk=1&noedit=1`), zeigt die Karte auf diesem Gerät nie einen Stift, egal wer angemeldet ist.

## Konfiguration

Ohne `pages` baut sich die Karte automatisch auf (siehe Installation). Mit `pages` gilt nur, was eingetragen ist. Die Karte steht allein in einer **Panel-Ansicht**:

```yaml
views:
  - title: Glas
    path: glas
    type: panel
    cards:
      - type: custom:glas-dashboard-card
        name: Alex                # Begrüßung, sonst der Vorname des HA-Benutzers
        blur: true                # false = feste Flächen ohne Unschärfe
        people: [person.alex]
        overview: { … }
        pages: [ … ]
```

### `overview`

| Schlüssel | Bedeutung |
| --- | --- |
| `weather` | Wetter-Entität, z. B. `weather.forecast_home` |
| `energy` | `pv`, `pv_today`, `home`, `grid` (positiv = Bezug), `grid_import_today`, `grid_export_today`, `battery_soc`, `battery_power` (positiv = laden), `page` (Seite für „Mehr“) |
| `climate` | Liste von Klima-Entitäten (oder `{entity, name}`) |
| `rollos` | `{up: script…, down: script…}` für „Alle Rollos“ (zweimal tippen) |
| `glance` | Kacheln, die immer oben in der Übersicht stehen („Auf einen Blick“), z. B. Haushaltsgeräte, Müll, Garage. Gleiche Einträge wie bei `items` |
| `glance_title` | eigene Überschrift dafür |
| `notices` | eigene Kapseln, siehe unten |
| `compact_hide` | Kapseln, die in der kompakten Tablet-Ansicht wegfallen: `lights`, `heat`, `media`, `open`, `waste`, `notice`, `maint`, `alarm` |
| `maintenance` | Wartungshinweise, siehe unten. `false` schaltet sie ab |

Auf flachen Bildschirmen bis 720 px Höhe (Wandtablet) hat die Karte einen eigenen Scrollbereich in Bildschirmhöhe, weil manche Android-WebViews im Kiosk-Betrieb die Seite selbst nicht scrollen (abschaltbar mit `tablet_scroll: false`). Die Übersicht wird dort kompakt: Heizungsliste, „Alle Rollos“ und die 6-Tage-Vorhersage entfallen dort, damit alles ohne Scrollen passt.

Eine Kapsel unter `notices` erscheint, wenn ihre Bedingung zutrifft. Mögliche Bedingungen:
- `state`: ein Wert oder eine Liste von Werten
- `not_state`
- `above`: Zahl
- `contains`: Text im Zustand

Weitere Felder: `text`, `text2` (`since` für „seit …“, `state` für den Zustand oder ein eigener Text), `icon`, `tone` (`amber`, `teal`, `green`, `blue`, `red`, `violet`), `alarm: true` (pulsiert und steht vorne), `reset` (Entität, die der Haken-Knopf ausschaltet).

```yaml
notices:
  - { entity: input_boolean.post, state: "on", text: Post ist da, text2: since, icon: "mdi:mailbox-up-outline", tone: blue, reset: input_boolean.post }
  - { entity: sensor.muell_rest, contains: morgen, text: Morgen Restmüll raus, icon: "mdi:trash-can-outline", tone: green }
```

### Wartungshinweise (`overview.maintenance`)

Die Karte durchsucht **alle** Entitäten in Home Assistant, nicht nur die im Dashboard, und fasst Wartungsbedarf in einer Kapsel „Wartung“ zusammen. Ein Tipp darauf öffnet eine Liste, ein Tipp auf einen Eintrag dessen Detailfenster.
- **Batterie schwach:** Akku-Sensoren (`device_class: battery`, %) bis `battery` Prozent (Standard 20) und Batterie-Binärsensoren, die „schwach“ melden
- **Störung:** Binärsensoren der Klasse `problem`, die an sind (z. B. Fehler oder Lebensende eines Rauchmelders)
- **Offline:** Binärsensoren der Klasse `connectivity`, die aus sind
- **Updates:** `update`-Entitäten mit neuer Version

Als Name nimmt die Karte die Kachel desselben Geräts im Dashboard (z. B. „Flur EG“ statt der Batterie-Entität des Melders), sonst den Gerätenamen. Ausgeblendete Entitäten und Handys (Companion-App) zählen nicht mit.

```yaml
maintenance:
  battery: 15            # Grenze in %, false = keine Batteriehinweise
  problems: true
  offline: true
  updates: true
  phones: false          # true = auch Akkus der Companion-App
  exclude: [binary_sensor.alter_stecker_status, "update.nas_*"]
```

### WLAN-Geräte (`clients`)

Ein Tippen auf eine Kachel mit `clients` öffnet die Liste der gerade verbundenen WLAN-Geräte mit IP, Band (2,4/5 GHz), Access Point und „seit“. Quelle sind die `device_tracker` der UniFi-Integration (Attribute `essid`, `ap_mac`, `radio`, `ip`). Versteckte Tracker zählen mit, abgeschaltete nicht. Damit die Liste vollständig ist, die Tracker in HA einschalten (gern versteckt). Namen der Access Points:

```yaml
network:
  ap_names: { "f0:9f:c2:00:00:01": AP Erdgeschoss, "24:5a:4c:00:00:02": AP Dachboden }
  dhcp: sensor.router_dhcp_leases          # optional: Hostnamen aus DHCP (Attribut Leases/leases)
  names: { "aa:bb:cc:dd:ee:ff": Echo Küche, 192.168.1.50: Drucker }   # optional: eigene Namen nach MAC oder IP
```

Reihenfolge für den Namen: eigener Name, Name des Trackers, Hostname, DHCP-Hostname, Hersteller („Gerät von Amazon“), sonst „Unbekanntes Gerät“. Geräte ohne echten Namen stehen am Ende der Liste und zeigen ihre MAC-Adresse.

Ohne eigene Texte zeigen `update`-Kacheln „Update verfügbar · Version“ oder „Aktuell“, Zeitstempel erscheinen als „heute 06:11“, und Rohwerte wie `online`, `up` oder `connected` werden übersetzt.

### `pages`

Jede Seite hat `id`, `name`, `icon` und `sections`. `rooms: false` blendet ihre Abschnitte in der Raumübersicht aus.

Jeder Abschnitt hat `id`, `title`, `icon` und `items`. Optional sind diese Schlüssel:
- `temp`: Temperatur für die Raumübersicht, sonst die erste Klima-Entität
- `main`: Licht, das der Raumknopf einschaltet, sonst das erste Licht
- `room: false`: nicht als Raum in der Übersicht zeigen

Ein Eintrag in `items` ist eine Entitäts-ID oder ein Objekt mit diesen Schlüsseln:

| Schlüssel | Bedeutung |
| --- | --- |
| `entity` | Entität, die Kachelart ergibt sich aus der Domäne |
| `name`, `icon` | eigener Name und eigenes Symbol |
| `image` | Bild statt Symbol, z. B. ein Senderlogo: `/local/radio/sender.png`. Es erscheint auf einem weißen, abgerundeten Feld in Symbolhöhe. Antippen schaltet wie beim Symbol. |
| `size` | `1`, `2` oder `full` (Breite in Spalten) |
| `ambient: true` | Dauerlicht (z. B. Uhr, Deko). Zählt nicht als „Licht an“ und wird von „alle aus“ und vom Raumknopf nicht geschaltet |
| `device_class` | Geräteklasse überschreiben, z. B. `smoke` für einen Melder ohne Klasse |
| `unit` | Einheit für Sensoren ohne Einheit |
| `digits` | Nachkommastellen bei Sensoren (Geldbeträge in € haben sonst 2) |
| `unavailable_off` | Mediaplayer: „nicht erreichbar“ als „Aus“ zeigen. Bei Fernsehern (`device_class: tv`) ist das Standard, weil sie im Standby oft nicht erreichbar sind |
| `alert_above` | Sensor-Kachel wird rot über diesem Wert |
| `no_alert: true` | offene Tür oder offenes Tor nicht als Alarm werten |
| `status` | bei Abdeckungen: Text-Sensor, der zusätzlich angezeigt wird (z. B. „Auto weg, Tor zu“) |
| `states` | eigene Texte für Zustände, z. B. `{ "0": Nicht verbunden, "1": Verbunden }` |
| `on_state` | Zustand (oder Liste), bei dem die Kachel hervorgehoben wird, z. B. `online` |
| `alert_state` | Zustand (oder Liste), bei dem die Kachel rot wird, z. B. `[offline, down]` |
| `clients` | bei Zähl-Sensoren für WLAN-Geräte: Tippen zeigt die verbundenen Geräte. `true` (alle), `{ ssid: X-Net }` oder `{ ap: "f0:9f:…" }` (MAC des Access Points) |

Sonderformen:

```yaml
- { type: rollo, name: Rollo, up: script.rollo_auf, half: script.rollo_halb, down: script.rollo_zu }
- { type: appliance, entity: input_boolean.spuelmaschine_laeuft, name: Spülmaschine, icon: "mdi:dishwasher",
    done: input_boolean.spuelmaschine_fertig, power: sensor.steckdose_leistung, energy: sensor.steckdose_energie_heute }
- { type: waste, name: Müll, entities: [ { entity: sensor.restmuell, name: Restmüll }, { entity: sensor.bio, name: Bio } ] }
- { type: card, card: { type: entities, entities: [sun.sun] } }
- { type: vent, entity: fan.lueftung, device: C04E301A9D58, name: Luftentfeuchter }
- { type: ap, entity: sensor.ap_flur_clients, name: AP Flur }
```

Mit `show_days: 1` zeigt die Müll-Kachel nur Tonnen, die heute oder morgen abgeholt werden. Steht nichts an, verschwindet sie (außer mit `hide_empty: false`). Bei `waste` errechnet die Karte die Tage bis zur Abholung aus den Datums-Attributen (Waste Collection Schedule), aus `daysTo` oder aus Texten wie „morgen“ oder „in 5 Tagen“. Ist eine Abholung heute oder morgen, erscheint zusätzlich eine Kapsel in der Übersicht.

Ohne `done` zeigt die Kachel nur „Läuft seit …“ oder „Aus seit gestern 18:20“. Mit `done` steht zusätzlich „Fertig seit …“ bis `done_hours` (Standard 12) Stunden nach Programmende, danach „Aus · fertig gestern 18:20“. Die Zeiten kommen aus dem Verlauf von Home Assistant und stimmen deshalb auch nach einem Neustart.

Sind `power` oder `energy` gesetzt, öffnet ein Tippen auf die Kachel ein Verbrauchsfenster: Leistung jetzt, kWh heute, 7 und 30 Tage, letzter Lauf mit Dauer und kWh, Läufe der letzten 10 Tage mit Durchschnitt und ein Balkendiagramm der letzten 14 Tage. Die Werte kommen aus der Langzeitstatistik von HA, `energy` braucht deshalb eine `state_class`. Lange drücken öffnet das HA-Detailfenster.

Bei `appliance` zeigt `entity` an, ob das Gerät läuft („an“), `done` meldet, dass es fertig ist. Beide sind meist Eingabe-Schalter, die eine Automation setzt.

**Lüftung / Luftentfeuchter (`vent`)**, zum Beispiel ein Bayernlüfter: Die Kachel zeigt die Raumfeuchte groß, dazu Temperatur, absolute Feuchte, Betriebsart und Stufe sowie „trocknet ≈ 0,7 l/Tag“ und die Außentemperatur. Ab `warn_above` (Standard 65 %) wird die Feuchte orange, ab `alert_above` (Standard 75 %) rot. Ein Tippen öffnet ein Fenster mit Ein/Aus, Stufe, Betriebsart (Preset), allen Messwerten, der Feuchte der letzten 24 Stunden und der entfeuchteten Wassermenge pro Tag (heute, 7 Tage, Balken über 14 Tage, aus der Langzeitstatistik).

Beim Bayernlüfter genügt `device` (die Kennung aus den Entitätsnamen). Die Sensoren werden dann automatisch gefunden. Für andere Geräte lassen sie sich einzeln angeben: `humidity`, `temperature`, `abs`, `supply_abs`, `outdoor`, `transport` (g/Tag, negativ = Feuchte geht hinaus), `efficiency`, `mode`, `frost`, `defrost`.

**WLAN-Access-Point (`ap`)**, zum Beispiel von UniFi: Eine Kachel pro Access Point statt einzelner Kacheln für Geräte, Zustand und Firmware. Groß steht die Zahl der verbundenen Geräte, darunter „Verbunden“ mit grünem Punkt und „Firmware 6.8.2 aktuell“. Ist der Access Point getrennt, wird die Kachel rot („Getrennt seit …“). Gibt es neue Firmware, steht dort orange „Update auf …“. Ein Tippen öffnet ein Fenster mit Zustand, Firmware, Laufzeit, CPU, Speicher, IP- und MAC-Adresse und der Liste der verbundenen Geräte (wie bei `clients`).

`entity` ist der Zähl-Sensor des Access Points (bei UniFi `sensor.<ap>_clients`). Die übrigen Entitäten sucht die Karte über das Gerät in Home Assistant. Sie lassen sich auch einzeln angeben: `state`, `firmware`, `uptime`, `cpu`, `memory`, `tracker` (für IP und MAC) und `mac`.

## Energiefenster

Ein Tipp auf Sonne, Haus, Netz oder Akku in „Energie jetzt“ öffnet ein Fenster mit den Werten jetzt, heute, 7 und 30 Tage und einem Balkendiagramm über 14 Tage. Netz zeigt Bezug und Einspeisung, Akku zeigt geladen, entladen und den Wirkungsgrad. Haus wird wie im Energie-Dashboard von HA berechnet: Sonne + Netzbezug + Akku entladen − Einspeisung − Akku geladen. Welche Zähler gelten, liest die Karte aus den Energie-Einstellungen von HA. Sensor-Kacheln öffnen dasselbe Fenster mit `sheet: pv | home | grid | bat`.

## Drehen beim Antippen

Jede Glasfläche dreht sich beim Antippen um und gleitet dabei zur Mitte, ihre Rückseite ist das passende Fenster. Beim Schließen dreht sie sich zurück an ihren Platz.

- **Schaltbare Kacheln** (Licht, Schalter, Szene, Skript): Das runde Symbol schaltet wie bisher, der Rest der Kachel dreht sie zum Infofenster (dort gibt es auch Ein/Aus). Mit `icon_tap: false` schaltet wieder die ganze Kachel.
- **Raumkarten** in der Übersicht drehen sich zum Raumfenster mit allen Kacheln des Raums und dem Knopf „Zum Raum“. `room_tap: go` springt wie früher direkt zum Raum.
- **Fremde Karten** (Diagramme, Markdown) drehen sich zu einer großen Ansicht. Legende, Links und Knöpfe der Karte behalten ihre Funktion. Abschalten mit `card_tap: false`.
- **Rollo-Kacheln** drehen sich zu einem Fenster mit großen Knöpfen Auf/Halb/Zu.
- **Kapseln** (z. B. „3 Lichter an“ zeigt die Lichter), Energie-Werte, Wetter und Personen öffnen ihr Fenster ebenfalls mit Drehung. Animiert werden nur Position und Drehung (läuft auf der Grafikkarte), die Unschärfe ist währenddessen kurz aus. Bei „Bewegung reduzieren“ entfällt die Drehung. Abschalten mit `flip: false`, Dauer mit `flip_ms` (Standard 560).

Fremde Karten (`type: card`) stehen ohne eigenen Kasten im Glasrahmen. Unschärfe, Muster und Einblend-Animationen, die ein Theme (z. B. über card-mod) auf `ha-card` legt, werden dort abgeschaltet.

## Detailfenster im Glas-Stil

Ein Tipp (oder bei schaltbaren Kacheln langes Drücken) öffnet statt des Home-Assistant-Fensters ein eigenes Detailfenster:

- **Türen, Fenster, Bewegung, Melder:** Zustand und seit wann, Zeitleiste der letzten 24 Stunden, wie oft heute geöffnet bzw. ausgelöst und wie lange insgesamt, die letzten Ereignisse mit Dauer.
- **Licht, Schalter, Lüfter:** großer Ein/Aus-Knopf, Helligkeit bzw. Stufe, Zeitleiste, Einschaltdauer heute.
- **Sensoren mit Zahlen:** Kurve über 24 Stunden, Tiefst-, Höchst- und Durchschnittswert.
- **Rollos und Tore:** Öffnen, Stopp, Schließen, Position, Zeitleiste.
- **Medien:** Cover, Steuerung, Lautstärke, Quellen.
- **Kamera:** großes Livebild (alle 2 Sekunden neu).
- **Szenen, Skripte, Tasten:** Ausführen. **Auswahlfelder:** Optionen als Knöpfe. **Zahlen:** Schieberegler mit −/+.
- Alles andere: Zustand und letzte Änderungen.

Unten führt „Mehr in Home Assistant“ zum normalen HA-Fenster. Mit `native_details: true` öffnet die Karte überall wieder das HA-Fenster.

## Heizungsfenster

Ein Tipp auf eine Heizungskachel (oder auf eine Heizung in der Übersicht) öffnet ein Fenster mit Ist- und Solltemperatur, −/+ für den Sollwert, Tiefst- und Höchstwert der letzten 24 Stunden und einer Kurve über 24 Stunden (Ist, Soll, Heizphasen). Meldet das Thermostat `hvac_action`, kommen Heizzeit heute, über 7 Tage und Heizstunden pro Tag dazu. Offensichtliche Messfehler (mehr als 12 °C neben dem Median) werden ausgeblendet.

## Demo-Modus

Mit `demo_states` zeigt die Karte erfundene Zustände statt der echten. Schalten wirkt dann nur im Browser. So lässt sich das Dashboard ausprobieren oder für Screenshots vorführen, ohne echte Daten zu zeigen. Eine vollständige Demo mit erfundenem Haus steht in [`demo/demo.yaml`](demo/demo.yaml). Den Inhalt als Karte in eine Panel-Ansicht einfügen.

```yaml
demo_states:
  light.wohnzimmer: { state: "on", attributes: { brightness: 200, supported_color_modes: [brightness] } }
  binary_sensor.fenster_bad: { state: "on", since_min: 18, attributes: { device_class: window } }
  sensor.pv_leistung: { state: "3420", attributes: { unit_of_measurement: W } }
```

`since_min` legt fest, seit wie vielen Minuten der Zustand besteht. Die Wettervorhersage wird im Demo-Modus erzeugt.

## Lizenz

MIT. Angeregt vom Look von [Flatwhite](https://github.com/flatwhiteflow/flatwhite-ha), aber eigener Code.
