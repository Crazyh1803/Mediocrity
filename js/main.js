(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  if (!Config) {
    throw new Error('Mediocrity.Config must be loaded before js/main.js');
  }

  // Deterministic LCG PRNG for procedural grain and wood-fiber fallbacks
  function createPrng(seed) {
    var state = seed >>> 0;
    return function nextRandom() {
      state = (1664525 * state + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  // ---------------------------------------------------------------------------
  // Procedural Asset Fallbacks & Graceful Image Loader (file:// compatible)
  // ---------------------------------------------------------------------------
  function createOffscreenCanvas(width, height) {
    var c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }

  function createBackdropFallback() {
    var w = 512;
    var h = 512;
    var c = createOffscreenCanvas(w, h);
    var ctx = c.getContext('2d');
    var p = Config.PALETTE;
    var rand = createPrng(29069256);

    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, p.terracotta);
    grad.addColorStop(0.52, p.oatmeal);
    grad.addColorStop(1.0, p.sage);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle matte gouache grain speckles
    for (var i = 0; i < 2600; i++) {
      var x = rand() * w;
      var y = rand() * h;
      var size = rand() < 0.85 ? 1 : 1.5;
      var light = rand() > 0.5;
      ctx.fillStyle = light
        ? 'rgba(243, 237, 224, ' + (0.04 + rand() * 0.08).toFixed(3) + ')'
        : 'rgba(43, 40, 37, ' + (0.025 + rand() * 0.05).toFixed(3) + ')';
      ctx.fillRect(x, y, size, size);
    }

    // Faint vinyl dust flecks
    for (var j = 0; j < 42; j++) {
      var dx = rand() * w;
      var dy = rand() * h;
      var r = 0.6 + rand() * 1.1;
      ctx.fillStyle = 'rgba(243, 237, 224, ' + (0.14 + rand() * 0.22).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    return c;
  }

  function createWoodGrainFallback() {
    var w = 512;
    var h = 128;
    var c = createOffscreenCanvas(w, h);
    var ctx = c.getContext('2d');
    var p = Config.PALETTE;
    var rand = createPrng(26849169);

    ctx.fillStyle = p.charcoal;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical shading across plank thickness
    var plankGrad = ctx.createLinearGradient(0, 0, 0, h);
    plankGrad.addColorStop(0, 'rgba(244, 201, 122, 0.10)');
    plankGrad.addColorStop(0.35, 'rgba(89, 70, 56, 0.14)');
    plankGrad.addColorStop(1, 'rgba(18, 15, 12, 0.28)');
    ctx.fillStyle = plankGrad;
    ctx.fillRect(0, 0, w, h);

    // Horizontal muted ochre walnut fibers
    for (var i = 0; i < 46; i++) {
      var baseY = (i / 46) * h + (rand() - 0.5) * 4;
      var amp = 1.2 + rand() * 3.2;
      var freq = 0.008 + rand() * 0.015;
      var phase = rand() * Math.PI * 2;
      var isHighlight = rand() > 0.45;

      ctx.strokeStyle = isHighlight
        ? 'rgba(200, 122, 90, ' + (0.08 + rand() * 0.12).toFixed(3) + ')'
        : 'rgba(20, 17, 15, ' + (0.18 + rand() * 0.22).toFixed(3) + ')';
      ctx.lineWidth = 0.8 + rand() * 1.8;

      ctx.beginPath();
      for (var x = 0; x <= w; x += 16) {
        var y = baseY + Math.sin(x * freq + phase) * amp;
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    return c;
  }

  function createGrainOverlay() {
    var size = 192;
    var c = createOffscreenCanvas(size, size);
    var ctx = c.getContext('2d');
    var rand = createPrng(159163);

    for (var i = 0; i < 1200; i++) {
      var x = rand() * size;
      var y = rand() * size;
      var bright = rand() > 0.48;
      ctx.fillStyle = bright
        ? 'rgba(243, 237, 224, ' + (0.025 + rand() * 0.045).toFixed(3) + ')'
        : 'rgba(43, 40, 37, ' + (0.02 + rand() * 0.04).toFixed(3) + ')';
      ctx.fillRect(x, y, 1, 1);
    }

    for (var k = 0; k < 14; k++) {
      ctx.fillStyle = 'rgba(243, 237, 224, ' + (0.08 + rand() * 0.14).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 0.7 + rand() * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    return c;
  }

  function createAssetManager() {
    var entries = {};
    var patternCache = {};
    var listeners = [];
    var grainOverlay = createGrainOverlay();

    function notify(entry) {
      for (var i = 0; i < listeners.length; i++) {
        try {
          listeners[i](entry);
        } catch (err) {
          // Keep asset notifications non-fatal
        }
      }
    }

    function registerImage(key, src, fallbackCanvas) {
      var entry = {
        key: key,
        src: src,
        image: fallbackCanvas,
        rawImage: null,
        fallback: fallbackCanvas,
        status: 'loading',
        loaded: false,
        width: fallbackCanvas.width,
        height: fallbackCanvas.height
      };
      entries[key] = entry;

      if (!src || typeof Image === 'undefined') {
        entry.status = 'fallback';
        return entry;
      }

      // Intentionally omit img.crossOrigin so relative assets load under file://
      var img = new Image();
      img.onload = function () {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          entry.image = img;
          entry.rawImage = img;
          entry.status = 'loaded';
          entry.loaded = true;
          entry.width = img.naturalWidth;
          entry.height = img.naturalHeight;
          Object.keys(patternCache).forEach(function (cacheKey) {
            if (cacheKey.indexOf(key + ':') === 0) {
              delete patternCache[cacheKey];
            }
          });
          notify(entry);
        } else {
          entry.status = 'fallback';
          notify(entry);
        }
      };
      img.onerror = function () {
        entry.image = fallbackCanvas;
        entry.status = 'fallback';
        entry.loaded = false;
        notify(entry);
      };
      img.src = src;

      return entry;
    }

    registerImage('backdrop', Config.ASSETS.backdrop, createBackdropFallback());
    registerImage('woodGrain', Config.ASSETS.woodGrain, createWoodGrainFallback());

    return {
      entries: entries,
      grainOverlay: grainOverlay,
      get: function (key) {
        return entries[key] ? entries[key].image : null;
      },
      getEntry: function (key) {
        return entries[key] || null;
      },
      getBackdrop: function () {
        return entries.backdrop.image;
      },
      getWoodGrain: function () {
        return entries.woodGrain.image;
      },
      getGrainOverlay: function () {
        return grainOverlay;
      },
      getPattern: function (ctx, key, repetition) {
        var source = key === 'grainOverlay' ? grainOverlay : this.get(key);
        if (!source || !ctx) {
          return null;
        }
        var cacheKey = key + ':' + (repetition || 'repeat');
        if (!patternCache[cacheKey]) {
          try {
            patternCache[cacheKey] = ctx.createPattern(source, repetition || 'repeat');
          } catch (err) {
            return null;
          }
        }
        return patternCache[cacheKey];
      },
      onAssetChange: function (fn) {
        if (typeof fn === 'function') {
          listeners.push(fn);
        }
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Responsive Portrait / Landscape Layout & Coordinate Helpers
  // ---------------------------------------------------------------------------
  function computeLayout(viewportWidth, viewportHeight, dpr) {
    var width = Math.max(Config.CANVAS.MIN_WIDTH, viewportWidth || window.innerWidth || 800);
    var height = Math.max(Config.CANVAS.MIN_HEIGHT, viewportHeight || window.innerHeight || 600);
    var safeDpr = Math.max(1, Math.min(dpr || window.devicePixelRatio || 1, Config.CANVAS.MAX_DPR));

    var isPortrait = height > width;
    var preset = isPortrait ? Config.LAYOUT.portrait : Config.LAYOUT.landscape;

    var beamLength = Math.min(
      width * preset.beamWidthRatio,
      height * preset.beamMaxHeightRatio,
      preset.beamMaxPx
    );
    var beamHalfLength = beamLength * 0.5;
    var beamThickness = Math.max(preset.minBeamThickness, Math.round(beamLength * preset.beamThicknessRatio));

    var fulcrumX = width * 0.5;
    var fulcrumY = height * preset.fulcrumYRatio;
    var fulcrumWidth = Math.max(48, Math.round(beamLength * preset.fulcrumWidthRatio));
    var fulcrumHeight = Math.max(54, Math.round(beamLength * preset.fulcrumHeightRatio));
    var groundY = fulcrumY + fulcrumHeight;

    var dropZoneY = height * preset.dropZoneYRatio;
    var levelBarY = height * preset.levelBarYRatio;
    var dockY = height * preset.dockYRatio;
    var safeMargin = Math.max(16, Math.round(Math.min(width, height) * 0.032));
    var scale = beamLength / preset.referenceBeamPx;

    var layout = {
      width: width,
      height: height,
      dpr: safeDpr,
      orientation: isPortrait ? 'portrait' : 'landscape',
      isPortrait: isPortrait,
      scale: scale,
      safeMargin: safeMargin,

      fulcrumX: fulcrumX,
      fulcrumY: fulcrumY,
      fulcrumWidth: fulcrumWidth,
      fulcrumHeight: fulcrumHeight,
      groundY: groundY,

      beamLength: beamLength,
      beamHalfLength: beamHalfLength,
      beamThickness: beamThickness,

      dropZoneY: dropZoneY,
      levelBarY: levelBarY,
      dockY: dockY,

      beamXToScreen: function (normX, thetaRad, verticalOffsetPx) {
        var angle = thetaRad || 0;
        var cosA = Math.cos(angle);
        var sinA = Math.sin(angle);
        var localX = normX * beamHalfLength;
        var localY = -(beamThickness * 0.5) - (verticalOffsetPx || 0);
        return {
          x: fulcrumX + localX * cosA - localY * sinA,
          y: fulcrumY + localX * sinA + localY * cosA
        };
      },

      screenXToBeamX: function (screenX, clampToDropZone) {
        var norm = (screenX - fulcrumX) / beamHalfLength;
        var minX = clampToDropZone ? Config.PHYSICS.DROP_MIN_X : Config.PHYSICS.BEAM_MIN_X;
        var maxX = clampToDropZone ? Config.PHYSICS.DROP_MAX_X : Config.PHYSICS.BEAM_MAX_X;
        if (norm < minX) {
          return minX;
        }
        if (norm > maxX) {
          return maxX;
        }
        return norm;
      }
    };

    return layout;
  }

  // ---------------------------------------------------------------------------
  // Built-in Scaffold Renderer (used until js/renderer.js is added in step 6)
  // ---------------------------------------------------------------------------
  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function renderScaffoldFallback(ctx, layout, state, assets) {
    var p = Config.PALETTE;
    var w = layout.width;
    var h = layout.height;

    // 1. Textured backdrop (preserves vertical terracotta -> oatmeal -> sage gradient)
    var backdrop = assets.getBackdrop();
    if (backdrop) {
      ctx.drawImage(backdrop, 0, 0, w, h);
    } else {
      ctx.fillStyle = p.oatmeal;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle analog grain overlay
    var grainPattern = assets.getPattern(ctx, 'grainOverlay', 'repeat');
    if (grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 2. Soft ground shadow beneath fulcrum & beam
    ctx.save();
    var shadowGrad = ctx.createRadialGradient(
      layout.fulcrumX, layout.groundY + 2, layout.fulcrumWidth * 0.2,
      layout.fulcrumX, layout.groundY + 2, layout.beamHalfLength * 0.88
    );
    shadowGrad.addColorStop(0, 'rgba(43, 40, 37, 0.28)');
    shadowGrad.addColorStop(0.55, 'rgba(43, 40, 37, 0.12)');
    shadowGrad.addColorStop(1, 'rgba(43, 40, 37, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(
      layout.fulcrumX,
      layout.groundY + 2,
      layout.beamHalfLength * 0.88,
      Math.max(10, layout.beamThickness * 0.72),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // 3. Rounded dark walnut fulcrum
    var fw = layout.fulcrumWidth;
    var fh = layout.fulcrumHeight;
    var fx = layout.fulcrumX - fw * 0.5;
    var fy = layout.fulcrumY;
    var woodImg = assets.getWoodGrain();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(fx, layout.groundY - 4);
    ctx.quadraticCurveTo(fx, fy + fh * 0.12, layout.fulcrumX, fy);
    ctx.quadraticCurveTo(fx + fw, fy + fh * 0.12, fx + fw, layout.groundY - 4);
    ctx.quadraticCurveTo(fx + fw, layout.groundY, fx + fw - 6, layout.groundY);
    ctx.lineTo(fx + 6, layout.groundY);
    ctx.quadraticCurveTo(fx, layout.groundY, fx, layout.groundY - 4);
    ctx.closePath();

    ctx.fillStyle = p.charcoal;
    ctx.fill();

    if (woodImg) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.82;
      ctx.drawImage(woodImg, fx - fw * 0.25, fy, fw * 1.5, fh);
      ctx.restore();
    }

    ctx.strokeStyle = p.ink;
    ctx.lineWidth = Math.max(1.8, 2.2 * layout.scale);
    ctx.stroke();
    ctx.restore();

    // 4. Tilting wooden balance beam (gentle idle breath when physics not yet loaded)
    var theta = (state.physics && typeof state.physics.theta === 'number')
      ? state.physics.theta
      : Math.sin(state.elapsed * 0.7) * 0.018;
    ctx.save();
    ctx.translate(layout.fulcrumX, layout.fulcrumY);
    ctx.rotate(theta);

    var bx = -layout.beamHalfLength;
    var by = -layout.beamThickness * 0.5;
    var bw = layout.beamLength;
    var bh = layout.beamThickness;

    drawRoundedRectPath(ctx, bx, by, bw, bh, Math.min(6, bh * 0.3));
    ctx.fillStyle = p.charcoal;
    ctx.fill();

    if (woodImg) {
      ctx.save();
      ctx.clip();
      // Sample a horizontal band from the walnut texture to keep fiber grain crisp
      var srcH = Math.min(woodImg.height, Math.max(64, Math.round(woodImg.width * (bh / bw) * 2.2)));
      var srcY = Math.round((woodImg.height - srcH) * 0.5);
      ctx.drawImage(woodImg, 0, srcY, woodImg.width, srcH, bx, by, bw, bh);

      // Subtle top-edge warm highlight
      var topShine = ctx.createLinearGradient(0, by, 0, by + bh);
      topShine.addColorStop(0, 'rgba(244, 201, 122, 0.14)');
      topShine.addColorStop(0.28, 'rgba(244, 201, 122, 0)');
      topShine.addColorStop(1, 'rgba(20, 17, 14, 0.22)');
      ctx.fillStyle = topShine;
      ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
    }

    ctx.strokeStyle = p.ink;
    ctx.lineWidth = Math.max(1.8, 2.4 * layout.scale);
    ctx.stroke();
    ctx.restore();

    // 5. Subtle Golden Mean dashed amber bracket preview
    var bracketSize = Math.min(layout.beamHalfLength * 0.44, layout.height * 0.26);
    var pulse = 0.68 + 0.32 * Math.sin(state.elapsed * 2.2);
    ctx.save();
    ctx.strokeStyle = p.amber;
    ctx.globalAlpha = 0.55 + 0.3 * pulse;
    ctx.lineWidth = Math.max(2, 2.5 * layout.scale);
    ctx.setLineDash([2, 8]);
    ctx.lineCap = 'round';
    ctx.shadowColor = p.amber;
    ctx.shadowBlur = 12 * pulse;
    ctx.strokeRect(
      layout.fulcrumX - bracketSize * 0.5,
      layout.fulcrumY - bracketSize * 0.62,
      bracketSize,
      bracketSize
    );
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Screen Manager Constants & Menu Copy Fallback (notes/menu_copy.md)
  // ---------------------------------------------------------------------------
  var SCREENS = {
    TITLE: 'title',
    ZEN: 'zen',
    ARCADE: 'arcade',
    SETTINGS: 'settings',
    TRACKS: 'tracks',
    CREDITS: 'credits',
    GAME: 'game'
  };

  var DEFAULT_MENU_COPY = {
    title_zen: 'Zen Mode',
    title_arcade: 'Arcade',
    title_settings: 'Settings',
    title_credits: 'Credits',
    desc_zen: 'Calm and very hard to lose.',
    desc_arcade: 'More commuters, more attention needed.',
    desc_settings: 'Adjust game settings.',
    desc_credits: 'Credits and thank yous.',
    theme_heading: 'Choose a Theme',
    easy: 'Easy',
    easy_desc: 'Simple gameplay.',
    medium: 'Medium',
    medium_desc: 'Balanced gameplay.',
    hard: 'Hard',
    hard_desc: 'Challenging gameplay.',
    music_volume: 'Music Volume',
    sfx_volume: 'SFX Volume',
    background_tracks: 'Background Tracks',
    desc_background_tracks: 'Pick the songs that play.',
    track_off: 'Off',
    now_playing: 'Now playing',
    in_rotation: 'In rotation',
    back: 'Back',
    credits_thanks: 'Thanks for playing!',
    credits_site: 'Visit appsbydan.com',
    credits_donate: 'Buy me a coffee',
    credits_helpers: 'Thanks to our helpers, coming soon.'
  };

  if (!Mediocrity.MenuCopy) {
    Mediocrity.MenuCopy = DEFAULT_MENU_COPY;
  }

  // ---------------------------------------------------------------------------
  // Fixed-Timestep Engine & Application Lifecycle
  // ---------------------------------------------------------------------------
  function createApp() {
    var appEl = typeof document.getElementById === 'function' ? document.getElementById('app') : null;
    var canvas = document.getElementById('game-canvas');
    var hudRoot = document.getElementById('hud-root');
    var screenRoot = typeof document.getElementById === 'function' ? document.getElementById('screen-root') : null;
    if (!canvas) {
      throw new Error('Missing #game-canvas element in index.html');
    }

    var ctx = canvas.getContext('2d', { alpha: false });
    var assets = createAssetManager();

    var state = {
      elapsed: 0,
      ticks: 0,
      running: false,
      paused: false,
      screen: SCREENS.TITLE,
      screenHistory: [],
      screenButtons: [],
      menuFocusIndex: 0,
      menuHoverIndex: -1,
      screenInsets: null,
      mode: null,
      modeOptions: null,
      selectedTier: 'medium',
      muted: Boolean(Config.AUDIO && Config.AUDIO.MUTED),
      playtimeSeconds: 0,
      physics: null,
      crowd: null,
      scheduler: null,
      input: null,
      hud: null
    };

    var layout = computeLayout(window.innerWidth, window.innerHeight, window.devicePixelRatio);
    var resizeListeners = [];
    var screenChangeListeners = [];
    var historyStack = [];
    var booted = false;
    var rafId = null;
    var lastTimestamp = 0;
    var accumulator = 0;

    function getMenuCopy() {
      return Mediocrity.MenuCopy || DEFAULT_MENU_COPY;
    }

    function createBackButton() {
      return { id: 'back', action: 'back', label: getMenuCopy().back, kind: 'back' };
    }

    var screenDefs = {
      title: {
        id: SCREENS.TITLE,
        getButtons: function () {
          var c = getMenuCopy();
          return [
            { id: 'zen', action: 'go', target: SCREENS.ZEN, label: c.title_zen, description: c.desc_zen },
            { id: 'arcade', action: 'go', target: SCREENS.ARCADE, label: c.title_arcade, description: c.desc_arcade },
            { id: 'settings', action: 'go', target: SCREENS.SETTINGS, label: c.title_settings, description: c.desc_settings },
            { id: 'credits', action: 'go', target: SCREENS.CREDITS, label: c.title_credits, description: c.desc_credits }
          ];
        }
      },
      zen: {
        id: SCREENS.ZEN,
        // Theme select: one button per theme, each starts Zen Mode
        getButtons: function () {
          var themes = (Config.ZEN && Config.ZEN.THEMES) || [];
          var buttons = themes.map(function (theme) {
            return {
              id: 'theme-' + theme.id,
              action: 'startMode',
              mode: 'zen',
              options: { theme: theme.id },
              label: theme.label,
              description: theme.description || ''
            };
          });
          buttons.push(createBackButton());
          return buttons;
        }
      },
      arcade: {
        id: SCREENS.ARCADE,
        getButtons: function () {
          var copy = getMenuCopy();
          return Object.keys(Config.ARCADE).map(function (difficulty) {
            return {
              id: difficulty,
              action: 'startMode',
              mode: SCREENS.ARCADE,
              options: { difficulty: difficulty },
              label: copy[difficulty],
              description: copy[difficulty + '_desc']
            };
          });
        }
      },
      settings: {
        id: SCREENS.SETTINGS,
        // Volume rows step 0-100% in 10s (wrapping); track rows toggle rotation
        getButtons: function () {
          var c = getMenuCopy();
          var S = Mediocrity.Settings;
          if (!S) {
            return [createBackButton()];
          }
          var cur = S.get();
          function pct(v) { return Math.round(v * 100) + '%'; }
          function stepped(v) { return (Math.round(v * 10) + 1) % 11 / 10; }
          function refresh() {
            syncScreenState(state.menuFocusIndex);
            if (!state.running) {
              render(0);
            }
          }
          var buttons = [
            {
              id: 'music-volume',
              label: c.music_volume + ': ' + pct(cur.musicVolume),
              onSelect: function () { S.setMusicVolume(stepped(S.get().musicVolume)); refresh(); }
            },
            {
              id: 'sfx-volume',
              label: c.sfx_volume + ': ' + pct(cur.sfxVolume),
              onSelect: function () { S.setSfxVolume(stepped(S.get().sfxVolume)); refresh(); }
            }
          ];
          var songs = (Mediocrity.Songs && Mediocrity.Songs.list) || [];
          if (songs.length) {
            var enabled = songs.filter(function (s) { return S.isTrackEnabled(s.id); }).length;
            buttons.push({
              id: 'background-tracks',
              action: 'go',
              target: SCREENS.TRACKS,
              label: c.background_tracks,
              description: enabled + '/' + songs.length + ' ' + c.in_rotation
            });
          }
          buttons.push(createBackButton());
          return buttons;
        }
      },
      tracks: {
        id: SCREENS.TRACKS,
        // Settings > Background Tracks: one row per song (title, then artist
        // and status); selecting a row toggles it in or out of rotation
        getButtons: function () {
          var c = getMenuCopy();
          var S = Mediocrity.Settings;
          var songs = (Mediocrity.Songs && Mediocrity.Songs.list) || [];
          if (!S) {
            return [createBackButton()];
          }
          var playing = Mediocrity.Music && typeof Mediocrity.Music.currentSong === 'function'
            ? Mediocrity.Music.currentSong()
            : null;
          var buttons = songs.map(function (song) {
            var on = S.isTrackEnabled(song.id);
            var parts = [];
            if (song.artist) {
              parts.push(song.artist);
            }
            parts.push(on ? c.in_rotation : c.track_off);
            if (song.id === playing) {
              parts.push(c.now_playing);
            }
            return {
              id: 'track-' + song.id,
              label: song.title,
              description: parts.join(' · '),
              onSelect: function () {
                var inRotation = songs.filter(function (s) { return S.isTrackEnabled(s.id); });
                // Keep at least one song in rotation
                if (on && inRotation.length <= 1) {
                  return;
                }
                S.setTrackEnabled(song.id, !on);
                syncScreenState(state.menuFocusIndex);
                if (!state.running) {
                  render(0);
                }
              }
            };
          });
          buttons.push(createBackButton());
          return buttons;
        }
      },
      credits: {
        id: SCREENS.CREDITS,
        getButtons: function () {
          var c = getMenuCopy();
          return [
            { id: 'credits-site', label: c.credits_site, href: 'https://appsbydan.com' },
            { id: 'credits-donate', label: c.credits_donate, href: 'https://buymeacoffee.com/appsbydan' },
            createBackButton()
          ];
        }
      },
      game: {
        id: SCREENS.GAME,
        getButtons: function () {
          return [createBackButton()];
        }
      }
    };

    function getButtonsForScreen(screenId) {
      var id = screenId || state.screen;
      var def = screenDefs[id];
      var list = (def && typeof def.getButtons === 'function') ? def.getButtons(state, app) : [];
      var buttons = Array.isArray(list) ? list.slice() : [];
      if (id !== SCREENS.TITLE) {
        var hasBack = buttons.some(function (b) {
          return b && (b.kind === 'back' || b.id === 'back' || b.action === 'back');
        });
        if (!hasBack) {
          buttons.push(createBackButton());
        }
      }
      return buttons;
    }

    function syncScreenState(nextFocusIndex) {
      state.screenHistory = historyStack.map(function (entry) {
        return entry.screen;
      });
      state.screenButtons = getButtonsForScreen(state.screen);
      state.menuHoverIndex = -1;

      var count = state.screenButtons.length;
      if (count > 0) {
        var idx = typeof nextFocusIndex === 'number' ? nextFocusIndex : 0;
        if (idx < 0) {
          idx = 0;
        } else if (idx >= count) {
          idx = count - 1;
        }
        state.menuFocusIndex = idx;
      } else {
        state.menuFocusIndex = -1;
      }

      if (appEl && typeof appEl.setAttribute === 'function') {
        appEl.setAttribute('data-screen', state.screen);
      }
      if (canvas && canvas.style) {
        canvas.style.cursor = state.screen === SCREENS.GAME ? '' : 'default';
      }
      if (Mediocrity.Input && typeof Mediocrity.Input.onScreenChange === 'function') {
        Mediocrity.Input.onScreenChange(state.screen);
      }
      if (Mediocrity.HUD && typeof Mediocrity.HUD.onScreenChange === 'function') {
        Mediocrity.HUD.onScreenChange(state.screen, state.screenButtons, state.menuFocusIndex);
      }
    }

    function notifyScreenChange(nextScreen, prevScreen) {
      for (var i = 0; i < screenChangeListeners.length; i++) {
        try {
          screenChangeListeners[i](nextScreen, prevScreen, state);
        } catch (err) {
          // Keep screen listeners non-fatal
        }
      }
    }

    // The jukebox bar can change the song while Background Tracks is open
    if (Mediocrity.Music && typeof Mediocrity.Music.onChange === 'function') {
      Mediocrity.Music.onChange(function () {
        if (state.screen === SCREENS.TRACKS) {
          syncScreenState(state.menuFocusIndex);
          if (!state.running) {
            render(0);
          }
        }
      });
    }

    var screens = {
      SCREENS: SCREENS,
      getCurrent: function () {
        return state.screen;
      },
      getHistory: function () {
        return historyStack.map(function (entry) {
          return entry.screen;
        });
      },
      canGoBack: function () {
        return state.screen !== SCREENS.TITLE;
      },
      getButtons: function (screenId) {
        return getButtonsForScreen(screenId || state.screen);
      },
      registerScreen: function (id, descriptor) {
        if (!id || typeof id !== 'string') {
          return;
        }
        screenDefs[id] = descriptor || { id: id };
        if (state.screen === id) {
          syncScreenState(state.menuFocusIndex);
          if (!state.running) {
            render(0);
          }
        }
      },
      onChange: function (fn) {
        if (typeof fn === 'function') {
          screenChangeListeners.push(fn);
        }
      },
      go: function (screenId) {
        if (!screenId || !screenDefs[screenId]) {
          return false;
        }
        if (screenId === state.screen) {
          return false;
        }
        var prev = state.screen;
        if (prev === SCREENS.GAME) {
          stop();
        }
        if (screenId === SCREENS.TITLE) {
          historyStack.length = 0;
        } else {
          historyStack.push({ screen: prev, focusIndex: state.menuFocusIndex });
        }
        state.screen = screenId;
        syncScreenState(0);
        notifyScreenChange(screenId, prev);
        if (!state.running) {
          render(0);
        }
        return true;
      },
      back: function () {
        if (state.screen === SCREENS.TITLE) {
          return false;
        }
        var prev = state.screen;
        if (prev === SCREENS.GAME) {
          stop();
        }
        var target = historyStack.length > 0
          ? historyStack.pop()
          : { screen: SCREENS.TITLE, focusIndex: 0 };
        state.screen = target.screen;
        syncScreenState(target.focusIndex);
        notifyScreenChange(state.screen, prev);
        if (!state.running) {
          render(0);
        }
        return true;
      },
      setFocusIndex: function (index) {
        var count = state.screenButtons.length;
        if (count <= 0) {
          state.menuFocusIndex = -1;
          return -1;
        }
        var next = ((index % count) + count) % count;
        state.menuFocusIndex = next;
        if (Mediocrity.HUD && typeof Mediocrity.HUD.focusScreenButton === 'function') {
          Mediocrity.HUD.focusScreenButton(next);
        }
        if (!state.running) {
          render(0);
        }
        return next;
      },
      moveFocus: function (delta) {
        var count = state.screenButtons.length;
        if (count <= 0) {
          return -1;
        }
        var current = state.menuFocusIndex >= 0 ? state.menuFocusIndex : 0;
        var step = delta < 0 ? -1 : 1;
        return screens.setFocusIndex(current + step);
      },
      activateButton: function (index) {
        var buttons = state.screenButtons;
        if (!buttons || buttons.length === 0) {
          return false;
        }
        var idx = typeof index === 'number' ? index : state.menuFocusIndex;
        var btn = buttons[idx];
        if (!btn) {
          return false;
        }
        state.menuFocusIndex = idx;
        if (btn.href) {
          window.open(btn.href, '_blank', 'noopener');
          return true;
        }
        if (typeof btn.onSelect === 'function') {
          btn.onSelect(app, btn);
          return true;
        }
        if (btn.action === 'back') {
          return screens.back();
        }
        if (btn.action === 'go' && btn.target) {
          return screens.go(btn.target, btn.options);
        }
        if (btn.action === 'startMode') {
          return startMode(btn.mode || btn.target, btn.options);
        }
        return false;
      },
      startMode: function (mode, options) {
        return startMode(mode, options);
      }
    };

    function resize() {
      var rect = canvas.parentElement
        ? canvas.parentElement.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight };

      var cssW = Math.max(Config.CANVAS.MIN_WIDTH, Math.round(rect.width || window.innerWidth));
      var cssH = Math.max(Config.CANVAS.MIN_HEIGHT, Math.round(rect.height || window.innerHeight));
      var dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, Config.CANVAS.MAX_DPR));

      var pixelW = Math.round(cssW * dpr);
      var pixelH = Math.round(cssH * dpr);

      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout = computeLayout(cssW, cssH, dpr);

      for (var i = 0; i < resizeListeners.length; i++) {
        try {
          resizeListeners[i](layout);
        } catch (err) {
          // Keep resize hooks resilient
        }
      }

      if (Mediocrity.HUD && typeof Mediocrity.HUD.onResize === 'function') {
        Mediocrity.HUD.onResize(layout);
      }
      if (Mediocrity.Input && typeof Mediocrity.Input.onResize === 'function') {
        Mediocrity.Input.onResize(layout);
      }

      if (booted && !state.running) {
        render(0);
      }
    }

    function initOptionalModules() {
      if (Mediocrity.Physics && typeof Mediocrity.Physics.createWorld === 'function') {
        state.physics = Mediocrity.Physics.createWorld(Config);
      } else if (Mediocrity.Physics && typeof Mediocrity.Physics.init === 'function') {
        state.physics = Mediocrity.Physics.init(Config, state);
      }

      resetCrowd();

      if (Mediocrity.Renderer && typeof Mediocrity.Renderer.init === 'function') {
        Mediocrity.Renderer.init(ctx, assets, Config);
      }

      if (Mediocrity.Input && typeof Mediocrity.Input.init === 'function') {
        state.input = Mediocrity.Input.init(canvas, app);
      }

      if (Mediocrity.HUD && typeof Mediocrity.HUD.init === 'function') {
        state.hud = Mediocrity.HUD.init(hudRoot, app);
      }
    }

    function getArcadeTuning() {
      var difficulty = state.modeOptions && state.modeOptions.difficulty;
      return Object.prototype.hasOwnProperty.call(Config.ARCADE, difficulty)
        ? Config.ARCADE[difficulty]
        : Config.ARCADE.medium;
    }

    // Arcade difficulty sets the beam's pull, damping and tipping angle; any
    // other mode goes back to the Config.PHYSICS values
    function applyBeamTuning(tuning) {
      if (!state.physics || !state.physics.params) {
        return;
      }
      var params = state.physics.params;
      var base = Config.PHYSICS;
      var t = tuning || {};
      var tippingDeg = typeof t.tippingDeg === 'number' ? t.tippingDeg : base.TIPPING_POINT_DEG;
      params.SPRING_K = typeof t.springK === 'number' ? t.springK : base.SPRING_K;
      params.DAMPING_C = typeof t.dampingC === 'number' ? t.dampingC : base.DAMPING_C;
      params.TIPPING_POINT_DEG = tippingDeg;
      params.TIPPING_POINT_RAD = tippingDeg * Math.PI / 180;
      // Without drops the beam tips after about levelSeconds (0 = no lean)
      state.physics.leanSeconds = typeof t.levelSeconds === 'number' ? t.levelSeconds : 0;
    }

    // The world shares the crowd's figures array, so the renderer draws the
    // silhouettes, a soft reset slides them off, and their weight counts once.
    // A few residents start on each half of the plank; commute waves bring
    // more while there is room, and those who arrive stay on the plank. A soft
    // reset keeps the same crowd: waves make up for those who slid off.
    function resetCrowd() {
      if (!Mediocrity.Crowd || !state.physics) {
        return;
      }
      var zen = state.mode === 'zen' && Config.ZEN;
      var tuning;
      if (zen) {
        tuning = {
          waveIntervalScale: zen.WAVE_INTERVAL_SCALE,
          waveSizeMax: zen.WAVE_SIZE_MAX,
          maxFigures: zen.MAX_FIGURES,
          speedScale: zen.SPEED_SCALE
        };
      } else if (state.mode === null || state.mode === SCREENS.ARCADE) {
        tuning = getArcadeTuning();
      }
      // One scheduler per session, so restarts keep what has been shown
      if (!state.scheduler && Mediocrity.Scheduler) {
        state.scheduler = Mediocrity.Scheduler.createScheduler();
      }
      state.crowd = Mediocrity.Crowd.createCrowd({ tuning: tuning, scheduler: state.scheduler });
      Mediocrity.Crowd.populateSides(state.crowd);
      state.physics.crowd = state.crowd.figures;
    }

    // Items lying on the plank, as the plain beam-unit data the crowd reads
    function getPlankObjects(world) {
      if (!world || !world.objects) {
        return [];
      }
      return world.objects.filter(function (obj) {
        return obj.state === 'resting';
      }).map(function (obj) {
        return { id: obj.id, x: obj.x, radius: obj.radiusNorm, mass: obj.mass };
      });
    }

    function findFigure(crowd, id) {
      for (var i = 0; i < crowd.figures.length; i++) {
        if (crowd.figures[i].id === id) {
          return crowd.figures[i];
        }
      }
      return null;
    }

    // Apply the crowd's pick-ups and removals (a carrier has walked off the
    // plank with its item and faded away), then keep each carried item (and
    // its weight) with its carrier
    function syncCarriedObjects(world, crowd) {
      var Physics = Mediocrity.Physics;
      crowd.events.forEach(function (evt) {
        if (evt.type === 'pickup') {
          if (!Physics.pickUpObject(world, evt.objectId, evt.figureId)) {
            Mediocrity.Crowd.dropCarry(crowd, evt.figureId);
          }
        } else if (evt.type === 'remove') {
          Physics.removeObject(world, evt.objectId);
        }
      });
      crowd.events.length = 0;

      world.objects.forEach(function (obj) {
        if (obj.state !== 'carried') {
          return;
        }
        var carrier = findFigure(crowd, obj.carrierId);
        if (!carrier || !carrier.carry || carrier.carry.objectId !== obj.id) {
          Physics.dropCarriedObject(world, obj.id);
        } else {
          Physics.moveCarriedObject(world, obj.id, carrier.x, carrier.offBeam || carrier.state === 'jumping');
        }
      });
      crowd.figures.forEach(function (figure) {
        if (figure.carry && !world.objects.some(function (obj) {
          return obj.id === figure.carry.objectId && obj.state === 'carried';
        })) {
          Mediocrity.Crowd.dropCarry(crowd, figure.id);
        }
      });
    }

    function stepWorld(dt) {
      var world = state.physics;
      var crowd = state.crowd;
      var wasResetting = Boolean(world && world.mode === 'soft_reset');

      // The crowd is held during a soft reset, so nobody new walks onto the beam
      // while it clears.
      if (crowd && !wasResetting) {
        Mediocrity.Crowd.update(crowd, dt, world ? world.theta : 0, getPlankObjects(world));
        syncCarriedObjects(world, crowd);
      } else if (crowd) {
        // Nobody hangs in mid-air, and those leaving finish fading away
        crowd.events.length = 0;
        Mediocrity.Crowd.moveJumpers(crowd, dt);
        syncCarriedObjects(world, crowd);
      }

      Mediocrity.Physics.step(world, dt, crowd);
      playLandingSounds(world);

      if (crowd && world.mode === 'soft_reset') {
        crowd.pending.length = 0; // Drop the rest of any wave in progress
      }
    }

    // stepEvents holds only the latest step's events, so each landing sounds once
    function playLandingSounds(world) {
      if (!Mediocrity.Audio || !Mediocrity.Data) {
        return;
      }
      world.stepEvents.forEach(function (evt) {
        if (evt.type === 'land') {
          Mediocrity.Audio.playImpact(Mediocrity.Data.tiers[evt.tier].material);
        }
      });
    }

    function restart() {
      if (Mediocrity.Physics && typeof Mediocrity.Physics.resetWorld === 'function') {
        Mediocrity.Physics.resetWorld(state.physics);
      }
      resetCrowd();
      if (Mediocrity.Renderer && typeof Mediocrity.Renderer.resetVisualState === 'function') {
        Mediocrity.Renderer.resetVisualState();
      }
      accumulator = 0;
    }

    function fixedUpdate(dt) {
      state.elapsed += dt;
      state.ticks += 1;

      if (Mediocrity.Input && typeof Mediocrity.Input.update === 'function') {
        Mediocrity.Input.update(dt, state, layout);
      }

      if (Mediocrity.Physics) {
        if (typeof Mediocrity.Physics.step === 'function') {
          stepWorld(dt);
        } else if (typeof Mediocrity.Physics.update === 'function') {
          Mediocrity.Physics.update(dt, state);
        }
        if (state.physics && typeof state.physics.playtimeSeconds === 'number') {
          state.playtimeSeconds = state.physics.playtimeSeconds;
        }
      }

      if (Mediocrity.Music && typeof Mediocrity.Music.update === 'function') {
        Mediocrity.Music.update(dt, state.physics ? state.physics.theta : 0);
      }

      if (Mediocrity.HUD && typeof Mediocrity.HUD.update === 'function') {
        Mediocrity.HUD.update(dt, state, layout);
      }
    }

    function render(alpha) {
      ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);

      if (Mediocrity.Renderer && typeof Mediocrity.Renderer.render === 'function') {
        Mediocrity.Renderer.render(ctx, layout, state, assets, alpha);
      } else {
        renderScaffoldFallback(ctx, layout, state, assets);
      }

      if (Mediocrity.HUD && typeof Mediocrity.HUD.render === 'function') {
        Mediocrity.HUD.render(ctx, layout, state, assets, alpha);
      }
    }

    function frame(timestamp) {
      if (!state.running || state.screen !== SCREENS.GAME) {
        stop();
        return;
      }

      if (!lastTimestamp) {
        lastTimestamp = timestamp;
      }

      var rawDt = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;

      if (rawDt < 0) {
        rawDt = 0;
      } else if (rawDt > Config.LOOP.MAX_FRAME_DT) {
        rawDt = Config.LOOP.MAX_FRAME_DT;
      }

      if (!state.paused) {
        accumulator += rawDt;
        var fixedDt = Config.LOOP.FIXED_DT;
        var substeps = 0;

        while (accumulator >= fixedDt && substeps < Config.LOOP.MAX_SUBSTEPS) {
          fixedUpdate(fixedDt);
          accumulator -= fixedDt;
          substeps += 1;
        }

        if (substeps >= Config.LOOP.MAX_SUBSTEPS) {
          accumulator = 0;
        }
      }

      var alpha = accumulator / Config.LOOP.FIXED_DT;
      render(alpha);

      rafId = window.requestAnimationFrame(frame);
    }

    function start() {
      if (state.running || state.screen !== SCREENS.GAME) {
        return false;
      }
      state.running = true;
      lastTimestamp = 0;
      accumulator = 0;
      rafId = window.requestAnimationFrame(frame);
      return true;
    }

    function startMode(mode, options) {
      var hadSession = state.ticks > 0 || state.mode !== null;
      state.mode = mode || 'zen';
      state.modeOptions = options || null;
      var zen = state.mode === 'zen' && Config.ZEN;
      if (state.physics) {
        state.physics.noFail = Boolean(zen && zen.NO_FAIL);
        state.physics.noFailFraction = zen ? zen.MAX_TILT_FRACTION : 0.9;
      }
      applyBeamTuning(state.mode === SCREENS.ARCADE ? getArcadeTuning() : null);
      var needsArcadeCrowd = state.mode === SCREENS.ARCADE && state.crowd &&
        state.crowd.tuning !== getArcadeTuning();
      if (hadSession || zen || needsArcadeCrowd) {
        restart();
      }
      // A song the player excluded in Settings gives way to the next in rotation
      if (Mediocrity.Music && Mediocrity.Settings) {
        var playing = Mediocrity.Music.currentSong();
        if (playing && !Mediocrity.Settings.isTrackEnabled(playing)) {
          Mediocrity.Music.next();
        }
      }
      if (state.screen !== SCREENS.GAME) {
        screens.go(SCREENS.GAME);
      } else {
        syncScreenState(0);
      }
      return start();
    }

    function stop() {
      state.running = false;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        accumulator = 0;
        lastTimestamp = 0;
      } else {
        lastTimestamp = 0;
      }
    }

    var app = {
      canvas: canvas,
      ctx: ctx,
      hudRoot: hudRoot,
      screenRoot: screenRoot,
      config: Config,
      assets: assets,
      state: state,
      screens: screens,
      getLayout: function () {
        return layout;
      },
      onResize: function (fn) {
        if (typeof fn === 'function') {
          resizeListeners.push(fn);
        }
      },
      resize: resize,
      start: start,
      startMode: startMode,
      stop: stop,
      restart: restart,
      stepOnce: function (dt) {
        fixedUpdate(dt || Config.LOOP.FIXED_DT);
      },
      renderNow: function () {
        render(0);
      }
    };

    syncScreenState(0);
    resize();
    initOptionalModules();
    syncScreenState(0);

    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Re-render promptly when asynchronous local images finish loading
    assets.onAssetChange(function () {
      if (booted && !state.running) {
        render(0);
      }
    });

    // Render opening title screen; the game loop starts only when a mode starts
    booted = true;
    render(0);
    return app;
  }

  Mediocrity.Layout = {
    compute: computeLayout
  };

  Mediocrity.Screens = SCREENS;
  Mediocrity.createApp = createApp;

  function boot() {
    if (Mediocrity.app) {
      return;
    }
    Mediocrity.app = createApp();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
