/* ============================================================================
 * KONFIGURASI AUDIO — ABRIZAM RACING
 * ============================================================================
 * Pisahkan seluruh path file audio di file ini agar mudah diganti di GitHub
 * sebelum workflow GitHub Actions (.github/workflows/build-apk.yml) berjalan.
 *
 * Cara mengganti audio:
 * 1. Letakkan file .mp3 / .ogg / .wav ke folder root `assets/audio/`.
 * 2. Sesuaikan nama file pada objek AUDIO_CONFIG di bawah ini (jika berbeda).
 * 3. Saat build APK, seluruh isi `assets/audio/` otomatis disalin ke dalam
 *    `android/app/src/main/assets/public/assets/audio/`.
 *
 * Fallback otomatis:
 * - Jika suatu file belum ada atau gagal dimuat, game otomatis memakai
 *   Web Audio API procedural synthesizer agar tidak ada error konsol atau
 *   game menjadi sunyi.
 * ========================================================================== */

window.AUDIO_CONFIG = {
  // Folder dasar audio di dalam webDir APK
  basePath: './assets/audio/',

  // Aktifkan fallback otomatis ke Web Audio API procedural jika file belum ada
  enableProceduralFallback: true,

  // Nilai default saat pertama kali dijalankan
  defaults: {
    musicVolume: 0.45,
    sfxVolume: 0.72,
    muted: false,
  },

  // Slot Musik Latar (akan di-loop otomatis)
  // Ubah path di sini sesuai file yang Anda upload ke folder assets/audio/
  music: {
    menu: 'music_menu.mp3',       // Menu Utama & Garasi
    sirkuit: 'music_sirkuit.mp3', // Map 1: Sirkuit Balap
    hutan: 'music_hutan.mp3',     // Map 2: Jalan Hutan
    kota: 'music_kota.mp3',       // Map 3: Jalan Kota
    kampung: 'music_kampung.mp3', // Map 4: Jalan Kampung
    finish: 'music_finish.mp3',   // Hasil Balapan / Podium
  },

  // Slot Efek Suara (SFX)
  sfx: {
    engine: 'sfx_engine.mp3',       // Loop mesin dinamis sesuai RPM/kecepatan
    drift: 'sfx_drift.mp3',         // Loop decit ban saat drift/rem tangan
    nitro: 'sfx_nitro.mp3',         // Semburan nitro / turbo boost
    crash: 'sfx_crash.mp3',         // Benturan pembatas jalan / mobil lain
    click: 'sfx_click.wav',         // Klik tombol UI (file bawaan tersedia)
    countdown: 'sfx_countdown.mp3', // Hitung mundur 3-2-1-MULAI
    win: 'sfx_win.mp3',             // Fanfare finis / menang
  },

  // Daftar file eksternal yang benar-benar sudah dibundel saat ini.
  // Kosongkan slot yang belum ada file fisiknya agar tidak memicu log 404
  // di konsol WebView; saat Anda menambah file ke assets/audio/, masukkan
  // key-nya ke daftar ini (atau aktifkan probeExternalFiles: true).
  probeExternalFiles: false,
  bundledFiles: {
    sfx: ['click'],
    music: [],
  },
};
