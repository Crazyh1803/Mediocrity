(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  var SIDES = Mediocrity.Config.SIDES;

  function activities(side, rows) {
    return rows.map(function (row) {
      return { name: row[0], description: row[1], side: side };
    });
  }

  // Names: the work list brief (plan 232, step 1). notes/work_activities.md
  // holds no list, so these descriptions were written here.
  var WORK = activities(SIDES.WORK, [
    ['jackhammer', 'Stick figure breaks pavement with a jackhammer.'],
    ['sledgehammer', 'Stick figure swings a heavy sledgehammer.'],
    ['shovel', 'Stick figure digs with a shovel.'],
    ['lawnmower', 'Stick figure pushes a lawnmower across the grass.'],
    ['wheelbarrow', 'Stick figure hauls a loaded wheelbarrow.'],
    ['paint roller', 'Stick figure rolls paint on a building site.'],
    ['chainsaw', 'Stick figure cuts a log with a chainsaw.'],
    ['pickaxe', 'Stick figure chips at rock with a pickaxe.']
  ]);

  // Source: notes/fun_activities.md
  var FUN = activities(SIDES.FUN, [
    ['painting', 'Stick figure draws on a canvas.'],
    ['yoga', 'Stick figure performs yoga poses.'],
    ['sword fighting', 'Stick figure practices sword fighting.'],
    ['meditating', 'Stick figure meditates under a tree.'],
    ['dancing', 'Stick figure dances to music.'],
    ['playing guitar', 'Stick figure plays a guitar.'],
    ['exercising', 'Stick figure exercises in a park.'],
    ['juggling', 'Stick figure juggles balls.']
  ]);

  // Random entry from one side's list (Config.SIDES); null for any other side.
  // rng is an optional [0, 1) function, default Math.random.
  function pickActivity(side, rng) {
    var list = side === SIDES.WORK ? WORK : side === SIDES.FUN ? FUN : null;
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
    pickActivity: pickActivity
  };
})(typeof window !== 'undefined' ? window : globalThis);
