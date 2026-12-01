(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js, then physics.js, to be loaded first.
  //
  // Every figure has a side ('left' of the plank, 'right' of it, or on the
  // 'plank'), kept in step with its x. offBeam is true for left and right.
  // Figures may walk past each other; only the spots they stand on are kept
  // MIN_SPACING apart.
  //
  // States:
  //   walking   - moves, turns around at either plank end (only made by spawn)
  //   leaving   - a commuter: walks from the beam centre to its plank end, then
  //               steps down to a free ground spot and stays as a resident,
  //               jumps down to one (JUMP_CHANCE), or walks on and out of the
  //               scene (PASS_THROUGH_CHANCE, figure.passThrough)
  //   idle      - a resident standing still and looking around; after a random
  //               wait it picks its next activity (see Routine)
  //   strolling - walks to figure.targetX, then does what figure.plan says
  //   posing    - holds figure.pose for figure.poseTime, then is idle; or leans
  //               on an item on the plank (figure.lean, see Items)
  //   talking   - in a talk group (figure.talk), facing the others
  //   on-plank  - stays near the plank centre for a while, then walks on to
  //               either end (jumping down with chance JUMP_CHANCE)
  //   jumping   - flies off the plank to the ground, then is idle there
  //   standing  - update() does not move them
  // A figure on the plank weighs on the beam unless it is jumping. Figures in
  // any other state (physics.js sets 'sliding' during a soft reset) are left
  // alone and not counted in the mass readouts.
  //
  // Commute waves: every WAVE_INTERVAL_* seconds, if the scene holds fewer than
  // MAX_FIGURES, WAVE_SIZE_* commuters set off one after another from the beam
  // centre toward the end with fewer figures. Passing commuters are removed
  // once DESPAWN_MARGIN past the plank end; nobody else is ever removed here.
  //
  // Routine: an idle resident on the ground waits ROUTINE_WAIT_* seconds, then
  // picks by ROUTINE_WEIGHTS: pose, stroll to another spot on its side, gather
  // a talk group, visit the plank centre, carry an item, or look around. A walk
  // only starts while at least MIN_STILL others stay put (plus STILL_SLACK for
  // a random pick); otherwise it poses instead.
  //
  // Talk groups (crowd.groups): an anchor stays where it is; 1-2 others on its
  // side stay put if they are right beside it, or walk to the free spots beside
  // it. Once two are together the group is talking (gathered): those there face
  // each other and one speaks (figure.talk.speaking) for TALK_TURN_* seconds
  // before another takes over; a third joins on arrival. A group whose time is up
  // keeps going until another group is talking, or TALK_OVERTIME_MAX_SEC.
  // Two figures staying at the centre may also talk there.
  //
  // Director: on top of the routine, update() keeps a talk group going, and
  // starts a centre visit or a carry once none has started for
  // CENTRE_MAX_GAP_SEC or CARRY_MAX_GAP_SEC.
  //
  // Items: update() takes the things lying on the plank as plain
  // { id, x, radius, mass } in beam units.
  //   - carry: a resident walks to an item, picks it up, takes it to the plank
  //     end away from where it came from and sets it down on the ground there.
  //     Only one carry at a time, and only if the balance tilt of the beam
  //     stays below CARRY_SAFE_FRACTION of the tipping angle for the whole
  //     trip. update() reports { type: 'pickup', objectId, figureId } and
  //     { type: 'setdown', objectId, x } in crowd.events; the caller moves the
  //     item's weight with its carrier (see main.js) and calls dropCarry if
  //     the item has gone
  //   - hop: a figure walking on the plank hops over an item no larger than
  //     SMALL_OBJECT_MAX_RADIUS (chance HOP_CHANCE): figure.lift follows an arc
  //     from figure.hop.fromX to figure.hop.toX, both on the plank
  //   - lean: a figure staying on the plank with an item of
  //     LARGE_OBJECT_MIN_RADIUS or more just ahead may lean on it (chance
  //     LEAN_CHANCE): state 'posing' with LEAN_POSE, then back to its state

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var STATES = {
    IDLE: 'idle',
    WALKING: 'walking',
    STROLLING: 'strolling',
    ON_PLANK: 'on-plank',
    POSING: 'posing',
    TALKING: 'talking',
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
    STATES.ON_PLANK,
    STATES.POSING,
    STATES.TALKING,
    STATES.STANDING,
    STATES.LEAVING
  ];

  // Figures in these states stay put
  var STILL_STATES = [
    STATES.IDLE,
    STATES.POSING,
    STATES.TALKING,
    STATES.ON_PLANK,
    STATES.STANDING
  ];

  var EPSILON = 1e-9; // Rounding slack when comparing positions

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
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

  // Beam x of the point that far past one side's plank edge
  function getSideX(side, offset) {
    return side === SIDES.LEFT ? Config.CROWD.PLANK_LEFT_X - offset : Config.CROWD.PLANK_RIGHT_X + offset;
  }

  function getEdgeX(side) {
    return side === SIDES.LEFT ? Config.CROWD.PLANK_LEFT_X : Config.CROWD.PLANK_RIGHT_X;
  }

  function otherSide(side) {
    return side === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT;
  }

  // Direction that faces the plank from that side
  function facePlank(side) {
    return side === SIDES.LEFT ? 1 : -1;
  }

  // Distance from a plank edge to the outermost ground spot
  function getSideDepth() {
    return Config.CROWD.GROUND_SPOTS * Config.CROWD.MIN_SPACING;
  }

  function randomBetween(rng, min, max) {
    return min + rng() * (max - min);
  }

  function randomDirection(rng) {
    return rng() < 0.5 ? -1 : 1;
  }

  function randomSide(rng) {
    return rng() < 0.5 ? SIDES.LEFT : SIDES.RIGHT;
  }

  function nextWaveInterval(rng) {
    return randomBetween(rng, Config.CROWD.WAVE_INTERVAL_MIN_SEC, Config.CROWD.WAVE_INTERVAL_MAX_SEC);
  }

  function nextRoutineWait(rng) {
    return randomBetween(rng, Config.CROWD.ROUTINE_WAIT_MIN_SEC, Config.CROWD.ROUTINE_WAIT_MAX_SEC);
  }

  function nextPoseDuration(rng) {
    return randomBetween(rng, Config.CROWD.POSE_DURATION_MIN_SEC, Config.CROWD.POSE_DURATION_MAX_SEC);
  }

  function randomPose(rng) {
    var poses = Config.CROWD.POSES;
    if (!poses || poses.length === 0) {
      return null;
    }
    return poses[Math.floor(rng() * poses.length)];
  }

  function findFigure(crowd, id) {
    for (var i = 0; i < crowd.figures.length; i++) {
      if (crowd.figures[i].id === id) {
        return crowd.figures[i];
      }
    }
    return null;
  }

  function isLeaning(figure) {
    return figure.state === STATES.POSING && Boolean(figure.lean);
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

  function clearPose(figure) {
    delete figure.pose;
    delete figure.poseTime;
    delete figure.lean;
  }

  // Free to take up a new activity: a resident idle or posing on the ground
  function isFree(figure) {
    return (figure.state === STATES.IDLE || (figure.state === STATES.POSING && !figure.lean)) &&
      figure.side !== SIDES.PLANK && !figure.carry && !figure.talk;
  }

  function becomeIdle(crowd, figure) {
    figure.state = STATES.IDLE;
    clearPose(figure);
    delete figure.plan;
    delete figure.targetX;
    delete figure.talk;
    delete figure.stayTime;
    if (figure.side !== SIDES.PLANK) {
      figure.direction = facePlank(figure.side);
    }
    figure.routineTime = nextRoutineWait(crowd.rng);
  }

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  // options.waves: false turns commute waves off
  function createCrowd(options) {
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    return {
      rng: rng,
      nextId: 1,
      figures: [], // Mutated in place, so the array can be shared
      timeToNextWave: opts.waves === false ? Infinity : nextWaveInterval(rng),
      pending: [], // Wave members not yet on the beam: { delay, direction }
      groups: [], // Talk groups
      nextGroupId: 1,
      events: [], // Pick-ups and set-downs from the latest update()
      sinceCentre: 0, // Seconds since a centre visit or a carry last started
      sinceCarry: 0,
      stats: { centreVisits: 0, carries: 0, talks: 0, setDowns: 0 }
    };
  }

  // options (all optional): x, direction (-1 | 1), speed, state
  // A figure's actual pace is speed * speedJitter.
  function spawn(crowd, options) {
    var opts = options || {};
    var settings = Config.CROWD;
    var reach = Math.max(settings.DESPAWN_MARGIN, getSideDepth());

    var x = isFiniteNumber(opts.x) ? opts.x : settings.SPAWN_X;
    x = Math.min(Math.max(x, getSideX(SIDES.LEFT, reach)), getSideX(SIDES.RIGHT, reach));

    var direction = opts.direction
      ? (opts.direction > 0 ? 1 : -1)
      : randomDirection(crowd.rng);

    var figure = {
      id: crowd.nextId++,
      x: x,
      direction: direction,
      speed: isFiniteNumber(opts.speed) ? opts.speed : settings.CASUAL_WALK_SPEED,
      speedJitter: 1 + (crowd.rng() * 2 - 1) * settings.SPEED_JITTER,
      mass: settings.SILHOUETTE_MASS,
      state: opts.state || STATES.WALKING
    };
    syncSide(figure);

    crowd.figures.push(figure);
    return figure;
  }

  // Add SIZE_PER_SIDE idle residents to each side, every other ground spot,
  // facing the plank
  function populateSides(crowd) {
    var settings = Config.CROWD;
    for (var i = 1; i <= settings.SIZE_PER_SIDE; i++) {
      var offset = settings.MIN_SPACING * 2 * i;
      spawn(crowd, { x: getSideX(SIDES.LEFT, offset), direction: 1, state: STATES.IDLE });
      spawn(crowd, { x: getSideX(SIDES.RIGHT, offset), direction: -1, state: STATES.IDLE });
    }
    return crowd;
  }

  // ---------------------------------------------------------------------------
  // Spots
  // ---------------------------------------------------------------------------

  // True if no other figure stands within MIN_SPACING of x or is heading there
  // (passing commuters aside)
  function isSpotFree(crowd, x, self) {
    var spacing = Config.CROWD.MIN_SPACING - EPSILON;
    return crowd.figures.every(function (other) {
      if (other === self || other.passThrough || other.state === STATES.LEAVING ||
          other.state === STATES.WALKING) {
        return true;
      }
      if (isAirborne(other)) {
        return Math.abs(other.jump.arc.toX - x) >= spacing;
      }
      if (Math.abs(other.x - x) < spacing && other.state !== STATES.STROLLING) {
        return false;
      }
      return !isFiniteNumber(other.targetX) || Math.abs(other.targetX - x) >= spacing;
    });
  }

  function getGroundSpots(side) {
    var spots = [];
    for (var k = 1; k <= Config.CROWD.GROUND_SPOTS; k++) {
      spots.push(getSideX(side, k * Config.CROWD.MIN_SPACING));
    }
    return spots;
  }

  // A free ground spot on side (or on the other side if that one is full):
  // the one nearest nearX if given, otherwise a random one. Null if none.
  function pickGroundSpot(crowd, side, self, nearX) {
    var sides = [side, otherSide(side)];
    for (var s = 0; s < sides.length; s++) {
      var free = getGroundSpots(sides[s]).filter(function (x) {
        return isSpotFree(crowd, x, self) && (!self || Math.abs(x - self.x) > EPSILON);
      });
      if (free.length === 0) {
        continue;
      }
      if (isFiniteNumber(nearX)) {
        free.sort(function (a, b) {
          return Math.abs(a - nearX) - Math.abs(b - nearX);
        });
        return free[0];
      }
      return free[Math.floor(crowd.rng() * free.length)];
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Moving
  // ---------------------------------------------------------------------------

  // Walk toward targetX at the figure's pace (times factor); true on arrival
  function walkTo(figure, targetX, dt, factor) {
    var gap = targetX - figure.x;
    if (Math.abs(gap) > EPSILON) {
      figure.direction = gap > 0 ? 1 : -1;
    }
    var step = figure.speed * figure.speedJitter * (factor || 1) * dt;
    if (Math.abs(gap) <= step + EPSILON) {
      figure.x = targetX;
    } else {
      figure.x += figure.direction * step;
    }
    syncSide(figure);
    if (figure.side === SIDES.PLANK) {
      // Back on the wood: drop the ground height left by an earlier jump
      delete figure.y;
      delete figure.rotation;
    }
    return figure.x === targetX;
  }

  // Start a walk to targetX that ends as plan says
  function startStroll(crowd, figure, targetX, plan) {
    clearPose(figure);
    delete figure.metObjects; // A new trip: every item is new again
    delete figure.stayTime;
    figure.state = STATES.STROLLING;
    figure.targetX = targetX;
    figure.plan = plan;
    if (Math.abs(targetX - figure.x) > EPSILON) {
      figure.direction = targetX > figure.x ? 1 : -1;
    }
  }

  // Jump from the plank to landX on the ground. thetaRad is the beam tilt,
  // which sets the take-off height
  function startJump(figure, thetaRad, landX) {
    var startY = -figure.x * Math.sin(thetaRad);
    figure.jump = {
      arc: Mediocrity.Physics.createJumpArc(figure.x, startY, landX, Config.PHYSICS.GROUND_Y,
        Config.CROWD.JUMP_UP_SPEED, Config.PHYSICS),
      elapsed: 0
    };
    clearPose(figure);
    figure.state = STATES.JUMPING;
    figure.direction = landX > figure.x ? 1 : -1;
    figure.y = startY;
    figure.rotation = 0; // upright, not tilted with the beam
    delete figure.targetX;
    delete figure.plan;
    endHop(figure);
  }

  // Fly jumpers along their arcs; one that lands is a resident on that side
  function moveJumpers(crowd, dt) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (!isAirborne(figure)) {
        continue;
      }
      figure.jump.elapsed += dt;
      var point = Mediocrity.Physics.getJumpArcPoint(figure.jump.arc, figure.jump.elapsed);
      figure.x = point.x;
      figure.y = point.y;
      syncSide(figure);

      if (point.landed) {
        var landState = figure.jump.landState;
        delete figure.jump;
        if (landState && landState !== STATES.IDLE) {
          figure.state = landState;
          figure.direction = facePlank(figure.side);
        } else {
          becomeIdle(crowd, figure);
        }
      }
    }
  }

  // Move walkers and commuters; a commuter at its plank end decides what next.
  // Passing commuters walk on and are removed DESPAWN_MARGIN past the end
  function moveCommuters(crowd, dt, thetaRad) {
    var settings = Config.CROWD;
    var minX = settings.PLANK_LEFT_X;
    var maxX = settings.PLANK_RIGHT_X;

    for (var i = crowd.figures.length - 1; i >= 0; i--) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.WALKING && figure.state !== STATES.LEAVING) {
        continue;
      }
      figure.x += figure.direction * figure.speed * figure.speedJitter * dt;

      if (figure.state === STATES.WALKING) {
        // Reflect the overshoot. Checking direction lets a figure that starts
        // past an end walk onto the beam.
        while ((figure.direction > 0 && figure.x > maxX) || (figure.direction < 0 && figure.x < minX)) {
          figure.x = 2 * (figure.direction > 0 ? maxX : minX) - figure.x;
          figure.direction = -figure.direction;
        }
        syncSide(figure);
        continue;
      }

      var edgeX = figure.direction > 0 ? maxX : minX;
      if (figure.passThrough) {
        syncSide(figure);
        if ((figure.x - edgeX) * figure.direction >= settings.DESPAWN_MARGIN) {
          crowd.figures.splice(i, 1);
        }
        continue;
      }
      // Never past the end it is heading for until it has decided
      figure.x = figure.direction > 0 ? Math.min(figure.x, maxX) : Math.max(figure.x, minX);
      syncSide(figure);
      if (figure.x === edgeX) {
        arriveAtEnd(crowd, figure, thetaRad);
      }
    }
  }

  // A commuter at its plank end passes through, or settles on the ground there
  function arriveAtEnd(crowd, figure, thetaRad) {
    var settings = Config.CROWD;
    var side = figure.direction > 0 ? SIDES.RIGHT : SIDES.LEFT;
    var spot = crowd.rng() < settings.PASS_THROUGH_CHANCE ? null : pickGroundSpot(crowd, side, figure);
    if (spot === null || getSide(spot) !== side) {
      figure.passThrough = true;
      return;
    }
    endHop(figure);
    if (crowd.rng() < settings.JUMP_CHANCE) {
      startJump(figure, thetaRad, spot);
    } else {
      startStroll(crowd, figure, spot, { kind: 'settle' });
    }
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
    clearPose(figure);
    delete figure.plan;
    delete figure.targetX;
    delete figure.stayTime;
    figure.state = STATES.TALKING;
    figure.talk = { groupId: group.id, speaking: false };
    if (group.members.indexOf(figure.id) === -1) {
      group.members.push(figure.id);
    }
  }

  // Talkers stand at most this many ground spots from the anchor
  var TALK_REACH = 3;

  // Ground spots beside the anchor, nearest first
  function getSpotsBeside(anchor) {
    var spacing = Config.CROWD.MIN_SPACING;
    var spots = [];
    for (var k = 1; k <= TALK_REACH; k++) {
      spots.push(anchor.x - k * spacing, anchor.x + k * spacing);
    }
    var depth = getSideDepth() + EPSILON;
    return spots.filter(function (x) {
      var offset = anchor.side === SIDES.LEFT ? getEdgeX(SIDES.LEFT) - x : x - getEdgeX(SIDES.RIGHT);
      return getSide(x) === anchor.side && offset >= spacing - EPSILON && offset <= depth;
    });
  }

  // Free residents may stay put (one MIN_SPACING to the side, at most two) or
  // walk over; enough others must stay put. Returns true if a group formed.
  function startTalk(crowd, anchor, forced) {
    var settings = Config.CROWD;
    if (!isFree(anchor)) {
      return false;
    }
    var sizes = settings.TALK_SIZE_MAX - settings.TALK_SIZE_MIN + 1;
    var size = settings.TALK_SIZE_MIN + Math.floor(crowd.rng() * sizes);
    // From the same side only, nearest first: nobody crosses the plank to talk
    var candidates = crowd.figures.filter(function (other) {
      return other !== anchor && isFree(other) && other.side === anchor.side;
    }).sort(function (a, b) {
      return Math.abs(a.x - anchor.x) - Math.abs(b.x - anchor.x);
    });

    var picks = []; // { figure, spot (null to stay) }
    var taken = [];
    function spotTaken(x) {
      return taken.some(function (t) {
        return Math.abs(t - x) < settings.MIN_SPACING - EPSILON;
      });
    }
    var spots = getSpotsBeside(anchor);
    for (var i = 0; i < candidates.length && picks.length < size - 1; i++) {
      var candidate = candidates[i];
      var gap = Math.abs(candidate.x - anchor.x);
      if (gap <= TALK_REACH * settings.MIN_SPACING + EPSILON && !spotTaken(candidate.x)) {
        picks.push({ figure: candidate, spot: null });
        taken.push(candidate.x);
        continue;
      }
      for (var s = 0; s < spots.length; s++) {
        if (!spotTaken(spots[s]) && isSpotFree(crowd, spots[s], candidate)) {
          picks.push({ figure: candidate, spot: spots[s] });
          taken.push(spots[s]);
          break;
        }
      }
    }
    if (picks.length === 0) {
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
    return true;
  }

  function markGathered(crowd, group) {
    group.gathered = true;
    crowd.stats.talks++;
  }

  // Two figures staying at the centre start talking there
  function startCentreTalk(crowd, figure) {
    var partner = null;
    for (var i = 0; i < crowd.figures.length; i++) {
      var other = crowd.figures[i];
      if (other !== figure && other.state === STATES.ON_PLANK && !other.talk &&
          Math.abs(other.x - figure.x) <= 2 * Config.CROWD.CENTRE_RANGE) {
        partner = other;
        break;
      }
    }
    if (!partner) {
      return false;
    }
    var group = newGroup(crowd);
    joinAsTalker(figure, group);
    joinAsTalker(partner, group);
    markGathered(crowd, group);
    return true;
  }

  // Members go back to what they were doing: on the plank they stay a moment
  // longer, then walk on; on the ground they are idle
  function releaseMember(crowd, figure) {
    delete figure.talk;
    if (figure.state === STATES.STROLLING && figure.plan && figure.plan.kind === 'join') {
      figure.plan = { kind: 'stroll' };
    } else if (figure.state === STATES.TALKING) {
      if (figure.side === SIDES.PLANK) {
        figure.state = STATES.ON_PLANK;
        figure.stayTime = randomBetween(crowd.rng, 1, 3);
      } else {
        becomeIdle(crowd, figure);
      }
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
  // Centre visits
  // ---------------------------------------------------------------------------

  function canWalk(crowd, forced) {
    var settings = Config.CROWD;
    return countStill(crowd) - 1 >= settings.MIN_STILL + (forced ? 0 : settings.STILL_SLACK);
  }

  // A free spot near the plank centre: { x, leanOn }. Beside a large item
  // within CENTRE_LEAN_RANGE to lean on (chance CENTRE_LEAN_CHANCE), otherwise
  // at random within CENTRE_RANGE. Null if none found.
  function pickCentreSpot(crowd, figure, objects) {
    var settings = Config.CROWD;
    var range = settings.CENTRE_RANGE;
    if (crowd.rng() < settings.CENTRE_LEAN_CHANCE) {
      for (var i = 0; i < objects.length; i++) {
        var item = objects[i];
        if (item.radius < settings.LARGE_OBJECT_MIN_RADIUS || Math.abs(item.x) > settings.CENTRE_LEAN_RANGE) {
          continue;
        }
        // Stop just short of the item, on the side it comes from
        var from = item.x > figure.x ? 1 : -1;
        var x = item.x - from * (item.radius + settings.LEAN_REACH * 0.5);
        if (getSide(x) === SIDES.PLANK && isSpotFree(crowd, x, figure)) {
          return { x: x, leanOn: item.id };
        }
      }
    }
    for (var tries = 0; tries < 8; tries++) {
      var spot = randomBetween(crowd.rng, -range, range);
      if (isSpotFree(crowd, spot, figure)) {
        return { x: spot, leanOn: null };
      }
    }
    return null;
  }

  function startCentreVisit(crowd, figure, objects, forced) {
    if (!isFree(figure) || !canWalk(crowd, forced)) {
      return false;
    }
    var spot = pickCentreSpot(crowd, figure, objects);
    if (spot === null) {
      return false;
    }
    startStroll(crowd, figure, spot.x, { kind: 'centre', leanOn: spot.leanOn });
    crowd.sinceCentre = 0;
    return true;
  }

  // Walk off the plank to a ground spot on either side, maybe jumping down
  function leavePlank(crowd, figure) {
    var spot = pickGroundSpot(crowd, randomSide(crowd.rng), figure);
    if (spot === null) {
      return false;
    }
    startStroll(crowd, figure, spot, { kind: 'cross', jump: crowd.rng() < Config.CROWD.JUMP_CHANCE });
    return true;
  }

  function arriveAtCentre(crowd, figure) {
    var settings = Config.CROWD;
    var leanOn = figure.plan && figure.plan.leanOn;
    figure.state = STATES.ON_PLANK;
    figure.stayTime = randomBetween(crowd.rng, settings.CENTRE_STAY_MIN_SEC, settings.CENTRE_STAY_MAX_SEC);
    delete figure.plan;
    delete figure.targetX;
    crowd.stats.centreVisits++;
    if (leanOn) {
      return; // Came to lean: interactWithObjects may start it
    }
    if (crowd.rng() < settings.CENTRE_TALK_CHANCE && startCentreTalk(crowd, figure)) {
      return;
    }
    if (crowd.rng() < settings.POSE_CHANCE) {
      figure.pose = randomPose(crowd.rng);
      figure.poseTime = nextPoseDuration(crowd.rng);
    }
  }

  // Stays at the centre run down; then the figure walks on, as long as enough
  // others stay put
  function updateStays(crowd, dt) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.ON_PLANK) {
        continue;
      }
      if (figure.pose) {
        figure.poseTime -= dt;
        if (!(figure.poseTime > 0)) {
          clearPose(figure);
        }
      }
      if (!isFiniteNumber(figure.stayTime)) {
        figure.stayTime = randomBetween(crowd.rng, 1, 3);
      }
      figure.stayTime -= dt;
      if (figure.stayTime > 0) {
        continue;
      }
      if (!canWalk(crowd, true) || !leavePlank(crowd, figure)) {
        figure.stayTime = 1;
      }
    }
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
  // from entryX to pickX, then carrying the item from pickX to endX
  function isCarrySafe(crowd, figure, item, objects, pickX, endX) {
    var physics = Config.PHYSICS;
    if (!isFiniteNumber(item.mass)) {
      return false;
    }
    var limit = physics.TIPPING_POINT_RAD * Config.CROWD.CARRY_SAFE_FRACTION * physics.SPRING_K;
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
    var entryX = figure.side === SIDES.PLANK ? figure.x : getEdgeX(figure.side);
    var both = item.mass + figure.mass;
    // Torque is linear in x, so the ends of each leg are the extremes
    var torques = [
      base + item.mass * item.x + figure.mass * entryX,
      base + item.mass * item.x + figure.mass * pickX,
      base + both * pickX,
      base + both * endX,
      base // Set down on the ground: carrier and item are off the beam
    ];
    return torques.every(function (torque) {
      return Math.abs(torque) < limit;
    });
  }

  // Where figure would pick item up and which end it would take it to
  function planCarry(crowd, figure, item, objects) {
    var from = item.x > figure.x ? 1 : -1;
    var pickX = item.x - from * (item.radius + Config.CROWD.CARRY_REACH);
    var toSide = from > 0 ? SIDES.RIGHT : SIDES.LEFT;
    if (getSide(pickX) !== SIDES.PLANK || !isCarrySafe(crowd, figure, item, objects, pickX, getEdgeX(toSide))) {
      return null;
    }
    return { figure: figure, item: item, pickX: pickX, toSide: toSide };
  }

  // Every safe carry the free figures among those given could make
  function findCarryOptions(crowd, figures, objects) {
    var options = [];
    figures.forEach(function (figure) {
      if (!isFree(figure)) {
        return;
      }
      objects.forEach(function (item) {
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
    return !crowd.figures.some(isCarrying) && findCarryOptions(crowd, crowd.figures, objects || []).length > 0;
  }

  // Start a carry by one of the figures given, if any item can be carried safely
  function startCarry(crowd, figures, objects, forced) {
    if (crowd.figures.some(isCarrying) || !canWalk(crowd, forced)) {
      return false;
    }
    var options = findCarryOptions(crowd, figures, objects);
    if (options.length === 0) {
      return false;
    }
    var choice = options[Math.floor(crowd.rng() * options.length)];
    startStroll(crowd, choice.figure, choice.pickX, {
      kind: 'fetch',
      objectId: choice.item.id,
      toSide: choice.toSide
    });
    crowd.sinceCarry = 0;
    return true;
  }

  // At the item: pick it up if it is still there and still safe, otherwise
  // walk off the plank
  function arriveAtItem(crowd, figure, objects) {
    var plan = figure.plan;
    var item = null;
    objects.forEach(function (candidate) {
      if (candidate.id === plan.objectId) {
        item = candidate;
      }
    });
    var endX = getEdgeX(plan.toSide);
    var spot = pickGroundSpot(crowd, plan.toSide, figure, endX);
    if (!item || spot === null || getSide(spot) !== plan.toSide ||
        !isCarrySafe(crowd, figure, item, objects, figure.x, endX)) {
      if (!leavePlank(crowd, figure)) {
        figure.state = STATES.ON_PLANK;
        figure.stayTime = 1;
        delete figure.plan;
        delete figure.targetX;
      }
      return;
    }
    figure.carry = { objectId: item.id, mass: item.mass, radius: item.radius };
    startStroll(crowd, figure, spot, { kind: 'carry' });
    crowd.events.push({ type: 'pickup', objectId: item.id, figureId: figure.id });
    crowd.stats.carries++;
  }

  // The caller found that a carried item has gone: carry on without it
  function dropCarry(crowd, figureId) {
    var figure = findFigure(crowd, figureId);
    if (!figure || !figure.carry) {
      return;
    }
    delete figure.carry;
    if (figure.plan && figure.plan.kind === 'carry') {
      figure.plan = { kind: 'cross' };
    }
  }

  // ---------------------------------------------------------------------------
  // Strolling and the routine
  // ---------------------------------------------------------------------------

  function moveStrollers(crowd, dt, thetaRad, objects) {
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

      // Leaving the plank with a jump: take off just short of the end
      if (!arrived && plan.jump && figure.side === SIDES.PLANK && getSide(figure.targetX) !== SIDES.PLANK) {
        var edgeX = getEdgeX(getSide(figure.targetX));
        if (Math.abs(edgeX - figure.x) <= settings.JUMP_TAKEOFF_DIST && !figure.hop) {
          startJump(figure, thetaRad, figure.targetX);
          continue;
        }
      }
      if (!arrived) {
        continue;
      }
      endHop(figure);
      if (plan.kind === 'centre') {
        arriveAtCentre(crowd, figure);
      } else if (plan.kind === 'join') {
        var group = findGroup(crowd, plan.groupId);
        if (group) {
          joinAsTalker(figure, group);
        } else {
          becomeIdle(crowd, figure);
        }
      } else if (plan.kind === 'fetch') {
        arriveAtItem(crowd, figure, objects);
      } else if (plan.kind === 'carry') {
        if (figure.carry) {
          crowd.events.push({
            type: 'setdown',
            objectId: figure.carry.objectId,
            figureId: figure.id,
            x: figure.x + figure.direction * settings.SET_DOWN_REACH
          });
          crowd.stats.setDowns++;
          delete figure.carry;
        }
        becomeIdle(crowd, figure);
      } else if (figure.side === SIDES.PLANK) {
        // Nowhere to go on the plank: walk off it
        if (!leavePlank(crowd, figure)) {
          figure.state = STATES.ON_PLANK;
          figure.stayTime = 1;
        }
      } else {
        becomeIdle(crowd, figure);
      }
    }
  }

  function updatePoses(crowd, dt, objects) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (isLeaning(figure)) {
        updateLean(figure, dt, objects);
      } else if (figure.state === STATES.POSING) {
        if (!figure.pose) {
          figure.pose = randomPose(crowd.rng);
        }
        if (!isFiniteNumber(figure.poseTime)) {
          figure.poseTime = nextPoseDuration(crowd.rng);
        }
        figure.poseTime -= dt;
        if (!figure.pose || figure.poseTime <= 0) {
          becomeIdle(crowd, figure);
        }
      } else if (figure.state !== STATES.ON_PLANK && (figure.pose || isFiniteNumber(figure.poseTime))) {
        clearPose(figure);
      }
    }
  }

  function startPose(crowd, figure) {
    var pose = randomPose(crowd.rng);
    if (!pose) {
      return;
    }
    figure.state = STATES.POSING;
    figure.pose = pose;
    figure.poseTime = nextPoseDuration(crowd.rng);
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
  function updateRoutines(crowd, dt, objects) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.IDLE || figure.talk) {
        continue;
      }
      if (!isFiniteNumber(figure.routineTime)) {
        figure.routineTime = nextRoutineWait(crowd.rng);
      }
      figure.routineTime -= dt;
      if (figure.routineTime > 0) {
        continue;
      }
      figure.routineTime = nextRoutineWait(crowd.rng);
      if (figure.side === SIDES.PLANK) {
        if (canWalk(crowd, true)) {
          leavePlank(crowd, figure);
        }
        continue;
      }

      var activity = pickActivity(crowd.rng);
      var started = true;
      if (activity === 'stroll') {
        var spot = canWalk(crowd, false) ? pickGroundSpot(crowd, figure.side, figure) : null;
        started = spot !== null && getSide(spot) === figure.side;
        if (started) {
          startStroll(crowd, figure, spot, { kind: 'stroll' });
        }
      } else if (activity === 'talk') {
        started = crowd.groups.length < 2 && startTalk(crowd, figure, false);
      } else if (activity === 'centre') {
        started = startCentreVisit(crowd, figure, objects, false);
      } else if (activity === 'carry') {
        started = startCarry(crowd, [figure], objects, false);
      } else if (activity === 'pose') {
        started = false;
      }
      if (!started && activity !== 'look') {
        startPose(crowd, figure);
      }
    }
  }

  // Keep a talk going, and start a centre visit or a carry when overdue
  function direct(crowd, dt, objects) {
    var settings = Config.CROWD;
    crowd.sinceCentre += dt;
    crowd.sinceCarry += dt;

    var talking = crowd.groups.some(function (group) {
      return !group.gathered || group.timeLeft > 0;
    });
    if (!talking) {
      // Anchors with a free neighbour right beside them first, so the new
      // group can talk at once; otherwise in random order
      var anchors = crowd.figures.filter(isFree).map(function (figure) {
        var near = crowd.figures.some(function (other) {
          return other !== figure && isFree(other) && other.side === figure.side &&
            Math.abs(other.x - figure.x) <= TALK_REACH * settings.MIN_SPACING + EPSILON;
        });
        return { figure: figure, key: (near ? 0 : 1) + crowd.rng() * 0.5 };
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
    if (crowd.sinceCentre > settings.CENTRE_MAX_GAP_SEC && free.length > 0) {
      startCentreVisit(crowd, free[Math.floor(crowd.rng() * free.length)], objects, true);
    }
    if (crowd.sinceCarry > settings.CARRY_MAX_GAP_SEC) {
      startCarry(crowd, crowd.figures.filter(isFree), objects, true);
    }
  }

  // ---------------------------------------------------------------------------
  // Commute waves
  // ---------------------------------------------------------------------------

  function countOnSide(crowd, side) {
    return crowd.figures.filter(function (figure) {
      return figure.side === side;
    }).length;
  }

  // Queue one wave, each member a little behind the last. It heads for the
  // higher end if the beam is out of the Golden Mean (so it never adds to a
  // tilt), otherwise for the end with fewer figures
  function queueWave(crowd, room, thetaRad) {
    var settings = Config.CROWD;
    var sizes = settings.WAVE_SIZE_MAX - settings.WAVE_SIZE_MIN + 1;
    var size = Math.min(room, settings.WAVE_SIZE_MIN + Math.floor(crowd.rng() * sizes));
    var left = countOnSide(crowd, SIDES.LEFT);
    var right = countOnSide(crowd, SIDES.RIGHT);
    var direction = left === right ? randomDirection(crowd.rng) : (left < right ? -1 : 1);
    if (Math.abs(thetaRad) > Config.PHYSICS.GOLDEN_MEAN_RAD) {
      direction = thetaRad > 0 ? -1 : 1; // Positive tilt: the right end is low
    }
    var delay = 0;
    for (var i = 0; i < size; i++) {
      crowd.pending.push({ delay: delay, direction: direction });
      delay += randomBetween(crowd.rng, settings.WAVE_STAGGER_MIN_SEC, settings.WAVE_STAGGER_MAX_SEC);
    }
  }

  // Run the wave timer and put any members now due at the beam centre
  function updateWaves(crowd, dt, thetaRad) {
    var pending = crowd.pending;
    var i;
    for (i = 0; i < pending.length; i++) {
      pending[i].delay -= dt;
    }

    // At most one new wave per step, so a long dt cannot pile waves up
    crowd.timeToNextWave -= dt;
    if (crowd.timeToNextWave <= 0) {
      var room = Config.CROWD.MAX_FIGURES - crowd.figures.length - pending.length;
      if (room > 0) {
        queueWave(crowd, room, thetaRad);
      }
      crowd.timeToNextWave = nextWaveInterval(crowd.rng);
    }

    for (i = 0; i < pending.length; i++) {
      if (pending[i].delay <= 0) {
        spawn(crowd, { direction: pending[i].direction, state: STATES.LEAVING });
        pending.splice(i, 1);
        i--;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Items: hops and leans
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
    return (figure.state === STATES.STROLLING || figure.state === STATES.LEAVING) &&
      figure.side === SIDES.PLANK;
  }

  // Set figure.lift from how far along its hop a figure has walked
  function followHop(figure) {
    var hop = figure.hop;
    var progress = (figure.x - hop.fromX) / (hop.toX - hop.fromX);
    var moving = figure.state === STATES.STROLLING || figure.state === STATES.LEAVING;
    if (!moving || !(progress < 1 - EPSILON)) {
      endHop(figure);
      return;
    }
    var u = Math.max(0, progress);
    figure.lift = Config.CROWD.HOP_HEIGHT * 4 * u * (1 - u);
  }

  // Take off if a small item is just ahead and the landing is on the plank,
  // short of where the figure is going
  function startHop(crowd, figure, objects) {
    var settings = Config.CROWD;
    var direction = figure.direction;

    for (var i = 0; i < objects.length; i++) {
      var item = objects[i];
      if (item.radius > settings.SMALL_OBJECT_MAX_RADIUS) {
        continue;
      }
      var reach = item.radius + settings.HOP_CLEARANCE;
      var distance = (item.x - figure.x) * direction;
      var toX = item.x + direction * reach;
      var pastTarget = figure.state === STATES.STROLLING && (figure.targetX - toX) * direction < 0;
      if (distance <= 0 || distance > reach || getSide(toX) !== SIDES.PLANK || pastTarget ||
          !meetObject(figure, item) || crowd.rng() >= settings.HOP_CHANCE) {
        continue;
      }
      figure.hop = { fromX: figure.x, toX: toX };
      figure.lift = 0;
      return;
    }
  }

  // Lean on a large item just ahead of a figure staying on the plank
  function startLean(crowd, figure, objects) {
    var settings = Config.CROWD;
    for (var i = 0; i < objects.length; i++) {
      var item = objects[i];
      if (item.radius < settings.LARGE_OBJECT_MIN_RADIUS) {
        continue;
      }
      // From the figure to the item's near edge, either way it may turn
      var gap = Math.abs(item.x - figure.x) - item.radius;
      if (gap < -EPSILON || gap > settings.LEAN_REACH + EPSILON || !meetObject(figure, item) ||
          crowd.rng() >= settings.LEAN_CHANCE) {
        continue;
      }
      clearPose(figure);
      figure.direction = item.x > figure.x ? 1 : -1;
      figure.lean = { objectId: item.id, returnTo: figure.state };
      figure.state = STATES.POSING;
      figure.pose = settings.LEAN_POSE;
      figure.poseTime = randomBetween(crowd.rng, settings.LEAN_DURATION_MIN_SEC, settings.LEAN_DURATION_MAX_SEC);
      return;
    }
  }

  // Count down a lean; when its time is up or the item has gone, go back to the
  // state it started from
  function updateLean(figure, dt, objects) {
    figure.poseTime -= dt;
    var objectId = figure.lean.objectId;
    var itemThere = objects.some(function (item) {
      return item.id === objectId;
    });
    if (figure.poseTime > 0 && itemThere) {
      return;
    }
    figure.state = figure.lean.returnTo;
    clearPose(figure);
  }

  // Carry on hops under way, and let figures on the plank react to items
  function interactWithObjects(crowd, objects) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.hop) {
        followHop(figure);
      }
      if (figure.hop || figure.side !== SIDES.PLANK) {
        continue;
      }
      if (isWalkingOnPlank(figure)) {
        startHop(crowd, figure, objects);
      } else if ((figure.state === STATES.ON_PLANK || figure.state === STATES.IDLE) && !figure.pose) {
        startLean(crowd, figure, objects);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------

  // thetaRad (optional): beam tilt, used for the take-off height of a jump
  // objects (optional): items lying on the plank, each { id, x, radius, mass }
  function update(crowd, dt, thetaRad, objects) {
    if (!isFiniteNumber(dt) || dt <= 0) {
      return crowd;
    }
    var theta = isFiniteNumber(thetaRad) ? thetaRad : 0;
    var items = objects || [];
    crowd.events.length = 0;

    moveCommuters(crowd, dt, theta);
    moveJumpers(crowd, dt);
    moveStrollers(crowd, dt, theta, items);
    updateGroups(crowd, dt);
    updateStays(crowd, dt);
    updatePoses(crowd, dt, items);
    // After movement, so hops and leans start from where figures now are
    interactWithObjects(crowd, items);
    updateRoutines(crowd, dt, items);
    direct(crowd, dt, items);
    // After movement, so new arrivals start at the centre
    updateWaves(crowd, dt, theta);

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
    createCrowd: createCrowd,
    spawn: spawn,
    populateSides: populateSides,
    getSide: getSide,
    update: update,
    moveJumpers: moveJumpers, // For jumps under way while update() is held
    dropCarry: dropCarry,
    hasCarryOption: hasCarryOption,
    isStill: isStill,
    countStill: countStill,
    getTalkingGroups: getTalkingGroups,
    isCarrySafe: isCarrySafe,
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
