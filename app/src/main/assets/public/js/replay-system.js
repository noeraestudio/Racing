/* ============================================================================
 * SISTEM REPLAY TELEMETRI RINGAN — ABRIZAM RACING
 * ============================================================================
 * Merekam telemetri balapan (BUKAN video mentah) menggunakan ring-buffer yang
 * dibatasi agar memori HP Android tetap aman & bebas lag.
 * Menyimpan: posisi (x,y,z), rotasi (yaw), kecepatan, status nitro/drift/rem,
 * serta lap seluruh mobil.
 * ========================================================================== */

window.AbrizamReplay = (function () {
  const SAMPLE_INTERVAL_MS = 65; // ~15.4 fps telemetri (diinterpolasi mulus saat putar)
  const MAX_FRAMES = 2200;        // Kapasitas maks (~2.4 menit rekaman terakhir)

  let frames = [];
  let meta = null;
  let lastSampleMs = -9999;

  // State pemutar replay
  let playing = false;
  let playbackSpeed = 1.0;
  let currentTimeMs = 0;
  let focusIndex = 0;
  let cameraMode = 'chase'; // chase | broadcast | orbit

  function startRecording(mapId, totalLaps, racers) {
    frames = [];
    lastSampleMs = -9999;
    meta = {
      mapId,
      totalLaps,
      cars: racers.map((r) => ({
        id: r.id,
        name: r.name,
        carId: r.carId,
        color: r.color,
        isPlayer: r.isPlayer,
      })),
    };
  }

  function recordFrame(raceTimeMs, racers) {
    if (!meta) return;
    if (raceTimeMs - lastSampleMs < SAMPLE_INTERVAL_MS) return;
    lastSampleMs = raceTimeMs;

    // Ring buffer: buang frame tertua jika melebihi batas memori
    if (frames.length >= MAX_FRAMES) {
      frames.shift();
    }

    frames.push({
      t: Math.round(raceTimeMs),
      c: racers.map((r) => [
        Number(r.x.toFixed(2)),
        Number(r.y.toFixed(2)),
        Number(r.z.toFixed(2)),
        Number(r.yaw.toFixed(3)),
        Math.round(r.speed * 10) / 10,
        Number((r.steerAngle || 0).toFixed(2)),
        (r.isNitro ? 1 : 0) | (r.isDrifting ? 2 : 0) | (r.isBraking ? 4 : 0),
        r.lap,
        r.sampleIndex || 0,
      ]),
    });
  }

  function hasReplay() {
    return !!(meta && frames.length >= 6);
  }

  function getMeta() {
    return meta;
  }

  function getDurationMs() {
    if (!frames.length) return 0;
    return Math.max(0, frames[frames.length - 1].t - frames[0].t);
  }

  function getStartTimeMs() {
    return frames.length ? frames[0].t : 0;
  }

  function openPlayer() {
    if (!hasReplay()) return false;
    playing = true;
    playbackSpeed = 1.0;
    currentTimeMs = getStartTimeMs();
    focusIndex = 0;
    cameraMode = 'chase';
    return true;
  }

  function closePlayer() {
    playing = false;
  }

  function togglePlay() {
    playing = !playing;
    return playing;
  }

  function setSpeed(s) {
    playbackSpeed = s;
  }

  function seekNorm(norm01) {
    if (!hasReplay()) return;
    const clamped = Math.max(0, Math.min(1, norm01));
    currentTimeMs = getStartTimeMs() + clamped * getDurationMs();
  }

  function setFocusIndex(idx) {
    if (!meta) return;
    focusIndex = ((idx % meta.cars.length) + meta.cars.length) % meta.cars.length;
  }

  function nextFocus() {
    setFocusIndex(focusIndex + 1);
    return focusIndex;
  }

  function cycleCamera() {
    const order = ['chase', 'broadcast', 'orbit'];
    cameraMode = order[(order.indexOf(cameraMode) + 1) % order.length];
    return cameraMode;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // Ambil pose hasil interpolasi untuk semua mobil pada waktu replay saat ini
  function stepPlayer(dt) {
    if (!hasReplay()) return null;
    const startT = getStartTimeMs();
    const endT = frames[frames.length - 1].t;
    if (playing) {
      currentTimeMs += dt * 1000 * playbackSpeed;
      if (currentTimeMs >= endT) {
        currentTimeMs = endT;
        playing = false;
      }
    }

    // Binary search frame bracketing
    let lo = 0;
    let hi = frames.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t <= currentTimeMs) lo = mid;
      else hi = mid;
    }
    const f0 = frames[lo];
    const f1 = frames[hi];
    const span = Math.max(1, f1.t - f0.t);
    const alpha = Math.max(0, Math.min(1, (currentTimeMs - f0.t) / span));

    const states = f0.c.map((a, idx) => {
      const b = f1.c[idx] || a;
      const flags = a[6];
      return {
        x: a[0] + (b[0] - a[0]) * alpha,
        y: a[1] + (b[1] - a[1]) * alpha,
        z: a[2] + (b[2] - a[2]) * alpha,
        yaw: a[3] + wrapAngle(b[3] - a[3]) * alpha,
        speed: a[4] + (b[4] - a[4]) * alpha,
        steer: a[5] + (b[5] - a[5]) * alpha,
        isNitro: !!(flags & 1),
        isDrifting: !!(flags & 2),
        isBraking: !!(flags & 4),
        lap: a[7],
        sampleIndex: a[8],
      };
    });

    const norm = (currentTimeMs - startT) / Math.max(1, endT - startT);
    return {
      states,
      norm,
      elapsedMs: currentTimeMs - startT,
      durationMs: endT - startT,
      playing,
      speed: playbackSpeed,
      focusIndex,
      cameraMode,
    };
  }

  return {
    startRecording,
    recordFrame,
    hasReplay,
    getMeta,
    openPlayer,
    closePlayer,
    togglePlay,
    setSpeed,
    seekNorm,
    setFocusIndex,
    nextFocus,
    cycleCamera,
    stepPlayer,
    getState() {
      return { playing, playbackSpeed, focusIndex, cameraMode, frameCount: frames.length };
    },
  };
})();
