# EagleTap

An electrical design workbench for learning. It covers much of the ground of power system analysis, cable ampacity and cable sizing software, and shows the working behind each result.

**For learning only. Do not use it for real designs.**

## Open it

Download the repository (**Code > Download ZIP**), unzip it, and double-click `index.html`. There is nothing to install or build. Start with **Lessons and exercises** in the menu.

## What it does

- **Network:** draw a one-line diagram, then run balanced and unbalanced load flow, a 24-hour profile, short circuit, relay sequence, protection curves and review, arc flash (IEEE 1584-2018 or 2002), motor starting, transient stability, harmonics, outages, better settings and reliability.
- **Cables:** rate cables buried, in ducts, in air, in troughs and in tunnels, with cyclic, emergency and short-circuit ratings, a numerical ground model, crossings, magnetic fields and screen bonding.
- **Low voltage and other tools:** cable sizing with voltage drop and fault loop checks, cable schedules, earthing grids, overhead lines, distance protection, DC networks, motor models, and switching and lightning transients.
- **Study report:** a printable report of the studies you choose.
- **Learn:** lessons, exercises that check your network, a glossary and an accuracy page.

## Your work

The current network is kept in your browser as you go. **Projects** also saves named projects in the browser, and saves or opens project files. Clearing the site's data removes what the browser holds, so save a file to keep a copy.

## Known limits

- Low-voltage cable ratings are fitted curves, not the published tables.
- Short circuit follows IEC 60909 only, not ANSI C37. AWG sizes and NEC tables are not covered.
- The relay sequence covers overcurrent devices only. Transients are five ready-made cases, not free circuits.
- Pipe-type and submarine cables, layered soil for earthing grids, maps and live monitoring are not covered.
- The full list is on the app's accuracy page.
- The IEEE 80, IEEE 738, nine-bus and cable table reference values on the accuracy page were entered from memory and have not been checked against the printed standards.

## Code

| Folder | Contents |
| --- | --- |
| `engine/` | Calculations, with no page code: network, cable, protection, low voltage, earthing and line fields, unbalanced and dynamic studies, ground model, DC and transients |
| `ui/` | The pages, diagram editor, lessons and saved projects |
| `test/` | Checks |

The scripts are plain JavaScript loaded in order by `index.html`.

## Tests

With [Node.js](https://nodejs.org) installed:

```
npm install
npx playwright install chromium
npm test
```

`test/engines.js` checks the calculations against reference numbers and known answers. The other checks open every page, study and tool in a browser and look for errors, and test saving and opening projects. `test/ex.js`, `cab.js`, `misc.js` and `pp.js` print calculated values for comparison with references. `test/pp.py` solves the comparison network in pandapower.
