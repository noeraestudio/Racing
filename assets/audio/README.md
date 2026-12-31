# Panduan Mengganti Audio — Abrizam Racing

Letakkan file audio kustom (`.mp3`, `.ogg`, atau `.wav`) ke folder **`assets/audio/`** ini sebelum push ke GitHub.
Workflow GitHub Actions (`.github/workflows/build-apk.yml`) akan otomatis menyalin seluruh isi folder ini ke dalam APK Android.

Jika salah satu file di bawah ini belum tersedia di folder ini, game otomatis memakai **Web Audio API procedural synthesizer** sebagai fallback sehingga game tetap bersuara penuh tanpa error 404.

## Daftar Nama File Default (sesuai `audio-config.js`)

### Musik Latar (`music`)
- `music_menu.mp3` — Musik Menu Utama & Garasi
- `music_sirkuit.mp3` — Musik Map Sirkuit
- `music_hutan.mp3` — Musik Map Hutan
- `music_kota.mp3` — Musik Map Kota
- `music_kampung.mp3` — Musik Map Kampung
- `music_finish.mp3` — Musik Layar Hasil Balapan

### Efek Suara (`sfx`)
- `sfx_engine.mp3` — Suara mesin mobil (loop)
- `sfx_drift.mp3` — Suara decit ban / drift (loop)
- `sfx_nitro.mp3` — Suara semburan nitro/turbo
- `sfx_crash.mp3` — Suara tabrakan pembatas/mobil
- `sfx_click.wav` — Suara klik tombol UI (sudah tersedia)
- `sfx_countdown.mp3` — Suara hitung mundur 3-2-1-MULAI
- `sfx_win.mp3` — Suara fanfare kemenangan / finis

Jika Anda memakai nama file berbeda, cukup ubah nilai path di `app/src/main/assets/public/audio-config.js`.
