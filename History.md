1.8.0 - unreleased
==================

  * Status now also shows the time of the last change and write errors;
    can be turned off per node with 'Show status' (on by default, also
    for existing nodes) (#41)


1.7.2 - unreleased
==================

  * Publish state changes even if saving the state file fails; log write
    errors once and log recovery (#32)


1.7.1 - 11/29/2026
==================

  * Clear error instead of TypeError when global 'state' is already used (#8)
  * German README (README.de.md); README typo fixes
  * German help texts in the editor
  * Help: msg.topic documented, get-shared-state intro reflects Fire On,
    typo fixes

1.7.0 - 11/26/2026
==================

  * Fixed listener leak on partial deploys (#16, #25)
  * Ignore undefined values instead of crashing (#18, #26)
  * New Persist option (off / on / on + backup) with atomic writes,
    backup recovery and .corrupt preservation (#13, #27)
  * Every change is persisted; saveInterval only rate-limits history
    ("History interval")
  * Removed lodash, mkdirp, is-valid-var-name; CI moved to GitHub Actions
  * Added engines (node >=14) and node-red.version (>=3.0.0); engines/node-red.version
    reflect the APIs used; CI covers Node 18/20/22 with Node-RED 4.
  * Added example flows (examples/basic.json, examples/persistence.json)
  * Package contents limited to lib/ and examples/ via "files"
  * npm audit --omit=dev: no findings

1.6.1 - 01/09/2022
==================

  * Fixed an "undefined" when reading ps from history and there isn't any… @colincoder

1.6.0 - 01/08/2022
==================

  * Added object clone on set and compare @colincoder
  * Added ability to fire only once @colincoder

1.5.1 - 09/01/2020
==================

  * Fixed boolean change misfire under certain conditions
    (see https://github.com/lorenwest/node-red-contrib-state/issues/5)

1.5.0 - 05/20/2020
==================

  * Added state label
  * Added data types with inbound type conversion
  * Added tags for classification

1.4.2 - 03/31/2020
==================

  * Fixed a history/persist issue #3

1.4.1 - 03/22/2020
==================

  * Moved is-valid-var-name from to dependencies

1.4.0 - 03/08/2020
==================

  * Publish animated gif
  * Assure state names are valid JS variables

1.3.1 - 02/26/2020
==================

  * Better documentation for set state node

1.3.0 - 02/26/2020
==================

  * Provide output for SET nodes
  * Initialize global state so it's always available

1.2.1 - 02/21/2020
==================

  * Improved documentation

1.2.0 - 02/03/2020
==================

  * Changed get/set node categories to 'common' for node-red 1.0.

1.1.0 - 02/02/2020
==================

  * Don't save state if history set to 0


1.0.0 - 01/31/2020
==================

  * Initial publish
