# Task: Title screen and back navigation

Add a screen manager and an opening title menu with four buttons: Zen Mode, Arcade, Settings, Credits. Use the labels and descriptions from notes/menu_copy.md. Support mouse, touch and keyboard (arrows and Enter). Every screen except the title has a Back button that returns to the previous screen. The game loop runs only when a mode is started. Files: js/main.js, js/input.js, js/renderer.js, js/hud.js, index.html. Constraints: no new dependencies, keep the existing game logic unchanged. Done when the title screen renders and navigates to each placeholder screen and back.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 214: Plan 213, step 1: Menu copy draft (ollama, qwen2.5-coder:14b-16k; done)
Asked: Write short UI copy for a casual pixel-art city game with these exact keys, one 'key: value' per line, no other text. Keys: title_zen (Zen Mode), title_arcade (Arcade), title_settings (Settings), title_credits (Credits), desc_zen (one line, max 12 words, calm and very hard to lose), desc_arcade (one line, max 12 words, more commuters and more attention needed), desc_settings (one line, max 10 words), desc_credits (one line, max 10 words), theme_heading (Choose a Theme), easy (Easy), easy_desc (one line, max 10 words), medium (Medium), medium_desc (one line, max 10 words), hard (Hard), hard_desc (one line, max 10 words), music_volume (Music Volume), sfx_volume (SFX Volume), tracks (Tracks), in_rotation (In rotation), back (Back), credits_thanks (one line, max 15 words, thanks the player), credits_site (Visit appsbydan.com), credits_donate (Buy me a coffee), credits_helpers (Thanks to our helpers, coming soon). Keep every value under 80 characters.
Files changed: `notes/menu_copy.md`
Agent's report:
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

### Run 215: Plan 213, step 2: Add third song to rotation (claude_code, sonnet; done)
Asked: A new song was added to assets/audio but is not yet in the file list; find its stems (names like <Song> (<mix>)_bass.m4a, _drums.m4a, _other.m4a). If found, register it in js/songs.js the same way the two existing songs are registered, with the same stem handling, and make sure it plays in the mix. If no new stems exist, make no change and report that clearly. Do not touch other systems. Done when the game still loads and the song list has three entries.
Files changed: `js/songs.js`
Agent's report:
```
I registered one new song, but the list now has two entries, not three, because the project only ever had one song registered.

- **What was in the folder:** `assets/audio` holds stems for two songs: "Porch Light Glow (Gritty Vinyl)" and "Dusty Crate Loop (Tight Grit Mix)". Only Porch Light Glow was in `js/songs.js`. The task assumed two songs were already registered, but they weren't.
- **What I changed:** In `js/songs.js` I added a `dusty-crate-loop` entry with `other`, `bass` and `drums` stems. It uses the same handling as Porch Light Glow. The melody stays at full volume on both sides, and drums and bass thin out and then cut at the Golden Mean edge.
- **Playback:** I didn't change `js/music.js` or anything else. I'm assuming `Music` plays whatever is in the list, as it does for the first song.
- **Not verified:** My attempt to load `songs.js` in node was blocked, so I haven't confirmed the entry count or that the game loads. Please check that in a browser.
- **Open question:** There is no third song's stems in the folder. If you meant to add another song, its files haven't been added yet. I didn't update `STATE.md`.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. Milestone 2's crowd lives on the plank, uses and removes items, and fades when leaving. The first song (Porch Light Glow, 3 stems) plays and fades its stems with the beam tilt. The six earlier automated suites passed, including seeded five-minute game-loop runs; the new `tests/music.test.js` and the re-run after the music change have not been run yet. Desktop and portrait browser checks remain unverified because Edge access was blocked.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Six residents start on the plank. Waves from the centre fill open spots up to ten figures. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- Music (`js/songs.js` data, `js/music.js` = `Mediocrity.Music`): looping `<audio>` stems with per-side tilt mix curves (see decisions.md). Porch Light Glow thins the drums and bass together near the Golden Mean edge on either side and cuts both completely once the edge is crossed; the melody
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
  <script src="js/crowd.js"></script>
  <script src="js/renderer.js"></script>
  <script src="js/input.js"></script>
  <script src="js/hud.js"></script>
  <script src="js/sound.js"></script>
  <script src="js/songs.js"></script>
  <script src="js/music.js"></script>
  <script src="js/main.js"></script>
</body>
</html>
```

- `js/hud.js` (code, 30242 bytes, tags: js)

- `js/input.js` (code, 29257 bytes, tags: js)

- `js/main.js` (code, 27558 bytes, tags: js)

- `js/renderer.js` (code, 90847 bytes, tags: js)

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
