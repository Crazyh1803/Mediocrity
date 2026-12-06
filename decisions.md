# Decisions

## Live wallpaper: opt-in variant, no object dropping
Built only with `-PliveWallpaper=true` (separate `liveWallpaper` flavor and app id), so the default build is unchanged. It runs Zen with `?wallpaper=1`, which sets `Config.ZEN.NO_DROPS`: the player can't drop objects, because a wallpaper is ambient and touches on a home screen shouldn't start play.

## Scheduler tuning values
Seconds of play, in `Config.SCHEDULER`. Picked from the Plan 273 brief and code reasoning; not yet playtested.
- **Animations, minimum 25 / average 60:** inside the briefed 20–30 and 45–90. Gaps are drawn evenly from 25 to 95; an action lasts 8–15, so each one has quiet around it.
- **Conversations, minimum 8 / average 20:** gaps from 8 to 32, so talk comes about three times as often and carries the quiet stretches.
- **First start, 8 for animations and 0 for talk:** talk opens the session; the first animation follows soon after.
- **Cooldown 240:** "several minutes"; one animation can start at most twice in any first 5 minutes.
- **New-animation gap 120:** spaces out preferred debuts so the roughly 40 animations are not spent early. It is a preference: an unseen one may still play if no seen one is available.
- **Side wait 12:** keeps play and work taking turns without stalling when the side due has no room or no free figure.

## Scheduler: when animations and conversations start
- `js/scheduler.js` gates side actions, yoga, meditating, dancing and sword fights ("animations"), and talk groups and speech bubbles ("conversations"). Item uses, carries, standing poses and walking are not gated. Tuning: `Config.SCHEDULER`.
- Gaps run start to start in play time. An animation starts when the figure begins performing, and only one is on its way at a time.
- Play and work take turns; the other side may go if the side due cannot start for `SIDE_WAIT_SEC`. Side rules are unchanged.
- One scheduler per page load (survives restarts and mode changes, not saved). A talk group's first speech bubble counts as part of that conversation. The director no longer keeps someone talking at every moment.

## Task sides: play left, work right
- A task's list follows where it happens, not where the figure spawned (replaces "Figures keep their side for life" below). Its whole span must stay on that half of `CENTRE_LINE_X`; walks to find room stay on the same half.
- Yoga, meditating, dancing, sword fighting and reading an item are play (left only). Leaning, sitting, carrying, talking, standing poses and strolling are allowed on both sides.

## Plan 232 (Milestone 1): fun/work crowd split and cross-centre dialogue
- **Sides:** left side is fun activities (`Config.SIDES.FUN`, `'fun'`), right side is work activities (`Config.SIDES.WORK`, `'work'`). Each figure keeps its spawn-side affiliation and activity pose or prop via `Data.pickActivity(side)`.
- **Dialogue:** nearby figures can talk on the same side or across the centre line using `notes/stick_dialogue.md`, one speech bubble at a time with cooldowns. Run 248 grew the script to 35 pairs, mostly everyday chat about the figures' made-up lives (pets, family, hobbies) with the original game-talk pairs mixed in; pairs still play in order and wrap.
- **Milestone 1 files changed:** `notes/work_activities.md`, `notes/fun_activities.md`, `notes/stick_dialogue.md`, `js/config.js`, `js/data.js`, `js/crowd.js`, `js/renderer.js`, `tests/sides_dialogue.test.js` (plus `decisions.md`, `STATE.md`).

## Stick figure actions: 20 per side, no overlap, no swimming
- **Actions:** 20 work and 20 fun entries in `js/data.js` (mirrored in `notes/*_activities.md`), each with a `reach` `[behind, ahead]` in figure heights. Figures keep their side for life but pick a new action each time (replaces the lifelong activity of Plan 232). Between actions they just stand.
- **No overlap:** acting, talking, sparring, item use and animated poses each hold a span (`Crowd.getActionSpan`), reserved while walking to it. A new one starts only on a clear span; it may cover a figure that is just standing or walking.
- **Pathing:** spots are sampled over the whole plank (`SPOT_LIMIT` 0.93), preferring room within a small tilt allowance (`SPOT_TILT_SLACK_DEG`); figures often walk to a roomy spot before acting.
- **Swimming** in the coffee mug is removed; the mug is only leaned on.
- **Depth (run 249):** `figure.depth` runs from -1 (back edge of the top face) to 1 (front). Each walk picks a new one (hashed, not from `crowd.rng`); item use and carrying end at 0, sword partners share a depth. Action spacing is still judged along the beam only.
- **Jumping (run 249):** jumpers, and anything they carry, are redrawn as square pixels that drop out in 16 steps over the fall. The crowd model's `alpha` is unchanged; the renderer only uses it if there is no offscreen canvas.

## Music: stem songs that follow the beam (first song: Porch Light Glow)
- **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per side (`slackers` for theta < 0, `overachievers` for theta > 0) as `[degrees, gain]` points, read with linear interpolation; two points at the same degree make a hard cut. Every stem is at full gain at level. To add a song, add its files and one entry; `Config.AUDIO.MUSIC_SONG` picks the song, `Music.load(id)` swaps it.
- **Porch Light Glow mix (revised run 212):** the drums and bass drop out together on both sides (slackers and overachievers); the melody (`other`) stays on both sides. Each lost stem thins from 1 to 0.65 between half the Golden Mean (2.25 deg) and its edge (4.5 deg), then cuts to 0 once the edge is crossed (`CUT_AT_EDGE` in `songs.js`, tied to `GOLDEN_MEAN_DEG`). Drop-outs use the fast `MUSIC_CUT_SECONDS` (0.1 s); fades and returns use `MUSIC_FADE_SECONDS`.
- **Playback:** `js/music.js` (`Mediocrity.Music`) uses looping `<audio>` elements and `element.volume`, not WebAudio: on `file://` a MediaElementSource counts as cross-origin and plays silence. Music starts on the first user gesture. `main.js` calls `Music.update(dt, theta)` each fixed step; gains ease toward their curve with `MUSIC_FADE_SECONDS` (0.8 s), scaled by `MUSIC_LEVEL` (0.5). Once a second, stems that drift more than 60 ms from the first stem snap back to it, including across the loop point. `Audio.setMuted` also pauses or resumes the music.

## Plan 213: menus, Zen and Arcade, Settings, Credits, second song
- **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to difficulty select (Easy, Medium, Hard). Every other screen has Back (button or Escape) to the previous one. The game loop runs only after `startMode()`.
- **Zen:** `Config.ZEN`: the beam never soft-resets (`NO_FAIL`; tilt held below 0.9 of the tipping angle, outward velocity zeroed). Gentle crowd: 6 residents at the start, waves 2.5x less often, at most 2 per wave, max 8 figures, walking at 0.6 speed.
- **Arcade:** the existing soft reset stays. `Config.ARCADE` per difficulty (sizePerSide / min-max figures / wave interval scale / wave size max / speed): Easy 2 / 5-7 / 1.5x / 2 / 0.8; Medium 3 / 7-10 / 1x / 3 / 1 (the `CROWD` defaults); Hard 4 / 9-12 / 0.7x / 4 / 1.2.
- **Settings:** music volume, effects volume (stepped buttons) and a per-track include/exclude list, saved in `localStorage` key `mediocrity.settings` (`Mediocrity.Settings`, in `js/music.js`). `Music.next()` skips excluded tracks; if all are excluded, all play. The last remaining track cannot be excluded. Corrupt or blocked storage falls back to defaults.
- **Credits:** thank-you line, links to appsbydan.com and https://buymeacoffee.com/appsbydan (`target="_blank"`, `rel="noopener"`), and a placeholder for helper credits. Copy is in `notes/menu_copy.md`.
- **Songs:** `Dusty Crate Loop` (`dusty-crate-loop`, 3 stems, same Golden Mean cut curves) was added in run 215 beside Porch Light Glow. `Midnight Hangang` (`midnight-hangang`) and `Seoul Loop` (`seoul-loop`, files named `Seoul Loop (Tight)`; it replaced `Seoul Rain`) were added later, 3 stems each (Midnight Hangang's vocals stem was dropped in run 278). Every song's artist is `DJ Cipher D`. A test requires every `.m4a` in `assets/audio/` to be registered in `js/songs.js`.

## Crowd rules (run 206): commuters become residents
Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- **Passing allowed:** figures walk past each other. There is no queue, no shared direction, no `MAX_ON_PLANK` and no "plank must be empty" rule. Only the spots figures stand on are kept `MIN_SPACING` apart: each side has `GROUND_SPOTS` (8) ground spots, and a walker reserves its target (`isSpotFree`).
- **Population:** the game starts with `SIZE_PER_SIDE` (3) residents per end. Commute waves are on: every 12-18 s, if the scene holds fewer than `MAX_FIGURES` (10), 2-3 commuters walk out from the centre to one end (the higher end if the beam is outside the Golden Mean, otherwise the emptier side). At the end each steps down to a free ground spot and stays as a resident, jumps down to one (`JUMP_CHANCE`), or walks on and fades out of the scene (`PASS_THROUGH_CHANCE`, the only figures `Crowd.update` removes).
- **Routine:** an idle resident waits `ROUTINE_WAIT_*` s, then picks by `ROUTINE_WEIGHTS`: pose (sit, lean, stretch...), stroll to another spot on its side, gather a talk group, visit the plank centre, carry an item, or look around. States: `idle`, `strolling` (walk to `targetX`, then `figure.plan`), `posing`, `talking`, `on-plank` (centre stay), `jumping`; `walking`/`leaving`/`standing` as before.
- **Staying put:** a walk only starts if at least `MIN_STILL` (3) others stay put afterwards (plus `STILL_SLACK` for a random pick); otherwise the resident poses instead.
- **Talking:** an anchor stays put; 1-2 others on its side join, staying if within 3 spots or walking to a free spot beside it. Once two are together the group talks: they face each other, one speaks for 1.2-3.2 s then another. A group whose time is up keeps talking until another group talks, or for `TALK_OVERTIME_MAX_SEC`. Two centre visitors may talk on the plank.
- **Director:** `Crowd.update` keeps a talk group going and starts a centre visit or a carry once none has started for 35 s, so each happens about once a minute.
- **Centre visits:** to a free spot within `CENTRE_RANGE` of the middle, or beside a large item within `CENTRE_LEAN_RANGE` to lean on it; stay 5-12 s, then walk to a free ground spot on either end, jumping down from `JUMP_TAKEOFF_DIST` short of the end with `JUMP_CHANCE`.
- **Carrying:** one carry at a time. A resident walks to an item, picks it up and takes it on to the plank end beyond it, then sets it down on the ground. Only if the balance tilt (torque / `SPRING_K`, with every item and figure on the beam) stays below `CARRY_SAFE_FRACTION` (0.75) of the tipping angle at every leg end, including after the set-down; rechecked at pick-up. `Crowd.update` reports `pickup`/`setdown` in `crowd.events`; `js/main.js` applies them with `Physics.pickUpObject`/`setDownObject` and moves the item with `moveCarriedObject` each step. A carried item weighs at its carrier's x while the carrier is on the plank; a soft reset slides it off with its carrier. Items set down move to `world.groundObjects`, weigh nothing and fade out after `GROUND_ITEM_LIFESPAN` (10 s).
- **Mass:** `SILHOUETTE_MASS` (and `PHYSICS.CROWD_MASS`) is 0.15: ten figures near one end tilt the beam about 16 degrees, short of tipping.
- **Soft reset:** keeps the same crowd object; only figures on the plank slide off. Nobody is added back; waves refill the scene. `Crowd.refillSides` and `getOccupancy` are gone.
- **Narrow screens:** `getGroundPosition` keeps ground spots at least half a figure apart; where there is too little room past the plank end, the spots move in under the outer end of the plank.
- **Drawing:** a speaker swaps between `gesture` and its stance and shows a small speech mark; listeners nod (`TALK_MOTION`). A carrier holds its item overhead (arms up), drawn at 0.6 scale.

## Milestone 2: crowd, first part (commute waves)
- **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- **Wave entry point:** figures start at the beam centre. The brief (section 4) says they start at one end and cross to the other.
- **Mass model:** a figure counts only while on the beam and not sliding or jumping. The game shares `crowd.figures` as `world.crowd`, so each is weighed once; a separate crowd passed to physics counts as total mass at its centre of mass.

## Plan 181: jumping
- **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.

## Plan 181: item impact sounds
- **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- **Plank knock:** every material except `wood` also plays a short, shared 165 Hz knock.
- **Item mapping:** each tier's `material` is in `js/data.js`: light `metal` (the paperclip), medium `ceramic`, heavy `paper`.
- **Playback:** one sound per `land` event, chosen by material only (impact speed does not change it). Unknown materials are silent.
- **Start and mute:** audio unlocks on the first user gesture; muting blocks new sounds and silences ringing ones.

## Plan 196: poses, idle movement and drift labels
- **Poses:** residents hold a pose from `Config.CROWD.POSES` (`arms-up`, `leaning`, `hands-on-hips`, `sitting`, `arms-folded`) for `POSE_DURATION_*` s; a centre visitor may hold `figure.pose` while it stays.
- **Pose and idle drawing:** still figures draw from `Config.CROWD.POSE_SHAPES` (fallback `stand`) with per-figure seeded `IDLE_MOTION` (sway, breath bob, arm shuffle, periodic head look) computed in `js/renderer.js` only. Moving figures swing limbs by distance walked; jumpers drop poses.
- **Drift labels removed:** player-facing `The Slackers` and `The Overachievers` labels and HUD drift tags were removed (`js/data.js`, `js/hud.js`, `notes/ui_copy.md`), leaving the pulsing spirit-level side and calm whispers. `slackers` and `overachievers` remain internal zone ids only.

## Plan 196: plank object interaction
- **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius, mass }` in beam units (falling and carried items excluded), so `crowd.js` stays free of physics internals. Each figure considers each item once per trip.
- **Size thresholds:** items up to `SMALL_OBJECT_MAX_RADIUS` (light) are hopped; items from `LARGE_OBJECT_MIN_RADIUS` up (medium, heavy) can be leaned on; anything between is walked past.
- **Hopping:** a figure walking on the plank (commuter or resident) may hop a small item (`HOP_CHANCE`) along a `figure.lift` arc (`HOP_HEIGHT`) starting and landing on the plank (`HOP_CLEARANCE`), unless the landing is past where it is going.
- **Leaning:** a figure staying `on-plank` (or idle on the plank) may lean beside a large item just ahead (`posing` + `LEAN_POSE`, `LEAN_CHANCE`, `LEAN_DURATION_*` s), then returns to its state; the lean ends early if the item goes.

## Conversations live in notes/
Mini conversations are kept in `notes/` (mundane, whimsical, stick dialogue) and loaded into the `SPEECH_LINES` pool in `js/crowd.js`.
