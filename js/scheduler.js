(function (root) {
  'use strict';

  // Shared timing for animations and conversations. Requires config.js (tuning
  // in Config.SCHEDULER). It only says when something may start and which
  // animations to prefer; crowd.js decides who does it, and where.
  //
  // Time is play time: it only passes through update(), which crowd.js calls
  // from its own update. One scheduler lasts a whole session, so what has been
  // shown survives a restart (see main.js).
  //
  // Channels: 'animation' and 'conversation'. After a start, a channel is due
  // again after a random gap of at least MIN_GAP_SEC, averaging AVG_GAP_SEC. It
  // stays due until something actually starts.
  //
  // Animations: each has a cooldown. Play and work share the starts: the side
  // that has had fewer goes next, unless it cannot for SIDE_WAIT_SEC. Unseen
  // animations are preferred only once NEW_ANIMATION_GAP_SEC has passed since
  // the last debut; until then seen ones go first.

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var CHANNELS = { ANIMATION: 'animation', CONVERSATION: 'conversation' };

  // Animated poses and sword fights are the same animation, to a player, as
  // these side actions (names in js/data.js)
  var ALIASES = { meditate: 'meditating', dance: 'dancing', spar: 'sword fighting' };

  var EPSILON = 1e-9;

  function animationId(name) {
    return Object.prototype.hasOwnProperty.call(ALIASES, name) ? ALIASES[name] : name;
  }

  function tuningFor(channel) {
    return channel === CHANNELS.CONVERSATION ? Config.SCHEDULER.CONVERSATION : Config.SCHEDULER.ANIMATION;
  }

  // Uniform from MIN_GAP_SEC to as far above AVG_GAP_SEC as the minimum is below
  function nextGap(scheduler, channel) {
    var tune = tuningFor(channel);
    return tune.MIN_GAP_SEC + scheduler.rng() * 2 * Math.max(0, tune.AVG_GAP_SEC - tune.MIN_GAP_SEC);
  }

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  function createScheduler(options) {
    var opts = options || {};
    var dueAt = {};
    dueAt[CHANNELS.ANIMATION] = Config.SCHEDULER.ANIMATION.FIRST_SEC;
    dueAt[CHANNELS.CONVERSATION] = Config.SCHEDULER.CONVERSATION.FIRST_SEC;
    var sides = {};
    sides[Config.SIDES.FUN] = 0;
    sides[Config.SIDES.WORK] = 0;
    var starts = {};
    starts[CHANNELS.ANIMATION] = 0;
    starts[CHANNELS.CONVERSATION] = 0;
    return {
      rng: typeof opts.rng === 'function' ? opts.rng : Math.random,
      time: 0, // Seconds of play
      dueAt: dueAt,
      starts: starts, // How many have started, by channel
      sides: sides, // Animations started, by Config.SIDES
      shown: {}, // By animation id: the time it last started
      lastDebutAt: -Infinity // When an animation was last shown for the first time
    };
  }

  function update(scheduler, dt) {
    if (typeof dt === 'number' && dt > 0 && isFinite(dt)) {
      scheduler.time += dt;
    }
  }

  function isDue(scheduler, channel) {
    return scheduler.time >= scheduler.dueAt[channel] - EPSILON;
  }

  function started(scheduler, channel) {
    scheduler.starts[channel]++;
    scheduler.dueAt[channel] = scheduler.time + nextGap(scheduler, channel);
  }

  // True if an animation of that task side may start now
  function canAnimate(scheduler, side) {
    if (!isDue(scheduler, CHANNELS.ANIMATION)) {
      return false;
    }
    var other = side === Config.SIDES.FUN ? Config.SIDES.WORK : Config.SIDES.FUN;
    return scheduler.sides[side] <= scheduler.sides[other] ||
      scheduler.time - scheduler.dueAt[CHANNELS.ANIMATION] >= Config.SCHEDULER.SIDE_WAIT_SEC - EPSILON;
  }

  function hasBeenShown(scheduler, name) {
    return Object.prototype.hasOwnProperty.call(scheduler.shown, animationId(name));
  }

  function isCooledDown(scheduler, name) {
    return !hasBeenShown(scheduler, name) ||
      scheduler.time - scheduler.shown[animationId(name)] >= Config.SCHEDULER.ANIMATION_COOLDOWN_SEC - EPSILON;
  }

  // The activities (each with a name) off cooldown, as [preferred, others]
  function rankActivities(scheduler, activities) {
    var seen = [];
    var unseen = [];
    activities.forEach(function (activity) {
      if (isCooledDown(scheduler, activity.name)) {
        (hasBeenShown(scheduler, activity.name) ? seen : unseen).push(activity);
      }
    });
    var debutDue = scheduler.time - scheduler.lastDebutAt >=
      Config.SCHEDULER.NEW_ANIMATION_GAP_SEC - EPSILON;
    var first = debutDue ? unseen : seen;
    var second = debutDue ? seen : unseen;
    return first.length ? [first, second] : [second, first];
  }

  function recordAnimation(scheduler, name, side) {
    if (!hasBeenShown(scheduler, name)) {
      scheduler.lastDebutAt = scheduler.time;
    }
    scheduler.shown[animationId(name)] = scheduler.time;
    scheduler.sides[side]++;
    started(scheduler, CHANNELS.ANIMATION);
  }

  function recordConversation(scheduler) {
    started(scheduler, CHANNELS.CONVERSATION);
  }

  Mediocrity.Scheduler = {
    CHANNELS: CHANNELS,
    createScheduler: createScheduler,
    update: update,
    isDue: isDue,
    canAnimate: canAnimate,
    hasBeenShown: hasBeenShown,
    isCooledDown: isCooledDown,
    rankActivities: rankActivities,
    recordAnimation: recordAnimation,
    recordConversation: recordConversation,
    animationId: animationId
  };
})(typeof window !== 'undefined' ? window : globalThis);
