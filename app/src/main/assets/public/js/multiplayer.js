/* ============================================================================
 * MULTIPLAYER MABAR WI-FI (LAN) OTOMATIS — ABRIZAM RACING
 * ============================================================================
 * Jalur koneksi:
 *  1. Android Native LAN Bridge (`window.AndroidLan`):
 *     - Auto-discovery room otomatis di jaringan Wi-Fi / hotspot yang sama
 *       via UDP Broadcast (tanpa perlu ketik kode!).
 *     - Fallback kode room ringkas 4 angka jika jaringan membatasi broadcast.
 *     - Koneksi langsung TCP socket latensi rendah tanpa server internet.
 *  2. BroadcastChannel Fallback (saat diuji di dua tab browser tanpa APK).
 *
 * Host menyinkronkan mapId, totalLaps, dan seed mulai balapan.
 * Jika koneksi lawan terputus di tengah lomba, slot lawan otomatis diganti Bot.
 * ========================================================================== */

window.AbrizamMultiplayer = (function () {
  const bcName = 'abrizam_lan_v1';
  const deviceId = Math.random().toString(36).slice(2, 10);

  let mode = 'none'; // none | native | bc
  let isHost = false;
  let connected = false;
  let roomCode = '';
  let peerInfo = null;
  let lastSendMs = 0;

  let bc = null;
  let bcHostTimer = null;
  let bcRooms = {};
  let bcExpiryTimer = null;
  let bcPeerDeviceId = null;
  let discoveredRooms = [];

  let callbacks = {
    onStatus: () => {},
    onRooms: () => {},
    onStartRace: () => {},
    onPeerState: () => {},
    onPeerDisconnect: () => {},
  };

  function hasNativeLan() {
    return !!(window.AndroidLan && typeof window.AndroidLan.startScan === 'function');
  }

  function generateFourDigitCode() {
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  function getLocalPlayerInfo() {
    const save = window.AbrizamStorage.get();
    const carId = save.activeCarId || 'hatchback';
    return {
      name: (save.playerName || 'Pembalap').trim().slice(0, 18),
      carId,
      color: (save.carColors && save.carColors[carId]) || '#0ea5e9',
    };
  }

  function emitStatus(text, isOk) {
    callbacks.onStatus(text, !!isOk, connected, roomCode);
  }

  function emitRooms(list) {
    discoveredRooms = Array.isArray(list) ? list : [];
    callbacks.onRooms(discoveredRooms);
  }

  function handleDisconnect(reason) {
    const wasConnected = connected;
    connected = false;
    bcPeerDeviceId = null;
    emitStatus(reason || 'Koneksi terputus.', false);
    if (wasConnected) {
      callbacks.onPeerDisconnect(reason);
    }
  }

  function handleIncoming(raw) {
    let msg;
    try {
      msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (_e) {
      return;
    }
    if (!msg || !msg.type) return;

    if (msg.type === 'hello') {
      peerInfo = msg.player || { name: 'Lawan LAN', carId: 'sedan', color: '#0ea5e9' };
      const carName = window.ABRIZAM_DATA.getCar(peerInfo.carId).name;
      emitStatus(`Lawan bergabung: ${peerInfo.name} (${carName})`, true);
    } else if (msg.type === 'start') {
      callbacks.onStartRace(msg);
    } else if (msg.type === 'state') {
      callbacks.onPeerState(msg);
    }
  }

  function sendHello() {
    sendMessage({ type: 'hello', player: getLocalPlayerInfo() });
  }

  function sendMessage(obj) {
    const payload = JSON.stringify(obj);
    if (hasNativeLan() && mode === 'native' && connected) {
      return !!window.AndroidLan.sendMessage(payload);
    }
    if (bc && mode === 'bc' && connected) {
      bc.postMessage({ kind: 'game', from: deviceId, to: bcPeerDeviceId, room: roomCode, payload: obj });
      return true;
    }
    return false;
  }

  // Callback dari Kotlin LanMultiplayerBridge
  function onNativeEvent(eventName, data) {
    if (eventName === 'rooms') {
      emitRooms(data || []);
    } else if (eventName === 'status') {
      if (data && data.code) roomCode = String(data.code);
      emitStatus((data && data.text) || '', !!(data && data.ok));
    } else if (eventName === 'connected') {
      mode = 'native';
      connected = true;
      isHost = !!(data && data.isHost);
      if (data && data.code) roomCode = String(data.code);
      sendHello();
      emitStatus(
        isHost ? `Teman bergabung ke Room #${roomCode}! Siap mulai balapan.` : `Terhubung ke Room #${roomCode}! Menunggu Host mulai...`,
        true
      );
    } else if (eventName === 'message') {
      handleIncoming(data);
    } else if (eventName === 'disconnected') {
      handleDisconnect((data && data.reason) || 'Koneksi lawan terputus — digantikan Bot.');
    }
  }

  // --- BROADCAST CHANNEL FALLBACK (untuk 2 tab browser saat preview) ---
  function ensureBroadcastChannel() {
    if (bc || typeof BroadcastChannel === 'undefined') return bc;
    bc = new BroadcastChannel(bcName);
    bc.onmessage = (ev) => {
      const m = ev.data;
      if (!m || m.from === deviceId) return;

      if (m.kind === 'discover' && isHost && !connected && mode === 'bc') {
        broadcastBcBeacon();
      } else if (m.kind === 'beacon') {
        bcRooms[m.from] = {
          code: m.code,
          name: m.name,
          mapId: m.mapId,
          laps: m.laps,
          carId: m.carId,
          color: m.color,
          hostIp: m.from,
          port: 0,
          lastSeenMs: Date.now(),
        };
        pushBcRooms();
      } else if (m.kind === 'join' && isHost && !connected && mode === 'bc' && m.room === roomCode) {
        bcPeerDeviceId = m.from;
        connected = true;
        clearInterval(bcHostTimer);
        bcHostTimer = null;
        bc.postMessage({ kind: 'join-ack', from: deviceId, to: m.from, room: roomCode });
        sendHello();
        emitStatus(`Teman bergabung ke Room #${roomCode}! Siap mulai.`, true);
      } else if (m.kind === 'join-ack' && !isHost && m.to === deviceId && m.room === roomCode) {
        mode = 'bc';
        bcPeerDeviceId = m.from;
        connected = true;
        sendHello();
        emitStatus(`Terhubung ke Room #${roomCode}! Menunggu Host mulai...`, true);
      } else if (m.kind === 'game' && m.room === roomCode && (!m.to || m.to === deviceId)) {
        handleIncoming(m.payload);
      }
    };
    return bc;
  }

  function pushBcRooms() {
    const now = Date.now();
    const list = [];
    Object.keys(bcRooms).forEach((k) => {
      if (now - bcRooms[k].lastSeenMs > 4000) delete bcRooms[k];
      else list.push(bcRooms[k]);
    });
    emitRooms(list);
  }

  let currentBcBeacon = null;
  function broadcastBcBeacon() {
    if (!bc || !currentBcBeacon) return;
    bc.postMessage({ kind: 'beacon', from: deviceId, ...currentBcBeacon });
  }

  // --- API UTAMA ---
  function startDiscovery() {
    if (hasNativeLan()) {
      window.AndroidLan.startScan();
      return;
    }
    const ch = ensureBroadcastChannel();
    if (!ch) return;
    ch.postMessage({ kind: 'discover', from: deviceId });
    if (!bcExpiryTimer) {
      bcExpiryTimer = setInterval(pushBcRooms, 1500);
    }
  }

  function stopDiscovery() {
    if (hasNativeLan()) {
      window.AndroidLan.stopScan();
      return;
    }
    if (bcExpiryTimer) {
      clearInterval(bcExpiryTimer);
      bcExpiryTimer = null;
    }
  }

  function createRoom(mapId, totalLaps) {
    close();
    const me = getLocalPlayerInfo();
    roomCode = generateFourDigitCode();
    isHost = true;
    peerInfo = null;

    if (hasNativeLan()) {
      mode = 'native';
      const ok = window.AndroidLan.hostRoom(roomCode, me.name, mapId, Number(totalLaps) || 3, me.carId, me.color);
      if (!ok) return '';
      return roomCode;
    }

    // Fallback browser 2-tab
    const ch = ensureBroadcastChannel();
    if (!ch) {
      emitStatus('Buka di aplikasi Android pada Wi-Fi yang sama untuk Mabar otomatis.', false);
      return '';
    }
    mode = 'bc';
    currentBcBeacon = {
      code: roomCode,
      name: me.name,
      mapId,
      laps: Number(totalLaps) || 3,
      carId: me.carId,
      color: me.color,
    };
    broadcastBcBeacon();
    bcHostTimer = setInterval(broadcastBcBeacon, 900);
    emitStatus(`Room #${roomCode} siap! Menunggu teman bergabung...`, true);
    return roomCode;
  }

  function updateHostRoom(mapId, totalLaps) {
    if (!isHost || connected) return;
    const me = getLocalPlayerInfo();
    if (hasNativeLan() && mode === 'native') {
      window.AndroidLan.updateHostInfo(mapId, Number(totalLaps) || 3, me.name, me.carId, me.color);
    } else if (mode === 'bc' && currentBcBeacon) {
      currentBcBeacon.mapId = mapId;
      currentBcBeacon.laps = Number(totalLaps) || 3;
      currentBcBeacon.name = me.name;
      currentBcBeacon.carId = me.carId;
      currentBcBeacon.color = me.color;
      broadcastBcBeacon();
    }
  }

  function joinRoom(roomObj) {
    if (!roomObj) return false;
    close();
    roomCode = String(roomObj.code || '').replace(/\D/g, '').slice(0, 4);
    isHost = false;
    peerInfo = null;

    if (hasNativeLan()) {
      mode = 'native';
      window.AndroidLan.joinRoomByIp(roomObj.hostIp, Number(roomObj.port) || 45679, roomCode);
      return true;
    }

    const ch = ensureBroadcastChannel();
    if (!ch) return false;
    mode = 'bc';
    ch.postMessage({ kind: 'join', from: deviceId, room: roomCode });
    emitStatus(`Menghubungkan ke Room #${roomCode}...`, true);
    return true;
  }

  function joinByCode(codeInput) {
    const clean = String(codeInput || '').replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      emitStatus('Masukkan tepat 4 angka kode room.', false);
      return false;
    }
    const found = discoveredRooms.find((r) => String(r.code) === clean);
    if (found) {
      return joinRoom(found);
    }

    close();
    roomCode = clean;
    isHost = false;
    peerInfo = null;

    if (hasNativeLan()) {
      mode = 'native';
      window.AndroidLan.joinByCode(clean);
      return true;
    }

    emitStatus(`Room #${clean} tidak ditemukan. Pastikan Host sudah buat room.`, false);
    return false;
  }

  function sendStartRace(mapId, totalLaps, botCount, botDifficulty) {
    const seed = Math.floor(Math.random() * 999999);
    const localPlayer = getLocalPlayerInfo();
    const msg = {
      type: 'start',
      mapId,
      totalLaps,
      seed,
      botCount,
      botDifficulty,
      hostPlayer: localPlayer,
      peerPlayer: peerInfo || { name: 'Lawan LAN', carId: 'sedan', color: '#0ea5e9' },
    };
    sendMessage(msg);
    return msg;
  }

  function sendLocalState(racer, nowMs) {
    if (!connected) return;
    if (nowMs - lastSendMs < 65) return;
    lastSendMs = nowMs;
    sendMessage({
      type: 'state',
      x: Number(racer.x.toFixed(2)),
      y: Number(racer.y.toFixed(2)),
      z: Number(racer.z.toFixed(2)),
      yaw: Number(racer.yaw.toFixed(3)),
      speed: Number(racer.speed.toFixed(1)),
      steer: Number((racer.steerAngle || 0).toFixed(2)),
      nitro: racer.isNitro,
      drift: racer.isDrifting,
      brake: racer.isBraking,
      lap: racer.lap,
      finished: racer.finished,
      finishTimeMs: racer.finishTimeMs,
    });
  }

  function close() {
    connected = false;
    isHost = false;
    peerInfo = null;
    bcPeerDeviceId = null;
    currentBcBeacon = null;
    if (bcHostTimer) {
      clearInterval(bcHostTimer);
      bcHostTimer = null;
    }
    if (hasNativeLan()) {
      window.AndroidLan.closeRoom();
    }
    mode = 'none';
  }

  return {
    setCallbacks(cb) { callbacks = { ...callbacks, ...cb }; },
    onNativeEvent,
    startDiscovery,
    stopDiscovery,
    createRoom,
    updateHostRoom,
    joinRoom,
    joinByCode,
    sendStartRace,
    sendLocalState,
    close,
    isConnected: () => connected,
    isHost: () => isHost,
    getPeerInfo: () => peerInfo,
    getRoomCode: () => roomCode,
    getMode: () => mode,
  };
})();
