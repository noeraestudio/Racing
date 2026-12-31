/* ============================================================================
 * DATA MOBIL, UPGRADE & 5 MAP BALAPAN — ABRIZAM RACING
 * ============================================================================
 * Kecepatan & kesulitan AI sudah diseimbangkan agar kontrol nyaman, tidak
 * mudah menabrak dinding, dan mode Santai ramah untuk pemain baru.
 * ========================================================================== */

window.ABRIZAM_DATA = (function () {
  // Pilihan jumlah lap yang tersedia di menu Start Game & Buat Room Mabar
  const LAP_OPTIONS = [1, 2, 3, 5, 7, 10];

  // Level kesulitan AI Bot (diperlambat drastis agar tidak terlalu cepat di mode mudah)
  const BOT_DIFFICULTIES = {
    santai: { label: 'Santai', speedMult: 0.56, steerGain: 0.85, nitroChance: 0.03, rubberBand: 0.02 },
    menengah: { label: 'Menengah', speedMult: 0.70, steerGain: 0.96, nitroChance: 0.12, rubberBand: 0.04 },
    ngebut: { label: 'Ngebut', speedMult: 0.84, steerGain: 1.08, nitroChance: 0.24, rubberBand: 0.06 },
  };

  // Nama bot bergaya Indonesia (cukup untuk 8 bot sekaligus + cadangan)
  const BOT_NAMES = ['Raka', 'Bima', 'Nadia', 'Daffa', 'Salsa', 'Reza', 'Tari', 'Galih', 'Citra', 'Fajar'];

  // Warna bodi mobil yang dapat dipilih di Garasi
  const PAINT_COLORS = [
    '#ef4444', // Merah Balap
    '#0ea5e9', // Biru Elektrik
    '#22c55e', // Hijau Neon
    '#f59e0b', // Kuning/Oranye
    '#a855f7', // Ungu Drift
    '#f8fafc', // Putih Mutiara
    '#334155', // Abu Karbon
    '#ec4899', // Magenta
  ];

  // Konfigurasi kategori upgrade per mobil (maksimal level 5)
  const UPGRADE_META = [
    {
      key: 'engine',
      label: 'Mesin',
      shortLabel: 'Mesin',
      maxLevel: 5,
      costs: [450, 850, 1400, 2200, 3200],
      color: '#ef4444',
    },
    {
      key: 'nitro',
      label: 'Nitro',
      shortLabel: 'Nitro',
      maxLevel: 5,
      costs: [400, 750, 1250, 1900, 2800],
      color: '#06b6d4',
    },
    {
      key: 'grip',
      label: 'Grip',
      shortLabel: 'Grip',
      maxLevel: 5,
      costs: [380, 720, 1200, 1850, 2700],
      color: '#22c55e',
    },
    {
      key: 'brake',
      label: 'Rem',
      shortLabel: 'Rem',
      maxLevel: 5,
      costs: [350, 680, 1100, 1700, 2500],
      color: '#f59e0b',
    },
  ];

  // 6 Mobil 3D procedural (Hatchback terbuka awal; lainnya terkunci & bisa dibeli di Garasi)
  const CARS = [
    {
      id: 'hatchback',
      name: 'Hatchback',
      tagline: 'Lincah & mudah dikendalikan',
      price: 0,
      defaultColor: '#ef4444',
      base: {
        topSpeed: 40,
        accel: 22,
        nitroPower: 16,
        nitroCap: 100,
        grip: 1.24,
        brake: 38,
        handling: 2.05,
      },
      dims: { width: 1.9, length: 3.9, height: 1.38 },
    },
    {
      id: 'sedan',
      name: 'Sedan Sport',
      tagline: 'Stabil di tikungan & lurus',
      price: 1800,
      defaultColor: '#0ea5e9',
      base: {
        topSpeed: 44,
        accel: 24,
        nitroPower: 18,
        nitroCap: 105,
        grip: 1.30,
        brake: 42,
        handling: 2.12,
      },
      dims: { width: 1.98, length: 4.45, height: 1.28 },
    },
    {
      id: 'suv',
      name: 'SUV Off-Road',
      tagline: 'Tangguh di jalur hutan & kampung',
      price: 2900,
      defaultColor: '#22c55e',
      base: {
        topSpeed: 43,
        accel: 25,
        nitroPower: 19,
        nitroCap: 115,
        grip: 1.44,
        brake: 41,
        handling: 2.02,
      },
      dims: { width: 2.15, length: 4.5, height: 1.68 },
    },
    {
      id: 'pickup',
      name: 'Pickup Drift',
      tagline: 'Torsi mantap & isi nitro cepat',
      price: 4200,
      defaultColor: '#a855f7',
      base: {
        topSpeed: 46,
        accel: 27,
        nitroPower: 21,
        nitroCap: 120,
        grip: 1.20,
        brake: 44,
        handling: 2.2,
      },
      dims: { width: 2.12, length: 4.75, height: 1.52 },
    },
    {
      id: 'supercar',
      name: 'Supercar',
      tagline: 'Cepat & sangat presisi',
      price: 6200,
      defaultColor: '#f59e0b',
      base: {
        topSpeed: 51,
        accel: 31,
        nitroPower: 24,
        nitroCap: 130,
        grip: 1.48,
        brake: 50,
        handling: 2.32,
      },
      dims: { width: 2.08, length: 4.6, height: 1.08 },
    },
    {
      id: 'hypercar',
      name: 'Hypercar GT',
      tagline: 'Koleksi puncak, aerodinamika ekstrem',
      price: 9500,
      defaultColor: '#ec4899',
      base: {
        topSpeed: 55,
        accel: 34,
        nitroPower: 27,
        nitroCap: 145,
        grip: 1.56,
        brake: 54,
        handling: 2.4,
      },
      dims: { width: 2.12, length: 4.7, height: 1.04 },
    },
  ];

  // Hitung statistik efektif mobil setelah upgrade
  function computeCarStats(carId, upgradesObj) {
    const car = CARS.find((c) => c.id === carId) || CARS[0];
    const up = upgradesObj || { engine: 0, nitro: 0, grip: 0, brake: 0 };
    const topSpeed = car.base.topSpeed + up.engine * 2.5;
    const accel = car.base.accel + up.engine * 1.8;
    const nitroPower = car.base.nitroPower + up.nitro * 2.0;
    const nitroCap = car.base.nitroCap + up.nitro * 12;
    const grip = car.base.grip + up.grip * 0.08;
    const brake = car.base.brake + up.brake * 3.8;
    const handling = car.base.handling + 0.34 + up.grip * 0.08 + up.brake * 0.04;

    return {
      topSpeed,
      accel,
      nitroPower,
      nitroCap,
      grip,
      brake,
      handling,
      displaySpeedKmh: Math.round(topSpeed * 4.2),
      bars: {
        engine: Math.min(100, Math.round(((topSpeed - 34) / 36) * 100)),
        nitro: Math.min(100, Math.round(((nitroPower - 12) / 26) * 100)),
        grip: Math.min(100, Math.round(((grip - 1.0) / 1.0) * 100)),
        brake: Math.min(100, Math.round(((brake - 30) / 42) * 100)),
      },
    };
  }

  // 5 Map Balapan 3D (4 utama terbuka; map ke-5 'puncak' terbuka setelah menyelesaikan semua sirkuit!)
  const MAPS = [
    {
      id: 'sirkuit',
      name: 'Sirkuit',
      subtitle: 'Aspal mulus, guardrail besi & ban',
      surfaceLabel: 'Aspal Balap (Grip Tinggi)',
      roadGrip: 1.16,
      offroadDrag: 0.97,
      roadWidth: 18.5,
      rewardBase: 650,
      lockedUntilAllDone: false,
      shortcut: { startT: 0.34, endT: 0.56, width: 10.0 },
      ramps: [0.10, 0.72],
      theme: {
        skyTop: 0x1d4ed8,
        skyBottom: 0x93c5fd,
        fogColor: 0x9ec5f5,
        fogNear: 120,
        fogFar: 460,
        ambientColor: 0xf0f9ff,
        sunColor: 0xfffbeb,
        groundColor: 0x3b7a38,
        roadColor: 0x3f4654,
        shoulderColor: 0x64748b,
        lineColor: 0xffffff,
        kerbA: 0xef4444,
        kerbB: 0xf8fafc,
        barrierType: 'guardrail',
      },
      points: [
        [0, 0, 0],
        [75, 0, 0],
        [135, 0, 28],
        [150, 0, 92],
        [110, 0, 145],
        [45, 0, 130],
        [12, 0, 82],
        [-38, 0, 96],
        [-88, 0, 132],
        [-142, 0, 96],
        [-148, 0, 24],
        [-102, 0, -28],
        [-48, 0, -8],
      ],
    },
    {
      id: 'hutan',
      name: 'Hutan',
      subtitle: 'Jalur tanah, pagar kayu & batu',
      surfaceLabel: 'Tanah & Kerikil',
      roadGrip: 0.96,
      offroadDrag: 0.95,
      roadWidth: 17.2,
      rewardBase: 780,
      lockedUntilAllDone: false,
      shortcut: { startT: 0.42, endT: 0.62, width: 9.8 },
      ramps: [0.14, 0.76],
      theme: {
        skyTop: 0x1d6f5c,
        skyBottom: 0xa7f3d0,
        fogColor: 0x6ea88b,
        fogNear: 105,
        fogFar: 410,
        ambientColor: 0xecfdf5,
        sunColor: 0xfef3c7,
        groundColor: 0x325b2d,
        roadColor: 0x735942,
        shoulderColor: 0x4d6238,
        lineColor: 0xfef3c7,
        kerbA: 0x9a6b3e,
        kerbB: 0x6b4e31,
        barrierType: 'timber',
      },
      points: [
        [0, 0, 0],
        [68, 0, 4],
        [122, 2.5, 42],
        [128, 3.0, 108],
        [82, 0.8, 152],
        [20, 0, 138],
        [-10, 1.5, 92],
        [-58, 2.2, 68],
        [-104, 0.5, 112],
        [-148, 0, 74],
        [-140, 2.0, -4],
        [-84, 1.0, -40],
        [-42, 0, -14],
      ],
    },
    {
      id: 'kota',
      name: 'Kota',
      subtitle: 'Malam neon, trotoar & barrier oranye',
      surfaceLabel: 'Aspal Perkotaan',
      roadGrip: 1.08,
      offroadDrag: 0.96,
      roadWidth: 18.0,
      rewardBase: 900,
      lockedUntilAllDone: false,
      shortcut: { startT: 0.36, endT: 0.54, width: 9.8 },
      ramps: [0.08, 0.68],
      theme: {
        skyTop: 0x1e295a,
        skyBottom: 0x47558c,
        fogColor: 0x2a3560,
        fogNear: 115,
        fogFar: 430,
        ambientColor: 0xdbeafe,
        sunColor: 0xf0f9ff,
        groundColor: 0x283244,
        roadColor: 0x343c4e,
        shoulderColor: 0x64748b,
        lineColor: 0xfacc15,
        kerbA: 0xf97316,
        kerbB: 0xf8fafc,
        barrierType: 'city',
      },
      points: [
        [0, 0, 0],
        [90, 0, 0],
        [138, 0, 22],
        [140, 0, 95],
        [120, 0, 140],
        [52, 0, 142],
        [34, 0, 95],
        [-18, 0, 88],
        [-32, 0, 145],
        [-108, 0, 145],
        [-142, 0, 98],
        [-138, 0, 18],
        [-94, 0, -12],
      ],
    },
    {
      id: 'kampung',
      name: 'Kampung',
      subtitle: 'Pedesaan cerah, bambu & tembok',
      surfaceLabel: 'Paving / Aspal Kampung',
      roadGrip: 1.02,
      offroadDrag: 0.95,
      roadWidth: 16.8,
      rewardBase: 740,
      lockedUntilAllDone: false,
      shortcut: { startT: 0.32, endT: 0.50, width: 9.5 },
      ramps: [0.12, 0.74],
      theme: {
        skyTop: 0x0284c7,
        skyBottom: 0xfef08a,
        fogColor: 0xcbe8fd,
        fogNear: 120,
        fogFar: 450,
        ambientColor: 0xfefce8,
        sunColor: 0xfff7ed,
        groundColor: 0x5c941e,
        roadColor: 0x6b6660,
        shoulderColor: 0x9b7e6d,
        lineColor: 0xfef08a,
        kerbA: 0xd97706,
        kerbB: 0xf8fafc,
        barrierType: 'kampung',
      },
      points: [
        [0, 0, 0],
        [58, 0, 0],
        [110, 0.5, 22],
        [118, 0.5, 76],
        [72, 0, 108],
        [24, 0, 98],
        [-22, 0, 128],
        [-78, 0.8, 124],
        [-126, 0.5, 84],
        [-122, 0, 26],
        [-84, 0, -24],
        [-40, 0, -22],
      ],
    },
    {
      id: 'puncak',
      name: 'Grand Prix',
      subtitle: 'Sirkuit final emas (Bonus Koin 2x!)',
      surfaceLabel: 'Aspal Emas (Grip Maksimal)',
      roadGrip: 1.24,
      offroadDrag: 0.98,
      roadWidth: 19.0,
      rewardBase: 1600,
      lockedUntilAllDone: true,
      shortcut: { startT: 0.35, endT: 0.56, width: 10.6 },
      ramps: [0.11, 0.69],
      theme: {
        skyTop: 0x4c1d95,
        skyBottom: 0xfbbf24,
        fogColor: 0x8b5cf6,
        fogNear: 125,
        fogFar: 470,
        ambientColor: 0xfef3c7,
        sunColor: 0xfef08a,
        groundColor: 0x312e81,
        roadColor: 0x333846,
        shoulderColor: 0x71717a,
        lineColor: 0xfacc15,
        kerbA: 0xf59e0b,
        kerbB: 0x1e293b,
        barrierType: 'guardrail',
      },
      points: [
        [0, 0, 0],
        [95, 0, -10],
        [165, 2.0, 25],
        [170, 3.0, 98],
        [118, 1.5, 160],
        [48, 0, 150],
        [0, 1.2, 105],
        [-48, 2.0, 152],
        [-128, 1.0, 148],
        [-168, 0, 82],
        [-154, 1.5, 4],
        [-88, 0.5, -34],
      ],
    },
  ];

  function getCar(id) {
    return CARS.find((c) => c.id === id) || CARS[0];
  }

  function getMap(id) {
    return MAPS.find((m) => m.id === id) || MAPS[0];
  }

  function isMapUnlocked(mapId, completedMaps) {
    const map = getMap(mapId);
    if (!map.lockedUntilAllDone) return true;
    const done = Array.isArray(completedMaps) ? completedMaps : [];
    const required = MAPS.filter((m) => !m.lockedUntilAllDone).map((m) => m.id);
    return required.every((id) => done.includes(id));
  }

  return {
    LAP_OPTIONS,
    BOT_DIFFICULTIES,
    BOT_NAMES,
    PAINT_COLORS,
    UPGRADE_META,
    CARS,
    MAPS,
    getCar,
    getMap,
    isMapUnlocked,
    computeCarStats,
  };
})();
