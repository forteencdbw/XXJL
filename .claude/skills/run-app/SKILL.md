---
name: run-app
description: Launch the Phaser xianxia-tavern game's Vite dev server and drive it with a headless browser to verify a change actually works (not just builds). Use when asked to run, verify, or screenshot this game, or before reporting a gameplay/UI change as done for anything beyond a trivial text/style tweak.
---

# Running & verifying this game

This is a Phaser 3 + Vite + TypeScript game (see `GLOSSARY.md`, `docs/adr/`). Verification
means actually driving the running game in a browser, not just `npm run build` passing.

## Dev server

```bash
NO_COLOR=1 npm run dev > /tmp/vite.log 2>&1 &   # Vite picks the first free port from 5173
timeout 20 bash -c 'until grep -q "Local:" /tmp/vite.log; do sleep 1; done'
PORT=$(grep -oE 'localhost:[0-9]+' /tmp/vite.log | head -1 | cut -d: -f2)
echo "http://localhost:${PORT}/"
```

`NO_COLOR=1` matters: Vite's ANSI codes split `Local:` and `localhost:5175`, so the
greps never match without it.

Read the port from the log, not from 5173: leftover servers routinely occupy 5173/5174
(another project's game may answer there), so Vite starts on 5175+. Paste that port into
the scripts below.

Stop by port: `netstat -ano | grep ":<port>" | grep LISTENING` then `taskkill //F //PID <pid>`
(Windows; `lsof`/`kill` don't exist in this git-bash environment). Always stop the old
server before `npm install` — Vite holds native binaries (esbuild/rollup) open and a
running install will emit (harmless but noisy) `EPERM` cleanup warnings otherwise.

## Driving it: no `chromium-cli`, no `playwright` — use `puppeteer-core`

This machine has neither `chromium-cli` nor `playwright` installed, and `npx playwright
--version` hangs indefinitely rather than failing fast. `puppeteer-core` is a committed
devDependency instead (no bundled Chromium download, works offline once installed) — it
drives whatever browser `scripts/find-browser.mjs` finds on the current machine (Chrome
first, Edge fallback; Windows-only paths for now, see the file's `shortcut:` comment if a
Mac/Linux dev machine ever joins).

Write a throwaway script (don't commit it — it's task-specific) in the repo root or `/tmp`:

```js
import puppeteer from "puppeteer-core";
import { findBrowserPath } from "./scripts/find-browser.mjs";

const browser = await puppeteer.launch({
  executablePath: findBrowserPath(),
  headless: "new",
  args: ["--no-sandbox", "--window-size=780,1360"],
  defaultViewport: { width: 760, height: 1320 },
});
const page = await browser.newPage();
page.on("pageerror", (err) => console.log("PAGEERROR:", err.message));

const PORT = 5175; // from /tmp/vite.log
await page.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
await page.screenshot({ path: "C:/Users/boendeng/shot.png" });
await browser.close();
```

Run with `node scripts/verify-tmp.mjs` (`.mjs` because `package.json` has `"type":
"module"`). Screenshots must go to an absolute Windows path outside the repo (e.g.
`C:/Users/<user>/...`) — writing to a freshly-created `/tmp/<newdir>/...` has failed here
before ("parent-directory symlink resolution changed").

## Layout / multi-viewport checks

`browser.newPage()` shares localStorage per origin, so a second page opens the first
page's save. Reset each viewport case before driving:

```js
await page.goto(url, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
```

For a viewport matrix, assert the layout instead of eyeballing screenshots:

```js
const info = await page.evaluate(() => {
  const c = document.querySelector("canvas").getBoundingClientRect();
  return {
    inner: [innerWidth, innerHeight],
    scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    canvas: [c.x, c.y, c.width, c.height],
  };
});
// scroll === inner (no hidden overflow); canvas fully inside the viewport
```

The user's screenshots may be cropped or letterboxed — reproduce the reported size with
`page.setViewport` instead of inferring canvas bounds from the image.

## Gotchas specific to this game

- **`document.body.innerText` is always empty.** Phaser renders everything to a `<canvas>`;
  there is no DOM text to read. Verify state by screenshot, not by querying the DOM.
- **Don't use `--virtual-time-budget` for single-shot `chrome --headless --screenshot`
  calls.** Phaser's `scene.time` runs off real `performance.now()`, which virtual time
  does not advance — you'll get a screenshot of the initial state no matter how large the
  budget is. Launch a persistent session (as above) and use real `await new
  Promise(r => setTimeout(r, ms))` waits instead.
- **Derive click coordinates from the live canvas rect, never by hand.** FIT scales the
  canvas, so local 720×1280 coordinates need the same scale factor; print the rect once and
  click through a helper:

  ```js
  const rect = await page.evaluate(() => {
    const c = document.querySelector("canvas").getBoundingClientRect();
    return { x: c.x, y: c.y, scale: c.width / 720 };
  });
  console.log("CANVAS", rect);
  const clickCanvas = (x, y) => page.mouse.click(rect.x + x * rect.scale, rect.y + y * rect.scale);
  ```

  A Phaser object at design `(x, y)` is clicked at screen `(rect.x + x * scale, rect.y + y * scale)`.
  Without the scale, clicks drift: 760-wide viewport is ×1.03, 320-wide is ×0.44.
  Hand-computing the centering margin has silently produced "clicks that do nothing"
  more than once. Text objects also only accept clicks inside their text bounds — a
  button's colored background is wider than its hit area.

- **A click with no observable change is not evidence.** After each click, screenshot or
  re-read a HUD value. If nothing changed, the click missed — do not conclude the feature
  is broken. Before changing any implementation, add a temporary `console.log` inside the
  handler and confirm whether the event arrives at all. Chasing a "broken button" that
  was never clicked is the most expensive failure mode in this repo.

- **Poll for state instead of sleeping through randomness.** Customers arrive on a random
  4–7s timer and seats fill/free unpredictably, so a fixed `wait()` lands before or after
  the window about half the time. Add a temporary log (or screenshot-check a visible
  condition) and poll until the state you need is true, then click. For money/branching
  changes, also verify the HUD numbers add up, not just that text appeared.
