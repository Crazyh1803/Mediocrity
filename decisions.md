# Decisions

## Milestone 2: crowd, first part (commute waves)
- **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass readouts ignore unlisted states (physics sets `sliding` during a soft reset). Plans 181 and 196 added more states (below).
- **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- **Wave timing:** every 12-18 s, 4-7 `leaving` figures alternate directions (random first) and enter 0.2-0.5 s apart. At most one new wave per update step. The timer is held during a soft reset, which also drops the pending wave; a fresh crowd follows.
- **Wave entry point:** figures start at the beam centre. The brief (section 4) says they start at one end and cross to the other.
- **Mass model:** each figure weighs `1.0` (`SILHOUETTE_MASS`) and counts only while on the beam and not sliding. The game shares `crowd.figures` as `world.crowd`, so each is weighed once; a separate crowd passed to physics counts as total mass at its centre of mass. Tuning is open (see `STATE.md`).

## Plan 181: plank-side crowd, occupancy and jumping
- **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and `jumping`; a figure on the plank weighs in all of these except `jumping`.
- **No passing:** only the idle member nearest the plank sets off, all crossers head the same way at least `MIN_SPACING` apart, and crossings take turns with commute waves.
- **Occupancy limit:** at most `MAX_ON_PLANK` (4) side members, counted from setting off until they step off the far edge or jump. Commuters don't count.
- **Turns:** ready members of the crossing side queue at its edge and all set off before the turn changes; otherwise the side with the longest-waiting member goes next.
- **Jump trigger:** only when a mid-crossing stop ends, with chance `JUMP_CHANCE` (0.3), toward the nearer plank end.
- **Jump limits:** one jumper at a time, and the landing spot must exist and be clear, otherwise the member walks on. While someone is airborne nobody sets off or queues and no wave starts.
- **Landing:** a ballistic arc to `PHYSICS.GROUND_Y`; the member is then `idle` on that side with a new wait.

## Staying on the plank (run 194)
- **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- **Plank end:** a commuter jumps off with `JUMP_CHANCE` and stands on the ground for good; otherwise, or if it cannot jump yet, it turns back as `walking`.
- **Population:** a wave is trimmed so walkers and commuters never exceed `WAVE_SIZE_MAX`.
- **Soft reset:** figures on the ground or mid-jump stay and carry into the next crowd.

## Plan 181: item impact sounds
- **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- **Plank knock:** every material except `wood` also plays a short, shared 165 Hz knock.
- **Item mapping:** each tier's `material` is in `js/data.js`: light `metal` (the paperclip), medium `ceramic`, heavy `paper`.
- **Playback:** one sound per `land` event, chosen by material only (impact speed does not change it). Unknown materials are silent.
- **Start and mute:** audio unlocks on the first user gesture; muting blocks new sounds and silences ringing ones.

## Side members in the game (run 204)
- **Start and reset:** the game populates both sides at start and restart; after a soft reset `Crowd.refillSides` tops the crowd back up to `2 * SIZE_PER_SIDE`, emptier side first.
- **No commute waves:** the game uses `createCrowd({ waves: false })`. Commuters who turned back stayed aboard as walkers, blocking crossings and plank gatherings, and extra arrivals would exceed the side capacity. Crossings are now the traffic over the plank.
- **Tuning:** `CROSS_WAIT_MAX_SEC` 30 to 60 and pose duration 1.5-4.5 s to 3-8 s, so members spend longer hanging out and posing.

## Plan 196: crowd hangouts, poses, idle movement and drift labels
- **Hangouts:** `hanging-out` lets idle side members (not ready to cross) stroll to a clear spot on their side, or lets the front-most member gather within `HANGOUT_MIDDLE_RANGE` of the plank centre when the plank is free of crossers, walkers, commuters and due waves, stay `HANGOUT_STAY_*` s, then return home. Gatherers count toward `MAX_ON_PLANK`, keep left-of-right order, reserve return spots and hold crossings/waves until back; `MIN_SPACING` and no-passing always hold.
- **Poses:** `posing` lets idle side members hold a pose from `Config.CROWD.POSES` (`arms-up`, `leaning`, `hands-on-hips`, `sitting`, `arms-folded`) for `POSE_DURATION_*` s before returning to `idle`. Paused `on-plank` and staying `hanging-out` figures may hold `figure.pose` without changing state. Both `hanging-out` and `posing` weigh while on the plank.
- **Pose and idle drawing:** still figures draw from `Config.CROWD.POSE_SHAPES` (fallback `stand`) with per-figure seeded `IDLE_MOTION` (sway, breath bob, arm shuffle, periodic head look) computed in `js/renderer.js` only. Moving figures (`walking`, `leaving`, `crossing`, strolling `hanging-out`) swing limbs by distance walked; jumpers drop poses.
- **Drift labels removed:** player-facing `The Slackers` and `The Overachievers` labels and HUD drift tags were removed (`js/data.js`, `js/hud.js`, `notes/ui_copy.md`), leaving the pulsing spirit-level side and calm whispers. `slackers` and `overachievers` remain internal zone ids only.

## Plan 196: plank object interaction
- **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius }` in beam units (falling items excluded), so `crowd.js` stays free of physics internals. Each figure considers each item once per trip.
- **Size thresholds:** items up to `SMALL_OBJECT_MAX_RADIUS` (light) are hopped; items from `LARGE_OBJECT_MIN_RADIUS` up (medium, heavy) can be leaned on; anything between is ignored.
- **Hopping:** crossers and commuters (`leaving`, not `walking`) may hop a small item (`HOP_CHANCE`) along a `figure.lift` arc (`HOP_HEIGHT`) starting and landing on the plank (`HOP_CLEARANCE`). Crossers skip hopping if someone ahead blocks landing, and shift any stop due mid-hop to landing.
- **Leaning:** a figure stopped `on-plank`, idle on the plank, or a crosser with its stop still due may lean beside a large item (`posing` + `LEAN_POSE`, `LEAN_CHANCE`, `LEAN_DURATION_*` s), then return to `on-plank` or `idle`. Leaning uses the crosser's one stop, still counts toward `MAX_ON_PLANK`, and ends early if the item goes.
