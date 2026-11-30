# Task: Physics unit tests and file:// checks (milestone 1)

Add a deterministic test script (`tests/physics.test.js` runnable with Node, loading `js/config.js` and `js/physics.js` via `vm` or global eval without modifying the game's classic-script architecture) that verifies: torque direction and leverage (`m * x`), heavy damping stability without oscillation blowup, exact mass tiers (`1.5`, `3.5`, `6.5`), zone thresholds (`4.5 deg` and `18 deg`), soft-reset slide-off and 1.5s return to `0 deg`, and Golden Mean playtime clock ticking/pausing. Also verify `index.html` and all `js/*.js` files use only classic `<script src>` tags with no `type="module"`, no `import`/`export`, and no `fetch()`, fix any defects found, and update `STATE.md`.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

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

### Run 168: Plan 159, step 8: Spirit-level indicator and minimalist HUD (claude_code, sonnet; done)
Asked: Implement `js/data.js` (incorporating the labels/copy drafted in `notes/ui_copy.md` as plain JS data so no `fetch()` is needed) and `js/hud.js` for the minimalist HUD matching `Base Image.jpg` and GDD section 7. Include: (1) the floating horizontal spirit-level bar above the beam with terracotta left zone, sage/gold center Golden Mean zone, charcoal right zone, and smoothly animated level bubble; (2) subtle Slacker/Overachiever drift indicators; (3) bottom-center dock with 3 hand-drawn-style selectable icons for Light, Medium, and Heavy (active tier highlighted, clickable and tappable); (4) top-right playtime counter (`HH:MM:SS PLAYED`) that ticks at 1.0x inside the Golden Mean and gently pauses while drifting, paired with a lock icon and thin progress bar; and (5) top-left minimalist audio mute button stub wired for future audio integration.
Files changed: `STATE.md`, `index.html`, `js/data.js`, `js/hud.js`, `styles.css`
Agent's report:
```
I built the HUD, but **none of it has been run**. Running Node, the Edge test script and the folder cleanup all needed approval I didn't have. I only reviewed the code by reading it.

## What changed
| File | Change |
|---|---|
| `js/data.js` (new) | Labels and copy from `notes/ui_copy.md`, plus the four Vibe Packs and their unlock times from GDD section 6, as plain JS with no `fetch()`. |
| `js/hud.js` (new) | The HUD, drawn on the game canvas, with invisible buttons over the clickable parts. |
| `index.html` | Loads the two new scripts in order. |
| `styles.css` | Button hit areas and a keyboard focus outline. |
| `STATE.md` | Updated, with the HUD marked as unverified. |

## What the HUD does
- **Spirit level:** terracotta, sage and charcoal zones, with a springy bubble that turns gold in the Golden Mean. The bubble crosses a divider at the same angle the zone changes.
- **Drift indicators:** a small "The Slackers" or "The Overachievers" tag under the matching end, the zone's segment gently pulsing, and a short status line above the bar.
- **Weight dock:** three item icons with the active one highlighted. It stays in step with keys `1`–`3` and the mouse wheel, and shows the item name and tagline on selection or hover. Taps on it shouldn't drop items.
- **Playtime:** pixel-style `HH:MM:SS PLAYED` with a lock and a bar toward the next pack. It dims and shows a pause mark while drifting.
- **Mute:** toggles `state.muted`. Audio can hook in later through `Mediocrity.HUD.onMuteChange` or `Mediocrity.Audio.setMuted`.

## Check before relying on it
1. Open `index.html` and look at it in a desktop window and a phone-sized one.
2. Run `node .hud-check/check.js` to test selection, mute, the clock, drift, soft reset and layout at several screen sizes. This script hasn't been run either.
3. Optionally, run `.hud-check\run.ps1` for headless Edge screenshots.
4. Delete `.hud-check/`. It's my temporary test folder, and its own `.gitignore` keeps it out of the commit.

## Left open
- **Bubble direction:** it moves toward the heavy, lower side so it matches the zone names. A real spirit level moves the opposite way; say if you want that.
- **Overlap:** falling items and the drop guide line pass behind the level bar.
- **Clock taps:** tapping the playtime counter still drops an item, because the Vibe Pack drawer it should open comes in a later milestone.
- **Not built yet:** saved playtime, audio and `tests/physics.test.js`. I added no permanent HUD test.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 scaffold, seesaw physics, hand-drawn Canvas renderer, desktop/touch drop controls, and the starter data + minimalist HUD are written. The HUD has not been run yet (execution was not permitted in that run).

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

### Broken or unfinished
- Permanent Node tests (`tests/physics.test.js`) are not implemented yet.
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.
- Add `tests/physics.test.js`.

### Watch out for
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
- #168 Plan 159, step 8: Spirit-level indicator and minimalist HUD: claude_code, done; index.html, js/data.js, js/hud.js +1 more
- #167 Plan 159, step 7: Desktop and touch drop controls: gemini, done; index.html, js/config.js, js/input.js +1 more
- #166 Plan 159, step 6: Beam, fulcrum, and placeholder object renderer: gemini, done; index.html, js/renderer.js
- #164 Plan 159, step 5: Seesaw torque physics and soft reset: gemini, done; index.html, js/config.js, js/main.js +1 more
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png

## Recent decisions
None recorded yet.

## Files named in the task
### `STATE.md`
```
# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 scaffold, seesaw physics, hand-drawn Canvas renderer, desktop/touch drop controls, and the starter data + minimalist HUD are written. The HUD has not been run yet (execution was not permitted in that run).

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

## Written, not yet verified
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

## Broken or unfinished
- Permanent Node tests (`tests/physics.test.js`) are not implemented yet.
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

## Next
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.
- Add `tests/physics.test.js`.

## Watch out for
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #168 Plan 159, step 8: Spirit-level indicator and minimalist HUD: claude_code, done; index.html, js/data.js, js/hud.js +1 more
- #167 Plan 159, step 7: Desktop and touch drop controls: gemini, done; index.html, js/config.js, js/input.js +1 more
- #166 Plan 159, step 6: Beam, fulcrum, and placeholder object renderer: gemini, done; index.html, js/renderer.js
- #164 Plan 159, step 5: Seesaw torque physics and soft reset: gemini, done; index.html, js/config.js, js/main.js +1 more
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png
```

### `index.html`
```
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
  <meta name="theme-color" content="#C87A5A">
  <title>Mediocrity</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <div id="app" class="app-shell">
    <canvas id="game-canvas" aria-label="Mediocrity balance beam canvas"></canvas>
    <div id="hud-root" class="hud-root" aria-live="polite"></div>
  </div>

  <!-- Classic scripts loaded in deterministic order (file:// compatible) -->
  <script src="js/config.js"></script>
  <script src="js/data.js"></script>
  <script src="js/physics.js"></script>
  <script src="js/renderer.js"></script>
  <script src="js/input.js"></script>
  <script src="js/hud.js"></script>
  <script src="js/main.js"></script>
</body>
</html>
```

### `js/config.js`
```
(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  var PALETTE = {
    terracotta: '#C87A5A',
    oatmeal: '#E6DEC8',
    sage: '#8E9B82',
    charcoal: '#2B2825',
    amber: '#F4C97A',

    // Supporting warm tones derived from the five core palette swatches
    ink: '#1E1B18',
    walnutMid: '#3D322B',
    walnutGrain: '#594638',
    slate: '#474A48',
    creamLight: '#F3EDE0',
    shadow: 'rgba(43, 40, 37, 0.24)',
    amberGlow: 'rgba(244, 201, 122, 0.55)',
    mist: 'rgba(230, 222, 200, 0.85)'
  };

  var ASSETS = {
    backdrop: 'assets/generated/backdrop.png',
    woodGrain: 'assets/generated/wood_grain.png'
  };

  var LOOP = {
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.1,
    MAX_SUBSTEPS: 6
  };

  var CANVAS = {
    MAX_DPR: 2,
    MIN_WIDTH: 240,
    MIN_HEIGHT: 320
  };

  var GOLDEN_MEAN_DEG = 4.5;
  var TIPPING_POINT_DEG = 18.0;
  var MAX_TILT_DEG = 22.0;

  var PHYSICS = {
    BEAM_MIN_X: -1.0,
    BEAM_MAX_X: 1.0,
    DROP_MIN_X: -0.92,
    DROP_MAX_X: 0.92,

    GOLDEN_MEAN_DEG: GOLDEN_MEAN_DEG,
    TIPPING_POINT_DEG: TIPPING_POINT_DEG,
    MAX_TILT_DEG: MAX_TILT_DEG,
    GOLDEN_MEAN_RAD: GOLDEN_MEAN_DEG * DEG_TO_RAD,
    TIPPING_POINT_RAD: TIPPING_POINT_DEG * DEG_TO_RAD,
    MAX_TILT_RAD: MAX_TILT_DEG * DEG_TO_RAD,

    // Heavy oiled-wood seesaw constants (tau_net = sum(m*x) - k*theta - c*omega)
    // Damping ratio zeta = c / (2 * sqrt(k * I)) ~= 0.89 for smooth, non-bouncy feel
    INERTIA: 10.5,
    SPRING_K: 4.8,
    DAMPING_C: 12.6,
    MAX_ANGULAR_VEL: 2.2,

    // Drop and soft-reset timing
    DROP_START_Y: 0.78,
    DROP_GRAVITY: 2.6,
    SETTLE_DURATION: 0.22,
    SOFT_RESET_DURATION: 1.5,
    SLIDE_GRAVITY: 2.8,
    SLIDE_INITIAL_SPEED: 0.22,
    SLIDE_FADE_DURATION: 0.45,
    OBJECT_LIFESPAN: 25.0,
    CROWD_MASS: 1.0
  };

  var WEIGHT_TIERS = {
    light: {
      id: 'light',
      index: 0,
      key: '1',
      label: 'Light',
      itemName: 'Paperclip & Sticky Note',
      mass: 1.5,
      radiusNorm: 0.042
    },
    medium: {
      id: 'medium',
      index: 1,
      key: '2',
      label: 'Medium',
      itemName: 'Ceramic Coffee Mug',
      mass: 3.5,
      radiusNorm: 0.062
    },
    heavy: {
      id: 'heavy',
      index: 2,
      key: '3',
      label: 'Heavy',
      itemName: 'Thick Hardcover Manual',
      mass: 6.5,
      radiusNorm: 0.088
    }
  };

  var WEIGHT_TIER_ORDER = ['light', 'medium', 'heavy'];

  var ZONES = {
    GOLDEN_MEAN: 'golden_mean',
    SLACKERS: 'slackers',
    OVERACHIEVERS: 'overachievers',
    TIPPING: 'tipping'
  };

  var LAYOUT = {
    landscape: {
      beamWidthRatio: 0.80,
      beamMaxHeightRatio: 1.18,
      beamMaxPx: 920,
      beamThicknessRatio: 0.032,
      minBeamThickness: 18,
      fulcrumYRatio: 0.60,
      fulcrumWidthRatio: 0.13,
      fulcrumHeightRatio: 0.145,
      dropZoneYRatio: 0.17,
      levelBarYRatio: 0.31,
      dockYRatio: 0.895,
      referenceBeamPx: 800
    },
    portrait: {
      beamWidthRatio: 0.88,
      beamMaxHeightRatio: 0.62,
      beamMaxPx: 680,
      beamThicknessRatio: 0.042,
      minBeamThickness: 16,
      fulcrumYRatio: 0.58,
      fulcrumWidthRatio: 0.16,
      fulcrumHeightRatio: 0.18,
      dropZoneYRatio: 0.21,
      levelBarYRatio: 0.35,
      dockYRatio: 0.88,
      referenceBeamPx: 600
    }
  };

  var INPUT = {
    DROP_DEBOUNCE_SEC: 0.24,
    WHEEL_THRESHOLD: 24,
    WHEEL_COOLDOWN_SEC: 0.12,
    WHEEL_RESET_SEC: 0.22,
    PREVIEW_FADE_IN_SPEED: 14.0,
    PREVIEW_FADE_OUT_SPEED: 11.0,
    TIER_FLASH_DURATION: 0.22,
    TOUCH_MOUSE_GUARD_MS: 500,
    MAX_DROP_START_Y: 1.25
  };

  Mediocrity.Config = {
    VERSION: '0.1.0',
    DEG_TO_RAD: DEG_TO_RAD,
    RAD_TO_DEG: RAD_TO_DEG,
    PALETTE: PALETTE,
    ASSETS: ASSETS,
    LOOP: LOOP,
    CANVAS: CANVAS,
    PHYSICS: PHYSICS,
    WEIGHT_TIERS: WEIGHT_TIERS,
    WEIGHT_TIER_ORDER: WEIGHT_TIER_ORDER,
    ZONES: ZONES,
    LAYOUT: LAYOUT,
    INPUT: INPUT
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

- `js/physics.js` (code, 27675 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
