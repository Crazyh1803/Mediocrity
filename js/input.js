(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config || {};

  var DEFAULT_TIER_ORDER = ['light', 'medium', 'heavy'];
  var DEFAULT_INPUT_CFG = {
    DROP_DEBOUNCE_SEC: 0.24,
    WHEEL_THRESHOLD: 24,
    WHEEL_COOLDOWN_SEC: 0.12,
    WHEEL_RESET_SEC: 0.22,
    PREVIEW_FADE_IN_SPEED: 14.0,
    PREVIEW_FADE_OUT_SPEED: 11.0,
    TIER_FLASH_DURATION: 0.22,
    TOUCH_MOUSE_GUARD_MS: 500,
    MAX_DROP_START_Y: 1.25
  };

  var activeController = null;

  // ---------------------------------------------------------------------------
  // Pure Helpers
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

  function getNowMs() {
    if (typeof root.performance !== 'undefined' && typeof root.performance.now === 'function') {
      return root.performance.now();
    }
    return Date.now();
  }

  function getInputConfig(cfg) {
    var src = (cfg && cfg.INPUT) ? cfg.INPUT : (Config.INPUT || {});
    var out = {};
    for (var key in DEFAULT_INPUT_CFG) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_INPUT_CFG, key)) {
        out[key] = typeof src[key] === 'number' ? src[key] : DEFAULT_INPUT_CFG[key];
      }
    }
    return out;
  }

  function getTierOrder(cfg) {
    if (cfg && Array.isArray(cfg.WEIGHT_TIER_ORDER) && cfg.WEIGHT_TIER_ORDER.length > 0) {
      return cfg.WEIGHT_TIER_ORDER;
    }
    if (Config.WEIGHT_TIER_ORDER && Config.WEIGHT_TIER_ORDER.length > 0) {
      return Config.WEIGHT_TIER_ORDER;
    }
    return DEFAULT_TIER_ORDER;
  }

  function resolveTierId(tierRef, cfg) {
    var order = getTierOrder(cfg);
    var tiers = (cfg && cfg.WEIGHT_TIERS) ? cfg.WEIGHT_TIERS : (Config.WEIGHT_TIERS || null);

    if (Mediocrity.Physics && typeof Mediocrity.Physics.getWeightTier === 'function') {
      var resolved = Mediocrity.Physics.getWeightTier(tierRef, tiers);
      if (resolved && resolved.id) {
        return resolved.id;
      }
    }

    if (typeof tierRef === 'number') {
      return order[tierRef] || null;
    }
    if (typeof tierRef === 'object' && tierRef && tierRef.id) {
      return order.indexOf(tierRef.id) !== -1 ? tierRef.id : null;
    }
    if (typeof tierRef === 'string') {
      var lower = tierRef.toLowerCase();
      if (order.indexOf(lower) !== -1) {
        return lower;
      }
      if (lower === '1') {
        return order[0] || 'light';
      }
      if (lower === '2') {
        return order[1] || 'medium';
      }
      if (lower === '3') {
        return order[2] || 'heavy';
      }
    }
    return null;
  }

  function computeDropStartY(layout, physics, aimX, cfg) {
    var activeCfg = cfg || Config;
    var inputCfg = getInputConfig(activeCfg);
    var physCfg = (physics && physics.params)
      ? physics.params
      : (activeCfg.PHYSICS || {});

    var theta = physics && typeof physics.theta === 'number' ? physics.theta : 0;
    var x = typeof aimX === 'number' && isFinite(aimX) ? aimX : 0;
    var surfaceY = -x * Math.tan(theta);
    var defaultStartY = typeof physCfg.DROP_START_Y === 'number' ? physCfg.DROP_START_Y : 0.78;
    var minClearY = Math.max(defaultStartY * 0.85, surfaceY + 0.36);

    if (!layout || !layout.beamHalfLength || typeof layout.dropZoneY !== 'number') {
      return Math.max(defaultStartY, surfaceY + 0.35);
    }

    var surfaceOffset = (layout.beamThickness || 20) * 0.43;
    var dropZoneWorldY = (layout.fulcrumY - layout.dropZoneY - surfaceOffset) / layout.beamHalfLength;
    return clamp(dropZoneWorldY, minClearY, inputCfg.MAX_DROP_START_Y);
  }

  function isEditableTarget(target) {
    if (!target || typeof target !== 'object') {
      return false;
    }
    var tag = target.tagName ? String(target.tagName).toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    if (target.isContentEditable) {
      return true;
    }
    return false;
  }

  function isHudTarget(target, hudRoot, canvas) {
    if (!target || target === canvas) {
      return false;
    }
    if (hudRoot && typeof hudRoot.contains === 'function' && hudRoot.contains(target)) {
      return true;
    }
    if (typeof target.closest === 'function') {
      if (target.closest('#hud-root, .hud-root, button, [data-interactive="true"], [data-hud-interactive="true"], [role="button"], a, input, select, textarea')) {
        return true;
      }
    }
    return false;
  }

  function mapKeyToTier(event, cfg) {
    var order = getTierOrder(cfg);
    var key = event.key;
    var code = event.code;

    if (key === '1' || code === 'Digit1' || code === 'Numpad1') {
      return order[0] || 'light';
    }
    if (key === '2' || code === 'Digit2' || code === 'Numpad2') {
      return order[1] || 'medium';
    }
    if (key === '3' || code === 'Digit3' || code === 'Numpad3') {
      return order[2] || 'heavy';
    }
    return null;
  }

  function findTouchById(touchList, touchId) {
    if (!touchList || typeof touchList.length !== 'number') {
      return null;
    }
    for (var i = 0; i < touchList.length; i++) {
      if (touchList[i] && touchList[i].identifier === touchId) {
        return touchList[i];
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Input Controller Factory
  // ---------------------------------------------------------------------------
  function createController(canvas, app) {
    var cfg = (app && app.config) ? app.config : Config;
    var inputCfg = getInputConfig(cfg);
    var appState = (app && app.state) ? app.state : { selectedTier: 'medium', paused: false, physics: null };
    var hudRoot = (app && app.hudRoot)
      ? app.hudRoot
      : (typeof document !== 'undefined' && document.getElementById ? document.getElementById('hud-root') : null);

    var initialTier = resolveTierId(appState.selectedTier, cfg) || 'medium';
    appState.selectedTier = initialTier;

    var currentLayout = (app && typeof app.getLayout === 'function') ? app.getLayout() : null;
    var tierListeners = [];
    var dropListeners = [];
    var boundListeners = [];

    var wheelAccum = 0;
    var wheelCooldown = 0;
    var wheelIdleTimer = 0;
    var lastTouchTimeMs = -Infinity;
    var pendingMenuTouch = null;

    function isGameScreen() {
      return !appState.screen || appState.screen === 'game';
    }

    function clientToCanvasLocal(clientX, clientY) {
      var layout = getLayout();
      var localX = clientX;
      var localY = clientY;
      if (canvas && typeof canvas.getBoundingClientRect === 'function') {
        var rect = canvas.getBoundingClientRect();
        if (rect && typeof rect.left === 'number') {
          localX = clientX - rect.left;
          localY = clientY - rect.top;
          if (layout && rect.width > 0 && Math.abs(rect.width - layout.width) > 0.5) {
            localX = localX * (layout.width / rect.width);
          }
          if (layout && rect.height > 0 && Math.abs(rect.height - layout.height) > 0.5) {
            localY = localY * (layout.height / rect.height);
          }
        }
      }
      return { x: localX, y: localY };
    }

    function hitTestMenuAtClient(clientX, clientY) {
      if (typeof clientX !== 'number' || typeof clientY !== 'number' || !isFinite(clientX) || !isFinite(clientY)) {
        return null;
      }
      var pt = clientToCanvasLocal(clientX, clientY);
      if (Mediocrity.HUD && typeof Mediocrity.HUD.hitTestMenu === 'function') {
        return Mediocrity.HUD.hitTestMenu(pt.x, pt.y);
      }
      if (Mediocrity.Renderer && typeof Mediocrity.Renderer.computeScreenLayout === 'function') {
        var layout = getLayout();
        if (!layout) {
          return null;
        }
        var buttons = Array.isArray(appState.screenButtons)
          ? appState.screenButtons
          : (app && app.screens ? app.screens.getButtons() : []);
        var m = Mediocrity.Renderer.computeScreenLayout(layout, appState.screen, buttons, appState.screenInsets);
        for (var i = 0; i < m.items.length; i++) {
          var item = m.items[i];
          if (pt.x >= item.x && pt.x <= item.x + item.w && pt.y >= item.y && pt.y <= item.y + item.h) {
            return item;
          }
        }
      }
      return null;
    }

    function updateMenuHoverFromClient(clientX, clientY) {
      var hit = hitTestMenuAtClient(clientX, clientY);
      var nextHover = hit ? hit.index : -1;
      var changed = appState.menuHoverIndex !== nextHover;
      appState.menuHoverIndex = nextHover;
      if (hit && appState.menuFocusIndex !== hit.index) {
        appState.menuFocusIndex = hit.index;
        changed = true;
      }
      if (changed && app && typeof app.renderNow === 'function' && !appState.running) {
        app.renderNow();
      }
    }

    function activateMenuHit(hit) {
      if (!hit || !app || !app.screens || typeof app.screens.activateButton !== 'function') {
        return false;
      }
      return app.screens.activateButton(hit.index);
    }

    var inputState = {
      // Aim & ghost preview state (consumed by js/renderer.js)
      isAiming: false,
      showPreview: false,
      active: false,
      aimX: 0,
      previewX: 0,
      dropStartY: computeDropStartY(currentLayout, appState.physics, 0, cfg),
      previewAlpha: 0,
      tierFlash: 0,

      // Selection & pointer mode
      selectedTier: initialTier,
      pointerType: 'none', // 'none' | 'mouse' | 'touch' | 'pen'
      isTouchDragging: false,
      activeTouchId: null,

      // Drop debounce & telemetry
      dropDebounceSec: inputCfg.DROP_DEBOUNCE_SEC,
      dropCooldown: 0,
      cooldownRatio: 0,
      canDropNow: true,
      dropCount: 0,
      lastDropX: null,
      lastDropTier: null,

      // Convenience methods bound on state.input
      setTier: setTier,
      cycleTier: cycleTier,
      getTier: getTier,
      triggerDrop: attemptDrop,
      destroy: destroy
    };

    function addListener(target, type, handler, options) {
      if (!target || typeof target.addEventListener !== 'function') {
        return;
      }
      target.addEventListener(type, handler, options);
      boundListeners.push({
        target: target,
        type: type,
        handler: handler,
        options: options
      });
    }

    function getLayout() {
      if (app && typeof app.getLayout === 'function') {
        var latest = app.getLayout();
        if (latest) {
          currentLayout = latest;
        }
      }
      return currentLayout;
    }

    function clientXToBeamX(clientX) {
      var layout = getLayout();
      var localX = clientX;

      if (canvas && typeof canvas.getBoundingClientRect === 'function') {
        var rect = canvas.getBoundingClientRect();
        if (rect && typeof rect.left === 'number') {
          localX = clientX - rect.left;
          if (layout && rect.width > 0 && Math.abs(rect.width - layout.width) > 0.5) {
            localX = localX * (layout.width / rect.width);
          }
        }
      }

      if (layout && typeof layout.screenXToBeamX === 'function') {
        return layout.screenXToBeamX(localX, true);
      }

      var physCfg = cfg.PHYSICS || {};
      var minX = typeof physCfg.DROP_MIN_X === 'number' ? physCfg.DROP_MIN_X : -0.92;
      var maxX = typeof physCfg.DROP_MAX_X === 'number' ? physCfg.DROP_MAX_X : 0.92;
      var width = (layout && layout.width) ? layout.width : (canvas && canvas.width ? canvas.width : 800);
      var norm = ((localX / width) * 2) - 1;
      return clamp(norm, minX, maxX);
    }

    function syncDropStartY() {
      inputState.dropStartY = computeDropStartY(getLayout(), appState.physics, inputState.aimX, cfg);
    }

    function syncSelectedTierFromApp() {
      var extTier = resolveTierId(appState.selectedTier, cfg);
      if (extTier && extTier !== inputState.selectedTier) {
        inputState.selectedTier = extTier;
        inputState.tierFlash = 1.0;
      }
    }

    function updateAimFromClientX(clientX) {
      if (typeof clientX !== 'number' || !isFinite(clientX)) {
        return inputState.aimX;
      }
      var normX = clientXToBeamX(clientX);
      inputState.aimX = normX;
      inputState.previewX = normX;
      syncDropStartY();
      return normX;
    }

    function setPreviewVisible(visible, immediateBoost) {
      inputState.isAiming = Boolean(visible);
      inputState.showPreview = Boolean(visible);
      inputState.active = Boolean(visible);
      if (visible && immediateBoost) {
        inputState.previewAlpha = Math.max(inputState.previewAlpha, immediateBoost);
      }
    }

    function getTier() {
      syncSelectedTierFromApp();
      return inputState.selectedTier;
    }

    function setTier(tierRef, source) {
      var nextTier = resolveTierId(tierRef, cfg);
      if (!nextTier) {
        return inputState.selectedTier;
      }

      var prevTier = inputState.selectedTier;
      inputState.selectedTier = nextTier;
      appState.selectedTier = nextTier;

      if (prevTier !== nextTier) {
        inputState.tierFlash = 1.0;
        for (var i = 0; i < tierListeners.length; i++) {
          try {
            tierListeners[i](nextTier, prevTier, source || 'api');
          } catch (err) {
            // Keep tier listeners non-fatal
          }
        }
      }
      return nextTier;
    }

    function cycleTier(delta, source) {
      syncSelectedTierFromApp();
      var order = getTierOrder(cfg);
      if (!order.length) {
        return inputState.selectedTier;
      }
      var step = delta > 0 ? 1 : (delta < 0 ? -1 : 0);
      if (step === 0) {
        return inputState.selectedTier;
      }
      var currentIdx = order.indexOf(inputState.selectedTier);
      if (currentIdx === -1) {
        currentIdx = 1;
      }
      var nextIdx = (currentIdx + step + order.length) % order.length;
      return setTier(order[nextIdx], source || 'cycle');
    }

    function canDropNow() {
      if (!isGameScreen()) {
        return false;
      }
      if (appState.paused) {
        return false;
      }
      // Wallpaper mode (?wallpaper=1): Zen runs with player dropping off
      if (appState.mode === 'zen' && cfg.ZEN && cfg.ZEN.NO_DROPS) {
        return false;
      }
      if (inputState.dropCooldown > 0) {
        return false;
      }
      if (!appState.physics || !Mediocrity.Physics) {
        return false;
      }
      if (typeof Mediocrity.Physics.canDrop === 'function') {
        return Mediocrity.Physics.canDrop(appState.physics);
      }
      return appState.physics.mode === 'active';
    }

    function attemptDrop(overrideNormX, source) {
      syncSelectedTierFromApp();

      if (!canDropNow()) {
        return null;
      }

      var physCfg = (appState.physics && appState.physics.params) ? appState.physics.params : (cfg.PHYSICS || {});
      var minX = typeof physCfg.DROP_MIN_X === 'number' ? physCfg.DROP_MIN_X : -0.92;
      var maxX = typeof physCfg.DROP_MAX_X === 'number' ? physCfg.DROP_MAX_X : 0.92;
      var dropX = (typeof overrideNormX === 'number' && isFinite(overrideNormX))
        ? clamp(overrideNormX, minX, maxX)
        : clamp(inputState.aimX, minX, maxX);

      inputState.aimX = dropX;
      inputState.previewX = dropX;
      syncDropStartY();

      var dropped = Mediocrity.Physics.dropObject(
        appState.physics,
        inputState.selectedTier,
        dropX,
        { startY: inputState.dropStartY }
      );

      if (!dropped) {
        return null;
      }

      inputState.dropCooldown = inputCfg.DROP_DEBOUNCE_SEC;
      inputState.cooldownRatio = 1.0;
      inputState.canDropNow = false;
      inputState.dropCount += 1;
      inputState.lastDropX = dropped.x;
      inputState.lastDropTier = dropped.tier;

      for (var i = 0; i < dropListeners.length; i++) {
        try {
          dropListeners[i](dropped, source || inputState.pointerType);
        } catch (err) {
          // Keep drop listeners non-fatal
        }
      }

      return dropped;
    }

    function trySetPointerCapture(pointerId) {
      if (canvas && typeof canvas.setPointerCapture === 'function' && pointerId !== null && pointerId !== undefined) {
        try {
          canvas.setPointerCapture(pointerId);
        } catch (err) {
          // Synthetic events or unsupported environments may reject pointer capture
        }
      }
    }

    function tryReleasePointerCapture(pointerId) {
      if (canvas && typeof canvas.releasePointerCapture === 'function' && pointerId !== null && pointerId !== undefined) {
        try {
          if (typeof canvas.hasPointerCapture !== 'function' || canvas.hasPointerCapture(pointerId)) {
            canvas.releasePointerCapture(pointerId);
          }
        } catch (err) {
          // Safe no-op
        }
      }
    }

    function startTouchDrag(touchId, clientX) {
      inputState.pointerType = 'touch';
      inputState.isTouchDragging = true;
      inputState.activeTouchId = touchId;
      updateAimFromClientX(clientX);
      setPreviewVisible(true, 0.55);
    }

    function moveTouchDrag(clientX) {
      if (!inputState.isTouchDragging) {
        return;
      }
      updateAimFromClientX(clientX);
      setPreviewVisible(true, 0.55);
    }

    function endTouchDrag(clientX, shouldDrop) {
      if (!inputState.isTouchDragging) {
        return null;
      }
      var touchId = inputState.activeTouchId;
      if (typeof clientX === 'number' && isFinite(clientX)) {
        updateAimFromClientX(clientX);
      }

      inputState.isTouchDragging = false;
      inputState.activeTouchId = null;
      setPreviewVisible(false);
      tryReleasePointerCapture(touchId);

      if (shouldDrop) {
        var dropped = attemptDrop(inputState.aimX, 'touch');
        if (dropped) {
          // Hide ghost immediately so it hands off cleanly to the newly spawned falling item
          inputState.previewAlpha = 0;
        }
        return dropped;
      }
      return null;
    }

    function cancelActiveInteractions() {
      pendingMenuTouch = null;
      if (inputState.isTouchDragging) {
        endTouchDrag(undefined, false);
      } else {
        setPreviewVisible(false);
      }
    }

    // -------------------------------------------------------------------------
    // Unified PointerEvent Handlers (Desktop Mouse/Pen + Mobile Touch)
    // -------------------------------------------------------------------------
    function onPointerDown(e) {
      if (isHudTarget(e.target, hudRoot, canvas)) {
        return;
      }

      var pType = e.pointerType || 'mouse';
      if (!isGameScreen()) {
        if (pType === 'touch') {
          lastTouchTimeMs = getNowMs();
          var touchHit = hitTestMenuAtClient(e.clientX, e.clientY);
          if (touchHit) {
            if (e.cancelable && typeof e.preventDefault === 'function') {
              e.preventDefault();
            }
            pendingMenuTouch = { id: e.pointerId, index: touchHit.index };
          }
          return;
        }
        if (typeof e.button === 'number' && e.button !== 0) {
          return;
        }
        var mouseHit = hitTestMenuAtClient(e.clientX, e.clientY);
        if (mouseHit) {
          activateMenuHit(mouseHit);
        }
        return;
      }

      if (pType === 'touch') {
        lastTouchTimeMs = getNowMs();
        // Single-finger one-handed control: ignore secondary simultaneous touches
        if (inputState.isTouchDragging && inputState.activeTouchId !== e.pointerId) {
          return;
        }
        if (e.cancelable && typeof e.preventDefault === 'function') {
          e.preventDefault();
        }
        startTouchDrag(e.pointerId, e.clientX);
        trySetPointerCapture(e.pointerId);
        return;
      }

      // Desktop mouse / pen: Left-Click (button === 0) drops immediately
      if (typeof e.button === 'number' && e.button !== 0) {
        return;
      }
      inputState.pointerType = pType;
      updateAimFromClientX(e.clientX);
      setPreviewVisible(true, 0.45);
      attemptDrop(inputState.aimX, pType);
    }

    function onCanvasPointerMove(e) {
      if (isHudTarget(e.target, hudRoot, canvas)) {
        if (!inputState.isTouchDragging) {
          setPreviewVisible(false);
        }
        return;
      }

      var pType = e.pointerType || 'mouse';
      if (!isGameScreen()) {
        if (pType !== 'touch') {
          updateMenuHoverFromClient(e.clientX, e.clientY);
        }
        return;
      }

      if (pType === 'touch') {
        if (inputState.isTouchDragging && e.pointerId === inputState.activeTouchId) {
          if (e.cancelable && typeof e.preventDefault === 'function') {
            e.preventDefault();
          }
          moveTouchDrag(e.clientX);
        }
        return;
      }

      // Desktop hover slides the translucent ghost preview horizontally
      if (inputState.isTouchDragging) {
        return;
      }
      inputState.pointerType = pType;
      updateAimFromClientX(e.clientX);
      setPreviewVisible(true, 0.4);
    }

    function onWindowPointerMove(e) {
      if (!inputState.isTouchDragging || e.pointerId !== inputState.activeTouchId) {
        return;
      }
      if (e.target === canvas) {
        return;
      }
      moveTouchDrag(e.clientX);
    }

    function onWindowPointerUp(e) {
      if (pendingMenuTouch && e.pointerId === pendingMenuTouch.id) {
        lastTouchTimeMs = getNowMs();
        var pressedIndex = pendingMenuTouch.index;
        pendingMenuTouch = null;
        if (!isGameScreen()) {
          var upHit = hitTestMenuAtClient(e.clientX, e.clientY);
          if (!upHit || upHit.index === pressedIndex) {
            if (app && app.screens && typeof app.screens.activateButton === 'function') {
              app.screens.activateButton(pressedIndex);
            }
          }
        }
        return;
      }
      if (!inputState.isTouchDragging || e.pointerId !== inputState.activeTouchId) {
        return;
      }
      lastTouchTimeMs = getNowMs();
      endTouchDrag(e.clientX, true);
    }

    function onWindowPointerCancel(e) {
      if (pendingMenuTouch && e.pointerId === pendingMenuTouch.id) {
        pendingMenuTouch = null;
        return;
      }
      if (!inputState.isTouchDragging || e.pointerId !== inputState.activeTouchId) {
        return;
      }
      endTouchDrag(undefined, false);
    }

    function onPointerLeave(e) {
      var pType = (e && e.pointerType) || 'mouse';
      if (pType === 'touch' || inputState.isTouchDragging) {
        return;
      }
      if (!isGameScreen()) {
        if (appState.menuHoverIndex !== -1) {
          appState.menuHoverIndex = -1;
          if (app && typeof app.renderNow === 'function' && !appState.running) {
            app.renderNow();
          }
        }
        return;
      }
      setPreviewVisible(false);
    }

    // -------------------------------------------------------------------------
    // Fallback Mouse + Touch Handlers (when PointerEvent is unavailable)
    // -------------------------------------------------------------------------
    function isSyntheticMouseAfterTouch() {
      return (getNowMs() - lastTouchTimeMs) < inputCfg.TOUCH_MOUSE_GUARD_MS;
    }

    function onMouseMove(e) {
      if (isSyntheticMouseAfterTouch() || inputState.isTouchDragging) {
        return;
      }
      if (isHudTarget(e.target, hudRoot, canvas)) {
        setPreviewVisible(false);
        return;
      }
      if (!isGameScreen()) {
        updateMenuHoverFromClient(e.clientX, e.clientY);
        return;
      }
      inputState.pointerType = 'mouse';
      updateAimFromClientX(e.clientX);
      setPreviewVisible(true, 0.4);
    }

    function onMouseDown(e) {
      if (isSyntheticMouseAfterTouch() || inputState.isTouchDragging) {
        return;
      }
      if (isHudTarget(e.target, hudRoot, canvas)) {
        return;
      }
      if (typeof e.button === 'number' && e.button !== 0) {
        return;
      }
      if (!isGameScreen()) {
        var hit = hitTestMenuAtClient(e.clientX, e.clientY);
        if (hit) {
          activateMenuHit(hit);
        }
        return;
      }
      inputState.pointerType = 'mouse';
      updateAimFromClientX(e.clientX);
      setPreviewVisible(true, 0.45);
      attemptDrop(inputState.aimX, 'mouse');
    }

    function onMouseLeave() {
      if (inputState.isTouchDragging) {
        return;
      }
      if (!isGameScreen()) {
        if (appState.menuHoverIndex !== -1) {
          appState.menuHoverIndex = -1;
          if (app && typeof app.renderNow === 'function' && !appState.running) {
            app.renderNow();
          }
        }
        return;
      }
      setPreviewVisible(false);
    }

    function onTouchStart(e) {
      if (isHudTarget(e.target, hudRoot, canvas)) {
        return;
      }
      lastTouchTimeMs = getNowMs();
      var touch = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
      if (!touch) {
        return;
      }
      if (!isGameScreen()) {
        var hit = hitTestMenuAtClient(touch.clientX, touch.clientY);
        if (hit) {
          if (e.cancelable && typeof e.preventDefault === 'function') {
            e.preventDefault();
          }
          pendingMenuTouch = { id: touch.identifier, index: hit.index };
        }
        return;
      }
      if (inputState.isTouchDragging) {
        return;
      }
      if (e.cancelable && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      startTouchDrag(touch.identifier, touch.clientX);
    }

    function onTouchMove(e) {
      if (!inputState.isTouchDragging) {
        return;
      }
      var touch = findTouchById(e.touches, inputState.activeTouchId)
        || findTouchById(e.changedTouches, inputState.activeTouchId);
      if (!touch) {
        return;
      }
      if (e.cancelable && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      moveTouchDrag(touch.clientX);
    }

    function onTouchEnd(e) {
      if (pendingMenuTouch) {
        var menuTouch = findTouchById(e.changedTouches, pendingMenuTouch.id);
        if (menuTouch) {
          lastTouchTimeMs = getNowMs();
          var pressedIndex = pendingMenuTouch.index;
          pendingMenuTouch = null;
          if (e.cancelable && typeof e.preventDefault === 'function') {
            e.preventDefault();
          }
          if (!isGameScreen()) {
            var upHit = hitTestMenuAtClient(menuTouch.clientX, menuTouch.clientY);
            if (!upHit || upHit.index === pressedIndex) {
              if (app && app.screens && typeof app.screens.activateButton === 'function') {
                app.screens.activateButton(pressedIndex);
              }
            }
          }
          return;
        }
      }
      if (!inputState.isTouchDragging) {
        return;
      }
      var touch = findTouchById(e.changedTouches, inputState.activeTouchId);
      if (!touch) {
        return;
      }
      lastTouchTimeMs = getNowMs();
      if (e.cancelable && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      endTouchDrag(touch.clientX, true);
    }

    function onTouchCancel(e) {
      if (pendingMenuTouch) {
        pendingMenuTouch = null;
      }
      if (!inputState.isTouchDragging) {
        return;
      }
      var touch = findTouchById(e.changedTouches, inputState.activeTouchId);
      if (!touch && e.touches && e.touches.length > 0) {
        return;
      }
      endTouchDrag(undefined, false);
    }

    // -------------------------------------------------------------------------
    // Desktop Mouse Wheel & Keyboard Controls (Menu Arrows/Enter + Tier Keys)
    // -------------------------------------------------------------------------
    function onWheel(e) {
      if (!isGameScreen()) {
        return;
      }
      if (isHudTarget(e.target, hudRoot, canvas)) {
        return;
      }
      var rawDelta = typeof e.deltaY === 'number' ? e.deltaY : 0;
      if (rawDelta === 0) {
        return;
      }

      if (e.cancelable && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }

      // Normalize line/page wheel units to pixel-equivalent scale
      var scaledDelta = rawDelta;
      if (e.deltaMode === 1) {
        scaledDelta = rawDelta * 16;
      } else if (e.deltaMode === 2) {
        scaledDelta = rawDelta * 100;
      }

      // Reset accumulator immediately when scroll direction reverses
      if ((wheelAccum > 0 && scaledDelta < 0) || (wheelAccum < 0 && scaledDelta > 0)) {
        wheelAccum = 0;
      }

      wheelAccum += scaledDelta;
      wheelIdleTimer = inputCfg.WHEEL_RESET_SEC;

      if (wheelCooldown <= 0 && Math.abs(wheelAccum) >= inputCfg.WHEEL_THRESHOLD) {
        var dir = wheelAccum > 0 ? 1 : -1;
        cycleTier(dir, 'wheel');
        wheelAccum = 0;
        wheelCooldown = inputCfg.WHEEL_COOLDOWN_SEC;
      }
    }

    function onKeyDown(e) {
      if (!e || e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (isEditableTarget(e.target)) {
        return;
      }

      if (!isGameScreen()) {
        var key = e.key;
        if (key === 'ArrowDown' || key === 'ArrowRight') {
          if (typeof e.preventDefault === 'function') {
            e.preventDefault();
          }
          if (app && app.screens && typeof app.screens.moveFocus === 'function') {
            app.screens.moveFocus(1);
          }
          return;
        }
        if (key === 'ArrowUp' || key === 'ArrowLeft') {
          if (typeof e.preventDefault === 'function') {
            e.preventDefault();
          }
          if (app && app.screens && typeof app.screens.moveFocus === 'function') {
            app.screens.moveFocus(-1);
          }
          return;
        }
        if (key === 'Enter') {
          var targetTag = (e.target && e.target.tagName) ? String(e.target.tagName).toUpperCase() : '';
          if (targetTag === 'A') {
            return;
          }
          if (typeof e.preventDefault === 'function') {
            e.preventDefault();
          }
          if (app && app.screens && typeof app.screens.activateButton === 'function') {
            app.screens.activateButton(appState.menuFocusIndex);
          }
          return;
        }
        if (key === 'Escape') {
          if (app && app.screens && typeof app.screens.canGoBack === 'function' && app.screens.canGoBack()) {
            if (typeof e.preventDefault === 'function') {
              e.preventDefault();
            }
            app.screens.back();
          }
        }
        return;
      }

      var targetTier = mapKeyToTier(e, cfg);
      if (!targetTier) {
        return;
      }
      setTier(targetTier, 'keyboard');
    }

    function onWindowBlur() {
      cancelActiveInteractions();
    }

    // -------------------------------------------------------------------------
    // Bind Events
    // -------------------------------------------------------------------------
    var supportsPointer = typeof root.PointerEvent === 'function';
    var winTarget = (typeof window !== 'undefined') ? window : root;

    if (supportsPointer) {
      addListener(canvas, 'pointerdown', onPointerDown);
      addListener(canvas, 'pointermove', onCanvasPointerMove);
      addListener(canvas, 'pointerleave', onPointerLeave);
      addListener(winTarget, 'pointermove', onWindowPointerMove);
      addListener(winTarget, 'pointerup', onWindowPointerUp);
      addListener(winTarget, 'pointercancel', onWindowPointerCancel);
    } else {
      addListener(canvas, 'mousemove', onMouseMove);
      addListener(canvas, 'mousedown', onMouseDown);
      addListener(canvas, 'mouseleave', onMouseLeave);
      addListener(canvas, 'touchstart', onTouchStart, { passive: false });
      addListener(winTarget, 'touchmove', onTouchMove, { passive: false });
      addListener(winTarget, 'touchend', onTouchEnd, { passive: false });
      addListener(winTarget, 'touchcancel', onTouchCancel);
    }

    addListener(canvas, 'wheel', onWheel, { passive: false });
    addListener(winTarget, 'keydown', onKeyDown);
    addListener(winTarget, 'blur', onWindowBlur);

    // -------------------------------------------------------------------------
    // Frame Update, Resize & Teardown
    // -------------------------------------------------------------------------
    function update(dt, state, layout) {
      if (layout) {
        currentLayout = layout;
      }
      if (state && state !== appState) {
        appState = state;
      }

      var safeDt = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? dt : 0;

      syncSelectedTierFromApp();

      if (inputState.dropCooldown > 0) {
        inputState.dropCooldown = Math.max(0, inputState.dropCooldown - safeDt);
      }
      inputState.cooldownRatio = inputCfg.DROP_DEBOUNCE_SEC > 0
        ? clamp(inputState.dropCooldown / inputCfg.DROP_DEBOUNCE_SEC, 0, 1)
        : 0;
      inputState.canDropNow = canDropNow();

      if (wheelCooldown > 0) {
        wheelCooldown = Math.max(0, wheelCooldown - safeDt);
      }
      if (wheelIdleTimer > 0) {
        wheelIdleTimer = Math.max(0, wheelIdleTimer - safeDt);
        if (wheelIdleTimer === 0) {
          wheelAccum = 0;
        }
      }

      if (inputState.tierFlash > 0 && inputCfg.TIER_FLASH_DURATION > 0) {
        inputState.tierFlash = Math.max(0, inputState.tierFlash - safeDt / inputCfg.TIER_FLASH_DURATION);
      }

      var physicsActive = !appState.physics || appState.physics.mode === 'active';
      var previewTarget = (inputState.isAiming && physicsActive && !appState.paused) ? 1.0 : 0.0;
      var fadeSpeed = previewTarget > inputState.previewAlpha
        ? inputCfg.PREVIEW_FADE_IN_SPEED
        : inputCfg.PREVIEW_FADE_OUT_SPEED;

      if (safeDt > 0) {
        var blend = 1 - Math.exp(-fadeSpeed * safeDt);
        inputState.previewAlpha += (previewTarget - inputState.previewAlpha) * blend;
        if (Math.abs(previewTarget - inputState.previewAlpha) < 0.004) {
          inputState.previewAlpha = previewTarget;
        }
      }

      syncDropStartY();
    }

    function onResize(layout) {
      if (layout) {
        currentLayout = layout;
      }
      syncDropStartY();
    }

    function onTierChange(fn) {
      if (typeof fn === 'function') {
        tierListeners.push(fn);
      }
    }

    function onDrop(fn) {
      if (typeof fn === 'function') {
        dropListeners.push(fn);
      }
    }

    function destroy() {
      for (var i = 0; i < boundListeners.length; i++) {
        var entry = boundListeners[i];
        if (entry.target && typeof entry.target.removeEventListener === 'function') {
          entry.target.removeEventListener(entry.type, entry.handler, entry.options);
        }
      }
      boundListeners.length = 0;
      tierListeners.length = 0;
      dropListeners.length = 0;
      cancelActiveInteractions();
    }

    function onScreenChange() {
      cancelActiveInteractions();
    }

    return {
      state: inputState,
      update: update,
      onResize: onResize,
      onScreenChange: onScreenChange,
      setTier: setTier,
      cycleTier: cycleTier,
      getTier: getTier,
      triggerDrop: attemptDrop,
      onTierChange: onTierChange,
      onDrop: onDrop,
      destroy: destroy
    };
  }

  // ---------------------------------------------------------------------------
  // Public Global Namespace Export (classic script, no modules)
  // ---------------------------------------------------------------------------
  function init(canvas, app) {
    if (activeController) {
      activeController.destroy();
      activeController = null;
    }
    activeController = createController(canvas, app);
    return activeController.state;
  }

  function destroy() {
    if (activeController) {
      activeController.destroy();
      activeController = null;
    }
  }

  function update(dt, state, layout) {
    if (activeController) {
      activeController.update(dt, state, layout);
    }
  }

  function onResize(layout) {
    if (activeController) {
      activeController.onResize(layout);
    }
  }

  function onScreenChange() {
    if (activeController) {
      activeController.onScreenChange();
    }
  }

  function setTier(tierRef, source) {
    return activeController ? activeController.setTier(tierRef, source) : null;
  }

  function cycleTier(delta, source) {
    return activeController ? activeController.cycleTier(delta, source) : null;
  }

  function getTier() {
    return activeController ? activeController.getTier() : null;
  }

  function triggerDrop(normX, source) {
    return activeController ? activeController.triggerDrop(normX, source) : null;
  }

  function onTierChange(fn) {
    if (activeController) {
      activeController.onTierChange(fn);
    }
  }

  function onDrop(fn) {
    if (activeController) {
      activeController.onDrop(fn);
    }
  }

  function getState() {
    return activeController ? activeController.state : null;
  }

  Mediocrity.Input = {
    init: init,
    destroy: destroy,
    update: update,
    onResize: onResize,
    onScreenChange: onScreenChange,
    setTier: setTier,
    cycleTier: cycleTier,
    getTier: getTier,
    triggerDrop: triggerDrop,
    onTierChange: onTierChange,
    onDrop: onDrop,
    getState: getState,
    computeDropStartY: computeDropStartY,
    isHudTarget: isHudTarget
  };
})(typeof window !== 'undefined' ? window : globalThis);
