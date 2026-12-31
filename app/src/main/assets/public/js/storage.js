/* ============================================================================
 * PENYIMPANAN LOKAL — ABRIZAM RACING
 * ============================================================================
 * Menyimpan progres pemain di localStorage: koin, mobil yang dimiliki, upgrade,
 * pengaturan audio, kamera, kontrol/posisi joystick kustom, dan rekor waktu.
 * ========================================================================== */

window.AbrizamStorage = (function () {
  const STORAGE_KEY = 'abrizam_racing_save_v2';

  const DEFAULT_SAVE = {
    profileCreated: false,
    playerName: '',
    coins: 2800,
    // Mobil awal gratis; mobil lain terkunci dan dapat dibuka setelah dibeli di Garasi
    ownedCars: ['hatchback'],
    // Daftar sirkuit yang sudah pernah diselesaikan (untuk membuka sirkuit terkunci)
    completedMaps: [],
    activeCarId: 'hatchback',
    carColors: {
      hatchback: '#ef4444',
      sedan: '#0ea5e9',
      suv: '#22c55e',
      supercar: '#f59e0b',
      pickup: '#a855f7',
      hypercar: '#ec4899',
    },
    // Upgrade per mobil: level 0..5 untuk tiap kategori
    upgrades: {
      hatchback: { engine: 0, nitro: 0, grip: 0, brake: 0 },
      sedan: { engine: 0, nitro: 0, grip: 0, brake: 0 },
      suv: { engine: 0, nitro: 0, grip: 0, brake: 0 },
      supercar: { engine: 0, nitro: 0, grip: 0, brake: 0 },
      pickup: { engine: 0, nitro: 0, grip: 0, brake: 0 },
      hypercar: { engine: 0, nitro: 0, grip: 0, brake: 0 },
    },
    racePrefs: {
      mapId: 'sirkuit',
      totalLaps: 3,
      botCount: 8,
      botDifficulty: 'santai', // santai | menengah | ngebut
    },
    // Pengaturan Audio (tersimpan lokal)
    audio: {
      musicVolume: (window.AUDIO_CONFIG && window.AUDIO_CONFIG.defaults.musicVolume) || 0.45,
      sfxVolume: (window.AUDIO_CONFIG && window.AUDIO_CONFIG.defaults.sfxVolume) || 0.72,
      muted: (window.AUDIO_CONFIG && window.AUDIO_CONFIG.defaults.muted) || false,
    },
    // Pengaturan Kamera Lengkap
    camera: {
      mode: 'close',         // close | chase | topdown | hood | cockpit | cinematic
      distance: 'dekat',     // dekat | normal | jauh
      smoothness: 0.78,      // 0.25..1.0
      shake: 0.45,           // 0.0..1.0
      fov: 66,               // 55..85
    },
    // Pengaturan Kontrol Sentuh & Skala Joystick
    controls: {
      joystickScale: 1.0,    // 0.6..1.6 (default 1.0x)
      buttonScale: 1.0,      // 0.6..1.6
      opacity: 0.85,         // 0.2..1.0
      layout: 'standard',    // standard | swapped
      steerMode: 'analog',   // analog | arrows | gyro
      deadzone: 0.06,        // 0.0..0.35
      sensitivity: 1.25,     // 0.5..2.0
      // Posisi kustom hasil Drag Tata Letak (tombol GAS selalu fixed!)
      customPositions: {
        steer: null,
        brake: null,
        item: null,
        nitro: null,
        reset: null,
      },
    },
    // Rekor lap tercepat & total waktu per kombinasi mapId + '_' + totalLaps
    records: {},
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeDeep(base, extra) {
    if (!extra || typeof extra !== 'object') return base;
    Object.keys(extra).forEach((k) => {
      if (
        extra[k] &&
        typeof extra[k] === 'object' &&
        !Array.isArray(extra[k]) &&
        base[k] &&
        typeof base[k] === 'object'
      ) {
        base[k] = mergeDeep(base[k], extra[k]);
      } else if (extra[k] !== undefined) {
        base[k] = extra[k];
      }
    });
    return base;
  }

  let state = deepClone(DEFAULT_SAVE);

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = mergeDeep(deepClone(DEFAULT_SAVE), parsed);
        if (!parsed.controlsV3Tuned) {
          state.controls.deadzone = 0.06;
          state.controls.sensitivity = 1.25;
          state.controlsV3Tuned = true;
          save();
        }
      }
    } catch (_err) {
      state = deepClone(DEFAULT_SAVE);
    }
    return state;
  }

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Abaikan jika penyimpanan penuh atau dibatasi
    }
  }

  function get() {
    return state;
  }

  function resetCustomPositions() {
    state.controls.customPositions = {
      steer: null,
      brake: null,
      item: null,
      nitro: null,
      reset: null,
    };
    save();
  }

  function markMapCompleted(mapId) {
    if (!Array.isArray(state.completedMaps)) state.completedMaps = [];
    const wasGrandPrixUnlocked = window.ABRIZAM_DATA
      ? window.ABRIZAM_DATA.isMapUnlocked('puncak', state.completedMaps)
      : false;
    if (!state.completedMaps.includes(mapId)) {
      state.completedMaps.push(mapId);
    }
    const nowGrandPrixUnlocked = window.ABRIZAM_DATA
      ? window.ABRIZAM_DATA.isMapUnlocked('puncak', state.completedMaps)
      : false;
    save();
    return {
      newlyUnlockedGrandPrix: !wasGrandPrixUnlocked && nowGrandPrixUnlocked,
    };
  }

  function recordKey(mapId, totalLaps) {
    return `${mapId}_${totalLaps}`;
  }

  function getRecord(mapId, totalLaps) {
    return state.records[recordKey(mapId, totalLaps)] || null;
  }

  function updateRecord(mapId, totalLaps, bestLapMs, totalTimeMs) {
    const key = recordKey(mapId, totalLaps);
    const prev = state.records[key] || { bestLapMs: null, bestTotalMs: null };
    let newBestLap = false;
    let newBestTotal = false;

    if (bestLapMs && (!prev.bestLapMs || bestLapMs < prev.bestLapMs)) {
      prev.bestLapMs = Math.round(bestLapMs);
      newBestLap = true;
    }
    if (totalTimeMs && (!prev.bestTotalMs || totalTimeMs < prev.bestTotalMs)) {
      prev.bestTotalMs = Math.round(totalTimeMs);
      newBestTotal = true;
    }
    state.records[key] = prev;
    save();
    return { newBestLap, newBestTotal, record: prev };
  }

  function addCoins(amount) {
    state.coins = Math.max(0, Math.round(state.coins + amount));
    save();
    return state.coins;
  }

  function ensureCarUpgrades(carId) {
    if (!state.upgrades[carId]) {
      state.upgrades[carId] = { engine: 0, nitro: 0, grip: 0, brake: 0 };
    }
    return state.upgrades[carId];
  }

  load();

  return {
    get,
    load,
    save,
    getRecord,
    updateRecord,
    addCoins,
    markMapCompleted,
    ensureCarUpgrades,
    resetCustomPositions,
    DEFAULT_SAVE,
  };
})();
