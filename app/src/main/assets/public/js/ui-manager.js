/* ============================================================================
 * MANAJER UI POPUP & OVERLAY — ABRIZAM RACING (100% BAHASA INDONESIA)
 * ============================================================================
 * Seluruh menu ditampilkan sebagai popup/modal modern di atas kanvas 3D hidup
 * dalam satu halaman 100vw x 100vh tanpa scrollbar.
 * ========================================================================== */

window.AbrizamUI = (function () {
  let garageCarIndex = 0;
  let lastOpenedFrom = 'menu'; // menu | option | pause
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

  function openOption() {
    refreshProfileUI();
    showModal('modal-option');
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
    if (!Array.isArray(save.ownedCars)) save.ownedCars = ['hatchback'];
    const cars = window.ABRIZAM_DATA.CARS;
    const car = cars[garageCarIndex] || cars[0];
    const owned = save.ownedCars.includes(car.id) || car.price === 0;
    const active = owned && save.activeCarId === car.id;
    const colorHex = save.carColors[car.id] || car.defaultColor;
    const up = window.AbrizamStorage.ensureCarUpgrades(car.id);
    const stats = window.ABRIZAM_DATA.computeCarStats(car.id, up);

    // Daftar mobil vertikal di sisi kiri (atas ke bawah)
    const listWrap = document.getElementById('garage-car-list');
    listWrap.innerHTML = '';
    cars.forEach((item, idx) => {
      const itemOwned = save.ownedCars.includes(item.id) || item.price === 0;
      const itemActive = itemOwned && save.activeCarId === item.id;
      const btn = document.createElement('button');
      btn.className = 'garage-car-item'
        + (idx === garageCarIndex ? ' selected' : '')
        + (!itemOwned ? ' locked' : '');
      const statusText = itemActive
        ? '✓ Aktif'
        : (itemOwned ? 'Dimiliki' : `🔒 ${item.price.toLocaleString('id-ID')}`);
      const statusCls = itemActive ? 'active' : (!itemOwned ? 'locked' : '');
      btn.innerHTML = `
        <span class="garage-item-name">${item.name}</span>
        <span class="garage-item-status ${statusCls}">${statusText}</span>
      `;
      btn.onclick = () => {
        window.AbrizamAudio.playClick();
        garageCarIndex = idx;
        renderGarage();
      };
      listWrap.appendChild(btn);
    });

    document.getElementById('garage-car-name').textContent = car.name;
    document.getElementById('garage-car-tagline').textContent = owned ? car.tagline : `Terkunci • Beli untuk membuka`;
    document.getElementById('garage-topspeed').textContent = `${stats.displaySpeedKmh} KM/J`;

    window.AbrizamEngine.setGarageCar(car.id, colorHex);

    // Swatch warna di bagian atas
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
      actionBtn.className = 'btn btn-sm btn-success';
      actionBtn.disabled = true;
      actionBtn.onclick = null;
    } else if (owned) {
      actionBtn.textContent = 'Pilih Mobil';
      actionBtn.className = 'btn btn-sm btn-primary';
      actionBtn.disabled = false;
      actionBtn.onclick = () => {
        window.AbrizamAudio.playClick();
        save.activeCarId = car.id;
        window.AbrizamStorage.save();
        showToast(`${car.name} siap dipakai!`);
        renderGarage();
      };
    } else {
      actionBtn.textContent = `🔓 Beli (${car.price.toLocaleString('id-ID')})`;
      actionBtn.className = 'btn btn-sm btn-amber';
      actionBtn.disabled = false;
      actionBtn.onclick = () => {
        window.AbrizamAudio.playClick();
        if (save.coins < car.price) {
          showToast('Koin belum cukup! Menangkan balapan untuk dapat koin.');
          return;
        }
        save.coins -= car.price;
        if (!save.ownedCars.includes(car.id)) save.ownedCars.push(car.id);
        save.activeCarId = car.id;
        window.AbrizamStorage.save();
        window.AbrizamAudio.playWin();
        showToast(`Berhasil membuka & memilih ${car.name}!`);
        renderGarage();
      };
    }

    // Bar upgrade sejajar horizontal di bagian bawah
    const upWrap = document.getElementById('garage-upgrades');
    upWrap.innerHTML = '';
    window.ABRIZAM_DATA.UPGRADE_META.forEach((meta) => {
      const lv = up[meta.key] || 0;
      const isMax = lv >= meta.maxLevel;
      const cost = isMax ? 0 : meta.costs[lv];
      const barPct = stats.bars[meta.key] || 40;

      const col = document.createElement('div');
      col.className = 'upgrade-col';
      col.innerHTML = `
        <div class="upgrade-title">${meta.shortLabel} <span>Lv.${lv}</span></div>
        <div class="stat-bar"><div class="stat-fill" style="width:${barPct}%; background:${meta.color}"></div></div>
        <button class="btn upgrade-btn ${!owned ? 'btn-muted' : (isMax ? 'btn-muted' : 'btn-outline')}" ${!owned || isMax ? 'disabled' : ''}>
          ${!owned ? '🔒' : (isMax ? 'MAKS' : `${cost.toLocaleString('id-ID')}`)}
        </button>
      `;
      const btn = col.querySelector('button');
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
      upWrap.appendChild(col);
    });
  }

  function buildTrackPreviewSvg(map) {
    const pts = map.points || [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    pts.forEach((p) => {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    });
    const w = 170;
    const h = 76;
    const pad = 12;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const ox = (w - spanX * scale) / 2 - minX * scale;
    const oz = (h - spanZ * scale) / 2 - minZ * scale;

    const coords = pts.map((p) => `${(p[0] * scale + ox).toFixed(1)},${(p[2] * scale + oz).toFixed(1)}`).join(' ');
    const sx = (pts[0][0] * scale + ox).toFixed(1);
    const sz = (pts[0][2] * scale + oz).toFixed(1);

    const bgHex = '#' + map.theme.groundColor.toString(16).padStart(6, '0');
    const skyHex = '#' + map.theme.skyBottom.toString(16).padStart(6, '0');
    const roadHex = '#' + map.theme.roadColor.toString(16).padStart(6, '0');
    const kerbHex = '#' + map.theme.kerbA.toString(16).padStart(6, '0');
    const lineHex = '#' + map.theme.lineColor.toString(16).padStart(6, '0');

    return `
      <svg class="map-preview-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="bg_${map.id}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${skyHex}" stop-opacity="0.65" />
            <stop offset="100%" stop-color="${bgHex}" stop-opacity="0.95" />
          </linearGradient>
        </defs>
        <rect width="${w}" height="${h}" fill="url(#bg_${map.id})" />
        <polygon points="${coords}" fill="none" stroke="${kerbHex}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" opacity="0.85" />
        <polygon points="${coords}" fill="none" stroke="${roadHex}" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round" />
        <polygon points="${coords}" fill="none" stroke="${lineHex}" stroke-width="1.2" stroke-dasharray="3 3" stroke-linejoin="round" opacity="0.85" />
        <circle cx="${sx}" cy="${sz}" r="3.5" fill="#facc15" stroke="#0f172a" stroke-width="1.2" />
      </svg>
    `;
  }

  // --- START GAME: PILIH SIRKUIT SEJAJAR GESER SAMPING ---
  function openMapSelect() {
    showModal('modal-maps');
    renderMapSelect();
  }

  function renderMapSelect() {
    const save = window.AbrizamStorage.get();
    const prefs = save.racePrefs;
    const completed = Array.isArray(save.completedMaps) ? save.completedMaps : [];
    const activeCar = window.ABRIZAM_DATA.getCar(save.activeCarId);

    if (!window.ABRIZAM_DATA.isMapUnlocked(prefs.mapId, completed)) {
      prefs.mapId = 'sirkuit';
      window.AbrizamStorage.save();
    }

    const carLabel = document.getElementById('maps-active-car');
    if (carLabel) carLabel.textContent = `Mobil aktif: ${activeCar.name}`;

    const requiredIds = window.ABRIZAM_DATA.MAPS.filter((x) => !x.lockedUntilAllDone).map((x) => x.id);
    const doneCount = requiredIds.filter((id) => completed.includes(id)).length;

    const carousel = document.getElementById('map-carousel');
    carousel.innerHTML = '';

    window.ABRIZAM_DATA.MAPS.forEach((m) => {
      const unlocked = window.ABRIZAM_DATA.isMapUnlocked(m.id, completed);
      const isDone = completed.includes(m.id);
      const card = document.createElement('button');
      card.className = 'map-card-slide'
        + (prefs.mapId === m.id && unlocked ? ' selected' : '')
        + (!unlocked ? ' locked' : '');
      card.innerHTML = `
        <div class="map-preview-box">
          ${buildTrackPreviewSvg(m)}
          ${!unlocked ? `<div class="map-lock-overlay">🔒 TERKUNCI<br/>Selesai ${doneCount}/${requiredIds.length} sirkuit</div>` : ''}
          ${unlocked && isDone ? '<span class="map-done-badge">✓ Selesai</span>' : ''}
        </div>
        <div class="map-card-title">${m.name}</div>
        <div class="map-card-sub">${m.subtitle}</div>
        <div class="map-card-grip">${unlocked ? m.surfaceLabel : 'Selesaikan semua sirkuit'}</div>
      `;
      card.onclick = () => {
        window.AbrizamAudio.playClick();
        if (!unlocked) {
          showToast(`Selesaikan semua ${requiredIds.length} sirkuit utama (${doneCount}/${requiredIds.length}) untuk membuka ${m.name}!`);
          return;
        }
        prefs.mapId = m.id;
        window.AbrizamStorage.save();
        renderMapSelect();
      };
      carousel.appendChild(card);
    });

    // Selector Jumlah Lap (1, 2, 3, 5, 7, 10)
    const lapWrap = document.getElementById('lap-chips');
    lapWrap.innerHTML = '';
    window.ABRIZAM_DATA.LAP_OPTIONS.forEach((n) => {
      const chip = document.createElement('button');
      chip.className = 'chip' + (prefs.totalLaps === n ? ' selected' : '');
      chip.textContent = `${n}`;
      chip.onclick = () => {
        window.AbrizamAudio.playClick();
        prefs.totalLaps = n;
        window.AbrizamStorage.save();
        renderMapSelect();
      };
      lapWrap.appendChild(chip);
    });

    // Jumlah Bot (1..8, default 8) & Level Bot (default Santai)
    document.getElementById('sel-bot-count').value = String(prefs.botCount);
    document.getElementById('sel-bot-diff').value = prefs.botDifficulty;

    // Tampilkan rekor per map + jumlah lap
    const rec = window.AbrizamStorage.getRecord(prefs.mapId, prefs.totalLaps);
    document.getElementById('map-best-lap').textContent = rec && rec.bestLapMs ? formatTime(rec.bestLapMs) : '--:--.--';
    document.getElementById('map-best-total').textContent = rec && rec.bestTotalMs ? formatTime(rec.bestTotalMs) : '--:--.--';
  }

  // --- MABAR WI-FI (LAN OTOMATIS) ---
  function renderDiscoveredRooms(rooms) {
    const listEl = document.getElementById('lan-room-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    if (!Array.isArray(rooms) || rooms.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'lan-empty';
      empty.textContent = 'Belum ada room di Wi-Fi ini. Tekan "Buat Room Baru" di HP Player 1.';
      listEl.appendChild(empty);
      return;
    }

    rooms.forEach((r) => {
      const card = document.createElement('div');
      card.className = 'lan-room-card';

      const meta = document.createElement('div');
      meta.className = 'lan-room-meta';

      const nameEl = document.createElement('div');
      nameEl.className = 'lan-room-name';
      nameEl.textContent = r.name || 'Player 1';

      const subEl = document.createElement('div');
      subEl.className = 'lan-room-sub';
      const mapName = window.ABRIZAM_DATA.getMap(r.mapId).name;
      subEl.textContent = `#${r.code} • ${mapName} • ${r.laps} Lap`;

      meta.appendChild(nameEl);
      meta.appendChild(subEl);

      const joinBtn = document.createElement('button');
      joinBtn.className = 'btn btn-sm btn-cyan';
      joinBtn.textContent = 'Gabung';
      joinBtn.onclick = () => {
        window.AbrizamAudio.playClick();
        window.AbrizamMultiplayer.joinRoom(r);
      };

      card.appendChild(meta);
      card.appendChild(joinBtn);
      listEl.appendChild(card);
    });
  }

  function openMultiplayer() {
    showModal('modal-lan');
    const save = window.AbrizamStorage.get();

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
    const completed = Array.isArray(save.completedMaps) ? save.completedMaps : [];
    window.ABRIZAM_DATA.MAPS.forEach((m) => {
      if (!window.ABRIZAM_DATA.isMapUnlocked(m.id, completed)) return;
      const o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.name;
      if (m.id === save.racePrefs.mapId) o.selected = true;
      mapSel.appendChild(o);
    });

    const codeBox = document.getElementById('lan-host-code-box');
    const codeText = document.getElementById('lan-host-code');
    const startBtn = document.getElementById('btn-lan-start');
    const activeCode = window.AbrizamMultiplayer.getRoomCode();
    if (window.AbrizamMultiplayer.isHost() && activeCode) {
      codeBox.classList.remove('hidden');
      codeText.textContent = activeCode;
    } else {
      codeBox.classList.add('hidden');
      codeText.textContent = '----';
    }
    startBtn.disabled = !(window.AbrizamMultiplayer.isConnected() && window.AbrizamMultiplayer.isHost());
    document.getElementById('lan-code-input').value = '';

    window.AbrizamMultiplayer.setCallbacks({
      onStatus: (text, isOk, isConnected, code) => {
        const el = document.getElementById('lan-status');
        el.textContent = text;
        el.className = 'lan-status ' + (isConnected ? 'ok' : (isOk ? 'info' : 'warn'));
        if (window.AbrizamMultiplayer.isHost() && code) {
          codeBox.classList.remove('hidden');
          codeText.textContent = code;
        }
        startBtn.disabled = !(isConnected && window.AbrizamMultiplayer.isHost());
      },
      onRooms: renderDiscoveredRooms,
      onStartRace: (msg) => {
        window.AbrizamMultiplayer.stopDiscovery();
        hideAllModals();
        setHudVisible(true);
        refreshCameraChip();
        window.AbrizamEngine.startRace({
          mapId: msg.mapId,
          totalLaps: msg.totalLaps,
          botCount: msg.botCount || 2,
          botDifficulty: msg.botDifficulty || 'santai',
          multiplayer: true,
          isHost: false,
          peerPlayer: msg.hostPlayer,
        });
      },
    });

    renderDiscoveredRooms([]);
    window.AbrizamMultiplayer.startDiscovery();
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
    } else if (lastOpenedFrom === 'option') {
      openOption();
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
    document.getElementById('btn-option-profile').onclick = () => {
      window.AbrizamAudio.playClick();
      openProfileModal(false);
    };
    document.getElementById('btn-option-audio').onclick = () => { window.AbrizamAudio.playClick(); openAudio('option'); };
    document.getElementById('btn-option-controls').onclick = () => { window.AbrizamAudio.playClick(); openControls('option'); };
    document.getElementById('btn-option-close').onclick = () => { window.AbrizamAudio.playClick(); openMainMenu(); };

    // Menu Utama (hanya Title, Start Game, Garasi, Mabar, Option)
    document.getElementById('btn-menu-play').onclick = () => { window.AbrizamAudio.playClick(); openMapSelect(); };
    document.getElementById('btn-menu-garage').onclick = () => { window.AbrizamAudio.playClick(); openGarage(); };
    document.getElementById('btn-menu-lan').onclick = () => { window.AbrizamAudio.playClick(); openMultiplayer(); };
    document.getElementById('btn-menu-option').onclick = () => { window.AbrizamAudio.playClick(); openOption(); };

    // Garasi
    document.getElementById('btn-garage-back').onclick = () => { window.AbrizamAudio.playClick(); openMainMenu(); };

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

    // Mabar Wi-Fi LAN Otomatis
    document.getElementById('btn-lan-back').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamMultiplayer.stopDiscovery();
      if (!window.AbrizamMultiplayer.isConnected()) {
        window.AbrizamMultiplayer.close();
      }
      openMainMenu();
    };
    document.getElementById('lan-map').onchange = () => {
      const mapId = document.getElementById('lan-map').value;
      const laps = Number(document.getElementById('lan-laps').value);
      window.AbrizamMultiplayer.updateHostRoom(mapId, laps);
    };
    document.getElementById('lan-laps').onchange = () => {
      const mapId = document.getElementById('lan-map').value;
      const laps = Number(document.getElementById('lan-laps').value);
      window.AbrizamMultiplayer.updateHostRoom(mapId, laps);
    };
    document.getElementById('btn-lan-host').onclick = () => {
      window.AbrizamAudio.playClick();
      const mapId = document.getElementById('lan-map').value;
      const laps = Number(document.getElementById('lan-laps').value);
      const code = window.AbrizamMultiplayer.createRoom(mapId, laps);
      if (code) {
        document.getElementById('lan-host-code-box').classList.remove('hidden');
        document.getElementById('lan-host-code').textContent = code;
      }
    };
    document.getElementById('btn-lan-refresh').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamMultiplayer.startDiscovery();
      showToast('Memindai room di Wi-Fi...');
    };
    document.getElementById('btn-lan-join-code').onclick = () => {
      window.AbrizamAudio.playClick();
      const code = document.getElementById('lan-code-input').value;
      window.AbrizamMultiplayer.joinByCode(code);
    };
    document.getElementById('lan-code-input').oninput = (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    };
    document.getElementById('btn-lan-start').onclick = () => {
      window.AbrizamAudio.playClick();
      window.AbrizamMultiplayer.stopDiscovery();
      const mapId = document.getElementById('lan-map').value;
      const totalLaps = Number(document.getElementById('lan-laps').value);
      const msg = window.AbrizamMultiplayer.sendStartRace(mapId, totalLaps, 2, 'santai');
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

    const hasNitro = data.nitroPct > 1;
    const isFiring = !!data.isNitro && hasNitro;
    document.getElementById('hud-nitro-fill').style.width = `${data.nitroPct}%`;
    const nitroBar = document.querySelector('.nitro-bar');
    if (nitroBar) {
      nitroBar.classList.toggle('has-nitro', hasNitro);
      nitroBar.classList.toggle('firing', isFiring);
    }
    const nitroBtn = document.getElementById('btn-ctrl-nitro');
    if (nitroBtn) {
      nitroBtn.classList.toggle('has-nitro', hasNitro);
      nitroBtn.classList.toggle('firing', isFiring);
      nitroBtn.textContent = isFiring ? 'NOS!' : (hasNitro ? 'NOS' : 'NITRO');
    }

    document.getElementById('hud-wrong-way').classList.toggle('hidden', !data.wrongWay);

    // Indikator panah pemandu tikungan (hanya muncul saat sudah dekat tikungan)
    const turnEl = document.getElementById('hud-turn-arrow');
    if (turnEl) {
      const turn = data.upcomingTurn;
      if (turn && turn.dir !== 'straight' && !data.wrongWay) {
        turnEl.textContent = turn.label;
        turnEl.classList.remove('hidden');
        turnEl.classList.toggle('sharp', turn.dir.startsWith('sharp'));
      } else {
        turnEl.classList.add('hidden');
      }
    }

    // Tombol ITEM (pengganti DRIFT) menampilkan item acak yang didapat
    const itemBtn = document.getElementById('btn-ctrl-item');
    const itemIcon = document.getElementById('hud-item-icon');
    const itemLbl = document.getElementById('hud-item-lbl');
    if (itemBtn && itemIcon && itemLbl) {
      const def = data.heldItem && window.AbrizamItems && window.AbrizamItems.ITEM_DEFS[data.heldItem];
      if (def) {
        itemBtn.classList.add('has-item');
        itemIcon.textContent = def.icon;
        itemLbl.textContent = def.label;
      } else {
        itemBtn.classList.remove('has-item');
        itemIcon.textContent = '🎁';
        itemLbl.textContent = 'ITEM';
      }
    }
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

    const unlockBanner = document.getElementById('res-unlock-banner');
    if (unlockBanner) {
      unlockBanner.classList.toggle('hidden', !result.unlockedGrandPrix);
      if (result.unlockedGrandPrix) {
        showToast('Sirkuit Grand Prix telah terbuka!');
      }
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
