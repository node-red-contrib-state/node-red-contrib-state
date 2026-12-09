🇩🇪 [Deutsche Version](README.de.md)

Shared state with persistence, notification, and history
========================================================

This contributes [Node-RED](http://nodered.org/) nodes for defining logical state,
sharing that state across nodes, tracking history, and triggering flows based on change.

![](https://github.com/node-red-contrib-state/node-red-contrib-state/blob/master/img/AnimatedExample.gif)

Shared state can be saved to disk, remaining stable across reboots of Node-RED. Whether it is saved
is set per state by the _Persist_ option (see _Shared State Storage_ below), independent of _History_.

## Logical State

State associated with a physical device is considered physical state. Logical state 
are computations such as "Person Is In The Room", usually a combination of physical
state and some computation.

Logical state helps with system understanding. "Person Is In The Room" may be the
combination of many physical and logical states, and can be used for example, 
in determining room HVAC profile.

These nodes provide a place to represent that logical state, share it with other
nodes, persist it, keep history, and provide state change triggers for flows.

## Why not just link nodes?

Link in/out nodes pass *events*: a message travels at the moment it is sent,
and then it is gone. Shared state holds a *value* that is there whenever you
need it. That makes a difference as soon as several flows depend on the same
thing:

| | Link in/out | Shared state |
|---|---|---|
| Current value on demand | No, only the next message | Yes, via `global.state` (function or Change node) |
| New or redeployed flow | Waits for the next event | get-shared-state sends the current value on startup, if the state has one (_Fire On_ set to _Initializing_ or _Both_; _Both_ is the default) |
| Repeated identical values | Every message is passed on | Only real changes trigger |
| Previous value, time of change | Track it yourself | `prev`, `timestamp`, `history` in every message |
| After a Node-RED restart | Nothing | Value restored (with _Persist_ on) |
| Wiring | Every sender knows its receivers | Senders and receivers only share a state name |

With a handful of states, links are fine. With dozens of sensors and many
flows reacting to them, link wiring gets hard to follow, and each flow ends up
keeping its own copy of "what is the current state". Shared state keeps that
in one place.

Typical uses in a home automation setup:

* **Window open** – set by the window contacts, read by the heating control,
  an alarm for windows left open too long, and a dashboard.
* **Garage door / front door status** – one state, used by notifications,
  lighting, and an "everything closed?" check at night.
* **Rain status** – set by a weather service or rain sensor, read by
  irrigation and by flows that warn about open roof windows.
* **Waste collection type** – set once a day from a calendar, read by
  displays and reminder flows whenever they need it.

## Data Typing

State nodes can specify data types offering inbound type conversions, min/max
limiting, and unit of measure awareness and conversion.

## Setting State

State is set by sending the value to the setState node in the _msg.payload_. The new state is
then made available to all mechanisms described in the _Getting State_ section below. It is
saved to disk only if the state node's _Persist_ option is on (see _Shared State Storage_):

- With _Persist_ off, the new state is available immediately.
- With _Persist_ on, the new state is available once it has been saved. If saving fails, the
  new state is still made available, the error is logged (Node-RED log and debug sidebar),
  and the file is brought up to date on the next save.

If data type is specified, setting state will assure the correct data type is represented.

State nodes with compatible units of measure can be chained for unit of measure conversion.

## Getting State

Once state is set using the _Setting State_ section above, the new state is
made available with the getState node and in the global state context.

### The getState Node

The getState node can be dropped onto any flow to trigger a message on initialization, and on
state change. The _msg.topic_ contains the state name, the _msg.payload_ contains the state value,
and the _msg.state_ object contains an object with the following structure 
`{value:value, prev:prev_value, timestamp:num, history:history, config:config}`, where the _history_ object
is an array of `{val:value, ts:num}` objects. Timestamps are milliseconds from the Unix epoch
because they serialize nicely, they work well for `Date()` construction, and they simplify
computing durations between timestamps. The `config` element is the state configuration, containing
any metadata defined on the state node such as data type, unit of measure, etc.

### Node Status

With _Show status_ checked (the default, also for nodes from earlier versions), getState and
setState nodes show the current value (with the unit abbreviation, if any) and the time of the last
change below the node, e.g. `21.5 C · 14:03:22`, or `2026-12-08 18:30` for a change on an earlier
day. Long values and objects (as JSON) are shortened to about 25 characters; unit and time are
always shown in full. A grey ring _no value_ means the state has no value yet; a red ring _write
failed_ means the state file can't be written, until a write succeeds again. Uncheck _Show status_
to turn the status off for a node. Node-RED can also hide the status of all nodes under _Settings →
View_.

### Shared State with Global Context

The global context object contains a _state_ element - an object containing the current state 
and history for all state elements in all flows. This is available for all function and
custom nodes needing to use logical state to perform their task.

The keys in the _state_ object are the state names, and the values are the same structure
as the _msg.state_ object defined in the getState node above.

The global context key _state_ is reserved for this: if your flows already use it for a
non-object value (e.g. `global.set("state", 0)`), the shared-state nodes log an error and leave
your value untouched, and get/set nodes keep working, but shared states are then not available
via `global.get("state")`.

An example using the function node:

```
let isRoomOccupied = global.get("state").isRoomOccupied.value;
```

Another useful way to obtain shared state is to add it to a message using the _Change_ node:

![](https://raw.githubusercontent.com/node-red-contrib-state/node-red-contrib-state/master/img/ChangeNode.png)

## Shared State Storage

Each shared state node has a _Persist_ option that controls whether its value and history are saved
onto the filesystem:

| Persist | Behavior |
|---|---|
| Off | State and history are kept in memory only and nothing is written to disk. An existing state file is still loaded on startup. |
| On | State and history are saved on each state change. The file is written atomically: the new content goes to `<name>.tmp`, is flushed to disk and then renamed over `<name>`, so a crash or power loss never leaves a half-written state file. |
| On, keep backup file | As _On_, and after each save the same content is also written (atomically) to `<name>.bkp`. On startup, if `<name>` is missing or not valid JSON and `<name>.bkp` is valid, the state is restored from the backup, `<name>` is rewritten from it and a warning is logged. A `<name>` that is not valid JSON is kept as `<name>.corrupt`. |

New state nodes default to _On_. A backup file is only kept when you select it.

State nodes created with an earlier version of this package don't have the _Persist_ option yet. They
behave as before: _On_ if _History_ is greater than 0, otherwise _Off_. The editor shows that value when
you open the node. _History_ no longer controls whether state is saved; it only sets how many history entries
are kept.

Leftover `<name>.tmp` and `<name>.bkp.tmp` files from an interrupted write are removed on startup.

The _History interval_ (ms, config key `saveInterval`) rate-limits recording history: a new history entry is only added if at least
this much time has passed since the previous one. It does not affect saving; with _Persist_ on, every state
change is written to disk. A missing, empty or invalid value is treated as 0, meaning every state change is
recorded in history.

Each state is written to a file in a _./shared-state_ directory. This path is relative to the current
working directory of the Node-RED process, which is not necessarily the Node-RED user directory
(_userDir_). If that isn't a good place to save state on your system, the global context _sharedStateDir_
value can be used to override this default, for example with an absolute path.

This can be placed in the _settings.js_ file under the _functionGlobalContext_ property.

Example settings.js:

```
  functionGlobalContext: {
    sharedStateDir: '/opt/data/node-red-shared-state'
  },
```

See the 
[Global Context](https://nodered.org/docs/user-guide/writing-functions#global-context) 
discussion for further information.

## Examples

The [examples](examples) directory contains flows you can import with _Import_ in the Node-RED menu
(or from _Import → Examples → node-red-contrib-state_ once the package is installed):

* [basic.json](examples/basic.json): an inject node sets the shared state `exampleCounter` through a
  set-shared-state node, and a get-shared-state node sends every change to a debug node. _Persist_ is
  _Off_, so nothing is written to disk.
* [persistence.json](examples/persistence.json): the shared state `examplePersisted` with _Persist_ set to
  _On, keep backup file_ and _History_ 5. Every change is saved to `examplePersisted` and
  `examplePersisted.bkp`, and the debug node shows `msg.state.history`. After a restart of Node-RED the
  value and history are restored.
* [global-context.json](examples/global-context.json): the shared state `exampleRoomOccupied` is read from
  the global context on every change, once by a function node with
  `global.get("state").exampleRoomOccupied.value` and once by a change node that sets `msg.occupied` from
  `global.state.exampleRoomOccupied.value`. Both send the value to a debug node.
* [units.json](examples/units.json): `exampleTempC` (unit C) is passed through a get-shared-state node to
  the set-shared-state node of `exampleTempF` (unit F, precision 1). Because the message carries the source
  unit in `msg.state.config`, the value is converted, for example 21.5 C to 70.7 F.
* [logical-state.json](examples/logical-state.json): a function node derives the logical state
  `examplePersonInRoom` from the physical states `exampleMotion` and `exampleDoorOpen` (motion detected
  while the door is closed), and a get-shared-state node sends it to a debug node.

All examples except _persistence.json_ use _Persist_ _Off_ and write nothing to disk.

## See Also

* [Representing Binary State with Confidence](https://github.com/node-red-contrib-state/node-red-contrib-state/wiki/Binary-State-with-External-Validation)

## Installation

1. Open the Node-RED editor
1. Select the _Manage palette_ menu item
1. Select the _Install_ tab
1. Enter `node-red-contrib-state` into the search
1. Press the `install` button for this module

## License

MIT License. See [LICENSE.txt](https://raw.githubusercontent.com/node-red-contrib-state/node-red-contrib-state/master/LICENSE.txt) for more details.
