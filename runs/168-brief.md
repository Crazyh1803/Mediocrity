# Task: Spirit-level indicator and minimalist HUD

Implement `js/data.js` (incorporating the labels/copy drafted in `notes/ui_copy.md` as plain JS data so no `fetch()` is needed) and `js/hud.js` for the minimalist HUD matching `Base Image.jpg` and GDD section 7. Include: (1) the floating horizontal spirit-level bar above the beam with terracotta left zone, sage/gold center Golden Mean zone, charcoal right zone, and smoothly animated level bubble; (2) subtle Slacker/Overachiever drift indicators; (3) bottom-center dock with 3 hand-drawn-style selectable icons for Light, Medium, and Heavy (active tier highlighted, clickable and tappable); (4) top-right playtime counter (`HH:MM:SS PLAYED`) that ticks at 1.0x inside the Golden Mean and gently pauses while drifting, paired with a lock icon and thin progress bar; and (5) top-left minimalist audio mute button stub wired for future audio integration.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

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

### Run 167: Plan 159, step 7: Desktop and touch drop controls (gemini; done)
Asked: Implement `js/input.js` for one-handed desktop and mobile controls per GDD section 7. Desktop: horizontal mouse movement slides a translucent ghostly drop-preview of the currently selected weight tier along the top drop-zone with a subtle alignment guide; Left-Click drops the item; mouse wheel or keys `1`, `2`, `3` switch between Light, Medium, and Heavy. Mobile/Touch: touch-and-drag anywhere on the playfield slides the ghost preview horizontally and lifting the finger drops the item, without interfering with HUD dock taps. Include brief drop debouncing so accidental double-drops do not occur.
Files changed: `STATE.md`, `index.html`, `js/config.js`, `js/input.js`, `js/renderer.js`
Agent's report:
```
Implemented one-handed desktop and mobile drop controls in `js/input.js` (`Mediocrity.Input`, classic `file://`-compatible global script) and connected them to the translucent drop-preview renderer and physics engine.

### What changed
- [js/input.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/input.js): Created `Mediocrity.Input` supporting both `PointerEvent` and fallback `MouseEvent`/`TouchEvent` environments:
  - **Desktop**: Horizontal pointer movement maps `clientX` to clamped normalized beam coordinates (`[-0.92, +0.92]`) to slide the ghostly drop-preview along the top drop-zone; primary Left-Click (`button === 0`) drops the selected weight tier at the exact preview spawn height (`dropStartY`); mouse wheel (with trackpad threshold + cooldown) and keys `1`, `2`, `3` (ignoring modifier combos and editable inputs) switch between `light`, `medium`, and `heavy`.
  - **Mobile / Touch**: Single-finger touch-and-drag anywhere on `#game-canvas` slides the ghost preview horizontally and lifting the finger drops the item (while `pointercancel`/`touchcancel`/window blur cancel cleanly without dropping). Listeners are scoped to the canvas and guarded with `isHudTarget()` (plus a `500 ms` touch-to-mouse synthetic guard in fallback mode) so HUD dock taps never trigger playfield drags or drops.
  - **Drop debouncing & state sync**: Enforces a `240 ms` drop cooldown (`DROP_DEBOUNCE_SEC`) to prevent accidental double-drops, blocks drops cleanly during Soft Reset and pause, and syncs `state.selectedTier` bidirectionally for upcoming HUD dock controls.
- [js/renderer.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/renderer.js#L1299-L1430): Enhanced `drawAimPreview` to render the top drop-zone rail, subtle vertical dotted alignment guide, beam-surface landing pip rotated with beam tilt `theta`, and translucent ghostly preview of the active weight tier (aligned to `input.dropStartY` across landscape and portrait, with smooth hover fade, tier-switch pulse, and debounce dimming).
- [js/config.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/config.js#L150-L160): Added `Config.INPUT` tuning constants (`DROP_DEBOUNCE_SEC`, wheel threshold/cooldown, preview fade speeds, `MAX_DROP_START_Y`).
- [index.html](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/index.html#L16-L23): Loaded `js/input.js` via classic `<script src>` between `js/renderer.js` and `js/main.js`.
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md): Updated project status above `## Recent runs`.

### Verification
- Verified with an automated Node `vm` test harness covering `file://` classic script order/compliance, desktop hover + left-click drop + right-click ignore + `240 ms` double-click debounce, `1`/`2`/`3` key switching (with modifier/input guards), mouse wheel & trackpad accumulation/cooldown, mobile portrait touch-and-drag + lift-to-drop + cancel + multitouch ignore + HUD button tap isolation, fallback Mouse/TouchEvent mode with synthetic-mouse guard, Soft Reset/pause blocking, and balanced `ctx.save()`/`ctx.restore()` during preview rendering — all assertions passed.

### Left open
- Upcoming Milestone 1 steps: starter data + minimalist HUD (`js/data.js`, `js/hud.js`) and permanent Node physics test suite (`tests/physics.test.js`).
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 scaffold, deterministic seesaw torque physics (`js/physics.js`), hand-drawn Canvas renderer (`js/renderer.js`), and desktop/touch drop controls (`js/input.js`) are in place: classic-script HTML5 Canvas app with warm album-cover visuals, tilting 2.5D wooden beam, pulsing Golden Mean bracket, 3 Everyday Desk item shapes, and one-handed drop aiming/switching.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `physics.js` -> `renderer.js` -> `input.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Starter UI copy drafted in `notes/ui_copy.md`.

### Broken or unfinished
- Starter data + minimalist HUD (`js/data.js`, `js/hud.js`) and permanent Node physics tests (`tests/physics.test.js`) are not implemented yet.

### Next
- Implement starter data + minimalist HUD (`js/data.js`, `js/hud.js`) and permanent Node physics tests (`tests/physics.test.js`).

### Watch out for
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
- #167 Plan 159, step 7: Desktop and touch drop controls: gemini, done; index.html, js/config.js, js/input.js +1 more
- #166 Plan 159, step 6: Beam, fulcrum, and placeholder object renderer: gemini, done; index.html, js/renderer.js
- #164 Plan 159, step 5: Seesaw torque physics and soft reset: gemini, done; index.html, js/config.js, js/main.js +1 more
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png
- #159 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: gemini, done

## Recent decisions
None recorded yet.

## Files named in the task
- `Base Image.jpg` (image, 457234 bytes)

### `notes/ui_copy.md`
```
## UI Copy for Mediocrity (Everyday Desk starter pack)

### Starter Weight Classes
- **Light** (Paperclip & Sticky Note) - "Tiny but mighty."
- **Medium** (Ceramic Coffee Mug) - "Balanced and cozy."
- **Heavy** (Thick Hardcover Manual) - "Dense and reassuring."

### Zone Labels
- **Left Drift** (The Slackers) - "Casually off-center."
- **Center Balance** (The Golden Mean) - "Perfect equilibrium."
- **Right Drift** (The Overachievers) - "Tightly weighted."

### Calm Status Whispers
- "Feeling a bit light."
- "Everything's just right."
- "Slightly top-heavy, but okay."
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
