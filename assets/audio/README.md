# Folder Audio — Abrizam Racing (Sponsor: Noerae Studio)

Seluruh musik latar (menu dan setiap sirkuit berbeda) serta efek suara disimpan di folder **`assets/audio/`** ini agar Anda bisa menggantinya dengan mudah di GitHub sebelum menjalankan workflow GitHub Actions (`.github/workflows/build-apk.yml`).

Saat build berjalan, GitHub Actions otomatis menyalin seluruh isi folder ini ke:
`android/app/src/main/assets/public/assets/audio/` dan `app/src/main/assets/public/assets/audio/`.

## Daftar Musik Bawaan (bisa langsung ditimpa!)
- `music_menu.wav` — Musik Menu Utama & Garasi
- `music_sirkuit.wav` — Musik Map **Sirkuit**
- `music_hutan.wav` — Musik Map **Hutan**
- `music_kota.wav` — Musik Map **Kota**
- `music_kampung.wav` — Musik Map **Kampung**
- `music_finish.wav` — Musik Hasil Balapan / Podium

## Daftar Efek Suara (SFX)
- `sfx_click.wav` — Klik tombol UI
- Opsional (saat ini memakai Web Audio API procedural):
  `sfx_engine.mp3`, `sfx_drift.mp3`, `sfx_nitro.mp3`, `sfx_crash.mp3`, `sfx_countdown.mp3`, `sfx_win.mp3`.

> **Catatan:** Jika Anda mengganti file `.wav` menjadi `.mp3` atau `.ogg`, cukup ubah nama filenya di `app/src/main/assets/public/audio-config.js` (dan tambahkan key-nya ke `bundledFiles`).
