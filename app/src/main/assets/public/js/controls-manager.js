/* ============================================================================
 * KONTROL SENTUH ANDROID, SKALA JOYSTICK & MODE DRAG TATA LETAK
 * ============================================================================
 * Mendukung:
 *  - Virtual joystick analog kiri/kanan ATAU mode tombol panah
 *  - Tombol Gas, Rem/Mundur, Rem Tangan/Drift, Nitro, Reset (R)
 *  - Skala joystick (0.6x–1.6x, default 1.0x), skala tombol aksi, opasitas
 *    (20%–100%), tukar sisi kiri-kanan, deadzone, dan sensitivitas kemudi
 *  - Mode "Uji Tata Letak / Drag Posisi" yang langsung menyimpan posisi X/Y
 *    ke penyimpanan lokal (localStorage)
 *  - Input tambahan keyboard (WASD/Panah, Spasi, Shift, R, C, P/Esc) & Gamepad
 * ========================================================================== */

window.AbrizamControls = (function () {
  const inputState = {
    steer: 0,
    gas: 0,
    brake: 0,
    drift: false,
    nitro: false,
    reset: false,
    useItem: false,
  };

  // Input per sumber supaya multi-touch + giroskop + keyboard tidak saling menimpa
  const keys = {};
  let touchSteer = 0;
  let arrowLeft = false;
  let arrowRight = false;
  let touchGas = false;
  let touchBrake = false;
  let touchNitro = false;
  let pendingReset = false;
  let pendingItem = false;

  // Input Giroskop (native Android SensorManager atau Web DeviceOrientation)
  let rawGyroTilt = 0;
  let gyroZeroOffset = 0;
  let hasNativeGyro = false;

  let editMode = false;
  let joyPointerId = null;
  let joyCenter = { x: 0, y: 0 };
  let joyRadius = 46;
  let activeDragEl = null;
  let dragOffset = { x: 0, y: 0 };

  let onCameraCycle = null;
  let onPauseToggle = null;

  function getCfg() {
    return window.AbrizamStorage.get().controls;
  }

  function applyDeadzoneAndSens(val) {
    const cfg = getCfg();
    const dz = Math.max(0, Math.min(0.3, Number(cfg.deadzone) || 0.06));
    const sens = Math.max(0.6, Math.min(2.2, Number(cfg.sensitivity) || 1.25));
    const abs = Math.abs(val);
    if (abs < dz) return 0;
    const norm = (abs - dz) / (1 - dz);
    return Math.sign(val) * Math.min(1, norm * sens);
  }

  function setNativeTilt(val) {
    hasNativeGyro = true;
    rawGyroTilt = Math.max(-1, Math.min(1, Number(val) || 0));
  }

  function calibrateGyro() {
    gyroZeroOffset = rawGyroTilt;
  }

  function bindWebGyro() {
    if (!window.DeviceOrientationEvent) return;
    window.addEventListener('deviceorientation', (e) => {
      if (hasNativeGyro) return;
      if (e.gamma === null || e.gamma === undefined) return;
      const angle = (window.screen && window.screen.orientation && window.screen.orientation.angle) || 0;
      let tiltDeg = e.gamma;
      if (angle === 90 && e.beta !== null) tiltDeg = e.beta;
      else if (angle === -90 || angle === 270) tiltDeg = -(e.beta || 0);
      rawGyroTilt = Math.max(-1, Math.min(1, tiltDeg / 32));
    });
  }

  function readGamepad() {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (gp && gp.connected) {
        return {
          steer: gp.axes[0] || 0,
          gas: gp.buttons[7] ? gp.buttons[7].value : (gp.buttons[0] && gp.buttons[0].pressed ? 1 : 0),
          brake: gp.buttons[6] ? gp.buttons[6].value : (gp.buttons[1] && gp.buttons[1].pressed ? 1 : 0),
          drift: !!(gp.buttons[4] && gp.buttons[4].pressed) || !!(gp.buttons[2] && gp.buttons[2].pressed),
          nitro: !!(gp.buttons[5] && gp.buttons[5].pressed) || !!(gp.buttons[3] && gp.buttons[3].pressed),
          reset: !!(gp.buttons[8] && gp.buttons[8].pressed),
        };
      }
    }
    return null;
  }

  function poll() {
    const cfg = getCfg();
    const kbSteer = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    const kbGas = keys.ArrowUp || keys.KeyW ? 1 : 0;
    const kbBrake = keys.ArrowDown || keys.KeyS ? 1 : 0;
    const kbDrift = !!keys.Space;
    const kbNitro = !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyN);

    const tSteerArrows = (arrowRight ? 1 : 0) - (arrowLeft ? 1 : 0);
    const gyroSteer = cfg.steerMode === 'gyro' ? Math.max(-1, Math.min(1, rawGyroTilt - gyroZeroOffset)) : 0;
    const gp = readGamepad();

    let rawSteer = 0;
    if (kbSteer !== 0) rawSteer = kbSteer;
    else if (gp && Math.abs(gp.steer) > 0.08) rawSteer = gp.steer;
    else if (cfg.steerMode === 'gyro') rawSteer = gyroSteer;
    else rawSteer = touchSteer !== 0 ? touchSteer : tSteerArrows;

    inputState.steer = applyDeadzoneAndSens(Math.max(-1, Math.min(1, rawSteer)));
    inputState.gas = Math.max(touchGas ? 1 : 0, kbGas, gp ? gp.gas : 0);
    inputState.brake = Math.max(touchBrake ? 1 : 0, kbBrake, gp ? gp.brake : 0);
    inputState.drift = false;
    inputState.nitro = touchNitro || kbNitro || !!(gp && gp.nitro);
    inputState.reset = pendingReset || !!(gp && gp.reset);
    inputState.useItem = pendingItem || kbDrift || !!(gp && gp.drift);
    pendingReset = false;
    pendingItem = false;

    // Update indikator visual giroskop di HUD bila aktif
    const gyroBar = document.getElementById('hud-gyro-dot');
    if (gyroBar && cfg.steerMode === 'gyro') {
      gyroBar.style.transform = `translateX(${Math.round(inputState.steer * 36)}px)`;
    }

    return inputState;
  }

  // Terapkan skala joystick, skala tombol, opasitas, tukar sisi, dan posisi kustom
  function applyLayout() {
    const cfg = getCfg();
    const root = document.getElementById('touch-controls');
    if (!root) return;

    const jScale = Math.max(0.6, Math.min(1.6, Number(cfg.joystickScale) || 1.0));
    const bScale = Math.max(0.6, Math.min(1.6, Number(cfg.buttonScale) || 1.0));
    const opacity = Math.max(0.2, Math.min(1.0, Number(cfg.opacity) || 0.85));

    root.style.opacity = String(opacity);
    root.classList.toggle('layout-swapped', cfg.layout === 'swapped');
    root.classList.toggle('mode-arrows', cfg.steerMode === 'arrows');
    root.classList.toggle('mode-gyro', cfg.steerMode === 'gyro');
    root.classList.toggle('layout-edit-mode', editMode);

    const gyroBadge = document.getElementById('hud-gyro-pill');
    if (gyroBadge) gyroBadge.classList.toggle('hidden', cfg.steerMode !== 'gyro');

    root.style.setProperty('--joy-scale', String(jScale));
    root.style.setProperty('--btn-scale', String(bScale));

    // Posisi kustom hasil drag (persen layar; tombol GAS selalu fixed)
    const keysMap = ['steer', 'brake', 'item', 'nitro', 'reset'];
    keysMap.forEach((key) => {
      const el = document.querySelector(`[data-ctrl="${key}"]`);
      if (!el) return;
      const pos = cfg.customPositions && cfg.customPositions[key];
      if (pos && typeof pos.xPct === 'number' && typeof pos.yPct === 'number') {
        el.classList.add('has-custom-pos');
        el.style.left = `${pos.xPct}%`;
        el.style.top = `${pos.yPct}%`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      } else {
        el.classList.remove('has-custom-pos');
        el.style.left = '';
        el.style.top = '';
        el.style.right = '';
        el.style.bottom = '';
      }
    });
  }

  function setEditMode(enabled) {
    editMode = !!enabled;
    const banner = document.getElementById('layout-edit-banner');
    const root = document.getElementById('touch-controls');
    if (banner) banner.classList.toggle('hidden', !editMode);
    if (root) {
      root.classList.toggle('active', editMode || !root.dataset.hiddenRace);
    }
    applyLayout();
  }

  function bindHoldButton(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    const isFixed = el.classList.contains('ctrl-fixed');
    const activePointers = new Set();
    const down = (e) => {
      if (editMode) return;
      e.preventDefault();
      if (e.pointerId !== undefined) activePointers.add(e.pointerId);
      el.classList.add('pressed');
      if (!isFixed && el.setPointerCapture && e.pointerId !== undefined) {
        try { el.setPointerCapture(e.pointerId); } catch (_err) {}
      }
      onDown();
    };
    const up = (e) => {
      if (editMode) return;
      if (e) {
        e.preventDefault();
        if (e.pointerId !== undefined) activePointers.delete(e.pointerId);
      } else {
        activePointers.clear();
      }
      if (activePointers.size > 0) return;
      el.classList.remove('pressed');
      onUp();
    };
    el.addEventListener('pointerdown', down, { passive: false });
    el.addEventListener('pointerup', up, { passive: false });
    el.addEventListener('pointercancel', up, { passive: false });
    el.addEventListener('pointerleave', (e) => {
      if (isFixed) up(e);
    }, { passive: false });
    el.addEventListener('touchend', () => up(null), { passive: true });
    el.addEventListener('touchcancel', () => up(null), { passive: true });
  }

  function bindJoystick() {
    const zone = document.getElementById('ctrl-joystick-base');
    const knob = document.getElementById('ctrl-joystick-knob');
    if (!zone || !knob) return;

    function updateKnob(clientX, clientY) {
      const dx = clientX - joyCenter.x;
      const dist = Math.min(joyRadius, Math.abs(dx));
      const clampedX = Math.sign(dx) * dist;
      const ratio = clampedX / joyRadius;
      knob.style.transform = `translate(${clampedX}px, 0px)`;
      touchSteer = ratio;
    }

    zone.addEventListener('pointerdown', (e) => {
      if (editMode) return;
      e.preventDefault();
      const rect = zone.getBoundingClientRect();
      joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      joyRadius = Math.max(22, rect.width * 0.27);
      joyPointerId = e.pointerId;
      if (zone.setPointerCapture) {
        try { zone.setPointerCapture(e.pointerId); } catch (_err) {}
      }
      updateKnob(e.clientX, e.clientY);
    }, { passive: false });

    zone.addEventListener('pointermove', (e) => {
      if (editMode || e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateKnob(e.clientX, e.clientY);
    }, { passive: false });

    const release = (e) => {
      if (e && e.pointerId !== joyPointerId) return;
      joyPointerId = null;
      touchSteer = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    zone.addEventListener('pointerup', release);
    zone.addEventListener('pointercancel', release);
  }

  // Sistem Drag-and-Drop posisi tombol saat mode Uji Tata Letak aktif
  function bindDragPositions() {
    const draggables = document.querySelectorAll('[data-ctrl]');
    draggables.forEach((el) => {
      if (el.dataset.ctrl === 'gas' || el.classList.contains('ctrl-fixed')) return;
      el.addEventListener('pointerdown', (e) => {
        if (!editMode) return;
        e.preventDefault();
        e.stopPropagation();
        activeDragEl = el;
        const rect = el.getBoundingClientRect();
        dragOffset = {
          x: e.clientX - (rect.left + rect.width / 2),
          y: e.clientY - (rect.top + rect.height / 2),
        };
        if (el.setPointerCapture) {
          try { el.setPointerCapture(e.pointerId); } catch (_err) {}
        }
      }, { passive: false });

      el.addEventListener('pointermove', (e) => {
        if (!editMode || activeDragEl !== el) return;
        e.preventDefault();
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        const cx = e.clientX - dragOffset.x;
        const cy = e.clientY - dragOffset.y;
        const xPct = Math.max(8, Math.min(92, (cx / w) * 100));
        const yPct = Math.max(12, Math.min(90, (cy / h) * 100));

        const key = el.dataset.ctrl;
        getCfg().customPositions[key] = {
          xPct: Number(xPct.toFixed(1)),
          yPct: Number(yPct.toFixed(1)),
        };
        el.classList.add('has-custom-pos');
        el.style.left = `${xPct}%`;
        el.style.top = `${yPct}%`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      }, { passive: false });

      const finish = () => {
        if (!editMode || activeDragEl !== el) return;
        activeDragEl = null;
        window.AbrizamStorage.save();
      };
      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', finish);
    });
  }

  function bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
        return;
      }
      keys[e.code] = true;
      if (e.code === 'KeyR') pendingReset = true;
      if (e.code === 'KeyC' && onCameraCycle) onCameraCycle();
      if ((e.code === 'KeyP' || e.code === 'Escape') && onPauseToggle) onPauseToggle();
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });
    window.addEventListener('blur', () => {
      Object.keys(keys).forEach((k) => { keys[k] = false; });
      touchSteer = 0; arrowLeft = false; arrowRight = false;
      touchGas = false; touchBrake = false; touchNitro = false;
    });
  }

  function init(callbacks) {
    onCameraCycle = callbacks && callbacks.onCameraCycle;
    onPauseToggle = callbacks && callbacks.onPauseToggle;

    bindJoystick();
    bindDragPositions();
    bindKeyboard();
    bindWebGyro();

    bindHoldButton('btn-steer-left', () => { arrowLeft = true; }, () => { arrowLeft = false; });
    bindHoldButton('btn-steer-right', () => { arrowRight = true; }, () => { arrowRight = false; });
    bindHoldButton('btn-ctrl-gas', () => { touchGas = true; }, () => { touchGas = false; });
    bindHoldButton('btn-ctrl-brake', () => { touchBrake = true; }, () => { touchBrake = false; });
    bindHoldButton('btn-ctrl-item', () => { pendingItem = true; }, () => {});
    bindHoldButton('btn-ctrl-nitro', () => { touchNitro = true; }, () => { touchNitro = false; });
    bindHoldButton('btn-ctrl-reset', () => { pendingReset = true; }, () => {});

    applyLayout();
  }

  function resetAllInput() {
    touchSteer = 0; arrowLeft = false; arrowRight = false;
    touchGas = false; touchBrake = false; touchNitro = false;
    pendingReset = false;
    pendingItem = false;
    const knob = document.getElementById('ctrl-joystick-knob');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  }

  return {
    init,
    poll,
    applyLayout,
    setEditMode,
    setNativeTilt,
    calibrateGyro,
    isEditMode: () => editMode,
    resetAllInput,
    triggerReset: () => { pendingReset = true; },
  };
})();
