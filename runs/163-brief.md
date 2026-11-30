# Task: HTML5 canvas scaffold and game loop

Create the plain HTML5 Canvas + JavaScript project scaffold for Mediocrity (`index.html`, `styles.css`, `js/config.js`, `js/main.js`). Strictly follow project.yaml conventions: classic `<script src>` tags loaded in order, NO `type="module"`, NO `import`/`export`, NO `fetch()` of local files, and fully playable when `index.html` is opened directly by double-click (`file://`). Configure the warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape full-viewport Canvas with devicePixelRatio scaling, graceful loading of `assets/generated/backdrop.png` and `assets/generated/wood_grain.png` (with procedural Canvas fallbacks if missing), and a fixed-timestep update + render loop.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 161: Plan 159, step 2: Wooden beam grain texture (comfyui; done)
Asked: prompt=seamless flat hand-drawn dark oiled walnut wood grain texture, warm charcoal brown #2B2825 with subtle muted ochre wood fibers, warm grainy album cover illustration style, soft matte finish, top-down flat surface, no text, no objects
count=1
out=assets/generated
name=wood_grain
Files changed: `assets/generated/wood_grain.json`, `assets/generated/wood_grain.png`
Agent's report:
```
Saved assets/generated/wood_grain.png
```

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

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Recent runs
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159, step 2: Wooden beam grain texture: comfyui, done; assets/generated/wood_grain.json, assets/generated/wood_grain.png
- #160 Plan 159, step 1: Backdrop texture art: comfyui, done; assets/generated/backdrop.json, assets/generated/backdrop.png
- #159 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: gemini, done
- #158 Plan: # Game Design Document & Technical Specification: *MEDIOCRIT: claude_code, failed

## Recent decisions
None recorded yet.

## Files named in the task
- `assets/generated/backdrop.png` (image, 1238856 bytes, tags: assets, generated)

- `assets/generated/wood_grain.png` (image, 1132463 bytes, tags: assets, generated)

### `project.yaml`
```
name: Mediocrity
type: game
status: active
created: '2026-11-30T15:30:09+00:00'
goal: ''
stack: ''
conventions: 'If this is a plain HTML/JS web game (no engine), it must also work when
  index.html is opened by double-click (file://): use classic <script src> tags in
  order, no type="module", no import/export, and no fetch() of local files; keep data
  in .js files. Games made with an engine (Godot, Unity...) don''t follow this rule;
  the hub''s Play menu runs them.'
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
