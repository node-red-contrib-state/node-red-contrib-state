> Deutsche Übersetzung der README. Bei Abweichungen gilt die [englische Fassung](README.md).

Gemeinsamer Zustand mit Persistenz, Benachrichtigung und Historie
=================================================================

Dieses Paket stellt [Node-RED](http://nodered.org/)-Nodes bereit, mit denen sich logischer Zustand
definieren, zwischen Nodes teilen und mit Historie verfolgen lässt. Änderungen des Zustands können
Flows auslösen.

![](https://github.com/node-red-contrib-state/node-red-contrib-state/blob/master/img/AnimatedExample.gif)

Gemeinsamer Zustand kann im Dateisystem gespeichert werden und bleibt so über Neustarts von Node-RED
hinweg erhalten. Ob ein Zustand gespeichert wird, legt die Option _Persist_ für jeden Zustand einzeln fest
(siehe _Speicherung des gemeinsamen Zustands_ weiter unten), unabhängig von _History_.

## Logischer Zustand

Zustand, der zu einem physischen Gerät gehört, gilt als physischer Zustand. Logischer Zustand ist das
Ergebnis einer Berechnung wie „Person ist im Raum“, meist eine Kombination aus physischen Zuständen und
etwas Logik.

Logischer Zustand macht ein System verständlicher. „Person ist im Raum“ kann sich aus vielen physischen und
logischen Zuständen zusammensetzen und beispielsweise bestimmen, welches Heizungs- und Lüftungsprofil für
den Raum gilt.

Diese Nodes bieten einen Ort, an dem dieser logische Zustand abgebildet, mit anderen Nodes geteilt,
gespeichert und mit Historie versehen wird, und sie lösen bei Zustandsänderungen Flows aus.

## Warum nicht einfach Link-Nodes?

Link-in/out-Nodes übertragen *Ereignisse*: Eine Nachricht ist in dem Moment unterwegs, in dem sie gesendet
wird, und danach ist sie weg. Gemeinsamer Zustand hält dagegen einen *Wert*, der jederzeit verfügbar ist.
Das macht einen Unterschied, sobald mehrere Flows von derselben Sache abhängen:

| | Link in/out | Gemeinsamer Zustand |
|---|---|---|
| Aktueller Wert bei Bedarf | Nein, nur die nächste Nachricht | Ja, über `global.state` (Function- oder Change-Node) |
| Neuer oder neu deployter Flow | Wartet auf das nächste Ereignis | get-shared-state sendet beim Start den aktuellen Wert, sofern der Zustand einen hat (_Fire On_ auf _Initializing_ oder _Both_; Standard ist _Both_) |
| Wiederholte gleiche Werte | Jede Nachricht wird weitergegeben | Nur echte Änderungen lösen aus |
| Vorheriger Wert, Zeitpunkt der Änderung | Muss selbst verwaltet werden | `prev`, `timestamp`, `history` in jeder Nachricht |
| Nach einem Neustart von Node-RED | Nichts | Wert wiederhergestellt (mit _Persist_ an) |
| Verdrahtung | Jeder Sender kennt seine Empfänger | Sender und Empfänger teilen nur einen Zustandsnamen |

Bei einer Handvoll Zustände sind Links völlig in Ordnung. Bei Dutzenden Sensoren und vielen Flows, die
darauf reagieren, wird die Link-Verdrahtung schnell unübersichtlich, und jeder Flow führt am Ende seine
eigene Kopie von „Was ist gerade der Zustand?“. Gemeinsamer Zustand hält das an einer Stelle.

Typische Einsätze in der Hausautomation:

* **Fenster offen** – gesetzt von den Fensterkontakten, gelesen von der Heizungssteuerung, einem Alarm für
  zu lange geöffnete Fenster und einem Dashboard.
* **Status von Garagentor oder Haustür** – ein Zustand, genutzt von Benachrichtigungen, der Beleuchtung und
  einer nächtlichen Prüfung „Alles zu?“.
* **Regenstatus** – gesetzt von einem Wetterdienst oder Regensensor, gelesen von der Bewässerung und von
  Flows, die vor offenen Dachfenstern warnen.
* **Art der Müllabfuhr** – einmal täglich aus einem Kalender gesetzt, gelesen von Anzeigen und
  Erinnerungs-Flows, wann immer sie ihn brauchen.

## Datentypen

Für State-Nodes lässt sich ein Datentyp festlegen. Damit werden eingehende Werte in den passenden Typ
umgewandelt, auf Minimum und Maximum begrenzt und bei Bedarf in andere Maßeinheiten umgerechnet.

## Zustand setzen

Ein Zustand wird gesetzt, indem der Wert in _msg.payload_ an den setState-Node gesendet wird. Der neue
Zustand steht dann über alle Wege bereit, die im Abschnitt _Zustand abfragen_ beschrieben sind. Im Dateisystem
gespeichert wird er nur, wenn die Option _Persist_ des State-Nodes aktiviert ist (siehe
_Speicherung des gemeinsamen Zustands_):

- Mit _Persist_ aus steht der neue Zustand sofort zur Verfügung.
- Mit _Persist_ an steht der neue Zustand zur Verfügung, sobald er gespeichert wurde. Schlägt das Speichern
  fehl, steht der neue Zustand trotzdem zur Verfügung, der Fehler wird protokolliert (Node-RED-Log und
  Debug-Seitenleiste), und die Datei wird beim nächsten Speichern auf den aktuellen Stand gebracht.

Ist ein Datentyp festgelegt, sorgt das Setzen des Zustands dafür, dass der Wert diesen Datentyp hat.

State-Nodes mit kompatiblen Maßeinheiten lassen sich hintereinanderschalten, um Werte in eine andere
Maßeinheit umzurechnen.

## Zustand abfragen

Sobald ein Zustand wie im Abschnitt _Zustand setzen_ beschrieben gesetzt wurde, steht der neue Zustand über
den getState-Node und im globalen Kontext bereit.

### Der getState-Node

Der getState-Node kann in jeden Flow gezogen werden und sendet bei der Initialisierung und bei jeder
Zustandsänderung eine Nachricht. _msg.topic_ enthält den Namen des Zustands, _msg.payload_ den Wert, und
_msg.state_ ein Objekt mit folgendem Aufbau:
`{value:value, prev:prev_value, timestamp:num, history:history, config:config}`. Dabei ist _history_ ein
Array aus `{val:value, ts:num}`-Objekten. Zeitstempel sind Millisekunden seit der Unix-Epoche, weil sie sich
gut serialisieren lassen, sich direkt mit `Date()` verwenden lassen und die Berechnung von Zeitspannen
zwischen zwei Zeitstempeln vereinfachen. Das Element `config` ist die Konfiguration des Zustands und enthält
alle Metadaten, die am State-Node festgelegt sind, etwa Datentyp oder Maßeinheit.

### Statusanzeige

Ist _Show status_ angehakt (Standard, auch bei Nodes aus früheren Versionen), zeigen getState- und
setState-Nodes unter dem Node den aktuellen Wert (mit dem Kürzel der Maßeinheit, falls vorhanden) und die Zeit
der letzten Änderung, z. B. `21.5 C · 14:03:22`, bzw. `2026-12-08 18:30` bei einer Änderung an einem früheren
Tag. Lange Werte und Objekte (als JSON) werden auf etwa 25 Zeichen gekürzt; Einheit und Zeit werden immer
vollständig angezeigt. Ein grauer Ring _no value_ bedeutet, dass der Zustand noch keinen Wert hat; ein roter
Ring _write failed_, dass die Zustandsdatei nicht geschrieben werden kann – bis ein Schreibvorgang wieder
gelingt. Ohne Haken bei _Show status_ zeigt der Node keinen Status. Node-RED kann die Statusanzeige aller
Nodes zusätzlich unter _Einstellungen → Ansicht_ ausblenden.

### Gemeinsamer Zustand im globalen Kontext

Der globale Kontext enthält ein Element _state_ – ein Objekt mit dem aktuellen Zustand und der Historie
aller Zustände aus allen Flows. Es steht allen Function-Nodes und eigenen Nodes zur Verfügung, die
logischen Zustand für ihre Aufgabe benötigen.

Die Schlüssel im Objekt _state_ sind die Namen der Zustände, die Werte haben denselben Aufbau wie das oben
beim getState-Node beschriebene Objekt _msg.state_.

Der Schlüssel _state_ im globalen Kontext ist dafür reserviert: Verwenden Flows ihn bereits für einen Wert,
der kein Objekt ist (z. B. `global.set("state", 0)`), protokollieren die shared-state-Nodes einen Fehler und
lassen diesen Wert unverändert; get- und set-Nodes funktionieren weiter, die gemeinsamen Zustände sind dann
aber nicht über `global.get("state")` erreichbar.

Ein Beispiel mit dem Function-Node:

```
let isRoomOccupied = global.get("state").isRoomOccupied.value;
```

Eine weitere praktische Möglichkeit ist, den gemeinsamen Zustand mit dem _Change_-Node in eine Nachricht zu
übernehmen:

![](https://raw.githubusercontent.com/node-red-contrib-state/node-red-contrib-state/master/img/ChangeNode.png)

## Speicherung des gemeinsamen Zustands

Jeder shared-state-Node hat die Option _Persist_, die festlegt, ob Wert und Historie im Dateisystem
gespeichert werden:

| Persist | Verhalten |
|---|---|
| Off | Zustand und Historie werden nur im Speicher gehalten, auf den Datenträger wird nichts geschrieben. Eine vorhandene Zustandsdatei wird beim Start trotzdem geladen. |
| On | Zustand und Historie werden bei jeder Zustandsänderung gespeichert. Die Datei wird atomar geschrieben: Der neue Inhalt geht zunächst nach `<name>.tmp`, wird auf den Datenträger geschrieben und dann in `<name>` umbenannt. So hinterlässt ein Absturz oder Stromausfall nie eine halb geschriebene Zustandsdatei. |
| On, keep backup file | Wie _On_; zusätzlich wird nach jedem Speichern derselbe Inhalt (ebenfalls atomar) nach `<name>.bkp` geschrieben. Fehlt `<name>` beim Start oder enthält es kein gültiges JSON, während `<name>.bkp` gültig ist, wird der Zustand aus der Sicherung wiederhergestellt, `<name>` daraus neu geschrieben und eine Warnung protokolliert. Ein `<name>` mit ungültigem JSON bleibt als `<name>.corrupt` erhalten. |

Neue State-Nodes stehen standardmäßig auf _On_. Eine Sicherungsdatei wird nur angelegt, wenn diese Option
ausdrücklich gewählt ist.

State-Nodes, die mit einer früheren Version dieses Pakets angelegt wurden, haben die Option _Persist_ noch
nicht. Sie verhalten sich wie bisher: _On_, wenn _History_ größer als 0 ist, sonst _Off_. Der Editor zeigt
diesen Wert an, wenn der Node geöffnet wird. _History_ entscheidet nicht mehr darüber, ob ein Zustand
gespeichert wird; die Option legt nur noch fest, wie viele Einträge die Historie behält.

Übrig gebliebene Dateien `<name>.tmp` und `<name>.bkp.tmp` aus einem unterbrochenen Schreibvorgang werden
beim Start entfernt.

Das _History interval_ (in ms, Konfigurationsschlüssel `saveInterval`) begrenzt, wie oft Historie aufgezeichnet wird: Ein
neuer Eintrag kommt nur hinzu, wenn seit dem vorherigen mindestens diese Zeit vergangen ist. Auf das
Speichern hat es keinen Einfluss; mit _Persist_ an wird jede Zustandsänderung im Dateisystem
gespeichert. Ein fehlender, leerer oder ungültiger Wert gilt als 0, d. h. jede Zustandsänderung wird in der
Historie erfasst.

Jeder Zustand wird in eine eigene Datei im Verzeichnis _./shared-state_ geschrieben. Dieser Pfad ist relativ
zum aktuellen Arbeitsverzeichnis des Node-RED-Prozesses, das nicht unbedingt das Benutzerverzeichnis von
Node-RED (_userDir_) ist. Ist das auf dem eigenen System kein geeigneter Speicherort, lässt sich der
Standard über den Wert _sharedStateDir_ im globalen Kontext überschreiben, zum Beispiel mit einem absoluten
Pfad.

Dieser Wert kann in der Datei _settings.js_ unter der Eigenschaft _functionGlobalContext_ eingetragen werden.

Beispiel für settings.js:

```
  functionGlobalContext: {
    sharedStateDir: '/opt/data/node-red-shared-state'
  },
```

Weitere Informationen bietet der Abschnitt
[Global Context](https://nodered.org/docs/user-guide/writing-functions#global-context)
in der Node-RED-Dokumentation.

## Beispiele

Das Verzeichnis [examples](examples) enthält Flows, die sich über _Import_ im Node-RED-Menü importieren
lassen (oder nach der Installation des Pakets über _Import → Examples → node-red-contrib-state_):

* [basic.json](examples/basic.json): Ein Inject-Node setzt über einen set-shared-state-Node den gemeinsamen
  Zustand `exampleCounter`, und ein get-shared-state-Node sendet jede Änderung an einen Debug-Node.
  _Persist_ steht auf _Off_, es wird also nichts auf den Datenträger geschrieben.
* [persistence.json](examples/persistence.json): Der gemeinsame Zustand `examplePersisted` mit _Persist_ auf
  _On, keep backup file_ und _History_ 5. Jede Änderung wird in `examplePersisted` und
  `examplePersisted.bkp` gespeichert, der Debug-Node zeigt `msg.state.history`. Nach einem Neustart von
  Node-RED werden Wert und Historie wiederhergestellt.
* [global-context.json](examples/global-context.json): Der gemeinsame Zustand `exampleRoomOccupied` wird bei
  jeder Änderung aus dem globalen Kontext gelesen – einmal von einem Function-Node mit
  `global.get("state").exampleRoomOccupied.value` und einmal von einem Change-Node, der `msg.occupied` aus
  `global.state.exampleRoomOccupied.value` setzt. Beide senden den Wert an einen Debug-Node.
* [units.json](examples/units.json): `exampleTempC` (Einheit C) wird über einen get-shared-state-Node an den
  set-shared-state-Node von `exampleTempF` (Einheit F, _precision_ 1 (eine Nachkommastelle)) weitergegeben. Da die Nachricht die
  Quelleinheit in `msg.state.config` mitführt, wird der Wert umgerechnet, zum Beispiel 21,5 C in 70,7 F.
* [logical-state.json](examples/logical-state.json): Ein Function-Node leitet den logischen Zustand
  `examplePersonInRoom` aus den physischen Zuständen `exampleMotion` und `exampleDoorOpen` ab (Bewegung
  erkannt, während die Tür geschlossen ist), und ein get-shared-state-Node sendet ihn an einen Debug-Node.

Alle Beispiele außer _persistence.json_ verwenden _Persist_ _Off_ und schreiben nichts auf den Datenträger.

## Siehe auch

* [Representing Binary State with Confidence](https://github.com/node-red-contrib-state/node-red-contrib-state/wiki/Binary-State-with-External-Validation)

## Installation

1. Node-RED-Editor öffnen
1. Menüpunkt _Manage palette_ wählen (in der deutschen Oberfläche _Palette verwalten_)
1. Reiter _Install_ wählen
1. `node-red-contrib-state` in die Suche eingeben
1. Bei diesem Modul auf `install` klicken

## Lizenz

MIT-Lizenz. Details siehe [LICENSE.txt](https://raw.githubusercontent.com/node-red-contrib-state/node-red-contrib-state/master/LICENSE.txt).
