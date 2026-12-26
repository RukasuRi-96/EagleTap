# EagleTap

An electrical design workbench for learning. It covers much of the ground of power system analysis, cable ampacity and cable sizing software, and shows the working behind each result.

**For learning only. Do not use it for real designs.**

## Open it

Download the repository (**Code > Download ZIP**), unzip it, and double-click `index.html`. There is nothing to install or build. Start with **Lessons and exercises** in the menu.

## What it does

- **Network:** draw a one-line diagram, then run load flow, short circuit, motor starting, harmonics, arc flash and protection studies.
- **Cables:** rate buried, ducted and in-air cables, including cyclic, transient and short-circuit ratings.
- **Low voltage and other tools:** cable sizing with voltage drop and fault loop checks, cable schedules, earthing grids and overhead lines.
- **Learn:** lessons, exercises that check your network, a glossary and an accuracy page.

## Your work

The current network is kept in your browser as you go. **Projects** also saves named projects in the browser, and saves or opens project files. Clearing the site's data removes what the browser holds, so save a file to keep a copy.

## Known limits

- Arc flash uses IEEE 1584-2002, not the 2018 edition.
- Low-voltage cable ratings are fitted curves, not the published tables.
- Load flow is balanced AC only.
- Cables in tunnels, electromagnetic transients and AWG sizes are not covered.
- The IEEE 80, IEEE 738 and cable table reference values on the accuracy page were entered from memory and have not been checked against the printed standards.

## Code

| Folder | Contents |
| --- | --- |
| `engine/` | Calculations, with no page code: network, cable, protection, low voltage, and earthing and line fields |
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

These checks open every page, study and tool in a browser and look for errors, and test saving and opening projects. `test/ex.js`, `cab.js`, `misc.js` and `pp.js` print calculated values for comparison with references. `test/pp.py` solves the comparison network in pandapower.
