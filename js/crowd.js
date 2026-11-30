(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js to be loaded first.
  //
  // Every figure has a side ('left' of the plank, 'right' of it, or on the
  // 'plank'), kept in step with its x. offBeam is true for left and right.
  //
  // Movement depends on state:
  //   walking  - moves, turns around at either plank end
  //   leaving  - walks past the end, removed once beyond DESPAWN_MARGIN
  //   idle     - waits on a side, then crosses (see below)
  //   crossing - walks to its spot on the other side, then is idle again
  //   standing, on-plank, jumping - update() does not move them
  // A figure on the plank weighs on the beam unless it is jumping. Figures in
  // any unlisted state (physics.js sets 'sliding' during a soft reset) are left
  // alone and not counted in the mass readouts.
  //
  // Commute waves: update() runs a timer that sends a small group of 'leaving'
  // figures from the beam centre toward one end, entering one after another.
  //
  // Crossings: an idle side member waits a random time. Figures cannot pass each
  // other, so to keep them MIN_SPACING apart:
  //   - only the member nearest the plank on its side may set off
  //   - it takes the spot just in front of those already on the other side
  //   - all crossers head the same way, and a faster one queues behind a slower
  //   - crossings and commute waves take turns; whichever has waited longer
  //     goes next
  // Nobody sets off while a 'walking' figure exists or anyone other than a
  // crosser or commuter is on the plank.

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

  // Queue one wave: a shared direction, each member a little behind the last
  function queueWave(crowd) {
    var settings = Config.CROWD;
    var sizes = settings.WAVE_SIZE_MAX - settings.WAVE_SIZE_MIN + 1;
    var size = settings.WAVE_SIZE_MIN + Math.floor(crowd.rng() * sizes);
    var direction = randomDirection(crowd.rng);
    var delay = 0;

    for (var i = 0; i < size; i++) {
      crowd.pending.push({ delay: delay, direction: direction });
      delay += randomBetween(crowd.rng, settings.WAVE_STAGGER_MIN_SEC, settings.WAVE_STAGGER_MAX_SEC);
    }
  }

  function hasState(crowd, state) {
    return crowd.figures.some(function (figure) {
      return figure.state === state;
    });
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

  // Walk crossers toward their spots, none closer than MIN_SPACING to the one ahead
  function moveCrossers(crowd, dt) {
    var crossers = crowd.figures.filter(function (figure) {
      return figure.state === STATES.CROSSING;
    });
    // Leader first (they all share a direction)
    crossers.sort(function (a, b) {
      return (b.x - a.x) * a.direction;
    });

    for (var i = 0; i < crossers.length; i++) {
      var figure = crossers[i];
      var direction = figure.direction;
      var limit = figure.targetX;
      if (i > 0) {
        var behind = crossers[i - 1].x - direction * Config.CROWD.MIN_SPACING;
        if ((behind - limit) * direction < 0) {
          limit = behind;
        }
      }

      var room = Math.max(0, (limit - figure.x) * direction);
      figure.x += direction * Math.min(figure.speed * figure.speedJitter * dt, room);

      if ((figure.targetX - figure.x) * direction <= EPSILON) {
        // Arrived: settle facing the plank and start a new wait
        figure.x = figure.targetX;
        figure.direction = -direction;
        figure.state = STATES.IDLE;
        figure.restTime = nextCrossWait(crowd.rng);
        delete figure.targetX;
      }
      syncSide(figure);
    }
  }

  // The crossing one side could make: its member nearest the plank, if idle and
  // done waiting, to a free spot across. Returns null if there is none.
  function findCrossing(crowd, from) {
    var spacing = Config.CROWD.MIN_SPACING;
    var to = from === SIDES.LEFT ? SIDES.RIGHT : SIDES.LEFT;
    var front = null;
    var frontOffset = Infinity;
    // Nearest taken spot across, starting one past the outermost
    var taken = getSideDepth() + spacing;

    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (figure.state === STATES.CROSSING) {
        if (getSide(figure.targetX) === to) {
          taken = Math.min(taken, getSideOffset(figure.targetX, to));
        }
      } else if (figure.state !== STATES.LEAVING) {
        if (figure.side === from && getSideOffset(figure.x, from) < frontOffset) {
          front = figure;
          frontOffset = getSideOffset(figure.x, from);
        } else if (figure.side === to) {
          taken = Math.min(taken, getSideOffset(figure.x, to));
        }
      }
    }

    var offset = taken - spacing;
    if (!front || front.state !== STATES.IDLE || !(front.restTime <= 0) || offset < spacing - EPSILON) {
      return null;
    }
    return {
      figure: front,
      direction: from === SIDES.LEFT ? 1 : -1,
      targetX: getSideX(to, offset)
    };
  }

  // The crossing that has waited longest, or null. There is none while a figure
  // that will not clear the plank by itself is in the way.
  function getNextCrossing(crowd) {
    var blocked = crowd.figures.some(function (figure) {
      return figure.state === STATES.WALKING || (figure.side === SIDES.PLANK &&
        figure.state !== STATES.CROSSING && figure.state !== STATES.LEAVING);
    });
    if (blocked) {
      return null;
    }

    var left = findCrossing(crowd, SIDES.LEFT);
    var right = findCrossing(crowd, SIDES.RIGHT);
    if (!left || !right) {
      return left || right;
    }
    return right.figure.restTime < left.figure.restTime ? right : left;
  }

  // Send the next crossing off, unless it has to wait for the plank
  function startCrossing(crowd, next) {
    // A wave that has been due longer goes first
    if (!next || crowd.timeToNextWave <= next.figure.restTime || crowd.pending.length > 0) {
      return;
    }

    var clear = crowd.figures.every(function (other) {
      if (other.state === STATES.CROSSING) {
        // Same way, and already far enough ahead
        return other.direction === next.direction &&
          (other.x - next.figure.x) * next.direction >= Config.CROWD.MIN_SPACING - EPSILON;
      }
      return other.state !== STATES.LEAVING;
    });

    if (clear) {
      next.figure.state = STATES.CROSSING;
      next.figure.direction = next.direction;
      next.figure.targetX = next.targetX;
    }
  }

  // Run the wave timer and put any members now due at the beam centre. A due
  // wave is held while anyone is crossing or the next crossing has waited longer.
  function updateWaves(crowd, dt, nextCrossing) {
    var pending = crowd.pending;
    var i;

    for (i = 0; i < pending.length; i++) {
      pending[i].delay -= dt;
    }

    // At most one new wave per step, so a long dt cannot pile waves up
    crowd.timeToNextWave -= dt;
    if (crowd.timeToNextWave <= 0 && !hasState(crowd, STATES.CROSSING) &&
        !(nextCrossing && nextCrossing.figure.restTime < crowd.timeToNextWave)) {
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

  function update(crowd, dt) {
    if (!isFiniteNumber(dt) || dt <= 0) {
      return crowd;
    }

    var minX = Config.CROWD.PLANK_LEFT_X;
    var maxX = Config.CROWD.PLANK_RIGHT_X;
    var margin = Config.CROWD.DESPAWN_MARGIN;
    var figures = crowd.figures;

    // Backwards so removal does not skip figures
    for (var i = figures.length - 1; i >= 0; i--) {
      var figure = figures[i];
      var leaving = figure.state === STATES.LEAVING;
      if (!leaving && figure.state !== STATES.WALKING) {
        continue;
      }

      figure.x += figure.direction * figure.speed * figure.speedJitter * dt;

      if (leaving) {
        if (figure.x < minX - margin || figure.x > maxX + margin) {
          figures.splice(i, 1);
          continue;
        }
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
    moveCrossers(crowd, dt);
    var nextCrossing = getNextCrossing(crowd);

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
    update: update,
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
