(function (root) {
  'use strict';

  // Stem music player (Mediocrity.Music). Plays every stem of one song from
  // Mediocrity.Songs in sync and fades each stem with the beam tilt.
  //
  // Uses plain <audio> elements and element.volume, not WebAudio: on file://
  // a MediaElementSource counts as cross-origin and would play silence.
  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config || {};
  var AUDIO = Config.AUDIO || {};

  var LEVEL = typeof AUDIO.MUSIC_LEVEL === 'number' ? AUDIO.MUSIC_LEVEL : 0.5;
  var FADE_SECONDS = typeof AUDIO.MUSIC_FADE_SECONDS === 'number' ? AUDIO.MUSIC_FADE_SECONDS : 0.8;
  var CUT_SECONDS = typeof AUDIO.MUSIC_CUT_SECONDS === 'number' ? AUDIO.MUSIC_CUT_SECONDS : 0.1;
  var CUT_GAIN = 0.001; // targets at or below this are drop-outs and use CUT_SECONDS
  var RESYNC_SECONDS = 0.06; // stems further apart than this snap back to the first stem
  var RESYNC_INTERVAL = 1;
  var VOLUME_STEP = 0.004; // skip volume writes smaller than this
  var RAD_TO_DEG = 180 / Math.PI;
  var GESTURES = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'keydown'];

  var muted = Boolean(AUDIO.MUTED);
  var unlocked = false;
  var song = null;
  var stems = []; // { id, spec, el, gain, target }
  var resyncTimer = 0;

  // Piecewise-linear lookup of a [[deg, gain], ...] curve, clamped at both ends
  function curveGain(curve, deg) {
    if (!curve || !curve.length) {
      return 1;
    }
    if (deg <= curve[0][0]) {
      return curve[0][1];
    }
    for (var i = 1; i < curve.length; i++) {
      var a = curve[i - 1];
      var b = curve[i];
      if (deg <= b[0]) {
        var span = b[0] - a[0];
        var t = span > 0 ? (deg - a[0]) / span : 1;
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return curve[curve.length - 1][1];
  }

  // Target gain of one stem spec for a beam angle in radians
  function stemGain(spec, thetaRad) {
    var deg = Math.abs(thetaRad || 0) * RAD_TO_DEG;
    var curve = thetaRad < 0 ? spec.slackers : spec.overachievers;
    return Math.max(0, Math.min(1, curveGain(curve, deg)));
  }

  function createElement(src) {
    if (typeof root.Audio !== 'function') {
      return null;
    }
    try {
      var el = new root.Audio();
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.src = encodeURI(src);
      return el;
    } catch (err) {
      return null;
    }
  }

  function playAll() {
    if (!song || muted || !unlocked) {
      return;
    }
    var leader = stems[0] && stems[0].el;
    stems.forEach(function (stem) {
      if (!stem.el) {
        return;
      }
      if (leader && stem.el !== leader) {
        try { stem.el.currentTime = leader.currentTime || 0; } catch (err) { /* not seekable yet */ }
      }
      var playing = stem.el.play();
      if (playing && typeof playing.catch === 'function') {
        playing.catch(function () { /* blocked or missing file: stay silent */ });
      }
    });
    resyncTimer = 0;
  }

  function pauseAll() {
    stems.forEach(function (stem) {
      if (stem.el) {
        stem.el.pause();
      }
    });
  }

  function stop() {
    pauseAll();
    stems.forEach(function (stem) {
      if (stem.el) {
        stem.el.removeAttribute('src');
      }
    });
    stems = [];
    song = null;
  }

  // Swaps to another song from Mediocrity.Songs; returns false if unknown
  function load(songId) {
    var library = Mediocrity.Songs;
    var next = library && library.byId(songId);
    if (!next) {
      return false;
    }
    if (song && song.id === next.id) {
      return true;
    }
    stop();
    song = next;
    stems = next.stems.map(function (spec) {
      return { id: spec.id, spec: spec, el: createElement(spec.src), gain: 1, target: 1 };
    });
    playAll();
    return true;
  }

  // Keeps followers within RESYNC_SECONDS of the first stem, across the loop seam
  function resync() {
    var leader = stems[0] && stems[0].el;
    if (!leader || leader.paused) {
      return;
    }
    var duration = leader.duration;
    for (var i = 1; i < stems.length; i++) {
      var el = stems[i].el;
      if (!el || el.paused) {
        continue;
      }
      var drift = el.currentTime - leader.currentTime;
      if (duration > 0 && isFinite(duration)) {
        drift = ((drift + duration * 1.5) % duration) - duration / 2;
      }
      if (Math.abs(drift) > RESYNC_SECONDS) {
        try { el.currentTime = leader.currentTime; } catch (err) { /* not seekable yet */ }
      }
    }
  }

  // Called each fixed step with the beam angle (radians)
  function update(dt, thetaRad) {
    if (!song) {
      return;
    }
    var blend = FADE_SECONDS > 0 ? 1 - Math.exp(-dt / FADE_SECONDS) : 1;
    var cutBlend = CUT_SECONDS > 0 ? 1 - Math.exp(-dt / CUT_SECONDS) : 1;
    stems.forEach(function (stem) {
      stem.target = stemGain(stem.spec, thetaRad);
      // Drop-outs are quick; everything else (including coming back) eases
      var rate = stem.target <= CUT_GAIN ? cutBlend : blend;
      stem.gain += (stem.target - stem.gain) * rate;
      if (stem.target <= CUT_GAIN && stem.gain < CUT_GAIN) {
        stem.gain = 0;
      }
      if (stem.el) {
        var volume = muted ? 0 : Math.max(0, Math.min(1, stem.gain * LEVEL));
        if (Math.abs(stem.el.volume - volume) > VOLUME_STEP || (volume === 0 && stem.el.volume !== 0)) {
          stem.el.volume = volume;
        }
      }
    });

    resyncTimer += dt;
    if (resyncTimer >= RESYNC_INTERVAL) {
      resyncTimer = 0;
      resync();
    }
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (muted) {
      pauseAll();
    } else {
      playAll();
    }
  }

  // Browsers only start media from a user gesture
  function unlock() {
    if (unlocked) {
      return;
    }
    unlocked = true;
    playAll();
  }

  if (typeof root.addEventListener === 'function') {
    GESTURES.forEach(function (type) {
      root.addEventListener(type, unlock, true);
    });
  }

  Mediocrity.Music = {
    curveGain: curveGain,
    stemGain: stemGain,
    load: load,
    stop: stop,
    update: update,
    setMuted: setMuted,
    currentSong: function () { return song ? song.id : null; },
    // Smoothed gains (0..1, before LEVEL and mute) by stem id
    getMix: function () {
      var mix = {};
      stems.forEach(function (stem) { mix[stem.id] = stem.gain; });
      return mix;
    }
  };

  load(AUDIO.MUSIC_SONG || (Mediocrity.Songs && Mediocrity.Songs.list[0] && Mediocrity.Songs.list[0].id));
})(typeof window !== 'undefined' ? window : globalThis);
