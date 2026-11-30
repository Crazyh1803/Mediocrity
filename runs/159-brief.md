# Plan the next milestone for the project "Mediocrity"

You are planning, not building: do not create, edit or run anything.
Split the work below into at most 12 steps for ONE milestone. If it needs more,
plan only the first milestone and end its last step's title with "(milestone 1)".
Give each step to the cheapest worker that can do it well: a tool or "ollama" costs
no tokens; "agent" (a coding agent) costs tokens, so use it for code, game logic,
build setup and anything the free workers can't do.
Don't add a final review of the whole milestone: the hub adds one itself.

## What to build
# Game Design Document & Technical Specification: *MEDIOCRITY*

## 1. High-Concept Overview
* **Title:** *Mediocrity*
* **Genre:** Endless Zen Physics Toy / Ambient Rhythm-Balance
* **Platform Targets:** Web (HTML5/Canvas or Three.js) & Mobile (Portrait/Landscape responsive)
* **Core Philosophy:** Anti-optimization. Players do not win by achieving high scores, S-ranks, or speed. Players win by staying comfortably in the **exact middle**—neither the best nor the worst—while vibing to a dynamic lo-fi hip-hop soundtrack.
* **Visual Aesthetic:** Warm, grainy, hand-drawn album-cover illustration style. Muted earthy palette: Terracotta (`#C87A5A`), Warm Oatmeal (`#E6DEC8`), Sage Green (`#8E9B82`), Deep Charcoal (`#2B2825`), and Soft Amber Glow (`#F4C97A`). Subtle analog film grain and vinyl dust overlay. See Base Image.jpg for a reference.

---

## 2. Core Gameplay Loop
1. **The Living Crowd:** Tiny silhouetted figures ("Everyone Else") spawn at the edges of a wide wooden balance beam and stroll back and forth in organic waves, constantly shifting the center of gravity.
2. **Player Input (One-Handed / Mindless):** The player selects an item from their bottom dock (Light, Medium, or Heavy), slides a ghostly preview horizontally along the top drop-zone, and releases/taps to drop it onto the beam.
3. **The Golden Mean:** A central spirit-level bubble and a glowing dashed bracket in the center of the screen indicate the "Sweet Spot" (e.g., beam tilt angle $\theta$ within $[-4^\circ, +4^\circ]$).
4. **Organic Turnover:** To prevent infinite clutter, silhouettes occasionally interact with dropped objects (leaning on them, hopping over them) and carry older objects off the edges of the beam as they exit.
5. **Soft Fail / No Stress:** There is no "Game Over" screen. If the beam tips past $\pm 22^\circ$, objects gently slide off into mist with a soft whoosh sound, the beam smoothly springs back to $0^\circ$, and the background music continues uninterrupted.

---

## 3. Physics & Balancing Mechanics
Implement a deterministic 2D rigid-body or custom torque-based seesaw simulation so the feel is predictable, weighty, and responsive without jitter.

### 3.1 Torque & Tilt Equation
* Let the beam have length $L$ (normalized from $x = -1.0$ on the far left to $x = +1.0$ on the far right, with the fulcrum at $x = 0$).
* Total net torque $\tau_{\text{net}}$ at time $t$:
  $$\tau_{\text{net}} = \sum_{i} (m_i \cdot x_i) + \sum_{j} (m_{\text{crowd}} \cdot x_j) - k_{\text{spring}} \cdot \theta - c_{\text{damp}} \cdot \omega$$
  * $m_i, x_i$: Mass and horizontal position on the beam of each player-dropped object.
  * $m_{\text{crowd}}, x_j$: Mass and horizontal position of each active crowd silhouette.
  * $k_{\text{spring}}$: Subtle restoring spring force so the beam naturally wants to hover near center when balanced.
  * $c_{\text{damp}}$: High angular damping factor so the seesaw moves like heavy, oiled wood—never twitchy or overly bouncy.
* Angular acceleration: $\alpha = \tau_{\text{net}} / I_{\text{beam}}$.

### 3.2 Zone Thresholds
* **The Golden Mean (Mediocre Zone):** $|\theta| \le 4.5^\circ$
  * Visual: Central bracket pulses with warm amber glow; spirit-level bubble turns sage/gold.
  * Progression: Playtime unlock clock ticks at $1.0\times$ speed.
* **Drifting (Overachiever / Slacker Warning):** $4.5^\circ < |\theta| \le 18^\circ$
  * Left side = *The Slackers* (muted terracotta indicator).
  * Right side = *The Overachievers* (muted slate/charcoal indicator).
  * Progression: Unlock clock pauses gently without penalty.
* **Tipping Point (Soft Reset):** $|\theta| > 18^\circ$
  * Friction drops to zero; items and silhouettes slide gently off the low end into a soft fade-out.
  * Once cleared, $\theta$ eases back to $0^\circ$ over $1.5\text{ seconds}$.

---

## 4. Crowd AI ("Everyone Else") Behaviors
Silhouettes are small dark figures ($m_{\text{crowd}} = 1.0$) that create continuous, readable momentum. Agents should implement a simple state machine for crowd entities:

1. **Commute Wave (Every 12–18s):** Spawns $4\text{ to }7$ silhouettes on one end of the beam walking at a steady, casual pace toward the opposite end. Gives the player clear visual anticipation to place counterweights.
2. **The Overachiever / Slacker:** Spawns a single figure that walks briskly to the extreme edge ($x = \pm 0.92$) and stands there, creating high leverage that requires a light counterweight on the opposite tip.
3. **Object Interaction:**
   * When a silhouette encounters a player object on the beam:
     * **Hop Over:** Small objects (paperclips, pebbles) are stepped over seamlessly.
     * **Lean / Chill:** Medium/Heavy objects (coffee mugs, boomboxes) have a $35\%$ chance to make a passing silhouette stop and lean against them for $5\text{--}10\text{ seconds}$, temporarily anchoring their mass in that spot.
4. **The Cleanup Crew (Object Lifecycle):**
   * Each dropped object has a lifespan timer (e.g., $25\text{ seconds}$).
   * Once expired, the next silhouette walking toward the nearest edge will "pick up" the object (attaching it visually above or beside the silhouette) and carry it off-screen, cleanly freeing space on the beam.

---

## 5. Audio Engine & Dynamic Lo-Fi Soundtrack
The audio system is central to the experience. Use Web Audio API (or engine equivalent) with real-time DSP filtering tied directly to beam tilt $\theta$.

### 5.1 Soundtrack Vibe & Stem Architecture
* **Musical Style:** 80–88 BPM dusty boom-bap / soulful lo-fi hip-hop (inspired by the melancholic piano loop and crisp snare pocket of Wu-Tang Clan's *"C.R.E.A.M."*).
* **Synchronized Stems (Looping seamlessly):**
  1. **Stem A (Always Active):** Warm upright bassline + subtle vinyl crackle/hiss floor.
  2. **Stem B (Golden Mean Core):** Dusty, slightly detuned Rhodes / soulful acoustic piano sample loop.
  3. **Stem C (Golden Mean Groove):** Boom-bap kick and crisp, laid-back snare with swung hi-hats.

### 5.2 Dynamic Tilt Modulation
* **Inside Golden Mean ($|\theta| \le 4.5^\circ$):**
  * All 3 stems at $100\%$ volume. Low-pass filter fully open ($20\text{ kHz}$).
* **Drifting Toward Extremes ($4.5^\circ \rightarrow 18^\circ$):**
  * Smoothly sweep a **Biquad Low-Pass Filter** on Stems B & C down from $20\text{ kHz}$ to $350\text{ Hz}$ (creating a warm "underwater / muffled" effect).
  * Gradually duck Stem C (drums) volume down to $15\%$, leaving mostly the lonely bassline and muffled piano until the player drops a weight to bring the beam back into the pocket.
* **Tactile Foley:** Every object drop plays a soft, velocity-scaled foley sample (ceramic clink, wood thud, vinyl tap) pitched to a pentatonic scale matching the soundtrack's key.

---

## 6. Customization & Anti-Grind Progression
* **No XP or High Scores:** The top-right HUD displays only a subtle clock (`00:43:12 PLAYED`) and a thin progress bar toward the next Vibe Pack.
* **Vibe Packs (3 Weight Classes per Pack):**
  * Each pack contains **Light ($m = 1.5$)**, **Medium ($m = 3.5$)**, and **Heavy ($m = 6.5$)** objects. Players can use a full set or mix-and-match individual items in a simple drawer menu.

| Vibe Pack | Unlock Requirement | Light Item ($m=1.5$) | Medium Item ($m=3.5$) | Heavy Item ($m=6.5$) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Everyday Desk** | Unlocked (Starter) | Paperclip / Sticky Note | Ceramic Coffee Mug | Thick Hardcover Manual |
| **2. Analog Lounge** | 30 Mins Played | Cassette Tape | 7" Vinyl Record | Vintage Boombox |
| **3. Zen Garden** | 1.5 Hours Played | Smooth River Pebble | Terracotta Bonsai Pot | Moss-Covered Boulder |
| **4. Sunday Morning** | 3.0 Hours Played | Slice of Toast | Stack of Pancakes | Cast-Iron Skillet |

---

## 7. UI / UX & Controls Specification
* **Controls:**
  * **Desktop:** Move mouse horizontally to position ghost drop-preview; Left-Click to drop. Scroll wheel or keys `1`, `2`, `3` to switch between Light, Medium, and Heavy items.
  * **Mobile / Touch:** Touch and drag anywhere to slide the ghost drop-preview; lift finger to drop. Tap icons in the bottom dock to switch weight classes.
* **HUD Layout (Minimalist):**
  * **Center Screen:** The wooden beam on a rounded fulcrum, dashed amber Golden Mean bracket, and a horizontal spirit-level bubble bar floating just above the beam.
  * **Bottom Center:** 3 clean hand-drawn icons representing the currently equipped Light, Medium, and Heavy objects (active item highlighted).
  * **Top Right:** Playtime counter (`HH:MM:SS PLAYED`), lock icon, and thin unlock progress bar. Tapping this opens the subtle Vibe Pack customization drawer without pausing the music.
  * **Top Left:** Minimalist audio mute/lo-fi filter toggle icon.

---

## 8. Implementation Milestones for Coding Agents
1. **Milestone 1 (Core Sandbox):** Set up HTML5 Canvas / WebGL scene with the textured background, central fulcrum, tilting wooden beam, and spirit-level indicator. Implement basic torque physics and click-to-drop placeholder shapes with 3 weight tiers.
2. **Milestone 2 (Crowd AI & Lifecycle):** Implement silhouette spawning (Commute Waves & Edge Stragglers), walking animations, leaning behaviors, and the 25-second object pickup/carry-off cleanup loop.
3. **Milestone 3 (Dynamic Audio Engine):** Integrate Web Audio API multi-stem player with real-time low-pass filter and stem volume crossfading driven by beam angle $|\theta|$, plus pitch-matched drop foley.
4. **Milestone 4 (Art Polish & Vibe Packs):** Add grain shader/overlay, hand-drawn sprites for the 4 Vibe Packs, local-storage playtime tracking, and the slide-out customization drawer.

Project type: game

## Files already in the project
- Base Image.jpg
- STATE.md
- decisions.md
- project.yaml
- runs/158-brief.md
- runs/158.md

## Workers
- agent: a coding agent; can read and edit the project's files.
- ollama: a small local model; writes text only (names, item lists, flavor text,
  dialogue, descriptions) into one file. No code.
- blender: Blender: scene info, a preview PNG and a GLB export of a project's .blend files, headless (v0.3 step 7). For each assets/models/<name>.blend (or only `file=...`) the hub runs blender --background --factory-startup assets/models/<name>.blend --python app/tools/scripts/blender_hub.py -- info,preview,glb assets/models/<name>.glb assets/previews/<name>.png `do=` picks the actions (a comma list of info, preview, glb; all three by default). The script opens the file and never saves it. --factory-startup keeps the user's Blender add-ons and preferences out of the run.
- blender_make: Blender make: quick low-poly models from the hub's own generators, for filler and prototypes, headless (v0.4 step 6, option a). No agent, no tokens, no image needed. blender --background --factory-startup --python app/tools/scripts/generators.py -- <make> assets/models/<name>.glb assets/previews/<name>.png <seed> <size> <height> Parameters (one name=value per line): make= required: crate, rock, tree or terrain name= the file name (default: the generator's name) seed= the same seed gives the same model (default 1) size= across, in metres, 0.1-100 (default 1; terrain 20) height= terrain only: hill height in metres, 0-50 (default 2)
- blender_script: Blender script: run a project's own Blender script again with new parameters, headless (v0.4 step 6, option b). An agent writes the script once (tokens once); later runs cost nothing. blender --background --factory-startup [<file.blend>] --python <script> -- --<name>=<value> ... The script runs any Python Blender allows, so this tool is for the hub only: `hub_only` keeps the MCP server from offering it to agents even if capabilities.yaml lists them (they would get a way to run any code). The script reads its parameters after "--" (agent-kit's ak_util.args does that). Parameters (one name=value per line): script= required: a .py file inside the project (agent-written scripts go in .ai/blender/) file= a .blend inside the project to open first (optional) anything else is passed to the script as --name=value
- comfyui: ComfyUI: queue an API-format workflow on a local ComfyUI server, wait for it, and save the images in the project with a sidecar .json (v0.3 step 8). ComfyUI is a server, not a program, so this tool talks HTTP (urllib, no new dependency) instead of starting a process. The hub never starts ComfyUI: when it isn't running the tool shows as unavailable. Parameters (one name=value per line): prompt= required; goes into the text encoder feeding the sampler's "positive" input (the same rule as agent-kit's ak-comfy) workflow= the workflow's name; the project's workflows/<name>.json first, then the folders in capabilities.yaml. Default from there too seed= the sampler's seed; random if not given. With count, the images use seed, seed+1, ... count= how many images, 1-16 (default 1) out= the project folder for the images (default assets/generated) name= the file name (v0.4), so a later step can name
- mesh_finish: Mesh finish: turn a raw image-to-3D mesh into a game model, in Blender, headless (v0.4 step 6). For each assets/models/raw/<name>.glb (or only file=...) the hub runs blender --background --factory-startup --python app/tools/scripts/mesh_finish.py -- assets/models/raw/<name>.glb assets/models/<name>.glb assets/previews/<name>.png <tris> <tex> <voxels> The raw mesh is remeshed into an even surface, reduced to the triangle budget, UV-unwrapped, and its vertex colours are baked into one texture image. Then a GLB and a preview. Parameters (one name=value per line): file= one raw .glb inside the project (default: every .glb in assets/models/raw) tris= triangle budget, 100-200000 (default 5000) tex= texture size in pixels, 256-4096 (default 1024) voxels= remesh detail: voxels across the longest side, 50-400 (default 200)
- model3d: Model3D: a 3D model from one image, with TRELLIS.2 on the local ComfyUI server (v0.4 step 6). Shape and colours, no agent and no tokens. The image is uploaded to ComfyUI, which cuts out the background (BiRefNet), makes the shape and paints it (TRELLIS.2, the "Pixal3D & TRELLIS.2: Image to Model" template with TRELLIS.2 on), and saves a GLB with vertex colours. The raw mesh is huge (millions of triangles): mesh_finish turns it into a game model. Needs the TRELLIS.2 models in ComfyUI (see ARCHITECTURE.md). Parameters (one name=value per line): image= required: a .png, .jpg or .webp inside the project, one object on a plain background res= detail: 512, 1024 or 1536 (default 1024; 1536 needs more GPU memory) seed= random if not given; always recorded name= the file name (default: the image's name) out= the project folder for the raw .glb (default assets/models/raw) Writes <out>/<name>.glb an
- sprites: Sprites: render a 3D model from evenly spaced angles, for a 2D game, in Blender, headless (v0.4 step 6). For each assets/models/<name>.glb (or only file=..., a .glb or a .blend) the hub runs blender --background --factory-startup [<file.blend>] --python app/tools/scripts/sprites.py -- <file.glb or -> assets/sprites/<name> <name> <dirs> <size> <elevation> One orthographic camera fitted to the whole model, so every frame has the same scale; transparent background. Files: <out>/<name>/<name>_<degrees>.png, 0 being the model's front. Parameters (one name=value per line): file= one .glb or .blend inside the project (default: every .glb in assets/models) dirs= how many angles, 1-16 (default 8) size= pixels per side, 16-1024 (default 128) elevation= camera height in degrees, 0-90 (default 30; 0 is side-on, 90 top-down) out= the folder for the sprite folders (default assets/sprites)

## Recipe: a 3D model with no agent
1. comfyui: a concept image of ONE object on a plain white background,
   three-quarter view; set name=<model> and out=assets/concepts.
2. model3d: image=assets/concepts/<model>.png (after step 1).
3. mesh_finish: file=assets/models/raw/<model>.glb (after step 2).
Then sprites: file=assets/models/<model>.glb for a 2D game. For quick filler
(crate, rock, tree, terrain) use blender_make instead.

## Usual choices
- directional sprites, 8-direction sprites, rotation sprites, sprites from the model: sprites
- 3d model, 3d models, 3d prop, 3d props, 3d asset, 3d assets: model3d
- placeholder model, placeholder models, blockout, rock model, rock models, terrain mesh: blender_make
- sprite, sprites, texture, textures, concept art, icon, icons, portrait, background art, tileset, splash, illustration, ui art: comfyui
- item list, item names, flavor text, flavour text, dialogue, dialog lines, names, descriptions, lore, quest text, tooltip text, localization draft: ollama
- code, gameplay, game loop, build, script, refactor, test, tests, ui, save system, physics, network: agent

## Answer format
Reply with only a JSON list of steps, no other text. Each step is an object:
  "title":     what the step makes, a few words
  "worker":    who does it (one of the names under Workers)
  "input":     for a tool, its parameters as name=value lines (
 between
               lines); for "ollama" or "agent", the instructions
  "reason":    why this worker, one short sentence
  "after":     numbers of earlier steps it needs (1 is the first step); [] if none
  "file":      for "ollama" steps: the file to write its answer to, e.g. notes/items.md
  "task_type": for "agent" steps: code, review, docs or other
Example:
[{"title": "Crop sprites", "worker": "comfyui", "input": "prompt=five pixel-art crops, white background
count=5
out=assets/sprites",
  "reason": "images are free in ComfyUI", "after": []},
 {"title": "Inventory code", "worker": "agent", "input": "Add an inventory that holds the crops", "reason": "game logic needs an agent",
  "after": [1], "task_type": "code"}]
