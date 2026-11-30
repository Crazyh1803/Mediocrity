# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 scaffold, deterministic seesaw torque physics (`js/physics.js`), hand-drawn Canvas renderer (`js/renderer.js`), and desktop/touch drop controls (`js/input.js`) are in place: classic-script HTML5 Canvas app with warm album-cover visuals, tilting 2.5D wooden beam, pulsing Golden Mean bracket, 3 Everyday Desk item shapes, and one-handed drop aiming/switching.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `physics.js` -> `renderer.js` -> `input.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Starter UI copy drafted in `notes/ui_copy.md`.

## Broken or unfinished
- Starter data + minimalist HUD (`js/data.js`, `js/hud.js`) and permanent Node physics tests (`tests/physics.test.js`) are not implemented yet.

## Next
- Implement starter data + minimalist HUD (`js/data.js`, `js/hud.js`) and permanent Node physics tests (`tests/physics.test.js`).

## Watch out for
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #167 Plan 159, step 7: Desktop and touch drop controls: gemini, done; index.html, js/config.js, js/input.js +1 more
- #166 Plan 159, step 6: Beam, fulcrum, and placeholder object renderer: gemini, done; index.html, js/renderer.js
- #164 Plan 159, step 5: Seesaw torque physics and soft reset: gemini, done; index.html, js/config.js, js/main.js +1 more
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png
- #159 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: gemini, done
