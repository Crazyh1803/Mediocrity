(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config || {};

  var DEG_TO_RAD = Config.DEG_TO_RAD || (Math.PI / 180);
  var DEFAULT_GOLDEN_RAD = 4.5 * DEG_TO_RAD;
  var DEFAULT_TIPPING_RAD = 18.0 * DEG_TO_RAD;

  var DEFAULT_PALETTE = {
    terracotta: '#C87A5A',
    oatmeal: '#E6DEC8',
    sage: '#8E9B82',
    charcoal: '#2B2825',
    amber: '#F4C97A',
    ink: '#1E1B18',
    walnutMid: '#3D322B',
    walnutGrain: '#594638',
    slate: '#474A48',
    creamLight: '#F3EDE0',
    shadow: 'rgba(43, 40, 37, 0.24)',
    amberGlow: 'rgba(244, 201, 122, 0.55)',
    mist: 'rgba(230, 222, 200, 0.85)'
  };

  // Internal visual smoothing state (non-authoritative; never mutates physics)
  var visualState = {
    initialized: false,
    lastElapsed: -1,
    goldenGlow: 1.0,
    mistIntensity: 0.0,
    stippleTile: null,
    stipplePattern: null,
    dustPoints: null
  };

  // ---------------------------------------------------------------------------
  // Deterministic Helpers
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

  function smoothstep(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function createPrng(seed) {
    var s = seed >>> 0;
    return function next() {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hashUnit(seed) {
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function getPalette(cfg) {
    return (cfg && cfg.PALETTE) ? cfg.PALETTE : (Config.PALETTE || DEFAULT_PALETTE);
  }

  function getGoldenMeanRad(cfg, physics) {
    if (physics && physics.params && typeof physics.params.GOLDEN_MEAN_RAD === 'number') {
      return physics.params.GOLDEN_MEAN_RAD;
    }
    if (cfg && cfg.PHYSICS && typeof cfg.PHYSICS.GOLDEN_MEAN_RAD === 'number') {
      return cfg.PHYSICS.GOLDEN_MEAN_RAD;
    }
    if (Config.PHYSICS && typeof Config.PHYSICS.GOLDEN_MEAN_RAD === 'number') {
      return Config.PHYSICS.GOLDEN_MEAN_RAD;
    }
    return DEFAULT_GOLDEN_RAD;
  }

  function getTippingPointRad(cfg, physics) {
    if (physics && physics.params && typeof physics.params.TIPPING_POINT_RAD === 'number') {
      return physics.params.TIPPING_POINT_RAD;
    }
    if (cfg && cfg.PHYSICS && typeof cfg.PHYSICS.TIPPING_POINT_RAD === 'number') {
      return cfg.PHYSICS.TIPPING_POINT_RAD;
    }
    if (Config.PHYSICS && typeof Config.PHYSICS.TIPPING_POINT_RAD === 'number') {
      return Config.PHYSICS.TIPPING_POINT_RAD;
    }
    return DEFAULT_TIPPING_RAD;
  }

  function ensureDustPoints() {
    if (visualState.dustPoints) {
      return visualState.dustPoints;
    }
    var rand = createPrng(159166);
    var points = [];
    for (var i = 0; i < 48; i++) {
      points.push({
        nx: rand(),
        ny: rand(),
        r: 0.55 + rand() * 1.15,
        alpha: 0.14 + rand() * 0.24,
        phase: rand() * Math.PI * 2
      });
    }
    visualState.dustPoints = points;
    return points;
  }

  function ensureStipplePattern(ctx) {
    if (visualState.stipplePattern) {
      return visualState.stipplePattern;
    }
    if (typeof document === 'undefined' || !document.createElement) {
      return null;
    }
    if (!visualState.stippleTile) {
      var size = 128;
      var tile = document.createElement('canvas');
      tile.width = size;
      tile.height = size;
      var tctx = tile.getContext && tile.getContext('2d');
      if (!tctx) {
        return null;
      }
      var rand = createPrng(842166);
      for (var i = 0; i < 950; i++) {
        var x = rand() * size;
        var y = rand() * size;
        var alpha = 0.04 + rand() * 0.11;
        tctx.fillStyle = 'rgba(30, 27, 24, ' + alpha.toFixed(3) + ')';
        tctx.fillRect(x, y, 1, 1);
      }
      visualState.stippleTile = tile;
    }
    if (ctx && typeof ctx.createPattern === 'function') {
      try {
        visualState.stipplePattern = ctx.createPattern(visualState.stippleTile, 'repeat');
      } catch (err) {
        return null;
      }
    }
    return visualState.stipplePattern;
  }

  // ---------------------------------------------------------------------------
  // Coordinate & State Helpers
  // ---------------------------------------------------------------------------
  function getBeamTopSurfaceOffset(layout) {
    // Matches the center of the 2.5D top plank surface so items sit solidly on the deck
    return layout.beamThickness * 0.43;
  }

  function getObjectScreenPosition(obj, layout, thetaRad) {
    var theta = typeof thetaRad === 'number' ? thetaRad : 0;
    var surfaceOffset = getBeamTopSurfaceOffset(layout);
    var worldX = (typeof obj.worldX === 'number') ? obj.worldX : (obj.x || 0) * Math.cos(theta);
    var worldY = (typeof obj.y === 'number') ? obj.y : -(obj.x || 0) * Math.sin(theta);

    return {
      x: layout.fulcrumX + worldX * layout.beamHalfLength + Math.sin(theta) * surfaceOffset,
      y: layout.fulcrumY - worldY * layout.beamHalfLength - Math.cos(theta) * surfaceOffset
    };
  }

  function isGoldenMeanActive(state, cfg) {
    var physics = state && state.physics ? state.physics : null;
    var theta = physics && typeof physics.theta === 'number' ? physics.theta : 0;
    var goldenRad = getGoldenMeanRad(cfg, physics);
    if (physics && physics.mode === 'soft_reset') {
      return false;
    }
    return Math.abs(theta) <= goldenRad + 1e-9;
  }

  function getTierRadiusPx(tierId, obj, layout) {
    var tiers = Config.WEIGHT_TIERS || {};
    var tierCfg = tiers[tierId];
    var radiusNorm = (obj && typeof obj.radiusNorm === 'number')
      ? obj.radiusNorm
      : (tierCfg ? tierCfg.radiusNorm : 0.062);

    var rawPx = radiusNorm * layout.beamHalfLength;
    var minByTier = tierId === 'heavy' ? 24 : (tierId === 'medium' ? 18 : 13);
    var maxByTier = tierId === 'heavy' ? 46 : (tierId === 'medium' ? 34 : 24);
    return clamp(rawPx, minByTier, maxByTier);
  }

  // ---------------------------------------------------------------------------
  // Layer 1: Backdrop + Analog Grain & Vinyl Dust
  // ---------------------------------------------------------------------------
  function drawBackdrop(ctx, layout, elapsed, assets, palette) {
    var w = layout.width;
    var h = layout.height;
    var backdrop = assets && typeof assets.getBackdrop === 'function' ? assets.getBackdrop() : null;

    if (backdrop) {
      ctx.drawImage(backdrop, 0, 0, w, h);
    } else {
      var grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, palette.terracotta);
      grad.addColorStop(0.52, palette.oatmeal);
      grad.addColorStop(1.0, palette.sage);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle matte analog grain overlay
    var grainPattern = assets && typeof assets.getPattern === 'function'
      ? assets.getPattern(ctx, 'grainOverlay', 'repeat')
      : null;

    if (grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Sparse faint album-cover vinyl dust flecks
    var dust = ensureDustPoints();
    ctx.save();
    for (var i = 0; i < dust.length; i++) {
      var d = dust[i];
      var shimmer = 0.82 + 0.18 * Math.sin(elapsed * 0.7 + d.phase);
      ctx.fillStyle = 'rgba(243, 237, 224, ' + (d.alpha * shimmer).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(d.nx * w, d.ny * h, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Very soft warm edge vignette to frame the illustration
    ctx.save();
    var maxR = Math.hypot(w * 0.5, h * 0.5);
    var vig = ctx.createRadialGradient(w * 0.5, h * 0.48, maxR * 0.48, w * 0.5, h * 0.48, maxR * 1.05);
    vig.addColorStop(0, 'rgba(43, 40, 37, 0)');
    vig.addColorStop(1, 'rgba(43, 40, 37, 0.10)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Layer 2: Soft Grainy Ground Shadow (Tilt-Responsive)
  // ---------------------------------------------------------------------------
  function drawGroundShadow(ctx, layout, theta, tippingRad) {
    var tiltNorm = clamp(theta / (tippingRad || DEFAULT_TIPPING_RAD), -1, 1);
    var shadowCenterX = layout.fulcrumX + tiltNorm * layout.beamHalfLength * 0.08;
    var groundY = layout.groundY + 2;
    var rx = layout.beamHalfLength * 0.90;
    var ry = Math.max(11, layout.beamThickness * 0.78);

    ctx.save();

    // Wide diffused beam cast shadow
    ctx.save();
    ctx.translate(shadowCenterX, groundY);
    ctx.scale(1, ry / rx);
    var grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    grad.addColorStop(0.0, 'rgba(43, 40, 37, 0.28)');
    grad.addColorStop(0.45, 'rgba(43, 40, 37, 0.16)');
    grad.addColorStop(0.82, 'rgba(43, 40, 37, 0.05)');
    grad.addColorStop(1.0, 'rgba(43, 40, 37, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle charcoal stipple texture inside the shadow footprint (matches Base Image.jpg)
    var stipple = ensureStipplePattern(ctx);
    if (stipple) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(shadowCenterX, groundY, rx * 0.88, ry * 0.82, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = stipple;
      ctx.fillRect(shadowCenterX - rx, groundY - ry, rx * 2, ry * 2);
      ctx.restore();
    }

    // Subtle tilt-side darkening when one end dips closer to the ground
    if (Math.abs(tiltNorm) > 0.05) {
      var lowX = layout.fulcrumX + (tiltNorm > 0 ? 1 : -1) * layout.beamHalfLength * 0.56;
      var lowRx = layout.beamHalfLength * 0.36;
      var lowRy = ry * 0.62;
      ctx.save();
      ctx.translate(lowX, groundY);
      ctx.scale(1, lowRy / lowRx);
      var dipGrad = ctx.createRadialGradient(0, 0, lowRx * 0.1, 0, 0, lowRx);
      dipGrad.addColorStop(0, 'rgba(43, 40, 37, ' + (0.14 * Math.abs(tiltNorm)).toFixed(3) + ')');
      dipGrad.addColorStop(1, 'rgba(43, 40, 37, 0)');
      ctx.fillStyle = dipGrad;
      ctx.beginPath();
      ctx.arc(0, 0, lowRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Tight dark ambient occlusion directly under the fulcrum base
    var baseRx = layout.fulcrumWidth * 0.56;
    var baseRy = Math.max(4, layout.beamThickness * 0.24);
    ctx.fillStyle = 'rgba(30, 27, 24, 0.28)';
    ctx.beginPath();
    ctx.ellipse(layout.fulcrumX, groundY - 1, baseRx, baseRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Layer 3: Procedural Wood Stroke Helper & Rounded Dark Wooden Fulcrum
  // ---------------------------------------------------------------------------
  function drawProceduralWoodLines(ctx, x, y, w, h, seed, lineCount, vertical) {
    var rand = createPrng(seed);
    ctx.save();
    for (var i = 0; i < lineCount; i++) {
      var t = (i + 0.5) / lineCount;
      var isWarm = rand() > 0.48;
      ctx.strokeStyle = isWarm
        ? 'rgba(182, 134, 96, ' + (0.08 + rand() * 0.10).toFixed(3) + ')'
        : 'rgba(20, 17, 14, ' + (0.16 + rand() * 0.20).toFixed(3) + ')';
      ctx.lineWidth = 0.8 + rand() * 1.3;
      ctx.beginPath();
      if (!vertical) {
        var baseY = y + t * h;
        var amp = 1.0 + rand() * 2.2;
        var freq = 0.008 + rand() * 0.014;
        var phase = rand() * Math.PI * 2;
        var steps = 14;
        for (var s = 0; s <= steps; s++) {
          var px = x + (s / steps) * w;
          var py = baseY + Math.sin(px * freq + phase) * amp;
          if (s === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
      } else {
        var baseX = x + t * w;
        var vamp = 1.2 + rand() * 2.6;
        var vfreq = 0.03 + rand() * 0.03;
        var vphase = rand() * Math.PI * 2;
        var vsteps = 10;
        for (var vs = 0; vs <= vsteps; vs++) {
          var vpy = y + (vs / vsteps) * h;
          var vpx = baseX + Math.sin(vpy * vfreq + vphase) * vamp;
          if (vs === 0) {
            ctx.moveTo(vpx, vpy);
          } else {
            ctx.lineTo(vpx, vpy);
          }
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function traceFulcrumPath(ctx, layout) {
    var fw = layout.fulcrumWidth;
    var halfW = fw * 0.5;
    var cx = layout.fulcrumX;
    // Tuck crown gently behind beam center so the beam never separates at max tilt
    var topY = layout.fulcrumY + layout.beamThickness * 0.06;
    var bottomY = layout.groundY;
    var h = bottomY - topY;
    var cornerR = Math.min(8, fw * 0.10);

    ctx.beginPath();
    ctx.moveTo(cx - halfW + cornerR, bottomY);
    ctx.quadraticCurveTo(cx - halfW, bottomY, cx - halfW, bottomY - cornerR);
    ctx.bezierCurveTo(
      cx - halfW, topY + h * 0.28,
      cx - halfW * 0.62, topY,
      cx, topY
    );
    ctx.bezierCurveTo(
      cx + halfW * 0.62, topY,
      cx + halfW, topY + h * 0.28,
      cx + halfW, bottomY - cornerR
    );
    ctx.quadraticCurveTo(cx + halfW, bottomY, cx + halfW - cornerR, bottomY);
    ctx.closePath();
  }

  function drawFulcrum(ctx, layout, assets, palette) {
    var woodImg = assets && typeof assets.getWoodGrain === 'function' ? assets.getWoodGrain() : null;
    var fw = layout.fulcrumWidth;
    var cx = layout.fulcrumX;
    var topY = layout.fulcrumY + layout.beamThickness * 0.06;
    var bottomY = layout.groundY;
    var h = bottomY - topY;
    var fx = cx - fw * 0.5;

    ctx.save();
    traceFulcrumPath(ctx, layout);

    // Warm dark walnut base fill
    ctx.fillStyle = '#382E28';
    ctx.fill();

    // Clipped wood grain + carved volumetric shading
    ctx.save();
    ctx.clip();

    if (woodImg) {
      ctx.globalAlpha = 0.78;
      ctx.drawImage(woodImg, fx - fw * 0.3, topY - h * 0.1, fw * 1.6, h * 1.25);
      ctx.globalAlpha = 1;
    } else {
      drawProceduralWoodLines(ctx, fx, topY, fw, h, 314159, 16, true);
    }

    // Subtle left-to-right dome shading matching Base Image.jpg
    var domeGrad = ctx.createLinearGradient(fx, topY, fx + fw, topY + h * 0.35);
    domeGrad.addColorStop(0.0, 'rgba(230, 222, 200, 0.13)');
    domeGrad.addColorStop(0.32, 'rgba(230, 222, 200, 0.02)');
    domeGrad.addColorStop(0.74, 'rgba(30, 27, 24, 0.18)');
    domeGrad.addColorStop(1.0, 'rgba(20, 17, 15, 0.38)');
    ctx.fillStyle = domeGrad;
    ctx.fillRect(fx, topY, fw, h);

    // Subtle cast shadow under the beam across the fulcrum crown
    var crownShadow = ctx.createLinearGradient(0, topY, 0, topY + h * 0.42);
    crownShadow.addColorStop(0.0, 'rgba(20, 17, 14, 0.52)');
    crownShadow.addColorStop(0.55, 'rgba(20, 17, 14, 0.16)');
    crownShadow.addColorStop(1.0, 'rgba(20, 17, 14, 0)');
    ctx.fillStyle = crownShadow;
    ctx.fillRect(fx, topY, fw, h * 0.45);

    // Faint grainy charcoal stipple on the shaded right side of the fulcrum
    var stipple = ensureStipplePattern(ctx);
    if (stipple) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = stipple;
      ctx.fillRect(cx - fw * 0.05, topY, fw * 0.55, h);
    }
    ctx.restore();

    // Crisp hand-drawn dark ink outline
    traceFulcrumPath(ctx, layout);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = clamp(2.2 * layout.scale, 1.8, 3.0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Layer 4: Thick 2.5D Wooden Balance Beam
  // ---------------------------------------------------------------------------
  function traceBeamSilhouette(ctx, hl, topBackY, topFrontY, bottomY, bevelInset, cornerR) {
    ctx.beginPath();
    ctx.moveTo(-hl + bevelInset, topBackY);
    ctx.lineTo(hl - bevelInset, topBackY);
    ctx.lineTo(hl, topFrontY);
    ctx.lineTo(hl, bottomY - cornerR);
    ctx.quadraticCurveTo(hl, bottomY, hl - cornerR, bottomY);
    ctx.lineTo(-hl + cornerR, bottomY);
    ctx.quadraticCurveTo(-hl, bottomY, -hl, bottomY - cornerR);
    ctx.lineTo(-hl, topFrontY);
    ctx.closePath();
  }

  function drawBalanceBeam(ctx, layout, theta, assets, palette) {
    var woodImg = assets && typeof assets.getWoodGrain === 'function' ? assets.getWoodGrain() : null;
    var hl = layout.beamHalfLength;
    var bw = layout.beamLength;
    var bh = layout.beamThickness;

    // 2.5D tabletop perspective matching Base Image.jpg
    var topBackY = -bh * 0.72;
    var topFrontY = -bh * 0.14;
    var bottomY = bh * 0.52;
    var totalH = bottomY - topBackY;
    var bevelInset = Math.min(18, bh * 0.58);
    var cornerR = Math.min(5, bh * 0.22);
    var inkWidth = clamp(2.25 * layout.scale, 1.8, 3.0);

    ctx.save();
    ctx.translate(layout.fulcrumX, layout.fulcrumY);
    ctx.rotate(theta);

    // Base fill & clipped walnut texture
    traceBeamSilhouette(ctx, hl, topBackY, topFrontY, bottomY, bevelInset, cornerR);
    ctx.fillStyle = '#3C322B';
    ctx.fill();

    ctx.save();
    ctx.clip();

    if (woodImg) {
      // Sample a horizontal band from wood_grain.png so grain fibers stay crisp along the plank
      var imgW = woodImg.width || 512;
      var imgH = woodImg.height || 512;
      var srcH = Math.min(imgH, Math.max(88, Math.round(imgW * (totalH / bw) * 2.1)));
      var srcY = Math.round((imgH - srcH) * 0.48);
      ctx.drawImage(woodImg, 0, srcY, imgW, srcH, -hl, topBackY, bw, totalH);
    } else {
      drawProceduralWoodLines(ctx, -hl, topBackY, bw, totalH, 271828, 22, false);
    }

    // Top deck lighter warm studio-light wash
    var topGrad = ctx.createLinearGradient(0, topBackY, 0, topFrontY);
    topGrad.addColorStop(0.0, 'rgba(230, 222, 200, 0.24)');
    topGrad.addColorStop(0.55, 'rgba(230, 222, 200, 0.15)');
    topGrad.addColorStop(1.0, 'rgba(244, 201, 122, 0.09)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(-hl, topBackY, bw, topFrontY - topBackY);

    // Front thickness deeper oiled-walnut shading
    var frontGrad = ctx.createLinearGradient(0, topFrontY, 0, bottomY);
    frontGrad.addColorStop(0.0, 'rgba(28, 23, 19, 0.20)');
    frontGrad.addColorStop(0.45, 'rgba(24, 20, 17, 0.30)');
    frontGrad.addColorStop(1.0, 'rgba(18, 15, 13, 0.44)');
    ctx.fillStyle = frontGrad;
    ctx.fillRect(-hl, topFrontY, bw, bottomY - topFrontY);

    // Subtle hand-drawn wood grain accent strokes to reinforce analog illustration feel
    drawProceduralWoodLines(ctx, -hl, topFrontY, bw, bottomY - topFrontY, 161803, 7, false);

    // Warm bevel highlight along the front-top edge
    ctx.strokeStyle = 'rgba(230, 222, 200, 0.26)';
    ctx.lineWidth = Math.max(1, 1.2 * layout.scale);
    ctx.beginPath();
    ctx.moveTo(-hl + 1, topFrontY + 1);
    ctx.lineTo(hl - 1, topFrontY + 1);
    ctx.stroke();

    // Subtle center-balance walnut notch tick on the front face
    ctx.strokeStyle = 'rgba(244, 201, 122, 0.28)';
    ctx.lineWidth = Math.max(1.2, 1.5 * layout.scale);
    ctx.beginPath();
    ctx.moveTo(0, topFrontY + 2);
    ctx.lineTo(0, bottomY - 2);
    ctx.stroke();

    ctx.restore();

    // Hand-drawn ink divider line between top deck and front edge
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = clamp(1.7 * layout.scale, 1.3, 2.3);
    ctx.beginPath();
    ctx.moveTo(-hl, topFrontY);
    ctx.lineTo(hl, topFrontY);
    ctx.stroke();

    // Outer dark ink outline around the full wooden plank
    traceBeamSilhouette(ctx, hl, topBackY, topFrontY, bottomY, bevelInset, cornerR);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = inkWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Layer 5: Soft-Reset Mist Veil (Calming Oatmeal Dissolve at Low Tip)
  // ---------------------------------------------------------------------------
  function drawSoftResetMist(ctx, layout, physics, elapsed) {
    if (!physics || visualState.mistIntensity <= 0.01) {
      return;
    }

    var dir = (physics.softReset && physics.softReset.direction)
      ? physics.softReset.direction
      : (physics.lastSoftResetSide || (physics.theta >= 0 ? 1 : -1));
    var tipPos = getObjectScreenPosition(
      { worldX: dir * Math.cos(physics.theta), y: -dir * Math.sin(physics.theta) },
      layout,
      physics.theta
    );

    ctx.save();
    var baseAlpha = visualState.mistIntensity;

    // Three overlapping warm oatmeal mist billows near the low tip
    for (var i = 0; i < 3; i++) {
      var drift = Math.sin(elapsed * (0.9 + i * 0.3) + i * 2.1) * 14 * layout.scale;
      var mx = tipPos.x + dir * (24 + i * 38) * layout.scale + drift;
      var my = tipPos.y + (18 + i * 22) * layout.scale;
      var mr = (64 + i * 28) * layout.scale;

      var mGrad = ctx.createRadialGradient(mx, my, mr * 0.12, mx, my, mr);
      mGrad.addColorStop(0.0, 'rgba(230, 222, 200, ' + (0.42 * baseAlpha).toFixed(3) + ')');
      mGrad.addColorStop(0.55, 'rgba(230, 222, 200, ' + (0.18 * baseAlpha).toFixed(3) + ')');
      mGrad.addColorStop(1.0, 'rgba(230, 222, 200, 0)');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Layer 6: Hand-Drawn Everyday Desk Item Shapes (3 Weight Tiers)
  // Origin (0, 0) is bottom-center resting on the wooden beam surface.
  // ---------------------------------------------------------------------------
  function drawItemContactShadow(ctx, halfWidth, height, alpha) {
    if (alpha <= 0.01) {
      return;
    }
    ctx.save();
    ctx.fillStyle = 'rgba(30, 27, 24, ' + alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, halfWidth, height, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStickyNoteAndPaperclip(ctx, r, inkW, palette, shadowAlpha) {
    // Light tier: curled warm sunlit sticky note + metallic charcoal-slate paperclip
    var w = r * 2.15;
    var h = r * 2.02;
    var halfW = w * 0.5;
    var curl = r * 0.42;

    drawItemContactShadow(ctx, halfW * 0.92, Math.max(2.2, r * 0.14), shadowAlpha * 0.26);

    ctx.save();
    // Tiny organic tilt so the sticky note feels hand-placed while rotating with beam
    ctx.rotate(-0.045);

    // Subtle shadow underneath the curled lower-right corner
    ctx.fillStyle = 'rgba(43, 40, 37, 0.22)';
    ctx.beginPath();
    ctx.moveTo(halfW - curl * 1.1, 0);
    ctx.lineTo(halfW + 1.5, 0);
    ctx.lineTo(halfW, -curl * 0.65);
    ctx.closePath();
    ctx.fill();

    // Main sticky note paper body with gentle right-bottom curl
    var noteGrad = ctx.createLinearGradient(-halfW, -h, halfW, 0);
    noteGrad.addColorStop(0.0, '#F8DEA0');
    noteGrad.addColorStop(0.55, palette.amber);
    noteGrad.addColorStop(1.0, '#E0B262');

    ctx.beginPath();
    ctx.moveTo(-halfW, -h);
    ctx.lineTo(halfW, -h);
    ctx.lineTo(halfW, -curl * 0.85);
    ctx.quadraticCurveTo(halfW - curl * 0.22, -curl * 0.12, halfW - curl, 0);
    ctx.lineTo(-halfW, 0);
    ctx.closePath();
    ctx.fillStyle = noteGrad;
    ctx.fill();

    // Top adhesive strip subtle tint
    ctx.fillStyle = 'rgba(200, 122, 90, 0.14)';
    ctx.fillRect(-halfW + 1, -h + 1, w - 2, h * 0.18);

    // Handwritten doodle lines on the sticky note
    ctx.strokeStyle = 'rgba(43, 40, 37, 0.36)';
    ctx.lineWidth = Math.max(1, inkW * 0.55);
    ctx.lineCap = 'round';
    var lineYs = [-h * 0.66, -h * 0.48, -h * 0.30];
    var lineLens = [0.68, 0.54, 0.42];
    for (var i = 0; i < lineYs.length; i++) {
      ctx.beginPath();
      ctx.moveTo(-halfW + w * 0.18, lineYs[i]);
      ctx.lineTo(-halfW + w * (0.18 + lineLens[i]), lineYs[i] + (i === 1 ? -0.6 : 0.4));
      ctx.stroke();
    }

    // Curled corner fold highlight triangle
    ctx.beginPath();
    ctx.moveTo(halfW - curl, 0);
    ctx.quadraticCurveTo(halfW - curl * 0.85, -curl * 0.62, halfW, -curl * 0.85);
    ctx.quadraticCurveTo(halfW - curl * 0.28, -curl * 0.22, halfW - curl, 0);
    ctx.closePath();
    ctx.fillStyle = '#FBE8BE';
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1, inkW * 0.65);
    ctx.stroke();

    // Crisp outer ink outline on sticky note
    ctx.beginPath();
    ctx.moveTo(-halfW, -h);
    ctx.lineTo(halfW, -h);
    ctx.lineTo(halfW, -curl * 0.85);
    ctx.quadraticCurveTo(halfW - curl * 0.22, -curl * 0.12, halfW - curl, 0);
    ctx.lineTo(-halfW, 0);
    ctx.closePath();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = inkW;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Bent-wire metallic paperclip clipped over the upper-left edge
    var clipX = -halfW * 0.46;
    var clipTopY = -h - r * 0.26;
    var clipW = r * 0.44;
    var clipH = r * 0.96;

    function tracePaperclipPath() {
      ctx.beginPath();
      ctx.moveTo(clipX + clipW * 0.28, clipTopY + clipH * 0.82);
      ctx.lineTo(clipX + clipW * 0.28, clipTopY + clipW * 0.48);
      ctx.arc(clipX, clipTopY + clipW * 0.48, clipW * 0.28, 0, Math.PI, true);
      ctx.lineTo(clipX - clipW * 0.28, clipTopY + clipH * 0.92);
      ctx.arc(clipX + clipW * 0.08, clipTopY + clipH * 0.92, clipW * 0.36, Math.PI, 0, true);
      ctx.lineTo(clipX + clipW * 0.44, clipTopY + clipW * 0.44);
      ctx.arc(clipX, clipTopY + clipW * 0.44, clipW * 0.44, 0, Math.PI, true);
      ctx.lineTo(clipX - clipW * 0.44, clipTopY + clipH * 0.42);
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Dark ink casing of the wire
    tracePaperclipPath();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(2.6, inkW * 1.9);
    ctx.stroke();
    // Steel-slate inner wire fill
    tracePaperclipPath();
    ctx.strokeStyle = '#6A6E6B';
    ctx.lineWidth = Math.max(1.3, inkW * 0.92);
    ctx.stroke();
    // Cream metallic glint on top arc
    ctx.beginPath();
    ctx.arc(clipX, clipTopY + clipW * 0.44, clipW * 0.44, Math.PI * 1.15, Math.PI * 1.75);
    ctx.strokeStyle = palette.creamLight;
    ctx.lineWidth = Math.max(0.8, inkW * 0.4);
    ctx.stroke();

    ctx.restore();
  }

  function drawCeramicCoffeeMug(ctx, r, inkW, palette, shadowAlpha, options) {
    // Medium tier: warm oatmeal glazed ceramic coffee mug matching Base Image.jpg
    var bodyW = r * 1.92;
    var halfW = bodyW * 0.5;
    var bodyH = r * 2.12;
    var rimRy = bodyW * 0.16;
    var rimY = -bodyH + rimRy * 0.5;
    var baseRound = r * 0.26;

    drawItemContactShadow(ctx, halfW * 1.08, Math.max(3, r * 0.16), shadowAlpha * 0.34);

    ctx.save();

    // Right-side curved C-handle
    var handleTopY = -bodyH * 0.76;
    var handleBotY = -bodyH * 0.24;
    var handleOutX = halfW + r * 0.56;
    var handleMidY = (handleTopY + handleBotY) * 0.5;

    ctx.beginPath();
    ctx.moveTo(halfW - 2, handleTopY);
    ctx.bezierCurveTo(
      handleOutX + r * 0.08, handleTopY - r * 0.04,
      handleOutX + r * 0.10, handleBotY + r * 0.04,
      halfW - 2, handleBotY
    );
    ctx.lineTo(halfW - 2, handleBotY - r * 0.22);
    ctx.bezierCurveTo(
      handleOutX - r * 0.18, handleBotY - r * 0.16,
      handleOutX - r * 0.18, handleTopY + r * 0.16,
      halfW - 2, handleTopY + r * 0.22
    );
    ctx.closePath();

    var handleGrad = ctx.createLinearGradient(halfW, handleTopY, handleOutX, handleBotY);
    handleGrad.addColorStop(0.0, palette.oatmeal);
    handleGrad.addColorStop(0.6, '#CFC0A8');
    handleGrad.addColorStop(1.0, '#B9A68B');
    ctx.fillStyle = handleGrad;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = inkW;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Main mug body silhouette (flat-bottomed with soft rounded lower corners)
    function traceMugBody() {
      ctx.beginPath();
      ctx.moveTo(-halfW, rimY);
      ctx.lineTo(-halfW, -baseRound);
      ctx.quadraticCurveTo(-halfW, 0, -halfW + baseRound, 0);
      ctx.lineTo(halfW - baseRound, 0);
      ctx.quadraticCurveTo(halfW, 0, halfW, -baseRound);
      ctx.lineTo(halfW, rimY);
      ctx.closePath();
    }

    var bodyGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
    bodyGrad.addColorStop(0.0, '#EDE6D6');
    bodyGrad.addColorStop(0.24, palette.creamLight);
    bodyGrad.addColorStop(0.58, palette.oatmeal);
    bodyGrad.addColorStop(0.86, '#CCBFA8');
    bodyGrad.addColorStop(1.0, '#B8A68D');

    traceMugBody();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Subtle lower-curve ceramic shadow + stipple grain inside mug body
    ctx.save();
    ctx.clip();
    var bottomShade = ctx.createLinearGradient(0, -bodyH * 0.35, 0, 2);
    bottomShade.addColorStop(0, 'rgba(43, 40, 37, 0)');
    bottomShade.addColorStop(1, 'rgba(43, 40, 37, 0.14)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(-halfW, -bodyH, bodyW, bodyH + 2);

    var stipple = ensureStipplePattern(ctx);
    if (stipple) {
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = stipple;
      ctx.fillRect(0, -bodyH, halfW, bodyH);
    }
    ctx.restore();

    // Mug body outer ink stroke (sides + rounded bottom)
    ctx.beginPath();
    ctx.moveTo(-halfW, rimY);
    ctx.lineTo(-halfW, -baseRound);
    ctx.quadraticCurveTo(-halfW, 0, -halfW + baseRound, 0);
    ctx.lineTo(halfW - baseRound, 0);
    ctx.quadraticCurveTo(halfW, 0, halfW, -baseRound);
    ctx.lineTo(halfW, rimY);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = inkW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Elliptical ceramic top rim
    ctx.beginPath();
    ctx.ellipse(0, rimY, halfW, rimRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = palette.creamLight;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = inkW;
    ctx.stroke();

    // Rich dark coffee surface inside the rim
    var coffeeRx = halfW * 0.84;
    var coffeeRy = rimRy * 0.72;
    ctx.beginPath();
    ctx.ellipse(0, rimY + rimRy * 0.14, coffeeRx, coffeeRy, 0, 0, Math.PI * 2);
    var coffeeGrad = ctx.createLinearGradient(-coffeeRx, rimY, coffeeRx, rimY + coffeeRy);
    coffeeGrad.addColorStop(0.0, '#4A3629');
    coffeeGrad.addColorStop(0.55, '#35261E');
    coffeeGrad.addColorStop(1.0, '#261C16');
    ctx.fillStyle = coffeeGrad;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1, inkW * 0.7);
    ctx.stroke();

    // Subtle warm crema highlight crescent
    ctx.beginPath();
    ctx.ellipse(-coffeeRx * 0.22, rimY + rimRy * 0.04, coffeeRx * 0.42, coffeeRy * 0.36, -0.1, Math.PI * 1.1, Math.PI * 1.9);
    ctx.strokeStyle = 'rgba(230, 222, 200, 0.28)';
    ctx.lineWidth = Math.max(1, inkW * 0.65);
    ctx.stroke();

    // Subtle handle-shadow tick on mug side
    ctx.strokeStyle = 'rgba(43, 40, 37, 0.16)';
    ctx.lineWidth = Math.max(1, inkW * 0.6);
    ctx.beginPath();
    ctx.moveTo(halfW - 2, handleMidY - r * 0.16);
    ctx.lineTo(halfW - 2, handleMidY + r * 0.16);
    ctx.stroke();

    // Gentle meditative steam wisps when resting calmly
    var steamAlpha = options && typeof options.steamAlpha === 'number' ? options.steamAlpha : 0;
    var elapsed = options && typeof options.elapsed === 'number' ? options.elapsed : 0;
    var seed = options && typeof options.seed === 'number' ? options.seed : 1;
    if (steamAlpha > 0.02) {
      ctx.save();
      ctx.strokeStyle = 'rgba(243, 237, 224, ' + (0.28 * steamAlpha).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.1, inkW * 0.7);
      ctx.lineCap = 'round';
      for (var s = 0; s < 2; s++) {
        var sx = (s === 0 ? -r * 0.24 : r * 0.20);
        var phase = elapsed * 1.6 + seed * 1.7 + s * 2.4;
        var sway = Math.sin(phase) * r * 0.12;
        var baseSteamY = rimY - rimRy - r * 0.10;
        var steamH = r * (0.48 + s * 0.12);
        ctx.beginPath();
        ctx.moveTo(sx, baseSteamY);
        ctx.quadraticCurveTo(sx + sway, baseSteamY - steamH * 0.5, sx - sway * 0.7, baseSteamY - steamH);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawThickHardcoverManual(ctx, r, inkW, palette, shadowAlpha) {
    // Heavy tier: broad, dense terracotta hardcover desk manual with stacked cream pages
    var w = r * 2.52;
    var halfW = w * 0.5;
    var h = r * 1.18;
    var coverThick = Math.max(4, h * 0.13);
    var spineW = r * 0.34;
    var topLift = h * 0.26;
    var topSkew = r * 0.26;

    // Heavier, wider contact shadow so the manual feels dense and grounded
    drawItemContactShadow(ctx, halfW * 1.04, Math.max(3.5, r * 0.15), shadowAlpha * 0.42);

    ctx.save();

    var frontTopY = -h + topLift;
    var pageTopY = frontTopY + coverThick * 0.85;
    var pageBotY = -coverThick;
    var spineLeftX = -halfW;
    var spineFrontTopX = spineLeftX + r * 0.12;
    var spineRightX = -halfW + spineW;

    // 1. 2.5D top hardcover plane (terracotta linen)
    var topGrad = ctx.createLinearGradient(-halfW, -h, halfW, frontTopY);
    topGrad.addColorStop(0.0, '#D78A69');
    topGrad.addColorStop(0.65, palette.terracotta);
    topGrad.addColorStop(1.0, '#B56B4E');

    ctx.beginPath();
    ctx.moveTo(spineLeftX + topSkew * 0.65, -h);
    ctx.lineTo(halfW - topSkew * 0.35, -h);
    ctx.lineTo(halfW, frontTopY);
    ctx.lineTo(spineFrontTopX, frontTopY);
    ctx.closePath();
    ctx.fillStyle = topGrad;
    ctx.fill();

    // Cream cover label patch on top cover
    ctx.beginPath();
    ctx.moveTo(-halfW * 0.26 + topSkew * 0.35, -h + topLift * 0.24);
    ctx.lineTo(halfW * 0.46 + topSkew * 0.12, -h + topLift * 0.24);
    ctx.lineTo(halfW * 0.42, frontTopY - topLift * 0.22);
    ctx.lineTo(-halfW * 0.30, frontTopY - topLift * 0.22);
    ctx.closePath();
    ctx.fillStyle = palette.oatmeal;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 27, 24, 0.55)';
    ctx.lineWidth = Math.max(0.9, inkW * 0.52);
    ctx.stroke();

    // 2. Stacked creamy oatmeal pages along the front face
    var pageLeftX = spineRightX - 2;
    var pageRightX = halfW - r * 0.08;
    var pageGrad = ctx.createLinearGradient(0, pageTopY, 0, pageBotY);
    pageGrad.addColorStop(0.0, '#F3EDE0');
    pageGrad.addColorStop(0.5, palette.oatmeal);
    pageGrad.addColorStop(1.0, '#D4C7AD');

    ctx.fillStyle = pageGrad;
    ctx.fillRect(pageLeftX, pageTopY, pageRightX - pageLeftX, pageBotY - pageTopY);

    // Hand-drawn horizontal page ruling lines
    ctx.strokeStyle = 'rgba(43, 40, 37, 0.34)';
    ctx.lineWidth = Math.max(0.85, inkW * 0.45);
    var pageCount = 4;
    for (var p = 1; p <= pageCount; p++) {
      var py = pageTopY + ((pageBotY - pageTopY) * p) / (pageCount + 1);
      ctx.beginPath();
      ctx.moveTo(pageLeftX + 2, py);
      ctx.lineTo(pageRightX - 2, py);
      ctx.stroke();
    }

    // Top-cover overhang lip along front edge
    ctx.fillStyle = '#B86B4D';
    ctx.fillRect(spineRightX - 1, frontTopY, halfW - spineRightX + 1, coverThick * 0.9);

    // Bottom hardcover board resting solidly on beam
    ctx.fillStyle = '#9D573D';
    ctx.fillRect(spineRightX - 1, pageBotY, halfW - spineRightX + 1, coverThick);

    // 3. Rounded heavy terracotta-walnut spine on the left
    var spineGrad = ctx.createLinearGradient(spineLeftX, 0, spineRightX, 0);
    spineGrad.addColorStop(0.0, '#854630');
    spineGrad.addColorStop(0.45, '#A95E43');
    spineGrad.addColorStop(1.0, '#965038');

    ctx.beginPath();
    ctx.moveTo(spineRightX, frontTopY);
    ctx.lineTo(spineFrontTopX, frontTopY);
    ctx.quadraticCurveTo(spineLeftX - r * 0.08, (frontTopY + 0) * 0.5, spineLeftX + r * 0.10, 0);
    ctx.lineTo(spineRightX, 0);
    ctx.closePath();
    ctx.fillStyle = spineGrad;
    ctx.fill();

    // Two debossed golden-amber spine bands
    ctx.strokeStyle = palette.amber;
    ctx.lineWidth = Math.max(1.5, inkW * 0.9);
    ctx.beginPath();
    ctx.moveTo(spineLeftX + r * 0.06, frontTopY + (0 - frontTopY) * 0.28);
    ctx.lineTo(spineRightX - 2, frontTopY + (0 - frontTopY) * 0.28);
    ctx.moveTo(spineLeftX + r * 0.06, frontTopY + (0 - frontTopY) * 0.72);
    ctx.lineTo(spineRightX - 2, frontTopY + (0 - frontTopY) * 0.72);
    ctx.stroke();

    // 4. Crisp dark ink outlines defining cover, spine, and page block
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = inkW;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Top cover outline
    ctx.beginPath();
    ctx.moveTo(spineLeftX + topSkew * 0.65, -h);
    ctx.lineTo(halfW - topSkew * 0.35, -h);
    ctx.lineTo(halfW, frontTopY);
    ctx.lineTo(spineFrontTopX, frontTopY);
    ctx.closePath();
    ctx.stroke();

    // Front spine + boards + page edges
    ctx.beginPath();
    ctx.moveTo(spineFrontTopX, frontTopY);
    ctx.quadraticCurveTo(spineLeftX - r * 0.08, frontTopY * 0.5, spineLeftX + r * 0.10, 0);
    ctx.lineTo(halfW, 0);
    ctx.lineTo(halfW, pageBotY);
    ctx.lineTo(pageRightX, pageBotY);
    ctx.lineTo(pageRightX, pageTopY);
    ctx.lineTo(halfW, pageTopY);
    ctx.lineTo(halfW, frontTopY);
    ctx.stroke();

    // Vertical spine crease divider
    ctx.beginPath();
    ctx.moveTo(spineRightX, frontTopY);
    ctx.lineTo(spineRightX, 0);
    ctx.stroke();

    // Bottom page seam line
    ctx.lineWidth = Math.max(1, inkW * 0.72);
    ctx.beginPath();
    ctx.moveTo(spineRightX, pageTopY);
    ctx.lineTo(pageRightX, pageTopY);
    ctx.moveTo(spineRightX, pageBotY);
    ctx.lineTo(pageRightX, pageBotY);
    ctx.stroke();

    // 5. Amber silk bookmark ribbon peeking out in front of the right page edge
    var ribX = halfW - r * 0.44;
    var ribW = r * 0.22;
    var ribY = pageTopY + (pageBotY - pageTopY) * 0.42;
    var ribBot = Math.min(2, coverThick * 0.35);
    ctx.beginPath();
    ctx.moveTo(ribX, ribY);
    ctx.lineTo(ribX + ribW, ribY);
    ctx.lineTo(ribX + ribW, ribBot);
    ctx.lineTo(ribX + ribW * 0.5, ribBot - r * 0.13);
    ctx.lineTo(ribX, ribBot);
    ctx.closePath();
    ctx.fillStyle = palette.amber;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1, inkW * 0.65);
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.restore();
  }

  function drawItemShape(ctx, tierId, radiusPx, options) {
    var opts = options || {};
    var palette = opts.palette || getPalette();
    var scale = typeof opts.scale === 'number' ? opts.scale : 1;
    var inkW = clamp(2.0 * scale, 1.4, 2.7);
    var shadowAlpha = typeof opts.shadowAlpha === 'number' ? opts.shadowAlpha : 1.0;

    if (tierId === 'light') {
      drawStickyNoteAndPaperclip(ctx, radiusPx, inkW, palette, shadowAlpha);
    } else if (tierId === 'heavy') {
      drawThickHardcoverManual(ctx, radiusPx, inkW, palette, shadowAlpha);
    } else {
      drawCeramicCoffeeMug(ctx, radiusPx, inkW, palette, shadowAlpha, opts);
    }
  }

  // ---------------------------------------------------------------------------
  // Object Effects: Falling Air Streaks, Landing Settle Puffs, Soft-Reset Mist
  // ---------------------------------------------------------------------------
  function drawFallingStreaks(ctx, screenX, screenY, r, vy) {
    var speed = Math.abs(vy || 0);
    if (speed < 0.08) {
      return;
    }
    var len = clamp(speed * 26, 12, 68);
    var streakAlpha = clamp(speed * 0.24, 0.08, 0.28);

    ctx.save();
    var offsets = [-r * 0.78, -r * 0.24, r * 0.34, r * 0.80];
    var topY = screenY - r * 1.95;

    for (var i = 0; i < offsets.length; i++) {
      var sx = screenX + offsets[i];
      var sLen = len * (i % 2 === 0 ? 1.0 : 0.72);
      var grad = ctx.createLinearGradient(sx, topY, sx, topY - sLen);
      grad.addColorStop(0, 'rgba(243, 237, 224, ' + streakAlpha.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(243, 237, 224, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, topY);
      ctx.lineTo(sx, topY - sLen);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLandingDustPuffs(ctx, r, settleProgress, impactSpeed) {
    // settleProgress goes 0 (just landed) -> 1 (settled)
    var fade = 1 - smoothstep(settleProgress);
    if (fade <= 0.02) {
      return;
    }
    var strength = clamp((impactSpeed || 1.0) / 1.6, 0.5, 1.35);
    var spread = r * (0.45 + settleProgress * 1.15 * strength);

    ctx.save();
    for (var side = -1; side <= 1; side += 2) {
      for (var k = 0; k < 2; k++) {
        var px = side * (spread * (0.72 + k * 0.34));
        var py = -(2 + settleProgress * (6 + k * 5) * strength);
        var pr = Math.max(1.5, r * (0.14 - k * 0.04) * (0.6 + settleProgress * 0.6));
        ctx.fillStyle = 'rgba(243, 237, 224, ' + (0.38 * fade * (k === 0 ? 1 : 0.7)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSlidingWisps(ctx, r, slideVel, alpha) {
    var speed = Math.abs(slideVel || 0);
    if (speed < 0.1 || alpha <= 0.05) {
      return;
    }
    var trailDir = slideVel > 0 ? -1 : 1;
    var len = clamp(speed * 22, 8, 36);

    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < 2; i++) {
      var y = -(r * (0.28 + i * 0.42));
      var x0 = trailDir * r * 0.85;
      var x1 = x0 + trailDir * len * (1 - i * 0.25);
      var grad = ctx.createLinearGradient(x0, y, x1, y);
      grad.addColorStop(0, 'rgba(230, 222, 200, ' + (0.34 * alpha).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(230, 222, 200, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDissolveMistPuff(ctx, r, rawAlpha) {
    // Peaks mid-fade as the item glides off the beam into warm oatmeal mist
    var dissolve = 1 - clamp(rawAlpha, 0, 1);
    if (dissolve <= 0.02 || rawAlpha <= 0.01) {
      return;
    }
    var mistStrength = Math.sin(dissolve * Math.PI) * 0.65;
    var puffR = r * (1.15 + dissolve * 1.15);

    ctx.save();
    var grad = ctx.createRadialGradient(0, -r * 0.7, puffR * 0.1, 0, -r * 0.7, puffR);
    grad.addColorStop(0.0, 'rgba(230, 222, 200, ' + mistStrength.toFixed(3) + ')');
    grad.addColorStop(0.6, 'rgba(230, 222, 200, ' + (mistStrength * 0.45).toFixed(3) + ')');
    grad.addColorStop(1.0, 'rgba(230, 222, 200, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -r * 0.7, puffR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawObjects(ctx, layout, physics, elapsed, palette) {
    if (!physics || !physics.objects || physics.objects.length === 0) {
      return;
    }

    var theta = typeof physics.theta === 'number' ? physics.theta : 0;

    for (var i = 0; i < physics.objects.length; i++) {
      var obj = physics.objects[i];
      if (!obj) {
        continue;
      }

      var rawAlpha = typeof obj.alpha === 'number' ? clamp(obj.alpha, 0, 1) : 1;
      if (rawAlpha <= 0.004) {
        continue;
      }

      var r = getTierRadiusPx(obj.tier, obj, layout);
      if (obj.state === 'carried' && drawCarriedObject(ctx, layout, physics, obj, r, elapsed, palette)) {
        continue;
      }
      var pos = getObjectScreenPosition(obj, layout, theta);

      // Motion streaks behind falling objects (echoing the falling cassette in Base Image.jpg)
      if (obj.state === 'falling') {
        drawFallingStreaks(ctx, pos.x, pos.y, r, obj.vy);
      }

      // Compute clean rotation: gentle natural drop angle while falling, locked to beam on land
      var drawRot = typeof obj.rotation === 'number' ? obj.rotation : theta;
      if (obj.state === 'falling') {
        var tiltSeed = (hashUnit(obj.id || (i + 1)) - 0.5) * 0.16;
        var approach = 1 - clamp((obj.heightAboveBeam || 0) / 0.22, 0, 1);
        drawRot = tiltSeed * (1 - approach) + theta * approach;
      }

      // Clean damped squash-and-stretch settle upon landing (no jitter)
      var scaleX = 1;
      var scaleY = 1;
      var settleProgress = 1;
      if (obj.state === 'resting' && obj.settleTimer > 0 && obj.settleDuration > 0) {
        settleProgress = clamp(1 - (obj.settleTimer / obj.settleDuration), 0, 1);
        var impactFactor = clamp((obj.impactSpeed || 1.0) / 1.75, 0.45, 1.3);
        var tierSquash = obj.tier === 'heavy' ? 0.085 : (obj.tier === 'light' ? 0.11 : 0.13);
        var pulseCurve = Math.sin(settleProgress * Math.PI) * Math.exp(-1.9 * settleProgress);
        var squash = pulseCurve * tierSquash * impactFactor;
        scaleX = 1 + squash;
        scaleY = 1 - squash;
      }

      // Smooth fade alpha & slight soft mist expansion during soft reset
      var drawAlpha = obj.state === 'sliding' ? smoothstep(rawAlpha) : rawAlpha;
      var mistExpand = (obj.state === 'sliding' && obj.offBeam) ? (1 + (1 - drawAlpha) * 0.06) : 1;

      // Contact shadow strength: none in mid-air or off-beam, slightly reduced while sliding
      var shadowAlpha = 1.0;
      if (obj.state === 'falling' || obj.offBeam) {
        shadowAlpha = 0;
      } else if (obj.state === 'sliding') {
        shadowAlpha = 0.55 * drawAlpha;
      }

      var steamAlpha = (obj.tier === 'medium' && obj.state === 'resting' && rawAlpha > 0.85) ? 1 : 0;

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(drawRot);

      if (obj.state === 'resting' && obj.settleTimer > 0 && obj.settleDuration > 0) {
        drawLandingDustPuffs(ctx, r, settleProgress, obj.impactSpeed);
      }

      if (obj.state === 'sliding' && !obj.offBeam) {
        drawSlidingWisps(ctx, r, obj.slideVel, drawAlpha);
      }

      ctx.save();
      ctx.globalAlpha = drawAlpha;
      ctx.scale(scaleX * mistExpand, scaleY * mistExpand);
      drawItemShape(ctx, obj.tier, r, {
        palette: palette,
        scale: layout.scale,
        shadowAlpha: shadowAlpha,
        steamAlpha: steamAlpha,
        elapsed: elapsed,
        seed: obj.id || (i + 1)
      });
      ctx.restore();

      if (obj.state === 'sliding' && rawAlpha < 0.99) {
        drawDissolveMistPuff(ctx, r, rawAlpha);
      }

      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // 8-bit dissolve, for figures jumping off the plank
  // ---------------------------------------------------------------------------
  var pixelCanvas = null;

  // How far a jumper has dissolved (0 whole, 1 gone), or null if not jumping
  function getDissolve(person) {
    if (!person || person.state !== 'jumping' || !person.jump) {
      return null;
    }
    var duration = person.jump.arc.duration > 0 ? person.jump.arc.duration : 1;
    return clamp((person.jump.elapsed / duration - 0.1) / 0.85, 0, 1);
  }

  function getPixelBlockPx(h) {
    return Math.max(2, Math.round(h / 11));
  }

  // Draw paint(target) as square pixels of side block, a growing share of which
  // (dissolve) are missing. box is the area painted, around the current origin.
  // False if there is no offscreen canvas to read back (nothing is then drawn)
  function drawDissolved(ctx, box, block, dissolve, seed, paint) {
    if (typeof document === 'undefined' || !document.createElement) {
      return false;
    }
    pixelCanvas = pixelCanvas || document.createElement('canvas');
    var cols = Math.ceil(box.width / block);
    var rows = Math.ceil(box.height / block);
    pixelCanvas.width = cols; // Also clears it
    pixelCanvas.height = rows;
    var small = pixelCanvas.getContext && pixelCanvas.getContext('2d', { willReadFrequently: true });
    if (!small || !small.getImageData) {
      return false;
    }
    small.save();
    small.scale(1 / block, 1 / block);
    small.translate(-box.left, -box.top);
    paint(small);
    small.restore();
    var image = small.getImageData(0, 0, cols, rows);
    if (!image || !image.data) {
      return false;
    }
    var data = image.data;
    var gone = Math.floor(dissolve * 16) / 16; // Pixels drop out in steps
    ctx.save();
    for (var row = 0; row < rows; row++) {
      for (var col = 0; col < cols; col++) {
        var i = (row * cols + col) * 4;
        if (data[i + 3] < 80 || hashUnit(seed + col * 0.731 + row * 1.913) < gone) {
          continue;
        }
        ctx.fillStyle = 'rgb(' + data[i] + ',' + data[i + 1] + ',' + data[i + 2] + ')';
        ctx.fillRect(box.left + col * block, box.top + row * block, block, block);
      }
    }
    ctx.restore();
    return true;
  }

  // A carried item, held overhead by its carrier. False if the carrier is not
  // in the crowd (the item is then drawn where it lies)
  function drawCarriedObject(ctx, layout, physics, obj, r, elapsed, palette) {
    var carrier = null;
    for (var i = 0; i < (physics.crowd || []).length; i++) {
      if (physics.crowd[i] && physics.crowd[i].id === obj.carrierId) {
        carrier = physics.crowd[i];
      }
    }
    if (!carrier) {
      return false;
    }
    var h = getFigureHeight(layout);
    var theta = typeof physics.theta === 'number' ? physics.theta : 0;
    var place = getCrowdPlacement(carrier, layout, theta, h, physics);
    var size = r * CARRIED_ITEM_SCALE;
    ctx.save();
    // Fades away with its carrier as it walks off the plank
    ctx.globalAlpha = smoothstep(typeof carrier.alpha === 'number' ? clamp(carrier.alpha, 0, 1) : 1);
    ctx.translate(place.x, place.y);
    ctx.rotate(place.rotation);
    // Resting on the raised hands, just above the head
    ctx.translate(0, -h * 1.02);
    function paint(target) {
      drawItemShape(target, obj.tier, size, {
        palette: palette,
        scale: layout.scale,
        shadowAlpha: 0,
        steamAlpha: 0,
        elapsed: elapsed,
        seed: obj.id
      });
    }
    // A jumper's item breaks up into pixels with it
    var dissolve = getDissolve(carrier);
    var drawn = false;
    if (dissolve !== null) {
      var fade = ctx.globalAlpha;
      ctx.globalAlpha = 1;
      drawn = drawDissolved(ctx, { left: -size * 2, top: -size * 3, width: size * 4, height: size * 4 },
        getPixelBlockPx(h), dissolve, carrier.id || 1, paint);
      if (!drawn) {
        ctx.globalAlpha = fade;
      }
    }
    if (!drawn) {
      paint(ctx);
    }
    ctx.restore();
    return true;
  }

  // Translucent ghostly drop-preview along the top drop-zone with subtle alignment guide
  function drawAimPreview(ctx, layout, state, palette) {
    var input = state && state.input ? state.input : null;
    var physics = state && state.physics ? state.physics : null;
    if (!input || (physics && physics.mode !== 'active') || (state && state.paused)) {
      return;
    }

    var isVisibleFlag = Boolean(input.isAiming || input.showPreview || input.active);
    var previewAlpha = (typeof input.previewAlpha === 'number' && isFinite(input.previewAlpha))
      ? clamp(input.previewAlpha, 0, 1)
      : (isVisibleFlag ? 1.0 : 0.0);

    if (previewAlpha <= 0.01) {
      return;
    }

    var aimX = null;
    if (typeof input.previewX === 'number' && isFinite(input.previewX)) {
      aimX = input.previewX;
    } else if (typeof input.aimX === 'number' && isFinite(input.aimX)) {
      aimX = input.aimX;
    }
    if (aimX === null) {
      return;
    }

    var elapsed = (state && typeof state.elapsed === 'number') ? state.elapsed : 0;
    var theta = physics && typeof physics.theta === 'number' ? physics.theta : 0;
    var tierId = input.selectedTier || (state && state.selectedTier) || 'medium';
    var r = getTierRadiusPx(tierId, null, layout);

    var physParams = (physics && physics.params) ? physics.params : (Config.PHYSICS || {});
    var dropMinX = typeof physParams.DROP_MIN_X === 'number' ? physParams.DROP_MIN_X : -0.92;
    var dropMaxX = typeof physParams.DROP_MAX_X === 'number' ? physParams.DROP_MAX_X : 0.92;
    var clampedAimX = clamp(aimX, dropMinX, dropMaxX);
    var surfaceY = -clampedAimX * Math.tan(theta);

    var startY;
    if (typeof input.dropStartY === 'number' && isFinite(input.dropStartY)) {
      startY = Math.max(input.dropStartY, surfaceY + 0.32);
    } else if (Mediocrity.Input && typeof Mediocrity.Input.computeDropStartY === 'function') {
      startY = Mediocrity.Input.computeDropStartY(layout, physics, clampedAimX, Config);
    } else {
      var fallbackY = typeof physParams.DROP_START_Y === 'number' ? physParams.DROP_START_Y : 0.78;
      startY = Math.max(fallbackY, surfaceY + 0.35);
    }

    var topPos = getObjectScreenPosition({ worldX: clampedAimX, y: startY }, layout, theta);
    var landPos = getObjectScreenPosition({ worldX: clampedAimX, y: surfaceY }, layout, theta);
    var railLeftPos = getObjectScreenPosition({ worldX: dropMinX, y: startY }, layout, theta);
    var railRightPos = getObjectScreenPosition({ worldX: dropMaxX, y: startY }, layout, theta);

    var cooldownRatio = (typeof input.cooldownRatio === 'number' && isFinite(input.cooldownRatio))
      ? clamp(input.cooldownRatio, 0, 1)
      : 0;
    var readyFactor = 1.0 - cooldownRatio * 0.55;
    var tierFlash = (typeof input.tierFlash === 'number' && isFinite(input.tierFlash))
      ? clamp(input.tierFlash, 0, 1)
      : 0;
    var floatBob = Math.sin(elapsed * 2.8) * 2.2 * layout.scale;
    var ghostScale = 1.0 + Math.sin(tierFlash * Math.PI) * 0.11;

    ctx.save();

    // 1. Subtle horizontal top drop-zone rail with quiet end ticks
    ctx.save();
    ctx.strokeStyle = 'rgba(243, 237, 224, ' + (0.20 * previewAlpha).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.0, 1.15 * layout.scale);
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(railLeftPos.x, topPos.y);
    ctx.lineTo(railRightPos.x, topPos.y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(243, 237, 224, ' + (0.28 * previewAlpha).toFixed(3) + ')';
    var tickH = 4 * layout.scale;
    ctx.beginPath();
    ctx.moveTo(railLeftPos.x, topPos.y - tickH);
    ctx.lineTo(railLeftPos.x, topPos.y + tickH);
    ctx.moveTo(railRightPos.x, topPos.y - tickH);
    ctx.lineTo(railRightPos.x, topPos.y + tickH);
    ctx.stroke();
    ctx.restore();

    // 2. Subtle vertical dotted alignment guide from drop preview to tilted beam surface
    var lineTopY = topPos.y + floatBob + 5;
    var lineBotY = landPos.y - 4;
    if (lineBotY > lineTopY + 8) {
      ctx.save();
      var guideGrad = ctx.createLinearGradient(topPos.x, lineTopY, landPos.x, lineBotY);
      guideGrad.addColorStop(0.0, 'rgba(244, 201, 122, ' + (0.44 * previewAlpha * readyFactor).toFixed(3) + ')');
      guideGrad.addColorStop(0.55, 'rgba(243, 237, 224, ' + (0.34 * previewAlpha * readyFactor).toFixed(3) + ')');
      guideGrad.addColorStop(1.0, 'rgba(244, 201, 122, ' + (0.52 * previewAlpha * readyFactor).toFixed(3) + ')');
      ctx.strokeStyle = guideGrad;
      ctx.lineWidth = Math.max(1.2, 1.45 * layout.scale);
      ctx.setLineDash([3, 6]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(topPos.x, lineTopY);
      ctx.lineTo(landPos.x, lineBotY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Soft alignment marker seated on the tilted beam surface
    ctx.save();
    ctx.translate(landPos.x, landPos.y);
    ctx.rotate(theta);
    var markRx = Math.max(6, r * 0.62);
    var markRy = Math.max(2.2, 2.8 * layout.scale);
    ctx.fillStyle = 'rgba(244, 201, 122, ' + (0.36 * previewAlpha * readyFactor).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0, markRx, markRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(243, 237, 224, ' + (0.50 * previewAlpha * readyFactor).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.0, 1.15 * layout.scale);
    ctx.stroke();
    ctx.restore();

    // 4. Translucent ghostly drop-preview of the currently selected weight tier
    ctx.save();
    ctx.translate(topPos.x, topPos.y + floatBob);

    // Warm ethereal halo behind the ghost preview
    var haloR = r * (1.45 + 0.12 * tierFlash);
    var haloGrad = ctx.createRadialGradient(0, -r * 0.85, haloR * 0.12, 0, -r * 0.85, haloR);
    haloGrad.addColorStop(0.0, 'rgba(244, 201, 122, ' + ((0.22 + 0.14 * tierFlash) * previewAlpha * readyFactor).toFixed(3) + ')');
    haloGrad.addColorStop(0.65, 'rgba(243, 237, 224, ' + (0.09 * previewAlpha * readyFactor).toFixed(3) + ')');
    haloGrad.addColorStop(1.0, 'rgba(244, 201, 122, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(0, -r * 0.85, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(ghostScale, ghostScale);
    ctx.globalAlpha = 0.50 * previewAlpha * readyFactor;
    drawItemShape(ctx, tierId, r, {
      palette: palette,
      scale: layout.scale,
      shadowAlpha: 0,
      steamAlpha: 0,
      elapsed: elapsed
    });
    ctx.restore();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Crowd Silhouettes (figures in physics.crowd)
  // Origin (0, 0) is between the feet: on the wooden beam surface (raised by
  // a hop, or up on or in an item), or in mid-air during a jump off the plank.
  // ---------------------------------------------------------------------------
  var LEG_SWING_RAD = 0.5;
  // Carried and set-down items are drawn smaller than on the plank, so a
  // figure can hold one overhead
  var CARRIED_ITEM_SCALE = 0.6;

  // Draw order, back to front
  var CROWD_LAYER = { PLANK: 1, AIR: 2 };

  // No idle movement: walkers, jumpers and soft-reset sliders
  var NO_MOTION = { sway: 0, bob: 0, arm: 0, look: 0, nod: 0 };

  // Keyframed figures for activities. Each joint is [x, y] in figure heights
  // from between the feet, facing +x, y up negative: hip, knees and feet
  // (k1/f1 front leg), shoulder, elbows and hands (e1/h1 front arm), head.
  // tip: optional sword tip, held in h1
  function rig(hip, k1, f1, k2, f2, sh, e1, h1, e2, h2, head, tip) {
    var joints = { hip: hip, k1: k1, f1: f1, k2: k2, f2: f2, sh: sh, e1: e1, h1: h1, e2: e2, h2: h2, head: head };
    if (tip) {
      joints.tip = tip;
    }
    return joints;
  }

  function withTool(joints, tool) {
    joints.tool = tool;
    return joints;
  }

  var FIGURE_RIGS = {
    yoga: [
      // Tree: on one leg, the other foot at the knee, palms together overhead
      rig([0, -0.40], [0, -0.22], [0, -0.05], [0.17, -0.28], [0.02, -0.27],
        [0, -0.62], [0.08, -0.76], [0.01, -0.98], [-0.08, -0.76], [-0.01, -0.98], [0, -0.84]),
      // Warrior: wide lunge, arms out level
      rig([0, -0.31], [0.17, -0.20], [0.22, -0.05], [-0.12, -0.18], [-0.25, -0.05],
        [0, -0.53], [0.145, -0.53], [0.29, -0.53], [-0.145, -0.53], [-0.29, -0.53], [0.01, -0.75]),
      // Downward dog: hands and feet on the deck, hips high
      rig([-0.04, -0.40], [-0.12, -0.22], [-0.20, -0.05], [-0.10, -0.22], [-0.17, -0.05],
        [0.13, -0.24], [0.20, -0.15], [0.27, -0.05], [0.19, -0.14], [0.25, -0.05], [0.20, -0.17])
    ],
    // Butterfly: seated, knees out to the sides, soles together, hands on knees
    meditate: rig([0, -0.08], [0.17, -0.10], [0.02, -0.05], [-0.17, -0.10], [-0.02, -0.05],
      [0, -0.31], [0.12, -0.20], [0.15, -0.10], [-0.12, -0.20], [-0.15, -0.10], [0, -0.53]),
    dance: [
      rig([0.03, -0.40], [0.05, -0.22], [0.08, -0.05], [-0.02, -0.22], [-0.06, -0.05],
        [0.01, -0.62], [0.10, -0.73], [0.17, -0.85], [-0.09, -0.73], [-0.16, -0.85], [0.01, -0.84]),
      rig([0, -0.40], [0.03, -0.22], [0.02, -0.05], [0.12, -0.30], [0.09, -0.15],
        [0, -0.62], [0.13, -0.58], [0.16, -0.70], [-0.13, -0.58], [-0.16, -0.46], [0, -0.84]),
      rig([-0.03, -0.39], [0.06, -0.21], [0.10, -0.05], [-0.06, -0.21], [-0.10, -0.05],
        [-0.02, -0.61], [0.08, -0.72], [0.15, -0.85], [-0.10, -0.52], [-0.04, -0.44], [-0.02, -0.83]),
      rig([0, -0.35], [0.08, -0.19], [0.08, -0.05], [-0.08, -0.19], [-0.08, -0.05],
        [0.02, -0.57], [0.12, -0.47], [0.20, -0.42], [-0.08, -0.47], [-0.12, -0.37], [0.03, -0.79])
    ],
    spar: {
      guard: rig([0, -0.36], [0.12, -0.20], [0.15, -0.05], [-0.07, -0.20], [-0.14, -0.05],
        [0.02, -0.58], [0.12, -0.50], [0.21, -0.52], [-0.08, -0.64], [-0.05, -0.76], [0.03, -0.80],
        [0.50, -0.70]),
      lunge: rig([0.10, -0.28], [0.27, -0.18], [0.32, -0.05], [-0.03, -0.17], [-0.17, -0.05],
        [0.16, -0.48], [0.29, -0.48], [0.43, -0.48], [0.04, -0.58], [-0.06, -0.66], [0.20, -0.69],
        [0.80, -0.49]),
      parry: rig([-0.02, -0.37], [0.10, -0.20], [0.13, -0.05], [-0.10, -0.20], [-0.16, -0.05],
        [-0.02, -0.59], [0.08, -0.55], [0.14, -0.64], [-0.10, -0.64], [-0.07, -0.76], [-0.03, -0.81],
        [0.20, -1.00])
    },
    sledgehammer: {
      raised: withTool(rig([-0.03, -0.39], [0.09, -0.21], [0.14, -0.05], [-0.11, -0.21], [-0.16, -0.05],
        [-0.08, -0.60], [-0.12, -0.74], [-0.10, -0.89], [-0.02, -0.73], [-0.04, -0.84], [-0.09, -0.82]),
        [-0.28, -1.04]),
      strike: withTool(rig([0.02, -0.34], [0.16, -0.19], [0.20, -0.05], [-0.10, -0.20], [-0.17, -0.05],
        [0.14, -0.52], [0.22, -0.44], [0.29, -0.34], [0.18, -0.46], [0.23, -0.39], [0.22, -0.72]),
        [0.56, -0.11])
    },
    shovel: {
      dig: rig([-0.02, -0.35], [0.12, -0.19], [0.15, -0.05], [-0.10, -0.20], [-0.15, -0.05],
        [0.11, -0.53], [0.20, -0.43], [0.28, -0.32], [0.06, -0.46], [0.12, -0.50], [0.18, -0.73]),
      lift: rig([-0.04, -0.39], [0.08, -0.21], [0.12, -0.05], [-0.09, -0.21], [-0.14, -0.05],
        [0.02, -0.60], [0.16, -0.52], [0.28, -0.45], [-0.03, -0.54], [0.06, -0.55], [0.05, -0.82])
    },
    pickaxe: {
      raised: withTool(rig([-0.04, -0.39], [0.08, -0.21], [0.12, -0.05], [-0.11, -0.21], [-0.16, -0.05],
        [-0.07, -0.60], [-0.10, -0.74], [-0.08, -0.88], [0.00, -0.72], [-0.02, -0.82], [-0.07, -0.82]),
        [-0.26, -1.03]),
      strike: withTool(rig([0.01, -0.35], [0.14, -0.19], [0.18, -0.05], [-0.10, -0.20], [-0.16, -0.05],
        [0.12, -0.54], [0.21, -0.46], [0.28, -0.35], [0.16, -0.47], [0.21, -0.41], [0.19, -0.74]),
        [0.53, -0.15])
    },
    exercise: {
      down: rig([0, -0.34], [0.12, -0.19], [0.13, -0.05], [-0.12, -0.19], [-0.13, -0.05],
        [0, -0.56], [0.16, -0.49], [0.22, -0.62], [-0.16, -0.49], [-0.22, -0.62], [0, -0.78]),
      up: rig([0, -0.40], [0.08, -0.22], [0.11, -0.05], [-0.08, -0.22], [-0.11, -0.05],
        [0, -0.62], [0.14, -0.76], [0.15, -0.92], [-0.14, -0.76], [-0.15, -0.92], [0, -0.84])
    },
    // Holding a sticky note up to read, head bowed over it
    read: rig([0, -0.40], [0.03, -0.22], [0.06, -0.05], [-0.03, -0.22], [-0.06, -0.05],
      [0.04, -0.61], [0.11, -0.52], [0.17, -0.58], [0.08, -0.52], [0.15, -0.60], [0.09, -0.80])
  };

  function lerpRig(a, b, t) {
    if (t <= 0) {
      return a;
    }
    if (t >= 1) {
      return b;
    }
    var out = {};
    Object.keys(a).forEach(function (key) {
      var to = b[key] || a[key];
      out[key] = [lerp(a[key][0], to[0], t), lerp(a[key][1], to[1], t)];
    });
    return out;
  }

  function shiftRig(r, dx, dy) {
    var out = {};
    Object.keys(r).forEach(function (key) {
      out[key] = [r[key][0] + dx, r[key][1] + dy];
    });
    return out;
  }

  // 0 outside [start, start + width], rising to 1 and back inside it
  function pulse(p, start, width) {
    var s = (p - start) / width;
    return s > 0 && s < 1 ? Math.sin(s * Math.PI) : 0;
  }

  // Yoga: hold each pose, then flow into the next
  function getYogaRig(seed, elapsed) {
    var cfg = Config.CROWD.ACTIVITY_MOTION;
    var frames = FIGURE_RIGS.yoga;
    var segment = cfg.YOGA_HOLD_SEC + cfg.YOGA_BLEND_SEC;
    var t = elapsed + hashUnit(seed + 0.13) * segment * frames.length;
    var k = Math.floor(t / segment) % frames.length;
    var local = t - Math.floor(t / segment) * segment;
    var w = local < cfg.YOGA_HOLD_SEC ? 0 : smoothstep((local - cfg.YOGA_HOLD_SEC) / cfg.YOGA_BLEND_SEC);
    return lerpRig(frames[k], frames[(k + 1) % frames.length], w);
  }

  // Meditating: still, breathing slowly
  function getMeditateRig(seed, elapsed) {
    var cfg = Config.CROWD.ACTIVITY_MOTION;
    var breath = Math.sin((elapsed / cfg.BREATH_SEC + hashUnit(seed + 0.29)) * Math.PI * 2) * 0.015;
    var r = FIGURE_RIGS.meditate;
    var out = shiftRig(r, 0, 0);
    ['sh', 'e1', 'e2', 'head'].forEach(function (key) {
      out[key] = [r[key][0], r[key][1] - breath];
    });
    return out;
  }

  // Dancing: a move per beat, snapping to the next near the end of each, with
  // a bounce on the beat
  function getDanceRig(seed, elapsed) {
    var beat = Config.CROWD.ACTIVITY_MOTION.DANCE_BEAT_SEC;
    var frames = FIGURE_RIGS.dance;
    var t = elapsed / beat + hashUnit(seed + 0.37) * frames.length;
    var step = Math.floor(t);
    var order = Math.floor(hashUnit(seed + 0.41) * 3) + 1; // Each dancer has its own routine
    var k = (step * order) % frames.length;
    var next = ((step + 1) * order) % frames.length;
    var f = t - step;
    var bounce = -Math.abs(Math.sin(f * Math.PI)) * 0.03;
    return shiftRig(lerpRig(frames[k], frames[next], smoothstep((f - 0.6) / 0.4)), 0, bounce);
  }

  // Sword fighting: on guard, then each in turn lunges while the other
  // parries, the pair shuffling to and fro together. pairSeed and lead keep
  // both partners in step. Returns { rig, shift } (shift in figure heights,
  // along the beam, not mirrored)
  function getSparRig(pairSeed, lead, ready, elapsed) {
    var cfg = Config.CROWD.ACTIVITY_MOTION;
    var poses = FIGURE_RIGS.spar;
    if (!ready) {
      return { rig: poses.guard, shift: 0 };
    }
    var t = elapsed / cfg.SPAR_CYCLE_SEC + hashUnit(pairSeed + 0.53);
    var p = t - Math.floor(t);
    var attack = pulse(p, lead ? 0.12 : 0.6, 0.28);
    var defend = pulse(p, lead ? 0.6 : 0.12, 0.28);
    var body = lerpRig(lerpRig(poses.guard, poses.lunge, attack), poses.parry, defend);
    return { rig: body, shift: Math.sin(p * Math.PI * 2) * cfg.SPAR_SHUFFLE };
  }

  // Heavy overhead swing: slow wind-up, fast strike, brief pause at impact
  function getSwingWeight(seed, elapsed, periodSec, salt) {
    var t = elapsed / periodSec + hashUnit(seed + salt);
    var p = t - Math.floor(t);
    if (p < 0.50) {
      return 1 - smoothstep(p / 0.50);
    }
    if (p < 0.68) {
      return smoothstep((p - 0.50) / 0.18);
    }
    return 1;
  }

  function getJackhammerRig(seed, elapsed) {
    var buzz = Math.sin(elapsed * 28 + hashUnit(seed + 0.11) * Math.PI * 2) * 0.018;
    return rig([-0.02, -0.37], [0.10, -0.20], [0.14, -0.05], [-0.10, -0.20], [-0.14, -0.05],
      [0.06, -0.58 + buzz * 0.6], [0.16, -0.52 + buzz], [0.27, -0.47 + buzz],
      [0.12, -0.51 + buzz], [0.20, -0.47 + buzz], [0.10, -0.79 + buzz * 0.5]);
  }

  function getSledgehammerRig(seed, elapsed) {
    var w = getSwingWeight(seed, elapsed, 1.8, 0.19);
    return lerpRig(FIGURE_RIGS.sledgehammer.raised, FIGURE_RIGS.sledgehammer.strike, w);
  }

  function getShovelRig(seed, elapsed) {
    var w = 0.5 - 0.5 * Math.cos((elapsed / 2.0 + hashUnit(seed + 0.23)) * Math.PI * 2);
    return lerpRig(FIGURE_RIGS.shovel.dig, FIGURE_RIGS.shovel.lift, w);
  }

  function getLawnmowerRig(seed, elapsed) {
    var push = Math.sin((elapsed / 1.4 + hashUnit(seed + 0.31)) * Math.PI * 2) * 0.04;
    var bob = Math.abs(push) * 0.4;
    return rig([-0.08 + push, -0.38 - bob], [0.04 + push, -0.20], [0.08 + push * 0.5, -0.05],
      [-0.17 + push, -0.21], [-0.24 + push * 0.5, -0.05], [0.04 + push, -0.57 - bob],
      [0.16 + push, -0.52 - bob], [0.28 + push, -0.46 - bob],
      [0.13 + push, -0.51 - bob], [0.24 + push, -0.46 - bob], [0.11 + push, -0.77 - bob]);
  }

  function getWheelbarrowRig(seed, elapsed) {
    var heave = Math.sin((elapsed / 1.5 + hashUnit(seed + 0.37)) * Math.PI * 2) * 0.022;
    return rig([-0.08, -0.39 + heave * 0.4], [0.02, -0.21], [0.05, -0.05],
      [-0.14, -0.21], [-0.20, -0.05], [-0.01, -0.60 + heave * 0.5],
      [0.07, -0.47 + heave], [0.17, -0.35 + heave],
      [0.04, -0.47 + heave], [0.13, -0.35 + heave], [0.04, -0.81 + heave * 0.5]);
  }

  function getPaintRollerRig(seed, elapsed) {
    var dy = Math.sin((elapsed / 1.5 + hashUnit(seed + 0.43)) * Math.PI * 2) * 0.16;
    return rig([-0.04, -0.40], [0.03, -0.22], [0.07, -0.05], [-0.09, -0.22], [-0.13, -0.05],
      [-0.01, -0.62], [0.12, -0.56 + dy * 0.6], [0.24, -0.60 + dy],
      [0.09, -0.48 + dy * 0.6], [0.20, -0.45 + dy], [0.01, -0.84 + dy * 0.08]);
  }

  function getChainsawRig(seed, elapsed) {
    var buzz = Math.sin(elapsed * 32 + hashUnit(seed + 0.47) * Math.PI * 2) * 0.014;
    var dip = Math.sin((elapsed / 1.7 + hashUnit(seed + 0.49)) * Math.PI * 2) * 0.045;
    return rig([-0.06, -0.37], [0.06, -0.20], [0.10, -0.05], [-0.14, -0.20], [-0.19, -0.05],
      [0.04, -0.57 + dip * 0.4], [0.16, -0.51 + dip], [0.26, -0.45 + dip + buzz],
      [0.08, -0.48 + dip], [0.15, -0.43 + dip + buzz], [0.10, -0.78 + dip * 0.3]);
  }

  function getPickaxeRig(seed, elapsed) {
    var w = getSwingWeight(seed, elapsed, 1.6, 0.51);
    return lerpRig(FIGURE_RIGS.pickaxe.raised, FIGURE_RIGS.pickaxe.strike, w);
  }

  function getPaintingRig(seed, elapsed) {
    var dabX = Math.sin(elapsed * 4.2 + hashUnit(seed + 0.57) * Math.PI * 2) * 0.025;
    var dabY = Math.cos(elapsed * 3.1 + hashUnit(seed + 0.61) * Math.PI * 2) * 0.045;
    return rig([-0.05, -0.40], [0.02, -0.22], [0.06, -0.05], [-0.10, -0.22], [-0.14, -0.05],
      [-0.03, -0.62], [0.11, -0.58 + dabY * 0.4], [0.24 + dabX, -0.64 + dabY],
      [0.04, -0.50], [0.14, -0.47], [-0.01, -0.84]);
  }

  function getGuitarRig(seed, elapsed) {
    var strum = Math.sin((elapsed / 0.55 + hashUnit(seed + 0.67)) * Math.PI * 2);
    var headBob = Math.max(0, strum) * 0.02;
    return rig([-0.03, -0.40], [0.06, -0.22], [0.11, -0.05], [-0.09, -0.22], [-0.14, -0.05],
      [-0.02, -0.62], [0.13, -0.53], [0.27, -0.55],
      [-0.09, -0.49], [0.04, -0.45 + strum * 0.04], [-0.01, -0.84 + headBob]);
  }

  function getExerciseRig(seed, elapsed) {
    var press = 0.5 - 0.5 * Math.cos((elapsed / 1.2 + hashUnit(seed + 0.73)) * Math.PI * 2);
    return lerpRig(FIGURE_RIGS.exercise.down, FIGURE_RIGS.exercise.up, press);
  }

  function getJugglingRig(seed, elapsed) {
    var phase = (elapsed / 0.9 + hashUnit(seed + 0.79)) * Math.PI * 2;
    var leftScoop = Math.sin(phase) * 0.045;
    return rig([0, -0.40], [0.06, -0.22], [0.10, -0.05], [-0.06, -0.22], [-0.10, -0.05],
      [0, -0.62], [0.13, -0.48], [0.24, -0.50 - leftScoop],
      [-0.13, -0.48], [-0.24, -0.50 + leftScoop], [Math.sin(phase * 0.5) * 0.02, -0.85]);
  }

  // A keyframed figure from its hands; the rest defaults to standing upright
  function body(h1, h2, o) {
    var opts = o || {};
    var hip = opts.hip || [0, -0.40];
    var sh = opts.sh || [hip[0], hip[1] - 0.22];
    var head = opts.head || [sh[0], sh[1] - 0.22];
    var f1 = opts.f1 || [0.08, -0.05];
    var f2 = opts.f2 || [-0.08, -0.05];
    function mid(a, b, dx, dy) {
      return [(a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy];
    }
    return rig(hip, opts.k1 || mid(hip, f1, 0.02, 0), f1, opts.k2 || mid(hip, f2, 0.02, 0), f2,
      sh, opts.e1 || mid(sh, h1, 0, 0.05), h1, opts.e2 || mid(sh, h2, 0, 0.05), h2, head);
  }

  // Sitting on a seat, feet forward on the deck
  function seatedBody(h1, h2) {
    return body(h1, h2, {
      hip: [-0.06, -0.22], sh: [-0.06, -0.44], head: [-0.04, -0.66],
      k1: [0.13, -0.25], f1: [0.15, -0.05], k2: [0.10, -0.23], f2: [0.09, -0.05]
    });
  }

  function drawSeat(d) {
    d.line([[-0.20, -0.52], [-0.20, -0.02]], 0.045);
    d.line([[-0.20, -0.18], [0.00, -0.18], [0.00, -0.02]], 0.045);
  }

  // 0 to 1, repeating once per unit of t
  function loop(t) {
    return t - Math.floor(t);
  }

  // Actions drawn from a pose and a prop. rig(t) returns the figure; prop(d,
  // joints, t) draws with the brush d (see makeBrush). t is in seconds, offset
  // per figure. Everything stays within the reach given in js/data.js
  var STAGED_ACTIONS = {
    'sweeping': {
      rig: function (t) {
        var s = Math.sin(t * 3.2) * 0.08;
        return body([0.22 + s, -0.45], [0.12 + s * 0.6, -0.56], { hip: [-0.02, -0.39], sh: [0.03, -0.60] });
      },
      prop: function (d, j, t) {
        var x = 0.42 + Math.sin(t * 3.2) * 0.11;
        d.line([j.h2, j.h1, [x, -0.09]], 0.04);
        d.shape([[x - 0.05, -0.11], [x + 0.06, -0.11], [x + 0.12, -0.01], [x - 0.08, -0.01]]);
      }
    },
    'hammering': {
      rig: function (t) {
        var w = Math.pow(0.5 - 0.5 * Math.cos(t * 6), 2);
        return body([lerp(0.00, 0.27, w), lerp(-0.86, -0.56, w)], [0.30, -0.44], { sh: [0.02, -0.61] });
      },
      prop: function (d, j, t) {
        var w = Math.pow(0.5 - 0.5 * Math.cos(t * 6), 2);
        var tip = [j.h1[0] + lerp(-0.13, 0.13, w), j.h1[1] + lerp(-0.08, 0.01, w)];
        d.line([[0.42, -0.02], [0.42, -0.50]], 0.10);
        d.line([[0.42, -0.50], [0.42, -0.55]], 0.03);
        d.line([j.h1, tip], 0.04);
        d.dot(tip[0], tip[1], 0.055);
      }
    },
    'sawing': {
      rig: function (t) {
        return body([0.24 + Math.sin(t * 7) * 0.07, -0.40], [0.36, -0.33],
          { hip: [-0.06, -0.38], sh: [0.03, -0.57], head: [0.10, -0.77] });
      },
      prop: function (d, j) {
        d.line([[0.30, -0.28], [0.74, -0.28]], 0.07);
        d.line([[0.34, -0.02], [0.42, -0.28], [0.48, -0.02]], 0.04);
        d.line([[0.58, -0.02], [0.64, -0.28], [0.72, -0.02]], 0.04);
        d.shape([j.h1, [j.h1[0] + 0.24, j.h1[1] + 0.13], [j.h1[0] + 0.03, j.h1[1] + 0.07]]);
      }
    },
    'typing': {
      rig: function (t) {
        var tap = Math.sin(t * 14) * 0.02;
        return seatedBody([0.28, -0.39 + tap], [0.21, -0.39 - tap]);
      },
      prop: function (d) {
        drawSeat(d);
        d.line([[0.18, -0.34], [0.72, -0.34]], 0.055);
        d.line([[0.66, -0.34], [0.66, -0.02]], 0.045);
        d.line([[0.34, -0.39], [0.52, -0.39], [0.61, -0.60]], 0.04);
      }
    },
    'phone call': {
      rig: function (t) {
        var wave = Math.sin(t * 2.4) * 0.07;
        return body([0.08, -0.81], [-0.20, -0.52 + wave], { e1: [0.16, -0.64] });
      },
      prop: function (d, j, t) {
        d.line([[0.09, -0.78], [0.13, -0.89]], 0.07);
        for (var k = 0; k <= Math.floor(loop(t * 0.8) * 3); k++) {
          d.dot(0.20 + k * 0.05, -0.94 - k * 0.07, 0.022);
        }
      }
    },
    'presenting': {
      rig: function (t) {
        return body([0.29, -0.68 + Math.sin(t * 1.6) * 0.10], [-0.14, -0.44]);
      },
      prop: function (d, j) {
        d.line([j.h1, [0.45, j.h1[1] - 0.04]], 0.03);
        d.line([[0.44, -0.94], [0.78, -0.94], [0.78, -0.46], [0.44, -0.46], [0.44, -0.94]], 0.04);
        d.line([[0.50, -0.46], [0.45, -0.02]], 0.035);
        d.line([[0.72, -0.46], [0.77, -0.02]], 0.035);
        d.line([[0.52, -0.52], [0.52, -0.62]], 0.055);
        d.line([[0.61, -0.52], [0.61, -0.72]], 0.055);
        d.line([[0.70, -0.52], [0.70, -0.84]], 0.055);
      }
    },
    'mopping': {
      rig: function (t) {
        var s = Math.sin(t * 2.6) * 0.10;
        return body([0.21 + s, -0.45], [0.12 + s * 0.5, -0.57], { hip: [-0.03, -0.39], sh: [0.04, -0.60] });
      },
      prop: function (d, j, t) {
        var x = 0.42 + Math.sin(t * 2.6) * 0.13;
        d.line([j.h2, j.h1, [x, -0.05]], 0.04);
        d.line([[x - 0.09, -0.04], [x + 0.09, -0.04]], 0.08);
        d.shape([[-0.44, -0.22], [-0.22, -0.22], [-0.25, -0.01], [-0.41, -0.01]]);
        d.ring(-0.33, -0.24, 0.09, 0.025);
      }
    },
    'welding': {
      rig: function () {
        return body([0.30, -0.35], [0.22, -0.32], {
          hip: [-0.08, -0.27], sh: [0.01, -0.48], head: [0.09, -0.68],
          k1: [0.13, -0.28], f1: [0.12, -0.05], k2: [-0.04, -0.06], f2: [-0.22, -0.05]
        });
      },
      prop: function (d, j, t) {
        d.line([[0.19, -0.80], [0.23, -0.60]], 0.06);
        d.line([j.h1, [0.42, -0.26]], 0.05);
        d.line([[0.40, -0.21], [0.66, -0.21]], 0.07);
        d.line([[0.54, -0.21], [0.54, -0.02]], 0.05);
        for (var k = 0; k < 5; k++) {
          var u = loop(t * 2.3 + k * 0.37);
          var a = 0.4 + k * 0.55;
          d.dot(0.43 + Math.cos(a) * u * 0.22, -0.27 - Math.sin(a) * u * 0.26, 0.026 * (1 - u) + 0.008);
        }
      }
    },
    'stacking boxes': {
      rig: function (t) {
        var up = 0.5 - 0.5 * Math.cos(t * 2);
        return body([0.30, lerp(-0.32, -0.76, up)], [0.24, lerp(-0.30, -0.74, up)],
          { hip: [-0.04, lerp(-0.33, -0.40, up)], sh: [lerp(0.06, -0.01, up), lerp(-0.52, -0.62, up)] });
      },
      prop: function (d, j) {
        function box(x, y) {
          d.line([[x, y], [x + 0.2, y], [x + 0.2, y - 0.2], [x, y - 0.2], [x, y]], 0.04);
        }
        box(0.52, -0.02);
        box(0.54, -0.22);
        box(j.h1[0] - 0.04, j.h1[1] + 0.05);
      }
    },
    'raking': {
      rig: function (t) {
        var s = Math.sin(t * 2.8) * 0.08;
        return body([0.22 + s, -0.46], [0.11 + s * 0.6, -0.56], { hip: [-0.03, -0.39], sh: [0.02, -0.60] });
      },
      prop: function (d, j, t) {
        var x = 0.50 + Math.sin(t * 2.8) * 0.09;
        d.line([j.h2, j.h1, [x, -0.09]], 0.04);
        d.line([[x - 0.07, -0.09], [x + 0.07, -0.09]], 0.035);
        for (var k = -1; k <= 1; k++) {
          d.line([[x + k * 0.07, -0.09], [x + k * 0.07, -0.01]], 0.025);
        }
        d.dot(0.70, -0.04, 0.045);
        d.dot(0.76, -0.03, 0.035);
        d.dot(0.72, -0.10, 0.03);
      }
    },
    'climbing a ladder': {
      rig: function (t) {
        var step = Math.sin(t * 3) * 0.07;
        var up = 0.10 + (0.5 - 0.5 * Math.cos(t * 0.7)) * 0.22;
        return shiftRig(body([0.27, -0.80 + step], [0.23, -0.68 - step],
          { f1: [0.16, -0.16 + step], f2: [0.12, -0.08 - step] }), 0, -up);
      },
      prop: function (d) {
        d.line([[0.10, -0.01], [0.30, -1.30]], 0.04);
        d.line([[0.28, -0.01], [0.48, -1.30]], 0.04);
        for (var k = 1; k <= 6; k++) {
          var y = -0.19 * k;
          var x = 0.10 - y * 0.155;
          d.line([[x, y], [x + 0.18, y]], 0.03);
        }
      }
    },
    'surveying': {
      rig: function () {
        return body([0.28, -0.64], [0.24, -0.52], { hip: [-0.05, -0.39], sh: [0.02, -0.60], head: [0.13, -0.76] });
      },
      prop: function (d) {
        d.line([[0.42, -0.66], [0.30, -0.02]], 0.035);
        d.line([[0.42, -0.66], [0.43, -0.02]], 0.035);
        d.line([[0.42, -0.66], [0.58, -0.02]], 0.035);
        d.line([[0.25, -0.73], [0.56, -0.73]], 0.09);
      }
    },
    'fishing': {
      rig: function () {
        return body([0.25, -0.55], [0.13, -0.50]);
      },
      prop: function (d, j, t) {
        var bob = Math.sin(t * 2.2) * 0.025;
        d.line([j.h2, j.h1, [0.64, -1.02]], 0.035);
        d.line([[0.64, -1.02], [0.80, -0.08 + bob]], 0.018);
        d.dot(0.80, -0.08 + bob, 0.04);
        d.line([[0.70, -0.02], [0.84, -0.02]], 0.025);
      }
    },
    'flying a kite': {
      rig: function (t) {
        return body([0.20, -0.76 + Math.sin(t * 1.7) * 0.03], [-0.15, -0.45]);
      },
      prop: function (d, j, t) {
        var x = 0.62 + Math.sin(t * 1.3) * 0.09;
        var y = -1.38 + Math.cos(t * 1.7) * 0.08;
        d.line([j.h1, [x, y]], 0.016);
        d.shape([[x, y - 0.17], [x + 0.12, y], [x, y + 0.12], [x - 0.12, y]]);
        d.line([[x, y + 0.12], [x - 0.07, y + 0.22 + Math.sin(t * 5) * 0.03], [x - 0.02, y + 0.33]], 0.022);
      }
    },
    'reading': {
      rig: function () {
        return body([0.11, -0.38], [0.07, -0.34], {
          hip: [-0.10, -0.11], sh: [-0.14, -0.33], head: [-0.09, -0.55],
          k1: [0.10, -0.31], f1: [0.25, -0.05], k2: [0.06, -0.27], f2: [0.18, -0.05]
        });
      },
      prop: function (d, j, t) {
        var turn = loop(t * 0.2) < 0.08 ? 0.05 : 0;
        d.shape([[0.09, -0.45], [0.23, -0.52 - turn], [0.25, -0.40 - turn], [0.12, -0.33]]);
        d.line([[0.09, -0.45], [0.06, -0.54]], 0.035);
      }
    },
    'napping': {
      rig: function (t) {
        var breath = Math.sin(t * 1.5) * 0.012;
        return body([-0.03, -0.16 - breath], [-0.30, -0.06], {
          hip: [0.00, -0.09], sh: [-0.22, -0.11 - breath], head: [-0.41, -0.17],
          k1: [0.18, -0.19], f1: [0.38, -0.05], k2: [0.20, -0.08], f2: [0.44, -0.05]
        });
      },
      prop: function (d, j, t) {
        d.line([[-0.55, -0.045], [-0.35, -0.045]], 0.08);
        for (var k = 0; k < 3; k++) {
          var u = loop(t * 0.35 + k / 3);
          var x = -0.32 + u * 0.34;
          var y = -0.36 - u * 0.50;
          var s = 0.035 + u * 0.05;
          d.line([[x, y - s], [x + s, y - s], [x, y], [x + s, y]], 0.022);
        }
      }
    },
    'blowing bubbles': {
      rig: function () {
        return body([0.18, -0.79], [-0.14, -0.44]);
      },
      prop: function (d, j, t) {
        d.line([j.h1, [0.22, -0.84]], 0.03);
        d.ring(0.24, -0.86, 0.035, 0.022);
        for (var k = 0; k < 4; k++) {
          var u = loop(t * 0.35 + k / 4);
          d.ring(0.30 + u * 0.44, -0.86 - u * 0.36 + Math.sin(u * 9 + k) * 0.05, 0.025 + u * 0.03, 0.018);
        }
      }
    },
    'jumping rope': {
      rig: function (t) {
        var up = Math.pow(Math.max(0, Math.cos(t * 7)), 2) * 0.14;
        return shiftRig(body([0.23, -0.44], [-0.23, -0.44]), 0, -up);
      },
      prop: function (d, j, t) {
        var low = -0.56 + Math.cos(t * 7) * 0.60;
        var side = (j.h1[1] + low) / 2;
        d.line([j.h2, [-0.38, side], [-0.20, low], [0.20, low], [0.38, side], j.h1], 0.025);
      }
    },
    'hula hooping': {
      rig: function (t) {
        var s = Math.sin(t * 8) * 0.06;
        return body([0.27, -0.73], [-0.27, -0.73], { hip: [s, -0.39], sh: [-s * 0.3, -0.62] });
      },
      prop: function (d, j, t) {
        var cx = -Math.sin(t * 8) * 0.04;
        var tilt = Math.cos(t * 8) * 0.05;
        var points = [];
        for (var k = 0; k <= 16; k++) {
          var a = k / 16 * Math.PI * 2;
          points.push([cx + Math.cos(a) * 0.32, -0.42 + Math.sin(a) * 0.08 + Math.cos(a) * tilt]);
        }
        d.line(points, 0.035);
      }
    },
    'drumming': {
      rig: function (t) {
        var beat = Math.sin(t * 9);
        return body([0.27, -0.46 - Math.max(0, beat) * 0.16], [0.18, -0.46 - Math.max(0, -beat) * 0.16]);
      },
      prop: function (d, j) {
        d.line([j.h1, [j.h1[0] + 0.15, j.h1[1] + 0.08]], 0.025);
        d.line([j.h2, [j.h2[0] + 0.17, j.h2[1] + 0.08]], 0.025);
        d.shape([[0.30, -0.33], [0.62, -0.33], [0.58, -0.07], [0.34, -0.07]]);
        d.line([[0.35, -0.07], [0.31, -0.01]], 0.03);
        d.line([[0.57, -0.07], [0.61, -0.01]], 0.03);
      }
    },
    'stargazing': {
      rig: function () {
        return body([0.28, -0.70], [-0.12, -0.45], { sh: [0.00, -0.60], head: [0.07, -0.77] });
      },
      prop: function (d, j, t) {
        d.line([[0.18, -0.76], [0.56, -1.00]], 0.09);
        d.line([[0.38, -0.86], [0.26, -0.02]], 0.03);
        d.line([[0.38, -0.86], [0.56, -0.02]], 0.03);
        var stars = [[0.30, -1.34], [0.52, -1.22], [0.66, -1.40]];
        for (var k = 0; k < stars.length; k++) {
          d.dot(stars[k][0], stars[k][1], 0.018 + Math.max(0, Math.sin(t * 2 + k * 2.1)) * 0.02);
        }
      }
    },
    'playing with a yo-yo': {
      rig: function (t) {
        return body([0.24, -0.54 - Math.abs(Math.cos(t * 3)) * 0.06], [-0.14, -0.44]);
      },
      prop: function (d, j, t) {
        var y = j.h1[1] + 0.07 + Math.abs(Math.sin(t * 3)) * 0.36;
        d.line([j.h1, [0.27, y]], 0.016);
        d.dot(0.27, y, 0.055);
      }
    },
    'roasting marshmallows': {
      rig: function (t) {
        return seatedBody([0.19, -0.36 + Math.sin(t * 1.4) * 0.025], [0.10, -0.34]);
      },
      prop: function (d, j, t) {
        var flicker = Math.sin(t * 11) * 0.035;
        d.line([[-0.24, -0.11], [0.00, -0.11]], 0.13);
        d.line([j.h1, [0.56, -0.30]], 0.025);
        d.dot(0.57, -0.30, 0.045);
        d.shape([[0.50, -0.05], [0.55, -0.20 - flicker], [0.60, -0.11], [0.67, -0.23 + flicker], [0.74, -0.05]]);
        d.line([[0.48, -0.03], [0.77, -0.03]], 0.05);
      }
    },
    'sipping tea': {
      rig: function (t) {
        var sip = pulse(loop(t * 0.25), 0.55, 0.40);
        return seatedBody([lerp(0.24, 0.10, sip), lerp(-0.41, -0.62, sip)], [0.08, -0.30]);
      },
      prop: function (d, j, t) {
        drawSeat(d);
        d.line([[0.32, -0.32], [0.62, -0.32]], 0.045);
        d.line([[0.47, -0.32], [0.47, -0.02]], 0.04);
        d.dot(0.52, -0.40, 0.065);
        d.line([[j.h1[0], j.h1[1] - 0.03], [j.h1[0] + 0.07, j.h1[1] - 0.03]], 0.065);
        var x = j.h1[0] + 0.03;
        var y = j.h1[1] - 0.11;
        d.line([[x, y], [x + Math.sin(t * 3) * 0.03, y - 0.07], [x, y - 0.14]], 0.016);
      }
    }
  };

  // Drawing helpers for STAGED_ACTIONS. Points and sizes are in figure heights
  // from between the feet, facing +x
  function makeBrush(ctx, h, facing) {
    function trace(points) {
      ctx.moveTo(points[0][0] * h * facing, points[0][1] * h);
      for (var i = 1; i < points.length; i++) {
        ctx.lineTo(points[i][0] * h * facing, points[i][1] * h);
      }
    }
    function circle(x, y, r) {
      ctx.beginPath();
      ctx.arc(x * h * facing, y * h, Math.max(0.8, r * h), 0, Math.PI * 2);
    }
    function setWidth(width) {
      ctx.lineWidth = Math.max(1, width * h);
    }
    return {
      line: function (points, width) {
        setWidth(width);
        ctx.beginPath();
        trace(points);
        ctx.stroke();
      },
      shape: function (points) {
        ctx.beginPath();
        trace(points);
        ctx.closePath();
        ctx.fill();
      },
      dot: function (x, y, r) {
        circle(x, y, r);
        ctx.fill();
      },
      ring: function (x, y, r, width) {
        setWidth(width);
        circle(x, y, r);
        ctx.stroke();
      }
    };
  }

  function getStagedTime(seed, elapsed) {
    return elapsed + hashUnit(seed + 0.97) * 10;
  }

  // Keyed by activity names in Data.WORK and Data.FUN (js/data.js); the rest
  // are in STAGED_ACTIONS
  var ACTIVITY_POSES = {
    'jackhammer': getJackhammerRig,
    'sledgehammer': getSledgehammerRig,
    'shovel': getShovelRig,
    'lawnmower': getLawnmowerRig,
    'wheelbarrow': getWheelbarrowRig,
    'paint roller': getPaintRollerRig,
    'chainsaw': getChainsawRig,
    'pickaxe': getPickaxeRig,
    'painting': getPaintingRig,
    'yoga': getYogaRig,
    'sword fighting': function (seed, elapsed) {
      return getSparRig(seed, true, true, elapsed).rig;
    },
    'meditating': getMeditateRig,
    'dancing': getDanceRig,
    'playing guitar': getGuitarRig,
    'exercising': getExerciseRig,
    'juggling': getJugglingRig
  };

  function getActivityName(person) {
    if (!person || !person.activity) {
      return null;
    }
    if (typeof person.activity === 'string') {
      return person.activity;
    }
    return typeof person.activity.name === 'string' ? person.activity.name : null;
  }

  // The keyframed figure for what a figure is doing, or null for the plain
  // pose-and-swing figure. Also returns a shift along the beam and optional prop
  function getActivityRig(person, seed, elapsed) {
    if (person.state === 'sparring' && person.spar) {
      var pairSeed = Math.min(person.id || 0, person.spar.partnerId || 0);
      return getSparRig(pairSeed, Boolean(person.spar.lead), Boolean(person.spar.ready), elapsed);
    }
    if (person.state === 'using' && person.use) {
      if (person.use.kind === 'read' || person.use.kind === 'sip') {
        return { rig: FIGURE_RIGS.read, shift: 0 };
      }
      return null;
    }
    if (person.state === 'posing') {
      var activityName = person.pose === 'action' ? getActivityName(person) : null;
      if (activityName && (ACTIVITY_POSES[activityName] || STAGED_ACTIONS[activityName])) {
        return {
          rig: ACTIVITY_POSES[activityName]
            ? ACTIVITY_POSES[activityName](seed, elapsed)
            : STAGED_ACTIONS[activityName].rig(getStagedTime(seed, elapsed)),
          shift: 0,
          prop: activityName
        };
      }
      if (person.pose === 'yoga') {
        return { rig: getYogaRig(seed, elapsed), shift: 0 };
      }
      if (person.pose === 'meditate') {
        return { rig: getMeditateRig(seed, elapsed), shift: 0 };
      }
      if (person.pose === 'dance') {
        return { rig: getDanceRig(seed, elapsed), shift: 0 };
      }
    }
    return null;
  }

  // Draw the simple prop paired with a Data.WORK / Data.FUN activity pose.
  // Coordinates are in figure-local px relative to (0, 0) between the feet;
  // no ctx.translate/rotate so drawing stays cheap and proxy tests stay clean
  function drawActivityProp(ctx, h, propName, joints, facing, seed, elapsed) {
    function px(x) {
      return x * h * facing;
    }
    function py(y) {
      return y * h;
    }
    function at(key) {
      return [joints[key][0] * h * facing, joints[key][1] * h];
    }

    var h1;
    var h2;
    var tip;
    var dx;
    var dy;
    var len;
    var ux;
    var uy;
    var nx;
    var ny;

    if (STAGED_ACTIONS[propName]) {
      STAGED_ACTIONS[propName].prop(makeBrush(ctx, h, facing), joints, getStagedTime(seed, elapsed));
      return;
    }

    if (propName === 'jackhammer') {
      h1 = at('h1');
      h2 = at('h2');
      var jx = (h1[0] + h2[0]) * 0.5;
      var jy = (h1[1] + h2[1]) * 0.5;
      ctx.lineWidth = Math.max(1.2, h * 0.055);
      ctx.beginPath();
      ctx.moveTo(jx - h * 0.09 * facing, jy);
      ctx.lineTo(jx + h * 0.09 * facing, jy);
      ctx.stroke();

      ctx.lineWidth = Math.max(2.4, h * 0.13);
      ctx.beginPath();
      ctx.moveTo(jx, jy);
      ctx.lineTo(jx, py(-0.20));
      ctx.stroke();

      ctx.lineWidth = Math.max(1.1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(jx, py(-0.20));
      ctx.lineTo(jx, py(-0.02));
      if (Math.sin(elapsed * 28 + hashUnit(seed + 0.11) * Math.PI * 2) > 0) {
        ctx.moveTo(jx - h * 0.06, py(-0.04));
        ctx.lineTo(jx - h * 0.11, py(-0.09));
        ctx.moveTo(jx + h * 0.06, py(-0.04));
        ctx.lineTo(jx + h * 0.11, py(-0.09));
      }
      ctx.stroke();
      return;
    }

    if (propName === 'sledgehammer') {
      h1 = at('h1');
      h2 = at('h2');
      tip = at('tool');
      dx = tip[0] - h1[0];
      dy = tip[1] - h1[1];
      len = Math.hypot(dx, dy) || 1;
      nx = -dy / len;
      ny = dx / len;
      ctx.lineWidth = Math.max(1.1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(h2[0], h2[1]);
      ctx.lineTo(tip[0], tip[1]);
      ctx.stroke();

      var halfHead = h * 0.075;
      ctx.lineWidth = Math.max(2.8, h * 0.13);
      ctx.beginPath();
      ctx.moveTo(tip[0] - nx * halfHead, tip[1] - ny * halfHead);
      ctx.lineTo(tip[0] + nx * halfHead, tip[1] + ny * halfHead);
      ctx.stroke();
      return;
    }

    if (propName === 'shovel') {
      h1 = at('h1');
      h2 = at('h2');
      dx = h1[0] - h2[0];
      dy = h1[1] - h2[1];
      len = Math.hypot(dx, dy) || 1;
      ux = dx / len;
      uy = dy / len;
      nx = -uy;
      ny = ux;
      var bladeX = h1[0] + ux * h * 0.20;
      var bladeY = h1[1] + uy * h * 0.20;
      ctx.lineWidth = Math.max(1.1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(h2[0] - nx * h * 0.05, h2[1] - ny * h * 0.05);
      ctx.lineTo(h2[0] + nx * h * 0.05, h2[1] + ny * h * 0.05);
      ctx.moveTo(h2[0], h2[1]);
      ctx.lineTo(bladeX, bladeY);
      ctx.stroke();

      var w = h * 0.085;
      var bladeLen = h * 0.19;
      ctx.beginPath();
      ctx.moveTo(bladeX - nx * w, bladeY - ny * w);
      ctx.lineTo(bladeX + nx * w, bladeY + ny * w);
      ctx.lineTo(bladeX + ux * bladeLen, bladeY + uy * bladeLen);
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (propName === 'lawnmower') {
      h1 = at('h1');
      var deckX = joints.h1[0] + 0.18;
      var frontX = deckX + 0.30;
      ctx.lineWidth = Math.max(1.1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(h1[0], h1[1]);
      ctx.lineTo(px(deckX + 0.03), py(-0.14));
      ctx.stroke();

      ctx.lineWidth = Math.max(2.4, h * 0.11);
      ctx.beginPath();
      ctx.moveTo(px(deckX), py(-0.13));
      ctx.lineTo(px(frontX), py(-0.13));
      ctx.moveTo(px(deckX + 0.09), py(-0.21));
      ctx.lineTo(px(deckX + 0.21), py(-0.21));
      ctx.stroke();

      var wr = Math.max(1.6, h * 0.065);
      var w1x = px(deckX + 0.03);
      var w2x = px(frontX - 0.02);
      var wy = py(-0.07);
      ctx.beginPath();
      ctx.moveTo(w1x + wr, wy);
      ctx.arc(w1x, wy, wr, 0, Math.PI * 2);
      ctx.moveTo(w2x + wr, wy);
      ctx.arc(w2x, wy, wr, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (propName === 'wheelbarrow') {
      h1 = at('h1');
      var heave = joints.h1[1] + 0.35;
      var wheelX = px(0.62);
      var wheelY = py(-0.10);
      ctx.lineWidth = Math.max(1.2, h * 0.05);
      ctx.beginPath();
      ctx.moveTo(h1[0], h1[1]);
      ctx.lineTo(wheelX, wheelY);
      ctx.moveTo(px(0.32), py(-0.26 + heave * 0.7));
      ctx.lineTo(px(0.30), py(-0.12 + heave * 0.7));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(px(0.26), py(-0.30 + heave * 0.8));
      ctx.lineTo(px(0.56), py(-0.19 + heave * 0.3));
      ctx.lineTo(px(0.63), py(-0.38 + heave * 0.3));
      ctx.lineTo(px(0.22), py(-0.42 + heave * 0.8));
      ctx.closePath();
      ctx.fill();

      var br = Math.max(2.0, h * 0.095);
      ctx.lineWidth = Math.max(1.4, h * 0.055);
      ctx.beginPath();
      ctx.arc(wheelX, wheelY, br, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (propName === 'paint roller') {
      h1 = at('h1');
      h2 = at('h2');
      var dyRoller = joints.h1[1] + 0.60;
      var ry = -0.78 + dyRoller * 1.15;
      ctx.lineWidth = Math.max(1.1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(h2[0], h2[1]);
      ctx.lineTo(h1[0], h1[1]);
      ctx.lineTo(px(0.33), py(ry));
      ctx.lineTo(px(0.41), py(ry));
      ctx.stroke();

      ctx.lineWidth = Math.max(2.6, h * 0.11);
      ctx.beginPath();
      ctx.moveTo(px(0.43), py(ry - 0.09));
      ctx.lineTo(px(0.43), py(ry + 0.09));
      ctx.stroke();

      ctx.lineWidth = Math.max(1.0, h * 0.03);
      ctx.beginPath();
      ctx.moveTo(px(0.49), py(-0.10));
      ctx.lineTo(px(0.49), py(-1.02));
      ctx.stroke();
      return;
    }

    if (propName === 'chainsaw') {
      h1 = at('h1');
      h2 = at('h2');
      var noseX = px(joints.h1[0] + 0.08);
      var noseY = py(joints.h1[1] + 0.03);
      ctx.lineWidth = Math.max(2.8, h * 0.135);
      ctx.beginPath();
      ctx.moveTo(h2[0], h2[1]);
      ctx.lineTo(noseX, noseY);
      ctx.stroke();

      ctx.lineWidth = Math.max(1.8, h * 0.075);
      ctx.beginPath();
      ctx.moveTo(noseX, noseY);
      ctx.lineTo(px(joints.h1[0] + 0.34), py(joints.h1[1] + 0.24));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px(0.56), py(-0.11), Math.max(2.2, h * 0.105), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (propName === 'pickaxe') {
      h1 = at('h1');
      h2 = at('h2');
      tip = at('tool');
      dx = tip[0] - h1[0];
      dy = tip[1] - h1[1];
      len = Math.hypot(dx, dy) || 1;
      ux = dx / len;
      uy = dy / len;
      nx = -uy;
      ny = ux;
      ctx.lineWidth = Math.max(1.1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(h2[0], h2[1]);
      ctx.lineTo(tip[0], tip[1]);
      ctx.stroke();

      var span = h * 0.17;
      var sweep = h * 0.075;
      ctx.lineWidth = Math.max(1.6, h * 0.065);
      ctx.beginPath();
      ctx.moveTo(tip[0] - nx * span - ux * sweep, tip[1] - ny * span - uy * sweep);
      ctx.lineTo(tip[0], tip[1]);
      ctx.lineTo(tip[0] + nx * span - ux * sweep, tip[1] + ny * span - uy * sweep);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(px(0.46), py(-0.02));
      ctx.lineTo(px(0.55), py(-0.17));
      ctx.lineTo(px(0.65), py(-0.02));
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (propName === 'painting') {
      h1 = at('h1');
      h2 = at('h2');
      ctx.lineWidth = Math.max(1.1, h * 0.04);
      ctx.beginPath();
      ctx.moveTo(px(0.41), py(-0.03));
      ctx.lineTo(px(0.51), py(-0.88));
      ctx.lineTo(px(0.60), py(-0.03));
      ctx.moveTo(h1[0], h1[1]);
      ctx.lineTo(h1[0] + h * 0.14 * facing, h1[1] - h * 0.04);
      ctx.stroke();

      ctx.lineWidth = Math.max(1.3, h * 0.05);
      ctx.beginPath();
      ctx.moveTo(px(0.36), py(-0.46));
      ctx.lineTo(px(0.44), py(-0.82));
      ctx.lineTo(px(0.55), py(-0.80));
      ctx.lineTo(px(0.47), py(-0.44));
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(h2[0], h2[1], Math.max(1.5, h * 0.065), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (propName === 'yoga') {
      ctx.lineWidth = Math.max(1.8, h * 0.06);
      ctx.beginPath();
      ctx.moveTo(px(-0.34), py(-0.025));
      ctx.lineTo(px(0.34), py(-0.025));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px(-0.34), py(-0.045), Math.max(1.2, h * 0.04), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (propName === 'meditating') {
      ctx.lineWidth = Math.max(2.0, h * 0.07);
      ctx.beginPath();
      ctx.moveTo(px(-0.22), py(-0.03));
      ctx.lineTo(px(0.22), py(-0.03));
      ctx.stroke();

      // Minimal tree arching over the meditating figure
      ctx.lineWidth = Math.max(1.3, h * 0.05);
      ctx.beginPath();
      ctx.moveTo(px(-0.34), py(-0.03));
      ctx.lineTo(px(-0.32), py(-0.56));
      ctx.lineTo(px(-0.18), py(-0.82));
      ctx.stroke();

      ctx.lineWidth = Math.max(1.1, h * 0.045);
      var r1 = Math.max(2.2, h * 0.11);
      var r2 = Math.max(1.8, h * 0.09);
      ctx.beginPath();
      ctx.moveTo(px(-0.18) + r1, py(-0.92));
      ctx.arc(px(-0.18), py(-0.92), r1, 0, Math.PI * 2);
      ctx.moveTo(px(-0.31) + r2, py(-0.87));
      ctx.arc(px(-0.31), py(-0.87), r2, 0, Math.PI * 2);
      ctx.moveTo(px(-0.06) + r2, py(-0.86));
      ctx.arc(px(-0.06), py(-0.86), r2, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (propName === 'dancing') {
      var beat = elapsed / Config.CROWD.ACTIVITY_MOTION.DANCE_BEAT_SEC + hashUnit(seed + 0.59);
      var noteX = 0.28 + Math.sin(beat * Math.PI * 0.5) * 0.06;
      var noteY = -0.96 - Math.abs(Math.sin(beat * Math.PI)) * 0.12;
      ctx.beginPath();
      ctx.arc(px(noteX), py(noteY), Math.max(1.3, h * 0.05), 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = Math.max(1.0, h * 0.038);
      ctx.beginPath();
      ctx.moveTo(px(noteX + 0.04), py(noteY));
      ctx.lineTo(px(noteX + 0.04), py(noteY - 0.18));
      ctx.lineTo(px(noteX + 0.13), py(noteY - 0.12));
      ctx.stroke();
      return;
    }

    if (propName === 'playing guitar') {
      var lowerR = Math.max(2.2, h * 0.105);
      var upperR = Math.max(1.7, h * 0.075);
      ctx.beginPath();
      ctx.moveTo(px(-0.04) + lowerR, py(-0.43));
      ctx.arc(px(-0.04), py(-0.43), lowerR, 0, Math.PI * 2);
      ctx.moveTo(px(0.08) + upperR, py(-0.47));
      ctx.arc(px(0.08), py(-0.47), upperR, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = Math.max(1.5, h * 0.055);
      ctx.beginPath();
      ctx.moveTo(px(0.11), py(-0.49));
      ctx.lineTo(px(0.36), py(-0.58));
      ctx.stroke();

      ctx.lineWidth = Math.max(2.2, h * 0.085);
      ctx.beginPath();
      ctx.moveTo(px(0.36), py(-0.58));
      ctx.lineTo(px(0.41), py(-0.60));
      ctx.stroke();
      return;
    }

    if (propName === 'exercising') {
      h1 = at('h1');
      h2 = at('h2');
      var bar = h * 0.085;
      var plate = h * 0.055;
      ctx.lineWidth = Math.max(1.1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(h1[0] - bar, h1[1]);
      ctx.lineTo(h1[0] + bar, h1[1]);
      ctx.moveTo(h2[0] - bar, h2[1]);
      ctx.lineTo(h2[0] + bar, h2[1]);
      ctx.stroke();

      ctx.lineWidth = Math.max(2.0, h * 0.085);
      ctx.beginPath();
      ctx.moveTo(h1[0] - bar, h1[1] - plate);
      ctx.lineTo(h1[0] - bar, h1[1] + plate);
      ctx.moveTo(h1[0] + bar, h1[1] - plate);
      ctx.lineTo(h1[0] + bar, h1[1] + plate);
      ctx.moveTo(h2[0] - bar, h2[1] - plate);
      ctx.lineTo(h2[0] - bar, h2[1] + plate);
      ctx.moveTo(h2[0] + bar, h2[1] - plate);
      ctx.lineTo(h2[0] + bar, h2[1] + plate);
      ctx.stroke();
      return;
    }

    if (propName === 'juggling') {
      var cycle = elapsed / 0.9 + hashUnit(seed + 0.79);
      var ballR = Math.max(1.4, h * 0.052);
      ctx.beginPath();
      for (var k = 0; k < 3; k++) {
        var c = (cycle * 0.5 + k / 3) % 1;
        if (c < 0) {
          c += 1;
        }
        var goingRight = c < 0.5;
        var u = goingRight ? c * 2 : (c - 0.5) * 2;
        var bx = px(goingRight ? lerp(-0.24, 0.24, u) : lerp(0.24, -0.24, u));
        var by = py(-0.56 - 0.52 * 4 * u * (1 - u));
        ctx.moveTo(bx + ballR, by);
        ctx.arc(bx, by, ballR, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  // Draw a keyframed figure (see FIGURE_RIGS), h px tall, mirrored to face
  // facing (-1 | 1)
  function drawRig(ctx, h, joints, facing) {
    function at(key) {
      return [joints[key][0] * h * facing, joints[key][1] * h];
    }
    function path(keys) {
      var start = at(keys[0]);
      ctx.moveTo(start[0], start[1]);
      for (var i = 1; i < keys.length; i++) {
        var p = at(keys[i]);
        ctx.lineTo(p[0], p[1]);
      }
    }
    ctx.lineWidth = Math.max(1.6, h * 0.11);
    ctx.beginPath();
    path(['f1', 'k1', 'hip', 'k2', 'f2']);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.3, h * 0.085);
    ctx.beginPath();
    path(['h1', 'e1', 'sh', 'e2', 'h2']);
    ctx.stroke();

    ctx.lineWidth = Math.max(2.4, h * 0.19);
    ctx.beginPath();
    path(['hip', 'sh']);
    ctx.stroke();

    var head = at('head');
    ctx.beginPath();
    ctx.arc(head[0], head[1], h * 0.13, 0, Math.PI * 2);
    ctx.fill();

    if (joints.tip) {
      var hand = at('h1');
      var tip = at('tip');
      var len = Math.hypot(tip[0] - hand[0], tip[1] - hand[1]) || 1;
      var nx = -(tip[1] - hand[1]) / len;
      var ny = (tip[0] - hand[0]) / len;
      var guard = h * 0.07;
      ctx.lineWidth = Math.max(1, h * 0.035);
      ctx.beginPath();
      ctx.moveTo(hand[0], hand[1]);
      ctx.lineTo(tip[0], tip[1]);
      ctx.moveTo(hand[0] + nx * guard, hand[1] + ny * guard);
      ctx.lineTo(hand[0] - nx * guard, hand[1] - ny * guard);
      ctx.stroke();
    }
  }

  var DECK_HALF_DEPTH = 0.27; // Of beamThickness; the top face spans 0.29 each way
  var FRONT_DEPTH = 0.25; // Figures nearer than this are drawn before the items

  // Height in px of a figure's feet above the deck while it uses an item:
  // seated on top of a book. 0 for other uses, or if the item is not on the
  // plank
  function getUseLiftPx(use, physics, layout, h) {
    if (!use || !physics || !physics.objects) {
      return 0;
    }
    var obj = null;
    for (var i = 0; i < physics.objects.length; i++) {
      if (physics.objects[i] && physics.objects[i].id === use.objectId) {
        obj = physics.objects[i];
      }
    }
    if (!obj || (obj.state !== 'resting' && obj.state !== 'sliding')) {
      return 0;
    }
    var r = getTierRadiusPx(obj.tier, obj, layout);
    if (use.kind === 'sit-on') {
      return r * 0.98; // Top cover: see drawThickHardcoverManual
    }
    return 0;
  }

  // Height in px of a figure's feet above the deck: hopping, or using an item
  function getLiftPx(person, physics, layout, h) {
    if (person.state === 'sliding') {
      return 0;
    }
    var hopLift = (person.lift || 0) * layout.beamHalfLength;
    if (person.hop) {
      var u = clamp(typeof person.hop.u === 'number' ? person.hop.u : 0, 0, 1);
      return (1 - u) * getUseLiftPx(person.hop.fromUse, physics, layout, h) +
        u * getUseLiftPx(person.hop.toUse, physics, layout, h) + hopLift;
    }
    if (person.state === 'using') {
      return getUseLiftPx(person.use, physics, layout, h);
    }
    return hopLift;
  }

  // Drawn in front of the items: a figure sitting on one, or hopping over or
  // onto one
  function isInFrontOfItems(person) {
    if (person.state === 'using') {
      return Boolean(person.use) && person.use.kind === 'sit-on';
    }
    return Boolean(person.hop) || (person.depth || 0) > FRONT_DEPTH;
  }

  // Px down the screen (square to the beam) from the middle of the deck to a
  // figure's depth (see crowd.js pickDepth). Stays within the top face
  function getDepthPx(person, layout) {
    return clamp(person.depth || 0, -1, 1) * layout.beamThickness * DECK_HALF_DEPTH;
  }

  function lerp(from, to, t) {
    return from * (1 - t) + to * t; // Exact at both ends
  }

  function getFigureHeight(layout) {
    return Math.max(18, layout.beamLength * 0.04);
  }

  // Feet position on the ground at beam x, past a plank end. Ground spots are
  // kept at least half a figure apart. Where the screen has too little room
  // past the plank end (a phone held upright), the spots move in under the
  // outer end of the plank, rather than piling up at the screen edge.
  function getGroundPosition(x, layout, h) {
    var settings = Config.CROWD;
    var side = x < 0 ? -1 : 1;
    var edgeX = side < 0 ? settings.PLANK_LEFT_X : settings.PLANK_RIGHT_X;
    var half = layout.beamHalfLength;
    var depth = settings.GROUND_SPOTS * settings.MIN_SPACING;
    // Screen room past the plank end, less about half a figure
    var room = layout.fulcrumX - Math.abs(edgeX) * half - h * 0.25;

    var spread = Math.max(1, (h * 0.5) / (settings.MIN_SPACING * half));
    var span = depth * half * spread;
    var reach = Math.max(room, 0) + half * 0.5; // At most under the outer half of the plank half
    if (span > reach) {
      spread *= reach / span;
      span = reach;
    }
    var shift = Math.max(0, span - room); // How far the spots move in
    var offsetPx = Math.abs(x - edgeX) * half * spread - shift;

    return {
      x: layout.fulcrumX + side * (Math.abs(edgeX) * half + offsetPx),
      y: layout.groundY
    };
  }

  // Where to draw one figure: { x, y, rotation, layer }. physics (optional)
  // gives the items a figure may be up on or in
  function getCrowdPlacement(person, layout, theta, h, physics) {
    if (person.state === 'jumping' && person.jump) {
      var arc = person.jump.arc;
      var t = clamp(person.jump.elapsed / arc.duration, 0, 1);
      var surfaceOffset = getBeamTopSurfaceOffset(layout);
      var landing = getGroundPosition(arc.toX, layout, h);
      // The arc is in beam units. Shift it so that it starts on the deck and
      // ends on the drawn ground, whose height depends on the screen
      var startOffset = surfaceOffset - getDepthPx(person, layout);
      var startDx = arc.fromX * (Math.cos(theta) - 1) * layout.beamHalfLength +
        Math.sin(theta) * startOffset;
      var startDy = -Math.cos(theta) * startOffset;
      var endDx = landing.x - (layout.fulcrumX + arc.toX * layout.beamHalfLength);
      var endDy = landing.y - (layout.fulcrumY - arc.toY * layout.beamHalfLength);

      return {
        x: layout.fulcrumX + person.x * layout.beamHalfLength + lerp(startDx, endDx, t),
        y: layout.fulcrumY - person.y * layout.beamHalfLength + lerp(startDy, endDy, t),
        rotation: theta * (1 - t),
        layer: CROWD_LAYER.AIR
      };
    }

    // Everyone else is on the deck, or in line with it walking off an end
    var pos = getObjectScreenPosition(person, layout, theta);
    // A hop, or up on or in an item: height above the deck, square to the beam
    var lift = getLiftPx(person, physics, layout, h) - getDepthPx(person, layout);
    return {
      x: pos.x + Math.sin(theta) * lift,
      y: pos.y - Math.cos(theta) * lift,
      rotation: typeof person.rotation === 'number' ? person.rotation : theta,
      layer: CROWD_LAYER.PLANK
    };
  }

  // Offsets for a figure standing still. seed sets its own phase and pace
  function getIdleMotion(seed, elapsed) {
    var cfg = Config.CROWD.IDLE_MOTION;
    var t = elapsed * (1 + (hashUnit(seed + 0.17) * 2 - 1) * cfg.RATE_JITTER);

    function wave(periodSec, channel) {
      return Math.sin((t / periodSec + hashUnit(seed + channel)) * Math.PI * 2);
    }

    // u runs from 0 to 1 while the figure looks around, and is above 1 otherwise
    var cycle = t / cfg.LOOK_PERIOD_SEC + hashUnit(seed + 0.71);
    var u = (cycle - Math.floor(cycle)) * cfg.LOOK_PERIOD_SEC / cfg.LOOK_DURATION_SEC;
    // Flattened sine: the head turns, holds a moment, then swings the other way
    var look = u < 1 ? clamp(Math.sin(u * Math.PI * 2) * 1.8, -1, 1) : 0;

    return {
      sway: wave(cfg.SWAY_PERIOD_SEC, 0.31) * cfg.SWAY_RAD,
      bob: wave(cfg.BREATH_PERIOD_SEC, 0.47) * cfg.BREATH_BOB,
      arm: wave(cfg.ARM_PERIOD_SEC, 0.59) * cfg.ARM_SHUFFLE_RAD,
      look: look * cfg.LOOK_SHIFT,
      nod: 0
    };
  }

  // A talking speaker swaps between gesturing and standing
  function getTalkPose(seed, elapsed) {
    var period = Config.CROWD.TALK_MOTION.GESTURE_PERIOD_SEC;
    return Math.floor(elapsed / period + hashUnit(seed + 0.83) * 2) % 2 === 0 ? 'gesture' : 'stand';
  }

  // Head dip of a listener nodding along, as a fraction of figure height
  function getNod(seed, elapsed) {
    var cfg = Config.CROWD.TALK_MOTION;
    var wave = Math.sin((elapsed / cfg.NOD_PERIOD_SEC + hashUnit(seed + 0.91)) * Math.PI * 2);
    return Math.max(0, wave) * cfg.NOD_SHIFT;
  }

  // Small speech mark above a speaker's head, toward where it faces
  function drawSpeechMark(ctx, h, facing, palette) {
    var cx = facing * h * 0.32;
    var cy = -h * 1.2;
    var rx = h * 0.24;
    var ry = h * 0.16;
    ctx.save();
    ctx.lineWidth = Math.max(1.1, h * 0.055);
    ctx.fillStyle = palette.oatmeal || '#E6DEC8';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tail toward the head
    ctx.beginPath();
    ctx.moveTo(cx - facing * rx * 0.35, cy + ry * 0.8);
    ctx.lineTo(cx - facing * rx * 0.75, cy + ry * 1.7);
    ctx.lineTo(cx - facing * rx * 0.05, cy + ry * 0.95);
    ctx.stroke();
    // Three dots
    ctx.fillStyle = palette.ink;
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(cx + i * rx * 0.45, cy, Math.max(0.7, h * 0.03), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSpeechBubble(ctx, layout, physics, theta, palette, speech) {
    var figure = speech.speaker;
    var h = getFigureHeight(layout);
    var place = getCrowdPlacement(figure, layout, theta, h, physics);
    var headX = place.x + Math.sin(place.rotation) * h;
    var headY = place.y - Math.cos(place.rotation) * h;
    var margin = 8;
    var padding = 8;
    var lineHeight = 16;
    var maxTextWidth = Math.min(224, layout.width - 2 * (margin + padding));
    if (maxTextWidth <= 0) {
      return;
    }

    ctx.save();
    ctx.font = '13px ' + MENU_UI_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    var lines = [];
    var line = '';
    speech.text.split(' ').forEach(function (word) {
      var next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > maxTextWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    lines.push(line);
    var textWidth = Math.max.apply(null, lines.map(function (text) {
      return ctx.measureText(text).width;
    }));
    var width = Math.ceil(Math.min(textWidth, maxTextWidth)) + 2 * padding;
    var height = lines.length * lineHeight + 2 * padding;
    var x = clamp(headX - width / 2, margin, layout.width - margin - width);
    var y = Math.max(margin, headY - height - 14);
    var bottom = y + height;
    var tailX = clamp(headX, x + 12, x + width - 12);

    ctx.fillStyle = palette.oatmeal || '#E6DEC8';
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1;
    traceRoundedRect(ctx, x, y, width, height, 7);
    ctx.fill();
    ctx.stroke();
    if (headY > bottom + 5) {
      ctx.beginPath();
      ctx.moveTo(tailX - 4, bottom - 0.5);
      ctx.lineTo(clamp(headX, margin, layout.width - margin), headY - 5);
      ctx.lineTo(tailX + 4, bottom - 0.5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = palette.ink;
    lines.forEach(function (text, i) {
      ctx.fillText(text, x + padding, y + padding + (i + 0.5) * lineHeight, maxTextWidth);
    });
    ctx.restore();
  }

  // One limb of two equal segments, each angled from straight down. Equal angles
  // give a straight limb
  function traceLimb(ctx, x, y, segment, upper, lower) {
    var jointX = x + Math.sin(upper) * segment;
    var jointY = y + Math.cos(upper) * segment;
    ctx.moveTo(x, y);
    ctx.lineTo(jointX, jointY);
    ctx.lineTo(jointX + Math.sin(lower) * segment, jointY + Math.cos(lower) * segment);
  }

  // h is the figure height in px. figure: { swing, pose, facing, motion, rig },
  // where swing is the walking leg angle (null to stand still), pose a name
  // from Config.CROWD.POSE_SHAPES or null, facing -1 or 1, and rig (optional)
  // a keyframed figure (FIGURE_RIGS) drawn instead
  function drawSilhouetteFigure(ctx, h, figure) {
    if (figure.rig) {
      drawRig(ctx, h, figure.rig, figure.facing);
      if (figure.prop) {
        drawActivityProp(ctx, h, figure.prop, figure.rig, figure.facing, figure.seed || 0, figure.elapsed || 0);
      }
      return;
    }
    var shapes = Config.CROWD.POSE_SHAPES;
    var swing = figure.swing;
    var walking = swing !== null;
    var shape = (!walking && shapes[figure.pose]) || shapes.stand;
    var seated = Boolean(shape.thighs);
    var facing = figure.facing;
    var motion = figure.motion;
    var legLength = h * 0.38;
    var legWidth = Math.max(1.6, h * 0.11);
    var footY = -legWidth * 0.5;

    var hipX = 0;
    var hipY = footY; // Seated: the hips rest on the surface
    var leftLeg = 0;
    var rightLeg = 0;
    if (!seated) {
      var slant = walking ? 0 : -(shape.slant || 0) * facing;
      var spread = walking ? swing : shape.leg;
      leftLeg = slant - spread;
      rightLeg = slant + spread;
      // The hip dips as the legs spread, so the feet stay on the surface
      var drop = legLength * Math.cos(Math.max(Math.abs(leftLeg), Math.abs(rightLeg)));
      hipY = footY - drop;
      // Keeps the feet centred under the figure when both legs slant one way
      hipX = -(Math.tan(leftLeg) + Math.tan(rightLeg)) * drop * 0.5;
    }

    var lean = (shape.lean || 0) * facing + motion.sway;
    var torso = h * (0.22 + motion.bob);
    var neck = h * 0.22;
    var shoulderX = hipX + Math.sin(lean) * torso;
    var shoulderY = hipY - Math.cos(lean) * torso;

    ctx.lineWidth = legWidth;
    ctx.beginPath();
    if (seated) {
      for (var i = 0; i < shape.thighs.length; i++) {
        // The shin mirrors the thigh, so the foot comes down level with the hip
        var thigh = shape.thighs[i] * facing;
        traceLimb(ctx, hipX, hipY, legLength * 0.5, thigh, Math.PI * facing - thigh);
      }
    } else {
      ctx.moveTo(hipX + Math.tan(rightLeg) * (footY - hipY), footY);
      ctx.lineTo(hipX, hipY);
      ctx.lineTo(hipX + Math.tan(leftLeg) * (footY - hipY), footY);
    }
    ctx.stroke();

    // Arms: mirrored left and right, except seated, where both reach forward.
    // A carrier holds its item overhead, walking or not
    var upperArm = walking ? -swing * 0.9 : shape.arm[0];
    var foreArm = walking ? -swing * 0.9 : shape.arm[1];
    if (figure.carrying) {
      upperArm = shapes['arms-up'].arm[0];
      foreArm = shapes['arms-up'].arm[1];
    }
    var rightSide = seated ? facing : 1;
    var leftSide = seated ? facing * 0.75 : -1;
    ctx.lineWidth = Math.max(1.3, h * 0.085);
    ctx.beginPath();
    traceLimb(ctx, shoulderX, shoulderY, h * 0.145,
      upperArm * rightSide + motion.arm, foreArm * rightSide + motion.arm);
    traceLimb(ctx, shoulderX, shoulderY, h * 0.145,
      upperArm * leftSide + motion.arm, foreArm * leftSide + motion.arm);
    ctx.stroke();

    // Body
    ctx.lineWidth = Math.max(2.4, h * 0.19);
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(shoulderX, shoulderY);
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(shoulderX + Math.sin(lean) * neck + motion.look * h + (motion.nod || 0) * h * 0.5 * facing,
      shoulderY - Math.cos(lean) * neck + (motion.nod || 0) * h, h * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }

  // A jumper as vanishing pixels, in place of the smooth fade. False if that
  // cannot be drawn here
  function drawPixelFigure(ctx, h, entry) {
    var fade = ctx.globalAlpha;
    var ink = ctx.fillStyle;
    ctx.globalAlpha = 1;
    var drawn = drawDissolved(ctx, { left: -h, top: -h * 1.5, width: h * 2, height: h * 1.8 },
      getPixelBlockPx(h), entry.dissolve, entry.seed, function (target) {
        target.fillStyle = ink;
        target.strokeStyle = ink;
        target.lineCap = 'round';
        target.lineJoin = 'round';
        drawSilhouetteFigure(target, h, entry);
      });
    if (!drawn) {
      ctx.globalAlpha = fade;
    }
    return drawn;
  }

  // elapsed (optional): seconds, drives the idle movement and activities.
  // pass (optional): 'back' draws only the figures behind the items, 'front'
  // only those in front of them (see isInFrontOfItems); both by default
  function drawCrowd(ctx, layout, physics, palette, elapsed, pass, bubbleSpeaker) {
    if (!physics || !physics.crowd || physics.crowd.length === 0) {
      return;
    }
    var theta = typeof physics.theta === 'number' ? physics.theta : 0;
    var time = typeof elapsed === 'number' ? elapsed : (physics.elapsed || 0);
    var h = getFigureHeight(layout);
    // Ground covered by one full leg cycle (two steps)
    var stridePx = 4 * h * 0.38 * Math.sin(LEG_SWING_RAD);

    var queue = [];

    for (var i = 0; i < physics.crowd.length; i++) {
      var person = physics.crowd[i];
      if (!person) {
        continue;
      }
      if (pass && (pass === 'front') !== isInFrontOfItems(person)) {
        continue;
      }
      // Newcomers fade in; figures leaving the plank fade out (crowd.js)
      var alpha = typeof person.alpha === 'number' ? clamp(person.alpha, 0, 1) : 1;
      if (alpha <= 0.01) {
        continue;
      }

      // Phase follows distance walked, so the legs stop whenever the figure does
      var seed = person.id || (i + 1);
      var swing = null;
      var walking = person.state === 'walking' || person.state === 'leaving' || person.state === 'strolling';
      if (walking) {
        var cycles = (person.x || 0) * layout.beamHalfLength / stridePx + hashUnit(seed);
        swing = Math.sin(cycles * Math.PI * 2) * LEG_SWING_RAD;
      }
      var still = swing === null && person.state !== 'jumping' && person.state !== 'sliding';
      var talking = person.state === 'talking' && Boolean(person.talk);
      var speaking = talking && Boolean(person.talk.speaking);
      var carrying = Boolean(person.carry) && person.state !== 'sliding';
      var pose = person.state === 'jumping' || person.state === 'sliding' ? null : person.pose;
      var activity = still && !talking && !carrying ? getActivityRig(person, seed, time) : null;
      var motion = still && !activity ? getIdleMotion(seed, time) : NO_MOTION;
      if (speaking) {
        pose = getTalkPose(seed, time);
      } else if (talking) {
        motion.look = 0; // Listening: eyes on the speaker, nodding
        motion.nod = getNod(seed, time);
      } else if (person.state === 'using' && person.use) {
        pose = person.use.kind === 'sit-on' ? 'sitting' : Config.CROWD.LEAN_POSE;
      }

      queue.push({
        place: getCrowdPlacement(person, layout, theta, h, physics),
        alpha: alpha,
        dissolve: getDissolve(person),
        swing: swing,
        pose: pose,
        rig: activity ? activity.rig : null,
        prop: activity ? activity.prop : null,
        shift: activity ? activity.shift * h : 0,
        facing: person.direction < 0 ? -1 : 1,
        motion: motion,
        carrying: carrying,
        speechMark: speaking && person !== bubbleSpeaker,
        busy: activity || talking || person.state === 'using' ? 1 : 0,
        seed: seed,
        elapsed: time
      });
    }

    // Back to front: plank, then air; within a layer, figures doing something
    // are drawn over those just standing or walking, then lower feet are
    // nearer. Sorts the queue only: physics.crowd is shared with the crowd model
    queue.sort(function (a, b) {
      return (a.place.layer - b.place.layer) || (a.busy - b.busy) || (a.place.y - b.place.y);
    });

    for (var j = 0; j < queue.length; j++) {
      var entry = queue[j];
      ctx.save();
      ctx.globalAlpha = smoothstep(entry.alpha);
      ctx.translate(entry.place.x, entry.place.y);
      ctx.rotate(entry.place.rotation);
      if (entry.shift) {
        ctx.translate(entry.shift, 0); // Sword fighters' footwork, along the deck
      }
      ctx.fillStyle = palette.ink;
      ctx.strokeStyle = palette.ink;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (entry.dissolve === null || !drawPixelFigure(ctx, h, entry)) {
        drawSilhouetteFigure(ctx, h, entry);
      }
      if (entry.speechMark) {
        drawSpeechMark(ctx, h, entry.facing, palette);
      }
      ctx.restore();
    }
  }

  // Items a carrier has set down beside the plank, fading out
  function drawGroundObjects(ctx, layout, physics, elapsed, palette) {
    if (!physics || !physics.groundObjects || physics.groundObjects.length === 0) {
      return;
    }
    var h = getFigureHeight(layout);
    for (var i = 0; i < physics.groundObjects.length; i++) {
      var obj = physics.groundObjects[i];
      var alpha = typeof obj.alpha === 'number' ? clamp(obj.alpha, 0, 1) : 1;
      if (alpha <= 0.004) {
        continue;
      }
      var pos = getGroundPosition(obj.x, layout, h);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pos.x, pos.y);
      drawItemShape(ctx, obj.tier, getTierRadiusPx(obj.tier, obj, layout) * CARRIED_ITEM_SCALE, {
        palette: palette,
        scale: layout.scale,
        shadowAlpha: 0.6,
        steamAlpha: 0,
        elapsed: elapsed,
        seed: obj.id || (i + 1)
      });
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Layer 7: Central Glowing Dotted/Dashed Amber Golden Mean Bracket (#F4C97A)
  // ---------------------------------------------------------------------------
  function getGoldenBracketRect(layout) {
    var size = clamp(
      Math.min(layout.beamHalfLength * 0.45, layout.height * 0.27),
      96,
      235
    );
    var left = layout.fulcrumX - size * 0.5;
    // Matches Base Image.jpg: frames the center of the beam and overlaps upper fulcrum
    var bottom = layout.fulcrumY + layout.fulcrumHeight * 0.34;
    var top = bottom - size;
    return {
      x: left,
      y: top,
      w: size,
      h: size
    };
  }

  function drawGoldenMeanBackGlow(ctx, layout, elapsed, glowStrength) {
    if (glowStrength <= 0.01) {
      return;
    }
    var rect = getGoldenBracketRect(layout);
    var cx = rect.x + rect.w * 0.5;
    var cy = rect.y + rect.h * 0.5;
    var pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
    var radius = rect.w * (0.78 + 0.08 * pulse);

    ctx.save();
    var grad = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius);
    grad.addColorStop(0.0, 'rgba(244, 201, 122, ' + ((0.14 + 0.08 * pulse) * glowStrength).toFixed(3) + ')');
    grad.addColorStop(0.55, 'rgba(244, 201, 122, ' + ((0.06 + 0.04 * pulse) * glowStrength).toFixed(3) + ')');
    grad.addColorStop(1.0, 'rgba(244, 201, 122, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function plotBracketPerimeterDots(ctx, rect, dotsPerSide, dotRadius) {
    var x0 = rect.x;
    var y0 = rect.y;
    var x1 = rect.x + rect.w;
    var y1 = rect.y + rect.h;
    var i;
    var t;

    ctx.beginPath();
    // Top edge (left to right, inclusive of both top corners)
    for (i = 0; i <= dotsPerSide; i++) {
      t = i / dotsPerSide;
      var tx = x0 + rect.w * t;
      ctx.moveTo(tx + dotRadius, y0);
      ctx.arc(tx, y0, dotRadius, 0, Math.PI * 2);
    }
    // Bottom edge (left to right, inclusive of both bottom corners)
    for (i = 0; i <= dotsPerSide; i++) {
      t = i / dotsPerSide;
      var bx = x0 + rect.w * t;
      ctx.moveTo(bx + dotRadius, y1);
      ctx.arc(bx, y1, dotRadius, 0, Math.PI * 2);
    }
    // Left and right interior dots (excluding corners already plotted)
    for (i = 1; i < dotsPerSide; i++) {
      t = i / dotsPerSide;
      var sy = y0 + rect.h * t;
      ctx.moveTo(x0 + dotRadius, sy);
      ctx.arc(x0, sy, dotRadius, 0, Math.PI * 2);
      ctx.moveTo(x1 + dotRadius, sy);
      ctx.arc(x1, sy, dotRadius, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  function drawGoldenMeanBracket(ctx, layout, elapsed, glowStrength, palette) {
    var rect = getGoldenBracketRect(layout);
    var pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
    var activeStrength = clamp(glowStrength, 0, 1);

    // Choose even dot count matching the crisp dotted frame in Base Image.jpg
    var dotsPerSide = Math.max(12, Math.min(20, Math.round(rect.w / (10.5 * Math.max(0.75, layout.scale)))));
    var baseDotR = clamp(1.95 * layout.scale, 1.5, 2.6);

    ctx.save();

    // 1. Subtle dashed amber guide hairline connecting the bracket perimeter
    ctx.save();
    ctx.strokeStyle = palette.amber;
    ctx.globalAlpha = 0.08 + (0.14 + 0.08 * pulse) * activeStrength;
    ctx.lineWidth = Math.max(1.0, 1.2 * layout.scale);
    ctx.setLineDash([4, 6]);
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    // 2. Warm glowing amber bloom pass (pulses warmly while |theta| <= 4.5 deg)
    if (activeStrength > 0.02) {
      ctx.save();
      ctx.fillStyle = palette.amber;
      ctx.shadowColor = palette.amber;
      ctx.shadowBlur = (12 + 11 * pulse) * Math.max(0.8, layout.scale);
      ctx.globalAlpha = (0.34 + 0.24 * pulse) * activeStrength;
      plotBracketPerimeterDots(ctx, rect, dotsPerSide, baseDotR * (1.45 + 0.16 * pulse));
      ctx.restore();
    }

    // 3. Crisp amber dotted core (always gently visible as center target, bright & warm when active)
    ctx.save();
    ctx.fillStyle = activeStrength > 0.45 ? '#FBE5B0' : palette.amber;
    if (activeStrength > 0.05) {
      ctx.shadowColor = palette.amber;
      ctx.shadowBlur = (6 + 5 * pulse) * activeStrength;
    }
    ctx.globalAlpha = 0.28 + (0.54 + 0.18 * pulse) * activeStrength;
    plotBracketPerimeterDots(ctx, rect, dotsPerSide, baseDotR * (0.95 + 0.12 * pulse * activeStrength));
    ctx.restore();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Layer 8: Unifying Top Analog Grain Pass
  // ---------------------------------------------------------------------------
  function drawTopGrainPolish(ctx, layout, assets) {
    var grainPattern = assets && typeof assets.getPattern === 'function'
      ? assets.getPattern(ctx, 'grainOverlay', 'repeat')
      : null;
    if (!grainPattern) {
      return;
    }
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, layout.width, layout.height);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Visual Smoothing Update & Main Render Entry Point
  // ---------------------------------------------------------------------------
  function updateVisualSmoothing(elapsed, goldenTarget, mistTarget) {
    if (!visualState.initialized || visualState.lastElapsed < 0 || elapsed < visualState.lastElapsed) {
      visualState.goldenGlow = goldenTarget;
      visualState.mistIntensity = mistTarget;
      visualState.lastElapsed = elapsed;
      visualState.initialized = true;
      return;
    }

    var dt = clamp(elapsed - visualState.lastElapsed, 0, 0.1);
    visualState.lastElapsed = elapsed;

    if (dt > 0) {
      var glowBlend = 1 - Math.exp(-7.5 * dt);
      var mistBlend = 1 - Math.exp(-5.0 * dt);
      visualState.goldenGlow += (goldenTarget - visualState.goldenGlow) * glowBlend;
      visualState.mistIntensity += (mistTarget - visualState.mistIntensity) * mistBlend;
    }
  }

  function init(ctx, assets, configObj) {
    if (configObj) {
      Config = configObj;
    }
    visualState.stipplePattern = null;
    ensureDustPoints();
    if (ctx) {
      ensureStipplePattern(ctx);
    }
    return Mediocrity.Renderer;
  }

  function resetVisualState() {
    visualState.initialized = false;
    visualState.lastElapsed = -1;
    visualState.goldenGlow = 1.0;
    visualState.mistIntensity = 0.0;
  }

  // ---------------------------------------------------------------------------
  // Menu Copy (from notes/menu_copy.md) & Screen Layout / Rendering
  // ---------------------------------------------------------------------------
  var MENU_COPY = {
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
    Mediocrity.MenuCopy = MENU_COPY;
  }

  var MENU_SERIF = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif';
  var MENU_UI_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function traceRoundedRect(ctx, x, y, w, h, r) {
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

  function getDefaultTitleButtons() {
    var c = Mediocrity.MenuCopy || MENU_COPY;
    return [
      { id: 'zen', action: 'go', target: 'zen', label: c.title_zen, description: c.desc_zen },
      { id: 'arcade', action: 'go', target: 'arcade', label: c.title_arcade, description: c.desc_arcade },
      { id: 'settings', action: 'go', target: 'settings', label: c.title_settings, description: c.desc_settings },
      { id: 'credits', action: 'go', target: 'credits', label: c.title_credits, description: c.desc_credits }
    ];
  }

  function getScreenCopy(screen) {
    var c = Mediocrity.MenuCopy || MENU_COPY;
    if (screen === 'zen') {
      return { title: c.title_zen, description: c.desc_zen, note: c.theme_heading };
    }
    if (screen === 'arcade') {
      return { title: c.title_arcade, description: c.desc_arcade, note: '' };
    }
    if (screen === 'settings') {
      return { title: c.title_settings, description: c.desc_settings, note: '' };
    }
    if (screen === 'tracks') {
      return { title: c.background_tracks, description: c.desc_background_tracks, note: '' };
    }
    if (screen === 'credits') {
      return { title: c.title_credits, description: c.credits_thanks, helpers: c.credits_helpers };
    }
    return { title: 'Mediocrity', description: '', note: '' };
  }

  function computeScreenLayout(layout, screen, buttons, insets) {
    var safe = insets || { top: 0, right: 0, bottom: 0, left: 0 };
    var w = layout.width;
    var h = layout.height;
    var s = clamp(Math.min(w, h) / 720, 0.72, 1.25);
    var margin = layout.safeMargin || Math.max(16, Math.round(Math.min(w, h) * 0.032));
    var list = Array.isArray(buttons) ? buttons : (screen === 'title' ? getDefaultTitleButtons() : []);

    var back = null;
    if (screen && screen !== 'title') {
      if (screen === 'game') {
        var muteSize = Math.max(44, Math.round(48 * s));
        var gap = Math.max(8, Math.round(10 * s));
        back = {
          x: Math.round(margin + safe.left + muteSize + gap),
          y: Math.round(margin + safe.top),
          w: Math.max(80, Math.round(94 * s)),
          h: muteSize
        };
      } else {
        back = {
          x: Math.round(margin + safe.left),
          y: Math.round(margin + safe.top),
          w: Math.max(88, Math.round(104 * s)),
          h: Math.max(44, Math.round(44 * s))
        };
      }
    }

    var optionIndices = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].kind !== 'back' && list[i].id !== 'back') {
        optionIndices.push(i);
      }
    }

    var items = [];
    var panel = null;
    var headerY = 0;
    var ruleY = 0;
    var footerY = h - safe.bottom - Math.max(14, Math.round(18 * s));

    if (screen === 'title') {
      var compact = h < 520;
      var cardW = Math.round(Math.min(w - margin * 2 - safe.left - safe.right, 440));
      var cardX = Math.round((w - cardW) * 0.5);
      var headerSpace = compact ? Math.max(66, Math.round(h * 0.19)) : Math.max(110, Math.round(h * 0.24));
      var bottomSpace = compact ? 28 : 44;
      var availH = Math.max(160, h - safe.top - safe.bottom - headerSpace - bottomSpace);
      var count = Math.max(1, optionIndices.length);
      var cardGap = compact ? 8 : clamp(Math.round(13 * s), 10, 16);
      var cardH = clamp(Math.floor((availH - cardGap * (count - 1)) / count), 46, 78);
      var totalH = count * cardH + (count - 1) * cardGap;
      var startY = Math.round(safe.top + headerSpace + Math.max(0, (availH - totalH) * 0.35));

      headerY = Math.round(safe.top + Math.max(36, (startY - safe.top) * 0.56));
      ruleY = Math.round(headerY + Math.max(14, Math.round(18 * s)));

      for (var t = 0; t < optionIndices.length; t++) {
        var idx = optionIndices[t];
        items.push({
          index: idx,
          button: list[idx],
          x: cardX,
          y: Math.round(startY + t * (cardH + cardGap)),
          w: cardW,
          h: cardH
        });
      }
    } else if (screen !== 'game') {
      var topClear = (back ? (back.y + back.h) : (margin + safe.top)) + Math.max(14, Math.round(18 * s));
      var panelW = Math.round(Math.min(w - margin * 2 - safe.left - safe.right, 520));
      var maxPanelH = Math.max(180, h - topClear - margin - safe.bottom);
      var innerPad = Math.max(18, Math.round(24 * s));
      var footerSpace = screen === 'credits' ? Math.max(22, Math.round(26 * s)) : 0;
      var optOffset = Math.round(clamp(108 * s, 84, 128)) + (footerSpace ? 8 : 0);
      var optGap = clamp(Math.round(10 * s), 8, 14);
      var optCount = optionIndices.length;
      // Long lists (Background Tracks) grow the panel; on short windows the
      // cards then shrink so every row stays inside it
      var neededH = optOffset + optCount * 44 + Math.max(0, optCount - 1) * optGap + innerPad + footerSpace;
      var panelH = Math.round(Math.min(maxPanelH, Math.max(240, h * 0.56, neededH)));
      var panelX = Math.round((w - panelW) * 0.5);
      var panelY = Math.round(topClear + Math.max(0, (maxPanelH - panelH) * 0.28));
      panel = { x: panelX, y: panelY, w: panelW, h: panelH };

      if (optCount > 0) {
        var optTop = panelY + optOffset;
        var optAvail = Math.max(80, panelY + panelH - innerPad - footerSpace - optTop);
        var optH = clamp(Math.floor((optAvail - optGap * (optCount - 1)) / optCount), 30, 68);
        var optW = panelW - innerPad * 2;
        for (var k = 0; k < optionIndices.length; k++) {
          var oIdx = optionIndices[k];
          items.push({
            index: oIdx,
            button: list[oIdx],
            x: panelX + innerPad,
            y: Math.round(optTop + k * (optH + optGap)),
            w: optW,
            h: optH
          });
        }
      }
    }

    for (var b = 0; b < list.length; b++) {
      if ((list[b].kind === 'back' || list[b].id === 'back') && back) {
        items.push({
          index: b,
          button: list[b],
          x: back.x,
          y: back.y,
          w: back.w,
          h: back.h
        });
      }
    }

    items.sort(function (a, c) {
      return a.index - c.index;
    });

    return {
      scale: s,
      margin: margin,
      back: back,
      panel: panel,
      headerY: headerY,
      ruleY: ruleY,
      footerY: footerY,
      items: items
    };
  }

  function drawMenuCard(ctx, box, button, focused, hovered, palette, scale) {
    var active = focused || hovered;
    var r = Math.min(12, box.h * 0.22);
    var ink = Math.max(1.5, 2.0 * scale);

    ctx.save();

    // Grounded soft shadow
    traceRoundedRect(ctx, box.x, box.y + (active ? 4 : 3), box.w, box.h, r);
    ctx.fillStyle = active ? 'rgba(43, 40, 37, 0.24)' : 'rgba(43, 40, 37, 0.14)';
    ctx.fill();

    // Card fill with warm amber highlight on active focus/hover
    traceRoundedRect(ctx, box.x, box.y, box.w, box.h, r);
    if (active) {
      ctx.save();
      ctx.shadowColor = palette.amber;
      ctx.shadowBlur = focused ? 16 : 10;
      ctx.fillStyle = palette.creamLight;
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(230, 222, 200, 0.88)';
      ctx.fill();
    }

    // Left accent stripe when focused or hovered
    if (active) {
      ctx.save();
      traceRoundedRect(ctx, box.x, box.y, box.w, box.h, r);
      ctx.clip();
      ctx.fillStyle = palette.amber;
      ctx.fillRect(box.x, box.y, Math.max(6, Math.round(7 * scale)), box.h);
      ctx.restore();
    }

    // Hand-drawn ink border
    traceRoundedRect(ctx, box.x, box.y, box.w, box.h, r);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = active ? ink * 1.15 : ink * 0.85;
    ctx.stroke();

    if (focused) {
      traceRoundedRect(ctx, box.x - 2.5, box.y - 2.5, box.w + 5, box.h + 5, r + 2);
      ctx.strokeStyle = palette.amber;
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.stroke();
    }

    // Label & description text
    var padX = Math.max(18, Math.round(22 * scale));
    var textX = box.x + padX + (active ? Math.round(4 * scale) : 0);
    var maxTextW = Math.max(60, box.w - padX * 2 - Math.round(18 * scale));
    var hasDesc = Boolean(button.description);
    var titlePx = Math.round(clamp(box.h * (hasDesc ? 0.31 : 0.38), 15, 22));
    var descPx = Math.round(clamp(box.h * 0.20, 11, 14));

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.ink;
    ctx.font = 'bold ' + titlePx + 'px ' + MENU_SERIF;
    var titleY = hasDesc ? (box.y + box.h * 0.37) : (box.y + box.h * 0.5);
    ctx.fillText(button.label || '', textX, titleY, maxTextW);

    if (hasDesc) {
      ctx.fillStyle = palette.walnutMid || palette.charcoal;
      ctx.font = 'italic ' + descPx + 'px ' + MENU_SERIF;
      ctx.fillText(button.description, textX, box.y + box.h * 0.70, maxTextW);
    }

    // Right chevron cue
    var arrowX = box.x + box.w - Math.max(16, Math.round(20 * scale));
    var arrowY = box.y + box.h * 0.5;
    var arrowS = Math.max(4.5, 5.5 * scale);
    ctx.strokeStyle = active ? palette.ink : 'rgba(30, 27, 24, 0.45)';
    ctx.lineWidth = Math.max(1.6, 2 * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(arrowX - arrowS * 0.5, arrowY - arrowS);
    ctx.lineTo(arrowX + arrowS * 0.5, arrowY);
    ctx.lineTo(arrowX - arrowS * 0.5, arrowY + arrowS);
    ctx.stroke();

    ctx.restore();
  }

  function drawMenuScreen(ctx, layout, state, assets, palette) {
    var screen = state.screen || 'title';
    var buttons = Array.isArray(state.screenButtons) ? state.screenButtons : null;
    var focusIndex = typeof state.menuFocusIndex === 'number' ? state.menuFocusIndex : 0;
    var hoverIndex = typeof state.menuHoverIndex === 'number' ? state.menuHoverIndex : -1;
    var elapsed = typeof state.elapsed === 'number' ? state.elapsed : 0;

    // 1. Warm gouache backdrop
    drawBackdrop(ctx, layout, elapsed, assets, palette);

    // 2. Calm decorative beam silhouette behind the menu (static, no simulation)
    ctx.save();
    ctx.globalAlpha = 0.24;
    drawGroundShadow(ctx, layout, 0, DEFAULT_TIPPING_RAD);
    drawFulcrum(ctx, layout, assets, palette);
    drawBalanceBeam(ctx, layout, 0, assets, palette);
    ctx.restore();

    // Soft oatmeal veil so menu cards and copy stay crisp and calm
    ctx.save();
    ctx.fillStyle = 'rgba(230, 222, 200, 0.30)';
    ctx.fillRect(0, 0, layout.width, layout.height);
    ctx.restore();

    var metrics = computeScreenLayout(layout, screen, buttons, state.screenInsets);
    var s = metrics.scale;

    if (screen === 'title') {
      // Title wordmark
      var titleSize = Math.round(clamp(Math.min(layout.width * 0.09, layout.height * 0.075), 26, 48));
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold ' + titleSize + 'px ' + MENU_SERIF;
      ctx.shadowColor = palette.creamLight;
      ctx.shadowBlur = 10;
      ctx.fillStyle = palette.ink;
      ctx.fillText('MEDIOCRITY', layout.width * 0.5, metrics.headerY);
      ctx.fillText('MEDIOCRITY', layout.width * 0.5, metrics.headerY);
      ctx.restore();

      // Decorative level balance rule with amber center dot
      var ruleHalf = Math.min(layout.width * 0.22, 110);
      ctx.save();
      ctx.strokeStyle = palette.ink;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = Math.max(1.4, 1.8 * s);
      ctx.beginPath();
      ctx.moveTo(layout.width * 0.5 - ruleHalf, metrics.ruleY);
      ctx.lineTo(layout.width * 0.5 + ruleHalf, metrics.ruleY);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.amber;
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(layout.width * 0.5, metrics.ruleY, Math.max(3.5, 4.5 * s), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Four opening menu buttons
      for (var i = 0; i < metrics.items.length; i++) {
        var entry = metrics.items[i];
        if (entry.button.kind === 'back' || entry.button.id === 'back') {
          continue;
        }
        drawMenuCard(
          ctx,
          entry,
          entry.button,
          entry.index === focusIndex,
          entry.index === hoverIndex,
          palette,
          s
        );
      }

      // Subtle navigation hint
      var hintPx = Math.round(clamp(12 * s, 10, 14));
      ctx.save();
      ctx.font = hintPx + 'px ' + MENU_UI_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.ink;
      ctx.globalAlpha = 0.65;
      ctx.fillText('Arrows & Enter  ·  Click or Tap', layout.width * 0.5, metrics.footerY);
      ctx.restore();
    } else if (metrics.panel) {
      var panel = metrics.panel;
      var copy = getScreenCopy(screen);
      var r = Math.min(16, panel.w * 0.04);

      ctx.save();
      traceRoundedRect(ctx, panel.x, panel.y + 4, panel.w, panel.h, r);
      ctx.fillStyle = 'rgba(43, 40, 37, 0.16)';
      ctx.fill();

      traceRoundedRect(ctx, panel.x, panel.y, panel.w, panel.h, r);
      ctx.fillStyle = 'rgba(243, 237, 224, 0.90)';
      ctx.fill();
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = Math.max(1.6, 2.2 * s);
      ctx.stroke();

      var cx = panel.x + panel.w * 0.5;
      var maxW = panel.w - Math.max(36, Math.round(48 * s));
      var headingPx = Math.round(clamp(28 * s, 20, 34));
      var descPx = Math.round(clamp(15 * s, 12, 18));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.ink;
      ctx.font = 'bold ' + headingPx + 'px ' + MENU_SERIF;
      ctx.fillText(copy.title, cx, panel.y + Math.round(clamp(44 * s, 34, 52)), maxW);

      if (copy.description) {
        ctx.fillStyle = palette.walnutMid || palette.charcoal;
        ctx.font = 'italic ' + descPx + 'px ' + MENU_SERIF;
        ctx.fillText(copy.description, cx, panel.y + Math.round(clamp(78 * s, 62, 90)), maxW);
      }

      // Thin divider line
      var divY = panel.y + Math.round(clamp(102 * s, 82, 114));
      ctx.strokeStyle = 'rgba(30, 27, 24, 0.20)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(panel.x + 28, divY);
      ctx.lineTo(panel.x + panel.w - 28, divY);
      ctx.stroke();

      var hasOptionCards = false;
      for (var j = 0; j < metrics.items.length; j++) {
        var opt = metrics.items[j];
        if (opt.button.kind === 'back' || opt.button.id === 'back') {
          continue;
        }
        hasOptionCards = true;
        drawMenuCard(
          ctx,
          opt,
          opt.button,
          opt.index === focusIndex,
          opt.index === hoverIndex,
          palette,
          s
        );
      }

      if (copy.helpers) {
        ctx.fillStyle = palette.walnutMid || palette.charcoal;
        ctx.font = descPx + 'px ' + MENU_SERIF;
        ctx.fillText(copy.helpers, cx, panel.y + panel.h - Math.max(16, Math.round(20 * s)), maxW);
      } else if (!hasOptionCards && copy.note) {
        ctx.fillStyle = palette.ink;
        ctx.globalAlpha = 0.72;
        ctx.font = Math.round(clamp(16 * s, 13, 19)) + 'px ' + MENU_SERIF;
        ctx.fillText(copy.note, cx, divY + (panel.y + panel.h - divY) * 0.45, maxW);
      }
      ctx.restore();
    }

    drawTopGrainPolish(ctx, layout, assets);
  }

  function render(ctx, layout, state, assets) {
    if (!ctx || !layout) {
      return;
    }

    var safeState = state || {};
    var palette = getPalette(Config);

    if (safeState.screen && safeState.screen !== 'game') {
      drawMenuScreen(ctx, layout, safeState, assets, palette);
      return;
    }

    var physics = safeState.physics || null;
    var elapsed = typeof safeState.elapsed === 'number'
      ? safeState.elapsed
      : (physics && typeof physics.elapsed === 'number' ? physics.elapsed : 0);
    var theta = physics && typeof physics.theta === 'number'
      ? physics.theta
      : 0;
    var tippingRad = getTippingPointRad(Config, physics);

    var goldenActive = isGoldenMeanActive(safeState, Config);
    var mistTarget = 0;
    if (physics && physics.mode === 'soft_reset') {
      if (physics.softReset && physics.softReset.phase === 'sliding') {
        mistTarget = 1.0;
      } else if (physics.softReset && physics.softReset.phase === 'returning') {
        mistTarget = clamp(1 - (physics.softReset.progress || 0) * 1.4, 0, 0.7);
      }
    }

    updateVisualSmoothing(elapsed, goldenActive ? 1.0 : 0.0, mistTarget);

    // 1. Textured terracotta -> oatmeal -> sage backdrop with analog grain & dust
    drawBackdrop(ctx, layout, elapsed, assets, palette);

    // 2. Soft stippled ground shadow beneath fulcrum and tilting beam
    drawGroundShadow(ctx, layout, theta, tippingRad);

    // 3. Soft ambient amber aura behind the center Golden Mean zone
    drawGoldenMeanBackGlow(ctx, layout, elapsed, visualState.goldenGlow);

    // 4. Rounded dark walnut fulcrum
    drawFulcrum(ctx, layout, assets, palette);

    // 5. Thick 2.5D tilting wooden balance beam
    drawBalanceBeam(ctx, layout, theta, assets, palette);

    // 6. Soft-reset mist veil near the tipped beam edge
    drawSoftResetMist(ctx, layout, physics, elapsed);

    // 7. Optional drop aim preview, crowd silhouettes, and Everyday Desk items
    drawAimPreview(ctx, layout, safeState, palette);
    drawGroundObjects(ctx, layout, physics, elapsed, palette);
    var speech = physics && physics.mode !== 'soft_reset' && safeState.crowd && safeState.crowd.speech;
    var bubbleSpeaker = speech && speech.speaker;
    // Sitters on top of a book, and hoppers, are drawn in front of the items
    drawCrowd(ctx, layout, physics, palette, elapsed, 'back', bubbleSpeaker);
    drawObjects(ctx, layout, physics, elapsed, palette);
    drawCrowd(ctx, layout, physics, palette, elapsed, 'front', bubbleSpeaker);

    // 8. Central glowing dotted/dashed amber Golden Mean bracket (#F4C97A)
    drawGoldenMeanBracket(ctx, layout, elapsed, visualState.goldenGlow, palette);
    if (speech) {
      drawSpeechBubble(ctx, layout, physics, theta, palette, speech);
    }

    // 9. Ultra-light unifying analog print grain across the frame
    drawTopGrainPolish(ctx, layout, assets);
  }

  Mediocrity.Renderer = {
    init: init,
    render: render,
    resetVisualState: resetVisualState,
    isGoldenMeanActive: isGoldenMeanActive,
    getObjectScreenPosition: getObjectScreenPosition,
    getGoldenBracketRect: getGoldenBracketRect,
    getTierRadiusPx: getTierRadiusPx,
    drawItemShape: drawItemShape,
    drawCrowd: drawCrowd,
    drawObjects: drawObjects,
    drawGroundObjects: drawGroundObjects,
    getGroundPosition: getGroundPosition,
    computeScreenLayout: computeScreenLayout,
    MENU_COPY: MENU_COPY
  };
})(typeof window !== 'undefined' ? window : globalThis);
