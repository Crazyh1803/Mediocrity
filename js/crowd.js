(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js to be loaded first.
  //
  // End-of-beam rule depends on state:
  //   walking  - turns around at either beam end
  //   leaving  - walks past the end, removed once beyond DESPAWN_MARGIN
  //   standing - does not move
  // Figures in any other state (physics.js sets 'sliding' during a soft reset)
  // are left alone and not counted in the mass readouts.

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var STATES = {
    WALKING: 'walking',
    STANDING: 'standing',
    LEAVING: 'leaving'
  };

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function isOffBeam(x) {
    return x < Config.PHYSICS.BEAM_MIN_X || x > Config.PHYSICS.BEAM_MAX_X;
  }

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  function createCrowd(options) {
    var opts = options || {};
    return {
      rng: typeof opts.rng === 'function' ? opts.rng : Math.random,
      nextId: 1,
      figures: [] // Mutated in place, so the array can be shared
    };
  }

  // options (all optional): x, direction (-1 | 1), speed, state
  // A figure's actual pace is speed * speedJitter.
  function spawn(crowd, options) {
    var opts = options || {};
    var settings = Config.CROWD;
    var margin = settings.DESPAWN_MARGIN;

    var x = isFiniteNumber(opts.x) ? opts.x : settings.SPAWN_X;
    x = Math.min(Math.max(x, Config.PHYSICS.BEAM_MIN_X - margin), Config.PHYSICS.BEAM_MAX_X + margin);

    var direction = opts.direction
      ? (opts.direction > 0 ? 1 : -1)
      : (crowd.rng() < 0.5 ? -1 : 1);

    var figure = {
      id: crowd.nextId++,
      x: x,
      direction: direction,
      speed: isFiniteNumber(opts.speed) ? opts.speed : settings.CASUAL_WALK_SPEED,
      speedJitter: 1 + (crowd.rng() * 2 - 1) * settings.SPEED_JITTER,
      mass: settings.SILHOUETTE_MASS,
      state: opts.state || STATES.WALKING,
      offBeam: isOffBeam(x)
    };

    crowd.figures.push(figure);
    return figure;
  }

  function update(crowd, dt) {
    if (!isFiniteNumber(dt) || dt <= 0) {
      return crowd;
    }

    var minX = Config.PHYSICS.BEAM_MIN_X;
    var maxX = Config.PHYSICS.BEAM_MAX_X;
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

      figure.offBeam = isOffBeam(figure.x);
    }

    return crowd;
  }

  // Only figures that are on the beam and in a crowd state carry weight
  function isOnBeam(figure) {
    return !figure.offBeam &&
      (figure.state === STATES.WALKING || figure.state === STATES.STANDING || figure.state === STATES.LEAVING);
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
    createCrowd: createCrowd,
    spawn: spawn,
    update: update,
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
