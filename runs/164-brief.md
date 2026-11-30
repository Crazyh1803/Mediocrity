# Task: Seesaw torque physics and soft reset

Implement `js/physics.js` (classic global namespace, no modules) for Mediocrity's deterministic 2D seesaw simulation per GDD section 3. Model beam coordinates normalized from `x = -1.0` to `+1.0` with fulcrum at `x = 0`, net torque `tau_net = sum(m_i * x_i) - k_spring * theta - c_damp * omega`, and angular acceleration `alpha = tau_net / I_beam` tuned for heavy, oiled-wood feel without jitter. Define the 3 Everyday Desk weight tiers (`Light m=1.5`, `Medium m=3.5`, `Heavy m=6.5`), falling drop physics that land items onto the tilted beam surface, zone detection (`|theta| <= 4.5 deg` Golden Mean, `4.5 < |theta| <= 18 deg` Drifting Slackers left / Overachievers right, `|theta| > 18 deg` Tipping Point), and Soft Reset (friction drops to zero, objects slide gently off the low end and fade out, then `theta` eases smoothly back to `0 deg` over 1.5 seconds with no Game Over screen).

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 162: Plan 159, step 3: Starter pack labels and UI copy (ollama, qwen2.5-coder:14b-16k; done)
Asked: Write concise, warm, anti-optimization UI copy for the zen physics game Mediocrity (Everyday Desk starter pack). Include:
1. Short names and 5-to-8-word flavor captions for the 3 starter weight classes: Light (Paperclip & Sticky Note), Medium (Ceramic Coffee Mug), Heavy (Thick Hardcover Manual).
2. Short subtle zone labels for left drift (The Slackers), center balance (The Golden Mean), and right drift (The Overachievers).
3. Three ultra-short (3-to-5-word) calm status whispers for soft reset when the beam tips gently. Output clean Markdown.
Files changed: `notes/ui_copy.md`
Agent's report:
````
```markdown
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
````

### Run 163: Plan 159, step 4: HTML5 canvas scaffold and game loop (gemini; done)
Asked: Create the plain HTML5 Canvas + JavaScript project scaffold for Mediocrity (`index.html`, `styles.css`, `js/config.js`, `js/main.js`). Strictly follow project.yaml conventions: classic `<script src>` tags loaded in order, NO `type="module"`, NO `import`/`export`, NO `fetch()` of local files, and fully playable when `index.html` is opened directly by double-click (`file://`). Configure the warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape full-viewport Canvas with devicePixelRatio scaling, graceful loading of `assets/generated/backdrop.png` and `assets/generated/wood_grain.png` (with procedural Canvas fallbacks if missing), and a fixed-timestep update + render loop.
Files changed: `STATE.md`, `index.html`, `js/config.js`, `js/main.js`, `styles.css`
Agent's report:
```
Created the plain HTML5 Canvas + JavaScript project scaffold for **Mediocrity**, fully compatible with direct double-click (`file://`) launch.

### What changed
- [index.html](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/index.html): Minimalist viewport shell with `#game-canvas`, `#hud-root` overlay container, and ordered classic `<script src>` tags (`js/config.js` → `js/main.js`; no `type="module"`, no `import`/`export`, no `fetch()`).
- [styles.css](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/styles.css): Full-viewport responsive styling (`100vw` × `100dvh`, `touch-action: none`, safe-area insets) and CSS custom properties for the warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`).
- [js/config.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/config.js): Global `Mediocrity.Config` namespace (compatible with both browser globals and Node `vm` tests) containing palette swatches, asset paths, fixed-timestep loop constants, DPR cap, seesaw physics & zone constants (`4.5°` / `18°`, `1.5` / `3.5` / `6.5` mass tiers), and Portrait/Landscape layout presets.
- [js/main.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/main.js):
  - Responsive Portrait/Landscape layout calculator (`Mediocrity.Layout.compute`) with `devicePixelRatio` scaling (`MAX_DPR = 2`) and normalized beam ↔ screen coordinate helpers (`beamXToScreen`, `screenXToBeamX`).
  - Graceful `file://`-safe image loader (`assets/generated/backdrop.png` and `assets/generated/wood_grain.png`, omitting `crossOrigin`) backed immediately by procedural offscreen Canvas fallbacks and a subtle analog grain tile.
  - Fixed-timestep (`1/60s`) accumulator loop with frame-delta clamping, substep cap, `visibilitychange` handling, optional hooks for upcoming `Physics`, `Renderer`, `Input`, and `HUD` modules, and a clean built-in fallback scene preview.
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md): Updated project status sections above `## Recent runs`.

### Verification
- Ran an automated Node `vm` verification script checking `file://` conventions (no modules, no `import`/`export`, no `fetch()`, no `crossOrigin`), palette presence, Portrait/Landscape DPR scaling, asset `onload` + `onerror` fallback switching, fixed-timestep accumulator ticking/clamping, and beam coordinate round-trip accuracy — all checks passed.

### Left open
- Upcoming Milestone 1 steps: seesaw physics (`js/physics.js`), custom renderer (`js/renderer.js`), pointer/touch input (`js/input.js`), data & minimalist HUD (`js/data.js`, `js/hud.js`), and Node physics tests (`tests/physics.test.js`).
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 scaffold is in place: plain HTML5 Canvas + classic-script JS app (`index.html`, `styles.css`, `js/config.js`, `js/main.js`) with responsive Portrait/Landscape DPR layout, graceful texture loading + procedural fallbacks, and a fixed-timestep update/render loop.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`) and full-viewport responsive Canvas with `devicePixelRatio` scaling (`MAX_DPR = 2`).
- Graceful loading of `assets/generated/backdrop.png` and `assets/generated/wood_grain.png` with procedural Canvas fallbacks.
- Fixed 60 Hz timestep accumulator loop (`js/main.js`) with optional module hooks (`Physics`, `Renderer`, `Input`, `HUD`) and a fallback scene preview.
- Starter UI copy drafted in `notes/ui_copy.md`.

### Broken or unfinished
- Core physics (`js/physics.js`), custom renderer (`js/renderer.js`), pointer/touch input (`js/input.js`), data + HUD (`js/data.js`, `js/hud.js`), and physics tests (`tests/physics.test.js`) are not implemented yet.

### Next
- Step 5: Implement deterministic seesaw torque physics and soft reset in `js/physics.js` and load it before `js/main.js` in `index.html`.

### Watch out for
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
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
