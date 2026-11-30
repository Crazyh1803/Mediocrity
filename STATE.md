# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 scaffold and deterministic seesaw torque physics (`js/physics.js`) are in place: classic-script HTML5 Canvas app with responsive Portrait/Landscape DPR layout, graceful texture fallbacks, fixed 60 Hz loop, torque simulation, zone detection, and soft reset.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `physics.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque `sum(m*x) + sum(m_crowd*x) - k*theta - c*omega`, tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops onto tilted beam, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset (zero-friction slide-off + fade, then 1.5s cubic ease back to `0 deg`).
- Starter UI copy drafted in `notes/ui_copy.md`.

## Broken or unfinished
- Custom renderer (`js/renderer.js`), pointer/touch input (`js/input.js`), data + HUD (`js/data.js`, `js/hud.js`), and Node physics tests (`tests/physics.test.js`) are not implemented yet.

## Next
- Step 6: Implement custom Canvas renderer (`js/renderer.js`) for the backdrop, fulcrum, wooden beam, Golden Mean amber bracket, and 3 Everyday Desk item shapes.

## Watch out for
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #164 Plan 159, step 5: Seesaw torque physics and soft reset: gemini, done; index.html, js/config.js, js/main.js +1 more
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png
- #159 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: gemini, done
- #158 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: claude_code, failed
