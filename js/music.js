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
  var RESYNC_SECONDS = 0.15; // stems further apart than this snap back to the first stem (seeks glitch compressed audio, so only fix real drift)
  var RESYNC_INTERVAL = 1;
  var VOLUME_STEP = 0.004; // skip volume writes smaller than this
  var RAD_TO_DEG = 180 / Math.PI;
  var GESTURES = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'keydown'];

  var STORAGE_KEY = 'mediocrity.settings';
  var settings = { musicVolume: 1, sfxVolume: 1, excluded: [] };
  var musicVolume = 1;

  function clamp01(v) {
    return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  }

  function loadSettings() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (data && typeof data === 'object') {
        settings.musicVolume = clamp01(data.musicVolume);
        settings.sfxVolume = clamp01(data.sfxVolume);
        settings.excluded = Array.isArray(data.excluded)
          ? data.excluded.filter(function (id) { return typeof id === 'string'; })
          : [];
      }
    } catch (err) { /* unreadable settings: keep defaults */ }
  }

  function saveSettings() {
    try {
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      }
    } catch (err) { /* storage blocked: settings last for this session only */ }
  }

  function applySettings() {
    musicVolume = settings.musicVolume;
    if (Mediocrity.Audio && typeof Mediocrity.Audio.setVolume === 'function') {
      Mediocrity.Audio.setVolume(settings.sfxVolume);
    }
  }

  function isTrackEnabled(id) {
    return settings.excluded.indexOf(id) < 0;
  }

  // Songs in rotation; if the player excluded them all, every song stays in
  function rotation() {
    var all = (Mediocrity.Songs && Mediocrity.Songs.list) || [];
    var on = all.filter(function (s) { return isTrackEnabled(s.id); });
    return on.length ? on : all;
  }

  Mediocrity.Settings = {
    get: function () {
      return {
        musicVolume: settings.musicVolume,
        sfxVolume: settings.sfxVolume,
        excluded: settings.excluded.slice()
      };
    },
    setMusicVolume: function (v) {
      settings.musicVolume = clamp01(v);
      applySettings();
      saveSettings();
    },
    setSfxVolume: function (v) {
      settings.sfxVolume = clamp01(v);
      applySettings();
      saveSettings();
    },
    isTrackEnabled: isTrackEnabled,
    setTrackEnabled: function (id, on) {
      var i = settings.excluded.indexOf(id);
      if (on && i >= 0) {
        settings.excluded.splice(i, 1);
      } else if (!on && i < 0) {
        settings.excluded.push(id);
      }
      saveSettings();
    },
    rotation: rotation
  };

  loadSettings();

  var muted = Boolean(AUDIO.MUTED);
  var paused = false; // the player pressed pause on the jukebox bar
  var unlocked = false;
  var changeListeners = [];
  var lastLeaderTime = 0;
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
    if (!song || muted || paused || !unlocked) {
      return;
    }
    var leader = stems[0] && stems[0].el;
    stems.forEach(function (stem) {
      if (!stem.el) {
        return;
      }
      if (leader && stem.el !== leader &&
          Math.abs((stem.el.currentTime || 0) - (leader.currentTime || 0)) > RESYNC_SECONDS) {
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
    notifyChange();
    return true;
  }

  function notifyChange() {
    changeListeners.slice().forEach(function (fn) {
      try { fn(); } catch (err) { /* listeners must not break playback */ }
    });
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
      if (!el || el.paused || el.seeking || (typeof el.readyState === 'number' && el.readyState < 3)) {
        continue; // buffering or seeking: another seek would only stall it more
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
        var volume = muted ? 0 : Math.max(0, Math.min(1, stem.gain * LEVEL * musicVolume));
        if (Math.abs(stem.el.volume - volume) > VOLUME_STEP || (volume === 0 && stem.el.volume !== 0)) {
          stem.el.volume = volume;
        }
      }
    });

    // The leader wrapping round means the song finished: move on in rotation
    var leaderEl = stems[0] && stems[0].el;
    if (leaderEl && !leaderEl.paused) {
      var t = leaderEl.currentTime || 0;
      if (t < lastLeaderTime - 1) {
        lastLeaderTime = t;
        next();
        return;
      }
      lastLeaderTime = t;
    }

    resyncTimer += dt;
    if (resyncTimer >= RESYNC_INTERVAL) {
      resyncTimer = 0;
      resync();
    }
  }

  // Moves by `step` songs among those in rotation (wrapping)
  function skip(step) {
    var list = rotation();
    if (!list.length) {
      return false;
    }
    var at = -1;
    for (var i = 0; i < list.length; i++) {
      if (song && list[i].id === song.id) {
        at = i;
      }
    }
    if (at < 0 && step < 0) {
      at = 0;
    }
    lastLeaderTime = 0;
    return load(list[(at + step + list.length) % list.length].id);
  }

  // Picks the song after the current one among those in rotation
  function next() {
    return skip(1);
  }

  function prev() {
    return skip(-1);
  }

  // Jukebox pause, separate from the mute button
  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    if (paused) {
      pauseAll();
    } else {
      playAll();
    }
    notifyChange();
  }

  // Elapsed seconds of the current song (0 when nothing is loaded)
  function position() {
    var el = stems[0] && stems[0].el;
    var t = el && el.currentTime;
    return typeof t === 'number' && isFinite(t) ? t : 0;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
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
    next: next,
    prev: prev,
    stop: stop,
    update: update,
    setMuted: setMuted,
    isMuted: function () { return muted; },
    setPaused: setPaused,
    isPaused: function () { return paused; },
    position: position,
    // Runs fn whenever the song or the pause state changes
    onChange: function (fn) {
      if (typeof fn === 'function') {
        changeListeners.push(fn);
      }
    },
    currentSong: function () { return song ? song.id : null; },
    // Smoothed gains (0..1, before LEVEL and mute) by stem id
    getMix: function () {
      var mix = {};
      stems.forEach(function (stem) { mix[stem.id] = stem.gain; });
      return mix;
    }
  };

  applySettings();
  var firstId = AUDIO.MUSIC_SONG || (Mediocrity.Songs && Mediocrity.Songs.list[0] && Mediocrity.Songs.list[0].id);
  if (!isTrackEnabled(firstId)) {
    var pool = rotation();
    firstId = pool.length ? pool[0].id : firstId;
  }
  load(firstId);
})(typeof window !== 'undefined' ? window : globalThis);
