# Task: Credits screen

Add a Credits screen with a thank-you line, a link to appsbydan.com, a Buy me a coffee link to https://buymeacoffee.com/appsbydan, and a placeholder section for future helper credits (text from notes/menu_copy.md). Links open in a new tab with rel noopener. Include a Back button to the title screen. Files: js/main.js, js/renderer.js, js/hud.js. Constraints: no new dependencies. Done when both links open correctly and Back returns to title.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 218: Plan 213, step 5: Arcade mode difficulty select (codex; done)
Asked: After Arcade is chosen, show Easy, Medium and Hard options (plus Back) using the copy in notes/menu_copy.md. Each step up adds more commuters and increases the attention needed, using the existing fail rules. Put the commuter counts and pacing in js/config.js or js/data.js as one table. Files: js/main.js, js/config.js, js/data.js, js/crowd.js. Constraints: keep Zen behavior unchanged. Done when each difficulty starts with its configured commuter count.
Files changed: `.ai/plans/arcade-difficulty.md`, `STATE.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `tests/screens.test.js`
Agent's report:
```
Arcade now offers Easy, Medium, Hard, and Back using the supplied menu copy. Easy starts with **4** commuters, Medium with **6**, and Hard with **8**. Each step increases crowd size and pace. Arcade still uses the existing soft-reset rules, and Zen keeps its no-fail behavior.

Changed `js/main.js`, `js/config.js`, and `js/crowd.js`. The difficulty settings are in one table in `js/config.js`. Updated `tests/screens.test.js` and `STATE.md`.

**Verification:** All 152 tests passed, including starts from the Arcade menu at each difficulty. Claude approved the change through `ak-review`. Live browser checks remain open, and the sandbox blocked feature-branch creation.
```

### Run 219: Plan 213, step 6: Settings screen and track rotation (claude_code, sonnet; done)
Asked: Add a Settings screen with a music volume slider, an SFX volume slider, and a Tracks list where each song can be toggled in or out of rotation (labels from notes/menu_copy.md). Wire the volumes into js/music.js and js/sound.js, and skip excluded tracks when the music rotation picks the next song. Save the settings to localStorage and load them on start. Files: js/main.js, js/music.js, js/sound.js, js/songs.js, js/hud.js. Constraints: no new dependencies; a Back button returns to title. Done when a changed volume or excluded track survives a page reload.
Files changed: `js/main.js`, `js/music.js`, `js/sound.js`
Agent's report:
```
The Settings screen and track rotation are written, but I couldn't run the tests or try them in a browser. Running `node --test` needs an approval this session can't give, so none of this has been run.

**What it does**
- **Settings screen:** it has Music Volume, SFX Volume, one row per song, and Back. Labels come from `notes/menu_copy.md`.
- **Volumes are buttons, not sliders.** The screen is built from buttons, so each volume row steps 0–100% in 10s and wraps back to 0 when you click it. A true draggable slider would need new drawing and input code in `renderer.js` and `input.js`. Say if you want that.
- **Track rows:** each song row shows "Tracks: In rotation" or "Tracks: -" under its title. Clicking it toggles that song, and the last remaining song can't be excluded.
- **Saving:** settings are saved to localStorage (`mediocrity.settings`) on every change and loaded when the game starts.
- **Rotation:** none existed before, so I added `Music.next()`, which picks the next song that isn't excluded. It runs when a song finishes its loop and when a game starts on an excluded song.
- **Volume wiring:** music volume multiplies each stem's volume in `js/music.js`. SFX volume scales the impact sounds' master gain through a new `Audio.setVolume` in `js/sound.js`.

**Files:** `js/music.js` (settings store, rotation, music volume), `js/sound.js` (SFX volume), `js/main.js` (Settings screen, game-start check). `js/songs.js` and `js/hud.js` are unchanged, because the HUD already redraws the buttons when their labels change.

**Left open:** run `node --test tests/`, then check in a browser that a changed volume or excluded song survives a reload. I added no new tests and did not update `STATE.md`.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection and Arcade difficulty selection. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. All 152 automated tests pass. Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, Credits (copy from `notes/menu_copy.md`), mouse/touch/keyboard (arrows + Enter) navigation, Back button on every non-title screen, and game loop running only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Zen starts with six residents and keeps its slower waves and walking. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- Music (`js/songs.js` dat
[...rest of STATE.md cut...]

## Recent decisions
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- Plan 181: jumping: **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- Plan 196: poses, idle movement and drift labels: **Poses:** residents hold a pose from `Config.CROWD.POSES` (`arms-up`, `leaning`, `hands-on-hips`, `sitting`, `arms-folded`) for `POSE_DURATION_*` s; a centre visitor may hold `figure.pose…
- Plan 196: plank object interaction: **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius, mass }` in beam units (falling and carried items excluded), so `crowd.js`…

## Files named in the task
- `js/hud.js` (code, 42335 bytes, tags: js)

- `js/main.js` (code, 41841 bytes, tags: js)

- `js/renderer.js` (code, 107458 bytes, tags: js)

### `notes/menu_copy.md`
```
title_zen: Zen Mode  
title_arcade: Arcade  
title_settings: Settings  
title_credits: Credits  
desc_zen: Calm and very hard to lose.  
desc_arcade: More commuters, more attention needed.  
desc_settings: Adjust game settings.  
desc_credits: Credits and thank yous.  
theme_heading: Choose a Theme  
easy: Easy  
easy_desc: Simple gameplay.  
medium: Medium  
medium_desc: Balanced gameplay.  
hard: Hard  
hard_desc: Challenging gameplay.  
music_volume: Music Volume  
sfx_volume: SFX Volume  
tracks: Tracks  
in_rotation: In rotation  
back: Back  
credits_thanks: Thanks for playing!  
credits_site: Visit appsbydan.com  
credits_donate: Buy me a coffee  
credits_helpers: Thanks to our helpers, coming soon.
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
