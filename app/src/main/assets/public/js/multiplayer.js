/* ============================================================================
 * MULTIPLAYER MABAR WI-FI (LAN) — ABRIZAM RACING
 * ============================================================================
 * Mendukung 2 jalur koneksi LAN tanpa server cloud eksternal:
 *  1. WebRTC DataChannel P2P (kode Room / SDP ringkas terkompresi Base64)
 *  2. WebSocket LAN Relay opsional (contoh: ws://192.168.1.10:8080)
 *
 * Host menyinkronkan mapId, totalLaps, dan seed mulai balapan.
 * Jika koneksi lawan terputus di tengah balapan, slot pemain tersebut
 * otomatis digantikan AI Bot agar balapan tetap berjalan mulus!
 * ========================================================================== */

window.AbrizamMultiplayer = (function () {
  let mode = 'none'; // none | webrtc-host | webrtc-client | ws
  let pc = null;
  let dc = null;
  let ws = null;
  let isHost = false;
  let connected = false;
  let roomCode = '';
  let peerInfo = null;
  let lastSendMs = 0;

  let callbacks = {
    onStatus: () => {},
    onStartRace: () => {},
    onPeerState: () => {},
    onPeerDisconnect: () => {},
  };

  function encodeSdp(desc) {
    try {
      const compact = JSON.stringify({ type: desc.type, sdp: desc.sdp });
      return btoa(unescape(encodeURIComponent(compact)));
    } catch (_e) {
      return '';
    }
  }

  function decodeSdp(str) {
    const clean = (str || '').trim();
    const json = decodeURIComponent(escape(atob(clean)));
    return JSON.parse(json);
  }

  function generateShortRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function emitStatus(text, isOk) {
    callbacks.onStatus(text, !!isOk, connected);
  }

  function waitIceComplete(peerConn, timeoutMs) {
    return new Promise((resolve) => {
      if (peerConn.iceGatheringState === 'complete') {
        resolve();
        return;
      }
      const timer = setTimeout(resolve, timeoutMs || 2800);
      peerConn.addEventListener('icegatheringstatechange', () => {
        if (peerConn.iceGatheringState === 'complete') {
          clearTimeout(timer);
          resolve();
        }
      });
    });
  }

  function setupDataChannel(channel) {
    dc = channel;
    dc.onopen = () => {
      connected = true;
      emitStatus('Terhubung via Wi-Fi P2P! Siap mulai balapan.', true);
      sendMessage({
        type: 'hello',
        player: {
          name: window.AbrizamStorage.get().playerName || 'Pembalap',
          carId: window.AbrizamStorage.get().activeCarId,
          color: window.AbrizamStorage.get().carColors[window.AbrizamStorage.get().activeCarId] || '#0ea5e9',
        },
      });
    };
    dc.onmessage = (ev) => {
      handleIncoming(ev.data);
    };
    dc.onclose = () => {
      handleDisconnect('Koneksi lawan terputus — otomatis digantikan Bot.');
    };
    dc.onerror = () => {
      handleDisconnect('Gangguan koneksi DataChannel.');
    };
  }

  function handleDisconnect(reason) {
    const wasConnected = connected;
    connected = false;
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
      emitStatus(`Lawan bergabung: ${peerInfo.name} (${window.ABRIZAM_DATA.getCar(peerInfo.carId).name})`, true);
    } else if (msg.type === 'start') {
      callbacks.onStartRace(msg);
    } else if (msg.type === 'state') {
      callbacks.onPeerState(msg);
    }
  }

  function sendMessage(obj) {
    const payload = JSON.stringify(obj);
    if (dc && dc.readyState === 'open') {
      dc.send(payload);
      return true;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ room: roomCode, ...obj }));
      return true;
    }
    return false;
  }

  // --- HOST: Buat Offer WebRTC ringkas ---
  async function createWebRTCHost(mapId, totalLaps) {
    close();
    if (!window.RTCPeerConnection) {
      emitStatus('Perangkat ini tidak mendukung WebRTC. Gunakan mode WebSocket LAN.', false);
      return '';
    }
    mode = 'webrtc-host';
    isHost = true;
    roomCode = generateShortRoomCode();
    peerInfo = null;

    // Tanpa server STUN eksternal (murni kandidat host lokal Wi-Fi LAN)
    pc = new RTCPeerConnection({ iceServers: [] });
    pc.onconnectionstatechange = () => {
      if (pc && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')) {
        handleDisconnect('Pemain lawan terputus — digantikan Bot.');
      }
    };

    const channel = pc.createDataChannel('abrizam-lan', { ordered: false, maxRetransmits: 0 });
    setupDataChannel(channel);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIceComplete(pc, 2600);

    emitStatus(`Room ${roomCode} siap (${mapId.toUpperCase()} • ${totalLaps} Lap). Kirim kode offer ke lawan.`, true);
    return encodeSdp(pc.localDescription);
  }

  // --- HOST: Terima Answer dari Client ---
  async function acceptWebRTCAnswer(answerCode) {
    if (!pc || !isHost) {
      emitStatus('Buat room terlebih dahulu.', false);
      return false;
    }
    try {
      const desc = decodeSdp(answerCode);
      await pc.setRemoteDescription(new RTCSessionDescription(desc));
      emitStatus('Menyelesaikan sambungan P2P...', true);
      return true;
    } catch (_e) {
      emitStatus('Kode Answer tidak valid. Pastikan salin penuh.', false);
      return false;
    }
  }

  // --- CLIENT: Terima Offer dari Host & buat Answer ---
  async function joinWebRTCOffer(offerCode) {
    close();
    if (!window.RTCPeerConnection) {
      emitStatus('Perangkat tidak mendukung WebRTC.', false);
      return '';
    }
    mode = 'webrtc-client';
    isHost = false;
    peerInfo = null;

    try {
      const offerDesc = decodeSdp(offerCode);
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.ondatachannel = (ev) => setupDataChannel(ev.channel);
      pc.onconnectionstatechange = () => {
        if (pc && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')) {
          handleDisconnect('Koneksi ke Host terputus — digantikan Bot.');
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIceComplete(pc, 2600);

      emitStatus('Kode Answer dibuat! Kirim kembali ke Host untuk tersambung.', true);
      return encodeSdp(pc.localDescription);
    } catch (_e) {
      emitStatus('Kode Offer tidak valid. Periksa kembali kode dari Host.', false);
      return '';
    }
  }

  // --- OPSIONAL: Koneksi WebSocket LAN Relay ---
  function connectWebSocket(url, customRoom, asHost) {
    close();
    const cleanUrl = (url || '').trim();
    if (!cleanUrl.startsWith('ws://') && !cleanUrl.startsWith('wss://')) {
      emitStatus('URL relay harus diawali ws:// atau wss:// (contoh: ws://192.168.1.10:8080)', false);
      return false;
    }
    mode = 'ws';
    isHost = !!asHost;
    roomCode = (customRoom || '').trim().toUpperCase() || generateShortRoomCode();
    emitStatus(`Menghubungkan ke ${cleanUrl} (Room ${roomCode})...`, false);

    try {
      ws = new WebSocket(cleanUrl);
    } catch (_e) {
      emitStatus('Gagal membuka koneksi WebSocket LAN.', false);
      return false;
    }

    ws.onopen = () => {
      connected = true;
      sendMessage({
        type: 'hello',
        player: {
          name: window.AbrizamStorage.get().playerName || 'Pembalap',
          carId: window.AbrizamStorage.get().activeCarId,
          color: window.AbrizamStorage.get().carColors[window.AbrizamStorage.get().activeCarId] || '#0ea5e9',
        },
      });
      emitStatus(`Terhubung ke Relay LAN • Room ${roomCode}`, true);
    };
    ws.onmessage = (ev) => handleIncoming(ev.data);
    ws.onerror = () => handleDisconnect('Tidak dapat menjangkau server relay LAN.');
    ws.onclose = () => handleDisconnect('Koneksi relay LAN ditutup.');
    return true;
  }

  // Host memulai balapan & menyinkronkan mapId, totalLaps, serta seed mulai
  function sendStartRace(mapId, totalLaps, botCount, botDifficulty) {
    const seed = Math.floor(Math.random() * 999999);
    const localPlayer = {
      name: window.AbrizamStorage.get().playerName || 'Host',
      carId: window.AbrizamStorage.get().activeCarId,
      color: window.AbrizamStorage.get().carColors[window.AbrizamStorage.get().activeCarId] || '#ef4444',
    };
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

  // Kirim telemetri posisi lokal secara hemat bandwidth (~15 Hz)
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
    peerInfo = null;
    if (dc) {
      try { dc.close(); } catch (_e) {}
      dc = null;
    }
    if (pc) {
      try { pc.close(); } catch (_e) {}
      pc = null;
    }
    if (ws) {
      try { ws.close(); } catch (_e) {}
      ws = null;
    }
    mode = 'none';
    isHost = false;
  }

  return {
    setCallbacks(cb) { callbacks = { ...callbacks, ...cb }; },
    createWebRTCHost,
    acceptWebRTCAnswer,
    joinWebRTCOffer,
    connectWebSocket,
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
