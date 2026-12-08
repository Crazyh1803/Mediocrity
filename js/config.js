(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  var PALETTE = {
    terracotta: '#C87A5A',
    oatmeal: '#E6DEC8',
    sage: '#8E9B82',
    charcoal: '#2B2825',
    amber: '#F4C97A',

    // Supporting warm tones derived from the five core palette swatches
    ink: '#1E1B18',
    walnutMid: '#3D322B',
    walnutGrain: '#594638',
    slate: '#474A48',
    creamLight: '#F3EDE0',
    shadow: 'rgba(43, 40, 37, 0.24)',
    amberGlow: 'rgba(244, 201, 122, 0.55)',
    mist: 'rgba(230, 222, 200, 0.85)'
  };

  var ASSETS = {
    backdrop: 'assets/generated/backdrop.png',
    woodGrain: 'assets/generated/wood_grain.png'
  };

  var LOOP = {
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.1,
    MAX_SUBSTEPS: 6
  };

  var CANVAS = {
    MAX_DPR: 2,
    MIN_WIDTH: 240,
    MIN_HEIGHT: 320
  };

  var GOLDEN_MEAN_DEG = 4.5;
  var TIPPING_POINT_DEG = 18.0;
  var MAX_TILT_DEG = 22.0;
  // Light enough that the crowd nudges the beam without tipping it
  var CROWD_MASS = 0.15;
  // The two ends of the plank in normalized beam units
  var PLANK_LEFT_X = -1.0;
  var PLANK_RIGHT_X = 1.0;

  var PHYSICS = {
    BEAM_MIN_X: PLANK_LEFT_X,
    BEAM_MAX_X: PLANK_RIGHT_X,
    DROP_MIN_X: -0.92,
    DROP_MAX_X: 0.92,

    GOLDEN_MEAN_DEG: GOLDEN_MEAN_DEG,
    TIPPING_POINT_DEG: TIPPING_POINT_DEG,
    MAX_TILT_DEG: MAX_TILT_DEG,
    GOLDEN_MEAN_RAD: GOLDEN_MEAN_DEG * DEG_TO_RAD,
    TIPPING_POINT_RAD: TIPPING_POINT_DEG * DEG_TO_RAD,
    MAX_TILT_RAD: MAX_TILT_DEG * DEG_TO_RAD,

    // Heavy oiled-wood seesaw constants (tau_net = sum(m*x) - k*theta - c*omega)
    // Damping ratio zeta = c / (2 * sqrt(k * I)) ~= 0.89 for smooth, non-bouncy feel
    INERTIA: 10.5,
    SPRING_K: 4.8,
    DAMPING_C: 12.6,
    MAX_ANGULAR_VEL: 2.2,

    // Drop and soft-reset timing
    DROP_START_Y: 0.78,
    DROP_GRAVITY: 2.6,
    // Height of the ground beside the plank (+y = up, 0 = fulcrum). Keep it below
    // the lower plank end at TIPPING_POINT_DEG
    GROUND_Y: -0.32,
    SETTLE_DURATION: 0.22,
    SOFT_RESET_DURATION: 1.5,
    SLIDE_GRAVITY: 2.8,
    SLIDE_INITIAL_SPEED: 0.22,
    SLIDE_FADE_DURATION: 0.45,
    OBJECT_LIFESPAN: 25.0,
    // An item set down on the ground by a carrier fades over the last
    // GROUND_ITEM_FADE_SEC of GROUND_ITEM_LIFESPAN, then is gone
    GROUND_ITEM_LIFESPAN: 10.0,
    GROUND_ITEM_FADE_SEC: 1.5,
    CROWD_MASS: CROWD_MASS,
    // Arcade lean (see ARCADE.levelSeconds): the lean torque swings back and
    // forth between +/- this multiple of the torque that tips the beam
    LEAN_CAP_FRACTION: 1.5,
    // ...and while it runs, the crowd's pull on the beam is capped at this
    // share of the tipping torque, so the times hold to within about 10%
    LEAN_CROWD_SHARE: 0.1
  };

  // Crowd silhouettes: positions in normalized beam units, speeds in units per second
  var CROWD = {
    // Commute waves: a small group walks out from the beam centre, fading in,
    // and each member settles on a free spot on the plank as a resident, or
    // (PASS_THROUGH_CHANCE) walks on off an end and fades away. A wave only
    // comes when the plank has room (MAX_FIGURES); with fewer than MIN_FIGURES
    // the next one comes after WAVE_INTERVAL_MIN_SEC
    WAVE_INTERVAL_MIN_SEC: 10.0,
    WAVE_INTERVAL_MAX_SEC: 16.0,
    WAVE_SIZE_MIN: 2,
    WAVE_SIZE_MAX: 3,
    // Gap between one figure and the next within a wave, random per figure
    WAVE_STAGGER_MIN_SEC: 0.4,
    WAVE_STAGGER_MAX_SEC: 1.0,
    MAX_FIGURES: 10, // Waves wait while the plank holds this many
    MIN_FIGURES: 7, // Residents only leave while more than this many are here
    PASS_THROUGH_CHANCE: 0.15,
    FADE_IN_SEC: 0.6, // Newcomers fade in at the centre

    CASUAL_WALK_SPEED: 0.09,
    BRISK_WALK_SPEED: 0.18, // Reserved for later milestones
    SPEED_JITTER: 0.15, // Each figure's pace varies by up to this fraction

    SILHOUETTE_MASS: CROWD_MASS,
    SPAWN_X: 0.0, // Beam centre
    // The centre line: play (SIDES.FUN) happens only left of it, work
    // (SIDES.WORK) only right of it (see crowd.js). Figures may walk across it
    CENTRE_LINE_X: 0.0,
    // How far past a plank end a figure walking off it goes, fading out, before
    // it leaves the scene
    DESPAWN_MARGIN: 0.08,

    // The plank runs from PLANK_LEFT_X to PLANK_RIGHT_X (edges included).
    // Everybody lives on it; past an end a figure is leaving and fading away
    PLANK_LEFT_X: PLANK_LEFT_X,
    PLANK_RIGHT_X: PLANK_RIGHT_X,
    SIZE_PER_SIDE: 3, // Residents Crowd.populateSides places on each half at start
    // Residents stand no further out than this, so they never teeter on an end
    SPOT_LIMIT: 0.93,
    // Spots: figures stand at least MIN_SPACING apart (about one figure's
    // width), and SPOT_ITEM_GAP clear of an item's edge unless they are using
    // it. Figures may walk past each other
    MIN_SPACING: 0.04,
    SPOT_ITEM_GAP: 0.04,
    // A new spot is picked from SPOT_SAMPLES random free ones across the whole
    // plank: the one with the most room around it (counted up to SPOT_ROOM_CAP)
    // among those leaving the crowd's own tilt within SPOT_TILT_SLACK_DEG, so
    // the crowd spreads out but only nudges the beam
    SPOT_SAMPLES: 12,
    SPOT_ROOM_CAP: 0.25,
    SPOT_TILT_SLACK_DEG: 1.0,
    // Ground spots beside the plank: only where jumpers land and set-down
    // items lie (see Renderer.getGroundPosition)
    GROUND_SPOTS: 8,

    // Resident routine: an idle resident waits ROUTINE_WAIT_* seconds, then
    // picks one of these at random, by weight. A walk only starts while enough
    // others stay put (MIN_STILL, plus STILL_SLACK unless overdue)
    ROUTINE_WAIT_MIN_SEC: 2.0,
    ROUTINE_WAIT_MAX_SEC: 6.0,
    ROUTINE_WEIGHTS: {
      act: 5, // an action for the side it is on (Data.FUN left, Data.WORK right)
      pose: 1, // sit, stretch, hands on hips...: see POSES
      stroll: 1.5, // walk to another spot on the plank
      talk: 1.5, // gather a group of 2-3 and talk
      spar: 0.7, // fetch a partner and sword fight
      item: 2.5, // lean on, sit on or read an item
      carry: 1.5, // pick an item up and take it off the plank
      leave: 0.5, // walk off an end, or jump off, and fade away
      look: 1 // stay idle and look around
    },
    MIN_STILL: 3,
    STILL_SLACK: 1,

    // Activities held in place (state 'posing' with figure.pose set to the
    // name), each for a random time in [min, max] seconds
    ACTIVITY_SEC: {
      act: [8.0, 15.0],
      pose: [3.0, 8.0],
      yoga: [9.0, 16.0],
      meditate: [8.0, 16.0],
      dance: [6.0, 12.0],
      spar: [6.0, 11.0],
      item: [5.0, 11.0]
    },

    // Actions never overlap: a new one only starts where its span is clear of
    // every other figure's action (a figure just standing may be covered).
    // Spans are [behind, ahead] in figure heights; a figure is about
    // FIGURE_HEIGHT_X beam units tall. Side actions carry their own reach
    FIGURE_HEIGHT_X: 0.09,
    ACTION_REACH: {
      act: [0.4, 0.6], // A side action with no reach of its own
      yoga: [0.4, 0.4],
      meditate: [0.2, 0.2],
      dance: [0.25, 0.25],
      talk: [0.2, 0.2],
      spar: [0.3, 0.6],
      use: [0.25, 0.25]
    },
    // An idle figure about to act walks elsewhere on the plank first this often
    // (always, if there is no room where it stands)
    ACTION_WALK_CHANCE: 0.5,

    // Talking: TALK_SIZE_* members face each other and take turns speaking
    TALK_SIZE_MIN: 2,
    TALK_SIZE_MAX: 3,
    TALK_MIN_SEC: 10.0,
    TALK_MAX_SEC: 22.0,
    TALK_TURN_MIN_SEC: 1.2, // How long one member speaks before another does
    TALK_TURN_MAX_SEC: 3.2,
    TALK_GATHER_MAX_SEC: 15.0, // Members not there by then are left out
    // A group whose time is up keeps talking until another group is talking,
    // but no longer than this
    TALK_OVERTIME_MAX_SEC: 15.0,
    TALK_SPACING: 0.05, // Gap between talkers standing side by side

    // Sword fights: a challenger waits en garde while its partner walks over to
    // stand SPAR_GAP away; it gives up after SPAR_GATHER_MAX_SEC
    SPAR_GAP: 0.085,
    SPAR_GATHER_MAX_SEC: 12.0,

    // Items: a resident walks to an item lying on the plank and uses it: leans
    // on it, sits on top of the book or reads the sticky note (see ITEM_USES,
    // by WEIGHT_TIERS radius). One user per item.
    // ITEM_MAX_GAP_SEC: a use is started once none has for this long
    ITEM_MAX_GAP_SEC: 8.0,
    LEAN_REACH: 0.025, // Gap between a leaner or reader and the item's edge
    LEAN_POSE: 'leaning', // A name from POSE_SHAPES
    // Items by radius in beam units (see WEIGHT_TIERS radiusNorm): small up to
    // SMALL_ITEM_MAX_RADIUS (sticky note), large from LARGE_ITEM_MIN_RADIUS
    // (book), medium between (coffee mug). A use is picked at random from the
    // item's list
    SMALL_ITEM_MAX_RADIUS: 0.05,
    LARGE_ITEM_MIN_RADIUS: 0.075,
    ITEM_USES: {
      small: ['read', 'lean'],
      medium: ['lean', 'sip'], // sip: stands by the item, head bowed over it
      large: ['sit-on', 'sit-on', 'lean', 'read']
    },

    // Carrying: a resident picks an item up, carries it overhead off the
    // nearer plank end it can safely reach and fades away with it. One item at
    // a time, and only if the beam stays below CARRY_SAFE_FRACTION of the
    // tipping angle for the whole trip, judged by the balance tilt (torque /
    // PHYSICS.SPRING_K). A carry starts once none has for CARRY_MAX_GAP_SEC
    CARRY_SAFE_FRACTION: 0.75,
    CARRY_REACH: 0.02, // Gap between carrier and item edge at pick-up
    CARRY_SPEED_FACTOR: 0.8,
    CARRY_JUMP_X: 0.60, // Take off here if carrying all the way to the end would tip the plank
    CARRY_JUMP_UP_SPEED: 1.15,
    CARRY_MAX_GAP_SEC: 25.0,

    // Leaving: a resident walks off the nearer end, or (JUMP_CHANCE) jumps off
    // it toward the ground, fading out on the way; it takes off
    // JUMP_TAKEOFF_DIST short of the end and aims JUMP_REACH past it
    JUMP_CHANCE: 0.35,
    JUMP_UP_SPEED: 0.7, // Take-off speed upward; gravity is PHYSICS.DROP_GRAVITY
    JUMP_TAKEOFF_DIST: 0.06,
    JUMP_REACH: 0.2,

    // A walker on the plank hops over every item in its way (HOP_CHANCE): up
    // to HOP_HEIGHT plus HOP_HEIGHT_PER_RADIUS times the item's radius above
    // the wood, at most HOP_MAX_HEIGHT, taking off HOP_CLEARANCE from its edge
    HOP_CHANCE: 1,
    HOP_HEIGHT: 0.03,
    HOP_HEIGHT_PER_RADIUS: 1.8,
    HOP_MAX_HEIGHT: 0.16,
    HOP_CLEARANCE: 0.03,

    // Poses: residents hold a pose from POSES (state 'posing') as part of their
    // routine
    POSES: ['arms-up', 'hands-on-hips', 'sitting', 'arms-folded'],
    // Activities drawn as a sequence of keyframes (see Renderer), held as
    // figure.pose with figure.poseTime left
    ANIMATED: ['yoga', 'meditate', 'dance'],

    // How each pose is drawn. Angles are radians from straight down.
    //   arm    - [upper arm, forearm], positive swings away from the body
    //   leg    - spread of each standing leg
    //   lean   - upper body tilt toward the facing direction
    //   slant  - how far both feet sit behind the hips
    //   thighs - seated only: one angle per leg, toward the facing direction;
    //            arm angles then also point that way
    // 'stand' is used by figures that hold no pose
    POSE_SHAPES: {
      'stand': { arm: [0.5, 0.5], leg: 0.22 },
      'arms-up': { arm: [2.15, 2.6], leg: 0.22 },
      'leaning': { arm: [0.25, 0.25], leg: 0.1, lean: 0.32, slant: 0.34 },
      'hands-on-hips': { arm: [1.3, -0.8], leg: 0.3 },
      'sitting': { arm: [0.5, 1.45], thighs: [2.2, 1.9] },
      'arms-folded': { arm: [0.85, -1.65], leg: 0.16 },
      // Not in POSES: a talking speaker swaps between this and 'stand', and a
      // carrier holds its item overhead with 'arms-up'
      'gesture': { arm: [1.05, 1.95], leg: 0.24 }
    },

    // Talking (drawing only): the speaker gestures every GESTURE_PERIOD_SEC and
    // shows a speech mark; listeners nod
    TALK_MOTION: {
      GESTURE_PERIOD_SEC: 0.9,
      NOD_PERIOD_SEC: 1.1,
      NOD_SHIFT: 0.05 // Head dip, as a fraction of figure height
    },

    // Activities (drawing only), as keyframed figures (see Renderer FIGURE_RIGS)
    ACTIVITY_MOTION: {
      YOGA_HOLD_SEC: 3.2, // Each yoga pose is held this long...
      YOGA_BLEND_SEC: 0.8, // ...then flows into the next over this long
      BREATH_SEC: 4.0, // Slow breathing of a meditating figure
      DANCE_BEAT_SEC: 0.42, // One dance move per beat
      SPAR_CYCLE_SEC: 1.8, // Guard, one lunges, guard, the other lunges
      SPAR_SHUFFLE: 0.22 // Back-and-forth footwork, in figure heights
    },

    // Small movements of figures standing still (drawing only). Each figure has
    // its own phase and pace, so they do not move in unison
    IDLE_MOTION: {
      RATE_JITTER: 0.2, // Each figure's pace varies by up to this fraction
      SWAY_PERIOD_SEC: 5.0,
      SWAY_RAD: 0.06, // Upper body tilt to each side
      BREATH_PERIOD_SEC: 3.2,
      BREATH_BOB: 0.02, // Rise of the shoulders, as a fraction of figure height
      ARM_PERIOD_SEC: 4.1,
      ARM_SHUFFLE_RAD: 0.14,
      // Once per period the head turns one way, then the other
      LOOK_PERIOD_SEC: 9.0,
      LOOK_DURATION_SEC: 2.4, // At most LOOK_PERIOD_SEC
      LOOK_SHIFT: 0.09 // Sideways head travel, as a fraction of figure height
    }
  };

  var WEIGHT_TIERS = {
    light: {
      id: 'light',
      index: 0,
      key: '1',
      label: 'Light',
      itemName: 'Paperclip & Sticky Note',
      mass: 1.5,
      radiusNorm: 0.042
    },
    medium: {
      id: 'medium',
      index: 1,
      key: '2',
      label: 'Medium',
      itemName: 'Ceramic Coffee Mug',
      mass: 3.5,
      radiusNorm: 0.062
    },
    heavy: {
      id: 'heavy',
      index: 2,
      key: '3',
      label: 'Heavy',
      itemName: 'Thick Hardcover Manual',
      mass: 6.5,
      radiusNorm: 0.088
    }
  };

  var WEIGHT_TIER_ORDER = ['light', 'medium', 'heavy'];

  var ZONES = {
    GOLDEN_MEAN: 'golden_mean',
    SLACKERS: 'slackers',
    OVERACHIEVERS: 'overachievers',
    TIPPING: 'tipping'
  };

  var LAYOUT = {
    landscape: {
      beamWidthRatio: 0.80,
      beamMaxHeightRatio: 1.18,
      beamMaxPx: 920,
      beamThicknessRatio: 0.032,
      minBeamThickness: 18,
      fulcrumYRatio: 0.60,
      fulcrumWidthRatio: 0.13,
      fulcrumHeightRatio: 0.145,
      dropZoneYRatio: 0.17,
      levelBarYRatio: 0.31,
      dockYRatio: 0.895,
      referenceBeamPx: 800
    },
    portrait: {
      beamWidthRatio: 0.88,
      beamMaxHeightRatio: 0.62,
      beamMaxPx: 680,
      beamThicknessRatio: 0.042,
      minBeamThickness: 16,
      fulcrumYRatio: 0.58,
      fulcrumWidthRatio: 0.16,
      fulcrumHeightRatio: 0.18,
      dropZoneYRatio: 0.21,
      levelBarYRatio: 0.35,
      dockYRatio: 0.88,
      referenceBeamPx: 600
    }
  };

  var INPUT = {
    DROP_DEBOUNCE_SEC: 0.24,
    WHEEL_THRESHOLD: 24,
    WHEEL_COOLDOWN_SEC: 0.12,
    WHEEL_RESET_SEC: 0.22,
    PREVIEW_FADE_IN_SPEED: 14.0,
    PREVIEW_FADE_OUT_SPEED: 11.0,
    TIER_FLASH_DURATION: 0.22,
    TOUCH_MOUSE_GUARD_MS: 500,
    MAX_DROP_START_Y: 1.25
  };

  var AUDIO = {
    MUTED: false, // true starts the game silent; the HUD button toggles it
    MUSIC_SONG: 'porch-light-glow', // id from js/songs.js
    MUSIC_LEVEL: 0.5, // stem volume at full gain (0..1)
    MUSIC_FADE_SECONDS: 0.8, // time constant of stem fades as the beam tilts
    MUSIC_CUT_SECONDS: 0.1 // time constant when a stem drops out past its cut line
  };

  // Zen Mode tweaks (Arcade ignores these). Edit freely.
  var ZEN = {
    THEMES: [{ id: 'everyday_desk', label: 'Everyday Desk' }], // Theme screen entries
    NO_FAIL: true, // The beam never tips into a soft reset
    MAX_TILT_FRACTION: 0.9, // Beam is held below this fraction of the tipping angle
    // Wallpaper: Zen with player dropping off. Set true here, or open with ?wallpaper=1
    NO_DROPS: (function () {
      try {
        return /[?&]wallpaper=(1|true)(&|$)/.test(window.location.search || '');
      } catch (err) {
        return false;
      }
    }()),
    WAVE_INTERVAL_SCALE: 2.5, // Commute waves come this many times less often
    WAVE_SIZE_MAX: 2, // Fewer commuters per wave (min is 1)
    MAX_FIGURES: 8, // Waves wait while the plank holds this many
    SPEED_SCALE: 0.6 // Residents walk this fraction of normal pace
  };

  // Arcade tuning, in menu order. Crowd keys set the commuter count and pace;
  // the beam keys make each step up need more attention:
  //   residentMass - weight of each resident (CROWD_MASS barely moves the beam)
  //   springK      - self-centring pull of the beam (lower drifts further)
  //   dampingC     - how quickly swings die out (lower swings more)
  //   tippingDeg   - tilt that triggers the soft reset (lower is less forgiving;
  //                  keep <= TIPPING_POINT_DEG so the plank end stays above GROUND_Y)
  //   levelSeconds - the main difficulty measure: with no drops, a slow lean
  //                  tips the beam after about this many seconds (it builds
  //                  from zero each round, starting on the side opposite the
  //                  last tip, and the player counters it with drops)
  var ARCADE = {
    easy: {
      sizePerSide: 2,
      minFigures: 5,
      maxFigures: 7,
      waveIntervalScale: 1.5,
      waveSizeMax: 2,
      speedScale: 0.8,
      residentMass: CROWD_MASS,
      springK: 6.0,
      dampingC: 14.0,
      tippingDeg: TIPPING_POINT_DEG,
      levelSeconds: 120
    },
    medium: {
      sizePerSide: CROWD.SIZE_PER_SIDE,
      minFigures: CROWD.MIN_FIGURES,
      maxFigures: CROWD.MAX_FIGURES,
      waveIntervalScale: 1,
      waveSizeMax: CROWD.WAVE_SIZE_MAX,
      speedScale: 1,
      residentMass: 0.3,
      springK: 4.8,
      dampingC: 11.0,
      tippingDeg: 16.0,
      levelSeconds: 90
    },
    hard: {
      sizePerSide: 4,
      minFigures: 9,
      maxFigures: 12,
      waveIntervalScale: 0.7,
      waveSizeMax: 4,
      speedScale: 1.2,
      residentMass: 0.5,
      springK: 4.0,
      dampingC: 8.5,
      tippingDeg: 14.0,
      levelSeconds: 45
    }
  };

  // Side tags for the activity lists in js/data.js
  var SIDES = { WORK: 'work', FUN: 'fun' };

  // When animations and conversations may start (js/scheduler.js). All times are
  // seconds of play. A gap runs from one start to the next: at least
  // MIN_GAP_SEC, random, averaging AVG_GAP_SEC (a little more in play, as
  // someone has to be free to start). FIRST_SEC: wait before a session's first.
  // Animations are the side actions, yoga, meditating, dancing and sword fights;
  // conversations are talk groups and speech bubbles
  var SCHEDULER = {
    ANIMATION: { MIN_GAP_SEC: 25, AVG_GAP_SEC: 60, FIRST_SEC: 8 },
    CONVERSATION: { MIN_GAP_SEC: 8, AVG_GAP_SEC: 20, FIRST_SEC: 0 },
    ANIMATION_COOLDOWN_SEC: 240, // Before the same animation may start again
    // Unseen animations are preferred only this long after the last new one
    NEW_ANIMATION_GAP_SEC: 120,
    // Play and work take turns; if the side whose turn it is cannot start for
    // this long, the other may
    SIDE_WAIT_SEC: 12
  };

  Mediocrity.Config = {
    VERSION: '0.1.0',
    SIDES: SIDES,
    SCHEDULER: SCHEDULER,
    ZEN: ZEN,
    ARCADE: ARCADE,
    AUDIO: AUDIO,
    DEG_TO_RAD: DEG_TO_RAD,
    RAD_TO_DEG: RAD_TO_DEG,
    PALETTE: PALETTE,
    ASSETS: ASSETS,
    LOOP: LOOP,
    CANVAS: CANVAS,
    PHYSICS: PHYSICS,
    CROWD: CROWD,
    WEIGHT_TIERS: WEIGHT_TIERS,
    WEIGHT_TIER_ORDER: WEIGHT_TIER_ORDER,
    ZONES: ZONES,
    LAYOUT: LAYOUT,
    INPUT: INPUT
  };
})(typeof window !== 'undefined' ? window : globalThis);
