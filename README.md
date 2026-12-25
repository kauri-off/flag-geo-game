# Flag Geo

Find the country that matches the flag on an interactive world map. The game runs in English or Russian. The production build includes the map, flags, fonts and translations. Play continues without a connection once the page loads. The browser needs native gzip support through `DecompressionStream`.

## Play

- **Practice** runs indefinitely. By default, new players have unlimited time and hidden country names. The map menu filters the deck by region, area and UN membership. The tag button toggles country names.
- **Challenge** offers 1–500 rounds, one to three attempts and an optional time limit. A correct answer within three seconds earns 1,000 points. Points then decrease linearly to 100 at the deadline, or at 15 seconds for untimed games. Wrong and skipped answers earn zero.
- **History** keeps the latest 1,000 rounds in the browser. Review results by mode and see frequently missed flags after three encounters. Average and best times count correct answers only.

Click or tap a country to answer. In confirmation mode, choose a country and press Space or the confirmation button. The timer submits any pending selection at the deadline. After the reveal, click the flag or country name to locate the answer, then press Space for the next round.

Press F to toggle the full-screen map or Escape to exit it. Drag to pan and use the wheel, pinch gesture or zoom controls to change scale. The map wraps horizontally. The selection radius for ocean taps, sound, timer, confirmation mode and map preferences are in Settings.

Each game has its own shuffled deck. The clock pauses when the tab is hidden, a dialog is open or the player switches screens. Settings and history survive reloads using the original storage keys. Active games last for the current page session.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check TypeScript, JavaScript and React hooks |
| `npm run typecheck` | Check types |
| `npm test` | Test game rules, map interactions and scoring |
| `npm run build` | Type-check and create the static site in `dist/` |
| `npm run test:browser` | Test desktop and mobile layouts, gestures and every offline flag in headless Chromium |
| `npm run perf` | Check the built site, map algorithms and browser performance against [performance budgets](PERFORMANCE.md) |
| `npm run preview` | Serve the built site |
| `npm run gen-data` | Rebuild country metadata, localized names and map data |
| `npm run gen-flag-twins` | Rebuild groups of flags with identical artwork |
| `npm run check-flag-twins` | Verify generated groups match installed artwork |

Run `npm run build` before browser tests or performance checks. Both commands manage their own local preview. Set `CHROME_PATH` to the browser executable if Chromium or Chrome is outside the standard Linux paths and Playwright has no bundled browser.

## Structure

- `src/game/engine.ts` defines match state, commands and transitions. Pass a timestamp and optionally a random source to reproduce a game in tests.
- `src/store/local.ts` runs a local match, schedules deadlines and emits history and sound events. `src/store/storage.ts` reads and writes browser preferences and results.
- `src/components/Board.tsx` consumes a round view, statistics and callbacks. The current target ID is exposed in the view only after resolution. A future remote controller can supply the same props and own the clock, sequence and scoring.
- `src/map/project.ts` projects Natural Earth data during the build. `scripts/atlas.mjs` bundles the geometry and flag artwork in one preloaded file. `src/map/world.ts` decodes it once, and `WorldMap` renders the visible regions as SVG.
- `src/i18n/` contains the interface and localized country names. Numeric ISO codes link the map and country metadata.

The deck contains 229 countries and territories, including 193 UN members. Territories sharing identical flag artwork retain one playable representative. Indonesia and Monaco are both playable and accepted for either flag.
