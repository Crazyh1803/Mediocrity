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
  var CROWD_MASS = 1.0;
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
    CROWD_MASS: CROWD_MASS
  };

  // Crowd silhouettes: positions in normalized beam units, speeds in units per second
  var CROWD = {
    // Commute waves: interval and size are picked at random per wave
    WAVE_INTERVAL_MIN_SEC: 12.0,
    WAVE_INTERVAL_MAX_SEC: 18.0,
    WAVE_SIZE_MIN: 4,
    WAVE_SIZE_MAX: 7,
    // Gap between one figure and the next within a wave, random per figure
    WAVE_STAGGER_MIN_SEC: 0.2,
    WAVE_STAGGER_MAX_SEC: 0.5,

    CASUAL_WALK_SPEED: 0.09,
    BRISK_WALK_SPEED: 0.18, // Reserved for later milestones
    SPEED_JITTER: 0.15, // Each figure's pace varies by up to this fraction

    SILHOUETTE_MASS: CROWD_MASS,
    SPAWN_X: 0.0, // Beam centre
    DESPAWN_MARGIN: 0.08, // Commuter fade distance in the renderer; nobody is removed

    // Sides: x < PLANK_LEFT_X is left of the plank, x > PLANK_RIGHT_X is right
    // of it, and anything between (edges included) is on the plank
    PLANK_LEFT_X: PLANK_LEFT_X,
    PLANK_RIGHT_X: PLANK_RIGHT_X,
    SIZE_PER_SIDE: 4, // Members Crowd.populateSides places on each side

    // Crossing from one side to the other, at CASUAL_WALK_SPEED
    // About one figure's width. Each side has 2 * SIZE_PER_SIDE spots this far
    // apart, so either side can hold everyone
    MIN_SPACING: 0.04,
    // How long a settled member waits before it is ready to cross, random per wait
    CROSS_WAIT_MIN_SEC: 8.0,
    CROSS_WAIT_MAX_SEC: 30.0,

    // Most side members on the plank at once (at least 1). One counts from the
    // moment it sets off until it steps off the far edge. Commuters don't count
    MAX_ON_PLANK: 4,
    // Chance that a crosser stops once on the way, and how long it then stands
    PLANK_STOP_CHANCE: 0.5,
    PLANK_STAY_MIN_SEC: 2.0,
    PLANK_STAY_MAX_SEC: 6.0,

    // Chance (0 to 1) of jumping off rather than staying on: for a commuter at a
    // plank end, and for a crosser when its stop on the plank ends
    JUMP_CHANCE: 0.3,
    JUMP_UP_SPEED: 0.7, // Take-off speed upward; gravity is PHYSICS.DROP_GRAVITY

    // Items on the plank, by radius in beam units (see WEIGHT_TIERS radiusNorm):
    // up to SMALL_OBJECT_MAX_RADIUS is hopped over, from LARGE_OBJECT_MIN_RADIUS
    // up can be leaned on, and anything between is ignored
    SMALL_OBJECT_MAX_RADIUS: 0.05,
    LARGE_OBJECT_MIN_RADIUS: 0.055,
    HOP_CHANCE: 0.85, // Chance a crosser or commuter hops a small item in its way
    HOP_HEIGHT: 0.08, // Top of the hop above the wood, about one figure's height
    HOP_CLEARANCE: 0.015, // Take-off and landing distance from the item's edge
    LEAN_CHANCE: 0.5, // Chance a figure leans on a large item just ahead of it
    LEAN_REACH: 0.025, // Furthest it stands from the item's edge
    LEAN_POSE: 'leaning', // A name from POSE_SHAPES
    LEAN_DURATION_MIN_SEC: 2.0,
    LEAN_DURATION_MAX_SEC: 5.0,

    // Hangout: idle side members may stroll to another spot on their side or
    // gather near the plank middle, stay a while, then settle back to idle
    HANGOUT_WAIT_MIN_SEC: 4.0,
    HANGOUT_WAIT_MAX_SEC: 12.0,
    HANGOUT_CHANCE: 0.4, // Chance an idle member starts a hangout when its wait ends
    HANGOUT_MIDDLE_CHANCE: 0.35, // Share of hangouts that gather at the plank middle
    HANGOUT_MIDDLE_RANGE: 0.24, // Half-width around the plank centre for gathering
    HANGOUT_STAY_MIN_SEC: 2.0,
    HANGOUT_STAY_MAX_SEC: 6.0,

    // Poses: idle side members (and figures pausing on the plank or staying in
    // a hangout) may hold a pose from POSES for a random duration
    POSES: ['arms-up', 'leaning', 'hands-on-hips', 'sitting', 'arms-folded'],
    POSE_WAIT_MIN_SEC: 4.0,
    POSE_WAIT_MAX_SEC: 12.0,
    POSE_CHANCE: 0.45, // Chance of posing when the pose wait ends or on a stop
    POSE_DURATION_MIN_SEC: 1.5,
    POSE_DURATION_MAX_SEC: 4.5,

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
      'arms-folded': { arm: [0.85, -1.65], leg: 0.16 }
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
    MUTED: false // true starts the game silent; the HUD button toggles it
  };

  Mediocrity.Config = {
    VERSION: '0.1.0',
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
