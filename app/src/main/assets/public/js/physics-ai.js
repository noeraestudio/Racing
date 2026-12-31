/* ============================================================================
 * FISIKA BALAPAN, COLLISION PEMBATAS JALAN & AI BOT — ABRIZAM RACING
 * ============================================================================
 * Mengatur:
 *  - Akselerasi, rem, mundur, drift/rem tangan, nitro boost & isi ulang drift
 *  - Collision pembatas kiri/kanan (memantul ringan & menyusuri dinding;
 *    mobil TIDAK pernah bisa menembus pembatas keluar sirkuit)
 *  - Auto-reset ke tengah jalur jika mobil tersangkut > 3.2 detik
 *  - Validasi checkpoint & hitung lap akurat + deteksi salah arah
 *  - AI Bot dengan 3 level kesulitan (Santai, Menengah, Ngebut)
 * ========================================================================== */

window.AbrizamPhysics = (function () {
  function createRacer(opts) {
    const startPose = opts.startPose;
    const carStats = opts.stats;
    return {
      id: opts.id,
      name: opts.name,
      carId: opts.carId,
      color: opts.color,
      isPlayer: !!opts.isPlayer,
      isBot: !!opts.isBot,
      isRemote: !!opts.isRemote,
      difficulty: opts.difficulty || 'menengah',
      laneOffset: opts.laneOffset !== undefined ? opts.laneOffset : (Math.random() * 6 - 3),
      stats: carStats,
      mesh: opts.mesh,

      // Transform & kinematika
      x: startPose.x,
      y: startPose.y,
      z: startPose.z,
      yaw: startPose.yaw,
      speed: 0,
      vx: 0,
      vz: 0,
      steerAngle: 0,
      driftSlip: 0,

      // Status nitro & efek
      nitro: carStats.nitroCap * 0.75,
      isNitro: false,
      isDrifting: false,
      isBraking: false,
      wrongWay: false,
      stuckTimer: 0,
      crashCooldown: 0,

      // Progres balapan
      sampleIndex: startPose.sampleIndex,
      lap: 1,
      checkpointMask: 0,
      progress: 0,
      totalProgress: 0,
      lapStartMs: 0,
      bestLapMs: null,
      lapTimes: [],
      finished: false,
      finishTimeMs: null,
      position: 1,

      // Untuk smoothing pemain remote LAN
      remoteTarget: null,
    };
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // Hitung input AI Bot berdasarkan waypoint spline di depan
  function computeBotInput(racer, track, allRacers, playerProgress, difficultyCfg) {
    const lookAhead = Math.round(6 + Math.min(8, Math.max(0, racer.speed * 0.12)));
    const targetIdx = (racer.sampleIndex + lookAhead) % track.totalSamples;
    const farIdx = (racer.sampleIndex + lookAhead + 8) % track.totalSamples;
    const s = track.samples[targetIdx];
    const sFar = track.samples[farIdx];

    // Geser jalur sedikit untuk menghindari mobil tepat di depan
    let dynamicLane = racer.laneOffset;
    allRacers.forEach((other) => {
      if (other.id === racer.id) return;
      const dx = other.x - racer.x;
      const dz = other.z - racer.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < 90 && distSq > 1) {
        const forwardX = Math.sin(racer.yaw);
        const forwardZ = Math.cos(racer.yaw);
        const ahead = dx * forwardX + dz * forwardZ;
        if (ahead > 0 && ahead < 10) {
          dynamicLane += (other.laneOffset > racer.laneOffset ? -2.4 : 2.4);
        }
      }
    });
    const maxSafeLane = track.halfWidth * 0.65;
    dynamicLane = Math.max(-maxSafeLane, Math.min(maxSafeLane, dynamicLane));

    const tx = s.pos.x + s.right.x * dynamicLane;
    const tz = s.pos.z + s.right.z * dynamicLane;
    const desiredYaw = Math.atan2(tx - racer.x, tz - racer.z);
    const angleDiff = wrapAngle(desiredYaw - racer.yaw);

    // Deteksi tikungan tajam dari perubahan tangent
    const curTan = track.samples[racer.sampleIndex].tan;
    const curveSharpness = 1 - (curTan.x * sFar.tan.x + curTan.z * sFar.tan.z);

    // Rubber-banding halus agar balapan tetap seru
    let rubberMult = 1.0;
    if (playerProgress !== null && playerProgress !== undefined) {
      const gap = racer.totalProgress - playerProgress;
      if (gap > 0.25) rubberMult = 1.0 - difficultyCfg.rubberBand;
      else if (gap < -0.25) rubberMult = 1.0 + difficultyCfg.rubberBand;
    }

    const steer = Math.max(-1, Math.min(1, angleDiff * 2.4 * difficultyCfg.steerGain));
    const speedCap = racer.stats.topSpeed * difficultyCfg.speedMult * rubberMult;
    const shouldBrake = curveSharpness > 0.28 && racer.speed > speedCap * 0.62;
    const drift = curveSharpness > 0.36 && racer.speed > 26 && Math.abs(angleDiff) > 0.24;
    const gas = shouldBrake ? 0.2 : (racer.speed < speedCap ? 1.0 : 0.72);
    const nitro =
      racer.nitro > 35 &&
      curveSharpness < 0.08 &&
      Math.abs(angleDiff) < 0.14 &&
      Math.random() < difficultyCfg.nitroChance * 0.04;

    return {
      steer,
      gas,
      brake: shouldBrake ? 0.6 : 0,
      drift,
      nitro,
      reset: false,
    };
  }

  // Reset mobil ke tengah lintasan pada posisi aman terdekat
  function resetRacerToTrack(racer, track) {
    const q = track.queryNearest(racer.x, racer.z, racer.sampleIndex);
    const s = q.sample;
    racer.x = s.pos.x;
    racer.y = s.pos.y;
    racer.z = s.pos.z;
    racer.yaw = s.yaw;
    racer.speed = 0;
    racer.vx = 0;
    racer.vz = 0;
    racer.driftSlip = 0;
    racer.stuckTimer = 0;
    racer.wrongWay = false;
  }

  // Update fisika satu mobil untuk satu langkah dt
  function stepRacer(racer, input, track, dt, raceTimeMs, totalLaps, hooks) {
    if (racer.crashCooldown > 0) racer.crashCooldown -= dt;

    // Jika mobil dikendalikan pemain LAN remote, interpolasi halus ke state jaringan
    if (racer.isRemote && racer.remoteTarget) {
      const rt = racer.remoteTarget;
      racer.x = THREE.MathUtils.lerp(racer.x, rt.x, Math.min(1, dt * 14));
      racer.y = THREE.MathUtils.lerp(racer.y, rt.y, Math.min(1, dt * 14));
      racer.z = THREE.MathUtils.lerp(racer.z, rt.z, Math.min(1, dt * 14));
      const dYaw = wrapAngle(rt.yaw - racer.yaw);
      racer.yaw += dYaw * Math.min(1, dt * 14);
      racer.speed = rt.speed;
      racer.steerAngle = rt.steer || 0;
      racer.isNitro = !!rt.nitro;
      racer.isDrifting = !!rt.drift;
      racer.isBraking = !!rt.brake;
      racer.lap = rt.lap || racer.lap;
      racer.finished = !!rt.finished;
      if (rt.finishTimeMs) racer.finishTimeMs = rt.finishTimeMs;
      updateTrackProgress(racer, track, raceTimeMs, totalLaps, hooks);
      syncMesh(racer, dt);
      return;
    }

    if (input.reset && !racer.finished) {
      resetRacerToTrack(racer, track);
      if (hooks && hooks.onReset) hooks.onReset(racer);
      syncMesh(racer, dt);
      return;
    }

    const qBefore = track.queryNearest(racer.x, racer.z, racer.sampleIndex);
    const onOffroad = Math.abs(qBefore.lateral) > qBefore.halfRoad;
    const mapGrip = track.mapConfig.roadGrip;
    const effectiveGrip = racer.stats.grip * mapGrip * (onOffroad ? 0.85 : 1.0);

    const gas = Math.max(0, Math.min(1, input.gas || 0));
    const brake = Math.max(0, Math.min(1, input.brake || 0));
    const rawSteer = Math.max(-1, Math.min(1, input.steer || 0));
    const wantDrift = !!input.drift && racer.speed > 14;
    const wantNitro = !!input.nitro && racer.nitro > 2 && gas > 0.05 && !racer.finished;

    racer.isNitro = wantNitro;
    racer.isDrifting = wantDrift && Math.abs(rawSteer) > 0.12;
    racer.isBraking = brake > 0.1 && racer.speed > 2;

    // Konsumsi / isi ulang Nitro
    if (wantNitro) {
      racer.nitro = Math.max(0, racer.nitro - dt * 28);
    } else if (racer.isDrifting) {
      racer.nitro = Math.min(racer.stats.nitroCap, racer.nitro + dt * 16);
    } else {
      racer.nitro = Math.min(racer.stats.nitroCap, racer.nitro + dt * 2.2);
    }

    // Batas kecepatan efektif (naik saat nitro)
    const maxSpeed =
      (racer.stats.topSpeed + (wantNitro ? racer.stats.nitroPower : 0)) *
      (onOffroad ? track.mapConfig.offroadDrag : 1.0);

    // Akselerasi & Rem / Mundur
    const fwdX = Math.sin(racer.yaw);
    const fwdZ = Math.cos(racer.yaw);
    const rightX = Math.cos(racer.yaw);
    const rightZ = -Math.sin(racer.yaw);

    if (gas > 0) {
      const accelBoost = wantNitro ? 1.55 : 1.0;
      racer.speed += racer.stats.accel * gas * accelBoost * dt;
    }
    if (brake > 0) {
      if (racer.speed > 1.5) {
        racer.speed -= racer.stats.brake * brake * dt;
      } else {
        // Mundur
        racer.speed -= racer.stats.accel * 0.55 * brake * dt;
      }
    }

    // Hambatan gulir & udara
    const dragFactor = onOffroad ? 0.962 : (gas > 0 ? 0.994 : 0.976);
    racer.speed *= Math.pow(dragFactor, dt * 60);
    if (wantDrift) {
      racer.speed *= Math.pow(0.991, dt * 60);
    }
    racer.speed = Math.max(-18, Math.min(maxSpeed, racer.speed));

    // Kemudi responsif (dibalik saat mundur)
    racer.steerAngle = THREE.MathUtils.lerp(racer.steerAngle, rawSteer, Math.min(1, dt * 12));
    const speedFactor = Math.min(1, Math.abs(racer.speed) / 14);
    const highSpeedDamp = 1 / (1 + Math.abs(racer.speed) * 0.011);
    const dirSign = racer.speed >= -0.5 ? 1 : -1;
    const driftTurnMult = racer.isDrifting ? 1.38 : 1.0;
    // Catatan: karena depan = +Z, putar kiri = +yaw (sejalan dengan THREE.js right-handed)
    racer.yaw += -racer.steerAngle * racer.stats.handling * speedFactor * highSpeedDamp * driftTurnMult * dirSign * dt;

    // Proyeksi kecepatan ke vektor arah + slip lateral untuk drift yang mulus
    const targetVx = Math.sin(racer.yaw) * racer.speed;
    const targetVz = Math.cos(racer.yaw) * racer.speed;
    const blendGrip = racer.isDrifting
      ? Math.min(1, dt * (2.6 + effectiveGrip * 1.1))
      : Math.min(1, dt * (6.8 + effectiveGrip * 4.2));

    racer.vx = THREE.MathUtils.lerp(racer.vx, targetVx, blendGrip);
    racer.vz = THREE.MathUtils.lerp(racer.vz, targetVz, blendGrip);

    // Hitung besar slip lateral untuk efek asap drift
    racer.driftSlip = Math.abs(racer.vx * rightX + racer.vz * rightZ);

    // Pindahkan posisi mobil
    racer.x += racer.vx * dt;
    racer.z += racer.vz * dt;

    // --- COLLISION PEMBATAS JALAN KIRI & KANAN (WAJIB ANTI KELUAR JALUR) ---
    const q = track.queryNearest(racer.x, racer.z, qBefore.index);
    const maxLat = q.maxLateral;
    if (Math.abs(q.lateral) > maxLat) {
      const side = Math.sign(q.lateral);
      const excess = Math.abs(q.lateral) - maxLat;
      const s = q.sample;

      // Dorong mobil tepat kembali ke sisi dalam pembatas
      racer.x -= s.right.x * side * (excess + 0.08);
      racer.z -= s.right.z * side * (excess + 0.08);

      // Hitung kecepatan menabrak dinding vs menyusuri dinding
      const vNormal = racer.vx * s.right.x + racer.vz * s.right.z;
      const vTangent = racer.vx * s.tan.x + racer.vz * s.tan.z;

      if (vNormal * side > 0) {
        const impact = Math.abs(vNormal);
        // Pantul ringan menjauh dari dinding & geser mulus menyusuri pembatas
        const bounce = -side * Math.min(6.0, impact * 0.32 + 1.8);
        const keepTangential = vTangent * 0.88;
        racer.vx = s.tan.x * keepTangential + s.right.x * bounce;
        racer.vz = s.tan.z * keepTangential + s.right.z * bounce;
        racer.speed *= 0.86;

        // Arahkan sedikit yaw sejajar lintasan agar tidak menusuk dinding terus
        const tangentYaw = Math.atan2(s.tan.x, s.tan.z);
        const diff = wrapAngle(tangentYaw - racer.yaw);
        if (Math.abs(diff) < Math.PI * 0.65) {
          racer.yaw += diff * 0.22;
        }

        if (impact > 4.5 && racer.crashCooldown <= 0) {
          racer.crashCooldown = 0.28;
          if (hooks && hooks.onCrash) hooks.onCrash(racer, Math.min(1, impact / 22));
        }
      }
    }

    // Ikuti ketinggian permukaan track (mulus)
    racer.y = THREE.MathUtils.lerp(racer.y, q.y, Math.min(1, dt * 16));

    // Deteksi salah arah
    const dotTan = fwdX * q.sample.tan.x + fwdZ * q.sample.tan.z;
    racer.wrongWay = racer.speed > 5 && dotTan < -0.45 && !racer.finished;

    // Deteksi mobil tersangkut -> otomatis reset ke tengah jalur
    if (!racer.finished && gas > 0.3 && Math.abs(racer.speed) < 3.2 && Math.abs(q.lateral) > maxLat * 0.82) {
      racer.stuckTimer += dt;
      if (racer.stuckTimer > 3.2) {
        resetRacerToTrack(racer, track);
        if (hooks && hooks.onAutoReset) hooks.onAutoReset(racer);
      }
    } else {
      racer.stuckTimer = Math.max(0, racer.stuckTimer - dt * 1.5);
    }

    // Update progres checkpoint & lap
    updateTrackProgress(racer, track, raceTimeMs, totalLaps, hooks);
    syncMesh(racer, dt);
  }

  function updateTrackProgress(racer, track, raceTimeMs, totalLaps, hooks) {
    const prevIdx = racer.sampleIndex;
    const q = track.queryNearest(racer.x, racer.z, prevIdx);
    const curIdx = q.index;
    racer.sampleIndex = curIdx;

    // Tandai checkpoint jika melewati dekat indeks checkpoint
    track.checkpointIndices.forEach((cpIdx, bit) => {
      const d = Math.abs(curIdx - cpIdx);
      if (d < 12) {
        racer.checkpointMask |= (1 << bit);
      }
    });

    const allMask = (1 << track.checkpointIndices.length) - 1;
    // Lewat garis start/finish (wrap dari indeks besar ke indeks kecil)
    if (prevIdx > track.totalSamples * 0.78 && curIdx < track.totalSamples * 0.22) {
      if (racer.checkpointMask === allMask) {
        const lapDuration = raceTimeMs - racer.lapStartMs;
        racer.lapTimes.push(lapDuration);
        if (!racer.bestLapMs || lapDuration < racer.bestLapMs) {
          racer.bestLapMs = lapDuration;
        }
        racer.lapStartMs = raceTimeMs;
        racer.checkpointMask = 0;

        if (racer.lap >= totalLaps && !racer.finished) {
          racer.finished = true;
          racer.finishTimeMs = raceTimeMs;
          if (hooks && hooks.onFinish) hooks.onFinish(racer);
        } else if (!racer.finished) {
          racer.lap += 1;
          if (hooks && hooks.onLap) hooks.onLap(racer);
        }
      }
    }

    racer.progress = curIdx / track.totalSamples;
    // Agar grid start tepat di belakang garis tidak melompat ke lap +1
    let adjustedProgress = racer.progress;
    if (racer.lap === 1 && racer.checkpointMask === 0 && curIdx > track.totalSamples * 0.7) {
      adjustedProgress = racer.progress - 1.0;
    }
    racer.totalProgress = racer.finished
      ? totalLaps + 1 + (10000000 - (racer.finishTimeMs || 0)) / 10000000
      : (racer.lap - 1) + adjustedProgress;
  }

  // Tabrakan antar mobil (saling dorong halus, tidak saling tembus)
  function resolveCarCollisions(racers, hooks) {
    const minDist = 2.65;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.001 && d2 < minDistSq) {
          const dist = Math.sqrt(d2);
          const overlap = (minDist - dist) * 0.52;
          const nx = dx / dist;
          const nz = dz / dist;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          // Transfer impuls ringan
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const sepVel = rvx * nx + rvz * nz;
          if (sepVel < 0) {
            const jImp = -sepVel * 0.45;
            a.vx -= nx * jImp;
            a.vz -= nz * jImp;
            b.vx += nx * jImp;
            b.vz += nz * jImp;
            if ((a.isPlayer || b.isPlayer) && Math.abs(sepVel) > 5) {
              const p = a.isPlayer ? a : b;
              if (p.crashCooldown <= 0) {
                p.crashCooldown = 0.28;
                if (hooks && hooks.onCrash) hooks.onCrash(p, Math.min(0.85, Math.abs(sepVel) / 20));
              }
            }
          }
        }
      }
    }
  }

  // Hitung peringkat 1..N secara real-time
  function updateStandings(racers) {
    const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
    sorted.forEach((r, idx) => {
      r.position = idx + 1;
    });
    return sorted;
  }

  function syncMesh(racer, dt) {
    if (!racer.mesh) return;
    racer.mesh.position.set(racer.x, racer.y, racer.z);
    racer.mesh.rotation.y = racer.yaw;
    if (racer.mesh.userData && racer.mesh.userData.setVisuals) {
      racer.mesh.userData.setVisuals(racer.speed, racer.steerAngle, racer.isNitro, racer.isBraking, dt);
    }
  }

  return {
    createRacer,
    computeBotInput,
    resetRacerToTrack,
    stepRacer,
    resolveCarCollisions,
    updateStandings,
    syncMesh,
  };
})();
