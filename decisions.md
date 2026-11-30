# Decisions

## Milestone 2: crowd, first part (commute waves)
- **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts ignore other states (physics sets `sliding` during a soft reset).
- **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- **Wave timing:** every 12-18 s, 4-7 `leaving` figures share one random direction and enter 0.2-0.5 s apart. At most one new wave per update step. The timer is held during a soft reset, which also drops the pending wave; a fresh crowd follows.
- **Wave entry point:** figures start at the beam centre. The brief (section 4) says they start at one end and cross to the other.
- **Mass model:** each figure weighs `1.0` (`SILHOUETTE_MASS`) and counts only while on the beam and not sliding. The game shares `crowd.figures` as `world.crowd`, so each is weighed once; a separate crowd passed to physics counts as total mass at its centre of mass. Tuning is open (see `STATE.md`).
