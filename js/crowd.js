(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js, then physics.js, to be loaded first.
  //
  // Every figure has a side ('left' of the plank, 'right' of it, or on the
  // 'plank'), kept in step with its x. offBeam is true for left and right.
  //
  // Movement depends on state:
  //   walking  - moves, turns around at either plank end
  //   leaving  - walks to a plank end, then jumps off (chance JUMP_CHANCE) and
  //              stands on the ground there, or turns back as 'walking'
  //   idle     - waits on a side, then crosses (see below)
  //   crossing - walks to its spot on the other side, then is idle again
  //   on-plank - stands where it stopped while crossing, then walks on or jumps
  //   jumping  - flies off the plank, then is idle on the side it landed on
  //   standing - update() does not move them
  // A figure on the plank weighs on the beam unless it is jumping. Figures in
  // any unlisted state (physics.js sets 'sliding' during a soft reset) are left
  // alone and not counted in the mass readouts.
  //
  // Commute waves: update() runs a timer that sends a small group of 'leaving'
  // figures from the beam centre, entering one after another and heading to
  // alternate ends. update() removes nobody, so a wave only fills the plank up to
  // WAVE_SIZE_MAX walkers and commuters.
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

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var STATES = {
    IDLE: 'idle',
    WALKING: 'walking',
    CROSSING: 'crossing',
    ON_PLANK: 'on-plank',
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

  // True from setting off until arrival, including any stop on the plank
  function isInTransit(figure) {
    return (figure.state === STATES.CROSSING || figure.state === STATES.ON_PLANK) &&
      isFiniteNumber(figure.targetX);
  }

  // In the middle of a jump (a figure merely spawned as 'jumping' is not)
  function isAirborne(figure) {
    return figure.state === STATES.JUMPING && Boolean(figure.jump);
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

  // Side members on the plank or committed to it: set off, not yet off the far edge
  function getOccupancy(crowd) {
    return crowd.figures.filter(function (figure) {
      return isInTransit(figure) && figure.side !== getSide(figure.targetX);
    }).length;
  }

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  function createCrowd(options) {
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    return {
      rng: rng,
      nextId: 1,
      figures: [], // Mutated in place, so the array can be shared
      timeToNextWave: nextWaveInterval(rng),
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
      var end = isInTransit(other) ? other.targetX : other.x;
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
    if (!turn || blocked || crowd.figures.some(isAirborne)) {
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
    if (crowd.rng() < settings.PLANK_STOP_CHANCE) {
      figure.stopX = randomBetween(crowd.rng,
        settings.PLANK_LEFT_X + settings.MIN_SPACING, settings.PLANK_RIGHT_X - settings.MIN_SPACING);
    }
  }

  // Run the wave timer and put any members now due at the beam centre. A due
  // wave is held while any side member is on its way across (stops included) or
  // in the air, or while the next crossing goes first.
  function updateWaves(crowd, dt, nextCrossing) {
    var pending = crowd.pending;
    var i;

    for (i = 0; i < pending.length; i++) {
      pending[i].delay -= dt;
    }

    // At most one new wave per step, so a long dt cannot pile waves up
    crowd.timeToNextWave -= dt;
    if (crowd.timeToNextWave <= 0 && !crowd.figures.some(isInTransit) &&
        !crowd.figures.some(isAirborne) && isWaveFirst(crowd, nextCrossing)) {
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

  // thetaRad (optional): beam tilt, used for the take-off height of a jump
  function update(crowd, dt, thetaRad) {
    if (!isFiniteNumber(dt) || dt <= 0) {
      return crowd;
    }
    var theta = isFiniteNumber(thetaRad) ? thetaRad : 0;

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

    updateWaits(crowd, dt);
    // Before moveCrossers, so a jump that starts now begins at its take-off point
    moveJumpers(crowd, dt);
    endCommutes(crowd, theta);
    moveCrossers(crowd, dt, theta);
    var turn = getTurn(crowd);
    moveQueue(crowd, dt, turn);
    makeRoom(crowd, dt, turn);
    var nextCrossing = getNextCrossing(crowd, turn);

    // After movement, so new arrivals start at the centre
    updateWaves(crowd, dt, nextCrossing);
    startCrossing(crowd, nextCrossing);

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
    getSide: getSide,
    getOccupancy: getOccupancy,
    update: update,
    moveJumpers: moveJumpers, // For jumps under way while update() is held
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
