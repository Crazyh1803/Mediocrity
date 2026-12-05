// Injected by the Android wrapper before the game's own scripts run.
// The game is unchanged; this only lets the app silence and restore audio
// when the phone leaves or returns to the game (home button, calls, lock).
(function () {
  'use strict';
  if (window.__mediocrityAndroid) {
    return;
  }

  var tracked = [];
  var contexts = [];
  var resumeMedia = [];

  var NativeAudio = window.Audio;
  if (typeof NativeAudio === 'function') {
    var TrackedAudio = function (src) {
      var el = arguments.length ? new NativeAudio(src) : new NativeAudio();
      tracked.push(el);
      return el;
    };
    TrackedAudio.prototype = NativeAudio.prototype;
    window.Audio = TrackedAudio;
  }

  ['AudioContext', 'webkitAudioContext'].forEach(function (name) {
    var Native = window[name];
    if (typeof Native !== 'function') {
      return;
    }
    var Tracked = function (options) {
      var ctx = options === undefined ? new Native() : new Native(options);
      contexts.push(ctx);
      return ctx;
    };
    Tracked.prototype = Native.prototype;
    window[name] = Tracked;
  });

  function allMedia() {
    var list = tracked.slice();
    var dom = document.querySelectorAll ? document.querySelectorAll('audio, video') : [];
    for (var i = 0; i < dom.length; i++) {
      if (list.indexOf(dom[i]) === -1) {
        list.push(dom[i]);
      }
    }
    return list;
  }

  window.__mediocrityAndroid = {
    pause: function () {
      allMedia().forEach(function (el) {
        if (!el.paused) {
          resumeMedia.push(el);
          el.pause();
        }
      });
      contexts.forEach(function (ctx) {
        if (ctx.state === 'running') {
          ctx.__androidSuspended = true;
          ctx.suspend();
        }
      });
    },
    resume: function () {
      var list = resumeMedia;
      resumeMedia = [];
      list.forEach(function (el) {
        var p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {});
        }
      });
      contexts.forEach(function (ctx) {
        if (ctx.__androidSuspended) {
          ctx.__androidSuspended = false;
          ctx.resume();
        }
      });
    },
    // Android Back: go back one menu screen if the game allows it.
    back: function () {
      var app = window.Mediocrity && window.Mediocrity.app;
      var screens = app && app.screens;
      if (screens && typeof screens.canGoBack === 'function' && screens.canGoBack()) {
        screens.back();
        return true;
      }
      return false;
    }
  };
})();
