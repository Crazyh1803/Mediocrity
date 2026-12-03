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
