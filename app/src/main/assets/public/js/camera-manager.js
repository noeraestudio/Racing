/* ============================================================================
 * SISTEM KAMERA LENGKAP (BALAPAN & REPLAY) — ABRIZAM RACING
 * ============================================================================
 * Mode Kamera Balapan:
 *  - chase     : Kamera Belakang (default, jarak Dekat / Normal / Jauh)
 *  - hood      : Kamera Kap Mesin (perspektif kencang)
 *  - cockpit   : Kamera Kokpit / Dashboard
 *  - cinematic : Kamera Sinematik / Orbit drone ringan
 *
 * Mode Kamera Replay:
 *  - chase     : Mengikuti mobil fokus
 *  - broadcast : Sudut TV dinamis pinggir sirkuit
 *  - orbit     : Bebas putar (drag sentuh / mouse) mengelilingi mobil fokus
 * ========================================================================== */

window.AbrizamCamera = (function () {
  const MODES = ['close', 'chase', 'topdown', 'hood', 'cockpit', 'cinematic'];
  const MODE_LABELS = {
    close: 'Dekat',
    chase: 'Belakang',
    topdown: 'Atas',
    hood: 'Kap Mesin',
    cockpit: 'Kokpit',
    cinematic: 'Sinematik',
  };
  const REPLAY_MODES = ['chase', 'broadcast', 'orbit'];
  const REPLAY_LABELS = {
    chase: 'Chase',
    broadcast: 'TV Broadcast',
    orbit: 'Orbit Bebas',
  };

  let curPos = new THREE.Vector3(0, 6, -12);
  let curLook = new THREE.Vector3(0, 1, 0);
  let orbitAngle = 0.6;
  let orbitPitch = 0.28;
  let orbitDist = 9.5;
  let cinemaTime = 0;

  // State TV broadcast anchor agar kamera diam lalu berpindah halus tiap beberapa detik
  let broadcastAnchor = null;
  let broadcastSampleIdx = -999;

  function getDistanceParams(distanceKey) {
    if (distanceKey === 'dekat') return { back: 6.2, up: 2.75 };
    if (distanceKey === 'jauh') return { back: 10.6, up: 4.65 };
    return { back: 8.2, up: 3.55 }; // normal
  }

  function cycleMode() {
    const camCfg = window.AbrizamStorage.get().camera;
    const idx = MODES.indexOf(camCfg.mode);
    camCfg.mode = MODES[(idx + 1) % MODES.length];
    window.AbrizamStorage.save();
    return camCfg.mode;
  }

  function adjustOrbit(dx, dy) {
    orbitAngle -= dx * 0.008;
    orbitPitch = Math.max(0.08, Math.min(1.05, orbitPitch + dy * 0.006));
  }

  function snapToRacer(camera, racer) {
    const cfg = window.AbrizamStorage.get().camera;
    const fwdX = Math.sin(racer.yaw);
    const fwdZ = Math.cos(racer.yaw);
    if (cfg.mode === 'topdown') {
      curPos.set(racer.x - fwdX * 7.5, racer.y + 28, racer.z - fwdZ * 7.5);
      curLook.set(racer.x + fwdX * 4, racer.y + 0.5, racer.z + fwdZ * 4);
    } else if (cfg.mode === 'close') {
      curPos.set(racer.x - fwdX * 5.0, racer.y + 2.15, racer.z - fwdZ * 5.0);
      curLook.set(racer.x + fwdX * 8, racer.y + 1.05, racer.z + fwdZ * 8);
    } else {
      curPos.set(racer.x - fwdX * 8.2, racer.y + 3.55, racer.z - fwdZ * 8.2);
      curLook.set(racer.x + fwdX * 6, racer.y + 1.2, racer.z + fwdZ * 6);
    }
    camera.position.copy(curPos);
    camera.lookAt(curLook);
  }

  function updateRaceCamera(camera, racer, dt, isGarageOrMenu) {
    const cfg = window.AbrizamStorage.get().camera;
    const fwdX = Math.sin(racer.yaw);
    const fwdZ = Math.cos(racer.yaw);

    // Tampilkan dasbor hanya saat mode kokpit
    if (racer.mesh && racer.mesh.userData && racer.mesh.userData.dash) {
      racer.mesh.userData.dash.visible = !isGarageOrMenu && cfg.mode === 'cockpit';
    }

    // FOV dinamis saat mengebut / nitro
    const baseFov = Number(cfg.fov) || 68;
    const speedRatio = Math.max(0, Math.min(1.3, Math.abs(racer.speed) / 65));
    const targetFov = baseFov + speedRatio * 10 + (racer.isNitro ? 8 : 0);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
    camera.updateProjectionMatrix();

    // Camera shake saat kecepatan tinggi / nitro / drift
    const shakeAmp =
      (Number(cfg.shake) || 0) *
      (racer.isNitro ? 0.14 : (speedRatio > 0.72 ? (speedRatio - 0.72) * 0.14 : 0));
    const sx = (Math.random() - 0.5) * shakeAmp;
    const sy = (Math.random() - 0.5) * shakeAmp;

    if (cfg.mode === 'hood') {
      const hy = (racer.mesh.userData && racer.mesh.userData.hoodY) || 1.05;
      curPos.set(racer.x + fwdX * 0.75 + sx, racer.y + hy + 0.18 + sy, racer.z + fwdZ * 0.75);
      curLook.set(racer.x + fwdX * 22, racer.y + hy * 0.9, racer.z + fwdZ * 22);
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    if (cfg.mode === 'cockpit') {
      const cp = (racer.mesh.userData && racer.mesh.userData.cockpitPos) || { x: 0, y: 1.15, z: 0.05 };
      const rx = Math.cos(racer.yaw) * cp.x;
      const rz = -Math.sin(racer.yaw) * cp.x;
      curPos.set(
        racer.x + rx + fwdX * cp.z + sx * 0.4,
        racer.y + cp.y + 0.08 + sy * 0.4,
        racer.z + rz + fwdZ * cp.z
      );
      curLook.set(racer.x + fwdX * 24, racer.y + cp.y - 0.12, racer.z + fwdZ * 24);
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    const smoothRate = 2.5 + (Number(cfg.smoothness) || 0.72) * 10.5;
    const alpha = Math.min(1, dt * smoothRate);

    if (cfg.mode === 'cinematic') {
      cinemaTime += dt;
      const dist = getDistanceParams(cfg.distance);
      const sway = Math.sin(cinemaTime * 0.6) * 4.2;
      const rightX = Math.cos(racer.yaw);
      const rightZ = -Math.sin(racer.yaw);
      const targetPos = new THREE.Vector3(
        racer.x - fwdX * (dist.back + 1.5) + rightX * sway,
        racer.y + dist.up + 1.6 + Math.sin(cinemaTime * 0.9) * 0.65,
        racer.z - fwdZ * (dist.back + 1.5) + rightZ * sway
      );
      const targetLook = new THREE.Vector3(racer.x + fwdX * 5, racer.y + 1.0, racer.z + fwdZ * 5);
      curPos.lerp(targetPos, alpha * 0.65);
      curLook.lerp(targetLook, alpha * 0.85);
      camera.position.set(curPos.x + sx, curPos.y + sy, curPos.z);
      camera.lookAt(curLook);
      return;
    }

    if (cfg.mode === 'topdown') {
      const targetPos = new THREE.Vector3(
        racer.x - fwdX * 8.0,
        racer.y + 28 + speedRatio * 5.0,
        racer.z - fwdZ * 8.0
      );
      const targetLook = new THREE.Vector3(
        racer.x + fwdX * 5.5,
        racer.y + 0.5,
        racer.z + fwdZ * 5.5
      );
      curPos.lerp(targetPos, Math.min(1, dt * 7.5));
      curLook.lerp(targetLook, Math.min(1, dt * 10));
      camera.position.set(curPos.x + sx * 0.35, curPos.y + sy * 0.35, curPos.z);
      camera.lookAt(curLook);
      return;
    }

    if (cfg.mode === 'close') {
      const targetPos = new THREE.Vector3(
        racer.x - fwdX * (4.9 + speedRatio * 0.55),
        racer.y + 2.1,
        racer.z - fwdZ * (4.9 + speedRatio * 0.55)
      );
      const targetLook = new THREE.Vector3(
        racer.x + fwdX * 9.0,
        racer.y + 1.05,
        racer.z + fwdZ * 9.0
      );
      curPos.lerp(targetPos, Math.min(1, dt * (smoothRate + 2.5)));
      curLook.lerp(targetLook, Math.min(1, dt * 13));
      camera.position.set(curPos.x + sx, curPos.y + sy, curPos.z);
      camera.lookAt(curLook);
      return;
    }

    // Default: Kamera Belakang (Chase)
    const dist = getDistanceParams(cfg.distance);
    const targetPos = new THREE.Vector3(
      racer.x - fwdX * (dist.back + speedRatio * 1.15),
      racer.y + dist.up,
      racer.z - fwdZ * (dist.back + speedRatio * 1.15)
    );
    const targetLook = new THREE.Vector3(
      racer.x + fwdX * 7.5,
      racer.y + 1.15,
      racer.z + fwdZ * 7.5
    );
    curPos.lerp(targetPos, alpha);
    curLook.lerp(targetLook, Math.min(1, dt * 11));
    camera.position.set(curPos.x + sx, curPos.y + sy, curPos.z);
    camera.lookAt(curLook);
  }

  function updateReplayCamera(camera, racer, track, mode, dt) {
    if (!racer) return;
    const fwdX = Math.sin(racer.yaw);
    const fwdZ = Math.cos(racer.yaw);

    if (racer.mesh && racer.mesh.userData && racer.mesh.userData.dash) {
      racer.mesh.userData.dash.visible = false;
    }

    if (mode === 'orbit') {
      const tx = racer.x + Math.sin(orbitAngle) * Math.cos(orbitPitch) * orbitDist;
      const ty = racer.y + 1.2 + Math.sin(orbitPitch) * orbitDist;
      const tz = racer.z + Math.cos(orbitAngle) * Math.cos(orbitPitch) * orbitDist;
      curPos.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 10));
      curLook.lerp(new THREE.Vector3(racer.x, racer.y + 1.0, racer.z), Math.min(1, dt * 12));
      camera.fov = THREE.MathUtils.lerp(camera.fov, 60, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    if (mode === 'broadcast' && track) {
      const idx = racer.sampleIndex || 0;
      const segment = Math.floor(idx / 24);
      if (!broadcastAnchor || Math.abs(segment - broadcastSampleIdx) >= 1) {
        broadcastSampleIdx = segment;
        const ahead = (idx + 12) % track.totalSamples;
        const s = track.samples[ahead];
        const side = segment % 2 === 0 ? 1 : -1;
        broadcastAnchor = new THREE.Vector3(
          s.pos.x + s.right.x * side * (track.halfWidth + 8.5),
          s.pos.y + 5.8,
          s.pos.z + s.right.z * side * (track.halfWidth + 8.5)
        );
      }
      curPos.lerp(broadcastAnchor, Math.min(1, dt * 3.5));
      curLook.lerp(new THREE.Vector3(racer.x, racer.y + 1.1, racer.z), Math.min(1, dt * 10));
      const dist = curPos.distanceTo(curLook);
      const tvFov = Math.max(36, Math.min(64, 72 - dist * 0.6));
      camera.fov = THREE.MathUtils.lerp(camera.fov, tvFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    // Default replay: chase
    const targetPos = new THREE.Vector3(racer.x - fwdX * 8.6, racer.y + 3.6, racer.z - fwdZ * 8.6);
    const targetLook = new THREE.Vector3(racer.x + fwdX * 5.0, racer.y + 1.2, racer.z + fwdZ * 5.0);
    curPos.lerp(targetPos, Math.min(1, dt * 7));
    curLook.lerp(targetLook, Math.min(1, dt * 10));
    camera.fov = THREE.MathUtils.lerp(camera.fov, 66, Math.min(1, dt * 6));
    camera.updateProjectionMatrix();
    camera.position.copy(curPos);
    camera.lookAt(curLook);
  }

  return {
    MODES,
    MODE_LABELS,
    REPLAY_MODES,
    REPLAY_LABELS,
    cycleMode,
    adjustOrbit,
    snapToRacer,
    updateRaceCamera,
    updateReplayCamera,
  };
})();
