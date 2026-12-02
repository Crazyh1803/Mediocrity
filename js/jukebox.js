(function (root) {
  'use strict';

  // Jukebox bar (Mediocrity.Jukebox): a small player pinned to the top of the
  // screen on every screen. A scrolling "track. artist - title" readout with
  // an elapsed-time counter, plus previous, play/pause and next buttons.
  //
  // Plain DOM over the canvas. The bar is marked data-interactive so
  // js/input.js never turns a tap on it into a drop.
  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var doc = root.document;

  var TICK_MS = 500;
  var SCROLL_SECONDS_PER_CHAR = 0.28;
  var MIN_SCROLL_SECONDS = 8;
  var SEPARATOR = '   •   ';

  var ICONS = {
    prev: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="2" height="10"/><path d="M14 3v10L5 8z"/></svg>',
    next: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="12" y="3" width="2" height="10"/><path d="M2 3v10l9-5z"/></svg>',
    play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l10-5.5z"/></svg>',
    pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3" width="3" height="10"/><rect x="9.5" y="3" width="3" height="10"/></svg>'
  };

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  // 83.4 -> "01:23"
  function formatTime(seconds) {
    var s = Math.max(0, Math.floor(seconds || 0));
    return pad2(Math.floor(s / 60) % 100) + ':' + pad2(s % 60);
  }

  // What the readout scrolls: "2. Artist - Title" (number = place in the full list)
  function describe(songId) {
    var songs = (Mediocrity.Songs && Mediocrity.Songs.list) || [];
    for (var i = 0; i < songs.length; i++) {
      if (songs[i].id === songId) {
        var song = songs[i];
        var who = song.artist ? song.artist + ' - ' : '';
        return (i + 1) + '. ' + who + song.title;
      }
    }
    return '';
  }

  function create() {
    var Music = Mediocrity.Music;
    if (!doc || typeof doc.createElement !== 'function' || !Music) {
      return null;
    }
    var host = (typeof doc.getElementById === 'function' && doc.getElementById('app')) || doc.body;
    if (!host || typeof host.appendChild !== 'function') {
      return null;
    }

    function make(tag, className) {
      var el = doc.createElement(tag);
      el.className = className;
      return el;
    }

    var bar = make('div', 'jukebox');
    bar.id = 'jukebox';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Music player');
    bar.setAttribute('data-interactive', 'true');

    var buttons = {};
    function addButton(id, label, onPress) {
      var btn = make('button', 'jukebox-btn');
      btn.type = 'button';
      btn.setAttribute('data-jukebox', id);
      btn.setAttribute('aria-label', label);
      btn.title = label;
      btn.addEventListener('click', function () {
        onPress();
        // Hand focus back so Enter/arrow keys keep driving the menus and game
        if (typeof btn.blur === 'function') {
          btn.blur();
        }
      });
      bar.appendChild(btn);
      buttons[id] = btn;
      return btn;
    }

    addButton('prev', 'Previous track', function () {
      Music.prev();
      Music.setPaused(false);
    });
    addButton('play', 'Pause', function () {
      Music.setPaused(!Music.isPaused());
    });
    addButton('next', 'Next track', function () {
      Music.next();
      Music.setPaused(false);
    });
    buttons.prev.innerHTML = ICONS.prev;
    buttons.next.innerHTML = ICONS.next;

    var display = make('div', 'jukebox-display');
    var time = make('span', 'jukebox-time');
    var marquee = make('div', 'jukebox-marquee');
    var scroll = make('div', 'jukebox-scroll');
    var textA = make('span', 'jukebox-text');
    var textB = make('span', 'jukebox-text');
    textB.setAttribute('aria-hidden', 'true');
    scroll.appendChild(textA);
    scroll.appendChild(textB);
    marquee.appendChild(scroll);
    display.appendChild(time);
    display.appendChild(marquee);
    bar.appendChild(display);
    host.appendChild(bar);

    var view = { songId: null, text: '', paused: null, time: '' };

    function refresh() {
      var songId = Music.currentSong();
      if (songId !== view.songId) {
        view.songId = songId;
        view.text = describe(songId);
        textA.textContent = view.text + SEPARATOR;
        textB.textContent = view.text + SEPARATOR;
        scroll.style.animationDuration =
          Math.max(MIN_SCROLL_SECONDS, (view.text.length + SEPARATOR.length) * SCROLL_SECONDS_PER_CHAR) + 's';
        bar.setAttribute('aria-label', 'Music player: ' + view.text);
      }
      var paused = Music.isPaused();
      if (paused !== view.paused) {
        view.paused = paused;
        buttons.play.innerHTML = paused ? ICONS.play : ICONS.pause;
        buttons.play.setAttribute('aria-label', paused ? 'Play' : 'Pause');
        buttons.play.title = paused ? 'Play' : 'Pause';
        bar.className = paused ? 'jukebox is-paused' : 'jukebox';
      }
      var clock = formatTime(Music.position());
      if (clock !== view.time) {
        view.time = clock;
        time.textContent = clock;
      }
    }

    Music.onChange(refresh);
    refresh();
    if (typeof root.setInterval === 'function') {
      root.setInterval(refresh, TICK_MS);
    }

    return {
      el: bar,
      buttons: buttons,
      refresh: refresh,
      getText: function () { return view.text; },
      getTime: function () { return view.time; }
    };
  }

  Mediocrity.Jukebox = {
    formatTime: formatTime,
    describe: describe,
    instance: create()
  };
})(typeof window !== 'undefined' ? window : globalThis);
