# Performance checks

Run the checks from the project root after installing the locked dependencies. The browser check uses the same Chromium executable and `CHROME_PATH` override as `npm run test:browser`.

```sh
npm run build
npm run perf
```

The command exits with a nonzero status if a budget is exceeded. Use `--report` to print the same results without failing on timing or size. Broken interaction checks still fail. The [budget definitions](scripts/perf/index.mjs) are the source of truth.

| Command | Scope |
| --- | --- |
| `npm run perf -- --only size` | Sum all files in the static build, gzip per file and gzip for HTML, CSS and JavaScript. Deployment checks these budgets. |
| `npm run perf -- --only map` | Time country picking and label placement in Node using the current source. No build or browser is needed. |
| `npm run perf -- --only browser --runs 9` | Measure startup, retained JavaScript heap, pan, zoom and history in nine fresh Chromium contexts. |
| `npm run perf -- --only mobile` | Measure startup and a touch drag at 390 × 844 with a 2× device scale factor and 4× CPU throttling in Chromium. |
| `npm run perf -- --compare ../previous` | Compare with a trusted checkout containing source and a built `dist/`. A saved static directory also works for size and browser comparisons. |

Use `--dist PATH` to measure a different static build. Source measurements always use the current project as the candidate. A comparison runs the previous checkout's Vite configuration when source is present. Browser samples alternate the order of the two builds. Only the candidate must meet the budgets.

## Measurement method

- The [map evaluator](scripts/perf/map.mjs) uses a fixed seed, 4,096 land and ocean queries, and 200 camera positions. It reports the median time per operation across nine batches of at least 30 ms. Label measurement uses fixed text widths to isolate placement from font loading.
- The [browser evaluator](scripts/perf/browser.mjs) uses a local Vite preview, reduced motion, an Australian flag and 1,000 existing results across all 249 country codes. The desktop viewport is 1366 × 800. Storage is prepared before navigation. The default is five runs. Values are medians, including the median of each run's p95 frame interval.
- Startup ends two animation frames after the map, decoded flag and fonts are ready. Transferred bytes sum same-origin encoded response bodies, including the atlas. This differs from the size of the full deployment, which can include files the browser never requests. Heap usage comes from Chromium after garbage collection.
- After startup the browser goes offline. With names enabled, the desktop scenario drags the map through the seam in 48 steps, resets the camera, then applies 24 wheel steps over Europe. The mobile scenario expands the map and uses 36 touch steps. It runs in an emulator, so measurements on physical devices will vary. The check counts camera changes, label attributes written and country paths retained at high zoom. Main-thread work uses Chromium's `TaskDuration` counter.
- History starts at 50 visible records. The check opens all 19 additional pages, verifies the row count and forces layout after each click. It measures the time to expand the table. The separate browser suite scrolls to the last row, switches language and checks the artwork offline.

Local timings depend on CPU load, power settings and the browser. Run comparisons on the same machine with spare CPU capacity. Only the deterministic size budgets run during deployment.

## Offline atlas

The Vite plugin projects all polygons at the original precision of 0.001 map units. Each ring stores its starting point and the count of following coordinate deltas. A gzip stream contains one JSON header line with the rings, bounds, colors, graticule, ocean captions and 4×3 flag artwork, followed by the high and low bytes of the signed 16-bit deltas in separate blocks. Grouping the bytes improves compression. The build rejects values outside that range. The browser reconstructs relative SVG paths once and keeps them available offline.

`npm test` compares the restored vertices with a fresh D3 projection and checks the spatial index against a full scan. `npm run test:browser` also exercises mouse, touch, pinch zoom, keyboard navigation, scoring, storage compatibility and both languages.

## Reference run

The comparison used commit `bf35688` and the optimized build on a Ryzen 9 7945HX, Node 26.15.1 and Chromium 159 on Linux. Each browser profile ran nine times per build. All 20 budgets passed in this run.

| Metric | Before | After | Budget at measurement |
| --- | ---: | ---: | ---: |
| Static build, B | 5,609,436 | 1,090,502 | 1,120,000 |
| Static build, gzip per file, B | 1,686,592 | 902,672 | 920,000 |
| HTML, CSS and JavaScript, gzip, B | 1,096,302 | 120,788 | 130,000 |
| Cold navigation response bodies, B | 1,097,156 | 903,719 | 920,000 |
| Desktop startup, ms | 376.1 | 125.9 | 200 |
| Desktop startup main-thread work, ms | 203.65 | 91.682 | 95 |
| Retained JS heap, B | 10,703,080 | 4,352,128 | 6,000,000 |
| Country lookup, µs | 5.143 | 0.235 | 0.5 |
| Label placement, µs | 26.7 | 8.576 | 18 |
| Main-thread work per drag step, ms | 3.129 | 1.602 | 1.8 |
| Drag frame interval, p95, ms | 16.8 | 16.7 | 25 |
| Label attribute writes per drag step | 116.521 | 2.292 | 8 |
| Main-thread work per zoom step, ms | 5.043 | 2.941 | 3.5 |
| Zoom frame interval, p95, ms | 16.7 | 16.7 | 25 |
| Country paths after zoom | 240 | 37 | 80 |
| History expansion to 1,000 records, ms | 466 | 46.7 | 90 |
| Mobile startup, ms | 856.6 | 370.6 | 600 |
| Mobile startup main-thread work, ms | 721.48 | 340.295 | 500 |
| Mobile main-thread work per drag step, ms | 5.608 | 3.88 | 8 |
| Mobile drag frame interval, p95, ms | 16.8 | 16.8 | 25 |

A second desktop measurement with a separate emulator running concurrently exceeded three budgets. Main-thread work reached 117.3 ms at startup, 2.24 ms per drag step and 4.37 ms per zoom step. Those times were still 53%, 35% and 22% lower than the original build under the same load. The p95 frame interval stayed at 16.8 ms.
