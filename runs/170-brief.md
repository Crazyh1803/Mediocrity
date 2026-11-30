# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: # Game Design Document & Technical Specification: *MEDIOCRITY*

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

Its steps (hub run commits):
- 1. Backdrop texture art (comfyui, run 160, done)
- 2. Wooden beam grain texture (comfyui, run 161, done)
- 3. Starter pack labels and UI copy (ollama, run 162, done)
- 4. HTML5 canvas scaffold and game loop (agent, run 163, done)
- 5. Seesaw torque physics and soft reset (agent, run 164, done)
- 6. Beam, fulcrum, and placeholder object renderer (agent, run 166, done)
- 7. Desktop and touch drop controls (agent, run 167, done)
- 8. Spirit-level indicator and minimalist HUD (agent, run 168, done)
- 9. Physics unit tests and file:// checks (milestone 1) (agent, run 169, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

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

### Run 169: Plan 159, step 9: Physics unit tests and file:// checks (milestone 1) (claude_code, sonnet; done)
Asked: Add a deterministic test script (`tests/physics.test.js` runnable with Node, loading `js/config.js` and `js/physics.js` via `vm` or global eval without modifying the game's classic-script architecture) that verifies: torque direction and leverage (`m * x`), heavy damping stability without oscillation blowup, exact mass tiers (`1.5`, `3.5`, `6.5`), zone thresholds (`4.5 deg` and `18 deg`), soft-reset slide-off and 1.5s return to `0 deg`, and Golden Mean playtime clock ticking/pausing. Also verify `index.html` and all `js/*.js` files use only classic `<script src>` tags with no `type="module"`, no `import`/`export`, and no `fetch()`, fix any defects found, and update `STATE.md`.
Files changed: `STATE.md`, `js/physics.js`, `tests/physics.test.js`
Agent's report:
```
I wrote `tests/physics.test.js`, but **it has not been run**. `node tests/physics.test.js` needed approval I didn't have, so treat the tests and my fix as unverified.

## What changed
| File | Change |
|---|---|
| `tests/physics.test.js` (new) | Tests using Node's built-in runner, with no dependencies. They load `config.js` and `physics.js` through `vm`. |
| `js/physics.js` | Two-line fix, described below. |
| `STATE.md` | Records the tests and the fix, and lists running the tests as the next step. |

## What the tests cover
- **Torque:** direction, `m * x` leverage, balancing a heavy item with a light one, and the spring and damping terms.
- **Damping:** the beam settles with under 1% overshoot at three timestep sizes, an unweighted push dies out, and identical inputs give identical results.
- **Mass tiers and zones:** exactly `1.5`, `3.5` and `6.5`, with both sides of `4.5°` and `18°`.
- **Soft reset:** items slide off the low end and fade, including one still falling, then the beam returns to `0°` in exactly 90 steps (1.5s).
- **Playtime clock:** ticks at 1.0x in the Golden Mean, pauses while drifting or resetting, then resumes.
- **`file://` rules:** `index.html` and every `js/*.js` file, plus a test that the checker catches violations.

## Defect fixed
`goldenMeanStreak` never reset, so it just counted total balanced time. It now resets when the beam leaves the Golden Mean and in `resetWorld`. Nothing in the game reads it yet.

## `file://` check
A text search of the project's HTML and JS found no `type="module"`, `import`/`export` statements or `fetch()` calls in the game files. The only `fetch()` mention is a comment in `js/data.js`. `index.html` uses seven plain `<script src>` tags.

## Left open
- **Run the tests:** `node tests/physics.test.js`. I checked the expected values by reading the code, which doesn't replace running them.
- **HUD still unverified:** `node .hud-check/check.js` from the previous run also needed approval. I left `.hud-check/` in place.
- **Manual soft reset:** calling `triggerSoftReset` yourself below `18°` makes the beam jump straight to `18°`. The game only calls it past that angle, so I didn't change it.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 scaffold, seesaw physics, hand-drawn Canvas renderer, desktop/touch drop controls, starter data + minimalist HUD, and physics/`file://` tests are written. Neither the HUD nor the tests have been run yet (execution was not permitted in those runs).

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

### Broken or unfinished
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Run `node tests/physics.test.js` and fix any failures.
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

### Watch out for
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
- #169 Plan 159, step 9: Physics unit tests and file:// checks (milestone 1): claude_code, done; js/physics.js, tests/physics.test.js
- #168 Plan 159, step 8: Spirit-level indicator and minimalist HUD: claude_code, done; index.html, js/data.js, js/hud.js +1 more
- #167 Plan 159, step 7: Desktop and touch drop controls: gemini, done; index.html, js/config.js, js/input.js +1 more
- #166 Plan 159, step 6: Beam, fulcrum, and placeholder object renderer: gemini, done; index.html, js/renderer.js
- #164 Plan 159, step 5: Seesaw torque physics and soft reset: gemini, done; index.html, js/config.js, js/main.js +1 more
- #163 Plan 159, step 4: HTML5 canvas scaffold and game loop: gemini, done; index.html, js/config.js, js/main.js +1 more
- #162 Plan 159, step 3: Starter pack labels and UI copy: ollama, done; notes/ui_copy.md
- #161 Plan 159,
[...rest of STATE.md cut...]

## Recent decisions
None recorded yet.

## Files named in the task
- `Base Image.jpg` (image, 457234 bytes)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
