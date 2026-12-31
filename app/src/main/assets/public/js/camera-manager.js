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
  let camYaw = 0;
  let camY = 2.2;
  let orbitAngle = 0.6;
  let orbitPitch = 0.28;
  let orbitDist = 9.5;
  let cinemaTime = 0;

  // State TV broadcast anchor agar kamera diam lalu berpindah halus tiap beberapa detik
  let broadcastAnchor = null;
  let broadcastSampleIdx = -999;

  function expLerp(rate, dt) {
    return 1 - Math.exp(-rate * Math.min(0.05, Math.max(0.001, dt)));
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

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
    camYaw = racer.yaw;
    camY = racer.y;
    const fwdX = Math.sin(camYaw);
    const fwdZ = Math.cos(camYaw);
    if (cfg.mode === 'topdown') {
      curPos.set(racer.x - fwdX * 7.5, racer.y + 28, racer.z - fwdZ * 7.5);
      curLook.set(racer.x + fwdX * 4, racer.y + 0.5, racer.z + fwdZ * 4);
    } else if (cfg.mode === 'close') {
      curPos.set(racer.x - fwdX * 5.2, racer.y + 2.18, racer.z - fwdZ * 5.2);
      curLook.set(racer.x + fwdX * 10, racer.y + 1.1, racer.z + fwdZ * 10);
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

    // Smooth frame-rate-independent FOV (tidak berdenyut saat kamera dekat)
    const baseFov = Number(cfg.fov) || 66;
    const speedRatio = Math.max(0, Math.min(1.25, Math.abs(racer.speed) / 62));
    const fovBoost = cfg.mode === 'close' ? (speedRatio * 4.5 + (racer.isNitro ? 5.0 : 0)) : (speedRatio * 8.5 + (racer.isNitro ? 6.5 : 0));
    const targetFov = baseFov + fovBoost;
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, expLerp(4.2, dt));
    camera.updateProjectionMatrix();

    // Camera shake halus hanya saat nitro atau kecepatan puncak
    const rawShake = Number(cfg.shake) || 0;
    const shakeAmp =
      (cfg.mode === 'close' ? rawShake * 0.45 : rawShake) *
      (racer.isNitro ? 0.09 : (speedRatio > 0.85 ? (speedRatio - 0.85) * 0.08 : 0));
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
        racer.x + rx + fwdX * cp.z + sx * 0.35,
        racer.y + cp.y + 0.08 + sy * 0.35,
        racer.z + rz + fwdZ * cp.z
      );
      curLook.set(racer.x + fwdX * 24, racer.y + cp.y - 0.12, racer.z + fwdZ * 24);
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    // Haluskan yaw & tinggi dengan peluruhan eksponensial (anti lag/berdenyut)
    const yawDiff = wrapAngle(racer.yaw - camYaw);
    const yawRate = 6.0 + (Number(cfg.smoothness) || 0.78) * 9.0;
    camYaw += yawDiff * expLerp(yawRate, dt);
    camY = THREE.MathUtils.lerp(camY, racer.y, expLerp(8.5, dt));
    const smFwdX = Math.sin(camYaw);
    const smFwdZ = Math.cos(camYaw);

    if (cfg.mode === 'topdown') {
      curPos.set(
        racer.x - smFwdX * 7.8 + sx * 0.25,
        camY + 29 + speedRatio * 2.5 + sy * 0.25,
        racer.z - smFwdZ * 7.8
      );
      curLook.set(
        racer.x + smFwdX * 6.0,
        camY + 0.5,
        racer.z + smFwdZ * 6.0
      );
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    if (cfg.mode === 'close') {
      // Jarak tetap terhadap mobil (rigid follow pada yaw halus) agar tidak pernah berdenyut maju-mundur!
      const fixedBack = 5.25;
      curPos.set(
        racer.x - smFwdX * fixedBack + sx,
        camY + 2.18 + sy,
        racer.z - smFwdZ * fixedBack
      );
      curLook.set(
        racer.x + smFwdX * 10.5,
        camY + 1.08,
        racer.z + smFwdZ * 10.5
      );
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    if (cfg.mode === 'cinematic') {
      cinemaTime += dt;
      const dist = getDistanceParams(cfg.distance);
      const sway = Math.sin(cinemaTime * 0.55) * 3.8;
      const rightX = Math.cos(camYaw);
      const rightZ = -Math.sin(camYaw);
      curPos.set(
        racer.x - smFwdX * (dist.back + 1.4) + rightX * sway + sx,
        camY + dist.up + 1.5 + Math.sin(cinemaTime * 0.8) * 0.55 + sy,
        racer.z - smFwdZ * (dist.back + 1.4) + rightZ * sway
      );
      curLook.set(racer.x + smFwdX * 5.5, camY + 1.05, racer.z + smFwdZ * 5.5);
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      return;
    }

    // Default: Kamera Belakang (Chase) dengan jarak stabil
    const dist = getDistanceParams(cfg.distance);
    curPos.set(
      racer.x - smFwdX * (dist.back + 0.35) + sx,
      camY + dist.up + sy,
      racer.z - smFwdZ * (dist.back + 0.35)
    );
    curLook.set(
      racer.x + smFwdX * 8.5,
      camY + 1.15,
      racer.z + smFwdZ * 8.5
    );
    camera.position.copy(curPos);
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
