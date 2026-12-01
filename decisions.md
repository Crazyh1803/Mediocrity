# Decisions

## Milestone 2: crowd, first part (commute waves)
- **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass readouts ignore unlisted states (physics sets `sliding` during a soft reset). Plan 181 added more states (below).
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
