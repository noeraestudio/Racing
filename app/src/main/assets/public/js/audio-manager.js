/* ============================================================================
 * SISTEM AUDIO, EFEK SUARA & MUSIK DINAMIS — ABRIZAM RACING
 * ============================================================================
 * Membaca path dari `AUDIO_CONFIG` (audio-config.js). Jika file audio belum
 * tersedia di `assets/audio/` atau gagal dimuat, otomatis jatuh ke synthesizer
 * Web Audio API procedural sehingga seluruh musik dan SFX tetap aktif tanpa
 * error konsol 404.
 * ========================================================================== */

window.AbrizamAudio = (function () {
  const cfg = window.AUDIO_CONFIG || {
    basePath: './assets/audio/',
    enableProceduralFallback: true,
    music: {},
    sfx: {},
    bundledFiles: { music: [], sfx: [] },
    probeExternalFiles: false,
  };

  let ctx = null;
  let masterMusicGain = null;
  let masterSfxGain = null;
  let unlocked = false;

  // State musik & procedural loop
  let currentMusicKey = null;
  let activeMusicEl = null;
  let musicLoopTimer = null;
  let musicStep = 0;

  // State suara mesin & drift kontinu
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let driftNoiseNode = null;
  let driftGain = null;
  let driftFilter = null;
  let nitroNoiseNode = null;
  let nitroGain = null;
  let engineActive = false;

  // Cache audio eksternal yang sudah dimuat
  const sfxBuffers = {};
  const externalUnavailable = new Set();

  function getSettings() {
    return window.AbrizamStorage.get().audio;
  }

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterMusicGain = ctx.createGain();
      masterSfxGain = ctx.createGain();
      masterMusicGain.connect(ctx.destination);
      masterSfxGain.connect(ctx.destination);
      applyVolumes();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    unlocked = true;
    ensureContext();
    if (currentMusicKey && !activeMusicEl && !musicLoopTimer) {
      playMusic(currentMusicKey, true);
    }
  }

  function applyVolumes() {
    const s = getSettings();
    const mVol = s.muted ? 0 : Math.max(0, Math.min(1, s.musicVolume));
    const sVol = s.muted ? 0 : Math.max(0, Math.min(1, s.sfxVolume));

    if (masterMusicGain && ctx) {
      masterMusicGain.gain.setTargetAtTime(mVol * 0.42, ctx.currentTime, 0.05);
    }
    if (masterSfxGain && ctx) {
      masterSfxGain.gain.setTargetAtTime(sVol, ctx.currentTime, 0.03);
    }
    if (activeMusicEl) {
      activeMusicEl.volume = mVol;
      activeMusicEl.muted = s.muted;
    }
  }

  function setMusicVolume(v) {
    window.AbrizamStorage.get().audio.musicVolume = Math.max(0, Math.min(1, v));
    window.AbrizamStorage.save();
    applyVolumes();
  }

  function setSfxVolume(v) {
    window.AbrizamStorage.get().audio.sfxVolume = Math.max(0, Math.min(1, v));
    window.AbrizamStorage.save();
    applyVolumes();
  }

  function toggleMute() {
    const audio = window.AbrizamStorage.get().audio;
    audio.muted = !audio.muted;
    window.AbrizamStorage.save();
    applyVolumes();
    return audio.muted;
  }

  function isSlotBundled(kind, key) {
    if (cfg.probeExternalFiles) return !externalUnavailable.has(`${kind}:${key}`);
    const list = (cfg.bundledFiles && cfg.bundledFiles[kind]) || [];
    return list.includes(key) && !externalUnavailable.has(`${kind}:${key}`);
  }

  function createNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 1.5;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function initContinuousNodes() {
    const audioCtx = ensureContext();
    if (!audioCtx || engineOsc1) return;

    // Engine synth (2 oscillator harmonik + lowpass filter)
    engineOsc1 = audioCtx.createOscillator();
    engineOsc2 = audioCtx.createOscillator();
    engineFilter = audioCtx.createBiquadFilter();
    engineGain = audioCtx.createGain();

    engineOsc1.type = 'sawtooth';
    engineOsc2.type = 'triangle';
    engineOsc1.frequency.value = 65;
    engineOsc2.frequency.value = 130;

    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    engineFilter.Q.value = 2.5;
    engineGain.gain.value = 0.0;

    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterSfxGain);

    engineOsc1.start();
    engineOsc2.start();

    // Drift screech noise (bandpass filtered white noise)
    const noiseBuf = createNoiseBuffer(audioCtx);
    driftNoiseNode = audioCtx.createBufferSource();
    driftNoiseNode.buffer = noiseBuf;
    driftNoiseNode.loop = true;
    driftFilter = audioCtx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1280;
    driftFilter.Q.value = 5.5;
    driftGain = audioCtx.createGain();
    driftGain.gain.value = 0.0;

    driftNoiseNode.connect(driftFilter);
    driftFilter.connect(driftGain);
    driftGain.connect(masterSfxGain);
    driftNoiseNode.start();

    // Nitro jet whoosh (low-high sweeping noise)
    nitroNoiseNode = audioCtx.createBufferSource();
    nitroNoiseNode.buffer = noiseBuf;
    nitroNoiseNode.loop = true;
    const nitroFilter = audioCtx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 520;
    nitroFilter.Q.value = 1.6;
    nitroGain = audioCtx.createGain();
    nitroGain.gain.value = 0.0;

    nitroNoiseNode.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(masterSfxGain);
    nitroNoiseNode.start();
  }

  // Update suara mesin, drift, dan nitro secara real-time saat balapan
  function updateEngine(speedRatio, isDrifting, isNitro, active) {
    if (!unlocked || !ctx) return;
    if (active && !engineActive) {
      initContinuousNodes();
      engineActive = true;
    }
    if (!engineGain || !driftGain || !nitroGain) return;
    const now = ctx.currentTime;
    if (!active) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      driftGain.gain.setTargetAtTime(0, now, 0.06);
      nitroGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const r = Math.max(0, Math.min(1.4, speedRatio));
    const baseFreq = 58 + r * 145 + (isNitro ? 28 : 0);
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
    engineFilter.frequency.setTargetAtTime(260 + r * 900 + (isNitro ? 500 : 0), now, 0.05);
    engineGain.gain.setTargetAtTime(0.055 + Math.min(r, 1.0) * 0.065, now, 0.06);

    const driftVol = isDrifting && r > 0.22 ? Math.min(0.11, r * 0.11) : 0;
    driftGain.gain.setTargetAtTime(driftVol, now, 0.05);
    driftFilter.frequency.setTargetAtTime(1150 + r * 520, now, 0.05);

    nitroGain.gain.setTargetAtTime(isNitro ? 0.16 : 0, now, 0.05);
  }

  // --- Pemutar Musik Latar (file eksternal atau fallback procedural) ---
  const MUSIC_PATTERNS = {
    menu: { bpm: 112, bass: [110, 110, 130.8, 146.8], lead: [440, 523.3, 659.3, 523.3], wave: 'triangle' },
    sirkuit: { bpm: 138, bass: [110, 110, 146.8, 130.8, 98, 98, 130.8, 123.5], lead: [440, 554.4, 659.3, 587.3, 440, 659.3, 784, 659.3], wave: 'sawtooth' },
    hutan: { bpm: 124, bass: [130.8, 130.8, 146.8, 164.8], lead: [523.3, 587.3, 659.3, 784, 659.3, 587.3, 523.3, 440], wave: 'triangle' },
    kota: { bpm: 132, bass: [98, 98, 116.5, 130.8], lead: [392, 466.2, 587.3, 523.3, 392, 622.3, 587.3, 466.2], wave: 'square' },
    kampung: { bpm: 120, bass: [146.8, 146.8, 164.8, 196], lead: [587.3, 659.3, 784, 659.3, 523.3, 587.3, 659.3, 440], wave: 'sine' },
    finish: { bpm: 128, bass: [130.8, 164.8, 196, 261.6], lead: [523.3, 659.3, 784, 1046.5], wave: 'triangle' },
  };

  function stopMusic() {
    if (activeMusicEl) {
      activeMusicEl.pause();
      activeMusicEl.currentTime = 0;
      activeMusicEl = null;
    }
    if (musicLoopTimer) {
      clearInterval(musicLoopTimer);
      musicLoopTimer = null;
    }
  }

  function startProceduralMusic(key) {
    if (!cfg.enableProceduralFallback) return;
    const pat = MUSIC_PATTERNS[key] || MUSIC_PATTERNS.menu;
    const stepMs = (60 / pat.bpm / 2) * 1000;
    musicStep = 0;

    if (musicLoopTimer) clearInterval(musicLoopTimer);
    musicLoopTimer = setInterval(() => {
      const s = getSettings();
      if (!ctx || ctx.state !== 'running' || s.muted || s.musicVolume <= 0.01) return;
      const now = ctx.currentTime;
      const bFreq = pat.bass[musicStep % pat.bass.length];
      const lFreq = pat.lead[musicStep % pat.lead.length];

      // Bass pulse
      if (musicStep % 2 === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const f = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bFreq, now);
        f.type = 'lowpass';
        f.frequency.setValueAtTime(340, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + stepMs / 1000 * 1.7);
        osc.connect(f);
        f.connect(g);
        g.connect(masterMusicGain);
        osc.start(now);
        osc.stop(now + stepMs / 1000 * 1.8);
      }

      // Melody arpeggio lembut
      if (key !== 'menu' || musicStep % 2 === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = pat.wave;
        osc.frequency.setValueAtTime(lFreq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(key === 'menu' ? 0.045 : 0.058, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + stepMs / 1000 * 1.1);
        osc.connect(g);
        g.connect(masterMusicGain);
        osc.start(now);
        osc.stop(now + stepMs / 1000 * 1.2);
      }

      // Kick beat halus saat balapan
      if (key !== 'menu' && musicStep % 2 === 0) {
        const k = ctx.createOscillator();
        const kg = ctx.createGain();
        k.type = 'sine';
        k.frequency.setValueAtTime(125, now);
        k.frequency.exponentialRampToValueAtTime(42, now + 0.09);
        kg.gain.setValueAtTime(0.18, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        k.connect(kg);
        kg.connect(masterMusicGain);
        k.start(now);
        k.stop(now + 0.12);
      }

      musicStep++;
    }, stepMs);
  }

  function playMusic(key, force) {
    if (currentMusicKey === key && !force) return;
    currentMusicKey = key;
    stopMusic();
    if (!unlocked) return;
    ensureContext();

    const file = cfg.music && cfg.music[key];
    if (file && isSlotBundled('music', key)) {
      const el = new Audio(cfg.basePath + file);
      el.loop = true;
      const s = getSettings();
      el.volume = s.muted ? 0 : s.musicVolume;
      el.muted = s.muted;
      activeMusicEl = el;
      el.play().catch(() => {
        externalUnavailable.add(`music:${key}`);
        activeMusicEl = null;
        startProceduralMusic(key);
      });
      return;
    }

    startProceduralMusic(key);
  }

  // --- Pemutar Efek Suara Satu Kali (SFX) ---
  function playTone(freq, endFreq, duration, type, volume) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null && endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume || 0.25, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(masterSfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playExternalSfx(key, fallbackFn) {
    const file = cfg.sfx && cfg.sfx[key];
    if (!file || !isSlotBundled('sfx', key)) {
      fallbackFn();
      return;
    }
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    if (sfxBuffers[key]) {
      const src = audioCtx.createBufferSource();
      src.buffer = sfxBuffers[key];
      src.connect(masterSfxGain);
      src.start();
      return;
    }

    fetch(cfg.basePath + file)
      .then((res) => {
        if (!res.ok) throw new Error('missing');
        return res.arrayBuffer();
      })
      .then((arr) => audioCtx.decodeAudioData(arr))
      .then((decoded) => {
        sfxBuffers[key] = decoded;
        const src = audioCtx.createBufferSource();
        src.buffer = decoded;
        src.connect(masterSfxGain);
        src.start();
      })
      .catch(() => {
        externalUnavailable.add(`sfx:${key}`);
        fallbackFn();
      });
  }

  function playClick() {
    if (!unlocked) unlock();
    playExternalSfx('click', () => playTone(760, 420, 0.055, 'triangle', 0.16));
  }

  function playCountdown(isGo) {
    playExternalSfx('countdown', () => {
      if (isGo) {
        playTone(660, 990, 0.34, 'triangle', 0.28);
      } else {
        playTone(440, 420, 0.18, 'square', 0.15);
      }
    });
  }

  function playCrash(intensity) {
    const vol = Math.min(0.45, Math.max(0.08, (intensity || 0.6) * 0.36));
    playExternalSfx('crash', () => {
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      // Short filtered noise burst
      const bufLen = Math.floor(audioCtx.sampleRate * 0.18);
      const buf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const f = audioCtx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(900, now);
      f.frequency.exponentialRampToValueAtTime(160, now + 0.18);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(f);
      f.connect(g);
      g.connect(masterSfxGain);
      src.start(now);
      playTone(130, 50, 0.14, 'sawtooth', vol * 0.55);
    });
  }

  function playNitroBurst() {
    playExternalSfx('nitro', () => playTone(220, 620, 0.24, 'sawtooth', 0.12));
  }

  function playWin() {
    playExternalSfx('win', () => {
      const notes = [523.3, 659.3, 784, 1046.5];
      notes.forEach((n, i) => {
        setTimeout(() => playTone(n, n * 1.01, 0.28, 'triangle', 0.24), i * 110);
      });
    });
  }

  function playItemPickup(isTurbo) {
    if (isTurbo) {
      playTone(520, 1040, 0.16, 'triangle', 0.18);
    } else {
      playTone(620, 920, 0.10, 'sine', 0.16);
      setTimeout(() => playTone(880, 1280, 0.14, 'triangle', 0.16), 80);
    }
  }

  function playItemUse(type) {
    if (type === 'missile') {
      playTone(300, 1180, 0.28, 'sawtooth', 0.18);
    } else if (type === 'shield') {
      playTone(420, 840, 0.24, 'sine', 0.20);
      setTimeout(() => playTone(640, 980, 0.22, 'triangle', 0.14), 70);
    } else if (type === 'emp') {
      playTone(880, 120, 0.34, 'square', 0.16);
    } else if (type === 'oil') {
      playTone(280, 110, 0.18, 'sine', 0.18);
    } else if (type === 'bomb') {
      playTone(220, 95, 0.16, 'triangle', 0.22);
    } else {
      playNitroBurst();
    }
  }

  function playExplosion() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const bufLen = Math.floor(audioCtx.sampleRate * 0.32);
    const buf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 1.4);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const f = audioCtx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(680, now);
    f.frequency.exponentialRampToValueAtTime(90, now + 0.32);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(f);
    f.connect(g);
    g.connect(masterSfxGain);
    src.start(now);
    playTone(110, 32, 0.28, 'sawtooth', 0.28);
  }

  function playJump() {
    playTone(180, 560, 0.22, 'triangle', 0.18);
  }

  return {
    unlock,
    applyVolumes,
    setMusicVolume,
    setSfxVolume,
    toggleMute,
    playMusic,
    stopMusic,
    updateEngine,
    playClick,
    playCountdown,
    playCrash,
    playNitroBurst,
    playWin,
    playItemPickup,
    playItemUse,
    playExplosion,
    playJump,
  };
})();
