/* ============================================================================
 * KONFIGURASI AUDIO — ABRIZAM RACING
 * ============================================================================
 * Seluruh musik latar (menu & setiap sirkuit berbeda) serta efek suara diatur
 * di file ini dan dibundel di folder `assets/audio/`.
 *
 * Cara mengganti musik di GitHub sebelum Workflow Actions berjalan:
 * 1. Timpa file di folder root `assets/audio/` dengan lagu pilihan Anda
 *    (bisa format .wav, .mp3, atau .ogg).
 * 2. Jika ekstensi berubah (misal ke .mp3), ubah nama file pada objek `music`
 *    atau `sfx` di bawah ini.
 * 3. Jalankan / push ke GitHub agar `.github/workflows/build-apk.yml` otomatis
 *    menyalin seluruh isi `assets/audio/*` ke dalam APK Android.
 *
 * Fallback otomatis:
 * - Jika ada file yang gagal dimuat, game otomatis memakai Web Audio API
 *   procedural synthesizer agar tetap bersuara penuh tanpa error 404.
 * ========================================================================== */

window.AUDIO_CONFIG = {
  // Folder dasar audio di dalam webDir APK
  basePath: './assets/audio/',

  // Aktifkan fallback otomatis ke Web Audio API procedural jika file belum ada
  enableProceduralFallback: true,

  // Nilai default saat pertama kali dijalankan
  defaults: {
    musicVolume: 0.48,
    sfxVolume: 0.72,
    muted: false,
  },

  // Slot Musik Latar (setiap menu & sirkuit memiliki musik berbeda!)
  music: {
    menu: 'music_menu.wav',       // Musik Menu Utama & Garasi
    sirkuit: 'music_sirkuit.wav', // Musik Map Sirkuit
    hutan: 'music_hutan.wav',     // Musik Map Hutan
    kota: 'music_kota.wav',       // Musik Map Kota
    kampung: 'music_kampung.wav', // Musik Map Kampung
    finish: 'music_finish.wav',   // Musik Layar Hasil / Podium
  },

  // Slot Efek Suara (SFX)
  sfx: {
    engine: 'sfx_engine.mp3',       // Loop mesin (procedural RPM dinamis)
    drift: 'sfx_drift.mp3',         // Loop decit ban drift
    nitro: 'sfx_nitro.mp3',         // Semburan nitro
    crash: 'sfx_crash.mp3',         // Benturan pembatas/mobil
    click: 'sfx_click.wav',         // Klik tombol UI
    countdown: 'sfx_countdown.mp3', // Hitung mundur 3-2-1-MULAI
    win: 'sfx_win.mp3',             // Fanfare kemenangan
  },

  // Slot yang file fisiknya sudah dibundel di assets/audio/ (bebas log 404)
  probeExternalFiles: false,
  bundledFiles: {
    music: ['menu', 'sirkuit', 'hutan', 'kota', 'kampung', 'finish'],
    sfx: ['click'],
  },
};
