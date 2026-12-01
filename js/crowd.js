(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js, then physics.js, to be loaded first.
  //
  // Every figure has a side ('left' of the plank, 'right' of it, or on the
  // 'plank'), kept in step with its x. offBeam is true for left and right.
  //
  // Movement depends on state:
  //   walking     - moves, turns around at either plank end
  //   leaving     - walks to a plank end, then jumps off (chance JUMP_CHANCE) and
  //                 stands on the ground there, or turns back as 'walking'
  //   idle        - waits on a side, then crosses, hangs out, or poses (see below)
  //   crossing    - walks to its spot on the other side, then is idle again
  //   on-plank    - stands where it stopped while crossing (may hold a pose),
  //                 then walks on or jumps
  //   hanging-out - walks to and stays at another spot on its side or gathered
  //                 near the plank middle (may hold a pose while staying), then
  //                 returns to idle on its side
  //   posing      - holds a random pose (figure.pose from Config.CROWD.POSES)
  //                 for a random duration, then returns to idle; or leans on an
  //                 item on the plank (figure.lean, see Items below)
  //   jumping     - flies off the plank, then is idle on the side it landed on
  //   standing    - update() does not move them
  // A figure on the plank weighs on the beam unless it is jumping. Figures in
  // any unlisted state (physics.js sets 'sliding' during a soft reset) are left
  // alone and not counted in the mass readouts.
  //
  // Commute waves: update() runs a timer that sends a small group of 'leaving'
  // figures from the beam centre, entering one after another and heading to
  // alternate ends. update() removes nobody, so a wave only fills the plank up to
  // WAVE_SIZE_MAX walkers and commuters. The game turns waves off (see main.js):
  // commuters who turn back stay on the plank as walkers, blocking side members.
  //
  // Crossings: an idle side member waits a random time. Figures cannot pass each
  // other, so to keep them MIN_SPACING apart:
  //   - only the member nearest the plank on its side may set off
  //   - it takes the spot just in front of those already on the other side
  //   - all crossers head the same way, and each queues behind the one ahead
  //   - crossings and commute waves take turns; whichever has waited longer
  //     goes next
  // Nobody sets off while a 'walking' figure exists or anyone other than a
  // crosser or commuter is on the plank.
  //
  // On the plank: a figure has only a beam x, so it stands on the wood surface.
  // A crosser may stop once (state 'on-plank') and stays until its time is up.
  // At most MAX_ON_PLANK side members are on the plank or heading onto it.
  //
  // No member gets stuck:
  //   - the leading crosser has a clear way and every stop ends, so a full
  //     plank always frees up
  //   - the side with the longest-waiting member goes next, and keeps the turn
  //     until that member has set off
  //   - while crossers from its side are out, ready members queue at its edge.
  //     They stand where arrivals would land, so they all set off before the
  //     other side or a commute wave gets a turn
  //   - if neither side has a spot free (a jump back can end like that), idle
  //     members on one side step back out
  //
  // Jumping: when its stop ends, a member jumps with chance JUMP_CHANCE toward
  // the nearer plank end, on a Physics.createJumpArc arc to the ground. Jumping
  // ahead, it lands on the spot it was walking to; jumping back, just in front
  // of those on the side it came from. Otherwise it stays on its way. It also
  // walks on if the landing spot is not clear or someone else is in the air.
  // While anyone is in the air, nobody sets off, queues up or starts a wave.
  // Only a landed member has a height (y), until it steps onto the plank.
  //
  // Hangout: while an idle side member is not ready to cross (restTime > 0 and
  // not queued), it waits HANGOUT_WAIT_* seconds and with chance HANGOUT_CHANCE
  // enters state 'hanging-out' (figure.hangout):
  //   - side hangout: walks within the clear interval between its neighbours on
  //     the same side (nearer the plank or further from it), stays HANGOUT_STAY_*
  //     seconds, then returns to 'idle' at the new spot
  //   - plank-middle gathering (chance HANGOUT_MIDDLE_CHANCE): when the plank is
  //     free of crossers, commuters, walkers and due waves, the front-most member
  //     on a side may walk to a clear spot within HANGOUT_MIDDLE_RANGE of the
  //     plank centre, stay HANGOUT_STAY_* seconds, then walk back to its home
  //     side and return to 'idle'. Left-side gatherers always stay left of
  //     right-side gatherers, occupancy counts against MAX_ON_PLANK, return spots
  //     stay reserved on the home side, and crossings/waves wait until gatherers
  //     return. No passing and MIN_SPACING always hold.
  //
  // Poses: while idle on a side (not ready to cross), a member waits POSE_WAIT_*
  // seconds and with chance POSE_CHANCE enters state 'posing' with figure.pose
  // chosen from Config.CROWD.POSES, held for POSE_DURATION_* seconds before
  // returning to 'idle'. Figures paused in 'on-plank' or staying in 'hanging-out'
  // may also hold figure.pose (without changing state), cleared when the pose
  // ends or when they resume moving.
  //
  // Items: update() takes an optional list of the things lying on the plank, as
  // plain { id, x, radius } in beam units. A figure considers each item once per
  // trip.
  //   - hop: a crosser or commuter reaching an item no larger than
  //     SMALL_OBJECT_MAX_RADIUS hops over it (chance HOP_CHANCE). It walks on at
  //     its own pace while figure.lift (height above the wood) follows an arc
  //     from figure.hop.fromX to figure.hop.toX, both on the plank. A crosser
  //     only hops if nobody ahead is in the way of its landing, and a stop due
  //     before the landing is made there instead
  //   - lean: with an item of LARGE_OBJECT_MIN_RADIUS or more just ahead (chance
  //     LEAN_CHANCE), a figure stopped 'on-plank' or idle on the plank turns to
  //     'posing' with LEAN_POSE, then returns to that state. A crosser that has
  //     yet to make its stop may make it beside the item: it leans, then is
  //     'on-plank' as at any stop. A leaning crosser still counts as on its way.
  //     The lean ends early if the item goes

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var STATES = {
    IDLE: 'idle',
    WALKING: 'walking',
    CROSSING: 'crossing',
    ON_PLANK: 'on-plank',
    HANGING_OUT: 'hanging-out',
    POSING: 'posing',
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
    STATES.CROSSING,
    STATES.ON_PLANK,
    STATES.HANGING_OUT,
    STATES.POSING,
    STATES.STANDING,
    STATES.LEAVING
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

  // How far x lies past one side's plank edge
  function getSideOffset(x, side) {
    return side === SIDES.LEFT ? Config.CROWD.PLANK_LEFT_X - x : x - Config.CROWD.PLANK_RIGHT_X;
  }

  // Beam x of the point that far past one side's plank edge
  function getSideX(side, offset) {
    return side === SIDES.LEFT ? Config.CROWD.PLANK_LEFT_X - offset : Config.CROWD.PLANK_RIGHT_X + offset;
  }

  // Distance from a plank edge to the outermost spot on a side
  function getSideDepth() {
    // Room for everyone: figures cannot pass, so a member far out only reaches
    // the plank once all those in front of it have gone across
    return 2 * Config.CROWD.SIZE_PER_SIDE * Config.CROWD.MIN_SPACING;
  }

  function randomBetween(rng, min, max) {
    return min + rng() * (max - min);
  }

  function randomDirection(rng) {
    return rng() < 0.5 ? -1 : 1;
  }

  function nextWaveInterval(rng) {
    return randomBetween(rng, Config.CROWD.WAVE_INTERVAL_MIN_SEC, Config.CROWD.WAVE_INTERVAL_MAX_SEC);
  }

  function nextCrossWait(rng) {
    return randomBetween(rng, Config.CROWD.CROSS_WAIT_MIN_SEC, Config.CROWD.CROSS_WAIT_MAX_SEC);
  }

  function nextHangoutWait(rng) {
    return randomBetween(rng, Config.CROWD.HANGOUT_WAIT_MIN_SEC, Config.CROWD.HANGOUT_WAIT_MAX_SEC);
  }

  function nextHangoutStay(rng) {
    return randomBetween(rng, Config.CROWD.HANGOUT_STAY_MIN_SEC, Config.CROWD.HANGOUT_STAY_MAX_SEC);
  }

  function nextPoseWait(rng) {
    return randomBetween(rng, Config.CROWD.POSE_WAIT_MIN_SEC, Config.CROWD.POSE_WAIT_MAX_SEC);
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

  function isLeaning(figure) {
    return figure.state === STATES.POSING && Boolean(figure.lean);
  }

  // True from setting off until arrival, including any stop or lean on the plank
  function isInTransit(figure) {
    return (figure.state === STATES.CROSSING || figure.state === STATES.ON_PLANK ||
      isLeaning(figure)) && isFiniteNumber(figure.targetX);
  }

  // Active side-spot hangout (a figure merely spawned as 'hanging-out' is not)
  function isSideHangout(figure) {
    return figure.state === STATES.HANGING_OUT && Boolean(figure.hangout) &&
      figure.hangout.kind === 'side';
  }

  // Active plank-middle hangout: walking in, staying at the middle, or returning
  function isPlankHangout(figure) {
    return figure.state === STATES.HANGING_OUT && Boolean(figure.hangout) &&
      figure.hangout.kind === 'middle';
  }

  function isHangoutStaying(figure) {
    return figure.state === STATES.HANGING_OUT && Boolean(figure.hangout) &&
      figure.hangout.phase === 'staying';
  }

  function clearPose(figure) {
    delete figure.pose;
    delete figure.poseTime;
    delete figure.poseChecked;
  }

  function clearHangout(figure) {
    delete figure.hangout;
    delete figure.targetX;
  }

  // In the middle of a jump (a figure merely spawned as 'jumping' is not)
  function isAirborne(figure) {
    return figure.state === STATES.JUMPING && Boolean(figure.jump);
  }

  // Nearest non-leaving, non-airborne figure ahead of figure in direction, or null
  function findNearestAhead(crowd, figure, direction) {
    var nearest = null;
    var bestDist = Infinity;
    for (var i = 0; i < crowd.figures.length; i++) {
      var other = crowd.figures[i];
      if (other === figure || other.state === STATES.LEAVING || isAirborne(other)) {
        continue;
      }
      var dist = (other.x - figure.x) * direction;
      if (dist > -EPSILON && dist < bestDist) {
        bestDist = dist;
        nearest = other;
      }
    }
    return nearest;
  }

  // Direction of travel for a crossing that starts on that side
  function getCrossDirection(from) {
    return from === SIDES.LEFT ? 1 : -1;
  }

  // Sorts figures so that the one furthest along the direction comes first
  function sortLeaderFirst(figures, direction) {
    return figures.sort(function (a, b) {
      return (b.x - a.x) * direction;
    });
  }

  // x, or the point MIN_SPACING behind the figure ahead if that comes first
  function stopBehind(x, ahead, direction) {
    if (!ahead) {
      return x;
    }
    var behind = ahead.x - direction * Config.CROWD.MIN_SPACING;
    return (behind - x) * direction < 0 ? behind : x;
  }

  // Walk as far toward limit as this step allows, never backwards
  function walkToward(figure, limit, direction, dt) {
    var room = Math.max(0, (limit - figure.x) * direction);
    figure.x += direction * Math.min(figure.speed * figure.speedJitter * dt, room);
    syncSide(figure);
    if (figure.side === SIDES.PLANK) {
      // Back on the wood: drop the ground height left by an earlier jump
      delete figure.y;
      delete figure.rotation;
    }
  }

  // Side members on the plank or committed to it: crossers from setting off until
  // stepping off the far edge, plus plank-middle gatherers until back on their side
  function getOccupancy(crowd) {
    return crowd.figures.filter(function (figure) {
      if (isInTransit(figure) && figure.side !== getSide(figure.targetX)) {
        return true;
      }
      if (isPlankHangout(figure)) {
        return figure.hangout.phase !== 'returning' || figure.side !== figure.hangout.homeSide;
      }
      return false;
    }).length;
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
      pending: [] // Wave members not yet on the beam: { delay, direction }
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

  // Add SIZE_PER_SIDE idle figures to each side, facing the plank. They fill the
  // outermost spots, leaving the ones by the plank free for arrivals.
  function populateSides(crowd) {
    var settings = Config.CROWD;
    var count = settings.SIZE_PER_SIDE;

    for (var i = 1; i <= count; i++) {
      var offset = settings.MIN_SPACING * (count + i);
      spawn(crowd, { x: getSideX(SIDES.LEFT, offset), direction: 1, state: STATES.IDLE });
      spawn(crowd, { x: getSideX(SIDES.RIGHT, offset), direction: -1, state: STATES.IDLE });
    }

    return crowd;
  }

  // Outermost x on a side that is clear of everyone and their paths, or null
  function getClearSideX(crowd, side) {
    var spacing = Config.CROWD.MIN_SPACING;
    // Never the spot nearest the plank: that one is left for arrivals
    for (var i = 2 * Config.CROWD.SIZE_PER_SIDE; i >= 2; i--) {
      var x = getSideX(side, i * spacing);
      if (isLandingClear(crowd, null, x)) {
        return x;
      }
    }
    return null;
  }

  // Bring the crowd back up to 2 * SIZE_PER_SIDE members, for use after a soft
  // reset has taken some away. Each newcomer is idle on the side with fewer
  // figures, or on the other one if that side has no clear spot
  function refillSides(crowd) {
    var total = 2 * Config.CROWD.SIZE_PER_SIDE;

    function countOn(side) {
      return crowd.figures.filter(function (figure) {
        return figure.side === side;
      }).length;
    }

    while (crowd.figures.length < total) {
      var side = countOn(SIDES.LEFT) <= countOn(SIDES.RIGHT) ? SIDES.LEFT : SIDES.RIGHT;
      var x = getClearSideX(crowd, side);
      if (x === null) {
        side = side === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT;
        x = getClearSideX(crowd, side);
      }
      if (x === null) {
        break;
      }
      spawn(crowd, { x: x, direction: getCrossDirection(side), state: STATES.IDLE });
    }

    return crowd;
  }

  function isWalkerOrCommuter(figure) {
    return figure.state === STATES.WALKING || figure.state === STATES.LEAVING;
  }

  // Queue one wave: alternate directions, so it spreads to both ends, each member
  // a little behind the last
  function queueWave(crowd) {
    var settings = Config.CROWD;
    var sizes = settings.WAVE_SIZE_MAX - settings.WAVE_SIZE_MIN + 1;
    var size = settings.WAVE_SIZE_MIN + Math.floor(crowd.rng() * sizes);
    var direction = randomDirection(crowd.rng);
    var delay = 0;
    var room = settings.WAVE_SIZE_MAX - crowd.pending.length -
      crowd.figures.filter(isWalkerOrCommuter).length;

    for (var i = 0; i < Math.min(size, room); i++) {
      crowd.pending.push({ delay: delay, direction: direction });
      direction = -direction;
      delay += randomBetween(crowd.rng, settings.WAVE_STAGGER_MIN_SEC, settings.WAVE_STAGGER_MAX_SEC);
    }
  }

  // Count down the wait of every idle side member
  function updateWaits(crowd, dt) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state === STATES.IDLE && figure.side !== SIDES.PLANK) {
        if (!isFiniteNumber(figure.restTime)) {
          figure.restTime = nextCrossWait(crowd.rng);
        }
        figure.restTime -= dt;
      }
    }
  }

  // Offset of the free spot just in front of everyone on a side or heading to it,
  // or null if there is no room before the plank edge
  function getFreeOffset(crowd, side) {
    var spacing = Config.CROWD.MIN_SPACING;
    // Nearest taken spot, starting one past the outermost
    var taken = getSideDepth() + spacing;

    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (isInTransit(figure)) {
        if (getSide(figure.targetX) === side) {
          taken = Math.min(taken, getSideOffset(figure.targetX, side));
        }
      } else if (isPlankHangout(figure)) {
        if (figure.hangout.phase === 'returning' && isFiniteNumber(figure.targetX) &&
            getSide(figure.targetX) === side) {
          taken = Math.min(taken, getSideOffset(figure.targetX, side));
        }
        if (figure.side === side) {
          taken = Math.min(taken, getSideOffset(figure.x, side));
        }
      } else if (isSideHangout(figure)) {
        if (figure.side === side) {
          taken = Math.min(taken, getSideOffset(figure.x, side));
          if (isFiniteNumber(figure.targetX) && getSide(figure.targetX) === side) {
            taken = Math.min(taken, getSideOffset(figure.targetX, side));
          }
        }
      } else if (figure.state !== STATES.LEAVING && figure.side === side) {
        taken = Math.min(taken, getSideOffset(figure.x, side));
      }
    }

    var offset = taken - spacing;
    return offset >= spacing - EPSILON ? offset : null;
  }

  // True if nobody but commuters stands within MIN_SPACING of x, or will walk
  // that close on the way to its spot
  function isLandingClear(crowd, jumper, x) {
    return crowd.figures.every(function (other) {
      if (other === jumper || other.state === STATES.LEAVING) {
        return true;
      }
      var hasTarget = isInTransit(other) ||
        (other.state === STATES.HANGING_OUT && isFiniteNumber(other.targetX));
      var end = hasTarget ? other.targetX : other.x;
      var gap = Math.max(Math.min(other.x, end) - x, x - Math.max(other.x, end));
      return gap >= Config.CROWD.MIN_SPACING - EPSILON;
    });
  }

  // Send a member off the nearer plank end. thetaRad is the beam tilt, which sets
  // the take-off height. Returns false, changing nothing, if it cannot jump now.
  function startJump(crowd, figure, thetaRad) {
    if (crowd.figures.some(isAirborne)) {
      return false;
    }
    var middle = (Config.CROWD.PLANK_LEFT_X + Config.CROWD.PLANK_RIGHT_X) / 2;
    var side = figure.x < middle ? SIDES.LEFT : SIDES.RIGHT;
    var landX = figure.targetX;
    if (getSide(landX) !== side) {
      var offset = getFreeOffset(crowd, side);
      if (offset === null) {
        return false;
      }
      landX = getSideX(side, offset);
    }
    if (!isLandingClear(crowd, figure, landX)) {
      return false;
    }

    var physics = Mediocrity.Physics;
    var startY = -figure.x * Math.sin(thetaRad);
    figure.jump = {
      arc: physics.createJumpArc(figure.x, startY, landX, Config.PHYSICS.GROUND_Y,
        Config.CROWD.JUMP_UP_SPEED, Config.PHYSICS),
      elapsed: 0
    };
    figure.state = STATES.JUMPING;
    figure.direction = side === SIDES.LEFT ? -1 : 1;
    figure.y = startY;
    figure.rotation = 0; // upright, not tilted with the beam
    delete figure.targetX;
    return true;
  }

  // A commuter that has reached its plank end jumps off and stays where it lands,
  // or turns back
  function endCommutes(crowd, thetaRad) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      var direction = figure.direction;
      var edgeX = direction > 0 ? Config.CROWD.PLANK_RIGHT_X : Config.CROWD.PLANK_LEFT_X;
      if (figure.state !== STATES.LEAVING || (figure.x - edgeX) * direction < 0) {
        continue;
      }
      if (crowd.rng() < Config.CROWD.JUMP_CHANCE && startJump(crowd, figure, thetaRad)) {
        figure.jump.landState = STATES.STANDING;
      } else {
        figure.state = STATES.WALKING;
        figure.direction = -direction;
      }
    }
  }

  // Fly jumpers along their arcs; one that lands stays on that side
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
        // Face the plank and start a new wait
        figure.direction = figure.side === SIDES.LEFT ? 1 : -1;
        figure.state = figure.jump.landState || STATES.IDLE;
        figure.restTime = nextCrossWait(crowd.rng);
        delete figure.jump;
      }
    }
  }

  // Walk crossers toward their spots, none closer than MIN_SPACING to the one
  // ahead, and run the clock for those standing on the plank
  function moveCrossers(crowd, dt, thetaRad) {
    var transit = crowd.figures.filter(isInTransit);
    if (transit.length === 0) {
      return;
    }
    // They all share a direction
    sortLeaderFirst(transit, transit[0].direction);

    for (var i = 0; i < transit.length; i++) {
      var figure = transit[i];
      var direction = figure.direction;

      if (isLeaning(figure)) {
        continue; // updateActivePoses times the lean
      }

      if (figure.state === STATES.ON_PLANK) {
        figure.stayTime -= dt;
        if (figure.stayTime > 0) {
          continue;
        }
        delete figure.stayTime;
        if (crowd.rng() < Config.CROWD.JUMP_CHANCE && startJump(crowd, figure, thetaRad)) {
          continue;
        }
        figure.state = STATES.CROSSING;
      }

      var stopping = isFiniteNumber(figure.stopX);
      var goal = stopping ? figure.stopX : figure.targetX;
      walkToward(figure, stopBehind(goal, transit[i - 1], direction), direction, dt);

      if ((goal - figure.x) * direction > EPSILON) {
        continue;
      }
      figure.x = goal;
      if (stopping) {
        figure.state = STATES.ON_PLANK;
        figure.stayTime = randomBetween(crowd.rng,
          Config.CROWD.PLANK_STAY_MIN_SEC, Config.CROWD.PLANK_STAY_MAX_SEC);
        delete figure.stopX;
      } else {
        // Arrived: settle facing the plank and start a new wait
        figure.direction = -direction;
        figure.state = STATES.IDLE;
        figure.restTime = nextCrossWait(crowd.rng);
        delete figure.targetX;
      }
      syncSide(figure);
    }
  }

  // Which side crosses next: one with a queue at its edge, otherwise the one with
  // the longest-waiting member. Returns { side, restTime, queued } or null.
  function getTurn(crowd) {
    var turn = null;
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.IDLE || figure.side === SIDES.PLANK || !(figure.restTime <= 0)) {
        continue;
      }
      var queued = figure.queued === true;
      if (!turn || (queued && !turn.queued) ||
          (queued === turn.queued && figure.restTime < turn.restTime)) {
        turn = { side: figure.side, restTime: figure.restTime, queued: queued };
      }
    }
    return turn;
  }

  // While crossers from the side with the turn are out, its ready members walk up
  // and queue just short of the edge. Not otherwise: arrivals need that room.
  function moveQueue(crowd, dt, turn) {
    var transit = crowd.figures.filter(isInTransit);
    // Not during a jump either: the queue could walk into the landing spot
    if (!turn || transit.length === 0 || crowd.figures.some(isAirborne)) {
      return;
    }
    var direction = getCrossDirection(turn.side);
    var sameWay = transit.every(function (figure) {
      return figure.direction === direction;
    });
    if (!sameWay) {
      return;
    }

    var line = sortLeaderFirst(crowd.figures.filter(function (figure) {
      return isInTransit(figure) || (figure.side === turn.side && figure.state !== STATES.LEAVING);
    }), direction);
    var headX = getSideX(turn.side, Config.CROWD.MIN_SPACING);

    for (var i = 0; i < line.length; i++) {
      var figure = line[i];
      if (figure.state !== STATES.IDLE || !(figure.restTime <= 0)) {
        continue;
      }
      var limit = stopBehind(headX, line[i - 1], direction);
      if ((limit - figure.x) * direction > EPSILON) {
        figure.queued = true;
        figure.direction = direction;
        walkToward(figure, limit, direction, dt);
      }
    }
  }

  // With the spot nearest the plank taken on both sides, nobody can cross. The
  // side due to receive then walks its idle members back to its outermost spots,
  // until there is room.
  function makeRoom(crowd, dt, turn) {
    if (!turn || crowd.figures.some(isInTransit) || crowd.figures.some(isAirborne) ||
        getFreeOffset(crowd, SIDES.LEFT) !== null || getFreeOffset(crowd, SIDES.RIGHT) !== null) {
      return;
    }
    var side = turn.side === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT;
    var away = -getCrossDirection(side);
    var line = sortLeaderFirst(crowd.figures.filter(function (figure) {
      return figure.side === side && figure.state === STATES.IDLE;
    }), away);

    for (var i = 0; i < line.length; i++) {
      var spotX = getSideX(side, getSideDepth() - i * Config.CROWD.MIN_SPACING);
      walkToward(line[i], stopBehind(spotX, line[i - 1], away), away, dt);
    }
  }

  // The crossing one side could make: its member nearest the plank, if idle and
  // done waiting, to the next spot across. Returns null if that member is not
  // ready; fits is false if there is no free spot.
  function findCrossing(crowd, from) {
    var to = from === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT;
    var front = null;
    var frontOffset = Infinity;

    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (!isInTransit(figure) && figure.state !== STATES.LEAVING &&
          figure.side === from && getSideOffset(figure.x, from) < frontOffset) {
        front = figure;
        frontOffset = getSideOffset(figure.x, from);
      }
    }

    if (!front || front.state !== STATES.IDLE || !(front.restTime <= 0)) {
      return null;
    }
    var offset = getFreeOffset(crowd, to);
    return {
      figure: front,
      direction: getCrossDirection(from),
      targetX: offset === null ? null : getSideX(to, offset),
      fits: offset !== null
    };
  }

  // The next crossing, or null. There is none while a figure that will not clear
  // the plank by itself is in the way, or while the side with the turn waits for
  // its front member to be ready.
  function getNextCrossing(crowd, turn) {
    var blocked = crowd.figures.some(function (figure) {
      return figure.state === STATES.WALKING || (figure.side === SIDES.PLANK &&
        !isInTransit(figure) && figure.state !== STATES.LEAVING);
    });
    if (!turn || blocked || crowd.figures.some(isAirborne) || crowd.figures.some(isPlankHangout)) {
      return null;
    }

    var next = findCrossing(crowd, turn.side);
    if (next && !next.fits) {
      // No spot across, so let the other side make room
      next = findCrossing(crowd, turn.side === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT);
    }
    return next && next.fits ? next : null;
  }

  // A wave goes first if it has been due longer than the next crosser has been
  // ready, unless that crosser has already queued at the edge
  function isWaveFirst(crowd, next) {
    return !next || (!next.figure.queued && crowd.timeToNextWave <= next.figure.restTime);
  }

  // Send the next crossing off, unless it has to wait for the plank
  function startCrossing(crowd, next) {
    var settings = Config.CROWD;
    if (!next || isWaveFirst(crowd, next) || crowd.pending.length > 0 ||
        getOccupancy(crowd) >= settings.MAX_ON_PLANK) {
      return;
    }

    var clear = crowd.figures.every(function (other) {
      if (isInTransit(other)) {
        // Same way, and already far enough ahead
        return other.direction === next.direction &&
          (other.x - next.figure.x) * next.direction >= settings.MIN_SPACING - EPSILON;
      }
      return other.state !== STATES.LEAVING;
    });
    if (!clear) {
      return;
    }

    var figure = next.figure;
    figure.state = STATES.CROSSING;
    figure.direction = next.direction;
    figure.targetX = next.targetX;
    delete figure.queued;
    delete figure.metObjects; // A new trip: every item is new again
    if (crowd.rng() < settings.PLANK_STOP_CHANCE) {
      figure.stopX = randomBetween(crowd.rng,
        settings.PLANK_LEFT_X + settings.MIN_SPACING, settings.PLANK_RIGHT_X - settings.MIN_SPACING);
    }
  }

  // Run the wave timer and put any members now due at the beam centre. A due
  // wave is held while any side member is on its way across (stops included),
  // gathering at the plank middle or in the air, or while the next crossing goes first.
  function updateWaves(crowd, dt, nextCrossing) {
    var pending = crowd.pending;
    var i;

    for (i = 0; i < pending.length; i++) {
      pending[i].delay -= dt;
    }

    // At most one new wave per step, so a long dt cannot pile waves up
    crowd.timeToNextWave -= dt;
    if (crowd.timeToNextWave <= 0 && !crowd.figures.some(isInTransit) &&
        !crowd.figures.some(isAirborne) && !crowd.figures.some(isPlankHangout) &&
        isWaveFirst(crowd, nextCrossing)) {
      queueWave(crowd);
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

  // Advance side and plank-middle hangouts: count down stays, walk toward
  // hangout spots without passing or overlapping, and return gatherers home
  function moveHangouts(crowd, dt) {
    var i;
    var figure;

    // 1. Tick staying timers before newly arriving walkers settle
    for (i = 0; i < crowd.figures.length; i++) {
      figure = crowd.figures[i];
      if (!isHangoutStaying(figure)) {
        continue;
      }
      figure.hangout.stayTime -= dt;
      if (figure.hangout.kind === 'side' && figure.hangout.stayTime <= 0) {
        figure.state = STATES.IDLE;
        clearHangout(figure);
        clearPose(figure);
        figure.hangoutWait = nextHangoutWait(crowd.rng);
      }
    }

    // 2. Walk side hangouts, leader-first per direction
    var dirs = [1, -1];
    for (var d = 0; d < dirs.length; d++) {
      var dir = dirs[d];
      var walkers = sortLeaderFirst(crowd.figures.filter(function (f) {
        return isSideHangout(f) && f.hangout.phase === 'walking' &&
          f.direction === dir && isFiniteNumber(f.targetX);
      }), dir);

      for (i = 0; i < walkers.length; i++) {
        figure = walkers[i];
        var limit = stopBehind(figure.targetX, findNearestAhead(crowd, figure, dir), dir);
        walkToward(figure, limit, dir, dt);
        if ((figure.targetX - figure.x) * dir <= EPSILON) {
          figure.x = figure.targetX;
          delete figure.targetX;
          figure.direction = getCrossDirection(figure.hangout.homeSide);
          figure.hangout.phase = 'staying';
          syncSide(figure);
        } else if ((limit - figure.x) * dir <= EPSILON) {
          // Blocked by a neighbour before reaching targetX: settle here
          delete figure.targetX;
          figure.direction = getCrossDirection(figure.hangout.homeSide);
          figure.hangout.phase = 'staying';
          syncSide(figure);
        }
      }
    }

    // 3. Walk plank-middle gatherers inward, then return finished ones home in
    // closest-to-homeSide order so returners never pass each other
    var sides = [SIDES.LEFT, SIDES.RIGHT];
    for (var s = 0; s < sides.length; s++) {
      var homeSide = sides[s];
      var inward = getCrossDirection(homeSide);
      var returnDir = -inward;

      var incoming = sortLeaderFirst(crowd.figures.filter(function (f) {
        return isPlankHangout(f) && f.hangout.homeSide === homeSide &&
          f.hangout.phase === 'walking' && isFiniteNumber(f.targetX);
      }), inward);

      for (i = 0; i < incoming.length; i++) {
        figure = incoming[i];
        var inLimit = stopBehind(figure.targetX, findNearestAhead(crowd, figure, inward), inward);
        walkToward(figure, inLimit, inward, dt);
        if ((figure.targetX - figure.x) * inward <= EPSILON) {
          figure.x = figure.targetX;
          delete figure.targetX;
          figure.hangout.phase = 'staying';
          syncSide(figure);
        }
      }

      var group = sortLeaderFirst(crowd.figures.filter(function (f) {
        return isPlankHangout(f) && f.hangout.homeSide === homeSide;
      }), returnDir);

      var canReturn = true;
      for (i = 0; i < group.length; i++) {
        figure = group[i];
        if (figure.hangout.phase === 'staying') {
          if (canReturn && figure.hangout.stayTime <= 0) {
            var offset = getFreeOffset(crowd, homeSide);
            if (offset !== null) {
              figure.targetX = getSideX(homeSide, offset);
              figure.direction = returnDir;
              figure.hangout.phase = 'returning';
              clearPose(figure);
            } else {
              canReturn = false;
            }
          } else {
            canReturn = false;
          }
        } else if (figure.hangout.phase === 'walking') {
          canReturn = false;
        }

        if (figure.hangout.phase === 'returning' && isFiniteNumber(figure.targetX)) {
          var outLimit = stopBehind(figure.targetX, findNearestAhead(crowd, figure, returnDir), returnDir);
          walkToward(figure, outLimit, returnDir, dt);
          if ((figure.targetX - figure.x) * returnDir <= EPSILON) {
            figure.x = figure.targetX;
            clearHangout(figure);
            clearPose(figure);
            figure.direction = inward;
            figure.state = STATES.IDLE;
            figure.hangoutWait = nextHangoutWait(crowd.rng);
            syncSide(figure);
          }
        }
      }
    }
  }

  // True when both front spots are blocked and makeRoom needs the receiving side
  // to step back
  function needsRoomForTurn(crowd, turn) {
    return Boolean(turn && !crowd.figures.some(isInTransit) && !crowd.figures.some(isAirborne) &&
      !crowd.figures.some(isPlankHangout) &&
      getFreeOffset(crowd, SIDES.LEFT) === null && getFreeOffset(crowd, SIDES.RIGHT) === null);
  }

  // End poses and side hangouts on the receiving side before makeRoom runs so
  // every member there steps back together without passing
  function clearRoomForTurn(crowd, turn) {
    if (!needsRoomForTurn(crowd, turn)) {
      return;
    }
    var side = turn.side === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT;
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.side === side && (figure.state === STATES.POSING || isSideHangout(figure))) {
        figure.state = STATES.IDLE;
        clearPose(figure);
        clearHangout(figure);
        figure.direction = getCrossDirection(side);
        figure.hangoutWait = nextHangoutWait(crowd.rng);
        figure.poseWait = nextPoseWait(crowd.rng);
      }
    }
  }

  // True if figure is the non-leaving, non-airborne member nearest the plank on side
  function isFrontOnSide(crowd, figure, side) {
    var myOffset = getSideOffset(figure.x, side);
    for (var i = 0; i < crowd.figures.length; i++) {
      var other = crowd.figures[i];
      if (other === figure || other.state === STATES.LEAVING || isAirborne(other) || other.side !== side) {
        continue;
      }
      if (getSideOffset(other.x, side) < myOffset - EPSILON) {
        return false;
      }
    }
    return true;
  }

  // Whether figure on side may walk onto the plank to gather at the middle
  function canStartMiddleHangout(crowd, figure, side, turn, nextCrossing) {
    if (nextCrossing || needsRoomForTurn(crowd, turn) ||
        crowd.timeToNextWave <= 0 || crowd.pending.length > 0 ||
        getOccupancy(crowd) >= Config.CROWD.MAX_ON_PLANK ||
        crowd.figures.some(isInTransit) || crowd.figures.some(isAirborne) ||
        crowd.figures.some(isWalkerOrCommuter)) {
      return false;
    }
    var blocked = crowd.figures.some(function (other) {
      return (other.side === SIDES.PLANK && !isPlankHangout(other)) ||
        (isPlankHangout(other) && other.hangout.homeSide === side && other.hangout.phase === 'returning');
    });
    return !blocked && isFrontOnSide(crowd, figure, side);
  }

  // Pick a clear x near the plank middle for figure entering from side, keeping
  // MIN_SPACING and left-home gatherers strictly left of right-home gatherers
  function pickMiddleSpot(crowd, figure, side) {
    var settings = Config.CROWD;
    var spacing = settings.MIN_SPACING;
    var middle = (settings.PLANK_LEFT_X + settings.PLANK_RIGHT_X) / 2;
    var maxHalf = (settings.PLANK_RIGHT_X - settings.PLANK_LEFT_X) / 2 - spacing;
    var halfWidth = Math.max(0, Math.min(settings.HANGOUT_MIDDLE_RANGE, maxHalf));
    var minX = middle - halfWidth;
    var maxX = middle + halfWidth;
    var inward = getCrossDirection(side);
    var gatherers = crowd.figures.filter(isPlankHangout);

    for (var i = 0; i < gatherers.length; i++) {
      var other = gatherers[i];
      var otherSpot = isFiniteNumber(other.targetX) ? other.targetX : other.x;
      if (other.hangout.homeSide === side) {
        if ((other.x - figure.x) * inward < spacing - EPSILON) {
          return null;
        }
        if (side === SIDES.LEFT) {
          maxX = Math.min(maxX, otherSpot - spacing);
        } else {
          minX = Math.max(minX, otherSpot + spacing);
        }
      } else if (side === SIDES.LEFT) {
        var otherLeft = isFiniteNumber(other.targetX) ? Math.min(other.x, other.targetX) : other.x;
        maxX = Math.min(maxX, otherLeft - spacing);
      } else {
        var otherRight = isFiniteNumber(other.targetX) ? Math.max(other.x, other.targetX) : other.x;
        minX = Math.max(minX, otherRight + spacing);
      }
    }

    if (minX > maxX + EPSILON) {
      return null;
    }
    if (gatherers.length === 0) {
      return randomBetween(crowd.rng, middle - halfWidth * 0.5, middle + halfWidth * 0.5);
    }
    if (side === SIDES.LEFT) {
      return randomBetween(crowd.rng, Math.max(minX, maxX - spacing * 2), maxX);
    }
    return randomBetween(crowd.rng, minX, Math.min(maxX, minX + spacing * 2));
  }

  // Pick a clear spot on side (nearer the plank or further from it) without
  // passing or overlapping neighbours, reserving room for returning gatherers
  function pickSideSpot(crowd, figure, side) {
    var spacing = Config.CROWD.MIN_SPACING;
    if (crowd.figures.some(isAirborne)) {
      return null;
    }

    var outCount = 0;
    for (var i = 0; i < crowd.figures.length; i++) {
      var other = crowd.figures[i];
      if (isInTransit(other) && getSide(other.targetX) === side) {
        return null;
      }
      if (isPlankHangout(other) && other.hangout.homeSide === side) {
        if (other.hangout.phase === 'returning') {
          return null;
        }
        outCount++;
      }
    }

    var myOffset = getSideOffset(figure.x, side);
    // Keep at least the front-most arrival spot (1 * spacing) free on the side
    var low = Math.max((outCount + 1) * spacing, 2 * spacing);
    var high = getSideDepth();

    for (var j = 0; j < crowd.figures.length; j++) {
      var peer = crowd.figures[j];
      if (peer === figure || peer.state === STATES.LEAVING || isAirborne(peer)) {
        continue;
      }
      var hasPeerOnSide = peer.side === side;
      var hasTargetOnSide = isFiniteNumber(peer.targetX) && getSide(peer.targetX) === side;
      if (!hasPeerOnSide && !hasTargetOnSide) {
        continue;
      }

      var curOff = hasPeerOnSide ? getSideOffset(peer.x, side) : getSideOffset(peer.targetX, side);
      var tgtOff = hasTargetOnSide ? getSideOffset(peer.targetX, side) : curOff;
      var peerMin = Math.min(curOff, tgtOff);
      var peerMax = Math.max(curOff, tgtOff);

      if (peerMax <= myOffset + EPSILON) {
        low = Math.max(low, peerMax + spacing);
      } else if (peerMin >= myOffset - EPSILON) {
        high = Math.min(high, peerMin - spacing);
      } else {
        return null;
      }
    }

    if (high - low <= EPSILON) {
      return null;
    }
    var targetOffset = randomBetween(crowd.rng, low, high);
    if (Math.abs(targetOffset - myOffset) <= EPSILON) {
      return null;
    }
    return getSideX(side, targetOffset);
  }

  // Decide whether idle side members start a side or plank-middle hangout
  function startHangouts(crowd, dt, turn, nextCrossing) {
    var settings = Config.CROWD;
    var makingRoomSide = needsRoomForTurn(crowd, turn)
      ? (turn.side === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT)
      : null;

    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state !== STATES.IDLE || figure.side === SIDES.PLANK) {
        continue;
      }
      if (!isFiniteNumber(figure.hangoutWait)) {
        figure.hangoutWait = nextHangoutWait(crowd.rng);
      }
      if (!(figure.restTime > 0) || figure.queued || figure.side === makingRoomSide) {
        continue;
      }
      figure.hangoutWait -= dt;
      if (figure.hangoutWait > 0) {
        continue;
      }
      figure.hangoutWait = nextHangoutWait(crowd.rng);
      if (crowd.rng() >= settings.HANGOUT_CHANCE) {
        continue;
      }

      var side = figure.side;
      var middleX = null;
      if (crowd.rng() < settings.HANGOUT_MIDDLE_CHANCE &&
          canStartMiddleHangout(crowd, figure, side, turn, nextCrossing)) {
        middleX = pickMiddleSpot(crowd, figure, side);
      }

      if (middleX !== null) {
        figure.state = STATES.HANGING_OUT;
        figure.direction = getCrossDirection(side);
        figure.targetX = middleX;
        figure.hangout = {
          kind: 'middle',
          homeSide: side,
          phase: 'walking',
          stayTime: nextHangoutStay(crowd.rng)
        };
        delete figure.hangoutWait;
        continue;
      }

      var sideX = pickSideSpot(crowd, figure, side);
      if (sideX !== null) {
        figure.state = STATES.HANGING_OUT;
        figure.direction = sideX > figure.x ? 1 : -1;
        figure.targetX = sideX;
        figure.hangout = {
          kind: 'side',
          homeSide: side,
          phase: 'walking',
          stayTime: nextHangoutStay(crowd.rng)
        };
        delete figure.hangoutWait;
      }
    }
  }

  // Count down a lean; when its time is up or the item has gone, go back to the
  // state it started from
  function updateLean(crowd, figure, dt, objects) {
    figure.poseTime -= dt;
    var itemThere = objects.some(function (item) {
      return item.id === figure.lean.objectId;
    });
    if (figure.poseTime > 0 && itemThere) {
      return;
    }
    figure.state = figure.lean.returnTo;
    delete figure.lean;
    clearPose(figure);
    if (figure.state === STATES.ON_PLANK) {
      figure.poseChecked = true; // No second pose straight after the lean
    }
  }

  // Count down active poses and clean up stale pose/idle waits on moving figures
  function updateActivePoses(crowd, dt, objects) {
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (isLeaning(figure)) {
        updateLean(crowd, figure, dt, objects);
      } else if (figure.state === STATES.POSING) {
        if (!figure.pose) {
          figure.pose = randomPose(crowd.rng);
        }
        if (!isFiniteNumber(figure.poseTime)) {
          figure.poseTime = nextPoseDuration(crowd.rng);
        }
        figure.poseTime -= dt;
        if (!figure.pose || figure.poseTime <= 0) {
          figure.state = STATES.IDLE;
          clearPose(figure);
          figure.poseWait = nextPoseWait(crowd.rng);
        }
      } else if (figure.state === STATES.ON_PLANK || isHangoutStaying(figure)) {
        if (figure.pose) {
          figure.poseTime -= dt;
          if (figure.poseTime <= 0) {
            delete figure.pose;
            delete figure.poseTime;
          }
        }
      } else {
        if (figure.pose || isFiniteNumber(figure.poseTime) || figure.poseChecked) {
          clearPose(figure);
        }
        if (figure.state !== STATES.IDLE) {
          delete figure.poseWait;
          delete figure.hangoutWait;
        }
      }
    }
  }

  // Start new poses for idle side members (state 'posing') and for figures
  // pausing on the plank or staying in a hangout (figure.pose field)
  function startPoses(crowd, dt, turn) {
    var settings = Config.CROWD;
    var makingRoomSide = needsRoomForTurn(crowd, turn)
      ? (turn.side === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT)
      : null;

    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state === STATES.IDLE && figure.side !== SIDES.PLANK) {
        if (!isFiniteNumber(figure.poseWait)) {
          figure.poseWait = nextPoseWait(crowd.rng);
        }
        if (!(figure.restTime > 0) || figure.queued || figure.side === makingRoomSide) {
          continue;
        }
        figure.poseWait -= dt;
        if (figure.poseWait > 0) {
          continue;
        }
        if (crowd.rng() < settings.POSE_CHANCE) {
          var pose = randomPose(crowd.rng);
          if (pose) {
            figure.state = STATES.POSING;
            figure.pose = pose;
            figure.poseTime = nextPoseDuration(crowd.rng);
            delete figure.poseWait;
            continue;
          }
        }
        figure.poseWait = nextPoseWait(crowd.rng);
      } else if ((figure.state === STATES.ON_PLANK || isHangoutStaying(figure)) &&
          !figure.pose && !figure.poseChecked) {
        figure.poseChecked = true;
        if (crowd.rng() < settings.POSE_CHANCE) {
          var stopPose = randomPose(crowd.rng);
          if (stopPose) {
            figure.pose = stopPose;
            figure.poseTime = nextPoseDuration(crowd.rng);
          }
        }
      }
    }
  }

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

  // Set figure.lift from how far along its hop a figure has walked
  function followHop(figure) {
    var hop = figure.hop;
    var progress = (figure.x - hop.fromX) / (hop.toX - hop.fromX);
    var moving = figure.state === STATES.CROSSING || figure.state === STATES.LEAVING;
    if (!moving || !(progress < 1 - EPSILON)) {
      endHop(figure);
      return;
    }
    var u = Math.max(0, progress);
    figure.lift = Config.CROWD.HOP_HEIGHT * 4 * u * (1 - u);
  }

  // A crosser must be able to walk the whole hop, or it would hang in mid-air
  // behind the one ahead (who only ever moves further away)
  function isHopClear(crowd, figure, toX) {
    if (figure.state === STATES.LEAVING) {
      return true; // Commuters walk through others
    }
    return crowd.figures.every(function (other) {
      if (other === figure || !isInTransit(other) ||
          (other.x - figure.x) * figure.direction <= 0) {
        return true;
      }
      return (other.x - toX) * figure.direction >= Config.CROWD.MIN_SPACING - EPSILON;
    });
  }

  // Take off if a small item is just ahead and the landing is on the plank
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
      if (distance <= 0 || distance > reach || getSide(toX) !== SIDES.PLANK ||
          !isHopClear(crowd, figure, toX) || !meetObject(figure, item) ||
          crowd.rng() >= settings.HOP_CHANCE) {
        continue;
      }
      figure.hop = { fromX: figure.x, toX: toX };
      figure.lift = 0;
      // A stop due on the way over is made on landing
      if (isFiniteNumber(figure.stopX) && (toX - figure.stopX) * direction > 0) {
        figure.stopX = toX;
      }
      return;
    }
  }

  // Lean on a large item just ahead, if this figure is stopped there or still
  // has a stop to make
  function startLean(crowd, figure, objects) {
    var settings = Config.CROWD;
    var stopped = figure.state === STATES.ON_PLANK || figure.state === STATES.IDLE;
    var stopDue = figure.state === STATES.CROSSING && isInTransit(figure) &&
      isFiniteNumber(figure.stopX) &&
      // Only where a stop could be: clear of both plank ends
      figure.x >= settings.PLANK_LEFT_X + settings.MIN_SPACING &&
      figure.x <= settings.PLANK_RIGHT_X - settings.MIN_SPACING;
    if (!stopped && !stopDue) {
      return;
    }

    for (var i = 0; i < objects.length; i++) {
      var item = objects[i];
      if (item.radius < settings.LARGE_OBJECT_MIN_RADIUS) {
        continue;
      }
      // From the figure to the item's near edge
      var gap = (item.x - figure.x) * figure.direction - item.radius;
      if (gap < -EPSILON || gap > settings.LEAN_REACH + EPSILON || !meetObject(figure, item) ||
          crowd.rng() >= settings.LEAN_CHANCE) {
        continue;
      }
      if (stopDue) {
        delete figure.stopX;
        figure.stayTime = randomBetween(crowd.rng,
          settings.PLANK_STAY_MIN_SEC, settings.PLANK_STAY_MAX_SEC);
      }
      clearPose(figure);
      figure.lean = {
        objectId: item.id,
        returnTo: figure.state === STATES.IDLE ? STATES.IDLE : STATES.ON_PLANK
      };
      figure.state = STATES.POSING;
      figure.pose = settings.LEAN_POSE;
      figure.poseTime = randomBetween(crowd.rng,
        settings.LEAN_DURATION_MIN_SEC, settings.LEAN_DURATION_MAX_SEC);
      return;
    }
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
      if (figure.state === STATES.LEAVING || (figure.state === STATES.CROSSING && isInTransit(figure))) {
        startHop(crowd, figure, objects);
      }
      if (!figure.hop && figure.state !== STATES.LEAVING) {
        startLean(crowd, figure, objects);
      }
    }
  }

  // thetaRad (optional): beam tilt, used for the take-off height of a jump
  // objects (optional): items lying on the plank, each { id, x, radius }
  function update(crowd, dt, thetaRad, objects) {
    if (!isFiniteNumber(dt) || dt <= 0) {
      return crowd;
    }
    var theta = isFiniteNumber(thetaRad) ? thetaRad : 0;
    var items = objects || [];

    var minX = Config.CROWD.PLANK_LEFT_X;
    var maxX = Config.CROWD.PLANK_RIGHT_X;
    var figures = crowd.figures;

    for (var i = 0; i < figures.length; i++) {
      var figure = figures[i];
      if (!isWalkerOrCommuter(figure)) {
        continue;
      }

      figure.x += figure.direction * figure.speed * figure.speedJitter * dt;

      if (figure.state === STATES.LEAVING) {
        // Never past the end it is heading for; endCommutes decides what is next
        figure.x = figure.direction > 0 ? Math.min(figure.x, maxX) : Math.max(figure.x, minX);
      } else {
        // Reflect the overshoot. Checking direction lets a figure that starts
        // past an end walk onto the beam.
        while ((figure.direction > 0 && figure.x > maxX) || (figure.direction < 0 && figure.x < minX)) {
          figure.x = 2 * (figure.direction > 0 ? maxX : minX) - figure.x;
          figure.direction = -figure.direction;
        }
      }

      syncSide(figure);
    }

    var hadAirborne = crowd.figures.some(isAirborne);
    updateWaits(crowd, dt);
    // Before moveCrossers, so a jump that starts now begins at its take-off point
    moveJumpers(crowd, dt);
    endCommutes(crowd, theta);
    moveCrossers(crowd, dt, theta);
    moveHangouts(crowd, dt);
    updateActivePoses(crowd, dt, items);
    // After movement, so hops and leans start from where figures now are
    interactWithObjects(crowd, items);
    var turn = getTurn(crowd);
    moveQueue(crowd, dt, turn);
    if (!hadAirborne) {
      clearRoomForTurn(crowd, turn);
      makeRoom(crowd, dt, turn);
    }
    var nextCrossing = getNextCrossing(crowd, turn);

    // After movement, so new arrivals start at the centre
    updateWaves(crowd, dt, nextCrossing);
    startCrossing(crowd, nextCrossing);
    startPoses(crowd, dt, turn);
    startHangouts(crowd, dt, turn, nextCrossing);

    return crowd;
  }

  // Only figures that are on the beam and in a weighted state carry weight
  function isOnBeam(figure) {
    return !figure.offBeam && WEIGHTED_STATES.indexOf(figure.state) !== -1;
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
    refillSides: refillSides,
    getSide: getSide,
    getOccupancy: getOccupancy,
    update: update,
    moveJumpers: moveJumpers, // For jumps under way while update() is held
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
