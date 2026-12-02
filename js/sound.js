(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config || {};

  // Impact of each material on the wooden plank (character from notes/impact_sounds.md).
  // decay: seconds. tones: damped sines as [Hz, level]; bend: end pitch / start pitch.
  // noise: filtered burst; time: seconds, attack: fade-in for soft materials.
  var MATERIALS = {
    // Warm, dull thud: woody damped sines with a short knock of noise
    wood: { decay: 1.0, tones: [[165, 0.8], [410, 0.25]],
      noise: { filter: 'lowpass', freq: 900, level: 0.5, time: 0.05 } },
    // Clear ringing clank: inharmonic partials
    metal: { decay: 0.2, tones: [[1850, 0.35], [2790, 0.25], [4210, 0.15]],
      noise: { filter: 'highpass', freq: 3000, level: 0.3, time: 0.02 } },
    // Sharp, brittle ringing clink
    glass: { decay: 0.3, tones: [[2300, 0.35], [3720, 0.22], [5480, 0.12]],
      noise: { filter: 'highpass', freq: 5000, level: 0.25, time: 0.015 } },
    // Smooth, crisp ding
    ceramic: { decay: 0.4, tones: [[820, 0.45], [1930, 0.2]],
      noise: { filter: 'bandpass', freq: 2400, level: 0.3, time: 0.025 } },
    // Heavy, deep boom
    stone: { decay: 0.5, tones: [[85, 0.9], [140, 0.4]],
      noise: { filter: 'lowpass', freq: 500, level: 0.7, time: 0.08 } },
    // Soft, swishing dull thud: mostly muffled noise, no ringing
    cloth: { decay: 0.15, tones: [[110, 0.25]],
      noise: { filter: 'lowpass', freq: 450, level: 0.6, time: 0.15, attack: 0.012 } },
    // Thin, crisp crinkle
    paper: { decay: 0.3, tones: [[430, 0.15]],
      noise: { filter: 'bandpass', freq: 2800, level: 0.55, time: 0.3 } },
    // Sharp, brittle snap
    plastic: { decay: 0.25, tones: [[1500, 0.3], [2450, 0.15]],
      noise: { filter: 'bandpass', freq: 3500, level: 0.45, time: 0.03 } },
    // Bouncy: the pitch drops as it gives
    rubber: { decay: 0.6, tones: [[520, 0.5]], bend: 0.45,
      noise: { filter: 'lowpass', freq: 800, level: 0.25, time: 0.04 } },
    // Juicy, soft squish
    fruit: { decay: 0.4, tones: [[380, 0.3]], bend: 0.55,
      noise: { filter: 'bandpass', freq: 700, level: 0.55, time: 0.18, attack: 0.01 } },
    // Bag of stuff: spongy low mush
    soft: { decay: 0.7, tones: [[95, 0.4]], bend: 0.7,
      noise: { filter: 'lowpass', freq: 320, level: 0.6, time: 0.35, attack: 0.02 } }
  };

  // Shared knock of the plank itself, under every material except wood
  var PLANK = { freq: 165, level: 0.25, time: 0.12 };

  var MASTER_LEVEL = 0.4; // keeps the loudest voice (stone) below clipping
  var SILENCE = 0.0001;
  var GESTURES = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'keydown'];

  var muted = Boolean(Config.AUDIO && Config.AUDIO.MUTED);
  var sfxVolume = 1;
  var context = null;
  var master = null;
  var noiseBuffer = null;

  // Browsers only allow audio to start from a user gesture
  function unlock() {
    var AudioContextClass = root.AudioContext || root.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }
    try {
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.value = muted ? 0 : MASTER_LEVEL * sfxVolume;
        master.connect(context.destination);

        noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
        var samples = noiseBuffer.getChannelData(0);
        for (var i = 0; i < samples.length; i++) {
          samples[i] = Math.random() * 2 - 1;
        }
      }
      if (context.state === 'suspended') {
        context.resume();
      }
    } catch (err) {
      // The game stays playable without sound
    }
  }

  // Connects source -> (optional filter) -> envelope -> master and plays it once
  function play(source, filter, level, start, duration, attack) {
    var envelope = context.createGain();
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.linearRampToValueAtTime(level, start + (attack || 0.002));
    envelope.gain.exponentialRampToValueAtTime(SILENCE, start + duration);

    if (filter) {
      source.connect(filter);
      filter.connect(envelope);
    } else {
      source.connect(envelope);
    }
    envelope.connect(master);
    source.start(start);
    source.stop(start + duration);
  }

  function playTone(freq, level, start, duration, bend) {
    var osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (bend) {
      osc.frequency.exponentialRampToValueAtTime(freq * bend, start + duration);
    }
    play(osc, null, level, start, duration);
  }

  // Returns true if a sound was started
  function playImpact(material) {
    var spec = MATERIALS[material];
    if (!spec || muted || !context || context.state !== 'running') {
      return false;
    }
    var now = context.currentTime;

    spec.tones.forEach(function (tone) {
      playTone(tone[0], tone[1], now, spec.decay, spec.bend);
    });
    if (material !== 'wood') {
      playTone(PLANK.freq, PLANK.level, now, PLANK.time);
    }

    var source = context.createBufferSource();
    source.buffer = noiseBuffer;
    var filter = context.createBiquadFilter();
    filter.type = spec.noise.filter;
    filter.frequency.value = spec.noise.freq;
    play(source, filter, spec.noise.level, now, spec.noise.time, spec.noise.attack);

    return true;
  }

  // Called by the HUD mute button; also silences sounds still ringing
  function setMuted(next) {
    muted = Boolean(next);
    if (master) {
      master.gain.value = muted ? 0 : MASTER_LEVEL * sfxVolume;
    }
    if (Mediocrity.Music && typeof Mediocrity.Music.setMuted === 'function') {
      Mediocrity.Music.setMuted(muted);
    }
  }

  // Impact volume 0..1, from the Settings screen
  function setVolume(v) {
    sfxVolume = typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
    if (master && !muted) {
      master.gain.value = MASTER_LEVEL * sfxVolume;
    }
  }

  if (typeof root.addEventListener === 'function') {
    GESTURES.forEach(function (type) {
      root.addEventListener(type, unlock, true);
    });
  }

  Mediocrity.Audio = {
    MATERIALS: MATERIALS,
    playImpact: playImpact,
    setMuted: setMuted,
    setVolume: setVolume
  };
})(typeof window !== 'undefined' ? window : globalThis);
