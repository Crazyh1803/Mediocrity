(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js, then physics.js, to be loaded first.
  // With data.js loaded too, figures get an activity from its lists.
  //
  // Task sides: play only happens left of the centre line (CENTRE_LINE_X), work
  // only right of it, and a task's whole span stays on its half. A figure's
  // action comes from the list for where it is when it picks one. Yoga,
  // meditating, dancing, sword fighting and reading are play too.
  // figure.crowdSide (Config.SIDES) is the side of its latest figure.activity
  // (at first, of where it was spawned or is heading); figures walk anywhere.
  // This is not figure.side, which is where the figure is now.
  //
  // No actions on top of each other: acting, posing in motion, talking, sword
  // fighting and using an item each cover a span of the plank (getActionSpan),
  // reserved while still walking to it. A new one only starts where its span is
  // clear of all the others. It may cover a figure that is just standing.
  //
  // Everybody lives on the plank. A figure's side is 'plank' between the plank
  // ends (edges included), 'left' or 'right' past them; offBeam is true past
  // an end, where a figure is only ever leaving, fading out (figure.alpha) and
  // then removed. Figures may walk past each other; only the spots they stand
  // on are kept MIN_SPACING apart.
  //
  // States:
  //   walking   - walks to and fro between the plank ends (only made by spawn)
  //   strolling - walks to figure.targetX, then does what figure.plan says
  //   idle      - a resident standing still and looking around; after a random
  //               wait it picks its next activity (see Routine)
  //   posing    - holds figure.pose for figure.poseTime, then is idle: a still
  //               stance from POSES, an animated one from ANIMATED (yoga,
  //               meditate, dance), or 'action' (performs figure.activity)
  //   talking   - in a talk group (figure.talk), facing the others
  //   sparring  - sword fighting a partner (figure.spar)
  //   using     - using an item (figure.use): leaning on it, sitting on it or
  //               reading it
  //   leaving   - walks off its plank end, fading out, and is removed once
  //               DESPAWN_MARGIN past it
  //   jumping   - jumps off the plank toward the ground, fading out, and is
  //               removed on landing
  //   standing  - update() does not move them
  // A figure on the plank weighs on the beam unless it is jumping. Figures in
  // any other state (physics.js sets 'sliding' during a soft reset) are left
  // alone and not counted in the mass readouts.
  //
  // Commute waves: every WAVE_INTERVAL_* seconds, if the plank holds fewer than
  // MAX_FIGURES, WAVE_SIZE_* commuters set off one after another from the beam
  // centre, fading in. Each walks to a free spot and stays as a resident, or
  // (PASS_THROUGH_CHANCE) walks on off an end.
  //
  // Spots: of SPOT_SAMPLES random free spots over the whole plank, a resident
  // picks the roomiest that keeps the crowd's own weight near the fulcrum.
  //
  // Routine: an idle resident waits ROUTINE_WAIT_* seconds, then picks by
  // ROUTINE_WEIGHTS: an action (here, or after walking to a spot with room), a
  // pose, a stroll, a talk, a sword fight, using an item, carrying an item
  // away, leaving, or looking around. A walk only starts while at least MIN_STILL others stay put (plus
  // STILL_SLACK for a random pick); otherwise it poses instead. Residents only
  // leave while more than MIN_FIGURES are here.
  //
  // Director: on top of the routine, update() keeps a talk group going, and
  // starts an item use or a carry once none has started for ITEM_MAX_GAP_SEC
  // or CARRY_MAX_GAP_SEC.
  //
  // Scheduler (optional, scheduler.js): with one, actions, yoga, meditating,
  // dancing, sword fights, talk groups and speech bubbles only start when it
  // allows, one animation on its way at a time. The director then starts a talk
  // only when a conversation is due. A talk group's first speech bubble is part
  // of its conversation. Without one, nothing is held back.
  //
  // Items: update() takes the things lying on the plank as plain
  // { id, x, radius, mass } in beam units.
  //   - use: one resident per item walks over and leans on it, sits on top of
  //     it or reads it (ITEM_USES); figure.use holds { objectId, kind }. A
  //     sitter stands at the item's x and hops on and off it
  //   - carry: a resident walks to an item, picks it up and carries it off the
  //     plank end it can safely reach, fading away with it. Only one carry at a
  //     time, and only if the balance tilt of the beam stays below
  //     CARRY_SAFE_FRACTION of the tipping angle for the whole trip. update()
  //     reports { type: 'pickup', objectId, figureId } and, once the carrier
  //     has gone, { type: 'remove', objectId, figureId } in crowd.events; the
  //     caller moves the item's weight with its carrier (see main.js) and calls
  //     dropCarry if the item has gone
  //   - hop: a walker on the plank hops over the items in its way (HOP_CHANCE):
  //     figure.lift follows an arc from figure.hop.fromX to figure.hop.toX
  //   - dodge: a resident standing about where an item lands steps aside

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var STATES = {
    IDLE: 'idle',
    WALKING: 'walking',
    STROLLING: 'strolling',
    POSING: 'posing',
    TALKING: 'talking',
    SPARRING: 'sparring',
    USING: 'using',
    JUMPING: 'jumping',
    STANDING: 'standing',
    LEAVING: 'leaving'
  };

  var SIDES = {
    LEFT: 'left',
    RIGHT: 'right',
    PLANK: 'plank'
  };

  // States that carry weight while on the plank
  var WEIGHTED_STATES = [
    STATES.IDLE,
    STATES.WALKING,
    STATES.STROLLING,
    STATES.POSING,
    STATES.TALKING,
    STATES.SPARRING,
    STATES.USING,
    STATES.STANDING,
    STATES.LEAVING
  ];

  // Figures in these states stay put
  var STILL_STATES = [
    STATES.IDLE,
    STATES.POSING,
    STATES.TALKING,
    STATES.SPARRING,
    STATES.USING,
    STATES.STANDING
  ];

  // Uses that put the figure at the item's x, up on or in it
  var ON_ITEM_USES = ['sit-on'];
  var ACTION_TRIES = 4; // Actions considered before giving up for now

  var EPSILON = 1e-9; // Rounding slack when comparing positions
  var TALK_RANGE = 0.45; // Furthest a talk partner comes from
  var SPEECH_RANGE = TALK_RANGE;
  var SPEECH_DURATION_SEC = 3.5;
  var SPEECH_PAUSE_SEC = 0.6;
  var SPEECH_COOLDOWN_SEC = 10;
  // From notes/stick_dialogue.md. Keep the copy in the classic script for file:// play.
  var SPEECH_LINES = [
    'Hello, how are you?',
    "I'm doing great, thanks!",
    'My cat learned to open the fridge.',
    'Does she at least close it after?',
    "I'm thinking of taking up the tuba.",
    'Your neighbours are going to love that.',
    "What's up with the game?",
    "It's coming along, just need to polish some details.",
    'Did you ever finish that boat in your garage?',
    'It floats now! Mostly.',
    'My grandma beat me at arm wrestling again.',
    "She's been training for years.",
    'I named my houseplant Gerald.',
    'Gerald looks like he needs a drink.',
    'Have you tried the new bakery on Elm Street?',
    'Their cinnamon rolls changed my life.',
    'So, any new music tracks?',
    "Yeah, we've added a couple more. They're starting to fit the theme well.",
    'I dreamt I was a sandwich last night.',
    'What kind? Asking for science.',
    'My sister is getting married in June.',
    'Are you giving the speech? Keep it short.',
    "I'm learning to juggle.",
    'Is that why your ceiling has dents?',
    'My car makes a whistling noise now.',
    "Maybe it's just happy to see you.",
    'We adopted a three-legged dog.',
    'Please tell me you named him Tripod.',
    "That's awesome! I love the sound of Porch Light Glow.",
    "Thanks! We're glad you like it.",
    'I signed up for a marathon next month.',
    "I'll cheer you on from a comfy chair.",
    'Lost my keys in the couch again.',
    'The couch always wins.',
    'My uncle swears he saw Bigfoot.',
    'Your uncle also swears the moon is cheese.',
    "I'm painting my kitchen bright yellow.",
    'Bold. Breakfast will feel very sunny.',
    'Do you think fish ever get bored?',
    'Only the ones without hobbies.',
    'My kid wants to be an astronaut.',
    'Mine wants to be a dinosaur.',
    "What's the plan for the next milestone?",
    "We're focusing on crowd interactions and refining the physics engine.",
    'I managed to burn the toast. And the toaster.',
    'Impressive. That takes real talent.',
    'Saw a double rainbow on my way here.',
    'Did you make a wish? Make two.',
    "I'm writing a mystery novel.",
    "Don't tell me. It was the butler.",
    "My neighbour's rooster wakes me at four.",
    'Free alarm clock. No snooze button though.',
    'I took a pottery class and made a bowl.',
    'Is it a bowl or a very brave plate?',
    "I'm thinking of moving to the mountains.",
    'Bring me back a goat.',
    "Cool, can't wait to see it in action.",
    "Yeah, let's hope it meets our expectations.",
    'My mom finally learned to text.',
    'Let me guess. All capital letters?',
    'Went camping. A raccoon stole my socks.',
    'Honestly, he probably needed them more.',
    "My sourdough starter has a name now.",
    "Everyone's does. I think it's the law.",
    "I'm finally taking a real vacation.",
    'Somewhere warm, I hope. Send postcards.',
    'My parrot only says "dinner time".',
    'Smart bird. Knows what matters.',
    'I ran into my old teacher at the store.',
    'Did you still call her Miss?',
    // From notes/mini_conversations_mundane.md and _whimsical.md (opening A/B exchange of each).
    // Pairs play in order and wrap, so none repeats back to back.
    'This bus is always late.',
    "Yeah, I heard they're renovating the tracks.",
    'Are you waiting for the queue to end?',
    "Yes, it's never-ending here.",
    'Cooking dinner tonight?',
    'Not really, just heating up some leftovers.',
    'Going up to the 5th floor?',
    'Yeah, just running a few errands.',
    'Doing laundry today?',
    "No, I'll put it off until tomorrow.",
    'Sitting here in the park?',
    'Yes, enjoying the sun.',
    'Heading to work?',
    'Yes, just got out of bed.',
    'Waiting for the coffee machine?',
    "Yes, it's always busy.",
    'Visiting the office?',
    'Yes, just checking in.',
    'Cleaning the kitchen?',
    "Yes, I'll do it this weekend.",
    'Running late for the meeting?',
    "Yes, I'm stuck in traffic.",
    'Relaxing on the bench?',
    'Yes, just enjoying the view.',
    'Stuck in the queue?',
    "Yes, it's always the same.",
    'Working from home?',
    'Yes, trying to get some work done.',
    'Heading to the gym?',
    "Yes, I'll try to fit in a workout.",
    'Eating lunch?',
    'Yes, just grabbing a sandwich.',
    'Taking a break?',
    'Yes, just need a moment.',
    'Running errands?',
    'Yes, just getting some groceries.',
    'Reading a book?',
    'Yes, just enjoying some downtime.',
    'Waiting for the elevator?',
    "Yes, it's always slow.",
    'Catching up on emails?',
    'Yes, just trying to stay on top.',
    'Walking the dog?',
    'Yes, just taking it for a walk.',
    'Watching TV?',
    'Yes, just relaxing at home.',
    'Meditating?',
    'Yes, just trying to calm down.',
    'Playing video games?',
    'Yes, just trying to unwind.',
    'Hey, have you seen my spoon?',
    'Spoon? I thought you were talking to the teapot.',
    'Can you ask the cloud for directions?',
    "Sure, I'll try. Where are you headed?",
    'My balloon just flew away!',
    'Oh no! Can you catch it?',
    'Welcome to Snail Shop!',
    'Hi, I need some snail slime.',
    'Look at that, a talking flower!',
    "Wow, I can't believe it.",
    'Hey, my shoe is untied!',
    'Let me tie it for you.',
    'I found a magic bean!',
    "Magic bean? That's amazing!",
    'Can you give me a ride on your back?',
    "Sure, hop on. We're going on a fun adventure!",
    'I lost my remote, it must be on the couch.',
    "I'll help you find it. Let's look together.",
    'Have you seen my pet dragon?',
    'Oh, I think I saw it near the castle.',
    'I found a shiny rock!',
    'Wow, that\'s beautiful. Do you want to keep it?',
    'Can you teach me how to juggle?',
    "Sure, I'm the best juggler here.",
    'I need a new hat, my old one is too small.',
    'I have the perfect hat for you.',
    "I heard there's a treasure hidden in the forest.",
    "Oh, I've heard about it too. Let's go find it!",
    'I dropped my ice cream cone!',
    "Don't worry, I have another one.",
    'Can you help me fix my bike?',
    "Sure, I'm great at fixing bikes.",
    'I found a secret garden!',
    "Wow, that's amazing! Do you want to show me?",
    'I lost my favorite book.',
    'Oh, I think I saw it on the shelf.',
    'Can you teach me how to paint?',
    "Sure, I'm the best painter here.",
    'I need a new pair of glasses, my old ones are blurry.',
    'I have the perfect pair for you.',
    "I heard there's a secret cave hidden in the mountains.",
    "Oh, I've heard about it too. Let's go find it!",
    'I dropped my pizza slice!',
    "Don't worry, I have another one.",
    'Can you help me fix my phone?',
    "Sure, I'm great at fixing phones.",
    'I found a secret waterfall!',
    "Wow, that's amazing! Do you want to show me?",
    'I lost my favorite toy.',
    'Oh, I think I saw it in the toybox.'
  ];
  var SPAR_RANGE = 0.5; // Furthest a sword-fight partner comes from
  var USE_EDGE_LIMIT = 0.95; // Furthest out a leaner or reader stands

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function getSide(x) {
    if (x < Config.CROWD.PLANK_LEFT_X) {
      return SIDES.LEFT;
    }
    return x > Config.CROWD.PLANK_RIGHT_X ? SIDES.RIGHT : SIDES.PLANK;
  }

  // Move a figure's side and offBeam flag in step with its x
  function syncSide(figure) {
    figure.side = getSide(figure.x);
    figure.offBeam = figure.side !== SIDES.PLANK;
  }

  function getEdgeX(direction) {
    return direction > 0 ? Config.CROWD.PLANK_RIGHT_X : Config.CROWD.PLANK_LEFT_X;
  }

  // How far past its plank end a figure is (0 on the plank)
  function distancePastEnd(figure) {
    if (figure.x > Config.CROWD.PLANK_RIGHT_X) {
      return figure.x - Config.CROWD.PLANK_RIGHT_X;
    }
    return figure.x < Config.CROWD.PLANK_LEFT_X ? Config.CROWD.PLANK_LEFT_X - figure.x : 0;
  }

  function randomBetween(rng, min, max) {
    return min + rng() * (max - min);
  }

  function randomRange(rng, range) {
    return randomBetween(rng, range[0], range[1]);
  }

  function randomDirection(rng) {
    return rng() < 0.5 ? -1 : 1;
  }

  function randomPick(rng, list) {
    return list && list.length ? list[Math.floor(rng() * list.length)] : null;
  }

  function nextWaveInterval(rng) {
    return randomBetween(rng, Config.CROWD.WAVE_INTERVAL_MIN_SEC, Config.CROWD.WAVE_INTERVAL_MAX_SEC);
  }

  function nextRoutineWait(rng) {
    return randomBetween(rng, Config.CROWD.ROUTINE_WAIT_MIN_SEC, Config.CROWD.ROUTINE_WAIT_MAX_SEC);
  }

  function activityTime(rng, name) {
    var range = Config.CROWD.ACTIVITY_SEC[name] || Config.CROWD.ACTIVITY_SEC.pose;
    return randomRange(rng, range);
  }

  function findFigure(crowd, id) {
    for (var i = 0; i < crowd.figures.length; i++) {
      if (crowd.figures[i].id === id) {
        return crowd.figures[i];
      }
    }
    return null;
  }

  function findItem(items, id) {
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id) {
        return items[i];
      }
    }
    return null;
  }

  // In the middle of a jump (a figure merely spawned as 'jumping' is not)
  function isAirborne(figure) {
    return figure.state === STATES.JUMPING && Boolean(figure.jump);
  }

  function isStill(figure) {
    return STILL_STATES.indexOf(figure.state) !== -1;
  }

  function countStill(crowd) {
    return crowd.figures.filter(isStill).length;
  }

  // On its way off the plank, or already past an end
  function isExiting(figure) {
    return figure.state === STATES.LEAVING || figure.state === STATES.JUMPING || figure.offBeam ||
      (figure.state === STATES.STROLLING && Boolean(figure.plan) && figure.plan.kind === 'exit');
  }

  // Figures staying on the plank (not passing through or leaving)
  function countStaying(crowd) {
    return crowd.figures.filter(function (figure) {
      return !isExiting(figure);
    }).length;
  }

  function clearActivity(figure) {
    delete figure.pose;
    delete figure.poseTime;
    delete figure.use;
    delete figure.spar;
  }

  // Free to take up a new activity: a resident on the plank, idle or posing,
  // fully faded in, doing nothing with anyone else
  function isFree(figure) {
    return (figure.state === STATES.IDLE || figure.state === STATES.POSING) &&
      figure.side === SIDES.PLANK && !figure.carry && !figure.talk && !figure.spar && !figure.use &&
      !(figure.alpha < 1);
  }

  function becomeIdle(crowd, figure) {
    figure.state = STATES.IDLE;
    clearActivity(figure);
    delete figure.plan;
    delete figure.targetX;
    delete figure.talk;
    figure.routineTime = nextRoutineWait(crowd.rng);
  }

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  // options.waves: false turns commute waves off
  // options.scheduler: from Scheduler.createScheduler (see Scheduler above)
  function createCrowd(options) {
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    return {
      rng: rng,
      // Optional mode-specific settings
      tuning: opts.tuning || null,
      scheduler: opts.scheduler || null,
      nextId: 1,
      figures: [], // Mutated in place, so the array can be shared
      timeToNextWave: opts.waves === false ? Infinity : nextWaveInterval(rng) * ((opts.tuning && opts.tuning.waveIntervalScale) || 1),
      pending: [], // Wave members not yet on the beam: { delay, pass }
      groups: [], // Talk groups
      nextGroupId: 1,
      speech: null,
      speechTime: 0,
      nextSpeechAt: 0,
      speechLine: 0,
      items: [], // The items on the plank, as given to the latest update()
      events: [], // Pick-ups and removals from the latest update()
      sinceItem: 0, // Seconds since an item use or a carry last started
      sinceCarry: 0,
      stats: {
        talks: 0, uses: 0, carries: 0, removals: 0, spars: 0, arrivals: 0, leaves: 0, jumps: 0,
        activities: {}, // By name: act, pose, yoga, meditate, dance
        actions: {}, // Side actions, by Data activity name
        useKinds: {} // By kind: lean, sit-on, read, sip
      }
    };
  }

  function count(map, key) {
    map[key] = (map[key] || 0) + 1;
  }

  // Put a figure on the side of the centre line that x is on (on the line: the
  // side it faces), with an activity from that side's list (null without data.js)
  function joinCrowdSide(crowd, figure, x) {
    figure.crowdSide = taskSide(x, figure.direction);
    figure.activity = Mediocrity.Data ? Mediocrity.Data.pickActivity(figure.crowdSide, crowd.rng) : null;
  }

  // options (all optional): x, direction (-1 | 1), speed, state, alpha,
  // joinSide (false: the caller calls joinCrowdSide itself)
  // A figure's actual pace is speed * speedJitter.
  function spawn(crowd, options) {
    var opts = options || {};
    var settings = Config.CROWD;
    var reach = settings.DESPAWN_MARGIN;

    var x = isFiniteNumber(opts.x) ? opts.x : settings.SPAWN_X;
    x = clamp(x, settings.PLANK_LEFT_X - reach, settings.PLANK_RIGHT_X + reach);

    var direction = opts.direction
      ? (opts.direction > 0 ? 1 : -1)
      : randomDirection(crowd.rng);

    var figure = {
      id: crowd.nextId++,
      x: x,
      direction: direction,
      speed: isFiniteNumber(opts.speed) ? opts.speed : settings.CASUAL_WALK_SPEED * (crowd.tuning && crowd.tuning.speedScale || 1),
      speedJitter: 1 + (crowd.rng() * 2 - 1) * settings.SPEED_JITTER,
      mass: crowd.tuning && isFiniteNumber(crowd.tuning.residentMass) ? crowd.tuning.residentMass : settings.SILHOUETTE_MASS,
      state: opts.state || STATES.WALKING,
      alpha: isFiniteNumber(opts.alpha) ? opts.alpha : 1,
      nextSpeechAt: 0
    };
    syncSide(figure);
    if (opts.joinSide !== false) {
      joinCrowdSide(crowd, figure, figure.x);
    }

    crowd.figures.push(figure);
    return figure;
  }

  // Add idle residents to each half of the plank, mirrored, so
  // their weight balances. Each faces the centre
  function populateSides(crowd) {
    var settings = Config.CROWD;
    var n = crowd.tuning && crowd.tuning.sizePerSide || settings.SIZE_PER_SIDE;
    for (var i = 1; i <= n; i++) {
      var x = settings.SPOT_LIMIT * (i - 0.25) / n;
      [spawn(crowd, { x: -x, direction: 1, state: STATES.IDLE }),
        spawn(crowd, { x: x, direction: -1, state: STATES.IDLE })].forEach(function (figure) {
        figure.depth = pickDepth(figure);
      });
    }
    return crowd;
  }

  // ---------------------------------------------------------------------------
  // Scheduling
  // ---------------------------------------------------------------------------

  // Someone is walking to an animation that has not started yet. Read from the
  // figures, so an abandoned walk never blocks the next one
  function isAnimationPending(crowd) {
    return crowd.figures.some(function (figure) {
      return figure.state === STATES.STROLLING && Boolean(figure.plan) &&
        (figure.plan.kind === 'act' || figure.plan.kind === 'spar');
    });
  }

  function mayAnimate(crowd, side) {
    return !crowd.scheduler ||
      (Mediocrity.Scheduler.canAnimate(crowd.scheduler, side) && !isAnimationPending(crowd));
  }

  function isCooledDown(crowd, name) {
    return !crowd.scheduler || Mediocrity.Scheduler.isCooledDown(crowd.scheduler, name);
  }

  function noteAnimation(crowd, name, side) {
    if (crowd.scheduler) {
      Mediocrity.Scheduler.recordAnimation(crowd.scheduler, name, side);
    }
  }

  function mayConverse(crowd) {
    return !crowd.scheduler ||
      Mediocrity.Scheduler.isDue(crowd.scheduler, Mediocrity.Scheduler.CHANNELS.CONVERSATION);
  }

  function noteConversation(crowd) {
    if (crowd.scheduler) {
      Mediocrity.Scheduler.recordConversation(crowd.scheduler);
    }
  }

  // ---------------------------------------------------------------------------
  // Action spans
  // ---------------------------------------------------------------------------

  // The plank covered from x by reach [behind, ahead] (figure heights)
  function spanAt(x, direction, reach) {
    var unit = Config.CROWD.FIGURE_HEIGHT_X;
    var back = reach[0] * unit;
    var ahead = reach[1] * unit;
    return direction < 0 ? [x - ahead, x + back] : [x - back, x + ahead];
  }

  function activityReach(activity) {
    return (activity && activity.reach) || Config.CROWD.ACTION_REACH.act;
  }

  // The task side at x; on the centre line, the side faced
  function taskSide(x, direction) {
    var offset = x - Config.CROWD.CENTRE_LINE_X;
    var left = Math.abs(offset) > EPSILON ? offset < 0 : direction < 0;
    return left ? Config.SIDES.FUN : Config.SIDES.WORK;
  }

  // True if span lies wholly on that task side's half of the plank
  function isOnTaskSide(span, side) {
    var centre = Config.CROWD.CENTRE_LINE_X;
    return side === Config.SIDES.FUN ? span[1] <= centre + EPSILON : span[0] >= centre - EPSILON;
  }

  function isPlaySpan(span) {
    return isOnTaskSide(span, Config.SIDES.FUN);
  }

  // [from, to] covered by what a figure is doing, or is walking somewhere to
  // do; null for one just standing or walking
  function getActionSpan(figure) {
    var reach = Config.CROWD.ACTION_REACH;
    if (figure.state === STATES.POSING) {
      if (figure.pose === 'action') {
        return spanAt(figure.x, figure.direction, activityReach(figure.activity));
      }
      return Config.CROWD.ANIMATED.indexOf(figure.pose) === -1 ? null
        : spanAt(figure.x, figure.direction, reach[figure.pose] || reach.act);
    }
    if (figure.state === STATES.TALKING) {
      return spanAt(figure.x, figure.direction, reach.talk);
    }
    if (figure.state === STATES.SPARRING) {
      return spanAt(figure.x, figure.direction, reach.spar);
    }
    if (figure.state === STATES.USING) {
      return spanAt(figure.x, figure.direction, reach.use);
    }
    var plan = figure.state === STATES.STROLLING ? figure.plan : null;
    if (!plan) {
      return null;
    }
    if (plan.kind === 'act') {
      return spanAt(figure.targetX, plan.direction, activityReach(plan.activity));
    }
    if (plan.kind === 'use') {
      return spanAt(figure.targetX, 1, reach.use);
    }
    if (plan.kind === 'join') {
      return spanAt(figure.targetX, 1, reach.talk);
    }
    return plan.kind === 'spar' ? spanAt(figure.targetX, plan.direction, reach.spar) : null;
  }

  // True if span overlaps no action but those of the figures in ignore
  function isSpanClear(crowd, span, ignore) {
    return crowd.figures.every(function (other) {
      if (ignore.indexOf(other) !== -1 || isExiting(other)) {
        return true;
      }
      var taken = getActionSpan(other);
      return !taken || span[1] <= taken[0] + EPSILON || span[0] >= taken[1] - EPSILON;
    });
  }

  // 1 for a figure in the middle of something, so that others are asked first
  function busyRank(figure) {
    return getActionSpan(figure) ? 1 : 0;
  }

  // ---------------------------------------------------------------------------
  // Spots
  // ---------------------------------------------------------------------------

  // Where a figure will be once it gets there
  function getDestination(figure) {
    return figure.state === STATES.STROLLING && isFiniteNumber(figure.targetX) ? figure.targetX : figure.x;
  }

  // True if x is on the plank, clear of the items (but allowItemId; all of
  // them if ignoreItems) and of every other figure staying on the plank, where
  // it is or is going
  function isSpotFree(crowd, x, self, allowItemId, ignoreItems) {
    var settings = Config.CROWD;
    var spacing = settings.MIN_SPACING - EPSILON;
    if (Math.abs(x) > settings.SPOT_LIMIT + EPSILON && allowItemId === undefined) {
      return false;
    }
    var clearOfItems = ignoreItems || crowd.items.every(function (item) {
      return item.id === allowItemId || Math.abs(item.x - x) >= item.radius + settings.SPOT_ITEM_GAP - EPSILON;
    });
    if (!clearOfItems) {
      return false;
    }
    return crowd.figures.every(function (other) {
      if (other === self || isExiting(other)) {
        return true;
      }
      if (Math.abs(other.x - x) < spacing && other.state !== STATES.STROLLING &&
          other.state !== STATES.WALKING) {
        return false;
      }
      return other.state !== STATES.STROLLING || !isFiniteNumber(other.targetX) ||
        Math.abs(other.targetX - x) >= spacing;
    });
  }

  // Torque of the crowd once everyone staying has got where it is going,
  // leaving out self
  function getSettledTorque(crowd, self) {
    var torque = 0;
    crowd.figures.forEach(function (other) {
      if (other !== self && !isExiting(other) && isOnBeam(other)) {
        torque += other.mass * getDestination(other);
      }
    });
    return torque;
  }

  // Distance from x to where the nearest other figure will be, up to
  // SPOT_ROOM_CAP
  function getRoom(crowd, x, self) {
    return crowd.figures.reduce(function (room, other) {
      return other === self || isExiting(other) ? room : Math.min(room, Math.abs(getDestination(other) - x));
    }, Config.CROWD.SPOT_ROOM_CAP);
  }

  // Of SPOT_SAMPLES random free spots between minX and maxX (the whole plank by
  // default) that accept(x) allows, the one with the most room among those that
  // keep the crowd balanced. On a plank crowded with items, a spot in front of
  // one will do, unless strict. Null if none is free
  function pickSpot(crowd, figure, minX, maxX, strict, accept) {
    var settings = Config.CROWD;
    var lo = isFiniteNumber(minX) ? Math.max(minX, -settings.SPOT_LIMIT) : -settings.SPOT_LIMIT;
    var hi = isFiniteNumber(maxX) ? Math.min(maxX, settings.SPOT_LIMIT) : settings.SPOT_LIMIT;
    if (hi < lo) {
      return null;
    }
    var base = getSettledTorque(crowd, figure);
    var tune = crowd.tuning || {};
    var springK = isFiniteNumber(tune.springK) ? tune.springK : Config.PHYSICS.SPRING_K;
    var slack = springK * settings.SPOT_TILT_SLACK_DEG * Math.PI / 180;
    var passes = strict ? [false] : [false, true];
    for (var p = 0; p < passes.length; p++) {
      var best = null;
      var bestScore = Infinity;
      for (var i = 0; i < settings.SPOT_SAMPLES; i++) {
        var x = randomBetween(crowd.rng, lo, hi);
        if (Math.abs(x - figure.x) < settings.MIN_SPACING || !isSpotFree(crowd, x, figure, undefined, passes[p]) ||
            (accept && !accept(x))) {
          continue;
        }
        // Tilt beyond the slack outweighs any amount of room
        var score = Math.max(0, Math.abs(base + figure.mass * x) - slack) * 10 - getRoom(crowd, x, figure);
        if (score < bestScore) {
          best = x;
          bestScore = score;
        }
      }
      if (best !== null) {
        return best;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Moving
  // ---------------------------------------------------------------------------

  // Depth across the plank: -1 is the back edge, 1 the front, 0 (or unset) the
  // middle, where the items lie. Hashed rather than drawn from crowd.rng, so it
  // does not disturb the crowd's other choices
  function pickDepth(figure) {
    figure.trips = (figure.trips || 0) + 1;
    var v = Math.sin(figure.id * 12.9898 + figure.trips * 78.233) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  }

  // The depth a walk ends at: items are used in the middle, and sword fighters
  // meet at their partner's depth
  function planDepth(crowd, figure, plan) {
    if (plan.kind === 'use' || plan.kind === 'fetch' || plan.carry) {
      return 0;
    }
    if (plan.kind === 'spar') {
      var partner = findFigure(crowd, plan.partnerId);
      return (partner && partner.depth) || 0;
    }
    return pickDepth(figure);
  }

  // Walk toward targetX at the figure's pace (times factor); true on arrival
  function walkTo(figure, targetX, dt, factor) {
    var gap = targetX - figure.x;
    if (Math.abs(gap) > EPSILON) {
      figure.direction = gap > 0 ? 1 : -1;
    }
    var step = figure.speed * figure.speedJitter * (factor || 1) * dt;
    // Crosses the plank's depth evenly over the walk, arriving at both together
    if (isFiniteNumber(figure.depthTarget)) {
      var share = Math.abs(gap) <= step + EPSILON ? 1 : step / Math.abs(gap);
      var depth = figure.depth || 0;
      figure.depth = depth + (figure.depthTarget - depth) * share;
    }
    if (Math.abs(gap) <= step + EPSILON) {
      figure.x = targetX;
    } else {
      figure.x += figure.direction * step;
    }
    syncSide(figure);
    return figure.x === targetX;
  }

  // Start a walk to targetX that ends as plan says
  function startStroll(crowd, figure, targetX, plan) {
    clearActivity(figure);
    delete figure.metObjects; // A new trip: every item is new again
    figure.state = STATES.STROLLING;
    figure.targetX = targetX;
    figure.plan = plan;
    figure.depthTarget = planDepth(crowd, figure, plan);
    if (Math.abs(targetX - figure.x) > EPSILON) {
      figure.direction = targetX > figure.x ? 1 : -1;
    }
  }

  // Walk off the plank end in the given direction (the nearer one by default),
  // maybe jumping off it.
  function startExit(crowd, figure, direction) {
    var dir = direction || (figure.x < 0 ? -1 : 1);
    var jump = !figure.carry && crowd.rng() < Config.CROWD.JUMP_CHANCE;
    startStroll(crowd, figure, getEdgeX(dir), { kind: 'exit', jump: jump });
    crowd.stats.leaves++;
  }

  // Jump off the plank toward the ground past the end it faces. thetaRad is
  // the beam tilt, which sets the take-off height
  function startJump(crowd, figure, thetaRad) {
    var settings = Config.CROWD;
    var landX = getEdgeX(figure.direction) + figure.direction * settings.JUMP_REACH;
    var startY = -figure.x * Math.sin(thetaRad);
    var upSpeed = figure.carry ? settings.CARRY_JUMP_UP_SPEED : settings.JUMP_UP_SPEED;
    figure.jump = {
      arc: Mediocrity.Physics.createJumpArc(figure.x, startY, landX, Config.PHYSICS.GROUND_Y,
        upSpeed, Config.PHYSICS),
      elapsed: 0
    };
    clearActivity(figure);
    figure.state = STATES.JUMPING;
    figure.y = startY;
    figure.rotation = 0; // upright, not tilted with the beam
    delete figure.targetX;
    delete figure.plan;
    endHop(figure);
    crowd.stats.jumps++;
  }

  // For while update() is held (a soft reset): jumpers fly on, and figures
  // already past a plank end walk on, fading out
  function moveJumpers(crowd, dt) {
    for (var i = crowd.figures.length - 1; i >= 0; i--) {
      var figure = crowd.figures[i];
      if (figure.state === STATES.LEAVING && figure.offBeam) {
        moveLeaver(crowd, figure, dt, i);
      }
    }
    flyJumpers(crowd, dt);
  }

  // Fly jumpers along their arcs, fading out; one that lands is gone
  function flyJumpers(crowd, dt) {
    for (var i = crowd.figures.length - 1; i >= 0; i--) {
      var figure = crowd.figures[i];
      if (!isAirborne(figure)) {
        continue;
      }
      figure.jump.elapsed += dt;
      var point = Mediocrity.Physics.getJumpArcPoint(figure.jump.arc, figure.jump.elapsed);
      figure.x = point.x;
      figure.y = point.y;
      syncSide(figure);
      var duration = figure.jump.arc.duration > 0 ? figure.jump.arc.duration : 1;
      figure.alpha = clamp(1 - figure.jump.elapsed / duration, 0, 1);
      if (point.landed) {
        removeLeaver(crowd, figure, i);
      }
    }
  }

  function removeLeaver(crowd, figure, index) {
    if (figure.carry) {
      crowd.events.push({ type: 'remove', objectId: figure.carry.objectId, figureId: figure.id });
      crowd.stats.removals++;
    }
    crowd.figures.splice(index, 1);
  }

  // A leaver walks on; past the end it fades out over DESPAWN_MARGIN and then
  // is removed, along with any item it carries
  function moveLeaver(crowd, figure, dt, index) {
    var factor = figure.carry ? Config.CROWD.CARRY_SPEED_FACTOR : 1;
    figure.x += figure.direction * figure.speed * figure.speedJitter * factor * dt;
    syncSide(figure);
    var margin = Config.CROWD.DESPAWN_MARGIN;
    var past = distancePastEnd(figure);
    figure.alpha = Math.min(isFiniteNumber(figure.alpha) ? figure.alpha : 1,
      clamp(1 - past / margin, 0, 1));
    if (past >= margin) {
      removeLeaver(crowd, figure, index);
    }
  }

  // Move walkers and leavers
  function moveWalkers(crowd, dt) {
    var settings = Config.CROWD;
    var minX = settings.PLANK_LEFT_X;
    var maxX = settings.PLANK_RIGHT_X;

    for (var i = crowd.figures.length - 1; i >= 0; i--) {
      var figure = crowd.figures[i];
      if (figure.state === STATES.LEAVING) {
        moveLeaver(crowd, figure, dt, i);
        continue;
      }
      if (figure.state !== STATES.WALKING) {
        continue;
      }
      figure.x += figure.direction * figure.speed * figure.speedJitter * dt;
      // Reflect the overshoot. Checking direction lets a figure that starts
      // past an end walk onto the beam.
      while ((figure.direction > 0 && figure.x > maxX) || (figure.direction < 0 && figure.x < minX)) {
        figure.x = 2 * (figure.direction > 0 ? maxX : minX) - figure.x;
        figure.direction = -figure.direction;
      }
      syncSide(figure);
    }
  }

  // Newcomers fade in
  function fadeIn(crowd, dt) {
    var rate = Config.CROWD.FADE_IN_SEC > 0 ? dt / Config.CROWD.FADE_IN_SEC : 1;
    crowd.figures.forEach(function (figure) {
      if (figure.alpha < 1 && !figure.offBeam && figure.state !== STATES.LEAVING &&
          figure.state !== STATES.JUMPING && figure.state !== 'sliding') {
        figure.alpha = Math.min(1, figure.alpha + rate);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Talk groups
  // ---------------------------------------------------------------------------

  function findGroup(crowd, id) {
    for (var i = 0; i < crowd.groups.length; i++) {
      if (crowd.groups[i].id === id) {
        return crowd.groups[i];
      }
    }
    return null;
  }

  function isJoining(figure, group) {
    return figure.state === STATES.STROLLING && Boolean(figure.plan) &&
      figure.plan.kind === 'join' && figure.plan.groupId === group.id;
  }

  function isTalkingIn(figure, group) {
    return figure.state === STATES.TALKING && Boolean(figure.talk) && figure.talk.groupId === group.id;
  }

  // Groups that are talking: at least two members together
  function getTalkingGroups(crowd) {
    return crowd.groups.filter(function (group) {
      return group.gathered;
    });
  }

  function newGroup(crowd) {
    var settings = Config.CROWD;
    var group = {
      id: crowd.nextGroupId++,
      members: [],
      gathered: false,
      gatherTime: 0,
      timeLeft: randomBetween(crowd.rng, settings.TALK_MIN_SEC, settings.TALK_MAX_SEC),
      speakerId: null,
      turnTime: 0
    };
    crowd.groups.push(group);
    return group;
  }

  function joinAsTalker(figure, group) {
    clearActivity(figure);
    delete figure.plan;
    delete figure.targetX;
    figure.state = STATES.TALKING;
    figure.talk = { groupId: group.id, speaking: false };
    if (group.members.indexOf(figure.id) === -1) {
      group.members.push(figure.id);
    }
  }

  // Free residents nearby may stay put (if right beside the anchor) or walk
  // to the free spots beside it; enough others must stay put. Returns true if
  // a group formed.
  function startTalk(crowd, anchor, forced) {
    var settings = Config.CROWD;
    if (!isFree(anchor) || !mayConverse(crowd)) {
      return false;
    }
    var sizes = settings.TALK_SIZE_MAX - settings.TALK_SIZE_MIN + 1;
    var size = settings.TALK_SIZE_MIN + Math.floor(crowd.rng() * sizes);
    var spacing = settings.TALK_SPACING;
    var candidates = crowd.figures.filter(function (other) {
      return other !== anchor && isFree(other) && Math.abs(other.x - anchor.x) <= TALK_RANGE;
    }).sort(function (a, b) {
      return (busyRank(a) - busyRank(b)) || Math.abs(a.x - anchor.x) - Math.abs(b.x - anchor.x);
    });

    var picks = []; // { figure, spot (null to stay) }
    var taken = [anchor.x];
    // True if candidate could talk at x without covering anyone else's action
    function roomToTalk(x, candidate) {
      var members = picks.map(function (pick) {
        return pick.figure;
      });
      return isSpanClear(crowd, spanAt(x, 1, settings.ACTION_REACH.talk), members.concat(anchor, candidate));
    }
    function spotTaken(x) {
      return taken.some(function (t) {
        return Math.abs(t - x) < settings.MIN_SPACING - EPSILON;
      });
    }
    var spots = [];
    for (var k = 1; k <= 2; k++) {
      spots.push(anchor.x - k * spacing, anchor.x + k * spacing);
    }
    for (var i = 0; i < candidates.length && picks.length < size - 1; i++) {
      var candidate = candidates[i];
      if (Math.abs(candidate.x - anchor.x) <= 2 * spacing + EPSILON && !spotTaken(candidate.x) &&
          roomToTalk(candidate.x, candidate)) {
        picks.push({ figure: candidate, spot: null });
        taken.push(candidate.x);
        continue;
      }
      for (var s = 0; s < spots.length; s++) {
        if (!spotTaken(spots[s]) && isSpotFree(crowd, spots[s], candidate) && roomToTalk(spots[s], candidate)) {
          picks.push({ figure: candidate, spot: spots[s] });
          taken.push(spots[s]);
          break;
        }
      }
    }
    if (picks.length === 0 || !roomToTalk(anchor.x, anchor)) {
      return false;
    }
    var movers = picks.filter(function (pick) {
      return pick.spot !== null;
    }).length;
    var slack = forced ? 0 : settings.STILL_SLACK;
    if (movers > 0 && countStill(crowd) - movers < settings.MIN_STILL + slack) {
      return false;
    }

    var group = newGroup(crowd);
    joinAsTalker(anchor, group);
    for (var p = 0; p < picks.length; p++) {
      var pick = picks[p];
      if (pick.spot === null) {
        joinAsTalker(pick.figure, group);
      } else {
        delete pick.figure.talk;
        startStroll(crowd, pick.figure, pick.spot, { kind: 'join', groupId: group.id });
        group.members.push(pick.figure.id);
      }
    }
    if (movers < picks.length) {
      // Two are together already: they start at once, others join on arrival
      markGathered(crowd, group);
    }
    noteConversation(crowd);
    return true;
  }

  function markGathered(crowd, group) {
    group.gathered = true;
    crowd.stats.talks++;
  }

  // Members go back to being idle; one still on its way just strolls there
  function releaseMember(crowd, figure) {
    delete figure.talk;
    if (figure.state === STATES.STROLLING && figure.plan && figure.plan.kind === 'join') {
      figure.plan = { kind: 'stroll' };
    } else if (figure.state === STATES.TALKING) {
      becomeIdle(crowd, figure);
    }
  }

  function dissolveGroup(crowd, group) {
    for (var i = 0; i < group.members.length; i++) {
      var figure = findFigure(crowd, group.members[i]);
      if (figure) {
        releaseMember(crowd, figure);
      }
    }
    group.members.length = 0;
    group.done = true;
  }

  // Speaker takes turns; everyone faces the middle of the group (the one in
  // the middle faces the speaker)
  function faceAndSpeak(crowd, group, members, dt) {
    group.turnTime -= dt;
    var speaker = findFigure(crowd, group.speakerId);
    if (!speaker || members.indexOf(speaker) === -1 || group.turnTime <= 0) {
      var others = members.filter(function (m) {
        return m !== speaker;
      });
      speaker = others[Math.floor(crowd.rng() * others.length)];
      group.speakerId = speaker.id;
      group.turnTime = randomBetween(crowd.rng, Config.CROWD.TALK_TURN_MIN_SEC, Config.CROWD.TALK_TURN_MAX_SEC);
    }
    var middle = 0;
    members.forEach(function (m) {
      middle += m.x;
    });
    middle /= members.length;
    members.forEach(function (m) {
      m.talk.speaking = m === speaker;
      var toward = Math.abs(middle - m.x) > EPSILON ? middle : speaker.x;
      if (Math.abs(toward - m.x) > EPSILON) {
        m.direction = toward > m.x ? 1 : -1;
      }
    });
  }

  function updateGroups(crowd, dt) {
    var settings = Config.CROWD;
    var i;

    for (i = 0; i < crowd.groups.length; i++) {
      var group = crowd.groups[i];
      // Drop members that have gone (a soft reset) or moved on
      var members = [];
      group.members.forEach(function (id) {
        var figure = findFigure(crowd, id);
        if (figure && (isTalkingIn(figure, group) || isJoining(figure, group))) {
          members.push(figure);
        }
      });
      group.members = members.map(function (m) {
        return m.id;
      });

      var arrived = members.filter(function (m) {
        return m.state === STATES.TALKING;
      });
      if (!group.gathered) {
        group.gatherTime += dt;
        if (group.gatherTime > settings.TALK_GATHER_MAX_SEC) {
          members.forEach(function (m) {
            if (m.state !== STATES.TALKING) {
              releaseMember(crowd, m);
            }
          });
          members = arrived;
          group.members = members.map(function (m) {
            return m.id;
          });
        }
        if (arrived.length >= 2) {
          markGathered(crowd, group);
        }
      }
      if (members.length < 2 || arrived.length === 0 || (group.gathered && arrived.length < 2)) {
        dissolveGroup(crowd, group);
        continue;
      }
      if (group.gathered) {
        group.timeLeft -= dt;
        faceAndSpeak(crowd, group, arrived, dt);
      }
    }

    // A group whose time is up ends once another is talking, or when overdue
    for (i = 0; i < crowd.groups.length; i++) {
      var ending = crowd.groups[i];
      if (ending.done || !ending.gathered || ending.timeLeft > 0) {
        continue;
      }
      var othersTalking = crowd.groups.some(function (other) {
        return other !== ending && !other.done && other.gathered && other.timeLeft > 0;
      });
      if (othersTalking || ending.timeLeft <= -settings.TALK_OVERTIME_MAX_SEC) {
        dissolveGroup(crowd, ending);
      }
    }
    crowd.groups = crowd.groups.filter(function (group) {
      return !group.done;
    });

    // Talkers whose group has gone
    crowd.figures.forEach(function (figure) {
      if (figure.talk && !findGroup(crowd, figure.talk.groupId)) {
        releaseMember(crowd, figure);
      } else if (figure.state === STATES.STROLLING && figure.plan && figure.plan.kind === 'join' &&
          !findGroup(crowd, figure.plan.groupId)) {
        figure.plan = { kind: 'stroll' };
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Sword fights
  // ---------------------------------------------------------------------------

  function canWalk(crowd, forced) {
    var settings = Config.CROWD;
    return countStill(crowd) - 1 >= settings.MIN_STILL + (forced ? 0 : settings.STILL_SLACK);
  }

  // The challenger waits en garde; the nearest free resident walks over to
  // stand SPAR_GAP from it
  function startSpar(crowd, anchor, forced) {
    var settings = Config.CROWD;
    if (!isFree(anchor) || !canWalk(crowd, forced) || !mayAnimate(crowd, Config.SIDES.FUN) ||
        !isCooledDown(crowd, 'spar')) {
      return false;
    }
    var partners = crowd.figures.filter(function (other) {
      return other !== anchor && isFree(other) && Math.abs(other.x - anchor.x) <= SPAR_RANGE;
    }).sort(function (a, b) {
      return (busyRank(a) - busyRank(b)) || Math.abs(a.x - anchor.x) - Math.abs(b.x - anchor.x);
    });
    if (partners.length === 0) {
      return false;
    }
    var partner = partners[0];
    var near = partner.x >= anchor.x ? 1 : -1;
    var sides = [near, -near];
    var reach = settings.ACTION_REACH.spar;
    for (var i = 0; i < sides.length; i++) {
      var spot = anchor.x + sides[i] * settings.SPAR_GAP;
      if (!isSpotFree(crowd, spot, partner) ||
          !isPlaySpan(spanAt(anchor.x, sides[i], reach)) || !isPlaySpan(spanAt(spot, -sides[i], reach)) ||
          !isSpanClear(crowd, spanAt(anchor.x, sides[i], reach), [anchor, partner]) ||
          !isSpanClear(crowd, spanAt(spot, -sides[i], reach), [anchor, partner])) {
        continue;
      }
      clearActivity(anchor);
      anchor.state = STATES.SPARRING;
      anchor.direction = sides[i];
      anchor.spar = { partnerId: partner.id, lead: true, ready: false, wait: settings.SPAR_GATHER_MAX_SEC };
      startStroll(crowd, partner, spot, { kind: 'spar', partnerId: anchor.id, direction: -sides[i] });
      return true;
    }
    return false;
  }

  // The partner has arrived: both fight for a while, facing each other
  function arriveForSpar(crowd, figure) {
    var anchor = findFigure(crowd, figure.plan.partnerId);
    if (!anchor || anchor.state !== STATES.SPARRING || !anchor.spar || anchor.spar.partnerId !== figure.id) {
      becomeIdle(crowd, figure);
      return;
    }
    var time = activityTime(crowd.rng, 'spar');
    delete figure.plan;
    delete figure.targetX;
    figure.state = STATES.SPARRING;
    figure.spar = { partnerId: anchor.id, lead: false, ready: true, time: time };
    anchor.spar.ready = true;
    anchor.spar.time = time;
    figure.direction = anchor.x > figure.x ? 1 : -1;
    anchor.direction = -figure.direction;
    crowd.stats.spars++;
    noteAnimation(crowd, 'spar', Config.SIDES.FUN);
  }

  function updateSpars(crowd, dt) {
    crowd.figures.forEach(function (figure) {
      if (figure.state !== STATES.SPARRING || !figure.spar) {
        return;
      }
      var spar = figure.spar;
      var partner = findFigure(crowd, spar.partnerId);
      var waiting = !spar.ready && partner && partner.state === STATES.STROLLING && partner.plan &&
        partner.plan.kind === 'spar' && partner.plan.partnerId === figure.id;
      var fighting = spar.ready && partner && partner.state === STATES.SPARRING && partner.spar &&
        partner.spar.partnerId === figure.id;
      if (waiting) {
        spar.wait -= dt;
        if (spar.wait <= 0) {
          partner.plan = { kind: 'stroll' };
          becomeIdle(crowd, figure);
        }
        return;
      }
      if (!fighting) {
        becomeIdle(crowd, figure);
        return;
      }
      spar.time -= dt;
      if (spar.time <= 0) {
        becomeIdle(crowd, figure);
        if (partner.state === STATES.SPARRING) {
          becomeIdle(crowd, partner);
        }
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Using items
  // ---------------------------------------------------------------------------

  function getItemClass(item) {
    var settings = Config.CROWD;
    if (item.radius <= settings.SMALL_ITEM_MAX_RADIUS) {
      return 'small';
    }
    return item.radius >= settings.LARGE_ITEM_MIN_RADIUS ? 'large' : 'medium';
  }

  function isOnItemUse(kind) {
    return ON_ITEM_USES.indexOf(kind) !== -1;
  }

  // The id of the item a figure is using, fetching or heading to use
  function getItemClaim(figure) {
    if (figure.use) {
      return figure.use.objectId;
    }
    if (figure.carry) {
      return figure.carry.objectId;
    }
    if (figure.state === STATES.STROLLING && figure.plan &&
        (figure.plan.kind === 'use' || figure.plan.kind === 'fetch')) {
      return figure.plan.objectId;
    }
    return null;
  }

  // Items nobody is using or after
  function getFreeItems(crowd) {
    var claimed = crowd.figures.map(getItemClaim);
    return crowd.items.filter(function (item) {
      return claimed.indexOf(item.id) === -1;
    });
  }

  // Where a figure stands to use item that way, or null if there is no room
  function getUseSpot(crowd, figure, item, kind) {
    function open(x) {
      var span = spanAt(x, 1, Config.CROWD.ACTION_REACH.use);
      return isSpotFree(crowd, x, figure, item.id) && ((kind !== 'read' && kind !== 'sip') || isPlaySpan(span)) &&
        isSpanClear(crowd, span, [figure]);
    }
    if (isOnItemUse(kind)) {
      return open(item.x) ? item.x : null;
    }
    var from = figure.x === item.x ? randomDirection(crowd.rng) : (figure.x < item.x ? -1 : 1);
    var sides = [from, -from];
    for (var i = 0; i < sides.length; i++) {
      var x = item.x + sides[i] * (item.radius + Config.CROWD.LEAN_REACH);
      if (Math.abs(x) <= USE_EDGE_LIMIT && open(x)) {
        return x;
      }
    }
    return null;
  }

  // One of the figures given walks to one of the free items to use it.
  // Nearer pairs first
  function startUse(crowd, figures, forced) {
    if (!canWalk(crowd, forced)) {
      return false;
    }
    var options = [];
    var items = getFreeItems(crowd);
    figures.forEach(function (figure) {
      if (!isFree(figure)) {
        return;
      }
      items.forEach(function (item) {
        options.push({ figure: figure, item: item, distance: Math.abs(item.x - figure.x) });
      });
    });
    options.sort(function (a, b) {
      return (busyRank(a.figure) - busyRank(b.figure)) || a.distance - b.distance;
    });
    for (var i = 0; i < options.length; i++) {
      var option = options[i];
      var kinds = Config.CROWD.ITEM_USES[getItemClass(option.item)];
      var kind = randomPick(crowd.rng, kinds);
      var spot = getUseSpot(crowd, option.figure, option.item, kind);
      for (var j = 0; spot === null && j < kinds.length; j++) {
        if (kinds[j] !== kind) {
          spot = getUseSpot(crowd, option.figure, option.item, kinds[j]);
          if (spot !== null) {
            kind = kinds[j];
          }
        }
      }
      if (spot === null) {
        continue;
      }
      startStroll(crowd, option.figure, spot, { kind: 'use', objectId: option.item.id, use: kind });
      crowd.sinceItem = 0;
      return true;
    }
    return false;
  }

  function arriveToUse(crowd, figure) {
    var plan = figure.plan;
    var item = findItem(crowd.items, plan.objectId);
    if (!item) {
      becomeIdle(crowd, figure);
      return;
    }
    delete figure.plan;
    delete figure.targetX;
    figure.state = STATES.USING;
    figure.use = { objectId: item.id, kind: plan.use };
    figure.poseTime = activityTime(crowd.rng, 'item');
    if (!isOnItemUse(plan.use) && Math.abs(item.x - figure.x) > EPSILON) {
      figure.direction = item.x > figure.x ? 1 : -1;
    }
    crowd.stats.uses++;
    count(crowd.stats.useKinds, plan.use);
  }

  // Count down each use; when its time is up or the item has gone, the figure
  // is done: a sitter hops down beside the item
  function updateUses(crowd, dt) {
    var settings = Config.CROWD;
    crowd.figures.forEach(function (figure) {
      if (figure.state !== STATES.USING) {
        return;
      }
      var item = figure.use ? findItem(crowd.items, figure.use.objectId) : null;
      figure.poseTime -= dt;
      if (item && figure.poseTime > 0) {
        return;
      }
      var use = figure.use;
      if (item) {
        crowd.sinceItem = 0;
      }
      becomeIdle(crowd, figure);
      if (!item || !use || !isOnItemUse(use.kind) || !canWalk(crowd, true)) {
        return; // Climbs down where it is, and steps aside later (see dodge)
      }
      var sides = [randomDirection(crowd.rng)];
      sides.push(-sides[0]);
      for (var i = 0; i < sides.length; i++) {
        var spot = item.x + sides[i] * (item.radius + settings.SPOT_ITEM_GAP + 0.005);
        if (Math.abs(spot) <= settings.SPOT_LIMIT && isSpotFree(crowd, spot, figure)) {
          startStroll(crowd, figure, spot, { kind: 'stroll' });
          figure.hop = {
            fromX: figure.x,
            toX: item.x + sides[i] * (item.radius + settings.HOP_CLEARANCE),
            peak: settings.HOP_HEIGHT,
            u: 0,
            fromUse: use,
            toUse: null
          };
          figure.lift = 0;
          return;
        }
      }
      // No room either side: climb down where it is
    });
  }

  // ---------------------------------------------------------------------------
  // Carrying
  // ---------------------------------------------------------------------------

  function isCarrying(figure) {
    return Boolean(figure.carry) || (figure.state === STATES.STROLLING && Boolean(figure.plan) &&
      figure.plan.kind === 'fetch');
  }

  // Only figures on the beam and in a weighted state carry weight
  function isOnBeam(figure) {
    return !figure.offBeam && WEIGHTED_STATES.indexOf(figure.state) !== -1;
  }

  // True if the balance tilt stays below the safe angle all the way: walking
  // from where the figure is to pickX, then carrying the item from pickX to
  // endX (the takeoff point or plank end), and once both are gone
  function isCarrySafe(crowd, figure, item, objects, pickX, endX) {
    var physics = Config.PHYSICS;
    if (!isFiniteNumber(item.mass)) {
      return false;
    }
    // Arcade difficulty may change the beam's pull and tipping angle
    var tune = crowd.tuning || {};
    var tippingRad = isFiniteNumber(tune.tippingDeg) ? tune.tippingDeg * Math.PI / 180 : physics.TIPPING_POINT_RAD;
    var springK = isFiniteNumber(tune.springK) ? tune.springK : physics.SPRING_K;
    var limit = tippingRad * Config.CROWD.CARRY_SAFE_FRACTION * springK;
    var base = 0;
    objects.forEach(function (other) {
      if (other.id !== item.id && isFiniteNumber(other.mass)) {
        base += other.mass * other.x;
      }
    });
    crowd.figures.forEach(function (other) {
      if (other !== figure && isOnBeam(other)) {
        base += other.mass * other.x;
      }
    });
    var both = item.mass + figure.mass;
    // Torque is linear in x, so the ends of each leg are the extremes
    var torques = [
      base + item.mass * item.x + figure.mass * figure.x,
      base + item.mass * item.x + figure.mass * pickX,
      base + both * pickX,
      base + both * endX,
      base // Off the plank: carrier and item weigh nothing
    ];
    return torques.every(function (torque) {
      return Math.abs(torque) < limit;
    });
  }

  // Prefer walking off an end. If neither full walk balances, carry the item
  // to a safe takeoff point and jump the rest of the way.
  function planCarry(crowd, figure, item, objects) {
    var from = item.x > figure.x ? 1 : -1;
    var pickX = item.x - from * (item.radius + Config.CROWD.CARRY_REACH);
    if (getSide(pickX) !== SIDES.PLANK) {
      return null;
    }
    var near = item.x < 0 ? -1 : 1;
    var takeoff = Config.CROWD.CARRY_JUMP_X * near;
    var ends = [getEdgeX(near), getEdgeX(-near), takeoff, -takeoff];
    for (var i = 0; i < ends.length; i++) {
      if (Math.abs(ends[i]) < pickX * Math.sign(ends[i])) {
        continue; // That takeoff point is already behind the pickup spot
      }
      if (isCarrySafe(crowd, figure, item, objects, pickX, ends[i])) {
        return { figure: figure, item: item, pickX: pickX, exitX: ends[i] };
      }
    }
    return null;
  }

  // Every safe carry the free figures among those given could make
  function findCarryOptions(crowd, figures, objects) {
    var options = [];
    var free = getFreeItems(crowd).map(function (item) {
      return item.id;
    });
    figures.forEach(function (figure) {
      if (!isFree(figure)) {
        return;
      }
      objects.forEach(function (item) {
        if (free.indexOf(item.id) === -1) {
          return;
        }
        var option = planCarry(crowd, figure, item, objects);
        if (option) {
          options.push(option);
        }
      });
    });
    return options;
  }

  // True if no carry is under way and a free resident could safely carry one
  // of the items now
  function hasCarryOption(crowd, objects) {
    var items = objects || crowd.items;
    var saved = crowd.items;
    crowd.items = items;
    var result = !crowd.figures.some(isCarrying) && findCarryOptions(crowd, crowd.figures, items).length > 0;
    crowd.items = saved;
    return result;
  }

  // Start a carry by one of the figures given, if any item can be carried
  // safely. Nearer pairs are likelier
  function startCarry(crowd, figures, forced) {
    if (crowd.figures.some(isCarrying) || !canWalk(crowd, forced)) {
      return false;
    }
    var options = findCarryOptions(crowd, figures, crowd.items);
    if (options.length === 0) {
      return false;
    }
    options.sort(function (a, b) {
      return Math.abs(a.pickX - a.figure.x) - Math.abs(b.pickX - b.figure.x);
    });
    var choice = options[Math.floor(crowd.rng() * Math.min(3, options.length))];
    startStroll(crowd, choice.figure, choice.pickX, {
      kind: 'fetch',
      objectId: choice.item.id,
      exitX: choice.exitX
    });
    crowd.sinceCarry = 0;
    crowd.sinceItem = 0;
    return true;
  }

  // At the item: pick it up if it is still there and still safe, then head
  // off the plank with it; otherwise give up
  function arriveAtItem(crowd, figure) {
    var plan = figure.plan;
    var item = findItem(crowd.items, plan.objectId);
    var user = item && crowd.figures.some(function (other) {
      return other !== figure && getItemClaim(other) === item.id;
    });
    if (!item || user || !isCarrySafe(crowd, figure, item, crowd.items, figure.x, plan.exitX)) {
      becomeIdle(crowd, figure);
      return;
    }
    figure.carry = { objectId: item.id, mass: item.mass, radius: item.radius };
    var direction = plan.exitX < 0 ? -1 : 1;
    startStroll(crowd, figure, plan.exitX, {
      kind: 'exit', carry: true, jump: plan.exitX !== getEdgeX(direction), direction: direction
    });
    crowd.events.push({ type: 'pickup', objectId: item.id, figureId: figure.id });
    crowd.stats.carries++;
  }

  // The caller found that a carried item has gone: carry on without it, and
  // stay on the plank
  function dropCarry(crowd, figureId) {
    var figure = findFigure(crowd, figureId);
    if (!figure || !figure.carry) {
      return;
    }
    delete figure.carry;
    if (figure.state === STATES.STROLLING && figure.plan && figure.plan.carry) {
      becomeIdle(crowd, figure);
    }
  }

  // ---------------------------------------------------------------------------
  // Strolling and the routine
  // ---------------------------------------------------------------------------

  function moveStrollers(crowd, dt, thetaRad) {
    var settings = Config.CROWD;
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.STROLLING) {
        continue;
      }
      if (!isFiniteNumber(figure.targetX)) {
        becomeIdle(crowd, figure);
        continue;
      }
      var plan = figure.plan || { kind: 'stroll' };
      var arrived = walkTo(figure, figure.targetX, dt, figure.carry ? settings.CARRY_SPEED_FACTOR : 1);

      // Leaving with a jump: take off just short of the end
      var readyToJump = plan.carry ? arrived :
        !figure.hop && Math.abs(figure.targetX - figure.x) <= settings.JUMP_TAKEOFF_DIST;
      if (plan.kind === 'exit' && plan.jump && readyToJump) {
        figure.direction = plan.direction || figure.direction;
        startJump(crowd, figure, thetaRad);
        continue;
      }
      if (!arrived) {
        continue;
      }
      endHop(figure);
      if (plan.kind === 'exit') {
        figure.state = STATES.LEAVING; // Walks on off the end
        delete figure.targetX;
        delete figure.plan;
      } else if (plan.kind === 'join') {
        var group = findGroup(crowd, plan.groupId);
        if (group) {
          joinAsTalker(figure, group);
        } else {
          becomeIdle(crowd, figure);
        }
      } else if (plan.kind === 'spar') {
        arriveForSpar(crowd, figure);
      } else if (plan.kind === 'act') {
        arriveToAct(crowd, figure);
      } else if (plan.kind === 'use') {
        arriveToUse(crowd, figure);
      } else if (plan.kind === 'fetch') {
        arriveAtItem(crowd, figure);
      } else {
        if (plan.kind === 'settle') {
          crowd.stats.arrivals++;
        }
        becomeIdle(crowd, figure);
      }
    }
  }

  function updatePoses(crowd, dt) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.POSING) {
        continue;
      }
      if (!isFiniteNumber(figure.poseTime)) {
        figure.poseTime = activityTime(crowd.rng, 'pose');
      }
      figure.poseTime -= dt;
      if (!figure.pose || figure.poseTime <= 0) {
        becomeIdle(crowd, figure);
      }
    }
  }

  // Hold a pose: a random one of POSES for 'pose', or the named activity.
  // False if an activity in motion has no room here
  function startPose(crowd, figure, name) {
    var settings = Config.CROWD;
    var pose = name === 'pose' ? randomPick(crowd.rng, settings.POSES) : name;
    if (!pose) {
      return false;
    }
    var animated = settings.ANIMATED.indexOf(pose) !== -1;
    if (animated) {
      var span = spanAt(figure.x, 1, settings.ACTION_REACH[pose]);
      if (!isPlaySpan(span) || !isSpanClear(crowd, span, [figure]) ||
          !mayAnimate(crowd, Config.SIDES.FUN) || !isCooledDown(crowd, pose)) {
        return false;
      }
    }
    clearActivity(figure);
    figure.state = STATES.POSING;
    figure.pose = pose;
    figure.poseTime = activityTime(crowd.rng, name);
    if (name === 'meditate' || name === 'yoga') {
      figure.direction = randomDirection(crowd.rng);
    }
    count(crowd.stats.activities, name);
    if (animated) {
      noteAnimation(crowd, pose, Config.SIDES.FUN);
    }
    return true;
  }

  // True if activity, at x facing direction, stays on the plank and on its own
  // side of the centre line, and covers no other action
  function isRoomToAct(crowd, figure, activity, x, direction) {
    var span = spanAt(x, direction, activityReach(activity));
    return span[0] >= Config.CROWD.PLANK_LEFT_X - EPSILON &&
      span[1] <= Config.CROWD.PLANK_RIGHT_X + EPSILON && isOnTaskSide(span, activity.side) &&
      isSpanClear(crowd, span, [figure]);
  }

  // A direction to face for activity at x, the preferred one if it fits; 0 if
  // neither does
  function fitDirection(crowd, figure, activity, x, preferred) {
    if (isRoomToAct(crowd, figure, activity, x, preferred)) {
      return preferred;
    }
    return isRoomToAct(crowd, figure, activity, x, -preferred) ? -preferred : 0;
  }

  function performAction(crowd, figure, activity, direction) {
    clearActivity(figure);
    delete figure.plan;
    delete figure.targetX;
    figure.state = STATES.POSING;
    figure.pose = 'action';
    figure.activity = activity;
    figure.crowdSide = activity.side;
    figure.direction = direction;
    figure.poseTime = activityTime(crowd.rng, 'act');
    count(crowd.stats.activities, 'act');
    count(crowd.stats.actions, activity.name);
    noteAnimation(crowd, activity.name, activity.side);
  }

  function actHere(crowd, figure, activity) {
    var direction = fitDirection(crowd, figure, activity, figure.x, randomDirection(crowd.rng));
    if (direction !== 0) {
      performAction(crowd, figure, activity, direction);
    }
    return direction !== 0;
  }

  // Walk to a spot anywhere on the plank with room for the activity
  function walkToAct(crowd, figure, activity) {
    if (!canWalk(crowd, false)) {
      return false;
    }
    var preferred = randomDirection(crowd.rng);
    var spot = pickSpot(crowd, figure, undefined, undefined, true, function (x) {
      return fitDirection(crowd, figure, activity, x, preferred) !== 0;
    });
    if (spot === null) {
      return false;
    }
    startStroll(crowd, figure, spot, {
      kind: 'act', activity: activity, direction: fitDirection(crowd, figure, activity, spot, preferred)
    });
    return true;
  }

  // Start an action from the list for the side the figure is on (so any walk to
  // room stays on that side), preferring ones nobody else is doing, and among
  // those the scheduler's choice. False without data.js, if the scheduler says
  // not now, or if there is no room for any tried
  function startAction(crowd, figure) {
    var data = Mediocrity.Data;
    var side = taskSide(figure.x, figure.direction);
    var list = data && data.getActivities(side);
    if (!list || !mayAnimate(crowd, side)) {
      return false;
    }
    var underWay = crowd.figures.map(function (other) {
      if (other.state === STATES.POSING && other.pose === 'action') {
        return other.activity;
      }
      return other.state === STATES.STROLLING && other.plan && other.plan.kind === 'act'
        ? other.plan.activity : null;
    });
    // Not the one this figure did last, either
    var choices = list.filter(function (activity) {
      return activity !== figure.activity && underWay.indexOf(activity) === -1;
    });
    var pools = crowd.scheduler
      ? Mediocrity.Scheduler.rankActivities(crowd.scheduler, choices) : [choices, []];
    var walkFirst = crowd.rng() < Config.CROWD.ACTION_WALK_CHANCE;
    for (var i = 0; i < ACTION_TRIES && pools[0].length + pools[1].length > 0; i++) {
      var pool = pools[0].length > 0 ? pools[0] : pools[1];
      var activity = pool.splice(Math.floor(crowd.rng() * pool.length), 1)[0];
      var started = walkFirst
        ? walkToAct(crowd, figure, activity) || actHere(crowd, figure, activity)
        : actHere(crowd, figure, activity) || walkToAct(crowd, figure, activity);
      if (started) {
        return true;
      }
    }
    return false;
  }

  // At the spot reserved for an action: start it
  function arriveToAct(crowd, figure) {
    var plan = figure.plan;
    if (isRoomToAct(crowd, figure, plan.activity, figure.x, plan.direction)) {
      performAction(crowd, figure, plan.activity, plan.direction);
    } else {
      becomeIdle(crowd, figure);
    }
  }

  function pickActivity(rng) {
    var weights = Config.CROWD.ROUTINE_WEIGHTS;
    var names = Object.keys(weights);
    var total = 0;
    names.forEach(function (name) {
      total += Math.max(0, weights[name]);
    });
    var roll = rng() * total;
    for (var i = 0; i < names.length; i++) {
      roll -= Math.max(0, weights[names[i]]);
      if (roll < 0) {
        return names[i];
      }
    }
    return 'look';
  }

  // Idle residents run down their wait, then pick their next activity
  function updateRoutines(crowd) {
    var minFigures = crowd.tuning && crowd.tuning.minFigures || Config.CROWD.MIN_FIGURES;
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.IDLE || !isFree(figure) || figure.routineTime > 0) {
        continue;
      }
      figure.routineTime = nextRoutineWait(crowd.rng);

      var activity = pickActivity(crowd.rng);
      var started = true;
      if (activity === 'stroll') {
        var spot = canWalk(crowd, false) ? pickSpot(crowd, figure) : null;
        started = spot !== null;
        if (started) {
          startStroll(crowd, figure, spot, { kind: 'stroll' });
        }
      } else if (activity === 'talk') {
        started = crowd.groups.length < 2 && startTalk(crowd, figure, false);
      } else if (activity === 'spar') {
        started = startSpar(crowd, figure, false);
      } else if (activity === 'item') {
        started = startUse(crowd, [figure], false);
      } else if (activity === 'carry') {
        started = startCarry(crowd, [figure], false);
      } else if (activity === 'leave') {
        started = countStaying(crowd) > minFigures && canWalk(crowd, false);
        if (started) {
          startExit(crowd, figure);
        }
      } else if (activity === 'look') {
        started = true;
      } else if (activity === 'act') {
        started = startAction(crowd, figure);
      } else {
        started = startPose(crowd, figure, activity);
      }
      if (!started) {
        startPose(crowd, figure, 'pose');
      }
    }
  }

  function runDownWaits(crowd, dt) {
    crowd.figures.forEach(function (figure) {
      if (figure.state !== STATES.IDLE) {
        return;
      }
      if (!isFiniteNumber(figure.routineTime)) {
        figure.routineTime = nextRoutineWait(crowd.rng);
      }
      figure.routineTime -= dt;
    });
  }

  // Keep a talk going, and start an item use or a carry when overdue
  function direct(crowd, dt) {
    var settings = Config.CROWD;
    crowd.sinceItem += dt;
    crowd.sinceCarry += dt;

    var talking = crowd.groups.some(function (group) {
      return !group.gathered || group.timeLeft > 0;
    });
    if (!talking && mayConverse(crowd)) {
      // Idle anchors with a free neighbour right beside them first, so the
      // new group can talk at once; otherwise in random order
      var anchors = crowd.figures.filter(isFree).map(function (figure) {
        var near = crowd.figures.some(function (other) {
          return other !== figure && isFree(other) &&
            Math.abs(other.x - figure.x) <= 2 * settings.TALK_SPACING + EPSILON;
        });
        var key = (near ? 0 : 2) + (figure.state === STATES.IDLE ? 0 : 1) + crowd.rng() * 0.5;
        return { figure: figure, key: key };
      }).sort(function (a, b) {
        return a.key - b.key;
      });
      for (var i = 0; i < anchors.length; i++) {
        if (startTalk(crowd, anchors[i].figure, true)) {
          break;
        }
      }
    }

    var free = crowd.figures.filter(isFree);
    if (crowd.sinceCarry > settings.CARRY_MAX_GAP_SEC) {
      startCarry(crowd, free, true);
    }
    if (crowd.sinceItem > settings.ITEM_MAX_GAP_SEC &&
        !startUse(crowd, crowd.figures.filter(isFree), true)) {
      crowd.sinceItem = settings.ITEM_MAX_GAP_SEC - 0.5; // Retry when people and spots have had time to move
    }
  }

  // ---------------------------------------------------------------------------
  // Commute waves
  // ---------------------------------------------------------------------------

  // Queue one wave, each member a little behind the last
  function queueWave(crowd, room) {
    var settings = Config.CROWD;
    var tune = crowd.tuning;
    var sizeMax = tune && tune.waveSizeMax ? tune.waveSizeMax : settings.WAVE_SIZE_MAX;
    var sizeMin = Math.min(settings.WAVE_SIZE_MIN, sizeMax);
    var sizes = sizeMax - sizeMin + 1;
    var size = Math.min(room, sizeMin + Math.floor(crowd.rng() * sizes));
    var delay = 0;
    for (var i = 0; i < size; i++) {
      crowd.pending.push({ delay: delay, pass: crowd.rng() < settings.PASS_THROUGH_CHANCE });
      delay += randomBetween(crowd.rng, settings.WAVE_STAGGER_MIN_SEC, settings.WAVE_STAGGER_MAX_SEC);
    }
  }

  // A newcomer fades in at the beam centre and walks to a free spot, or on
  // off the higher end of a tilted beam (passing through). It joins the side of
  // the centre line it is heading for
  function arrive(crowd, member, thetaRad) {
    var figure = spawn(crowd, { state: STATES.IDLE, alpha: 0, joinSide: false });
    figure.depth = pickDepth(figure);
    var spot = member.pass ? null : pickSpot(crowd, figure);
    if (spot === null) {
      var direction = Math.abs(thetaRad) > Config.PHYSICS.GOLDEN_MEAN_RAD
        ? (thetaRad > 0 ? -1 : 1) // Positive tilt: the right end is low
        : randomDirection(crowd.rng);
      figure.direction = direction;
      startStroll(crowd, figure, getEdgeX(direction), { kind: 'exit', jump: false, passing: true });
      figure.passThrough = true;
      joinCrowdSide(crowd, figure, getEdgeX(direction));
      return;
    }
    startStroll(crowd, figure, spot, { kind: 'settle' });
    joinCrowdSide(crowd, figure, spot);
  }

  // Run the wave timer and put any members now due at the beam centre
  function updateWaves(crowd, dt, thetaRad) {
    var settings = Config.CROWD;
    var pending = crowd.pending;
    var i;
    for (i = 0; i < pending.length; i++) {
      pending[i].delay -= dt;
    }

    // At most one new wave per step, so a long dt cannot pile waves up
    crowd.timeToNextWave -= dt;
    if (crowd.timeToNextWave <= 0) {
      var tune = crowd.tuning;
      var maxFigures = tune && tune.maxFigures ? tune.maxFigures : settings.MAX_FIGURES;
      var minFigures = tune && tune.minFigures ? tune.minFigures : settings.MIN_FIGURES;
      var intervalScale = tune && tune.waveIntervalScale ? tune.waveIntervalScale : 1;
      var room = maxFigures - crowd.figures.length - pending.length;
      if (room > 0) {
        queueWave(crowd, room);
      }
      crowd.timeToNextWave = (crowd.figures.length + pending.length < minFigures
        ? settings.WAVE_INTERVAL_MIN_SEC
        : nextWaveInterval(crowd.rng)) * intervalScale;
    }

    for (i = 0; i < pending.length; i++) {
      if (pending[i].delay <= 0) {
        arrive(crowd, pending[i], thetaRad);
        pending.splice(i, 1);
        i--;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Items: hops and dodges
  // ---------------------------------------------------------------------------

  // True the first time only that figure considers that item
  function meetObject(figure, item) {
    if (!figure.metObjects) {
      figure.metObjects = {};
    }
    if (figure.metObjects[item.id]) {
      return false;
    }
    figure.metObjects[item.id] = true;
    return true;
  }

  function endHop(figure) {
    delete figure.hop;
    delete figure.lift;
  }

  function isWalkingOnPlank(figure) {
    return (figure.state === STATES.STROLLING || figure.state === STATES.LEAVING ||
      figure.state === STATES.WALKING) && figure.side === SIDES.PLANK;
  }

  function hopHeight(item) {
    var settings = Config.CROWD;
    return Math.min(settings.HOP_MAX_HEIGHT, settings.HOP_HEIGHT + item.radius * settings.HOP_HEIGHT_PER_RADIUS);
  }

  // Set figure.lift from how far along its hop a figure has walked
  function followHop(figure) {
    var hop = figure.hop;
    var span = hop.toX - hop.fromX;
    var progress = Math.abs(span) > EPSILON ? (figure.x - hop.fromX) / span : 1;
    var moving = figure.state === STATES.STROLLING || figure.state === STATES.LEAVING ||
      figure.state === STATES.WALKING;
    if (!moving || !(progress < 1 - EPSILON)) {
      endHop(figure);
      return;
    }
    var u = Math.max(0, progress);
    hop.u = u;
    figure.lift = hop.peak * 4 * u * (1 - u);
  }

  // Take off if an item is just ahead. A figure heading into or onto the item
  // it is going to use lands on its middle; others land past it (and past any
  // item right behind it), short of where they are going
  function startHop(crowd, figure) {
    var settings = Config.CROWD;
    var direction = figure.direction;
    var items = crowd.items;
    var plan = figure.state === STATES.STROLLING ? figure.plan : null;

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var reach = item.radius + settings.HOP_CLEARANCE;
      var distance = (item.x - figure.x) * direction;
      if (distance <= EPSILON || distance > reach) {
        continue;
      }
      var onto = plan && plan.kind === 'use' && plan.objectId === item.id && isOnItemUse(plan.use);
      if (plan && plan.kind === 'fetch' && plan.objectId === item.id) {
        continue; // Picks it up instead
      }
      var toX = onto ? item.x : item.x + direction * reach;
      var peak = hopHeight(item);
      if (!onto) {
        // Clear any item the landing would be on, too
        for (var tries = 0; tries < 3; tries++) {
          var blocked = null;
          for (var j = 0; j < items.length; j++) {
            var other = items[j];
            if (other !== item && (other.x - figure.x) * direction > 0 &&
                Math.abs(toX - other.x) < other.radius + settings.HOP_CLEARANCE) {
              blocked = other;
            }
          }
          if (!blocked) {
            break;
          }
          toX = blocked.x + direction * (blocked.radius + settings.HOP_CLEARANCE);
          peak = Math.max(peak, hopHeight(blocked));
        }
      }
      var leavingPlank = figure.state === STATES.LEAVING ||
        (figure.state === STATES.STROLLING && plan && plan.kind === 'exit');
      if (!onto && !leavingPlank && figure.state === STATES.STROLLING &&
          (figure.targetX - item.x) * direction > 0 && (figure.targetX - toX) * direction < 0) {
        toX = figure.targetX; // Going to stand just past it: land there
      }
      var pastTarget = figure.state === STATES.STROLLING && !onto && !leavingPlank &&
        (figure.targetX - toX) * direction < 0;
      if ((getSide(toX) !== SIDES.PLANK && !leavingPlank) || pastTarget ||
          !meetObject(figure, item) || crowd.rng() >= settings.HOP_CHANCE) {
        continue;
      }
      if (leavingPlank && figure.state === STATES.STROLLING && (toX - figure.targetX) * direction > 0) {
        toX = figure.targetX; // Lands on the end, then walks off
      }
      figure.hop = {
        fromX: figure.x,
        toX: toX,
        peak: peak,
        u: 0,
        fromUse: null,
        toUse: onto ? { objectId: item.id, kind: plan.use } : null
      };
      figure.lift = 0;
      return;
    }
  }

  // A resident standing on its own (not using an item) where an item now lies
  // steps aside to a free spot nearby
  function dodge(crowd, figure) {
    var settings = Config.CROWD;
    var under = crowd.items.some(function (item) {
      return Math.abs(item.x - figure.x) < item.radius + settings.MIN_SPACING * 0.5;
    });
    if (!under || !canWalk(crowd, true)) {
      return;
    }
    var spot = pickSpot(crowd, figure, figure.x - 0.3, figure.x + 0.3, true);
    if (spot === null) {
      spot = pickSpot(crowd, figure, undefined, undefined, true);
    }
    if (spot !== null) {
      startStroll(crowd, figure, spot, { kind: 'stroll' });
    }
  }

  // Carry on hops under way, start new ones, and dodge items landing on top
  function interactWithObjects(crowd) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.hop) {
        followHop(figure);
      }
      if (figure.hop || figure.side !== SIDES.PLANK) {
        continue;
      }
      if (isWalkingOnPlank(figure)) {
        startHop(crowd, figure);
      } else if (isFree(figure)) {
        dodge(crowd, figure);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------

  function canSpeakNearby(figure) {
    return figure.alpha >= 0.5 && figure.state !== STATES.LEAVING &&
      WEIGHTED_STATES.indexOf(figure.state) !== -1;
  }

  // The gathered talk group both are talking in, if it has had no speech bubble
  // yet; otherwise null
  function unheardGroup(crowd, a, b) {
    if (!a.talk || !b.talk || a.talk.groupId !== b.talk.groupId) {
      return null;
    }
    var group = findGroup(crowd, a.talk.groupId);
    return group && group.gathered && !group.heard ? group : null;
  }

  function updateSpeech(crowd, dt) {
    crowd.speechTime += dt;
    var now = crowd.speechTime;
    var speech = crowd.speech;
    if (speech) {
      var present = crowd.figures.indexOf(speech.speaker) !== -1 &&
        crowd.figures.indexOf(speech.listener) !== -1 &&
        canSpeakNearby(speech.speaker) && canSpeakNearby(speech.listener);
      if (present && now < speech.endsAt) {
        return;
      }
      if (present && speech.reply &&
          Math.abs(speech.speaker.x - speech.listener.x) <= SPEECH_RANGE + EPSILON) {
        crowd.speech = {
          speaker: speech.listener,
          listener: speech.speaker,
          text: speech.reply,
          endsAt: now + SPEECH_DURATION_SEC
        };
        return;
      }
      crowd.speech = null;
      crowd.nextSpeechAt = now + SPEECH_PAUSE_SEC;
      speech.speaker.nextSpeechAt = speech.listener.nextSpeechAt = now + SPEECH_COOLDOWN_SEC;
      return;
    }
    if (now < crowd.nextSpeechAt) {
      return;
    }

    var first;
    var second;
    var closest = SPEECH_RANGE + EPSILON;
    var due = mayConverse(crowd);
    for (var i = 0; i < crowd.figures.length; i++) {
      var a = crowd.figures[i];
      if (now < a.nextSpeechAt || !canSpeakNearby(a)) {
        continue;
      }
      for (var j = i + 1; j < crowd.figures.length; j++) {
        var b = crowd.figures[j];
        var distance = Math.abs(a.x - b.x);
        if (distance < closest && now >= b.nextSpeechAt && canSpeakNearby(b) &&
            (due || unheardGroup(crowd, a, b))) {
          first = a;
          second = b;
          closest = distance;
        }
      }
    }
    if (!first) {
      return;
    }

    var group = unheardGroup(crowd, first, second);
    if (group) {
      group.heard = true;
    } else {
      noteConversation(crowd);
    }

    crowd.speech = {
      speaker: first,
      listener: second,
      text: SPEECH_LINES[crowd.speechLine],
      reply: SPEECH_LINES[crowd.speechLine + 1],
      endsAt: now + SPEECH_DURATION_SEC
    };
    crowd.speechLine = (crowd.speechLine + 2) % SPEECH_LINES.length;
  }

  // thetaRad (optional): beam tilt, used for the take-off height of a jump
  // objects (optional): items lying on the plank, each { id, x, radius, mass }
  function update(crowd, dt, thetaRad, objects) {
    if (!isFiniteNumber(dt) || dt <= 0) {
      return crowd;
    }
    var theta = isFiniteNumber(thetaRad) ? thetaRad : 0;
    crowd.items = objects || [];
    crowd.events.length = 0;
    if (crowd.scheduler) {
      Mediocrity.Scheduler.update(crowd.scheduler, dt);
    }

    moveWalkers(crowd, dt);
    flyJumpers(crowd, dt);
    moveStrollers(crowd, dt, theta);
    updateGroups(crowd, dt);
    updateSpars(crowd, dt);
    updateUses(crowd, dt);
    updatePoses(crowd, dt);
    // After movement, so hops start from where figures now are
    interactWithObjects(crowd);
    fadeIn(crowd, dt);
    runDownWaits(crowd, dt);
    updateRoutines(crowd);
    direct(crowd, dt);
    // After movement, so new arrivals start at the centre
    updateWaves(crowd, dt, theta);
    updateSpeech(crowd, dt);

    return crowd;
  }

  function getTotalMass(crowd) {
    var total = 0;
    for (var i = 0; i < crowd.figures.length; i++) {
      if (isOnBeam(crowd.figures[i])) {
        total += crowd.figures[i].mass;
      }
    }
    return total;
  }

  // Beam x of the centre of mass; 0 (the fulcrum) when no mass is on the beam
  function getCenterOfMass(crowd) {
    var total = 0;
    var moment = 0;
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (isOnBeam(figure)) {
        total += figure.mass;
        moment += figure.mass * figure.x;
      }
    }
    return total > 0 ? moment / total : 0;
  }

  Mediocrity.Crowd = {
    STATES: STATES,
    SIDES: SIDES,
    ON_ITEM_USES: ON_ITEM_USES,
    createCrowd: createCrowd,
    spawn: spawn,
    populateSides: populateSides,
    getSide: getSide,
    update: update,
    moveJumpers: moveJumpers, // For jumps and leavers under way while update() is held
    dropCarry: dropCarry,
    hasCarryOption: hasCarryOption,
    isStill: isStill,
    countStill: countStill,
    getActionSpan: getActionSpan,
    getTalkingGroups: getTalkingGroups,
    isCarrySafe: isCarrySafe,
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
