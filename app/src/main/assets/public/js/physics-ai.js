/* ============================================================================
 * FISIKA BALAPAN, COLLISION PEMBATAS JALAN & AI BOT — ABRIZAM RACING
 * ============================================================================
 * PERBAIKAN AI BOT:
 *  - Tanda kemudi bot diperbaiki (sebelumnya terbalik sehingga bot berbelok
 *    ke luar pembatas & wrong-way!).
 *  - Bot menjaga posisi aman jauh dari pembatas kiri/kanan, tidak pernah
 *    berhenti diam di pinggir, serta otomatis pulih jika tersangkut > 1.6 detik.
 *  - Anti wrong-way otomatis untuk bot: jika arah berlawanan > 1.2 detik,
 *    bot langsung diluruskan kembali ke arah spline lintasan.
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

      // Status nitro, item & lompat (mulai 0 — harus ambil item Turbo di jalan!)
      nitro: 0,
      isNitro: false,
      isDrifting: false,
      isBraking: false,
      heldItem: null,
      shieldTimer: 0,
      spinTimer: 0,
      boostTimer: 0,
      empSlowTimer: 0,
      vy: 0,
      airborne: false,
      jumpCooldown: 0,
      onShortcut: false,
      wrongWay: false,
      wrongWayTimer: 0,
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
    const qNow = track.queryNearest(racer.x, racer.z, racer.sampleIndex);
    const lookAhead = Math.round(5 + Math.min(9, Math.max(0, racer.speed * 0.14)));
    const targetIdx = (qNow.index + lookAhead) % track.totalSamples;
    const farIdx = (qNow.index + lookAhead + 9) % track.totalSamples;
    const s = track.samples[targetIdx];
    const sFar = track.samples[farIdx];

    // Geser jalur aman jauh dari pembatas jalan
    const maxSafeLane = track.halfWidth * 0.56;
    let dynamicLane = Math.max(-maxSafeLane, Math.min(maxSafeLane, racer.laneOffset));

    // Jika terlalu dekat dinding, arahkan balik ke tengah jalur
    if (Math.abs(qNow.lateral) > qNow.maxLateral * 0.55) {
      dynamicLane = -Math.sign(qNow.lateral) * Math.min(2.5, maxSafeLane * 0.4);
    }

    // Hindari mobil tepat di depan (gentle overtake)
    const fwdX = Math.sin(racer.yaw);
    const fwdZ = Math.cos(racer.yaw);
    allRacers.forEach((other) => {
      if (other.id === racer.id) return;
      const dx = other.x - racer.x;
      const dz = other.z - racer.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < 85 && distSq > 0.5) {
        const ahead = dx * fwdX + dz * fwdZ;
        if (ahead > 0.5 && ahead < 9.5) {
          const otherLat = track.queryNearest(other.x, other.z, other.sampleIndex).lateral;
          dynamicLane += (otherLat >= qNow.lateral ? -2.6 : 2.6);
        }
      }
    });
    dynamicLane = Math.max(-maxSafeLane, Math.min(maxSafeLane, dynamicLane));

    const tx = s.pos.x + s.right.x * dynamicLane;
    const tz = s.pos.z + s.right.z * dynamicLane;
    const desiredYaw = Math.atan2(tx - racer.x, tz - racer.z);
    const angleDiff = wrapAngle(desiredYaw - racer.yaw);

    // Deteksi tikungan tajam dari perubahan tangent
    const curTan = track.samples[qNow.index].tan;
    const curveSharpness = 1 - (curTan.x * sFar.tan.x + curTan.z * sFar.tan.z);

    // Rubber-banding halus agar 8 bot selalu kompetitif & ramai
    let rubberMult = 1.0;
    if (playerProgress !== null && playerProgress !== undefined) {
      const gap = racer.totalProgress - playerProgress;
      if (gap > 0.22) rubberMult = 1.0 - difficultyCfg.rubberBand;
      else if (gap < -0.22) rubberMult = 1.0 + difficultyCfg.rubberBand;
    }

    // PENTING: Dalam sistem Three.js (+Z depan, kanan = -X), belok kiri = +yaw (steer = -1)
    // dan belok kanan = -yaw (steer = +1). Karena yaw += -steer, maka steer HARUS = -angleDiff!
    const steer = Math.max(-1, Math.min(1, -angleDiff * 2.7 * difficultyCfg.steerGain));

    const speedCap = racer.stats.topSpeed * difficultyCfg.speedMult * rubberMult;
    const shouldSlow = curveSharpness > 0.34 && racer.speed > speedCap * 0.68;
    const drift = curveSharpness > 0.42 && racer.speed > 24 && Math.abs(angleDiff) > 0.28;

    // Bot tidak pernah berhenti penuh di tengah atau pinggir jalan
    const gas = shouldSlow ? 0.42 : (racer.speed < speedCap ? 1.0 : 0.78);
    const brake = shouldSlow && racer.speed > speedCap * 0.85 ? 0.35 : 0;
    const nitro =
      racer.nitro > 35 &&
      curveSharpness < 0.08 &&
      Math.abs(angleDiff) < 0.14 &&
      Math.random() < difficultyCfg.nitroChance * 0.05;

    return {
      steer,
      gas,
      brake,
      drift,
      nitro,
      reset: false,
    };
  }

  // Reset mobil ke tengah lintasan menghadap arah benar
  function resetRacerToTrack(racer, track) {
    const q = track.queryNearest(racer.x, racer.z, racer.sampleIndex);
    const s = q.sample;
    racer.x = s.pos.x;
    racer.y = s.pos.y;
    racer.z = s.pos.z;
    racer.yaw = s.yaw;
    racer.speed = racer.isBot ? 10 : 0;
    racer.vx = Math.sin(s.yaw) * racer.speed;
    racer.vz = Math.cos(s.yaw) * racer.speed;
    racer.driftSlip = 0;
    racer.stuckTimer = 0;
    racer.wrongWayTimer = 0;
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

    if (racer.shieldTimer > 0) racer.shieldTimer = Math.max(0, racer.shieldTimer - dt);
    if (racer.boostTimer > 0) racer.boostTimer = Math.max(0, racer.boostTimer - dt);
    if (racer.empSlowTimer > 0) racer.empSlowTimer = Math.max(0, racer.empSlowTimer - dt);
    if (racer.jumpCooldown > 0) racer.jumpCooldown = Math.max(0, racer.jumpCooldown - dt);

    const qBefore = track.queryNearest(racer.x, racer.z, racer.sampleIndex);
    const onOffroad = !qBefore.onShortcut && Math.abs(qBefore.lateral) > qBefore.halfRoad;
    const mapGrip = track.mapConfig.roadGrip;
    const effectiveGrip = racer.stats.grip * mapGrip * (onOffroad ? 0.85 : 1.0);

    // Notifikasi masuk jalan pintas
    if (qBefore.onShortcut && !racer.onShortcut) {
      racer.onShortcut = true;
      if (racer.isPlayer && hooks && hooks.onShortcut) hooks.onShortcut(racer);
    } else if (!qBefore.onShortcut) {
      racer.onShortcut = false;
    }

    const gas = Math.max(0, Math.min(1, input.gas || 0));
    const brake = Math.max(0, Math.min(1, input.brake || 0));
    const rawSteer = Math.max(-1, Math.min(1, input.steer || 0));
    const wantDrift = !!input.drift && racer.speed > 14;
    const superBoost = racer.boostTimer > 0;
    const wantNitro = (superBoost || (!!input.nitro && racer.nitro > 1)) && !racer.finished;

    racer.isNitro = wantNitro;
    racer.isDrifting = wantDrift && Math.abs(rawSteer) > 0.12;
    racer.isBraking = brake > 0.1 && racer.speed > 2;

    // Efek tergelincir minyak / bom / EMP
    let spinSteer = 0;
    if (racer.spinTimer > 0) {
      racer.spinTimer = Math.max(0, racer.spinTimer - dt);
      spinSteer = Math.sin(racer.spinTimer * 18) * 1.1;
    }

    // Konsumsi Nitro (hanya terisi dari item Turbo di jalan, bonus Boost, atau mendarat dari Jump Ramp!)
    if (superBoost) {
      racer.nitro = racer.stats.nitroCap;
    } else if (wantNitro) {
      racer.nitro = Math.max(0, racer.nitro - dt * 24);
    }

    // Batas kecepatan efektif (naik saat nitro / turbo super, turun saat EMP)
    const empMult = racer.empSlowTimer > 0 ? 0.62 : 1.0;
    const shortcutBoost = racer.onShortcut ? 1.08 : 1.0;
    const maxSpeed =
      (racer.stats.topSpeed + (wantNitro ? racer.stats.nitroPower + (superBoost ? 10 : 0) : 0)) *
      (onOffroad ? track.mapConfig.offroadDrag : 1.0) * empMult * shortcutBoost;

    // Akselerasi & Rem / Mundur
    const rightX = -Math.cos(racer.yaw);
    const rightZ = Math.sin(racer.yaw);

    if (gas > 0 || wantNitro) {
      const throttle = wantNitro ? Math.max(gas, 0.92) : gas;
      const accelBoost = wantNitro ? 1.65 : 1.0;
      racer.speed += racer.stats.accel * throttle * accelBoost * dt;
    }
    if (brake > 0) {
      if (racer.speed > (racer.isBot ? 6.0 : 1.5)) {
        racer.speed -= racer.stats.brake * brake * dt;
      } else if (!racer.isBot) {
        // Hanya pemain yang bisa mundur
        racer.speed -= racer.stats.accel * 0.55 * brake * dt;
      }
    }

    // Hambatan gulir & udara
    const dragFactor = onOffroad ? 0.962 : (gas > 0 ? 0.994 : 0.976);
    racer.speed *= Math.pow(dragFactor, dt * 60);
    if (wantDrift) {
      racer.speed *= Math.pow(0.991, dt * 60);
    }
    racer.speed = Math.max(racer.isBot ? 2.5 : -18, Math.min(maxSpeed, racer.speed));

    // Kemudi ringan, lincah & langsung merespons tanpa terasa berat
    const steerRate = racer.isBot ? 13 : 18.5;
    const effectiveSteer = Math.max(-1.2, Math.min(1.2, rawSteer + spinSteer));
    racer.steerAngle = THREE.MathUtils.lerp(racer.steerAngle, effectiveSteer, Math.min(1, dt * steerRate));
    const smoothSteer = racer.isBot
      ? racer.steerAngle
      : Math.sign(racer.steerAngle) * Math.pow(Math.abs(racer.steerAngle), 0.88);
    const speedFactor = racer.isBot
      ? Math.max(0.45, Math.min(1, Math.abs(racer.speed) / 10))
      : Math.min(1, Math.abs(racer.speed) / 6.5);
    const highSpeedDamp = 1 / (1 + Math.abs(racer.speed) * (racer.isBot ? 0.01 : 0.0055));
    const dirSign = racer.speed >= -0.5 ? 1 : -1;
    const driftTurnMult = racer.isDrifting ? 1.32 : 1.0;
    // +Z forward, kanan = -X => steer +1 mengurangi yaw (belok kanan)
    racer.yaw += -smoothSteer * racer.stats.handling * speedFactor * highSpeedDamp * driftTurnMult * dirSign * dt;

    // Proyeksi kecepatan ke vektor arah dengan grip responsif agar mobil tidak terasa berat/ngesot
    const targetVx = Math.sin(racer.yaw) * racer.speed;
    const targetVz = Math.cos(racer.yaw) * racer.speed;
    const blendGrip = racer.isDrifting
      ? Math.min(1, dt * (3.2 + effectiveGrip * 1.4))
      : Math.min(1, dt * (10.0 + effectiveGrip * 5.2));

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
      racer.x -= s.right.x * side * (excess + 0.14);
      racer.z -= s.right.z * side * (excess + 0.14);

      const vNormal = racer.vx * s.right.x + racer.vz * s.right.z;
      const vTangent = racer.vx * s.tan.x + racer.vz * s.tan.z;

      if (vNormal * side > 0) {
        const impact = Math.abs(vNormal);
        const bounce = -side * Math.min(racer.isBot ? 5.5 : 3.6, impact * (racer.isBot ? 0.28 : 0.2) + (racer.isBot ? 1.6 : 1.1));
        const keepTangential = Math.max(racer.isBot ? 6.0 : 0, vTangent * (racer.isBot ? 0.92 : 0.90));
        racer.vx = s.tan.x * keepTangential + s.right.x * bounce;
        racer.vz = s.tan.z * keepTangential + s.right.z * bounce;
        racer.speed = Math.max(racer.isBot ? 6.0 : -10, racer.speed * (racer.isBot ? 0.92 : 0.90));

        // Luruskan arah sejajar lintasan agar mobil menyusuri dinding dengan halus
        const tangentYaw = Math.atan2(s.tan.x, s.tan.z);
        const diff = wrapAngle(tangentYaw - racer.yaw);
        racer.yaw += diff * (racer.isBot ? 0.55 : 0.38);

        if (racer.isPlayer && impact > 4.5 && racer.crashCooldown <= 0) {
          racer.crashCooldown = 0.28;
          if (hooks && hooks.onCrash) hooks.onCrash(racer, Math.min(1, impact / 22));
        }
      }
    }

    // Fisika vertikal Jump Ramps & gravitasi
    if (q.rampLaunch && !racer.airborne && racer.jumpCooldown <= 0 && racer.speed > 14) {
      racer.vy = Math.max(10.5, racer.speed * 0.34);
      racer.airborne = true;
      racer.jumpCooldown = 0.7;
      if (racer.isPlayer && hooks && hooks.onJump) hooks.onJump(racer);
    }

    if (racer.airborne || racer.y > q.y + 0.15) {
      racer.vy -= 28 * dt;
      racer.y += racer.vy * dt;
      if (racer.y <= q.y) {
        racer.y = q.y;
        if (racer.airborne && racer.vy < -6) {
          racer.nitro = Math.min(racer.stats.nitroCap, racer.nitro + 18);
          if (racer.isPlayer && hooks && hooks.onLand) hooks.onLand(racer);
        }
        racer.vy = 0;
        racer.airborne = false;
      }
    } else {
      racer.y = THREE.MathUtils.lerp(racer.y, q.y, Math.min(1, dt * 16));
      racer.vy = 0;
    }

    // Deteksi salah arah
    const fwdX = Math.sin(racer.yaw);
    const fwdZ = Math.cos(racer.yaw);
    const dotTan = fwdX * q.sample.tan.x + fwdZ * q.sample.tan.z;
    racer.wrongWay = racer.speed > 4 && dotTan < -0.4 && !racer.finished;

    // Anti wrong-way otomatis untuk AI Bot agar tidak pernah berputar balik
    if (racer.isBot && dotTan < -0.15) {
      racer.wrongWayTimer += dt;
      if (racer.wrongWayTimer > 0.75) {
        const tangentYaw = Math.atan2(q.sample.tan.x, q.sample.tan.z);
        racer.yaw = tangentYaw;
        racer.speed = Math.max(10, racer.speed);
        racer.vx = Math.sin(racer.yaw) * racer.speed;
        racer.vz = Math.cos(racer.yaw) * racer.speed;
        racer.wrongWayTimer = 0;
        racer.wrongWay = false;
      }
    } else {
      racer.wrongWayTimer = 0;
    }

    // Deteksi mobil tersangkut -> otomatis reset ke tengah jalur
    const stuckThreshold = racer.isBot ? 1.6 : 3.2;
    const isSlow = racer.isBot ? Math.abs(racer.speed) < 5.0 : (gas > 0.3 && Math.abs(racer.speed) < 3.2 && Math.abs(q.lateral) > maxLat * 0.78);
    if (!racer.finished && raceTimeMs > 2500 && isSlow) {
      racer.stuckTimer += dt;
      if (racer.stuckTimer > stuckThreshold) {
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
      if (d < 16) {
        racer.checkpointMask |= (1 << bit);
      }
      // Jika pemain memotong lewat jalan pintas, checkpoint di dalam rentang pintas tetap sah!
      if (q.onShortcut && track.shortcut) {
        const s = track.shortcut.startIdx;
        const e = track.shortcut.endIdx;
        const inside = s < e ? (cpIdx >= s && cpIdx <= e) : (cpIdx >= s || cpIdx <= e);
        if (inside) racer.checkpointMask |= (1 << bit);
      }
    });

    const allMask = (1 << track.checkpointIndices.length) - 1;
    // Lewat garis start/finish (wrap dari indeks besar ke indeks kecil)
    if (prevIdx > track.totalSamples * 0.76 && curIdx < track.totalSamples * 0.24) {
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
    let adjustedProgress = racer.progress;
    if (racer.lap === 1 && racer.checkpointMask === 0 && curIdx > track.totalSamples * 0.65) {
      adjustedProgress = racer.progress - 1.0;
    }
    racer.totalProgress = racer.finished
      ? totalLaps + 1 + (10000000 - (racer.finishTimeMs || 0)) / 10000000
      : (racer.lap - 1) + adjustedProgress;
  }

  // Tabrakan antar mobil (lebih lembut antar bot agar tidak macet berjamaah)
  function resolveCarCollisions(racers, hooks) {
    const minDist = 2.6;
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
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const sepVel = rvx * nx + rvz * nz;
          if (sepVel < 0) {
            const jImp = -sepVel * ((a.isBot && b.isBot) ? 0.22 : 0.4);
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
    if (racer.mesh.userData) {
      if (racer.mesh.userData.setShieldActive) {
        racer.mesh.userData.setShieldActive(racer.shieldTimer > 0);
      }
      if (racer.mesh.userData.setVisuals) {
        const pitch = racer.airborne ? Math.max(-0.28, Math.min(0.28, -racer.vy * 0.02)) : 0;
        racer.mesh.userData.setVisuals(racer.speed, racer.steerAngle, racer.isNitro, racer.isBraking, dt, pitch);
      }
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
