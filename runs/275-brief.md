# Task: Timing scheduler for animations and conversations

Add a shared scheduler in a new js module (for example js/scheduler.js) and wire it into the existing activity and conversation triggers (js/crowd.js, js/main.js, js/stick dialogue code, js/data.js). Requirements: (1) animations have a minimum gap between them (about 20 to 30 seconds of play time), an average gap of about 45 to 90 seconds, and a cooldown per animation so the same one doesn't repeat for several minutes; (2) conversations can fire more often, with a shorter minimum gap and average gap; (3) play and work get a balanced share of triggers, with the chosen side from the side rules still respected; (4) a fresh session must not show every animation in its first 5 minutes, so track which ones have been shown and prefer unseen ones only after a long-enough gap. Keep all tuning numbers in js/config.js. Don't add new dependencies.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 274: Plan 273, step 1: Enforce side rules for play and work tasks (claude_code, sonnet; done)
Asked: In this game, play tasks (notes/fun_activities.md) must only happen on the left side of the plank and work tasks (notes/work_activities.md) only on the right side. Find where activities and animations are chosen and triggered (start with js/crowd.js, js/main.js, js/data.js, js/physics.js, js/renderer.js). Make the chooser pick only play activities when the activity point is on the left side of the plank and only work activities on the right side, and make sure no task starts on the wrong side. Don't change the look of the animations or the physics. Don't add new dependencies.
Files changed: `.ai/reviews/20261204-160620-claude.md`, `.ai/reviews/latest.md`, `STATE.md`, `decisions.md`, `js/config.js`, `js/crowd.js`, `tests/crowd.test.js`, `tests/sides_dialogue.test.js`, `tests/task_sides.test.js`
Agent's report:
```
Play tasks should now only happen on the left half of the plank and work tasks only on the right. **I couldn't run any tests**, because `node --test tests/` needed approval and `ak-test` stopped with `TEST_CMD is not set`. Nothing has been checked in a browser either.

## What changed
- **Choosing actions (`js/crowd.js`):** the list now depends on where the figure is when it picks, not where it spawned. A figure that walks to the right half does work there, and one that walks left plays.
- **No crossing the middle:** the whole action, props included, has to fit on its own half. If it only fits by walking somewhere else, the figure stays on the same half.
- **Other play tasks:** yoga, meditating, dancing, sword fighting and reading an item are chosen outside the 40-action lists. These are now left-only too; for a sword fight, both fighters have to fit on the left.
- **Allowed on both sides:** talking, leaning, sitting, carrying, standing poses and walking. None of them is in either activity list.
- **Look and physics:** I didn't change any drawing or physics code, and added no dependencies.

You may notice less sword fighting and reading, since they can no longer start on the right.

## Other files
- **Tests:** I added `tests/task_sides.test.js` and updated `tests/crowd.test.js` and `tests/sides_dialogue.test.js` to match the new rule.
- **Notes:** I updated the comment in `js/config.js`, `STATE.md` and `decisions.md`. The new decision replaces the old "figures keep their side for life" rule.

## Review
- `ak-review` returned **APPROVE**, but the reviewer was another Claude run, so it isn't a check by a different agent.
- It raised two low-severity points, an outdated comment and missing right-side tests. I fixed both after the review, and those fixes weren't re-reviewed.
- **Delegated:** only the review (`ak-review` → Claude). The change itself was small, so I made it directly.

## Still open
- Run `node --test tests/`. The new and edited tests depend on seeded random behaviour, so some may need adjusting.
- `TEST_CMD` needs setting in `.agent.env` so `ak-test` works. I didn't change it.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle); runs 224 and 225 and their tests have not been run yet. Run 226 added the jukebox bar and Settings > Background Tracks; its tests have not been run either (node was not allowed in that session). The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and the two songs registered at the time. Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Task sides (see `decisions.md`): play happens only left of the centre line, work only right, chosen by where the figure is (yoga, meditate, dance, sword fights and reading count as play); not yet run (`tests/task_sides.test.js`). Each side has 20 actions (`js/data.js`, `notes/*_activities.md`; drawings in `js/renderer.js`); figures pick a new one each time and otherwise just stand. Actions never overlap each other (they may cover a standing figure), and figures walk across the whole plank to find room. Nearby figures also talk (`notes/stick_dialogue.md`, mirrored in `js/crowd.js` `SPEECH_LINES`; 35 line-and-reply pairs, mostly small talk about their made-up lives, played in order and wrapped; one bubble at a time). Figures also walk and act across the plank's depth, and jumpers break up into vanishing 8-bit pixels (`tests/depth.test.js`). Runs 247 (actions: spacing, pathing, 24 new drawings, swimming removed; `tests/actions.test.js`), 248 (dialogue) and 249 (depth, disso
[...rest of STATE.md cut...]

## Recent decisions
- Task sides: play left, work right: A task's list follows where it happens, not where the figure spawned (replaces "Figures keep their side for life" below). Its whole span must stay on that half of `CENTRE_LINE_X`; walks to find room sta…
- Plan 232 (Milestone 1): fun/work crowd split and cross-centre dialogue: **Sides:** left side is fun activities (`Config.SIDES.FUN`, `'fun'`), right side is work activities (`Config.SIDES.WORK`, `'work'`). Each figure keeps its spawn-side…
- Stick figure actions: 20 per side, no overlap, no swimming: **Actions:** 20 work and 20 fun entries in `js/data.js` (mirrored in `notes/*_activities.md`), each with a `reach` `[behind, ahead]` in figure heights. Figures keep their side f…
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Plan 213: menus, Zen and Arcade, Settings, Credits, second song: **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to diff…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- Plan 181: jumping: **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- Plan 196: poses, idle movement and drift labels: **Poses:** residents hold a pose from `Config.CROWD.POSES` (`arms-up`, `leaning`, `hands-on-hips`, `sitting`, `arms-folded`) for `POSE_DURATION_*` s; a centre visitor may hold `figure.pose…

## Files named in the task
- `js/config.js` (code, 18481 bytes, tags: js)

- `js/crowd.js` (code, 78839 bytes, tags: js)

### `js/data.js`
```
(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  var SIDES = Mediocrity.Config.SIDES;

  // reach: [behind, ahead], how far the figure and its prop extend from its
  // feet, in figure heights. crowd.js keeps actions from overlapping with it
  function activities(side, rows) {
    return rows.map(function (row) {
      return { name: row[0], description: row[1], side: side, reach: [row[2], row[3]] };
    });
  }

  // Source: notes/work_activities.md
  var WORK = activities(SIDES.WORK, [
    ['jackhammer', 'Stick figure breaks pavement with a jackhammer.', 0.2, 0.4],
    ['sledgehammer', 'Stick figure swings a heavy sledgehammer.', 0.45, 0.65],
    ['shovel', 'Stick figure digs with a shovel.', 0.25, 0.65],
    ['lawnmower', 'Stick figure pushes a lawnmower across the grass.', 0.3, 0.85],
    ['wheelbarrow', 'Stick figure hauls a loaded wheelbarrow.', 0.25, 0.75],
    ['paint roller', 'Stick figure rolls paint on a building site.', 0.2, 0.55],
    ['chainsaw', 'Stick figure cuts a log with a chainsaw.', 0.3, 0.7],
    ['pickaxe', 'Stick figure chips at rock with a pickaxe.', 0.45, 0.7],
    ['sweeping', 'Stick figure sweeps up with a broom.', 0.2, 0.65],
    ['hammering', 'Stick figure hammers a nail into a post.', 0.35, 0.55],
    ['sawing', 'Stick figure saws a plank on a sawhorse.', 0.25, 0.75],
    ['typing', 'Stick figure types at a desk.', 0.35, 0.75],
    ['phone call', 'Stick figure takes a call, pacing in place.', 0.3, 0.35],
    ['presenting', 'Stick figure points at a chart.', 0.25, 0.8],
    ['mopping', 'Stick figure mops beside a bucket.', 0.45, 0.65],
    ['welding', 'Stick figure welds, throwing sparks.', 0.25, 0.7],
    ['stacking boxes', 'Stick figure stacks boxes.', 0.25, 0.75],
    ['raking', 'Stick figure rakes leaves into a pile.', 0.25, 0.8],
    ['climbing a ladder', 'Stick figure climbs a ladder.', 0.2, 0.5],
    ['surveying', 'Stick figure sights through a surveying tripod.', 0.25, 0.65]
  ]);

  // Source: notes/fun_activities.md
  var FUN = activities(SIDES.FUN, [
    ['painting', 'Stick figure draws on a canvas.', 0.2, 0.65],
    ['yoga', 'Stick figure performs yoga poses.', 0.4, 0.4],
    ['sword fighting', 'Stick figure practices sword fighting.', 0.3, 0.85],
    ['meditating', 'Stick figure meditates under a tree.', 0.45, 0.3],
    ['dancing', 'Stick figure dances to music.', 0.25, 0.5],
    ['playing guitar', 'Stick figure plays a guitar.', 0.2, 0.45],
    ['exercising', 'Stick figure exercises in a park.', 0.35, 0.35],
    ['juggling', 'Stick figure juggles balls.', 0.35, 0.35],
    ['fishing', 'Stick figure fishes with a rod.', 0.25, 0.85],
    ['flying a kite', 'Stick figure flies a kite.', 0.25, 0.85],
    ['reading', 'Stick figure sits and reads a book.', 0.25, 0.55],
    ['napping', 'Stick figure naps on a pillow.', 0.6, 0.55],
    ['blowing bubbles', 'Stick figure blows soap bubbles.', 0.2, 0.8],
    ['jumping rope', 'Stick figure skips rope.', 0.5, 0.5],
    ['hula hooping', 'Stick figure spins a hula hoop.', 0.4, 0.4],
    ['drumming', 'Stick figure plays a drum.', 0.2, 0.65],
    ['stargazing', 'Stick figure looks through a telescope.', 0.25, 0.7],
    ['playing with a yo-yo', 'Stick figure plays with a yo-yo.', 0.2, 0.45],
    ['roasting marshmallows', 'Stick figure toasts a marshmallow over a campfire.', 0.3, 0.8],
    ['sipping tea', 'Stick figure sips tea beside a little table.', 0.25, 0.65]
  ]);

  function getActivities(side) {
    return side === SIDES.WORK ? WORK : side === SIDES.FUN ? FUN : null;
  }

  // Random entry from one side's list (Config.SIDES); null for any other side.
  // rng is an optional [0, 1) function, default Math.random.
  function pickActivity(side, rng) {
    var list = getActivities(side);
    if (!list) return null;
    return list[Math.floor((rng || Math.random)() * list.length)];
  }

  // Player-facing copy and starter data, kept as plain JS so file:// needs no fetch().
  // Copy source: notes/ui_copy.md. Pack table: GDD section 6.
  // Physics tuning (mass, radius, thresholds) stays in js/config.js.
  Mediocrity.Data = {
    starterPackId: 'everyday_desk',

    // material: impact sound in js/sound.js (names from notes/impact_sounds.md)
    tiers: {
      light: {
        label: 'Light',
        itemName: 'Paperclip & Sticky Note',
        tagline: 'Tiny but mighty.',
        material: 'metal' // the paperclip is what clicks on the plank
      },
      medium: {
        label: 'Medium',
        itemName: 'Ceramic Coffee Mug',
        tagline: 'Balanced and cozy.',
        material: 'ceramic'
      },
      heavy: {
        label: 'Heavy',
        itemName: 'Thick Hardcover Manual',
        tagline: 'Dense and reassuring.',
        material: 'paper'
      }
    },

    // Keyed by the zone ids in Config.ZONES
    zones: {
      slackers: {
        position: 'Left Drift',
        description: 'Casually off-center.',
        whisper: 'Feeling a bit light.'
      },
      golden_mean: {
        position: 'Center Balance',
        label: 'The Golden Mean',
        description: 'Perfect equilibrium.',
        whisper: "Everything's just right."
      },
      overachievers: {
        position: 'Right Drift',
        description: 'Tightly weighted.',
        whisper: 'Slightly top-heavy, but okay.'
      }
    },

    // Ordered by unlock requirement (seconds of Golden Mean playtime)
    vibePacks: [
      { id: 'everyday_desk', name: 'Everyday Desk', unlockSeconds: 0 },
      { id: 'analog_lounge', name: 'Analog Lounge', unlockSeconds: 30 * 60 },
      { id: 'zen_garden', name: 'Zen Garden', unlockSeconds: 90 * 60 },
      { id: 'sunday_morning', name: 'Sunday Morning', unlockSeconds: 180 * 60 }
    ],

    hud: {
      playedLabel: 'PLAYED',
      dockLabel: 'Weight selection',
      muteLabel: 'Mute audio'
    },

    WORK: WORK,
    FUN: FUN,
    getActivities: getActivities,
    pickActivity: pickActivity
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

- `js/main.js` (code, 45158 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
