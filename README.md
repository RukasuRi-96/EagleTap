# EagleTap

An electrical design workbench for learning. It covers much of the ground of power system analysis, cable ampacity and cable sizing software, and shows the working behind each result.

**For learning only. Do not use it for real designs.**

## Install it

EagleTap is a Windows program. It works without an internet connection.

1. Download the newest `EagleTap-Setup` file from [Releases](https://github.com/RukasuRi-96/EagleTap/releases/latest).
2. Run it and follow the steps. Installing just for yourself needs no administrator rights.
3. Windows may show "Windows protected your PC", because the installer is not signed with a paid certificate. Choose **More info**, then **Run anyway**.

Start with **Help > Lessons and exercises**. To update, install the newer version over the old one; your projects stay. Remove EagleTap from Windows **Settings > Apps**.

## What it does

- **Network:** draw a one-line diagram, then run load flow, short circuit, motor starting, harmonics, arc flash and protection studies.
- **Cables:** rate buried, ducted and in-air cables, including cyclic, transient and short-circuit ratings.
- **Low voltage and other tools:** cable sizing with voltage drop and fault loop checks, cable schedules, earthing grids and overhead lines.
- **Learn:** lessons, exercises that check your network, a glossary and an accuracy page.

## Your work

Projects are `.eagletap` files. Use **File > Open**, **Save** and **Save as**, double-click a project in Explorer, or drop one on the window. EagleTap asks before it drops unsaved changes, and brings unsaved work back after a crash. Files saved by the earlier browser version (`.eagletap.json`) open too.

**File > Save page as PDF** and **Print** produce a copy of the page on screen. Result tables export as CSV.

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
| `desktop/` | The Windows program around the pages: window, menus, files and printing |
| `test/` | Checks |

The scripts are plain JavaScript loaded in order by `index.html`.

## Build and test

With [Node.js](https://nodejs.org) installed:

```
npm install
npx playwright install chromium
npm test
npm run test:desktop
```

`npm start` runs the program from the source, and `npm run dist` builds the installer into `dist/` on Windows. `index.html` also opens in a browser, with projects kept in browser storage.

These checks open every page, study and tool in a browser and look for errors, and test saving and opening projects. `test/ex.js`, `cab.js`, `misc.js` and `pp.js` print calculated values for comparison with references. `test/pp.py` solves the comparison network in pandapower.

## Releases

GitHub Actions builds the installer on Windows for every pull request, installs it, tests the installed copy and removes it again. Each merge into `main` publishes a new release.
