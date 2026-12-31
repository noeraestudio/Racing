/* ============================================================================
 * DATA MOBIL, UPGRADE & 4 MAP BALAPAN — ABRIZAM RACING
 * ============================================================================
 * Seluruh parameter mobil 3D, harga upgrade bertingkat, dan layout waypoint
 * 4 map (Sirkuit, Hutan, Kota, Kampung) didefinisikan secara terpusat di sini.
 * ========================================================================== */

window.ABRIZAM_DATA = (function () {
  // Pilihan jumlah lap yang tersedia di menu Pilih Map & Buat Room Mabar
  const LAP_OPTIONS = [1, 2, 3, 5, 7, 10];

  // Level kesulitan AI Bot
  const BOT_DIFFICULTIES = {
    santai: { label: 'Santai', speedMult: 0.78, steerGain: 0.85, nitroChance: 0.12, rubberBand: 0.04 },
    menengah: { label: 'Menengah', speedMult: 0.92, steerGain: 0.98, nitroChance: 0.28, rubberBand: 0.07 },
    ngebut: { label: 'Ngebut', speedMult: 1.04, steerGain: 1.12, nitroChance: 0.45, rubberBand: 0.09 },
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
      label: 'Mesin / Top Speed',
      shortLabel: 'Mesin',
      maxLevel: 5,
      costs: [450, 850, 1400, 2200, 3200],
      color: '#ef4444',
    },
    {
      key: 'nitro',
      label: 'Nitro / Turbo',
      shortLabel: 'Nitro',
      maxLevel: 5,
      costs: [400, 750, 1250, 1900, 2800],
      color: '#06b6d4',
    },
    {
      key: 'grip',
      label: 'Cengkeraman Ban',
      shortLabel: 'Grip',
      maxLevel: 5,
      costs: [380, 720, 1200, 1850, 2700],
      color: '#22c55e',
    },
    {
      key: 'brake',
      label: 'Rem & Kontrol',
      shortLabel: 'Rem',
      maxLevel: 5,
      costs: [350, 680, 1100, 1700, 2500],
      color: '#f59e0b',
    },
  ];

  // 5 Mobil 3D procedural berbeda
  const CARS = [
    {
      id: 'hatchback',
      name: 'Hatchback',
      tagline: 'Lincah & hemat untuk tikungan sempit',
      price: 0,
      defaultColor: '#ef4444',
      // Statistik dasar (skala fisika internal)
      base: {
        topSpeed: 54,     // ~195 km/jam display
        accel: 30,
        nitroPower: 22,
        nitroCap: 100,
        grip: 1.0,
        brake: 42,
        handling: 2.35,
      },
      // Rasio ukuran visual 3D
      dims: { width: 1.9, length: 3.9, height: 1.38 },
    },
    {
      id: 'sedan',
      name: 'Sedan Sport',
      tagline: 'Stabil di kecepatan tinggi dengan spoiler belakang',
      price: 2200,
      defaultColor: '#0ea5e9',
      base: {
        topSpeed: 60,     // ~218 km/jam
        accel: 34,
        nitroPower: 25,
        nitroCap: 105,
        grip: 1.08,
        brake: 46,
        handling: 2.42,
      },
      dims: { width: 1.98, length: 4.45, height: 1.28 },
    },
    {
      id: 'suv',
      name: 'SUV Off-Road',
      tagline: 'Tangguh di jalur hutan, kampung & tanjakan',
      price: 3600,
      defaultColor: '#22c55e',
      base: {
        topSpeed: 58,     // ~210 km/jam
        accel: 36,
        nitroPower: 26,
        nitroCap: 115,
        grip: 1.22,
        brake: 44,
        handling: 2.28,
      },
      dims: { width: 2.15, length: 4.5, height: 1.68 },
    },
    {
      id: 'pickup',
      name: 'Pickup Drift',
      tagline: 'Torsi buas, mudah drift & isi ulang nitro cepat',
      price: 4900,
      defaultColor: '#a855f7',
      base: {
        topSpeed: 63,     // ~228 km/jam
        accel: 39,
        nitroPower: 29,
        nitroCap: 120,
        grip: 0.96,
        brake: 48,
        handling: 2.55,
      },
      dims: { width: 2.12, length: 4.75, height: 1.52 },
    },
    {
      id: 'supercar',
      name: 'Supercar',
      tagline: 'Paling kencang dengan aerodinamika balap murni',
      price: 7800,
      defaultColor: '#f59e0b',
      base: {
        topSpeed: 71,     // ~258 km/jam
        accel: 45,
        nitroPower: 34,
        nitroCap: 130,
        grip: 1.26,
        brake: 56,
        handling: 2.68,
      },
      dims: { width: 2.08, length: 4.6, height: 1.08 },
    },
  ];

  // Hitung statistik efektif mobil setelah upgrade
  function computeCarStats(carId, upgradesObj) {
    const car = CARS.find((c) => c.id === carId) || CARS[0];
    const up = upgradesObj || { engine: 0, nitro: 0, grip: 0, brake: 0 };
    const topSpeed = car.base.topSpeed + up.engine * 3.8;
    const accel = car.base.accel + up.engine * 2.8;
    const nitroPower = car.base.nitroPower + up.nitro * 2.8;
    const nitroCap = car.base.nitroCap + up.nitro * 12;
    const grip = car.base.grip + up.grip * 0.08;
    const brake = car.base.brake + up.brake * 4.5;
    const handling = car.base.handling + up.grip * 0.09 + up.brake * 0.04;

    return {
      topSpeed,
      accel,
      nitroPower,
      nitroCap,
      grip,
      brake,
      handling,
      displaySpeedKmh: Math.round(topSpeed * 3.65),
      // Bar 0..100 untuk tampilan Garasi
      bars: {
        engine: Math.min(100, Math.round(((topSpeed - 46) / 48) * 100)),
        nitro: Math.min(100, Math.round(((nitroPower - 16) / 34) * 100)),
        grip: Math.min(100, Math.round(((grip - 0.85) / 0.88) * 100)),
        brake: Math.min(100, Math.round(((brake - 35) / 46) * 100)),
      },
    };
  }

  // 4 Map Balapan 3D dengan tema pembatas jalan & grip permukaan berbeda
  const MAPS = [
    {
      id: 'sirkuit',
      name: 'Sirkuit',
      subtitle: 'Aspal mulus, guardrail besi & ban merah-putih',
      surfaceLabel: 'Aspal Balap (Grip Tinggi)',
      roadGrip: 1.08,
      offroadDrag: 0.96,
      roadWidth: 16.5,
      rewardBase: 450,
      theme: {
        skyTop: 0x0f172a,
        skyBottom: 0x3b82f6,
        fogColor: 0x264878,
        fogNear: 95,
        fogFar: 380,
        ambientColor: 0xdbeafe,
        sunColor: 0xfff7ed,
        groundColor: 0x2c5e34,
        roadColor: 0x2c303a,
        shoulderColor: 0x4b5563,
        lineColor: 0xf8fafc,
        kerbA: 0xef4444,
        kerbB: 0xf8fafc,
        barrierType: 'guardrail',
      },
      // Control points loop tertutup (x, y, z)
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
      subtitle: 'Jalur tanah & kerikil, pagar kayu gelondongan & batu',
      surfaceLabel: 'Tanah & Kerikil (Licin / Off-Road)',
      roadGrip: 0.86,
      offroadDrag: 0.93,
      roadWidth: 15.0,
      rewardBase: 550,
      theme: {
        skyTop: 0x163226,
        skyBottom: 0x6ea87f,
        fogColor: 0x3b634b,
        fogNear: 70,
        fogFar: 290,
        ambientColor: 0xdcfce7,
        sunColor: 0xfef3c7,
        groundColor: 0x274023,
        roadColor: 0x5c4734,
        shoulderColor: 0x3f4d2d,
        lineColor: 0xd6c7a9,
        kerbA: 0x7c5c3c,
        kerbB: 0x5a432b,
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
      subtitle: 'Jalan malam neon, trotoar tinggi & barrier oranye',
      surfaceLabel: 'Aspal Perkotaan (Sedang-Tinggi)',
      roadGrip: 1.0,
      offroadDrag: 0.95,
      roadWidth: 16.0,
      rewardBase: 650,
      theme: {
        skyTop: 0x090b1a,
        skyBottom: 0x1e293b,
        fogColor: 0x111827,
        fogNear: 80,
        fogFar: 320,
        ambientColor: 0x93c5fd,
        sunColor: 0xe0f2fe,
        groundColor: 0x1e2430,
        roadColor: 0x20252f,
        shoulderColor: 0x64748b,
        lineColor: 0xfacc15,
        kerbA: 0xf97316,
        kerbB: 0xe2e8f0,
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
      subtitle: 'Jalan pedesaan cerah, pagar bambu, tembok & pot',
      surfaceLabel: 'Paving / Aspal Kampung (Grip Sedang)',
      roadGrip: 0.93,
      offroadDrag: 0.94,
      roadWidth: 14.5,
      rewardBase: 520,
      theme: {
        skyTop: 0x0284c7,
        skyBottom: 0xfde68a,
        fogColor: 0xbae6fd,
        fogNear: 95,
        fogFar: 360,
        ambientColor: 0xfef9c3,
        sunColor: 0xffedd5,
        groundColor: 0x4d7c0f,
        roadColor: 0x57534e,
        shoulderColor: 0x8d6e63,
        lineColor: 0xfef08a,
        kerbA: 0xd97706,
        kerbB: 0xf5f5f4,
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
  ];

  function getCar(id) {
    return CARS.find((c) => c.id === id) || CARS[0];
  }

  function getMap(id) {
    return MAPS.find((m) => m.id === id) || MAPS[0];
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
    computeCarStats,
  };
})();
