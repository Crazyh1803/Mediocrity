# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 scaffold is in place: plain HTML5 Canvas + classic-script JS app (`index.html`, `styles.css`, `js/config.js`, `js/main.js`) with responsive Portrait/Landscape DPR layout, graceful texture loading + procedural fallbacks, and a fixed-timestep update/render loop.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`) and full-viewport responsive Canvas with `devicePixelRatio` scaling (`MAX_DPR = 2`).
- Graceful loading of `assets/generated/backdrop.png` and `assets/generated/wood_grain.png` with procedural Canvas fallbacks.
- Fixed 60 Hz timestep accumulator loop (`js/main.js`) with optional module hooks (`Physics`, `Renderer`, `Input`, `HUD`) and a fallback scene preview.
- Starter UI copy drafted in `notes/ui_copy.md`.

## Broken or unfinished
- Core physics (`js/physics.js`), custom renderer (`js/renderer.js`), pointer/touch input (`js/input.js`), data + HUD (`js/data.js`, `js/hud.js`), and physics tests (`tests/physics.test.js`) are not implemented yet.

## Next
- Step 5: Implement deterministic seesaw torque physics and soft reset in `js/physics.js` and load it before `js/main.js` in `index.html`.

## Watch out for
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png
- #159 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: gemini, done
- #158 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: claude_code, failed
