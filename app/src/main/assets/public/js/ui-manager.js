/* ============================================================================
 * MANAJER UI POPUP & OVERLAY — ABRIZAM RACING (100% BAHASA INDONESIA)
 * ============================================================================
 * Seluruh menu ditampilkan sebagai popup/modal modern di atas kanvas 3D hidup
 * dalam satu halaman 100vw x 100vh tanpa scrollbar.
 * ========================================================================== */

window.AbrizamUI = (function () {
  let garageCarIndex = 0;
  let lastOpenedFrom = 'menu'; // menu | pause
  let toastTimer = null;

  function formatTime(ms) {
    if (!ms || ms <= 0) return '--:--.--';
    const totalSec = ms / 1000;
    const min = Math.floor(totalSec / 60);
    const sec = Math.floor(totalSec % 60);
    const hun = Math.floor((ms % 1000) / 10);
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(hun).padStart(2, '0')}`;
  }

  function showToast(msg) {
    const el = document.getElementById('toast-box');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function hideAllModals() {
    document.querySelectorAll('.modal-overlay').forEach((m) => m.classList.add('hidden'));
  }

  function showModal(id) {
    hideAllModals();
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
  }

  function setHudVisible(visible) {
    document.getElementById('race-hud').classList.toggle('hidden', !visible);
    const tc = document.getElementById('touch-controls');
    tc.dataset.hiddenRace = visible ? '' : '1';
    tc.classList.toggle('active', visible || window.AbrizamControls.isEditMode());
  }

  function setReplayVisible(visible) {
    document.getElementById('replay-hud').classList.toggle('hidden', !visible);
  }

  function refreshCoins() {
    const c = window.AbrizamStorage.get().coins.toLocaleString('id-ID');
    document.querySelectorAll('.js-coins').forEach((el) => { el.textContent = c; });
  }

  function refreshCameraChip() {
    const mode = window.AbrizamStorage.get().camera.mode;
    const lbl = window.AbrizamCamera.MODE_LABELS[mode] || 'Belakang';
    const badge = document.getElementById('hud-cam-badge');
    if (badge) badge.textContent = lbl.split(' ')[0];
  }

  function refreshProfileUI() {
    const name = window.AbrizamStorage.get().playerName || 'Pembalap';
    const el = document.getElementById('menu-profile-name');
    if (el) el.textContent = name;
  }

  // --- WAJIB BUAT PROFIL PEMBALAP SAAT MASUK GAME ---
  function openProfileModal(isMandatory) {
    const save = window.AbrizamStorage.get();
    const input = document.getElementById('profile-name-input');
    const closeBtn = document.getElementById('btn-profile-cancel');
    if (input) input.value = save.playerName || '';
    if (closeBtn) closeBtn.classList.toggle('hidden', !!isMandatory);
    showModal('modal-profile');
    setTimeout(() => { if (input) input.focus(); }, 120);
  }

  // --- MENU UTAMA ---
  function openMainMenu() {
    refreshCoins();
    refreshProfileUI();
    setHudVisible(false);
    setReplayVisible(false);
    window.AbrizamControls.setEditMode(false);
    showModal('modal-menu');
    window.AbrizamEngine.returnToMenu();
  }

  // --- GARASI, BELI MOBIL & UPGRADE ---
  function openGarage() {
    const save = window.AbrizamStorage.get();
    const idx = window.ABRIZAM_DATA.CARS.findIndex((c) => c.id === save.activeCarId);
    garageCarIndex = idx >= 0 ? idx : 0;
    setHudVisible(false);
    showModal('modal-garage');
    renderGarage();
    const car = window.ABRIZAM_DATA.CARS[garageCarIndex];
    window.AbrizamEngine.openGarage(car.id, save.carColors[car.id] || car.defaultColor);
  }

  function renderGarage() {
    refreshCoins();
    const save = window.AbrizamStorage.get();
    const car = window.ABRIZAM_DATA.CARS[garageCarIndex];
    const owned = true; // Semua mobil gratis dipilih sebelum mulai & di garasi
    const active = save.activeCarId === car.id;
    const colorHex = save.carColors[car.id] || car.defaultColor;
    const up = window.AbrizamStorage.ensureCarUpgrades(car.id);
    const stats = window.ABRIZAM_DATA.computeCarStats(car.id, up);

    document.getElementById('garage-car-name').textContent = car.name;
    document.getElementById('garage-car-tagline').textContent = car.tagline;
    document.getElementById('garage-topspeed').textContent = `${stats.displaySpeedKmh} KM/J`;

    window.AbrizamEngine.setGarageCar(car.id, colorHex);

    // Swatch warna
    const swWrap = document.getElementById('garage-colors');
    swWrap.innerHTML = '';
    window.ABRIZAM_DATA.PAINT_COLORS.forEach((hex) => {
      const b = document.createElement('button');
      b.className = 'color-swatch' + (colorHex === hex ? ' selected' : '');
      b.style.background = hex;
      b.setAttribute('aria-label', `Warna ${hex}`);
      b.onclick = () => {
        window.AbrizamAudio.playClick();
        save.carColors[car.id] = hex;
        window.AbrizamStorage.save();
        renderGarage();
      };
      swWrap.appendChild(b);
    });

    // Tombol utama Beli / Pilih / Aktif
    const actionBtn = document.getElementById('btn-garage-action');
    if (active) {
      actionBtn.textContent = '✓ Mobil Aktif';
      actionBtn.className = 'btn btn-success';
      actionBtn.disabled = true;
    } else if (owned) {
      actionBtn.textContent = 'Pilih Mobil Ini';
      actionBtn.className = 'btn btn-primary';
      actionBtn.disabled = false;
      actionBtn.onclick = () => {
        window.AbrizamAudio.playClick();
        save.activeCarId = car.id;
        window.AbrizamStorage.save();
        showToast(`${car.name} siap dipakai!`);
        renderGarage();
      };
    } else {
      actionBtn.textContent = `Beli (${car.price.toLocaleString('id-ID')} Koin)`;
      actionBtn.className = 'btn btn-amber';
      actionBtn.disabled = false;
      actionBtn.onclick = () => {
        window.AbrizamAudio.playClick();
        if (save.coins < car.price) {
          showToast('Koin belum cukup! Menangkan balapan untuk dapat koin.');
          return;
        }
        save.coins -= car.price;
        save.ownedCars.push(car.id);
        save.activeCarId = car.id;
        window.AbrizamStorage.save();
        window.AbrizamAudio.playWin();
        showToast(`Berhasil membeli ${car.name}!`);
        renderGarage();
      };
    }

    // Bar statistik & tombol upgrade bertingkat
    const upWrap = document.getElementById('garage-upgrades');
    upWrap.innerHTML = '';
    window.ABRIZAM_DATA.UPGRADE_META.forEach((meta) => {
      const lv = up[meta.key] || 0;
      const isMax = lv >= meta.maxLevel;
      const cost = isMax ? 0 : meta.costs[lv];
      const barPct = stats.bars[meta.key] || 40;

      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-title">${meta.label} <span>Lv.${lv}/${meta.maxLevel}</span></div>
          <div class="stat-bar"><div class="stat-fill" style="width:${barPct}%; background:${meta.color}"></div></div>
        </div>
        <button class="btn btn-sm ${isMax ? 'btn-muted' : 'btn-outline'}" ${!owned || isMax ? 'disabled' : ''}>
          ${isMax ? 'MAKS' : `${cost.toLocaleString('id-ID')} 🪙`}
        </button>
      `;
      const btn = row.querySelector('button');
      if (owned && !isMax) {
        btn.onclick = () => {
          window.AbrizamAudio.playClick();
          if (save.coins < cost) {
            showToast('Koin tidak cukup untuk upgrade ini.');
            return;
          }
          save.coins -= cost;
          up[meta.key] = lv + 1;
          window.AbrizamStorage.save();
          showToast(`${meta.shortLabel} naik ke Level ${lv + 1}!`);
          renderGarage();
        };
      }
      upWrap.appendChild(row);
    });
  }

  // --- PILIH MAP & JUMLAH LAP ---
  function openMapSelect() {
    showModal('modal-maps');
    renderMapSelect();
  }

  function renderMapSelect() {
    const save = window.AbrizamStorage.get();
    const prefs = save.racePrefs;
    const grid = document.getElementById('map-grid');
    grid.innerHTML = '';

    window.ABRIZAM_DATA.MAPS.forEach((m) => {
      const card = document.createElement('button');
      card.className = 'map-card' + (prefs.mapId === m.id ? ' selected' : '');
      card.innerHTML = `
        <div class="map-card-title">${m.name}</div>
        <div class="map-card-sub">${m.subtitle}</div>
        <div class="map-card-grip">${m.surfaceLabel}</div>
      `;
      card.onclick = () => {
        window.AbrizamAudio.playClick();
        prefs.mapId = m.id;
        window.AbrizamStorage.save();
        renderMapSelect();
      };
      grid.appendChild(card);
    });

    // Selector Jumlah Lap (1, 2, 3, 5, 7, 10)
    const lapWrap = document.getElementById('lap-chips');
    lapWrap.innerHTML = '';
    window.ABRIZAM_DATA.LAP_OPTIONS.forEach((n) => {
      const chip = document.createElement('button');
      chip.className = 'chip' + (prefs.totalLaps === n ? ' selected' : '');
      chip.textContent = `${n} Lap`;
      chip.onclick = () => {
        window.AbrizamAudio.playClick();
        prefs.totalLaps = n;
        window.AbrizamStorage.save();
        renderMapSelect();
      };
      lapWrap.appendChild(chip);
    });

    // Selector Mobil Gratis sebelum mulai balapan
    const carWrap = document.getElementById('pre-car-chips');
    if (carWrap) {
      carWrap.innerHTML = '';
      window.ABRIZAM_DATA.CARS.forEach((c) => {
        const chip = document.createElement('button');
        chip.className = 'chip' + (save.activeCarId === c.id ? ' selected' : '');
        chip.textContent = c.name;
        chip.onclick = () => {
          window.AbrizamAudio.playClick();
          save.activeCarId = c.id;
          if (!save.ownedCars.includes(c.id)) save.ownedCars.push(c.id);
          window.AbrizamStorage.save();
          renderMapSelect();
        };
        carWrap.appendChild(chip);
      });
    }

    // Jumlah Bot (1..8, default 8)
    document.getElementById('sel-bot-count').value = String(prefs.botCount);
    document.getElementById('sel-bot-diff').value = prefs.botDifficulty;

    // Tampilkan rekor per map + jumlah lap
    const rec = window.AbrizamStorage.getRecord(prefs.mapId, prefs.totalLaps);
    document.getElementById('map-best-lap').textContent = rec && rec.bestLapMs ? formatTime(rec.bestLapMs) : '--:--.--';
    document.getElementById('map-best-total').textContent = rec && rec.bestTotalMs ? formatTime(rec.bestTotalMs) : '--:--.--';
  }

  // --- MABAR WI-FI (LAN) ---
  function openMultiplayer() {
    showModal('modal-lan');
    const save = window.AbrizamStorage.get();
    document.getElementById('lan-name').value = save.playerName || 'Pembalap';

    const lapSel = document.getElementById('lan-laps');
    lapSel.innerHTML = '';
    window.ABRIZAM_DATA.LAP_OPTIONS.forEach((n) => {
      const o = document.createElement('option');
      o.value = String(n);
      o.textContent = `${n} Lap`;
      if (n === save.racePrefs.totalLaps) o.selected = true;
      lapSel.appendChild(o);
    });

    const mapSel = document.getElementById('lan-map');
    mapSel.innerHTML = '';
    window.ABRIZAM_DATA.MAPS.forEach((m) => {
      const o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.name;
      if (m.id === save.racePrefs.mapId) o.selected = true;
      mapSel.appendChild(o);
    });

    window.AbrizamMultiplayer.setCallbacks({
      onStatus: (text, isOk, isConnected) => {
        const el = document.getElementById('lan-status');
        el.textContent = text;
        el.className = 'lan-status ' + (isConnected ? 'ok' : (isOk ? 'info' : 'warn'));
        document.getElementById('btn-lan-start').disabled = !(isConnected && window.AbrizamMultiplayer.isHost());
      },
      onStartRace: (msg) => {
        hideAllModals();
        setHudVisible(true);
        refreshCameraChip();
        window.AbrizamEngine.startRace({
          mapId: msg.mapId,
          totalLaps: msg.totalLaps,
          botCount: msg.botCount || 2,
          botDifficulty: msg.botDifficulty || 'menengah',
          multiplayer: true,
          isHost: false,
          peerPlayer: msg.hostPlayer,
        });
      },
    });
  }

  // --- PENGATURAN AUDIO ---
  function openAudio(from) {
    lastOpenedFrom = from || 'menu';
    const a = window.AbrizamStorage.get().audio;
    document.getElementById('slider-music-vol').value = Math.round(a.musicVolume * 100);
    document.getElementById('lbl-music-vol').textContent = `${Math.round(a.musicVolume * 100)}%`;
    document.getElementById('slider-sfx-vol').value = Math.round(a.sfxVolume * 100);
    document.getElementById('lbl-sfx-vol').textContent = `${Math.round(a.sfxVolume * 100)}%`;
    document.getElementById('btn-audio-mute').textContent = a.muted ? '🔇 Suara Dibisukan' : '🔊 Suara Aktif';
    showModal('modal-audio');
  }

  // --- PENGATURAN KAMERA ---
  function openCamera(from) {
    lastOpenedFrom = from || 'menu';
    const c = window.AbrizamStorage.get().camera;
    document.getElementById('sel-cam-mode').value = c.mode;
    document.getElementById('sel-cam-dist').value = c.distance;
    document.getElementById('slider-cam-smooth').value = Math.round(c.smoothness * 100);
    document.getElementById('lbl-cam-smooth').textContent = `${Math.round(c.smoothness * 100)}%`;
    document.getElementById('slider-cam-shake').value = Math.round(c.shake * 100);
    document.getElementById('lbl-cam-shake').textContent = `${Math.round(c.shake * 100)}%`;
    document.getElementById('slider-cam-fov').value = c.fov;
    document.getElementById('lbl-cam-fov').textContent = `${c.fov}°`;
    showModal('modal-camera');
  }

  // --- PENGATURAN KONTROL / SKALA JOYSTICK ---
  function openControls(from) {
    lastOpenedFrom = from || 'menu';
    const c = window.AbrizamStorage.get().controls;
    document.getElementById('slider-joy-scale').value = Math.round(c.joystickScale * 100);
    document.getElementById('lbl-joy-scale').textContent = `${c.joystickScale.toFixed(1)}x`;
    document.getElementById('slider-btn-scale').value = Math.round(c.buttonScale * 100);
    document.getElementById('lbl-btn-scale').textContent = `${c.buttonScale.toFixed(1)}x`;
    document.getElementById('slider-ctrl-opacity').value = Math.round(c.opacity * 100);
    document.getElementById('lbl-ctrl-opacity').textContent = `${Math.round(c.opacity * 100)}%`;
    document.getElementById('slider-ctrl-deadzone').value = Math.round(c.deadzone * 100);
    document.getElementById('lbl-ctrl-deadzone').textContent = `${Math.round(c.deadzone * 100)}%`;
    document.getElementById('slider-ctrl-sens').value = Math.round(c.sensitivity * 100);
    document.getElementById('lbl-ctrl-sens').textContent = `${c.sensitivity.toFixed(1)}x`;
    document.getElementById('sel-ctrl-layout').value = c.layout;
    document.getElementById('sel-ctrl-steer').value = c.steerMode;
    showModal('modal-controls');
  }

  function closeSubModal() {
    if (lastOpenedFrom === 'pause') {
      showModal('modal-pause');
    } else {
      showModal('modal-menu');
    }
  }

  function launchSingleRace() {
    const save = window.AbrizamStorage.get();
    hideAllModals();
    setHudVisible(true);
    setReplayVisible(false);
    refreshCameraChip();
    window.AbrizamEngine.startRace({
      mapId: save.racePrefs.mapId,
      totalLaps: save.racePrefs.totalLaps,
      botCount: save.racePrefs.botCount,
      botDifficulty: save.racePrefs.botDifficulty,
      multiplayer: false,
    });
  }

  function bindEvents() {
    // Unlock Web Audio pada sentuhan pertama
    document.addEventListener('pointerdown', () => window.AbrizamAudio.unlock(), { once: true });

    // Profil Pembalap (wajib diisi saat masuk game)
    document.getElementById('btn-profile-save').onclick = () => {
      const inp = document.getElementById('profile-name-input');
      const raw = (inp.value || '').trim().slice(0, 16);
      if (raw.length < 2) {
        showToast('Nama profil minimal 2 karakter!');
        inp.focus();
        return;
      }
      window.AbrizamAudio.playClick();
      const save = window.AbrizamStorage.get();
      save.playerName = raw;
      save.profileCreated = true;
      window.AbrizamStorage.save();
      refreshProfileUI();
      showToast(`Selamat datang, ${raw}!`);
      showModal('modal-menu');
    };
    document.getElementById('btn-profile-cancel').onclick = () => {
      window.AbrizamAudio.playClick();
      showModal('modal-menu');
    };
    document.getElementById('btn-menu-edit-profile').onclick = () => {
      window.AbrizamAudio.playClick();
      openProfileModal(false);
    };

    // Menu Utama (mode kamera dipindah menjadi ikon langsung di dalam balapan)
    document.getElementById('btn-menu-play').onclick = () => { window.AbrizamAudio.playClick(); openMapSelect(); };
    document.getElementById('btn-menu-garage').onclick = () => { window.AbrizamAudio.playClick(); openGarage(); };
    document.getElementById('btn-menu-lan').onclick = () => { window.AbrizamAudio.playClick(); openMultiplayer(); };
    document.getElementById('btn-menu-audio').onclick = () => { window.AbrizamAudio.playClick(); openAudio('menu'); };
    document.getElementById('btn-menu-controls').onclick = () => { window.AbrizamAudio.playClick(); openControls('menu'); };

    // Garasi
    document.getElementById('btn-garage-back').onclick = () => { window.AbrizamAudio.playClick(); openMainMenu(); };
    document.getElementById('btn-garage-prev').onclick = () => {
      window.AbrizamAudio.playClick();
      garageCarIndex = (garageCarIndex - 1 + window.ABRIZAM_DATA.CARS.length) % window.ABRIZAM_DATA.CARS.length;
      renderGarage();
    };
    document.getElementById('btn-garage-next').onclick = () => {
      window.AbrizamAudio.playClick();
      garageCarIndex = (garageCarIndex + 1) % window.ABRIZAM_DATA.CARS.length;
      renderGarage();
    };

    // Pilih Map & Lap
    document.getElementById('btn-maps-back').onclick = () => { window.AbrizamAudio.playClick(); openMainMenu(); };
    document.getElementById('sel-bot-count').onchange = (e) => {
      window.AbrizamStorage.get().racePrefs.botCount = Number(e.target.value);
      window.AbrizamStorage.save();
    };
    document.getElementById('sel-bot-diff').onchange = (e) => {
      window.AbrizamStorage.get().racePrefs.botDifficulty = e.target.value;
      window.AbrizamStorage.save();
    };
    document.getElementById('btn-maps-start').onclick = () => {
      window.AbrizamAudio.playClick();
      launchSingleRace();
    };

    // Mabar Wi-Fi LAN
    document.getElementById('btn-lan-back').onclick = () => { window.AbrizamAudio.playClick(); openMainMenu(); };
    document.getElementById('lan-name').onchange = (e) => {
      window.AbrizamStorage.get().playerName = (e.target.value || 'Pembalap').trim().slice(0, 18);
      window.AbrizamStorage.save();
    };
    document.getElementById('btn-lan-host').onclick = async () => {
      window.AbrizamAudio.playClick();
      const mapId = document.getElementById('lan-map').value;
      const laps = Number(document.getElementById('lan-laps').value);
      document.getElementById('lan-code-out').value = 'Membuat kode room...';
      const code = await window.AbrizamMultiplayer.createWebRTCHost(mapId, laps);
      document.getElementById('lan-code-out').value = code;
    };
    document.getElementById('btn-lan-join').onclick = async () => {
      window.AbrizamAudio.playClick();
      const input = document.getElementById('lan-code-in').value;
      if (!input.trim()) { showToast('Tempel kode Offer dari Host terlebih dahulu.'); return; }
      const answer = await window.AbrizamMultiplayer.joinWebRTCOffer(input);
      if (answer) document.getElementById('lan-code-out').value = answer;
    };
    document.getElementById('btn-lan-accept').onclick = () => {
      window.AbrizamAudio.playClick();
      const ans = document.getElementById('lan-code-in').value;
      window.AbrizamMultiplayer.acceptWebRTCAnswer(ans);
    };
    document.getElementById('btn-lan-copy').onclick = () => {
      const text = document.getElementById('lan-code-out').value;
      if (!text) return;
      if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
      showToast('Kode room disalin!');
    };
    document.getElementById('btn-lan-ws').onclick = () => {
      window.AbrizamAudio.playClick();
      const url = document.getElementById('lan-ws-url').value;
      const room = document.getElementById('lan-ws-room').value;
      window.AbrizamMultiplayer.connectWebSocket(url, room, true);
    };
    document.getElementById('btn-lan-start').onclick = () => {
      window.AbrizamAudio.playClick();
      const mapId = document.getElementById('lan-map').value;
      const totalLaps = Number(document.getElementById('lan-laps').value);
      const msg = window.AbrizamMultiplayer.sendStartRace(mapId, totalLaps, 2, 'menengah');
      hideAllModals();
      setHudVisible(true);
      refreshCameraChip();
      window.AbrizamEngine.startRace({
        mapId: msg.mapId,
        totalLaps: msg.totalLaps,
        botCount: msg.botCount,
        botDifficulty: msg.botDifficulty,
        multiplayer: true,
        isHost: true,
        peerPlayer: msg.peerPlayer,
      });
    };

    // Audio
    document.getElementById('slider-music-vol').oninput = (e) => {
      const v = Number(e.target.value) / 100;
      document.getElementById('lbl-music-vol').textContent = `${e.target.value}%`;
      window.AbrizamAudio.setMusicVolume(v);
    };
    document.getElementById('slider-sfx-vol').oninput = (e) => {
      const v = Number(e.target.value) / 100;
      document.getElementById('lbl-sfx-vol').textContent = `${e.target.value}%`;
      window.AbrizamAudio.setSfxVolume(v);
    };
    document.getElementById('btn-audio-mute').onclick = () => {
      const muted = window.AbrizamAudio.toggleMute();
      document.getElementById('btn-audio-mute').textContent = muted ? '🔇 Suara Dibisukan' : '🔊 Suara Aktif';
    };
    document.getElementById('btn-audio-close').onclick = () => { window.AbrizamAudio.playClick(); closeSubModal(); };

    // Kamera
    document.getElementById('sel-cam-mode').onchange = (e) => {
      window.AbrizamStorage.get().camera.mode = e.target.value;
      window.AbrizamStorage.save();
      refreshCameraChip();
    };
    document.getElementById('sel-cam-dist').onchange = (e) => {
      window.AbrizamStorage.get().camera.distance = e.target.value;
      window.AbrizamStorage.save();
    };
    document.getElementById('slider-cam-smooth').oninput = (e) => {
      window.AbrizamStorage.get().camera.smoothness = Number(e.target.value) / 100;
      document.getElementById('lbl-cam-smooth').textContent = `${e.target.value}%`;
      window.AbrizamStorage.save();
    };
    document.getElementById('slider-cam-shake').oninput = (e) => {
      window.AbrizamStorage.get().camera.shake = Number(e.target.value) / 100;
      document.getElementById('lbl-cam-shake').textContent = `${e.target.value}%`;
      window.AbrizamStorage.save();
    };
    document.getElementById('slider-cam-fov').oninput = (e) => {
      window.AbrizamStorage.get().camera.fov = Number(e.target.value);
      document.getElementById('lbl-cam-fov').textContent = `${e.target.value}°`;
      window.AbrizamStorage.save();
    };
    document.getElementById('btn-cam-close').onclick = () => { window.AbrizamAudio.playClick(); closeSubModal(); };

    // Kontrol Sentuh & Skala Joystick
    document.getElementById('slider-joy-scale').oninput = (e) => {
      const val = Number(e.target.value) / 100;
      window.AbrizamStorage.get().controls.joystickScale = val;
      document.getElementById('lbl-joy-scale').textContent = `${val.toFixed(1)}x`;
      window.AbrizamStorage.save();
      window.AbrizamControls.applyLayout();
    };
    document.getElementById('slider-btn-scale').oninput = (e) => {
      const val = Number(e.target.value) / 100;
      window.AbrizamStorage.get().controls.buttonScale = val;
      document.getElementById('lbl-btn-scale').textContent = `${val.toFixed(1)}x`;
      window.AbrizamStorage.save();
      window.AbrizamControls.applyLayout();
    };
    document.getElementById('slider-ctrl-opacity').oninput = (e) => {
      window.AbrizamStorage.get().controls.opacity = Number(e.target.value) / 100;
      document.getElementById('lbl-ctrl-opacity').textContent = `${e.target.value}%`;
      window.AbrizamStorage.save();
      window.AbrizamControls.applyLayout();
    };
    document.getElementById('slider-ctrl-deadzone').oninput = (e) => {
      window.AbrizamStorage.get().controls.deadzone = Number(e.target.value) / 100;
      document.getElementById('lbl-ctrl-deadzone').textContent = `${e.target.value}%`;
      window.AbrizamStorage.save();
    };
    document.getElementById('slider-ctrl-sens').oninput = (e) => {
      const val = Number(e.target.value) / 100;
      window.AbrizamStorage.get().controls.sensitivity = val;
      document.getElementById('lbl-ctrl-sens').textContent = `${val.toFixed(1)}x`;
      window.AbrizamStorage.save();
    };
    document.getElementById('sel-ctrl-layout').onchange = (e) => {
      window.AbrizamStorage.get().controls.layout = e.target.value;
      window.AbrizamStorage.save();
      window.AbrizamControls.applyLayout();
    };
    document.getElementById('sel-ctrl-steer').onchange = (e) => {
      window.AbrizamStorage.get().controls.steerMode = e.target.value;
      window.AbrizamStorage.save();
      window.AbrizamControls.applyLayout();
    };
    document.getElementById('btn-ctrl-edit-layout').onclick = () => {
      window.AbrizamAudio.playClick();
      hideAllModals();
      window.AbrizamControls.setEditMode(true);
      showToast('Geser joystick atau tombol sesuai kenyamanan, lalu tekan Simpan.');
    };
    document.getElementById('btn-ctrl-gyro-cal').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamControls.calibrateGyro();
      showToast('Posisi giroskop dikalibrasi sebagai tengah!');
    };
    document.getElementById('btn-ctrl-reset-pos').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamStorage.resetCustomPositions();
      window.AbrizamControls.applyLayout();
      showToast('Posisi & tata letak tombol dikembalikan ke default.');
    };
    document.getElementById('btn-ctrl-close').onclick = () => { window.AbrizamAudio.playClick(); closeSubModal(); };

    // Banner selesai mode Drag Posisi
    document.getElementById('btn-layout-save').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamStorage.save();
      window.AbrizamControls.setEditMode(false);
      showToast('Tata letak tombol berhasil disimpan!');
      openControls(lastOpenedFrom);
    };
    document.getElementById('btn-layout-reset').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamStorage.resetCustomPositions();
      window.AbrizamControls.applyLayout();
      showToast('Posisi direset ke awal.');
    };

    // Tombol cepat di HUD
    document.getElementById('btn-hud-cam').onclick = () => {
      window.AbrizamAudio.playClick();
      const m = window.AbrizamCamera.cycleMode();
      refreshCameraChip();
      showToast(`Kamera: ${window.AbrizamCamera.MODE_LABELS[m]}`);
    };
    document.getElementById('btn-hud-pause').onclick = () => {
      window.AbrizamAudio.playClick();
      togglePause();
    };

    // Popup Jeda
    document.getElementById('btn-pause-resume').onclick = () => {
      window.AbrizamAudio.playClick();
      hideAllModals();
      window.AbrizamEngine.setPaused(false);
    };
    document.getElementById('btn-pause-restart').onclick = () => {
      window.AbrizamAudio.playClick();
      hideAllModals();
      window.AbrizamEngine.restartCurrentRace();
    };
    document.getElementById('btn-pause-controls').onclick = () => { window.AbrizamAudio.playClick(); openControls('pause'); };
    document.getElementById('btn-pause-audio').onclick = () => { window.AbrizamAudio.playClick(); openAudio('pause'); };
    document.getElementById('btn-pause-menu').onclick = () => { window.AbrizamAudio.playClick(); openMainMenu(); };

    // Hasil Balapan
    document.getElementById('btn-res-replay').onclick = () => {
      window.AbrizamAudio.playClick();
      if (window.AbrizamEngine.startReplay()) {
        hideAllModals();
        setHudVisible(false);
        setReplayVisible(true);
      }
    };
    document.getElementById('btn-res-restart').onclick = () => {
      window.AbrizamAudio.playClick();
      hideAllModals();
      setHudVisible(true);
      window.AbrizamEngine.restartCurrentRace();
    };
    document.getElementById('btn-res-menu').onclick = () => { window.AbrizamAudio.playClick(); openMainMenu(); };

    // Pemutar Replay
    document.getElementById('btn-rp-play').onclick = () => {
      window.AbrizamAudio.playClick();
      const playing = window.AbrizamReplay.togglePlay();
      document.getElementById('btn-rp-play').textContent = playing ? '⏸ Jeda' : '▶ Putar';
    };
    document.querySelectorAll('[data-rp-speed]').forEach((btn) => {
      btn.onclick = () => {
        window.AbrizamAudio.playClick();
        const sp = Number(btn.dataset.rpSpeed);
        window.AbrizamReplay.setSpeed(sp);
        document.querySelectorAll('[data-rp-speed]').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
      };
    });
    document.getElementById('rp-seek').oninput = (e) => {
      window.AbrizamReplay.seekNorm(Number(e.target.value) / 1000);
    };
    document.getElementById('btn-rp-focus').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamReplay.nextFocus();
    };
    document.getElementById('btn-rp-cam').onclick = () => {
      window.AbrizamAudio.playClick();
      const mode = window.AbrizamReplay.cycleCamera();
      document.getElementById('btn-rp-cam').textContent = `📷 ${window.AbrizamCamera.REPLAY_LABELS[mode]}`;
    };
    document.getElementById('btn-rp-exit').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamReplay.closePlayer();
      setReplayVisible(false);
      showModal('modal-finish');
    };
  }

  function togglePause() {
    const m = window.AbrizamEngine.getMode();
    if (m === 'racing' || m === 'countdown') {
      window.AbrizamEngine.setPaused(true);
      showModal('modal-pause');
    } else if (m === 'paused') {
      hideAllModals();
      window.AbrizamEngine.setPaused(false);
    }
  }

  function onRaceUpdate(data) {
    document.getElementById('hud-pos').textContent = `${data.position}/${data.totalRacers}`;
    document.getElementById('hud-lap').textContent = `${data.lap}/${data.totalLaps}`;
    document.getElementById('hud-time').textContent = formatTime(data.raceTimeMs);
    document.getElementById('hud-speed').textContent = String(data.speedKmh);
    document.getElementById('hud-nitro-fill').style.width = `${data.nitroPct}%`;
    document.getElementById('hud-wrong-way').classList.toggle('hidden', !data.wrongWay);
  }

  function onRaceFinish(result) {
    setHudVisible(false);
    refreshCoins();
    document.getElementById('res-title').textContent =
      result.position === 1 ? '🏆 JUARA 1!' : `Finis Posisi #${result.position}`;
    document.getElementById('res-subtitle').textContent =
      `${result.mapName} • ${result.totalLaps} Lap`;
    document.getElementById('res-time').textContent = formatTime(result.totalTimeMs);
    document.getElementById('res-best-lap').textContent = formatTime(result.bestLapMs);
    document.getElementById('res-coins').textContent = `+${result.coinReward.toLocaleString('id-ID')} Koin`;

    const badge = document.getElementById('res-record-badge');
    if (result.newBestLap || result.newBestTotal) {
      badge.classList.remove('hidden');
      badge.textContent = result.newBestTotal ? 'REKOR TOTAL WAKTU BARU!' : 'REKOR LAP TERCEPAT BARU!';
    } else {
      badge.classList.add('hidden');
    }

    const tbody = document.getElementById('res-standings');
    tbody.innerHTML = '';
    result.standings.forEach((row) => {
      const tr = document.createElement('tr');
      if (row.isPlayer) tr.className = 'me';
      tr.innerHTML = `
        <td>#${row.position}</td>
        <td><span class="dot" style="background:${row.color}"></span> ${row.name}</td>
        <td>${row.carName}</td>
        <td>${row.finished ? formatTime(row.timeMs) : `Lap ${row.lap}`}</td>
      `;
      tbody.appendChild(tr);
    });

    showModal('modal-finish');
  }

  function onReplayUpdate(rp) {
    document.getElementById('btn-rp-play').textContent = rp.playing ? '⏸ Jeda' : '▶ Putar';
    document.getElementById('rp-seek').value = Math.round(rp.norm * 1000);
    document.getElementById('rp-time').textContent = `${formatTime(rp.elapsedMs)} / ${formatTime(rp.durationMs)}`;
    document.getElementById('rp-focus-info').textContent = `${rp.focusName} • ${rp.focusSpeedKmh} KM/J • Lap ${rp.focusLap}`;
    document.getElementById('btn-rp-cam').textContent = `📷 ${window.AbrizamCamera.REPLAY_LABELS[rp.cameraMode]}`;
  }

  function onCountdown(text) {
    const el = document.getElementById('countdown-overlay');
    if (!text) {
      el.classList.add('hidden');
      return;
    }
    el.textContent = text;
    el.classList.remove('hidden');
  }

  // Handler tombol Back Android agar menutup popup / menjeda game
  function handleBackPressed() {
    if (window.AbrizamControls.isEditMode()) {
      window.AbrizamControls.setEditMode(false);
      openControls(lastOpenedFrom);
      return true;
    }
    const mode = window.AbrizamEngine.getMode();
    if (mode === 'racing' || mode === 'countdown') {
      togglePause();
      return true;
    }
    if (mode === 'paused') {
      const openSub = !document.getElementById('modal-pause').classList.contains('hidden');
      if (openSub) {
        hideAllModals();
        window.AbrizamEngine.setPaused(false);
      } else {
        showModal('modal-pause');
      }
      return true;
    }
    if (mode === 'replay') {
      window.AbrizamReplay.closePlayer();
      setReplayVisible(false);
      showModal('modal-finish');
      return true;
    }
    if (document.getElementById('modal-menu').classList.contains('hidden')) {
      openMainMenu();
      return true;
    }
    return false;
  }

  return {
    init() {
      bindEvents();
      refreshCoins();
      refreshProfileUI();
      refreshCameraChip();
      const save = window.AbrizamStorage.get();
      if (!save.profileCreated || !(save.playerName || '').trim()) {
        openProfileModal(true);
      }
    },
    showToast,
    onRaceUpdate,
    onRaceFinish,
    onReplayUpdate,
    onCountdown,
    togglePause,
    refreshCameraChip,
    handleBackPressed,
  };
})();
