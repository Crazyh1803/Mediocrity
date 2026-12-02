(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;
  var Data = Mediocrity.Data;

  if (!Config || !Data) {
    throw new Error('Mediocrity.Config and Mediocrity.Data must be loaded before js/hud.js');
  }

  // The HUD is painted on the game canvas (so it shares the illustration style),
  // with transparent DOM buttons in #hud-root laid over the interactive parts.

  var TAU = Math.PI * 2;

  // Spirit-level proportions as fractions of the inner track width (Base Image.jpg)
  var CENTER_FRACTION = 0.46;
  var BUBBLE_FRACTION = 0.11;
  // Normalized bubble position (-1..1) at which its center crosses a zone divider
  var BUBBLE_ZONE_EDGE = (CENTER_FRACTION * 0.5) / (0.5 - BUBBLE_FRACTION * 0.5);

  // Lightly under-damped spring for a liquid-feeling bubble
  var BUBBLE_STIFFNESS = 120;
  var BUBBLE_DAMPING = 18;

  var GOLDEN_WHISPER_SEC = 3.5;
  var CAPTION_SEC = 2.4;

  var SERIF_FONT = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif';

  // 7-row bitmap glyphs for the tape-deck style playtime counter
  var GLYPHS = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
    '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    ':': ['000', '010', '010', '000', '010', '010', '000'],
    'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
    'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110']
  };

  // Extents of each Renderer.drawItemShape drawing in radius units (origin = base center)
  var ICON_BOUNDS = {
    light: { cx: 0, w: 2.35, h: 2.2, fill: 0.74 },
    medium: { cx: 0.28, w: 2.6, h: 2.2, fill: 0.84 },
    heavy: { cx: 0, w: 2.7, h: 1.45, fill: 0.94 }
  };

  var activeController = null;
  var muteListeners = [];

  // ---------------------------------------------------------------------------
  // Pure Helpers
  // ---------------------------------------------------------------------------
  function clamp(value, minVal, maxVal) {
    return value < minVal ? minVal : (value > maxVal ? maxVal : value);
  }

  function approach(current, target, rate, dt) {
    var next = current + (target - current) * (1 - Math.exp(-rate * dt));
    return Math.abs(target - next) < 0.002 ? target : next;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatPlaytime(seconds) {
    // Small bias absorbs fixed-step float drift (60 * 1/60 can land just under 1)
    var total = Math.max(0, Math.floor((Number(seconds) || 0) + 1e-6));
    return pad2(Math.floor(total / 3600)) + ':' +
      pad2(Math.floor(total / 60) % 60) + ':' +
      pad2(total % 60);
  }

  // Progress from the latest unlocked pack toward the next locked one
  function getUnlockProgress(seconds, packs) {
    var list = packs || Data.vibePacks;
    var played = Math.max(0, Number(seconds) || 0);
    var floor = 0;
    for (var i = 0; i < list.length; i++) {
      var need = list[i].unlockSeconds;
      if (played < need) {
        return {
          next: list[i],
          ratio: clamp((played - floor) / (need - floor), 0, 1),
          complete: false
        };
      }
      floor = need;
    }
    return { next: null, ratio: 1, complete: true };
  }

  // Bubble drifts toward the heavy (low) side so it points at the active zone:
  // left when theta < 0, right when theta > 0.
  function computeBubbleTarget(theta, goldenRad, tippingRad) {
    var angle = Math.abs(theta || 0);
    var pos = angle <= goldenRad
      ? (angle / goldenRad) * BUBBLE_ZONE_EDGE
      : BUBBLE_ZONE_EDGE + ((angle - goldenRad) / (tippingRad - goldenRad)) * (1 - BUBBLE_ZONE_EDGE);
    return clamp(pos, 0, 1) * (theta < 0 ? -1 : 1);
  }

  function computeMetrics(layout, insets) {
    var safe = insets || { top: 0, right: 0, bottom: 0, left: 0 };
    var w = layout.width;
    var h = layout.height;
    var s = clamp(Math.min(w, h) / 720, 0.72, 1.25);
    var margin = layout.safeMargin;

    var muteSize = Math.max(44, Math.round(48 * s));
    var mute = { x: margin + safe.left, y: margin + safe.top, w: muteSize, h: muteSize };

    var barW = Math.min(clamp(layout.beamLength * 0.36, 180, 360), w * 0.8);
    var barH = clamp(barW * 0.105, 19, 36);
    var level = {
      x: layout.fulcrumX - barW * 0.5,
      y: layout.levelBarY - barH * 0.5,
      w: barW,
      h: barH
    };

    var slot = Math.round(clamp(Math.min(w, h) * 0.1, 50, 80));
    var gap = Math.round(slot * 0.28);
    var order = Config.WEIGHT_TIER_ORDER;
    var dockW = order.length * slot + (order.length - 1) * gap;
    var dockCenterY = Math.min(layout.dockY, h - safe.bottom - slot * 0.5 - 6);
    var dock = [];
    for (var i = 0; i < order.length; i++) {
      dock.push({
        tier: order[i],
        x: Math.round(w * 0.5 - dockW * 0.5 + i * (slot + gap)),
        y: Math.round(dockCenterY - slot * 0.5),
        w: slot,
        h: slot
      });
    }

    var px = Math.max(2, Math.round(3 * s * 2) / 2);
    var clock = {
      right: w - margin - safe.right,
      top: margin + safe.top,
      px: px
    };

    return { scale: s, margin: margin, mute: mute, level: level, dock: dock, clock: clock };
  }

  function roundedRect(ctx, x, y, w, h, r) {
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

  // Slightly uneven closed loop used for hand-drawn outlines
  function wobblyLoop(ctx, cx, cy, rx, ry, phase) {
    var steps = 28;
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var a = (i % steps) / steps * TAU;
      var wobble = 1 + 0.028 * Math.sin(a * 3 + phase) + 0.016 * Math.sin(a * 5 - phase * 2);
      var x = cx + Math.cos(a) * rx * wobble;
      var y = cy + Math.sin(a) * ry * wobble;
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
  }

  function pixelTextWidth(text, px) {
    var cols = 0;
    for (var i = 0; i < text.length; i++) {
      cols += (GLYPHS[text[i]] ? GLYPHS[text[i]][0].length : 5) + (i ? 1 : 0);
    }
    return cols * px;
  }

  function drawPixelText(ctx, text, x, y, px) {
    var cursor = x;
    ctx.beginPath();
    for (var i = 0; i < text.length; i++) {
      var glyph = GLYPHS[text[i]];
      if (glyph) {
        for (var row = 0; row < glyph.length; row++) {
          for (var col = 0; col < glyph[row].length; col++) {
            if (glyph[row][col] === '1') {
              ctx.rect(cursor + col * px, y + row * px, px * 1.06, px * 1.06);
            }
          }
        }
      }
      cursor += ((glyph ? glyph[0].length : 5) + 1) * px;
    }
    // Single fill so overlapping pixels never double up their alpha
    ctx.fill();
  }

  function drawSoftText(ctx, text, x, y, maxWidth, palette) {
    ctx.shadowColor = palette.creamLight;
    ctx.shadowBlur = 8;
    ctx.fillStyle = palette.ink;
    // Two passes build a readable cream halo on any part of the gradient
    ctx.fillText(text, x, y, maxWidth);
    ctx.fillText(text, x, y, maxWidth);
  }

  // ---------------------------------------------------------------------------
  // Painters
  // ---------------------------------------------------------------------------
  function drawSpiritLevel(ctx, m, view, palette) {
    var bar = m.level;
    var ink = Math.max(1.6, 2.3 * m.scale);
    var pad = Math.max(3.5, bar.h * 0.2);
    var ix = bar.x + pad;
    var iy = bar.y + pad;
    var iw = bar.w - pad * 2;
    var ih = bar.h - pad * 2;
    var sideW = iw * (1 - CENTER_FRACTION) * 0.5;
    var centerW = iw * CENTER_FRACTION;
    var pulse = 0.5 + 0.5 * Math.sin(view.time * 2.4);

    ctx.save();

    ctx.fillStyle = palette.shadow;
    roundedRect(ctx, bar.x, bar.y + bar.h * 0.16, bar.w, bar.h, bar.h * 0.32);
    ctx.fill();

    roundedRect(ctx, bar.x, bar.y, bar.w, bar.h, bar.h * 0.32);
    ctx.fillStyle = palette.oatmeal;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = ink;
    ctx.stroke();

    ctx.save();
    roundedRect(ctx, ix, iy, iw, ih, ih * 0.3);
    ctx.clip();
    ctx.fillStyle = palette.terracotta;
    ctx.fillRect(ix, iy, sideW, ih);
    ctx.fillStyle = palette.sage;
    ctx.fillRect(ix + sideW, iy, centerW, ih);
    ctx.fillStyle = palette.charcoal;
    ctx.fillRect(ix + sideW + centerW, iy, sideW, ih);

    // Golden Mean warms the sage center toward gold
    ctx.globalAlpha = view.golden * (0.30 + 0.16 * pulse);
    ctx.fillStyle = palette.amber;
    ctx.fillRect(ix + sideW, iy, centerW, ih);

    // The drifting side breathes gently
    ctx.fillStyle = palette.creamLight;
    ctx.globalAlpha = view.driftLeft * (0.10 + 0.14 * pulse);
    ctx.fillRect(ix, iy, sideW, ih);
    ctx.globalAlpha = view.driftRight * (0.10 + 0.14 * pulse);
    ctx.fillRect(ix + sideW + centerW, iy, sideW, ih);
    ctx.restore();

    roundedRect(ctx, ix, iy, iw, ih, ih * 0.3);
    ctx.moveTo(ix + sideW, iy);
    ctx.lineTo(ix + sideW, iy + ih);
    ctx.moveTo(ix + sideW + centerW, iy);
    ctx.lineTo(ix + sideW + centerW, iy + ih);
    ctx.lineWidth = ink * 0.85;
    ctx.stroke();

    // Bubble: a dome hanging from the top of the vial, stretching a little as it moves
    var bubbleW = iw * BUBBLE_FRACTION;
    var stretch = 1 + clamp(Math.abs(view.bubbleVel) * 0.12, 0, 0.3);
    var rx = bubbleW * 0.5 * stretch;
    var ry = ih * 0.78 / Math.sqrt(stretch);
    var bx = ix + iw * 0.5 + view.bubble * (iw - bubbleW) * 0.5;

    ctx.beginPath();
    ctx.ellipse(bx, iy, rx, ry, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = palette.creamLight;
    ctx.fill();
    if (view.golden > 0.01) {
      ctx.save();
      ctx.globalAlpha = view.golden;
      ctx.shadowColor = palette.amber;
      ctx.shadowBlur = 8 + 8 * pulse;
      ctx.fillStyle = palette.amber;
      ctx.fill();
      ctx.restore();
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 252, 242, 0.9)';
    ctx.beginPath();
    ctx.ellipse(bx - rx * 0.28, iy + ry * 0.34, rx * 0.34, ry * 0.18, 0, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  function drawWhisper(ctx, layout, m, view, palette) {
    if (!view.whisper || view.whisperAlpha <= 0.01) {
      return;
    }
    var fontPx = Math.round(clamp(15 * m.scale, 12, 18));
    ctx.save();
    ctx.globalAlpha = view.whisperAlpha * 0.85;
    ctx.font = 'italic ' + fontPx + 'px ' + SERIF_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    drawSoftText(ctx, view.whisper, layout.fulcrumX, m.level.y - Math.max(8, 11 * m.scale),
      layout.width - m.margin * 2, palette);
    ctx.restore();
  }

  function drawPadlock(ctx, x, y, w, h, open, palette) {
    var ink = Math.max(1.5, h * 0.065);
    var bodyH = h * 0.58;
    var bodyY = y + h - bodyH;
    var cx = x + w * 0.5;
    var arcR = w * 0.28;
    var arcY = y + arcR + h * 0.07;
    var lift = open ? h * 0.1 : 0;

    ctx.save();
    ctx.lineCap = 'round';

    // Shackle: thick ink stroke with a cream core
    ctx.beginPath();
    ctx.moveTo(cx - arcR, bodyY + 1);
    ctx.lineTo(cx - arcR, arcY - lift);
    ctx.arc(cx, arcY - lift, arcR, Math.PI, 0);
    ctx.lineTo(cx + arcR, open ? arcY : bodyY + 1);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = ink * 3;
    ctx.stroke();
    ctx.strokeStyle = palette.oatmeal;
    ctx.lineWidth = ink;
    ctx.stroke();

    roundedRect(ctx, x, bodyY, w, bodyH, w * 0.18);
    ctx.fillStyle = palette.oatmeal;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = ink;
    ctx.stroke();

    var holeY = bodyY + bodyH * 0.40;
    ctx.fillStyle = palette.ink;
    ctx.beginPath();
    ctx.arc(cx, holeY, w * 0.11, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.045, holeY);
    ctx.lineTo(cx + w * 0.045, holeY);
    ctx.lineTo(cx + w * 0.085, holeY + bodyH * 0.34);
    ctx.lineTo(cx - w * 0.085, holeY + bodyH * 0.34);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawPlaytime(ctx, m, playtimeSeconds, view, palette) {
    var px = m.clock.px;
    var time = formatPlaytime(playtimeSeconds);
    var label = Data.hud.playedLabel;
    var progress = getUnlockProgress(playtimeSeconds);

    var lineH = px * 7;
    var lineGap = px * 2;
    var blockH = lineH * 2 + lineGap;
    var textW = Math.max(pixelTextWidth(time, px), pixelTextWidth(label, px));
    var right = m.clock.right;
    var top = m.clock.top;
    var lockW = blockH * 0.74;
    var lockX = right - textW - px * 4 - lockW;
    var labelX = right - pixelTextWidth(label, px);
    var labelY = top + lineH + lineGap;

    ctx.save();
    drawPadlock(ctx, lockX, top, lockW, blockH, progress.complete, palette);

    // Digits soften while the clock rests outside the Golden Mean
    ctx.globalAlpha = 0.5 + 0.5 * view.ticking;
    ctx.fillStyle = palette.ink;
    drawPixelText(ctx, time, right - pixelTextWidth(time, px), top, px);
    drawPixelText(ctx, label, labelX, labelY, px);

    // Quiet pause mark beside "PLAYED"
    if (view.ticking < 0.99) {
      ctx.globalAlpha = 0.7 * (1 - view.ticking);
      ctx.fillRect(labelX - px * 5, labelY + px, px, px * 5);
      ctx.fillRect(labelX - px * 3, labelY + px, px, px * 5);
    }

    // Thin progress bar toward the next Vibe Pack
    var barX = lockX;
    var barY = top + blockH + px * 3;
    var barW = right - lockX;
    var barH = Math.max(6, px * 2.5);
    ctx.globalAlpha = 1;
    roundedRect(ctx, barX, barY, barW, barH, barH * 0.5);
    ctx.fillStyle = 'rgba(43, 40, 37, 0.28)';
    ctx.fill();
    if (progress.ratio > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = palette.creamLight;
      ctx.fillRect(barX, barY, barW * progress.ratio, barH);
      ctx.restore();
    }
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1.2, px * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawMuteIcon(ctx, box, muted, hover, palette) {
    var cx = box.x + box.w * 0.5;
    var cy = box.y + box.h * 0.5;
    var u = box.w / 48;

    ctx.save();
    wobblyLoop(ctx, cx, cy, box.w * 0.46, box.h * 0.46, 1.3);
    ctx.globalAlpha = 0.45 + 0.35 * hover;
    ctx.fillStyle = palette.creamLight;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1.4, 1.8 * u);
    ctx.stroke();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.6, 2.2 * u);
    ctx.beginPath();
    ctx.moveTo(cx - 12 * u, cy - 4 * u);
    ctx.lineTo(cx - 7 * u, cy - 4 * u);
    ctx.lineTo(cx, cy - 10 * u);
    ctx.lineTo(cx, cy + 10 * u);
    ctx.lineTo(cx - 7 * u, cy + 4 * u);
    ctx.lineTo(cx - 12 * u, cy + 4 * u);
    ctx.closePath();
    ctx.fillStyle = palette.oatmeal;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    if (muted) {
      ctx.moveTo(cx + 5 * u, cy - 4.5 * u);
      ctx.lineTo(cx + 13 * u, cy + 4.5 * u);
      ctx.moveTo(cx + 13 * u, cy - 4.5 * u);
      ctx.lineTo(cx + 5 * u, cy + 4.5 * u);
    } else {
      ctx.arc(cx + u, cy, 6 * u, -0.85, 0.85);
      ctx.moveTo(cx + u + Math.cos(-0.85) * 11.5 * u, cy + Math.sin(-0.85) * 11.5 * u);
      ctx.arc(cx + u, cy, 11.5 * u, -0.85, 0.85);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawDockSlot(ctx, box, active, hover, time, palette) {
    var bounds = ICON_BOUNDS[box.tier] || ICON_BOUNDS.medium;
    var lift = active * box.h * 0.08 + hover * box.h * 0.04;
    var cx = box.x + box.w * 0.5;
    var cy = box.y + box.h * 0.5 - lift;

    ctx.save();

    if (active > 0.01) {
      ctx.save();
      ctx.globalAlpha = active;
      wobblyLoop(ctx, cx, cy, box.w * 0.56, box.h * 0.56, 0.6 + box.x * 0.01);
      ctx.shadowColor = palette.amber;
      ctx.shadowBlur = 14 + 5 * Math.sin(time * 2.4);
      ctx.fillStyle = 'rgba(243, 237, 224, 0.72)';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Second offset pass gives the sketched double line
      wobblyLoop(ctx, cx + 0.8, cy - 0.6, box.w * 0.585, box.h * 0.575, 3.4);
      ctx.globalAlpha = active * 0.35;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      ctx.globalAlpha = active;
      ctx.fillStyle = palette.amber;
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 1.2;
      roundedRect(ctx, cx - box.w * 0.18, box.y + box.h * 1.06 - 3, box.w * 0.36, 5, 2.5);
      ctx.fill();
      ctx.stroke();
    }

    if (Mediocrity.Renderer && typeof Mediocrity.Renderer.drawItemShape === 'function') {
      var size = box.w * bounds.fill * (0.86 + 0.1 * active + 0.04 * hover);
      var r = Math.min(size / bounds.w, size / bounds.h);
      ctx.globalAlpha = clamp(0.68 + 0.32 * active + 0.2 * hover, 0, 1);
      ctx.translate(cx - bounds.cx * r, cy + bounds.h * r * 0.5);
      Mediocrity.Renderer.drawItemShape(ctx, box.tier, r, {
        palette: palette,
        scale: 0.9,
        shadowAlpha: 0,
        steamAlpha: 0
      });
    }

    ctx.restore();
  }

  function drawDockCaption(ctx, layout, m, view, palette) {
    var copy = view.captionTier ? Data.tiers[view.captionTier] : null;
    if (!copy || view.captionAlpha <= 0.01 || !m.dock.length) {
      return;
    }
    var fontPx = Math.round(clamp(13.5 * m.scale, 11, 16));
    ctx.save();
    ctx.globalAlpha = view.captionAlpha;
    ctx.font = 'italic ' + fontPx + 'px ' + SERIF_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    drawSoftText(ctx, copy.itemName + ' · ' + copy.tagline, layout.width * 0.5,
      m.dock[0].y - Math.max(9, m.dock[0].h * 0.2), layout.width - m.margin * 2, palette);
    ctx.restore();
  }

  function drawBackButton(ctx, box, label, focused, hovered, palette, scale) {
    var active = focused || hovered;
    var r = Math.min(box.h * 0.46, 14);
    var ink = Math.max(1.4, 1.9 * scale);

    ctx.save();
    // Subtle drop shadow
    roundedRect(ctx, box.x, box.y + (active ? 3 : 2), box.w, box.h, r);
    ctx.fillStyle = active ? 'rgba(43, 40, 37, 0.22)' : 'rgba(43, 40, 37, 0.14)';
    ctx.fill();

    // Pill fill
    roundedRect(ctx, box.x, box.y, box.w, box.h, r);
    if (active) {
      ctx.save();
      ctx.shadowColor = palette.amber;
      ctx.shadowBlur = focused ? 12 : 8;
      ctx.fillStyle = palette.creamLight;
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(243, 237, 224, 0.78)';
      ctx.fill();
    }

    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = active ? ink * 1.1 : ink;
    ctx.stroke();

    if (focused) {
      roundedRect(ctx, box.x - 2, box.y - 2, box.w + 4, box.h + 4, r + 2);
      ctx.strokeStyle = palette.amber;
      ctx.lineWidth = Math.max(1.4, 1.8 * scale);
      ctx.stroke();
    }

    // Left arrow
    var cy = box.y + box.h * 0.5;
    var arrowX = box.x + Math.max(14, box.h * 0.38);
    var arrowLen = Math.max(7, box.h * 0.20);
    var head = Math.max(4, box.h * 0.11);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1.8, 2.2 * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(arrowX + arrowLen, cy);
    ctx.lineTo(arrowX, cy);
    ctx.moveTo(arrowX + head, cy - head);
    ctx.lineTo(arrowX, cy);
    ctx.lineTo(arrowX + head, cy + head);
    ctx.stroke();

    // Label
    var textX = arrowX + arrowLen + Math.max(7, box.h * 0.18);
    var maxTextW = Math.max(24, (box.x + box.w - Math.max(10, box.h * 0.24)) - textX);
    var fontPx = Math.round(clamp(box.h * 0.34, 13, 17));
    ctx.fillStyle = palette.ink;
    ctx.font = 'bold ' + fontPx + 'px ' + SERIF_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label || 'Back', textX, cy + 0.5, maxTextW);

    ctx.restore();
  }

  function fallbackComputeScreenLayout(layout, screen, buttons, insets) {
    var safe = insets || { top: 0, right: 0, bottom: 0, left: 0 };
    var w = layout.width;
    var h = layout.height;
    var s = clamp(Math.min(w, h) / 720, 0.72, 1.25);
    var margin = layout.safeMargin || Math.max(16, Math.round(Math.min(w, h) * 0.032));
    var list = Array.isArray(buttons) ? buttons : [];
    var back = null;
    if (screen && screen !== 'title') {
      if (screen === 'game') {
        var muteSize = Math.max(44, Math.round(48 * s));
        back = {
          x: Math.round(margin + safe.left + muteSize + Math.max(8, Math.round(10 * s))),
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
    var items = [];
    var optIndices = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].kind === 'back' || list[i].id === 'back') {
        if (back) {
          items.push({ index: i, button: list[i], x: back.x, y: back.y, w: back.w, h: back.h });
        }
      } else {
        optIndices.push(i);
      }
    }
    if (optIndices.length > 0) {
      var cardW = Math.round(Math.min(w - margin * 2 - safe.left - safe.right, 440));
      var cardX = Math.round((w - cardW) * 0.5);
      var cardH = 64;
      var cardGap = 12;
      var startY = Math.round(h * 0.26);
      for (var j = 0; j < optIndices.length; j++) {
        var idx = optIndices[j];
        items.push({
          index: idx,
          button: list[idx],
          x: cardX,
          y: startY + j * (cardH + cardGap),
          w: cardW,
          h: cardH
        });
      }
    }
    items.sort(function (a, b) {
      return a.index - b.index;
    });
    return { scale: s, margin: margin, back: back, panel: null, items: items };
  }

  function computeScreenLayout(layout, screen, buttons, insets) {
    if (Mediocrity.Renderer && typeof Mediocrity.Renderer.computeScreenLayout === 'function') {
      return Mediocrity.Renderer.computeScreenLayout(layout, screen, buttons, insets);
    }
    return fallbackComputeScreenLayout(layout, screen, buttons, insets);
  }

  // ---------------------------------------------------------------------------
  // HUD Controller
  // ---------------------------------------------------------------------------
  function createController(hudRoot, app) {
    var appState = (app && app.state) ? app.state : { selectedTier: 'medium', muted: false, playtimeSeconds: 0 };
    var doc = hudRoot ? (hudRoot.ownerDocument || root.document) : (typeof document !== 'undefined' ? document : null);
    var screenRoot = (app && app.screenRoot)
      ? app.screenRoot
      : (doc && typeof doc.getElementById === 'function' ? doc.getElementById('screen-root') : null) || hudRoot;
    var metrics = null;
    var metricsLayout = null;
    var screenMetrics = null;
    var elements = [];
    var screenElements = [];
    var dockButtons = {};
    var muteButton = null;
    var lastScreenKey = null;
    var lastTier = appState.selectedTier;
    var captionTimer = 0;
    var goldenWhisperTimer = GOLDEN_WHISPER_SEC;
    var lastZoneId = null;

    // Animated values read by the painters; also exposed as state.hud
    var view = {
      time: 0,
      bubble: 0,
      bubbleVel: 0,
      golden: 1,
      driftLeft: 0,
      driftRight: 0,
      ticking: 1,
      whisper: Data.zones.golden_mean.whisper,
      whisperAlpha: 0,
      captionTier: null,
      captionAlpha: 0,
      hoverTier: null,
      muteHover: 0,
      muteHovered: false,
      active: {},
      hover: {}
    };

    Config.WEIGHT_TIER_ORDER.forEach(function (tier) {
      view.active[tier] = tier === appState.selectedTier ? 1 : 0;
      view.hover[tier] = 0;
    });

    function requestRedraw() {
      if (app && typeof app.renderNow === 'function' && !appState.running) {
        app.renderNow();
      }
    }

    function syncButtons() {
      Object.keys(dockButtons).forEach(function (tier) {
        dockButtons[tier].setAttribute('aria-pressed', String(tier === appState.selectedTier));
      });
      if (muteButton) {
        muteButton.setAttribute('aria-pressed', String(Boolean(appState.muted)));
      }
    }

    function setGameplayDomVisible(visible) {
      var show = Boolean(visible);
      if (hudRoot && hudRoot !== screenRoot) {
        hudRoot.hidden = !show;
        if (hudRoot.style) {
          hudRoot.style.display = show ? '' : 'none';
        }
      }
      elements.forEach(function (el) {
        el.disabled = !show;
        el.tabIndex = show ? 0 : -1;
        if (el.style) {
          el.style.display = show ? '' : 'none';
        }
      });
    }

    function clearScreenDom() {
      screenElements.forEach(function (el) {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      });
      screenElements.length = 0;
    }

    function getScreenButtons() {
      if (Array.isArray(appState.screenButtons)) {
        return appState.screenButtons;
      }
      if (app && app.screens && typeof app.screens.getButtons === 'function') {
        return app.screens.getButtons(appState.screen || 'title');
      }
      return [];
    }

    function placeScreenButtons() {
      if (!metricsLayout) {
        return;
      }
      var screen = appState.screen || 'game';
      var buttons = getScreenButtons();
      var insets = readInsets();
      appState.screenInsets = insets;
      screenMetrics = computeScreenLayout(metricsLayout, screen, buttons, insets);

      for (var i = 0; i < screenMetrics.items.length; i++) {
        var item = screenMetrics.items[i];
        var el = screenElements[item.index];
        if (el) {
          place(el, item);
        }
      }
    }

    function syncScreenFocusAttrs() {
      var focusIdx = typeof appState.menuFocusIndex === 'number' ? appState.menuFocusIndex : -1;
      for (var i = 0; i < screenElements.length; i++) {
        screenElements[i].setAttribute('data-focused', String(i === focusIdx));
      }
    }

    function rebuildScreenDom(force) {
      var screen = appState.screen || 'game';
      var buttons = getScreenButtons();
      var key = screen + ':' + buttons.map(function (b) { return [b.id, b.label, b.href].join('|'); }).join(',');
      setGameplayDomVisible(!appState.screen || screen === 'game');

      if (!force && key === lastScreenKey) {
        placeScreenButtons();
        syncScreenFocusAttrs();
        return;
      }
      lastScreenKey = key;
      clearScreenDom();

      if (screenRoot && doc) {
        buttons.forEach(function (btn, index) {
          var el = doc.createElement(btn.href ? 'a' : 'button');
          if (btn.href) {
            el.setAttribute('href', btn.href);
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener');
            el.setAttribute('data-interactive', 'true');
          } else {
            el.type = 'button';
            el.addEventListener('click', function () {
              if (app && app.screens && typeof app.screens.activateButton === 'function') {
                app.screens.activateButton(index);
              }
            });
          }
          el.className = 'hud-button';
          el.setAttribute('data-screen-button', btn.id || String(index));
          if (btn.action) {
            el.setAttribute('data-action', btn.action);
          }
          if (btn.target) {
            el.setAttribute('data-target', btn.target);
          }
          var ariaLabel = btn.description ? (btn.label + ' — ' + btn.description) : (btn.label || '');
          el.setAttribute('aria-label', ariaLabel);

          el.addEventListener('pointerenter', function (e) {
            if (e && e.pointerType === 'touch') {
              return;
            }
            appState.menuHoverIndex = index;
            if (appState.screen && appState.screen !== 'game') {
              appState.menuFocusIndex = index;
              syncScreenFocusAttrs();
            }
            requestRedraw();
          });
          el.addEventListener('pointerleave', function () {
            if (appState.menuHoverIndex === index) {
              appState.menuHoverIndex = -1;
              requestRedraw();
            }
          });
          el.addEventListener('focus', function () {
            if (appState.screen && appState.screen !== 'game') {
              appState.menuFocusIndex = index;
              syncScreenFocusAttrs();
              requestRedraw();
            }
          });

          screenRoot.appendChild(el);
          screenElements.push(el);
        });
      }

      placeScreenButtons();
      syncScreenFocusAttrs();
    }

    function focusScreenButton(index) {
      syncScreenFocusAttrs();
      var el = screenElements[index];
      if (el && typeof el.focus === 'function') {
        try {
          el.focus({ preventScroll: true });
        } catch (err) {
          try { el.focus(); } catch (err2) { /* stub DOM */ }
        }
      }
    }

    function hitTestMenu(x, y) {
      if (!screenMetrics && metricsLayout) {
        placeScreenButtons();
      }
      if (!screenMetrics || !screenMetrics.items) {
        return null;
      }
      for (var i = 0; i < screenMetrics.items.length; i++) {
        var item = screenMetrics.items[i];
        if (x >= item.x && x <= item.x + item.w && y >= item.y && y <= item.y + item.h) {
          return item;
        }
      }
      return null;
    }

    function selectTier(tier) {
      if (Mediocrity.Input && typeof Mediocrity.Input.setTier === 'function') {
        Mediocrity.Input.setTier(tier, 'dock');
      }
      appState.selectedTier = tier;
      captionTimer = CAPTION_SEC;
      view.captionTier = tier;
      syncButtons();
    }

    function setMuted(muted, source) {
      var next = Boolean(muted);
      if (next === Boolean(appState.muted)) {
        return next;
      }
      appState.muted = next;
      syncButtons();

      // Audio stub: Milestone 3 provides Mediocrity.Audio.setMuted or subscribes here
      if (Mediocrity.Audio && typeof Mediocrity.Audio.setMuted === 'function') {
        Mediocrity.Audio.setMuted(next);
      }
      muteListeners.forEach(function (fn) {
        try {
          fn(next, source || 'api');
        } catch (err) {
          // Keep mute listeners non-fatal
        }
      });
      return next;
    }

    function createButton(label, onClick, onHover) {
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'hud-button';
      button.setAttribute('aria-label', label);
      button.addEventListener('click', onClick);
      button.addEventListener('pointerenter', function (e) {
        // Touch has no hover; avoid a highlight that sticks after a tap
        if (e.pointerType !== 'touch') {
          onHover(true);
        }
      });
      button.addEventListener('pointerleave', function () {
        onHover(false);
      });
      hudRoot.appendChild(button);
      elements.push(button);
      return button;
    }

    function buildDom() {
      if (!hudRoot || !doc) {
        return;
      }
      muteButton = createButton(Data.hud.muteLabel, function () {
        setMuted(!appState.muted, 'hud');
      }, function (over) {
        view.muteHovered = over;
      });

      Config.WEIGHT_TIER_ORDER.forEach(function (tier) {
        var copy = Data.tiers[tier];
        var label = copy.label + ': ' + copy.itemName + ' (key ' + Config.WEIGHT_TIERS[tier].key + ')';
        dockButtons[tier] = createButton(label, function () {
          selectTier(tier);
        }, function (over) {
          if (over) {
            view.hoverTier = tier;
          } else if (view.hoverTier === tier) {
            view.hoverTier = null;
          }
        });
        dockButtons[tier].setAttribute('data-tier', tier);
      });
      syncButtons();
    }

    function readInsets() {
      var insets = { top: 0, right: 0, bottom: 0, left: 0 };
      if (hudRoot && typeof root.getComputedStyle === 'function') {
        // .hud-root carries the env(safe-area-inset-*) values as padding
        var style = root.getComputedStyle(hudRoot);
        insets.top = parseFloat(style.paddingTop) || 0;
        insets.right = parseFloat(style.paddingRight) || 0;
        insets.bottom = parseFloat(style.paddingBottom) || 0;
        insets.left = parseFloat(style.paddingLeft) || 0;
      }
      return insets;
    }

    function place(el, box) {
      el.style.left = box.x + 'px';
      el.style.top = box.y + 'px';
      el.style.width = box.w + 'px';
      el.style.height = box.h + 'px';
    }

    function onResize(layout) {
      if (!layout) {
        return;
      }
      metricsLayout = layout;
      var insets = readInsets();
      appState.screenInsets = insets;
      metrics = computeMetrics(layout, insets);
      if (muteButton) {
        place(muteButton, metrics.mute);
      }
      metrics.dock.forEach(function (box) {
        if (dockButtons[box.tier]) {
          // Hit areas absorb the gaps so a near-miss tap never drops an item
          var gap = Math.round(box.w * 0.28);
          place(dockButtons[box.tier], {
            x: box.x - gap * 0.5,
            y: box.y - gap * 0.5,
            w: box.w + gap,
            h: box.h + gap
          });
        }
      });
      placeScreenButtons();
    }

    function onScreenChange() {
      rebuildScreenDom(false);
    }

    function update(dt) {
      var safeDt = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? Math.min(dt, 0.1) : 0;
      if (!safeDt) {
        return;
      }
      var physics = appState.physics || null;
      var params = (physics && physics.params) ? physics.params : Config.PHYSICS;
      var theta = physics ? physics.theta : 0;
      var resetting = Boolean(physics && physics.mode === 'soft_reset');
      var zoneId = resetting ? null : (physics ? physics.angleZone : Config.ZONES.GOLDEN_MEAN);
      var inGolden = zoneId === Config.ZONES.GOLDEN_MEAN;

      view.time += safeDt;

      var target = computeBubbleTarget(theta, params.GOLDEN_MEAN_RAD, params.TIPPING_POINT_RAD);
      view.bubbleVel += ((target - view.bubble) * BUBBLE_STIFFNESS - view.bubbleVel * BUBBLE_DAMPING) * safeDt;
      view.bubble += view.bubbleVel * safeDt;
      if (Math.abs(view.bubble) > 1) {
        view.bubble = clamp(view.bubble, -1, 1);
        view.bubbleVel = 0;
      }

      view.golden = approach(view.golden, inGolden ? 1 : 0, 7, safeDt);
      view.driftLeft = approach(view.driftLeft, zoneId === Config.ZONES.SLACKERS ? 1 : 0, 6, safeDt);
      view.driftRight = approach(view.driftRight, zoneId === Config.ZONES.OVERACHIEVERS ? 1 : 0, 6, safeDt);
      view.ticking = approach(view.ticking, (!physics || physics.clockTicking) ? 1 : 0, 4, safeDt);

      // Whisper: lingers while drifting, fades away after a moment of balance
      if (zoneId !== lastZoneId) {
        lastZoneId = zoneId;
        goldenWhisperTimer = GOLDEN_WHISPER_SEC;
      }
      goldenWhisperTimer = Math.max(0, goldenWhisperTimer - safeDt);
      var zoneCopy = zoneId ? Data.zones[zoneId] : null;
      var whisper = zoneCopy ? zoneCopy.whisper : null;
      if (whisper && whisper !== view.whisper && view.whisperAlpha < 0.05) {
        view.whisper = whisper;
      }
      var showWhisper = whisper === view.whisper && (!inGolden || goldenWhisperTimer > 0);
      view.whisperAlpha = approach(view.whisperAlpha, showWhisper ? 1 : 0, showWhisper ? 3 : 5, safeDt);

      // Dock highlight and caption (tier may change via keys or wheel too)
      var tier = appState.selectedTier;
      if (tier !== lastTier) {
        lastTier = tier;
        captionTimer = CAPTION_SEC;
        syncButtons();
      }
      captionTimer = Math.max(0, captionTimer - safeDt);
      var captionTier = view.hoverTier || (captionTimer > 0 ? tier : null);
      if (captionTier) {
        view.captionTier = captionTier;
      }
      view.captionAlpha = approach(view.captionAlpha, captionTier ? 1 : 0, captionTier ? 10 : 4, safeDt);

      Config.WEIGHT_TIER_ORDER.forEach(function (id) {
        view.active[id] = approach(view.active[id], id === tier ? 1 : 0, 14, safeDt);
        view.hover[id] = approach(view.hover[id], id === view.hoverTier ? 1 : 0, 14, safeDt);
      });
      view.muteHover = approach(view.muteHover, view.muteHovered ? 1 : 0, 14, safeDt);
    }

    function render(ctx, layout, state) {
      if (!ctx || !layout) {
        return;
      }
      if (layout !== metricsLayout) {
        onResize(layout);
      }
      var current = state || appState;
      var palette = Config.PALETTE;
      var m = metrics;
      var screen = current.screen || 'game';
      var buttons = Array.isArray(current.screenButtons) ? current.screenButtons : getScreenButtons();
      screenMetrics = computeScreenLayout(layout, screen, buttons, current.screenInsets);

      ctx.save();
      if (!current.screen || screen === 'game') {
        drawWhisper(ctx, layout, m, view, palette);
        drawSpiritLevel(ctx, m, view, palette);
        drawPlaytime(ctx, m, current.playtimeSeconds, view, palette);
        drawMuteIcon(ctx, m.mute, Boolean(current.muted), view.muteHover, palette);
        m.dock.forEach(function (box) {
          drawDockSlot(ctx, box, view.active[box.tier], view.hover[box.tier], view.time, palette);
        });
        drawDockCaption(ctx, layout, m, view, palette);
      }

      if (current.screen && screen !== 'title' && screenMetrics && screenMetrics.back) {
        var backItem = null;
        for (var i = 0; i < screenMetrics.items.length; i++) {
          var candidate = screenMetrics.items[i];
          if (candidate.button && (candidate.button.kind === 'back' || candidate.button.id === 'back')) {
            backItem = candidate;
            break;
          }
        }
        var backIdx = backItem ? backItem.index : -1;
        var backLabel = (backItem && backItem.button && backItem.button.label)
          || (Mediocrity.MenuCopy && Mediocrity.MenuCopy.back)
          || 'Back';
        var isFocused = screen !== 'game' && backIdx >= 0 && current.menuFocusIndex === backIdx;
        var isHovered = backIdx >= 0 && current.menuHoverIndex === backIdx;
        drawBackButton(ctx, screenMetrics.back, backLabel, isFocused, isHovered, palette, screenMetrics.scale);
      }
      ctx.restore();
    }

    function destroy() {
      elements.forEach(function (el) {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      });
      elements.length = 0;
      clearScreenDom();
      dockButtons = {};
      muteButton = null;
      lastScreenKey = null;
    }

    buildDom();
    if (app && typeof app.getLayout === 'function') {
      onResize(app.getLayout());
    }
    rebuildScreenDom(true);

    return {
      view: view,
      update: update,
      render: render,
      onResize: onResize,
      onScreenChange: onScreenChange,
      focusScreenButton: focusScreenButton,
      hitTestMenu: hitTestMenu,
      getScreenLayout: function () {
        return screenMetrics;
      },
      setMuted: setMuted,
      isMuted: function () {
        return Boolean(appState.muted);
      },
      destroy: destroy
    };
  }

  // ---------------------------------------------------------------------------
  // Public Global Namespace Export (classic script, no modules)
  // ---------------------------------------------------------------------------
  function destroy() {
    if (activeController) {
      activeController.destroy();
      activeController = null;
    }
  }

  function init(hudRoot, app) {
    destroy();
    activeController = createController(hudRoot, app);
    return activeController.view;
  }

  Mediocrity.HUD = {
    init: init,
    destroy: destroy,
    update: function (dt) {
      if (activeController) {
        activeController.update(dt);
      }
    },
    render: function (ctx, layout, state) {
      if (activeController) {
        activeController.render(ctx, layout, state);
      }
    },
    onResize: function (layout) {
      if (activeController) {
        activeController.onResize(layout);
      }
    },
    onScreenChange: function () {
      if (activeController) {
        activeController.onScreenChange();
      }
    },
    focusScreenButton: function (index) {
      if (activeController) {
        activeController.focusScreenButton(index);
      }
    },
    hitTestMenu: function (x, y) {
      return activeController ? activeController.hitTestMenu(x, y) : null;
    },
    getScreenLayout: function () {
      return activeController ? activeController.getScreenLayout() : null;
    },
    setMuted: function (muted, source) {
      return activeController ? activeController.setMuted(muted, source) : false;
    },
    toggleMute: function () {
      return activeController
        ? activeController.setMuted(!activeController.isMuted())
        : false;
    },
    isMuted: function () {
      return activeController ? activeController.isMuted() : false;
    },
    onMuteChange: function (fn) {
      if (typeof fn === 'function') {
        muteListeners.push(fn);
      }
    },
    formatPlaytime: formatPlaytime,
    getUnlockProgress: getUnlockProgress,
    computeBubbleTarget: computeBubbleTarget,
    computeMetrics: computeMetrics,
    computeScreenLayout: computeScreenLayout
  };
})(typeof window !== 'undefined' ? window : globalThis);
