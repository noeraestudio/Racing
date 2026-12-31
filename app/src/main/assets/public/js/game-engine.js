/* ============================================================================
 * MESIN UTAMA GAME 3D — ABRIZAM RACING
 * ============================================================================
 * Mengatur:
 *  - Scene Three.js, pencahayaan dinamis & resize responsif
 *  - Mode Menu (latar belakang balapan AI hidup), Mode Garasi (turntable 3D),
 *    Mode Balapan (Countdown, HUD, Mini-map, Smoke Drift, Audio RPM), dan
 *    Mode Pemutar Replay telemetri ringan
 *  - Sinkronisasi state lawan LAN & penggantian otomatis dengan Bot saat putus
 * ========================================================================== */

window.AbrizamEngine = (function () {
  let renderer = null;
  let scene = null;
  let camera = null;
  let hemiLight = null;
  let sunLight = null;

  let track = null;
  let racers = [];
  let playerRacer = null;
  let remoteRacer = null;
  let garageGroup = null;
  let garageCarMesh = null;
  let garageCarId = null;
  let garageAngle = 0.6;
  let garageDrag = false;
  let lastPointer = { x: 0, y: 0 };

  // Partikel asap drift ringan
  const smokePool = [];
  let smokeCursor = 0;
  let smokeTimer = 0;

  // State global permainan
  let appMode = 'menu'; // menu | garage | countdown | racing | paused | finished | replay
  let currentMapId = 'sirkuit';
  let currentTotalLaps = 3;
  let isMultiplayerRace = false;
  let raceTimeMs = 0;
  let countdownTimer = 0;
  let lastCountdownBeep = 4;
  let lastFrameTime = 0;
  let minimapCtx = null;

  // Replay meshes
  let replayRacers = [];
  let replayDrag = false;

  // Callback UI
  let uiCallbacks = {
    onRaceUpdate: () => {},
    onRaceFinish: () => {},
    onReplayUpdate: () => {},
    onToast: () => {},
    onCountdown: () => {},
    onPauseChange: () => {},
  };

  function initSmokePool() {
    const geo = new THREE.SphereGeometry(0.45, 6, 6);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.userData = { life: 0, maxLife: 0.5, vy: 1.4 };
      scene.add(m);
      smokePool.push(m);
    }
  }

  function spawnSmoke(x, y, z) {
    const p = smokePool[smokeCursor % smokePool.length];
    smokeCursor++;
    p.position.set(x + (Math.random() - 0.5) * 0.8, y + 0.25, z + (Math.random() - 0.5) * 0.8);
    p.scale.setScalar(0.55);
    p.material.opacity = 0.48;
    p.visible = true;
    p.userData.life = 0.45;
  }

  function updateSmoke(dt) {
    for (let i = 0; i < smokePool.length; i++) {
      const p = smokePool[i];
      if (!p.visible) continue;
      p.userData.life -= dt;
      if (p.userData.life <= 0) {
        p.visible = false;
        continue;
      }
      const ratio = p.userData.life / 0.45;
      p.position.y += dt * 1.4;
      p.scale.setScalar(0.6 + (1 - ratio) * 1.6);
      p.material.opacity = ratio * 0.42;
    }
  }

  function init(canvas, callbacks) {
    uiCallbacks = { ...uiCallbacks, ...callbacks };

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(68, window.innerWidth / Math.max(1, window.innerHeight), 0.25, 620);

    hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x475569, 1.32);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    sunLight.position.set(85, 160, 70);
    scene.add(sunLight);

    initSmokePool();

    const mm = document.getElementById('hud-minimap');
    if (mm) minimapCtx = mm.getContext('2d');

    // Drag sentuh/mouse di kanvas untuk putar mobil Garasi & kamera Orbit Replay
    canvas.addEventListener('pointerdown', (e) => {
      lastPointer = { x: e.clientX, y: e.clientY };
      if (appMode === 'garage') garageDrag = true;
      if (appMode === 'replay') replayDrag = true;
    });
    window.addEventListener('pointermove', (e) => {
      const dx = e.clientX - lastPointer.x;
      const dy = e.clientY - lastPointer.y;
      lastPointer = { x: e.clientX, y: e.clientY };
      if (garageDrag && appMode === 'garage') {
        garageAngle -= dx * 0.012;
      }
      if (replayDrag && appMode === 'replay') {
        window.AbrizamCamera.adjustOrbit(dx, dy);
      }
    });
    window.addEventListener('pointerup', () => {
      garageDrag = false;
      replayDrag = false;
    });

    window.addEventListener('resize', onResize);

    // Pasang callback multiplayer (sinkronisasi state lawan & bot takeover)
    window.AbrizamMultiplayer.setCallbacks({
      onPeerState: (msg) => {
        if (remoteRacer && remoteRacer.isRemote) {
          remoteRacer.remoteTarget = msg;
        }
      },
      onPeerDisconnect: (reason) => {
        if (remoteRacer && remoteRacer.isRemote) {
          remoteRacer.isRemote = false;
          remoteRacer.isBot = true;
          remoteRacer.name = `${remoteRacer.name} (Bot)`;
          uiCallbacks.onToast(reason || 'Lawan terputus — digantikan AI Bot!');
        }
      },
    });

    // Tampilkan latar belakang balapan AI hidup di Menu Utama
    loadAttractScene();

    lastFrameTime = performance.now();
    requestAnimationFrame(loop);
  }

  function onResize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function clearRacers() {
    racers.forEach((r) => {
      if (r.mesh) scene.remove(r.mesh);
    });
    racers = [];
    playerRacer = null;
    remoteRacer = null;
  }

  function clearReplayRacers() {
    replayRacers.forEach((r) => {
      if (r.mesh) scene.remove(r.mesh);
    });
    replayRacers = [];
  }

  function hideGarage() {
    if (garageGroup) garageGroup.visible = false;
  }

  function ensureTrack(mapId) {
    if (!track || track.mapConfig.id !== mapId) {
      if (track) track.dispose();
      const mapCfg = window.ABRIZAM_DATA.getMap(mapId);
      track = window.AbrizamTrackBuilder.buildTrack(scene, mapCfg);
    }
    // WAJIB pulihkan atmosfer, langit & fog setiap kali masuk lintasan
    // (mencegah bug jalan gelap setelah keluar dari Garasi atau saat Balap Lagi!)
    if (track) {
      track.group.visible = true;
      if (track.applyAtmosphere) track.applyAtmosphere(scene);
      const mapCfg = track.mapConfig;
      hemiLight.color.setHex(mapCfg.theme.ambientColor);
      hemiLight.intensity = 1.32;
      sunLight.color.setHex(mapCfg.theme.sunColor);
      sunLight.intensity = 1.15;
    }
  }

  function loadAttractScene() {
    appMode = 'menu';
    hideGarage();
    clearReplayRacers();
    clearRacers();
    if (window.AbrizamItems) window.AbrizamItems.clearAll();

    const save = window.AbrizamStorage.get();
    ensureTrack(save.racePrefs.mapId || 'sirkuit');

    const demoCars = ['supercar', 'sedan', 'hatchback', 'pickup'];
    const demoColors = ['#ef4444', '#06b6d4', '#f59e0b', '#a855f7'];
    for (let i = 0; i < 4; i++) {
      const carId = demoCars[i];
      const mesh = window.AbrizamCarBuilder.buildCar(carId, demoColors[i]);
      scene.add(mesh);
      const racer = window.AbrizamPhysics.createRacer({
        id: `demo_${i}`,
        name: `Demo ${i + 1}`,
        carId,
        color: demoColors[i],
        isBot: true,
        isPlayer: i === 0,
        difficulty: 'santai',
        stats: window.ABRIZAM_DATA.computeCarStats(carId, { engine: 0, nitro: 0, grip: 0, brake: 0 }),
        startPose: track.getStartPose(i),
        mesh,
      });
      racers.push(racer);
    }
    playerRacer = racers[0];
    window.AbrizamCamera.snapToRacer(camera, playerRacer);
    window.AbrizamAudio.updateEngine(0, false, false, false);
    window.AbrizamAudio.playMusic('menu');
  }

  // --- MODE GARASI: Preview Putar 3D ---
  function openGarage(carId, colorHex) {
    appMode = 'garage';
    clearRacers();
    clearReplayRacers();
    if (window.AbrizamItems) window.AbrizamItems.clearAll();
    if (track) track.group.visible = false;
    window.AbrizamAudio.updateEngine(0, false, false, false);
    window.AbrizamAudio.playMusic('menu');

    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.Fog(0x0b1220, 18, 42);
    hemiLight.intensity = 1.15;
    sunLight.intensity = 1.05;

    if (!garageGroup) {
      garageGroup = new THREE.Group();
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4, 4.8, 0.35, 36),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.62 })
      );
      pad.position.y = -0.2;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.35, 0.08, 12, 48),
        new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.0;
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(60, 60),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.15 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.38;
      garageGroup.add(pad, ring, floor);
      scene.add(garageGroup);
    }

    garageGroup.visible = true;
    setGarageCar(carId, colorHex);
  }

  function setGarageCar(carId, colorHex) {
    if (!garageGroup) return;
    if (garageCarMesh && garageCarId !== carId) {
      garageGroup.remove(garageCarMesh);
      garageCarMesh = null;
    }
    if (!garageCarMesh) {
      garageCarMesh = window.AbrizamCarBuilder.buildCar(carId, colorHex);
      garageCarId = carId;
      garageGroup.add(garageCarMesh);
    } else if (garageCarMesh.userData && garageCarMesh.userData.setColor) {
      garageCarMesh.userData.setColor(colorHex);
    }
  }

  // --- MEMULAI BALAPAN (Single Player & Mabar Wi-Fi) ---
  function startRace(opts) {
    const save = window.AbrizamStorage.get();
    currentMapId = opts.mapId || save.racePrefs.mapId || 'sirkuit';
    if (!isMultiplayerRace && !window.ABRIZAM_DATA.isMapUnlocked(currentMapId, save.completedMaps)) {
      currentMapId = 'sirkuit';
      save.racePrefs.mapId = 'sirkuit';
      window.AbrizamStorage.save();
    }
    currentTotalLaps = Number(opts.totalLaps) || save.racePrefs.totalLaps || 3;
    isMultiplayerRace = !!opts.multiplayer;
    const botCount = Math.max(0, Math.min(8, opts.botCount !== undefined ? opts.botCount : save.racePrefs.botCount));
    const botDiff = opts.botDifficulty || save.racePrefs.botDifficulty || 'santai';

    hideGarage();
    clearReplayRacers();
    clearRacers();
    ensureTrack(currentMapId);
    track.group.visible = true;
    window.AbrizamControls.resetAllInput();

    // Slot 0: Pemain Lokal (pastikan mobil sudah dimiliki; fallback ke Hatchback)
    const owned = Array.isArray(save.ownedCars) ? save.ownedCars : ['hatchback'];
    const myCarId = owned.includes(save.activeCarId) ? save.activeCarId : 'hatchback';
    if (save.activeCarId !== myCarId) {
      save.activeCarId = myCarId;
      window.AbrizamStorage.save();
    }
    const myColor = save.carColors[myCarId] || window.ABRIZAM_DATA.getCar(myCarId).defaultColor;
    const myUpgrades = window.AbrizamStorage.ensureCarUpgrades(myCarId);
    const myName = save.playerName || 'Pembalap';
    const myMesh = window.AbrizamCarBuilder.buildCar(myCarId, myColor);
    if (myMesh.userData && myMesh.userData.setDriverName) myMesh.userData.setDriverName(myName, true);
    scene.add(myMesh);
    playerRacer = window.AbrizamPhysics.createRacer({
      id: 'local_player',
      name: myName,
      carId: myCarId,
      color: myColor,
      isPlayer: true,
      isBot: false,
      laneOffset: -2.2,
      stats: window.ABRIZAM_DATA.computeCarStats(myCarId, myUpgrades),
      startPose: track.getStartPose(isMultiplayerRace && !opts.isHost ? 1 : 0),
      mesh: myMesh,
    });
    racers.push(playerRacer);

    // Slot Remote (jika Mabar Wi-Fi LAN)
    let slotCursor = 1;
    if (isMultiplayerRace && opts.peerPlayer) {
      const pCarId = opts.peerPlayer.carId || 'sedan';
      const pColor = opts.peerPlayer.color || '#0ea5e9';
      const pName = opts.peerPlayer.name || 'Lawan LAN';
      const pMesh = window.AbrizamCarBuilder.buildCar(pCarId, pColor);
      if (pMesh.userData && pMesh.userData.setDriverName) pMesh.userData.setDriverName(pName, false);
      scene.add(pMesh);
      remoteRacer = window.AbrizamPhysics.createRacer({
        id: 'remote_peer',
        name: pName,
        carId: pCarId,
        color: pColor,
        isRemote: true,
        isBot: false,
        difficulty: botDiff,
        stats: window.ABRIZAM_DATA.computeCarStats(pCarId, { engine: 1, nitro: 1, grip: 1, brake: 1 }),
        startPose: track.getStartPose(opts.isHost ? 1 : 0),
        mesh: pMesh,
      });
      racers.push(remoteRacer);
      slotCursor = 2;
    }

    // Slot AI Bot (hingga 8 bot)
    const carIds = window.ABRIZAM_DATA.CARS.map((c) => c.id);
    const botColors = ['#06b6d4', '#f59e0b', '#22c55e', '#a855f7', '#ec4899', '#38bdf8', '#f97316', '#e2e8f0'];
    for (let i = 0; i < botCount; i++) {
      const bCarId = carIds[(i + 1) % carIds.length];
      const bColor = botColors[i % botColors.length];
      const bName = window.ABRIZAM_DATA.BOT_NAMES[i % window.ABRIZAM_DATA.BOT_NAMES.length];
      const bMesh = window.AbrizamCarBuilder.buildCar(bCarId, bColor);
      if (bMesh.userData && bMesh.userData.setDriverName) bMesh.userData.setDriverName(bName, false);
      scene.add(bMesh);
      const upLv = botDiff === 'ngebut' ? 2 : (botDiff === 'menengah' ? 1 : 0);
      const bRacer = window.AbrizamPhysics.createRacer({
        id: `bot_${i}`,
        name: bName,
        carId: bCarId,
        color: bColor,
        isBot: true,
        difficulty: botDiff,
        laneOffset: (i % 2 === 0 ? -1 : 1) * (1.8 + (i % 3) * 1.15),
        stats: window.ABRIZAM_DATA.computeCarStats(bCarId, { engine: upLv, nitro: upLv, grip: upLv, brake: upLv }),
        startPose: track.getStartPose(slotCursor + i),
        mesh: bMesh,
      });
      racers.push(bRacer);
    }

    // Sinkron awal mesh & kamera
    racers.forEach((r) => window.AbrizamPhysics.syncMesh(r, 0.016));
    window.AbrizamCamera.snapToRacer(camera, playerRacer);

    // Siapkan item di jalan (Turbo Orb & Kotak Item Acak)
    if (window.AbrizamItems) {
      window.AbrizamItems.setupForTrack(scene, track);
    }

    // Siapkan rekaman replay telemetri
    window.AbrizamReplay.startRecording(currentMapId, currentTotalLaps, racers);

    raceTimeMs = 0;
    countdownTimer = 3.2;
    lastCountdownBeep = 4;
    appMode = 'countdown';

    window.AbrizamAudio.unlock();
    window.AbrizamAudio.playMusic(currentMapId);
    uiCallbacks.onCountdown('3');
  }

  function finishRaceForPlayer() {
    appMode = 'finished';
    window.AbrizamAudio.updateEngine(0, false, false, false);
    window.AbrizamAudio.playWin();
    window.AbrizamAudio.playMusic('finish');

    const sorted = window.AbrizamPhysics.updateStandings(racers);
    const pos = playerRacer.position;
    const totalRacers = racers.length;
    const mapCfg = window.ABRIZAM_DATA.getMap(currentMapId);

    // Hitung hadiah koin berdasarkan posisi + jumlah lap
    const posFactor = totalRacers > 1 ? 1 - (pos - 1) / (totalRacers - 1) : 1;
    const coinReward = Math.round(
      (mapCfg.rewardBase * (0.45 + posFactor * 0.95)) * (0.7 + Math.min(currentTotalLaps, 10) * 0.14)
    );
    window.AbrizamStorage.addCoins(coinReward);

    // Tandai sirkuit selesai untuk membuka sirkuit terkunci (Grand Prix)
    const progressRes = window.AbrizamStorage.markMapCompleted(currentMapId);

    // Simpan rekor lap tercepat & total waktu per map + jumlah lap
    const bestLap = playerRacer.bestLapMs || playerRacer.finishTimeMs;
    const recResult = window.AbrizamStorage.updateRecord(
      currentMapId,
      currentTotalLaps,
      bestLap,
      playerRacer.finishTimeMs
    );

    uiCallbacks.onRaceFinish({
      mapName: mapCfg.name,
      totalLaps: currentTotalLaps,
      position: pos,
      totalRacers,
      totalTimeMs: playerRacer.finishTimeMs,
      bestLapMs: bestLap,
      coinReward,
      newBestLap: recResult.newBestLap,
      newBestTotal: recResult.newBestTotal,
      unlockedGrandPrix: progressRes.newlyUnlockedGrandPrix,
      standings: sorted.map((r) => ({
        name: r.name,
        isPlayer: r.isPlayer,
        position: r.position,
        carName: window.ABRIZAM_DATA.getCar(r.carId).name,
        lap: r.lap,
        finished: r.finished,
        timeMs: r.finishTimeMs,
        color: r.color,
      })),
    });
  }

  function setPaused(paused) {
    if (paused && (appMode === 'racing' || appMode === 'countdown')) {
      appMode = 'paused';
      window.AbrizamAudio.updateEngine(0, false, false, false);
      uiCallbacks.onPauseChange(true);
    } else if (!paused && appMode === 'paused') {
      appMode = countdownTimer > 0 ? 'countdown' : 'racing';
      uiCallbacks.onPauseChange(false);
    }
  }

  function returnToMenu() {
    window.AbrizamReplay.closePlayer();
    if (track) track.group.visible = true;
    loadAttractScene();
  }

  // --- PEMUTAR REPLAY ---
  function startReplay() {
    if (!window.AbrizamReplay.openPlayer()) {
      uiCallbacks.onToast('Belum ada rekaman replay untuk diputar.');
      return false;
    }
    const meta = window.AbrizamReplay.getMeta();
    hideGarage();
    clearRacers();
    clearReplayRacers();
    ensureTrack(meta.mapId);
    track.group.visible = true;

    meta.cars.forEach((c) => {
      const m = window.AbrizamCarBuilder.buildCar(c.carId, c.color);
      if (m.userData && m.userData.setDriverName) m.userData.setDriverName(c.name, !!c.isPlayer);
      scene.add(m);
      replayRacers.push({ ...c, mesh: m, x: 0, y: 0, z: 0, yaw: 0, speed: 0, sampleIndex: 0 });
    });

    appMode = 'replay';
    window.AbrizamAudio.updateEngine(0, false, false, false);
    window.AbrizamAudio.playMusic(meta.mapId);
    return true;
  }

  function drawMinimap(list, focus) {
    if (!minimapCtx || !track) return;
    const cw = minimapCtx.canvas.width;
    const ch = minimapCtx.canvas.height;
    minimapCtx.clearRect(0, 0, cw, ch);

    const b = track.bounds;
    const pad = 12;
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanZ = Math.max(1, b.maxZ - b.minZ);
    const scale = Math.min((cw - pad * 2) / spanX, (ch - pad * 2) / spanZ);
    const ox = (cw - spanX * scale) / 2 - b.minX * scale;
    const oz = (ch - spanZ * scale) / 2 - b.minZ * scale;

    // Garis lintasan
    minimapCtx.beginPath();
    track.samples.forEach((s, i) => {
      const mx = s.pos.x * scale + ox;
      const mz = s.pos.z * scale + oz;
      if (i === 0) minimapCtx.moveTo(mx, mz);
      else minimapCtx.lineTo(mx, mz);
    });
    minimapCtx.closePath();
    minimapCtx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    minimapCtx.lineWidth = 4;
    minimapCtx.stroke();

    // Garis jalan pintas (cyan putus-putus)
    if (track.shortcut && track.shortcut.points && track.shortcut.points.length > 1) {
      minimapCtx.beginPath();
      track.shortcut.points.forEach((sp, i) => {
        const mx = sp.pos.x * scale + ox;
        const mz = sp.pos.z * scale + oz;
        if (i === 0) minimapCtx.moveTo(mx, mz);
        else minimapCtx.lineTo(mx, mz);
      });
      minimapCtx.setLineDash([4, 3]);
      minimapCtx.strokeStyle = '#22d3ee';
      minimapCtx.lineWidth = 2.6;
      minimapCtx.stroke();
      minimapCtx.setLineDash([]);
    }

    // Titik jump ramp (kuning kecil)
    if (track.ramps) {
      minimapCtx.fillStyle = '#fb923c';
      track.ramps.forEach((rp) => {
        minimapCtx.beginPath();
        minimapCtx.arc(rp.x * scale + ox, rp.z * scale + oz, 2.8, 0, Math.PI * 2);
        minimapCtx.fill();
      });
    }

    // Titik start/finish
    const s0 = track.samples[0].pos;
    minimapCtx.fillStyle = '#facc15';
    minimapCtx.fillRect(s0.x * scale + ox - 3, s0.z * scale + oz - 3, 6, 6);

    // Titik tiap mobil
    list.forEach((r) => {
      const rx = r.x * scale + ox;
      const rz = r.z * scale + oz;
      minimapCtx.beginPath();
      minimapCtx.arc(rx, rz, r === focus ? 4.8 : 3.2, 0, Math.PI * 2);
      minimapCtx.fillStyle = r === focus ? '#22d3ee' : r.color;
      minimapCtx.fill();
      if (r === focus) {
        minimapCtx.strokeStyle = '#ffffff';
        minimapCtx.lineWidth = 1.5;
        minimapCtx.stroke();
      }
    });
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    // Animasi NPC penonton sorak-sorai di pinggir sirkuit
    if (track && track.group.visible && track.updateSpectators) {
      track.updateSpectators(now * 0.001);
    }

    if (appMode === 'garage') {
      if (!garageDrag) garageAngle += dt * 0.42;
      if (garageCarMesh) garageCarMesh.rotation.y = garageAngle;
      camera.position.set(-0.65, 2.25, 7.6);
      camera.fov = 48;
      camera.updateProjectionMatrix();
      camera.lookAt(-0.65, 0.35, 0);
      renderer.render(scene, camera);
      return;
    }

    if (appMode === 'menu') {
      // Latar belakang balapan AI hidup di belakang popup menu
      racers.forEach((r) => {
        const inp = window.AbrizamPhysics.computeBotInput(
          r,
          track,
          racers,
          null,
          window.ABRIZAM_DATA.BOT_DIFFICULTIES.menengah
        );
        window.AbrizamPhysics.stepRacer(r, inp, track, dt, 0, 99, null);
      });
      window.AbrizamPhysics.resolveCarCollisions(racers, null);
      if (playerRacer) {
        window.AbrizamCamera.updateRaceCamera(camera, playerRacer, dt, true);
      }
      renderer.render(scene, camera);
      return;
    }

    if (appMode === 'paused' || appMode === 'finished') {
      renderer.render(scene, camera);
      return;
    }

    if (appMode === 'replay') {
      const rp = window.AbrizamReplay.stepPlayer(dt);
      if (rp && replayRacers.length) {
        rp.states.forEach((st, i) => {
          const r = replayRacers[i];
          if (!r) return;
          r.x = st.x; r.y = st.y; r.z = st.z; r.yaw = st.yaw;
          r.speed = st.speed; r.sampleIndex = st.sampleIndex;
          r.mesh.position.set(st.x, st.y, st.z);
          r.mesh.rotation.y = st.yaw;
          if (r.mesh.userData && r.mesh.userData.setVisuals) {
            r.mesh.userData.setVisuals(st.speed, st.steer, st.isNitro, st.isBraking, dt);
          }
        });
        const focus = replayRacers[rp.focusIndex] || replayRacers[0];
        window.AbrizamCamera.updateReplayCamera(camera, focus, track, rp.cameraMode, dt);
        uiCallbacks.onReplayUpdate({
          ...rp,
          focusName: focus.name,
          focusSpeedKmh: Math.round(Math.abs(focus.speed) * 4.2),
          focusLap: (rp.states[rp.focusIndex] && rp.states[rp.focusIndex].lap) || 1,
        });
      }
      renderer.render(scene, camera);
      return;
    }

    // --- MODE COUNTDOWN ---
    if (appMode === 'countdown') {
      countdownTimer -= dt;
      const step = Math.ceil(countdownTimer);
      if (step < lastCountdownBeep && step >= 1) {
        lastCountdownBeep = step;
        window.AbrizamAudio.playCountdown(false);
        uiCallbacks.onCountdown(String(step));
      } else if (countdownTimer <= 0) {
        appMode = 'racing';
        window.AbrizamAudio.playCountdown(true);
        uiCallbacks.onCountdown('MULAI!');
        setTimeout(() => uiCallbacks.onCountdown(''), 700);
      }
      window.AbrizamCamera.updateRaceCamera(camera, playerRacer, dt, false);
      drawMinimap(racers, playerRacer);
      renderer.render(scene, camera);
      return;
    }

    // --- MODE BALAPAN AKTIF ---
    raceTimeMs += dt * 1000;
    const playerInput = window.AbrizamControls.poll();
    const wasNitro = playerRacer.isNitro;

    const hooks = {
      onCrash: (r, intensity) => {
        if (r.isPlayer) window.AbrizamAudio.playCrash(intensity);
      },
      onLap: (r) => {
        if (r.isPlayer) {
          window.AbrizamAudio.playCountdown(true);
          uiCallbacks.onToast(`Lap ${r.lap} / ${currentTotalLaps}`);
        }
      },
      onFinish: (r) => {
        if (r.isPlayer) finishRaceForPlayer();
      },
      onReset: (r) => {
        if (r.isPlayer) uiCallbacks.onToast('Mobil direset ke tengah jalur');
      },
      onAutoReset: (r) => {
        if (r.isPlayer) uiCallbacks.onToast('Terdeteksi tersangkut — reset otomatis');
      },
      onJump: (r) => {
        if (r.isPlayer) {
          window.AbrizamAudio.playJump();
          uiCallbacks.onToast('🚀 JUMP!');
        }
      },
      onLand: (r) => {
        if (r.isPlayer) {
          window.AbrizamAudio.playNitroBurst();
          uiCallbacks.onToast('Landing mulus! +Turbo');
        }
      },
      onShortcut: (r) => {
        if (r.isPlayer) {
          window.AbrizamAudio.playItemPickup(true);
          uiCallbacks.onToast('⚡ JALAN PINTAS!');
        }
      },
      onToast: uiCallbacks.onToast,
    };

    // Aktifkan item pemain jika menekan tombol ITEM / Spasi
    if (playerInput.useItem && playerRacer.heldItem && window.AbrizamItems) {
      window.AbrizamItems.useItem(playerRacer, racers, track, hooks);
    }

    racers.forEach((r) => {
      let inp;
      if (r.isPlayer) {
        inp = playerInput;
      } else if (r.isRemote) {
        inp = {};
      } else {
        const diffCfg = window.ABRIZAM_DATA.BOT_DIFFICULTIES[r.difficulty] || window.ABRIZAM_DATA.BOT_DIFFICULTIES.santai;
        inp = window.AbrizamPhysics.computeBotInput(r, track, racers, playerRacer.totalProgress, diffCfg);
        // Bot sesekali memakai item yang diambil
        if (r.heldItem && window.AbrizamItems && Math.random() < 0.015) {
          window.AbrizamItems.useItem(r, racers, track, hooks);
        }
      }
      window.AbrizamPhysics.stepRacer(r, inp, track, dt, raceTimeMs, currentTotalLaps, hooks);
    });

    // Update seluruh item, turbo orb, rudal, bom, minyak, & EMP
    if (window.AbrizamItems) {
      window.AbrizamItems.update(dt, now * 0.001, racers, track, hooks);
    }

    window.AbrizamPhysics.resolveCarCollisions(racers, hooks);
    window.AbrizamPhysics.updateStandings(racers);

    // Kirim telemetri posisi lokal ke lawan LAN jika terhubung
    if (isMultiplayerRace) {
      window.AbrizamMultiplayer.sendLocalState(playerRacer, raceTimeMs);
    }

    // Efek partikel asap drift
    smokeTimer += dt;
    if (smokeTimer > 0.05) {
      smokeTimer = 0;
      racers.forEach((r) => {
        if (r.isDrifting && Math.abs(r.speed) > 15) {
          spawnSmoke(r.x, r.y, r.z);
        }
      });
    }
    updateSmoke(dt);

    // Efek suara nitro burst & RPM dinamis
    if (playerRacer.isNitro && !wasNitro) {
      window.AbrizamAudio.playNitroBurst();
    }
    window.AbrizamAudio.updateEngine(
      Math.abs(playerRacer.speed) / playerRacer.stats.topSpeed,
      playerRacer.isDrifting,
      playerRacer.isNitro,
      true
    );

    // Rekam frame telemetri replay
    window.AbrizamReplay.recordFrame(raceTimeMs, racers);

    const camMode = (window.AbrizamStorage.get().camera && window.AbrizamStorage.get().camera.mode) || 'close';
    if (track.updateTurnArrows) {
      track.updateTurnArrows(playerRacer.sampleIndex, camMode, now * 0.001);
    }

    window.AbrizamCamera.updateRaceCamera(camera, playerRacer, dt, false);
    drawMinimap(racers, playerRacer);

    const upcomingTurn = track.getUpcomingTurn ? track.getUpcomingTurn(playerRacer.sampleIndex) : { dir: 'straight', label: '' };

    uiCallbacks.onRaceUpdate({
      position: playerRacer.position,
      totalRacers: racers.length,
      lap: playerRacer.lap,
      totalLaps: currentTotalLaps,
      speedKmh: Math.round(Math.abs(playerRacer.speed) * 4.2),
      nitroPct: Math.round((playerRacer.nitro / playerRacer.stats.nitroCap) * 100),
      isNitro: playerRacer.isNitro,
      raceTimeMs,
      wrongWay: playerRacer.wrongWay,
      heldItem: playerRacer.heldItem,
      shieldActive: playerRacer.shieldTimer > 0,
      upcomingTurn,
    });

    renderer.render(scene, camera);
  }

  return {
    init,
    getMode: () => appMode,
    openGarage,
    setGarageCar,
    startRace,
    setPaused,
    returnToMenu,
    startReplay,
    restartCurrentRace() {
      startRace({
        mapId: currentMapId,
        totalLaps: currentTotalLaps,
        multiplayer: isMultiplayerRace,
        isHost: window.AbrizamMultiplayer.isHost(),
        peerPlayer: window.AbrizamMultiplayer.getPeerInfo(),
      });
    },
  };
})();
