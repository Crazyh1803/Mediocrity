(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config || {};

  var DEG_TO_RAD = Config.DEG_TO_RAD || (Math.PI / 180);
  var RAD_TO_DEG = Config.RAD_TO_DEG || (180 / Math.PI);

  var EPSILON = 1e-9;
  var MAX_SUBSTEP_DT = 1 / 30;
  var MAX_EVENT_QUEUE = 64;

  var DEFAULT_ZONES = {
    GOLDEN_MEAN: 'golden_mean',
    SLACKERS: 'slackers',
    OVERACHIEVERS: 'overachievers',
    TIPPING: 'tipping'
  };

  var DEFAULT_WEIGHT_TIERS = {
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

  var DEFAULT_WEIGHT_TIER_ORDER = ['light', 'medium', 'heavy'];

  var DEFAULT_PARAMS = {
    BEAM_MIN_X: -1.0,
    BEAM_MAX_X: 1.0,
    DROP_MIN_X: -0.92,
    DROP_MAX_X: 0.92,
    GOLDEN_MEAN_DEG: 4.5,
    TIPPING_POINT_DEG: 18.0,
    MAX_TILT_DEG: 22.0,
    GOLDEN_MEAN_RAD: 4.5 * DEG_TO_RAD,
    TIPPING_POINT_RAD: 18.0 * DEG_TO_RAD,
    MAX_TILT_RAD: 22.0 * DEG_TO_RAD,
    INERTIA: 10.5,
    SPRING_K: 4.8,
    DAMPING_C: 12.6,
    MAX_ANGULAR_VEL: 2.2,
    DROP_START_Y: 0.78,
    DROP_GRAVITY: 2.6,
    GROUND_Y: -0.32,
    SETTLE_DURATION: 0.22,
    SOFT_RESET_DURATION: 1.5,
    SLIDE_GRAVITY: 2.8,
    SLIDE_INITIAL_SPEED: 0.22,
    SLIDE_FADE_DURATION: 0.45,
    OBJECT_LIFESPAN: 25.0,
    GROUND_ITEM_LIFESPAN: 10.0,
    GROUND_ITEM_FADE_SEC: 1.5,
    CROWD_MASS: 0.15,
    LEAN_CAP_FRACTION: 1.5,
    LEAN_CROWD_SHARE: 0.1
  };

  var ZONES = Config.ZONES || DEFAULT_ZONES;
  var WEIGHT_TIERS = Config.WEIGHT_TIERS || DEFAULT_WEIGHT_TIERS;
  var WEIGHT_TIER_ORDER = Config.WEIGHT_TIER_ORDER || DEFAULT_WEIGHT_TIER_ORDER;

  // ---------------------------------------------------------------------------
  // Pure Math Helpers
  // ---------------------------------------------------------------------------
  function clamp(value, minVal, maxVal) {
    if (value < minVal) {
      return minVal;
    }
    if (value > maxVal) {
      return maxVal;
    }
    return value;
  }

  function easeInOutCubic(t) {
    var x = clamp(t, 0, 1);
    if (x < 0.5) {
      return 4 * x * x * x;
    }
    var inv = -2 * x + 2;
    return 1 - (inv * inv * inv) / 2;
  }

  function mergeParams(configObj, overrides) {
    var src = (configObj && configObj.PHYSICS) ? configObj.PHYSICS : (Config.PHYSICS || {});
    var params = {};
    var key;

    for (key in DEFAULT_PARAMS) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_PARAMS, key)) {
        params[key] = (typeof src[key] === 'number') ? src[key] : DEFAULT_PARAMS[key];
      }
    }

    if (overrides && typeof overrides === 'object') {
      for (key in overrides) {
        if (Object.prototype.hasOwnProperty.call(overrides, key) && typeof overrides[key] === 'number') {
          params[key] = overrides[key];
        }
      }
    }

    // Keep radian thresholds synced if degree thresholds were overridden
    if (overrides && typeof overrides.GOLDEN_MEAN_DEG === 'number' && typeof overrides.GOLDEN_MEAN_RAD !== 'number') {
      params.GOLDEN_MEAN_RAD = params.GOLDEN_MEAN_DEG * DEG_TO_RAD;
    }
    if (overrides && typeof overrides.TIPPING_POINT_DEG === 'number' && typeof overrides.TIPPING_POINT_RAD !== 'number') {
      params.TIPPING_POINT_RAD = params.TIPPING_POINT_DEG * DEG_TO_RAD;
    }
    if (overrides && typeof overrides.MAX_TILT_DEG === 'number' && typeof overrides.MAX_TILT_RAD !== 'number') {
      params.MAX_TILT_RAD = params.MAX_TILT_DEG * DEG_TO_RAD;
    }

    return params;
  }

  function getWeightTier(tierRef, tiersMap) {
    var tiers = tiersMap || WEIGHT_TIERS;
    if (!tierRef && tierRef !== 0) {
      return null;
    }
    if (typeof tierRef === 'object' && tierRef.id && tiers[tierRef.id]) {
      return tiers[tierRef.id];
    }
    if (typeof tierRef === 'number') {
      var byIndexKey = WEIGHT_TIER_ORDER[tierRef];
      return byIndexKey ? tiers[byIndexKey] || null : null;
    }
    var key = String(tierRef).toLowerCase();
    if (tiers[key]) {
      return tiers[key];
    }
    for (var i = 0; i < WEIGHT_TIER_ORDER.length; i++) {
      var candidate = tiers[WEIGHT_TIER_ORDER[i]];
      if (candidate && (candidate.key === key || String(candidate.label).toLowerCase() === key)) {
        return candidate;
      }
    }
    return null;
  }

  // Height of the tilted beam centerline above the fulcrum (+y = up) at horizontal x
  // Positive theta tilts the right side (+x) downward (clockwise in Canvas 2D).
  function getBeamSurfaceY(worldX, thetaRad) {
    return -worldX * Math.tan(thetaRad || 0);
  }

  // Classify tilt angle per GDD 3.2:
  // |theta| <= 4.5 deg           -> golden_mean
  // 4.5 deg < |theta| <= 18 deg  -> slackers (theta < 0) / overachievers (theta > 0)
  // |theta| > 18 deg             -> tipping
  function classifyZone(thetaRad, params) {
    var p = params || (Config.PHYSICS || DEFAULT_PARAMS);
    var goldenRad = typeof p.GOLDEN_MEAN_RAD === 'number' ? p.GOLDEN_MEAN_RAD : DEFAULT_PARAMS.GOLDEN_MEAN_RAD;
    var tippingRad = typeof p.TIPPING_POINT_RAD === 'number' ? p.TIPPING_POINT_RAD : DEFAULT_PARAMS.TIPPING_POINT_RAD;
    var absTheta = Math.abs(thetaRad);

    if (absTheta <= goldenRad + EPSILON) {
      return ZONES.GOLDEN_MEAN;
    }
    if (absTheta <= tippingRad + EPSILON) {
      return thetaRad < 0 ? ZONES.SLACKERS : ZONES.OVERACHIEVERS;
    }
    return ZONES.TIPPING;
  }

  // Ballistic arc (+y = up) from one point down to a lower one, under
  // DROP_GRAVITY. upSpeed (>= 0) is the take-off speed; the flight time and the
  // constant horizontal speed follow from it.
  function createJumpArc(fromX, fromY, toX, toY, upSpeed, params) {
    var p = params || Config.PHYSICS || DEFAULT_PARAMS;
    var g = p.DROP_GRAVITY;
    var landingSpeed = Math.sqrt(Math.max(0, upSpeed * upSpeed + 2 * g * (fromY - toY)));
    var duration = Math.max((upSpeed + landingSpeed) / g, EPSILON);

    return {
      fromX: fromX,
      fromY: fromY,
      toX: toX,
      toY: toY,
      vx: (toX - fromX) / duration,
      vy: upSpeed,
      gravity: g,
      duration: duration
    };
  }

  // Position t seconds after take-off; rests on the end point once landed
  function getJumpArcPoint(arc, t) {
    if (t >= arc.duration - EPSILON) {
      return { x: arc.toX, y: arc.toY, landed: true };
    }
    var s = Math.max(0, t);
    return {
      x: arc.fromX + arc.vx * s,
      y: arc.fromY + arc.vy * s - 0.5 * arc.gravity * s * s,
      landed: false
    };
  }

  // ---------------------------------------------------------------------------
  // Event Queue Helper (bounded, deterministic)
  // ---------------------------------------------------------------------------
  function pushEvent(world, evt) {
    world.stepEvents.push(evt);
    world.events.push(evt);
    if (world.events.length > MAX_EVENT_QUEUE) {
      world.events.splice(0, world.events.length - MAX_EVENT_QUEUE);
    }
  }

  function consumeEvents(world) {
    if (!world || !world.events) {
      return [];
    }
    var drained = world.events.slice();
    world.events.length = 0;
    return drained;
  }

  // ---------------------------------------------------------------------------
  // World Lifecycle
  // ---------------------------------------------------------------------------
  function createSoftResetState(duration) {
    return {
      active: false,
      phase: 'idle', // 'idle' | 'sliding' | 'returning'
      direction: 0,  // -1 (left end low) | +1 (right end low)
      elapsed: 0,
      phaseElapsed: 0,
      returnDuration: duration,
      startTheta: 0,
      progress: 0
    };
  }

  function createWorld(configObj, overrides) {
    var activeConfig = configObj || Config;
    var params = mergeParams(activeConfig, overrides);
    var tiers = (activeConfig && activeConfig.WEIGHT_TIERS) ? activeConfig.WEIGHT_TIERS : WEIGHT_TIERS;

    return {
      params: params,
      tiers: tiers,

      // Beam rotational kinematics (radians, rad/s, rad/s^2)
      theta: 0,
      thetaDeg: 0,
      omega: 0,
      alpha: 0,
      tiltRatio: 0, // theta / TIPPING_POINT_RAD clamped to [-1, 1]

      // Latest torque breakdown
      objectTorque: 0,
      crowdTorque: 0,
      externalTorque: 0,
      springTorque: 0,
      dampingTorque: 0,
      netTorque: 0,

      // Surface friction (1.0 in active mode, 0.0 during soft-reset slide-off)
      friction: 1.0,

      // Arcade lean (see stepLean): 0 leanSeconds turns it off
      leanSeconds: 0,
      leanTorque: 0,
      leanDir: 1,

      // Zone & mode state
      mode: 'active', // 'active' | 'soft_reset'
      zone: ZONES.GOLDEN_MEAN,
      angleZone: ZONES.GOLDEN_MEAN,
      isGoldenMean: true,
      isDrifting: false,
      isTipping: false,
      driftSide: 0, // -1 left (slackers), 0 centered, +1 right (overachievers)

      // Progression clock (ticks at 1.0x inside Golden Mean, pauses gently otherwise)
      elapsed: 0,
      ticks: 0,
      playtimeSeconds: 0,
      goldenMeanStreak: 0,
      clockTicking: true,

      // Entities
      nextObjectId: 1,
      // 'falling', 'resting', 'carried' (x follows its carrier, see
      // pickUpObject) or 'sliding' during a soft reset
      objects: [],
      // Items a carrier has set down beside the plank: they weigh nothing and
      // fade, see setDownObject
      groundObjects: [],
      crowd: [], // Populated by Milestone 2 Crowd AI

      // Soft-reset state (no Game Over)
      softResetCount: 0,
      lastSoftResetSide: 0,
      softReset: createSoftResetState(params.SOFT_RESET_DURATION),

      // Events emitted for renderer / HUD / audio
      events: [],
      stepEvents: []
    };
  }

  function resetWorld(world) {
    if (!world) {
      return null;
    }
    world.theta = 0;
    world.thetaDeg = 0;
    world.omega = 0;
    world.alpha = 0;
    world.tiltRatio = 0;

    world.objectTorque = 0;
    world.crowdTorque = 0;
    world.externalTorque = 0;
    world.springTorque = 0;
    world.dampingTorque = 0;
    world.netTorque = 0;

    world.friction = 1.0;
    world.leanTorque = 0;
    world.leanDir = 1;
    world.mode = 'active';
    world.zone = ZONES.GOLDEN_MEAN;
    world.angleZone = ZONES.GOLDEN_MEAN;
    world.isGoldenMean = true;
    world.isDrifting = false;
    world.isTipping = false;
    world.driftSide = 0;
    world.clockTicking = true;
    world.goldenMeanStreak = 0;

    world.objects.length = 0;
    world.groundObjects.length = 0;
    world.crowd.length = 0;
    world.softReset = createSoftResetState(world.params.SOFT_RESET_DURATION);
    world.events.length = 0;
    world.stepEvents.length = 0;

    return world;
  }

  // ---------------------------------------------------------------------------
  // Object Spawning & Removal
  // ---------------------------------------------------------------------------
  function canDrop(world) {
    return Boolean(world && world.mode === 'active');
  }

  function dropObject(world, tierRef, normX, options) {
    if (!world || !canDrop(world)) {
      return null;
    }
    var tier = getWeightTier(tierRef, world.tiers);
    if (!tier) {
      return null;
    }

    var opts = options || {};
    var p = world.params;
    var rawX = (typeof normX === 'number' && isFinite(normX)) ? normX : 0;
    var minX = opts.allowFullBeam ? p.BEAM_MIN_X : p.DROP_MIN_X;
    var maxX = opts.allowFullBeam ? p.BEAM_MAX_X : p.DROP_MAX_X;
    var clampedX = clamp(rawX, minX, maxX);

    var immediate = Boolean(opts.immediate);
    var surfaceY = getBeamSurfaceY(clampedX, world.theta);
    var defaultStartY = Math.max(p.DROP_START_Y, surfaceY + 0.35);
    var startY = (typeof opts.startY === 'number' && isFinite(opts.startY))
      ? Math.max(opts.startY, surfaceY + 0.05)
      : defaultStartY;

    var obj = {
      id: world.nextObjectId++,
      tier: tier.id,
      label: tier.label,
      itemName: tier.itemName,
      mass: typeof opts.mass === 'number' ? opts.mass : tier.mass,
      radiusNorm: tier.radiusNorm,

      state: immediate ? 'resting' : 'falling',
      x: clampedX,
      beamX: clampedX,
      worldX: immediate ? clampedX * Math.cos(world.theta) : clampedX,
      y: immediate ? -clampedX * Math.sin(world.theta) : startY,
      heightAboveBeam: immediate ? 0 : Math.max(0, startY - surfaceY),

      vx: 0,
      vy: 0,
      slideVel: 0,
      offBeam: false,

      rotation: immediate ? world.theta : 0,
      alpha: 1.0,
      age: 0,
      lifespan: typeof opts.lifespan === 'number' ? opts.lifespan : p.OBJECT_LIFESPAN,
      expired: false,
      impactSpeed: 0,
      settleTimer: immediate ? 0 : 0,
      settleDuration: p.SETTLE_DURATION
    };

    world.objects.push(obj);
    pushEvent(world, {
      type: immediate ? 'place' : 'drop',
      objectId: obj.id,
      tier: obj.tier,
      mass: obj.mass,
      x: obj.x
    });

    return obj;
  }

  function placeObject(world, tierRef, normX, options) {
    var opts = {};
    if (options && typeof options === 'object') {
      for (var k in options) {
        if (Object.prototype.hasOwnProperty.call(options, k)) {
          opts[k] = options[k];
        }
      }
    }
    opts.immediate = true;
    return dropObject(world, tierRef, normX, opts);
  }

  function removeObject(world, objectId) {
    if (!world || !world.objects) {
      return false;
    }
    for (var i = 0; i < world.objects.length; i++) {
      if (world.objects[i].id === objectId) {
        world.objects.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  function findObject(world, objectId) {
    for (var i = 0; i < world.objects.length; i++) {
      if (world.objects[i].id === objectId) {
        return world.objects[i];
      }
    }
    return null;
  }

  // A crowd figure picks up a resting item. Its weight then stays on the beam
  // at its x, which the caller moves with the carrier (see moveCarriedObject).
  // Returns false if the item is not there to pick up.
  function pickUpObject(world, objectId, carrierId) {
    var obj = world && world.mode === 'active' ? findObject(world, objectId) : null;
    if (!obj || obj.state !== 'resting') {
      return false;
    }
    obj.state = 'carried';
    obj.carrierId = carrierId;
    obj.settleTimer = 0;
    return true;
  }

  // Keep a carried item with its carrier at beam x. Off the beam (the carrier
  // has stepped onto the ground) it weighs nothing.
  function moveCarriedObject(world, objectId, x, offBeam) {
    var obj = findObject(world, objectId);
    if (!obj || obj.state !== 'carried') {
      return false;
    }
    var p = world.params;
    obj.offBeam = Boolean(offBeam);
    obj.x = clamp(x, p.BEAM_MIN_X, p.BEAM_MAX_X);
    obj.carrierX = x;
    obj.beamX = obj.x;
    obj.worldX = obj.x * Math.cos(world.theta);
    obj.y = -obj.x * Math.sin(world.theta);
    obj.rotation = world.theta;
    return true;
  }

  // The carrier has gone: the item drops where it is, back on the beam
  function dropCarriedObject(world, objectId) {
    var obj = findObject(world, objectId);
    if (!obj || obj.state !== 'carried') {
      return false;
    }
    if (obj.offBeam) {
      return setDownObject(world, objectId, obj.carrierX);
    }
    obj.state = 'resting';
    delete obj.carrierId;
    return true;
  }

  // A carrier sets an item down on the ground beside the plank at beam x. It
  // leaves world.objects for world.groundObjects, weighs nothing and fades out
  // over GROUND_ITEM_LIFESPAN.
  function setDownObject(world, objectId, x) {
    var obj = findObject(world, objectId);
    if (!obj || (obj.state !== 'carried' && obj.state !== 'resting')) {
      return false;
    }
    removeObject(world, objectId);
    obj.state = 'grounded';
    obj.x = x;
    obj.offBeam = true;
    obj.age = 0;
    obj.lifespan = world.params.GROUND_ITEM_LIFESPAN;
    obj.alpha = 1;
    delete obj.carrierId;
    world.groundObjects.push(obj);
    pushEvent(world, { type: 'set_down', objectId: obj.id, tier: obj.tier, x: x });
    return true;
  }

  // Age items on the ground: they fade over the last GROUND_ITEM_FADE_SEC
  function stepGroundObjects(world, dt) {
    var p = world.params;
    for (var i = world.groundObjects.length - 1; i >= 0; i--) {
      var obj = world.groundObjects[i];
      obj.age += dt;
      var left = obj.lifespan - obj.age;
      obj.alpha = clamp(p.GROUND_ITEM_FADE_SEC > 0 ? left / p.GROUND_ITEM_FADE_SEC : left, 0, 1);
      if (left <= 0) {
        world.groundObjects.splice(i, 1);
      }
    }
  }

  // Items with weight on the beam
  function isWeighing(obj) {
    return obj.state === 'resting' || (obj.state === 'carried' && !obj.offBeam);
  }

  // ---------------------------------------------------------------------------
  // Torque Computation (GDD 3.1)
  // tau_net = sum(m_i * x_i) + sum(m_crowd * x_j) - k_spring * theta - c_damp * omega
  // alpha   = tau_net / I_beam
  // x_cog   = (sum(m_i * x_i) + sum(m_crowd * x_j)) / (sum(m_i) + sum(m_crowd))
  //
  // crowd (optional): a Mediocrity.Crowd crowd (requires crowd.js), counted as
  // its total mass at its centre-of-mass x, in addition to world.crowd.
  // ---------------------------------------------------------------------------
  function computeTorque(world, crowd) {
    var p = world.params;
    var objectTorque = 0;
    var crowdTorque = 0;
    var totalMass = 0;
    var i;

    for (i = 0; i < world.objects.length; i++) {
      var obj = world.objects[i];
      if (isWeighing(obj)) {
        objectTorque += obj.mass * obj.x;
        totalMass += obj.mass;
      }
    }

    for (i = 0; i < world.crowd.length; i++) {
      var person = world.crowd[i];
      if (person && person.state !== 'sliding' && person.state !== 'exited' &&
          person.state !== 'jumping' && !person.offBeam) {
        var mass = typeof person.mass === 'number' ? person.mass : p.CROWD_MASS;
        crowdTorque += mass * (typeof person.x === 'number' ? person.x : 0);
        totalMass += mass;
      }
    }

    // Skip a crowd that shares its figures array with world.crowd (counted above)
    if (crowd && crowd.figures !== world.crowd) {
      var walkerMass = Mediocrity.Crowd.getTotalMass(crowd);
      crowdTorque += walkerMass * Mediocrity.Crowd.getCenterOfMass(crowd);
      totalMass += walkerMass;
    }

    // While the Arcade lean runs, the crowd's pull is capped at a share of the
    // tipping torque, so the beam tips close to leanSeconds without drops
    var crowdPull = crowdTorque;
    if (world.leanSeconds > 0 && !world.noFail) {
      var crowdCap = p.SPRING_K * p.TIPPING_POINT_RAD * (p.LEAN_CROWD_SHARE >= 0 ? p.LEAN_CROWD_SHARE : 0.1);
      crowdPull = clamp(crowdTorque, -crowdCap, crowdCap);
    }
    var externalTorque = objectTorque + crowdPull;
    var springTorque = -p.SPRING_K * world.theta;
    var dampingTorque = -p.DAMPING_C * world.omega;
    var leanTorque = world.leanTorque || 0;
    var netTorque = externalTorque + leanTorque + springTorque + dampingTorque;
    var angularAccel = netTorque / p.INERTIA;

    return {
      objectTorque: objectTorque,
      crowdTorque: crowdTorque,
      externalTorque: externalTorque,
      springTorque: springTorque,
      dampingTorque: dampingTorque,
      netTorque: netTorque,
      angularAccel: angularAccel,
      totalMass: totalMass,
      centerOfGravity: totalMass > 0 ? externalTorque / totalMass : 0 // beam x
    };
  }

  // ---------------------------------------------------------------------------
  // Zone & Derived Readouts Sync
  // ---------------------------------------------------------------------------
  function syncZoneState(world, prevZone) {
    var p = world.params;
    world.thetaDeg = world.theta * RAD_TO_DEG;
    world.tiltRatio = clamp(world.theta / p.TIPPING_POINT_RAD, -1, 1);
    world.angleZone = classifyZone(world.theta, p);

    if (world.mode === 'soft_reset') {
      world.zone = ZONES.TIPPING;
    } else {
      world.zone = world.angleZone;
    }

    world.isGoldenMean = (world.mode === 'active' && world.zone === ZONES.GOLDEN_MEAN);
    world.isDrifting = (world.mode === 'active' && (world.zone === ZONES.SLACKERS || world.zone === ZONES.OVERACHIEVERS));
    world.isTipping = (world.mode === 'soft_reset' || world.zone === ZONES.TIPPING);

    if (world.zone === ZONES.SLACKERS || (world.mode === 'soft_reset' && world.softReset.direction < 0)) {
      world.driftSide = -1;
    } else if (world.zone === ZONES.OVERACHIEVERS || (world.mode === 'soft_reset' && world.softReset.direction > 0)) {
      world.driftSide = 1;
    } else {
      world.driftSide = 0;
    }

    if (prevZone && prevZone !== world.zone) {
      pushEvent(world, {
        type: 'zone_change',
        from: prevZone,
        to: world.zone,
        theta: world.theta,
        thetaDeg: world.thetaDeg
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Soft Reset (GDD 3.2):
  // 1. Friction drops to 0; items & silhouettes slide off low end and fade out.
  // 2. Once cleared, theta eases smoothly back to 0 deg over 1.5s.
  // ---------------------------------------------------------------------------
  function triggerSoftReset(world, forcedDirection) {
    if (!world || world.mode === 'soft_reset') {
      return false;
    }

    var p = world.params;
    var direction = forcedDirection
      ? (forcedDirection > 0 ? 1 : -1)
      : (world.theta >= 0 ? 1 : -1);

    world.mode = 'soft_reset';
    world.friction = 0;
    world.softResetCount += 1;
    world.lastSoftResetSide = direction;
    // The next round's lean builds from zero toward the other side
    world.leanTorque = 0;
    world.leanDir = -direction;

    world.softReset = {
      active: true,
      phase: 'sliding',
      direction: direction,
      elapsed: 0,
      phaseElapsed: 0,
      returnDuration: p.SOFT_RESET_DURATION,
      startTheta: world.theta,
      progress: 0
    };

    var i;
    for (i = 0; i < world.objects.length; i++) {
      var obj = world.objects[i];
      // A carrier on the ground keeps its item
      if (isWeighing(obj)) {
        obj.state = 'sliding';
        delete obj.carrierId;
        obj.offBeam = false;
        obj.slideVel = direction * p.SLIDE_INITIAL_SPEED;
      }
    }

    for (i = 0; i < world.crowd.length; i++) {
      var person = world.crowd[i];
      // Only those on the plank slide; figures on the ground or mid-jump stay
      if (person && !person.offBeam && person.state !== 'jumping') {
        person.state = 'sliding';
        person.offBeam = false;
        person.slideVel = direction * p.SLIDE_INITIAL_SPEED;
        if (typeof person.alpha !== 'number') {
          person.alpha = 1.0;
        }
      }
    }

    pushEvent(world, {
      type: 'soft_reset_start',
      direction: direction,
      theta: world.theta,
      thetaDeg: world.theta * RAD_TO_DEG
    });

    // If there is nothing to slide off, enter smooth return immediately
    if (isBeamCleared(world)) {
      enterSoftResetReturn(world);
    }

    return true;
  }

  function isBeamCleared(world) {
    var itemsGone = world.objects.every(function (obj) {
      return obj.state === 'carried' && obj.offBeam;
    });
    return itemsGone && !world.crowd.some(function (person) {
      return person && person.state === 'sliding';
    });
  }

  function enterSoftResetReturn(world) {
    world.softReset.phase = 'returning';
    world.softReset.phaseElapsed = 0;
    world.softReset.startTheta = world.theta;
    world.softReset.progress = 0;
    world.omega = 0;
    world.alpha = 0;
    world.netTorque = 0;

    pushEvent(world, {
      type: 'soft_reset_returning',
      startTheta: world.theta,
      duration: world.softReset.returnDuration
    });
  }

  function updateSlidingEntities(list, world, dt) {
    var p = world.params;
    var sr = world.softReset;
    var dir = sr.direction;
    var cosT = Math.cos(world.theta) || 1;
    var sinT = Math.sin(world.theta);
    // Gravity component along tilted frictionless plank (minimum assist guarantees clean clear)
    var slopeAccel = p.SLIDE_GRAVITY * sinT;
    if (Math.abs(slopeAccel) < 0.75) {
      slopeAccel = dir * 0.75;
    }

    var fadeRate = p.SLIDE_FADE_DURATION > 0 ? (1 / p.SLIDE_FADE_DURATION) : 10;

    for (var i = list.length - 1; i >= 0; i--) {
      var entity = list[i];
      if (entity.state !== 'sliding' && entity.state !== 'falling') {
        continue; // A silhouette that was not on the plank
      }

      if (entity.state === 'falling') {
        entity.vy -= p.DROP_GRAVITY * dt;
        entity.y += entity.vy * dt;
        var surfaceY = getBeamSurfaceY(entity.x, world.theta);
        entity.heightAboveBeam = Math.max(0, entity.y - surfaceY);

        if (entity.y <= surfaceY) {
          var beamPos = entity.x / cosT;
          if (Math.abs(beamPos) <= p.BEAM_MAX_X) {
            entity.state = 'sliding';
            entity.x = beamPos;
            entity.beamX = beamPos;
            entity.worldX = beamPos * cosT;
            entity.y = -beamPos * sinT;
            entity.heightAboveBeam = 0;
            entity.rotation = world.theta;
            entity.slideVel = dir * Math.max(p.SLIDE_INITIAL_SPEED, 0.35);
            entity.offBeam = false;
          } else {
            entity.state = 'sliding';
            entity.offBeam = true;
            entity.vx = dir * 0.25;
          }
        } else if (entity.y < -1.2) {
          entity.alpha = Math.max(0, entity.alpha - fadeRate * dt);
        }
      } else {
        // Sliding with zero friction
        if (!entity.offBeam) {
          entity.slideVel = (entity.slideVel || 0) + slopeAccel * dt;
          entity.x += entity.slideVel * dt;
          entity.beamX = entity.x;
          entity.worldX = entity.x * cosT;
          entity.y = -entity.x * sinT;
          entity.heightAboveBeam = 0;
          entity.rotation = world.theta;

          if (entity.x * dir >= p.BEAM_MAX_X) {
            entity.offBeam = true;
            entity.vx = entity.slideVel * cosT;
            entity.vy = -entity.slideVel * sinT;
          }
        } else {
          entity.vy -= p.DROP_GRAVITY * 0.42 * dt;
          entity.worldX += entity.vx * dt;
          entity.y += entity.vy * dt;
          entity.x = entity.worldX / cosT;
          entity.rotation += dir * 0.65 * dt;
          entity.alpha = Math.max(0, (typeof entity.alpha === 'number' ? entity.alpha : 1) - fadeRate * dt);
        }
      }

      if (entity.alpha <= EPSILON) {
        list.splice(i, 1);
      }
    }
  }

  function stepSoftReset(world, dt) {
    var p = world.params;
    var sr = world.softReset;
    sr.elapsed += dt;
    sr.phaseElapsed += dt;

    if (sr.phase === 'sliding') {
      // Gently damp residual angular velocity while capping tilt softly near MAX_TILT_RAD
      var dampFactor = Math.exp(-5.5 * dt);
      world.omega *= dampFactor;
      world.theta += world.omega * dt;

      var minTipped = p.TIPPING_POINT_RAD;
      var maxTipped = p.MAX_TILT_RAD;
      if (sr.direction > 0) {
        world.theta = clamp(world.theta, minTipped, maxTipped);
      } else {
        world.theta = clamp(world.theta, -maxTipped, -minTipped);
      }
      world.alpha = 0;
      world.objectTorque = 0;
      world.crowdTorque = 0;
      world.externalTorque = 0;
      world.springTorque = 0;
      world.dampingTorque = 0;
      world.netTorque = 0;

      updateSlidingEntities(world.objects, world, dt);
      updateSlidingEntities(world.crowd, world, dt);

      if (isBeamCleared(world)) {
        enterSoftResetReturn(world);
      }
      return;
    }

    if (sr.phase === 'returning') {
      var duration = sr.returnDuration > 0 ? sr.returnDuration : p.SOFT_RESET_DURATION;
      var rawT = sr.phaseElapsed / duration;
      var t = rawT >= 1 - EPSILON ? 1 : clamp(rawT, 0, 1);
      var eased = easeInOutCubic(t);
      var prevTheta = world.theta;

      world.theta = sr.startTheta * (1 - eased);
      world.omega = dt > 0 ? (world.theta - prevTheta) / dt : 0;
      world.alpha = 0;
      sr.progress = t;

      if (t >= 1) {
        world.theta = 0;
        world.omega = 0;
        world.alpha = 0;
        world.objectTorque = 0;
        world.crowdTorque = 0;
        world.externalTorque = 0;
        world.springTorque = 0;
        world.dampingTorque = 0;
        world.netTorque = 0;
        world.friction = 1.0;
        world.mode = 'active';
        sr.active = false;
        sr.phase = 'idle';
        sr.progress = 1;

        pushEvent(world, {
          type: 'soft_reset_complete',
          softResetCount: world.softResetCount
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Active Mode Step: Falling drops, landing, torque integration, tipping check
  // ---------------------------------------------------------------------------
  function stepActiveObjects(world, dt) {
    var p = world.params;
    var cosT = Math.cos(world.theta) || 1;
    var sinT = Math.sin(world.theta);

    for (var i = 0; i < world.objects.length; i++) {
      var obj = world.objects[i];

      if (obj.state === 'falling') {
        obj.vy -= p.DROP_GRAVITY * dt;
        obj.y += obj.vy * dt;
        obj.worldX = obj.x;

        var surfaceY = getBeamSurfaceY(obj.x, world.theta);
        obj.heightAboveBeam = Math.max(0, obj.y - surfaceY);

        if (obj.y <= surfaceY) {
          var landedBeamX = clamp(obj.x / cosT, p.BEAM_MIN_X, p.BEAM_MAX_X);
          obj.state = 'resting';
          obj.impactSpeed = Math.abs(obj.vy);
          obj.vy = 0;
          obj.vx = 0;
          obj.x = landedBeamX;
          obj.beamX = landedBeamX;
          obj.worldX = landedBeamX * cosT;
          obj.y = -landedBeamX * sinT;
          obj.heightAboveBeam = 0;
          obj.rotation = world.theta;
          obj.settleTimer = obj.settleDuration;

          pushEvent(world, {
            type: 'land',
            objectId: obj.id,
            tier: obj.tier,
            mass: obj.mass,
            x: obj.x,
            impactSpeed: obj.impactSpeed
          });
        }
      } else if (obj.state === 'resting') {
        obj.beamX = obj.x;
        obj.worldX = obj.x * cosT;
        obj.y = -obj.x * sinT;
        obj.heightAboveBeam = 0;
        obj.rotation = world.theta;
        obj.age += dt;
        if (!obj.expired && obj.age >= obj.lifespan) {
          obj.expired = true;
        }
        if (obj.settleTimer > 0) {
          obj.settleTimer = Math.max(0, obj.settleTimer - dt);
        }
      }
    }
  }

  // Arcade lean: a torque that builds steadily from zero so that, with no
  // drops, the beam tips about world.leanSeconds after a round starts. Under a
  // ramping torque the beam lags by DAMPING_C / SPRING_K seconds, so the ramp
  // is that much steeper. It then swings between +/- LEAN_CAP_FRACTION of the
  // tipping torque, so countering weights need a rethink now and then.
  function stepLean(world, dt) {
    var p = world.params;
    if (!(world.leanSeconds > 0) || world.noFail) {
      world.leanTorque = 0;
      return;
    }
    var tipTorque = p.SPRING_K * p.TIPPING_POINT_RAD;
    var lag = p.SPRING_K > 0 ? p.DAMPING_C / p.SPRING_K : 0;
    var rate = tipTorque / Math.max(world.leanSeconds - lag, 1);
    var cap = tipTorque * (p.LEAN_CAP_FRACTION > 1 ? p.LEAN_CAP_FRACTION : 1.5);
    var dir = world.leanDir < 0 ? -1 : 1;
    var lean = (world.leanTorque || 0) + dir * rate * dt;
    if (Math.abs(lean) >= cap) {
      lean = lean > 0 ? cap : -cap;
      dir = -dir;
    }
    world.leanTorque = lean;
    world.leanDir = dir;
  }

  function stepSingle(world, dt, crowd) {
    var p = world.params;
    var prevZone = world.zone;

    world.elapsed += dt;
    world.ticks += 1;
    stepGroundObjects(world, dt);

    if (world.mode === 'soft_reset') {
      stepSoftReset(world, dt);
    } else {
      // 1. Update falling drops & landing onto current tilted beam
      stepActiveObjects(world, dt);
      stepLean(world, dt);

      // 2. Compute torque and integrate rotational kinematics (symplectic Euler)
      var torque = computeTorque(world, crowd);
      world.objectTorque = torque.objectTorque;
      world.crowdTorque = torque.crowdTorque;
      world.externalTorque = torque.externalTorque;
      world.springTorque = torque.springTorque;
      world.dampingTorque = torque.dampingTorque;
      world.netTorque = torque.netTorque;
      world.alpha = torque.angularAccel;

      world.omega = clamp(world.omega + world.alpha * dt, -p.MAX_ANGULAR_VEL, p.MAX_ANGULAR_VEL);
      world.theta += world.omega * dt;

      // Eliminate subnormal drift when beam is completely still at center
      if (Math.abs(world.theta) < 1e-12 && Math.abs(world.omega) < 1e-12 && Math.abs(world.alpha) < 1e-12) {
        world.theta = 0;
        world.omega = 0;
      }

      // Keep resting objects aligned with newly integrated beam angle
      var cosT = Math.cos(world.theta);
      var sinT = Math.sin(world.theta);
      for (var i = 0; i < world.objects.length; i++) {
        var obj = world.objects[i];
        if (obj.state === 'resting' || obj.state === 'carried') {
          obj.worldX = obj.x * cosT;
          obj.y = -obj.x * sinT;
          obj.rotation = world.theta;
        }
      }

      // 3. Check Tipping Point (|theta| > 18 deg) -> Soft Reset
      if (world.noFail) {
        // Zen: hold the beam short of the tipping point instead of failing
        var cap = p.TIPPING_POINT_RAD * (world.noFailFraction || 0.9);
        if (Math.abs(world.theta) > cap) {
          world.theta = world.theta > 0 ? cap : -cap;
          if (world.omega * world.theta > 0) {
            world.omega = 0;
          }
        }
      } else if (Math.abs(world.theta) > p.TIPPING_POINT_RAD + EPSILON) {
        triggerSoftReset(world, world.theta >= 0 ? 1 : -1);
      }
    }

    // 4. Sync zone state and Golden Mean playtime clock
    syncZoneState(world, prevZone);

    if (world.isGoldenMean) {
      world.playtimeSeconds += dt;
      world.goldenMeanStreak += dt;
      world.clockTicking = true;
    } else {
      world.goldenMeanStreak = 0;
      world.clockTicking = false;
    }
  }

  // crowd (optional): see computeTorque. The caller moves it with Crowd.update.
  function step(world, dt, crowd) {
    if (!world || typeof dt !== 'number' || !isFinite(dt) || dt <= 0) {
      return world;
    }

    world.stepEvents.length = 0;

    if (dt <= MAX_SUBSTEP_DT + EPSILON) {
      stepSingle(world, dt, crowd);
      return world;
    }

    // Substep large manual dt calls so integration stays deterministic and stable
    var substeps = Math.ceil(dt / MAX_SUBSTEP_DT);
    var subDt = dt / substeps;
    for (var i = 0; i < substeps; i++) {
      stepSingle(world, subDt, crowd);
    }

    return world;
  }

  // ---------------------------------------------------------------------------
  // Public Global Namespace Export (classic script, no modules)
  // ---------------------------------------------------------------------------
  Mediocrity.Physics = {
    ZONES: ZONES,
    WEIGHT_TIERS: WEIGHT_TIERS,
    WEIGHT_TIER_ORDER: WEIGHT_TIER_ORDER,
    DEG_TO_RAD: DEG_TO_RAD,
    RAD_TO_DEG: RAD_TO_DEG,

    clamp: clamp,
    easeInOutCubic: easeInOutCubic,
    getWeightTier: getWeightTier,
    getBeamSurfaceY: getBeamSurfaceY,
    createJumpArc: createJumpArc,
    getJumpArcPoint: getJumpArcPoint,
    classifyZone: classifyZone,

    createWorld: createWorld,
    resetWorld: resetWorld,
    canDrop: canDrop,
    dropObject: dropObject,
    placeObject: placeObject,
    removeObject: removeObject,
    pickUpObject: pickUpObject,
    moveCarriedObject: moveCarriedObject,
    dropCarriedObject: dropCarriedObject,
    setDownObject: setDownObject,
    computeTorque: computeTorque,
    triggerSoftReset: triggerSoftReset,
    step: step,
    consumeEvents: consumeEvents
  };
})(typeof window !== 'undefined' ? window : globalThis);
