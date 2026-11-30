# Task: Desktop and touch drop controls

Implement `js/input.js` for one-handed desktop and mobile controls per GDD section 7. Desktop: horizontal mouse movement slides a translucent ghostly drop-preview of the currently selected weight tier along the top drop-zone with a subtle alignment guide; Left-Click drops the item; mouse wheel or keys `1`, `2`, `3` switch between Light, Medium, and Heavy. Mobile/Touch: touch-and-drag anywhere on the playfield slides the ghost preview horizontally and lifting the finger drops the item, without interfering with HUD dock taps. Include brief drop debouncing so accidental double-drops do not occur.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 164: Plan 159, step 5: Seesaw torque physics and soft reset (gemini; done)
Asked: Implement `js/physics.js` (classic global namespace, no modules) for Mediocrity's deterministic 2D seesaw simulation per GDD section 3. Model beam coordinates normalized from `x = -1.0` to `+1.0` with fulcrum at `x = 0`, net torque `tau_net = sum(m_i * x_i) - k_spring * theta - c_damp * omega`, and angular acceleration `alpha = tau_net / I_beam` tuned for heavy, oiled-wood feel without jitter. Define the 3 Everyday Desk weight tiers (`Light m=1.5`, `Medium m=3.5`, `Heavy m=6.5`), falling drop physics that land items onto the tilted beam surface, zone detection (`|theta| <= 4.5 deg` Golden Mean, `4.5 < |theta| <= 18 deg` Drifting Slackers left / Overachievers right, `|theta| > 18 deg` Tipping Point), and Soft Reset (friction drops to zero, objects slide gently off the low end and fade out, then `theta` eases smoothly back to `0 deg` over 1.5 seconds with no Game Over screen).
Files changed: `STATE.md`, `index.html`, `js/config.js`, `js/main.js`, `js/physics.js`
Agent's report:
```
Implemented Mediocrity's deterministic 2D seesaw torque simulation and Soft Reset in `js/physics.js` using the classic global namespace (`Mediocrity.Physics`, `file://`-compatible with no modules or `fetch()`).

### What changed
- [js/physics.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/physics.js): Created the deterministic seesaw physics engine (`Mediocrity.Physics`) featuring:
  - Normalized beam coordinates `x ∈ [-1.0, +1.0]` with fulcrum at `x = 0`, torque equation `tau_net = sum(m_i * x_i) + sum(m_crowd * x_j) - k_spring * theta - c_damp * omega`, and symplectic Euler integration `alpha = tau_net / I_beam` with automatic substepping for large `dt`.
  - Everyday Desk weight tiers (`light: 1.5`, `medium: 3.5`, `heavy: 6.5`) via `WEIGHT_TIERS` and `getWeightTier()`.
  - Falling drop physics (`dropObject`, `placeObject`) where items fall under `DROP_GRAVITY`, exert zero torque in mid-air, land smoothly onto the tilted beam surface `y = -x * tan(theta)`, emit `'land'` events with `impactSpeed`, and track `age`/`lifespan`/`expired` for Milestone 2 cleanup.
  - Zone detection (`classifyZone`): `|theta| <= 4.5°` (`golden_mean`), `4.5° < |theta| <= 18°` (`slackers` left / `overachievers` right), and `|theta| > 18°` (`tipping`), plus Golden Mean `playtimeSeconds` ticking at `1.0x` and gently pausing while drifting or resetting.
  - Two-phase Soft Reset (`triggerSoftReset`): friction drops to `0`, resting/falling items and crowd entities slide off the low end and fade out into mist, and once cleared `theta` eases smoothly back to `0°` over `1.5s` via cubic ease-in-out with no Game Over state.
- [js/config.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/config.js): Tuned `DAMPING_C` to `12.6` (damping ratio `ζ ≈ 0.89` for heavy, oiled-wood feel without bounce or jitter) and added `MAX_TILT_DEG`/`MAX_TILT_RAD`, `DROP_START_Y`, `SETTLE_DURATION`, `SLIDE_INITIAL_SPEED`, and `SLIDE_FADE_DURATION`.
- [index.html](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/index.html): Loaded `js/physics.js` via classic `<script src>` between `js/config.js` and `js/main.js`.
- [js/main.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/main.js): Synced `state.playtimeSeconds` from `state.physics.playtimeSeconds` after each fixed-timestep physics update.
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md): Updated project status above `## Recent runs`.

### Verification
- Ran an automated Node `vm` verification script covering: `file://` classic-script compliance & load order, weight tier masses (`1.5`, `3.5`, `6.5`), zone boundary classification (`4.5°` / `18°`), torque/leverage/crowd sums, heavy oiled-wood damping stability, falling drops onto flat and tilted (`±10°`) beams, left/right Soft Reset slide-off + fade + exact `1.5s` ease back to `0°`, Golden Mean clock ticking/pausing, bit-for-bit determinism, and `js/main.js` integration — all checks passed.

### Left open
- Upcoming Milestone 1 steps: custom Canvas renderer (`js/renderer.js`), pointer/touch drop controls (`js/input.js`), starter copy data + minimalist HUD (`js/data.js`, `js/hud.js`), and the permanent Node test suite (`tests/physics.test.js`).
```

### Run 166: Plan 159, step 6: Beam, fulcrum, and placeholder object renderer (gemini; done)
Asked: Implement `js/renderer.js` matching the warm, grainy hand-drawn album-cover aesthetic of `Base Image.jpg`. Render the textured backdrop (with subtle analog grain/dust overlay), soft ground shadow, rounded dark wooden fulcrum, and thick tilting wooden balance beam (clipped `wood_grain.png` or procedural wood strokes with dark ink outline). Render the central glowing dotted/dashed amber Golden Mean bracket (`#F4C97A`) that pulses warmly while `|theta| <= 4.5 deg`, and render distinct hand-drawn-style placeholder shapes for the 3 Everyday Desk weight tiers (sticky note/paperclip, ceramic coffee mug, thick hardcover manual) that rotate with the beam, settle cleanly on landing, and slide/fade smoothly into mist during soft reset.
Files changed: `STATE.md`, `index.html`, `js/renderer.js`
Agent's report:
```
Implemented the warm, hand-drawn album-cover Canvas renderer in `js/renderer.js` (`Mediocrity.Renderer`) matching `Base Image.jpg` and wired it into `index.html` using classic `file://`-compatible script loading.

### What changed
- [js/renderer.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/renderer.js): Created the full scene renderer (`Mediocrity.Renderer`) with:
  - **Backdrop & analog grain**: Draws `assets/generated/backdrop.png` (or terracotta → oatmeal → sage gradient fallback), repeating analog grain overlay, sparse vinyl dust flecks, soft edge vignette, and an ultra-light unifying top grain pass.
  - **Soft ground shadow**: Tilt-responsive diffused charcoal shadow with procedural stipple grain and fulcrum contact occlusion.
  - **Rounded dark wooden fulcrum**: Carved dome block with clipped `wood_grain.png` (or procedural wood fibers), warm left highlight, right stipple shading, crown cast shadow, and `#1E1B18` ink outline.
  - **Thick 2.5D tilting wooden balance beam**: Tabletop-beveled plank rotating around the fulcrum with clipped `wood_grain.png` (or procedural walnut strokes), lighter top deck, deeper oiled-walnut front edge, center balance notch, and hand-drawn dark ink outlines.
  - **Golden Mean amber bracket (`#F4C97A`)**: Central glowing dotted/dashed square frame with back-aura that pulses warmly while `|theta| <= 4.5°` (outside soft reset) and smoothly dims into a quiet reference frame when drifting.
  - **3 Everyday Desk hand-drawn placeholder shapes** (also exposed via `Mediocrity.Renderer.drawItemShape` for upcoming HUD/input previews):
    - `light`: Curled sunlit amber sticky note with handwritten doodle lines and bent-wire metallic paperclip.
    - `medium`: Oatmeal glazed ceramic coffee mug with curved handle, dark coffee crema, and gentle calm steam wisps.
    - `heavy`: Thick terracotta hardcover manual with stacked cream pages, debossed amber spine bands, cover label, and peeking amber bookmark ribbon.
  - **Motion & transitions**: Continuous physics-to-screen mapping across falling (with vertical air streaks), landing (damped squash-settle + warm dust puffs), resting (rotating cleanly with the beam), and Soft Reset (slide wisps, warm oatmeal mist veil at the tipped edge, and smooth fade/dissolve into mist), plus hooks for upcoming `state.input` aim previews and `physics.crowd` silhouettes.
- [index.html](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/index.html#L16-L22): Loaded `js/renderer.js` via classic `<script src>` between `js/physics.js` and `js/main.js`.
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md): Updated project status sections above `## Recent runs`.

### Verification
- Ran an automated Node `vm` verification script checking `file://` classic-script compliance & load order, Golden Mean `4.5°` boundary & pulse behavior, Landscape (`1280×720`) and Portrait (`390×844`) layouts, asset and no-asset fallback paths, falling → landing continuity & settle animation, tilted beam + object rotation alignment, Soft Reset slide/fade/return transitions, standalone `drawItemShape` rendering for all 3 tiers, and balanced `ctx.save()`/`ctx.restore()` calls across every render path — all checks passed.

### Left open
- Upcoming Milestone 1 steps: pointer/touch drop controls (`js/input.js`), starter data + minimalist HUD (`js/data.js`, `js/hud.js`), and the permanent Node physics test suite (`tests/physics.test.js`).
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 scaffold, deterministic seesaw torque physics (`js/physics.js`), and hand-drawn Canvas renderer (`js/renderer.js`) are in place: classic-script HTML5 Canvas app with warm album-cover visuals, tilting 2.5D wooden beam, pulsing Golden Mean bracket, and 3 Everyday Desk item shapes.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `physics.js` -> `renderer.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, tilt-responsive stippled ground shadow, rounded dark walnut fulcrum, 2.5D wooden beam (clipped `wood_grain.png` or procedural wood strokes + ink outline), pulsing `#F4C97A` dotted/dashed Golden Mean bracket while `|theta| <= 4.5 deg`, and 3 Everyday Desk shapes (sticky note & paperclip, ceramic coffee mug, thick hardcover manual) with falling streaks, landing settle + dust puffs, and soft-reset slide/mist dissolve.
- Starter UI copy drafted in `notes/ui_copy.md`.

### Broken or unfinished
- Pointer/touch drop controls (`js/input.js`), data + minimalist HUD (`js/data.js`, `js/hud.js`), and permanent Node physics tests (`tests/physics.test.js`) are not implemented yet.

### Next
- Step 7: Implement pointer/touch drop controls (`js/input.js`), starter data + HUD (`js/data.js`, `js/hud.js`), and Node physics tests (`tests/physics.test.js`).

### Watch out for
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
- #166 Plan 159, step 6: Beam, fulcrum, and placeholder object renderer: gemini, done; index.html, js/renderer.js
- #164 Plan 159, step 5: Seesaw torque physics and soft reset: gemini, done; index.html, js/config.js, js/main.js +1 more
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png
- #159 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: gemini, done
- #158 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: claude_code, failed

## Recent decisions
None recorded yet.

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
