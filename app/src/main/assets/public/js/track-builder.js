/* ============================================================================
 * PEMBANGUN TRACK 3D, REALISME LINGKUNGAN, JALAN PINTAS & JUMP RAMPS
 * ============================================================================
 * Fitur:
 *  - applyAtmosphere(scene): selalu memulihkan langit cerah & fog normal
 *    setelah keluar dari Garasi atau saat Balap Lagi!
 *  - Tekstur prosedural jalan (aspal realistis, alur ban, tanah, rumput)
 *  - Awan 3D, pegunungan cakrawala, jendela gedung neon kota, pohon berlapis
 *  - Rambu panah tikungan 3D menyala otomatis & info panah HUD (getUpcomingTurn)
 *  - Jalan Pintas (Shortcut) nyata di setiap sirkuit lengkap dengan gerbang hijau
 *  - Jump Ramps di setiap sirkuit dengan deteksi lompat & tinggi akurat
 * ========================================================================== */

window.AbrizamTrackBuilder = (function () {
  function makeCheckeredTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    const size = 16;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(x * size, y * size, size, size);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeGroundTexture(hexColor, isCity) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#' + hexColor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 256, 256);

    if (isCity) {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 256; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
    } else {
      for (let i = 0; i < 2200; i++) {
        const a = 0.04 + Math.random() * 0.08;
        ctx.fillStyle = Math.random() > 0.45 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
        const s = 2 + Math.random() * 4;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, s, s);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36);
    return tex;
  }

  function makeRoadTexture(theme, isShortcut) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = isShortcut ? '#1f4e5f' : '#' + theme.roadColor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 256, 256);

    // Grain aspal / kerikil halus
    for (let i = 0; i < 2200; i++) {
      const a = Math.random() * 0.09;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }

    // Jejak ban tipis realistis di jalur balap
    if (!isShortcut) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(62, 0, 26, 256);
      ctx.fillRect(168, 0, 26, 256);
    }

    // Garis tepi jelas agar batas tikungan mudah terlihat
    ctx.fillStyle = isShortcut ? '#22d3ee' : '#' + theme.lineColor.toString(16).padStart(6, '0');
    ctx.globalAlpha = 0.9;
    ctx.fillRect(8, 0, 8, 256);
    ctx.fillRect(240, 0, 8, 256);

    // Garis tengah putus-putus / panah shortcut
    if (isShortcut) {
      ctx.fillStyle = '#86efac';
      for (let y = 32; y < 256; y += 64) {
        ctx.beginPath();
        ctx.moveTo(128, y - 16);
        ctx.lineTo(158, y + 12);
        ctx.lineTo(142, y + 12);
        ctx.lineTo(128, y);
        ctx.lineTo(114, y + 12);
        ctx.lineTo(98, y + 12);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.globalAlpha = 0.88;
      for (let y = 0; y < 256; y += 64) {
        ctx.fillRect(123, y, 10, 36);
      }
    }
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, isShortcut ? 12 : 40);
    tex.anisotropy = 4;
    return tex;
  }

  function makeSkyTexture(topHex, bottomHex) {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#' + topHex.toString(16).padStart(6, '0'));
    g.addColorStop(0.55, '#' + bottomHex.toString(16).padStart(6, '0'));
    g.addColorStop(1, '#' + bottomHex.toString(16).padStart(6, '0'));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    return new THREE.CanvasTexture(c);
  }

  function makeBuildingWindowTexture(accentHex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#182238';
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 10; y < 248; y += 22) {
      for (let x = 10; x < 118; x += 22) {
        const lit = Math.random() > 0.35;
        ctx.fillStyle = lit
          ? (Math.random() > 0.25 ? '#fef3c7' : accentHex)
          : '#0f172a';
        ctx.fillRect(x, y, 14, 12);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeChevronTexture(bgHex, fgHex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex || '#0f172a';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = fgHex || '#facc15';
    for (let x = 10; x < 120; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x + 24, 32);
      ctx.lineTo(x, 56);
      ctx.lineTo(x + 14, 56);
      ctx.lineTo(x + 38, 32);
      ctx.lineTo(x + 14, 8);
      ctx.closePath();
      ctx.fill();
    }
    return new THREE.CanvasTexture(c);
  }

  function makeRampTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#facc15';
    for (let y = 24; y < 256; y += 52) {
      ctx.beginPath();
      ctx.moveTo(64, y - 20);
      ctx.lineTo(116, y + 18);
      ctx.lineTo(94, y + 18);
      ctx.lineTo(64, y - 4);
      ctx.lineTo(34, y + 18);
      ctx.lineTo(12, y + 18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(0, 0, 10, 256);
    ctx.fillRect(118, 0, 10, 256);
    return new THREE.CanvasTexture(c);
  }

  function makeArchTexture(label, bgA, bgB) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, bgA);
    g.addColorStop(0.5, bgB);
    g.addColorStop(1, bgA);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 66);
    return new THREE.CanvasTexture(c);
  }

  function buildTrack(scene, mapConfig) {
    const group = new THREE.Group();
    const theme = mapConfig.theme;
    const roadWidth = mapConfig.roadWidth;
    const halfWidth = roadWidth / 2;

    const skyTex = makeSkyTexture(theme.skyTop, theme.skyBottom);

    function applyAtmosphere(targetScene) {
      targetScene.background = skyTex;
      targetScene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);
    }
    applyAtmosphere(scene);

    // 1. Spline tertutup utama
    const ctrlVecs = mapConfig.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(ctrlVecs, true, 'catmullrom', 0.45);
    const totalSamples = 220;
    const samples = [];

    for (let i = 0; i < totalSamples; i++) {
      const t = i / totalSamples;
      const pos = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      samples.push({
        index: i,
        t,
        pos,
        tan,
        right,
        yaw: Math.atan2(tan.x, tan.z),
        signedCurve: 0,
      });
    }

    // Hitung kelengkungan tiap sampel untuk panah pemandu tikungan 3D & HUD
    for (let i = 0; i < totalSamples; i++) {
      const prev = samples[(i - 5 + totalSamples) % totalSamples];
      const next = samples[(i + 5) % totalSamples];
      let dYaw = next.yaw - prev.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      // Positif = belok kiri (+yaw), negatif = belok kanan (-yaw)
      samples[i].signedCurve = dYaw;
    }

    // 2. Bangun Jalan Pintas (Shortcut) jika terdefinisi
    let shortcut = null;
    const scOpenIndices = new Set();
    let scSide = -1;
    function isNearShortcut(x, z, extraPad) {
      if (!shortcut) return false;
      const rSq = (shortcut.halfWidth + (extraPad || 0)) ** 2;
      const pts = shortcut.points;
      for (let k = 0; k < pts.length; k++) {
        const dx = x - pts[k].pos.x;
        const dz = z - pts[k].pos.z;
        if (dx * dx + dz * dz < rSq) return true;
      }
      return false;
    }

    if (mapConfig.shortcut) {
      const sIdx = Math.floor(mapConfig.shortcut.startT * totalSamples) % totalSamples;
      const eIdx = Math.floor(mapConfig.shortcut.endT * totalSamples) % totalSamples;
      const scStart = samples[sIdx];
      const scEnd = samples[eIdx];
      const scWidth = mapConfig.shortcut.width || 9.8;
      const scHalf = scWidth / 2;

      // Pilih sisi dalam (menuju pusat lintasan)
      const cx = samples.reduce((acc, s) => acc + s.pos.x, 0) / totalSamples;
      const cz = samples.reduce((acc, s) => acc + s.pos.z, 0) / totalSamples;
      const toCenterX = cx - scStart.pos.x;
      const toCenterZ = cz - scStart.pos.z;
      scSide = (toCenterX * scStart.right.x + toCenterZ * scStart.right.z) >= 0 ? 1 : -1;

      const pStart = scStart.pos.clone().addScaledVector(scStart.right, scSide * (halfWidth * 0.55));
      const pEnd = scEnd.pos.clone().addScaledVector(scEnd.right, scSide * (halfWidth * 0.55));
      const mid = pStart.clone().lerp(pEnd, 0.5);
      // Tarik cukup dalam ke arah pusat agar tidak menyerempet bahu jalan utama
      const midDir = new THREE.Vector3(cx - mid.x, 0, cz - mid.z);
      if (midDir.length() > 1) mid.addScaledVector(midDir.normalize(), 18);
      mid.y = Math.max(pStart.y, pEnd.y) + 0.18;

      const scCurve = new THREE.CatmullRomCurve3([pStart, mid, pEnd], false, 'catmullrom', 0.42);
      const scCount = 32;
      const scPts = [];
      for (let i = 0; i <= scCount; i++) {
        const t = i / scCount;
        const pos = scCurve.getPointAt(t);
        const tan = scCurve.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        scPts.push({ pos, tan, right, yaw: Math.atan2(tan.x, tan.z) });
      }

      // Buka celah pembatas lebih lebar di pintu masuk & keluar shortcut
      for (let k = -5; k <= 5; k++) {
        scOpenIndices.add(((sIdx + k) % totalSamples + totalSamples) % totalSamples);
        scOpenIndices.add(((eIdx + k) % totalSamples + totalSamples) % totalSamples);
      }

      shortcut = {
        startIdx: sIdx,
        endIdx: eIdx,
        side: scSide,
        halfWidth: scHalf,
        points: scPts,
      };

      // Mesh jalan pintas (sedikit lebih tinggi agar tidak z-fighting dengan tanah/kerb)
      const spPos = [];
      const spUv = [];
      const spIdx = [];
      for (let i = 0; i <= scCount; i++) {
        const p = scPts[i];
        const l = p.pos.clone().addScaledVector(p.right, -scHalf);
        const r = p.pos.clone().addScaledVector(p.right, scHalf);
        spPos.push(l.x, l.y + 0.09, l.z, r.x, r.y + 0.09, r.z);
        spUv.push(0, i / scCount, 1, i / scCount);
        if (i < scCount) {
          const b = i * 2;
          spIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const scGeo = new THREE.BufferGeometry();
      scGeo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
      scGeo.setAttribute('uv', new THREE.Float32BufferAttribute(spUv, 2));
      scGeo.setIndex(spIdx);
      scGeo.computeVertexNormals();
      group.add(new THREE.Mesh(scGeo, new THREE.MeshStandardMaterial({
        map: makeRoadTexture(theme, true),
        roughness: 0.65,
        metalness: 0.08,
      })));

      // Pembatas tepi rendah bercahaya pada bagian tengah jalan pintas (tanpa menghalangi gerbang)
      const scRailPos = [];
      for (let i = 4; i < scCount - 4; i++) {
        const p0 = scPts[i];
        const p1 = scPts[i + 1];
        [-1, 1].forEach((side) => {
          const a = p0.pos.clone().addScaledVector(p0.right, side * (scHalf + 0.25));
          const b = p1.pos.clone().addScaledVector(p1.right, side * (scHalf + 0.25));
          // Cek agar rel jalan pintas tidak pernah memotong jalan utama
          let hitsMain = false;
          for (let j = 0; j < totalSamples; j += 2) {
            const mp = samples[j].pos;
            if ((a.x - mp.x) ** 2 + (a.z - mp.z) ** 2 < (halfWidth + 2.2) ** 2) {
              hitsMain = true;
              break;
            }
          }
          if (hitsMain) return;
          const y0 = p0.pos.y;
          const y1 = p1.pos.y;
          scRailPos.push(
            a.x, y0 + 0.05, a.z, b.x, y1 + 0.05, b.z, a.x, y0 + 0.72, a.z,
            b.x, y1 + 0.05, b.z, b.x, y1 + 0.72, b.z, a.x, y0 + 0.72, a.z,
            a.x, y0 + 0.05, a.z, a.x, y0 + 0.72, a.z, b.x, y1 + 0.05, b.z,
            b.x, y1 + 0.05, b.z, a.x, y0 + 0.72, a.z, b.x, y1 + 0.72, b.z
          );
        });
      }
      if (scRailPos.length > 0) {
        const scRailGeo = new THREE.BufferGeometry();
        scRailGeo.setAttribute('position', new THREE.Float32BufferAttribute(scRailPos, 3));
        scRailGeo.computeVertexNormals();
        group.add(new THREE.Mesh(scRailGeo, new THREE.MeshStandardMaterial({
          color: 0x06b6d4,
          emissive: 0x0891b2,
          emissiveIntensity: 0.35,
          roughness: 0.5,
        })));
      }

      // Gerbang hijau/cyan bercahaya di pintu masuk & keluar jalan pintas
      const archTex = makeArchTexture('⚡ JALAN PINTAS ⚡', '#06b6d4', '#4ade80');
      const archMat = new THREE.MeshBasicMaterial({ map: archTex, side: THREE.DoubleSide });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.4 });
      [scPts[2], scPts[scCount - 2]].forEach((pt, idx) => {
        const arch = new THREE.Group();
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), postMat);
        pL.position.set(-scHalf - 0.15, 2.6, 0);
        const pR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), postMat);
        pR.position.set(scHalf + 0.15, 2.6, 0);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(scWidth + 0.8, 1.45), archMat);
        sign.position.set(0, 4.9, 0);
        if (idx === 1) sign.rotation.y = Math.PI;
        arch.add(pL, pR, sign);
        arch.position.copy(pt.pos);
        arch.rotation.y = pt.yaw;
        group.add(arch);
      });
    }

    // 3. Tanah bertekstur & cakrawala pegunungan + awan
    const groundGeo = new THREE.PlaneGeometry(1100, 1100);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: makeGroundTexture(theme.groundColor, theme.barrierType === 'city'),
      roughness: 0.94,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.35;
    group.add(ground);

    // Ring pegunungan / perbukitan cakrawala agar pemandangan luas & realistis
    const mountainMat = new THREE.MeshStandardMaterial({
      color: theme.barrierType === 'city' ? 0x1e293b : theme.barrierType === 'timber' ? 0x1e4630 : 0x475569,
      roughness: 0.92,
      flatShading: true,
    });
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const dist = 320 + (i % 3) * 38;
      const mh = 34 + (i * 19) % 42;
      const mr = 38 + (i * 11) % 24;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 6), mountainMat);
      peak.position.set(Math.cos(ang) * dist, mh * 0.45 - 2, Math.sin(ang) * dist);
      group.add(peak);
    }

    // Awan 3D lembut di langit
    const cloudMat = new THREE.MeshBasicMaterial({
      color: theme.barrierType === 'city' ? 0x94a3b8 : 0xffffff,
      transparent: true,
      opacity: theme.barrierType === 'city' ? 0.3 : 0.78,
    });
    for (let i = 0; i < 12; i++) {
      const cg = new THREE.Group();
      const ang = (i / 12) * Math.PI * 2;
      const dist = 160 + (i % 3) * 55;
      for (let b = 0; b < 3; b++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(8 + b * 2, 7, 6), cloudMat);
        puff.position.set((b - 1) * 9, b === 1 ? 2.5 : 0, 0);
        puff.scale.set(1.5, 0.55, 0.95);
        cg.add(puff);
      }
      cg.position.set(Math.cos(ang) * dist, 75 + (i % 4) * 14, Math.sin(ang) * dist);
      group.add(cg);
    }

    // 4. Mesh permukaan jalan utama + kerb
    const roadPositions = [];
    const roadUvs = [];
    const roadIndices = [];
    const kerbPositionsA = [];
    const kerbPositionsB = [];
    const kerbWidth = 1.25;

    for (let i = 0; i <= totalSamples; i++) {
      const s = samples[i % totalSamples];
      const vCoord = i / totalSamples;
      const leftP = s.pos.clone().addScaledVector(s.right, -halfWidth);
      const rightP = s.pos.clone().addScaledVector(s.right, halfWidth);
      roadPositions.push(leftP.x, leftP.y + 0.02, leftP.z, rightP.x, rightP.y + 0.02, rightP.z);
      roadUvs.push(0, vCoord, 1, vCoord);

      if (i < totalSamples) {
        const base = i * 2;
        roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);

        const n = samples[(i + 1) % totalSamples];
        const target = i % 2 === 0 ? kerbPositionsA : kerbPositionsB;
        const pushQuad = (a0, b0, a1, b1) => {
          target.push(a0.x, a0.y + 0.05, a0.z, b0.x, b0.y + 0.05, b0.z, a1.x, a1.y + 0.05, a1.z);
          target.push(b0.x, b0.y + 0.05, b0.z, b1.x, b1.y + 0.05, b1.z, a1.x, a1.y + 0.05, a1.z);
        };
        pushQuad(
          s.pos.clone().addScaledVector(s.right, -halfWidth - kerbWidth),
          s.pos.clone().addScaledVector(s.right, -halfWidth),
          n.pos.clone().addScaledVector(n.right, -halfWidth - kerbWidth),
          n.pos.clone().addScaledVector(n.right, -halfWidth)
        );
        pushQuad(
          s.pos.clone().addScaledVector(s.right, halfWidth),
          s.pos.clone().addScaledVector(s.right, halfWidth + kerbWidth),
          n.pos.clone().addScaledVector(n.right, halfWidth),
          n.pos.clone().addScaledVector(n.right, halfWidth + kerbWidth)
        );
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();
    group.add(new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({
      map: makeRoadTexture(theme, false),
      roughness: mapConfig.id === 'hutan' ? 0.88 : 0.62,
      metalness: 0.08,
    })));

    const kerbGeoA = new THREE.BufferGeometry();
    kerbGeoA.setAttribute('position', new THREE.Float32BufferAttribute(kerbPositionsA, 3));
    kerbGeoA.computeVertexNormals();
    group.add(new THREE.Mesh(kerbGeoA, new THREE.MeshStandardMaterial({ color: theme.kerbA, roughness: 0.7 })));

    const kerbGeoB = new THREE.BufferGeometry();
    kerbGeoB.setAttribute('position', new THREE.Float32BufferAttribute(kerbPositionsB, 3));
    kerbGeoB.computeVertexNormals();
    group.add(new THREE.Mesh(kerbGeoB, new THREE.MeshStandardMaterial({ color: theme.kerbB, roughness: 0.7 })));

    // 5. Pembatas jalan 3D (menghormati celah masuk/keluar jalan pintas!)
    const barrierOffset = halfWidth + kerbWidth * 0.78;
    const bMatPrimary = new THREE.MeshStandardMaterial({
      color:
        theme.barrierType === 'guardrail' ? 0xe2e8f0
          : theme.barrierType === 'timber' ? 0x7c5333
          : theme.barrierType === 'city' ? 0x94a3b8
          : 0xc2955a,
      roughness: 0.68,
      metalness: theme.barrierType === 'guardrail' ? 0.6 : 0.08,
    });
    const bMatAccent = new THREE.MeshStandardMaterial({
      color:
        theme.barrierType === 'guardrail' ? 0xef4444
          : theme.barrierType === 'timber' ? 0x57534e
          : theme.barrierType === 'city' ? 0xf97316
          : 0xf1f5f9,
      roughness: 0.74,
    });
    const bMatPost = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

    const barrierPositionsP = [];
    const barrierPositionsA = [];
    const postMatrices = [];
    const propMatrices = [];
    const lampMatrices = [];
    const dummy = new THREE.Object3D();

    function pushWallQuad(target, p0, p1, yBottom, yTop) {
      target.push(
        p0.x, yBottom, p0.z, p1.x, yBottom, p1.z, p0.x, yTop, p0.z,
        p1.x, yBottom, p1.z, p1.x, yTop, p1.z, p0.x, yTop, p0.z,
        p0.x, yBottom, p0.z, p0.x, yTop, p0.z, p1.x, yBottom, p1.z,
        p1.x, yBottom, p1.z, p0.x, yTop, p0.z, p1.x, yTop, p1.z
      );
    }

    for (let i = 0; i < totalSamples; i++) {
      const s = samples[i];
      const n = samples[(i + 1) % totalSamples];

      [-1, 1].forEach((side) => {
        if (shortcut && side === scSide && scOpenIndices.has(i)) {
          return; // Biarkan terbuka untuk pintu masuk/keluar jalan pintas!
        }

        const p0 = s.pos.clone().addScaledVector(s.right, side * barrierOffset);
        const p1 = n.pos.clone().addScaledVector(n.right, side * barrierOffset);
        const midX = (p0.x + p1.x) * 0.5;
        const midZ = (p0.z + p1.z) * 0.5;
        if (isNearShortcut(midX, midZ, 2.6)) {
          return; // Jangan pasang pembatas utama memotong jalur jalan pintas!
        }
        const y0 = s.pos.y;

        if (theme.barrierType === 'guardrail') {
          pushWallQuad(barrierPositionsP, p0, p1, y0 + 0.55, y0 + 1.08);
          pushWallQuad(i % 2 === 0 ? barrierPositionsA : barrierPositionsP, p0, p1, y0 + 0.0, y0 + 0.52);
        } else if (theme.barrierType === 'timber') {
          pushWallQuad(barrierPositionsP, p0, p1, y0 + 0.55, y0 + 1.05);
          pushWallQuad(barrierPositionsA, p0, p1, y0 - 0.1, y0 + 0.5);
        } else if (theme.barrierType === 'city') {
          pushWallQuad(barrierPositionsP, p0, p1, y0 - 0.1, y0 + 0.48);
          pushWallQuad(i % 2 === 0 ? barrierPositionsA : barrierPositionsP, p0, p1, y0 + 0.48, y0 + 1.18);
        } else {
          pushWallQuad(barrierPositionsA, p0, p1, y0 - 0.1, y0 + 0.52);
          pushWallQuad(barrierPositionsP, p0, p1, y0 + 0.62, y0 + 1.08);
        }

        if (i % 3 === 0) {
          dummy.position.set(p0.x, y0 + 0.65, p0.z);
          dummy.rotation.set(0, s.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          postMatrices.push(dummy.matrix.clone());
        }

        if (theme.barrierType === 'city' && i % 6 === 0) {
          const lp = s.pos.clone().addScaledVector(s.right, side * (barrierOffset + 1.2));
          if (!isNearShortcut(lp.x, lp.z, 3.0)) {
            dummy.position.set(lp.x, y0, lp.z);
            dummy.rotation.set(0, s.yaw + (side > 0 ? Math.PI : 0), 0);
            dummy.updateMatrix();
            lampMatrices.push(dummy.matrix.clone());
          }
        }

        if (i % 5 === 0) {
          const distExtra =
            theme.barrierType === 'city' ? 13 + Math.random() * 14
              : theme.barrierType === 'guardrail' ? 13 + Math.random() * 18
              : 7 + Math.random() * 16;
          const pp = s.pos.clone().addScaledVector(s.right, side * (barrierOffset + distExtra));
          // Pastikan pohon/gedung/rumah/tribun tidak pernah menghalangi jalan pintas!
          const propPad = theme.barrierType === 'city' ? 9.5 : 7.5;
          if (!isNearShortcut(pp.x, pp.z, propPad)) {
            propMatrices.push({ x: pp.x, y: y0, z: pp.z, yaw: s.yaw, side, idx: i });
          }
        }
      });
    }

    const bGeoP = new THREE.BufferGeometry();
    bGeoP.setAttribute('position', new THREE.Float32BufferAttribute(barrierPositionsP, 3));
    bGeoP.computeVertexNormals();
    group.add(new THREE.Mesh(bGeoP, bMatPrimary));

    const bGeoA = new THREE.BufferGeometry();
    bGeoA.setAttribute('position', new THREE.Float32BufferAttribute(barrierPositionsA, 3));
    bGeoA.computeVertexNormals();
    group.add(new THREE.Mesh(bGeoA, bMatAccent));

    if (postMatrices.length > 0) {
      let postGeo;
      if (theme.barrierType === 'guardrail') postGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.72, 10);
      else if (theme.barrierType === 'kampung') postGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.95, 8);
      else postGeo = new THREE.BoxGeometry(0.32, 1.32, 0.32);
      const postInst = new THREE.InstancedMesh(postGeo, bMatPost, postMatrices.length);
      postMatrices.forEach((m, idx) => postInst.setMatrixAt(idx, m));
      postInst.instanceMatrix.needsUpdate = true;
      group.add(postInst);
    }

    // 5b. Rambu Panah Pemandu Tikungan 3D di luar tikungan + Panah Melayang & Panah Lintasan (muncul saat sudah dekat!)
    const chevMat = new THREE.MeshBasicMaterial({ map: makeChevronTexture('#0f172a', '#facc15'), side: THREE.DoubleSide });
    const chevGeo = new THREE.PlaneGeometry(3.4, 1.55);
    const chevPostGeo = new THREE.BoxGeometry(0.16, 2.2, 0.16);
    const chevPostMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
    for (let i = 0; i < totalSamples; i += 4) {
      const s = samples[i];
      if (Math.abs(s.signedCurve) < 0.28) continue;
      const outerSide = s.signedCurve > 0 ? 1 : -1;
      const cp = s.pos.clone().addScaledVector(s.right, outerSide * (barrierOffset + 0.75));
      if (isNearShortcut(cp.x, cp.z, 3.0)) continue;
      const sign = new THREE.Group();
      const post = new THREE.Mesh(chevPostGeo, chevPostMat);
      post.position.y = 1.1;
      const face = new THREE.Mesh(chevGeo, chevMat);
      face.position.y = 2.05;
      sign.add(post, face);
      sign.position.set(cp.x, s.pos.y, cp.z);
      sign.rotation.y = s.yaw + (outerSide > 0 ? Math.PI : 0);
      group.add(sign);
    }

    function makeFloatingArrowTexture(isLeft, isSharp) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 160;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 160);

      // Latar kapsul tipis glowing
      ctx.fillStyle = isSharp ? 'rgba(185, 28, 28, 0.9)' : 'rgba(15, 23, 42, 0.86)';
      ctx.strokeStyle = isSharp ? '#fef08a' : '#facc15';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(28, 14);
      ctx.lineTo(228, 14);
      ctx.quadraticCurveTo(246, 14, 246, 32);
      ctx.lineTo(246, 128);
      ctx.quadraticCurveTo(246, 146, 228, 146);
      ctx.lineTo(28, 146);
      ctx.quadraticCurveTo(10, 146, 10, 128);
      ctx.lineTo(10, 32);
      ctx.quadraticCurveTo(10, 14, 28, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gambar panah belok besar
      ctx.save();
      if (!isLeft) {
        ctx.translate(256, 0);
        ctx.scale(-1, 1);
      }
      ctx.fillStyle = isSharp ? '#fef08a' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(42, 80);
      ctx.lineTo(114, 28);
      ctx.lineTo(114, 58);
      ctx.lineTo(208, 58);
      ctx.lineTo(208, 126);
      ctx.lineTo(168, 126);
      ctx.lineTo(168, 96);
      ctx.lineTo(114, 96);
      ctx.lineTo(114, 132);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      return new THREE.CanvasTexture(c);
    }

    function makeGroundArrowTexture(isLeft, isSharp) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);

      ctx.save();
      ctx.translate(128, 128);
      if (!isLeft) ctx.scale(-1, 1);
      ctx.fillStyle = isSharp ? '#ef4444' : '#facc15';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      // Panah melengkung ke kiri (di atas bidang jalan untuk kamera dari atas)
      ctx.beginPath();
      ctx.moveTo(28, 108);
      ctx.lineTo(28, 6);
      ctx.lineTo(-42, 6);
      ctx.lineTo(-42, 34);
      ctx.lineTo(-108, -26);
      ctx.lineTo(-42, -88);
      ctx.lineTo(-42, -56);
      ctx.lineTo(68, -56);
      ctx.lineTo(68, 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      return new THREE.CanvasTexture(c);
    }

    const turnMarkers = [];
    let lastMarkerIdx = -20;
    for (let i = 0; i < totalSamples; i++) {
      const absC = Math.abs(samples[i].signedCurve);
      if (absC < 0.28) continue;
      if (i - lastMarkerIdx < 16) continue;
      // Cari puncak tikungan lokal
      let peakIdx = i;
      let peakAbs = absC;
      for (let k = 1; k <= 8; k++) {
        const idx = (i + k) % totalSamples;
        if (Math.abs(samples[idx].signedCurve) > peakAbs) {
          peakAbs = Math.abs(samples[idx].signedCurve);
          peakIdx = idx;
        }
      }
      const s = samples[peakIdx];
      const isLeft = s.signedCurve > 0;
      const isSharp = peakAbs >= 0.52;
      const entryIdx = ((peakIdx - 3) % totalSamples + totalSamples) % totalSamples;
      const entryS = samples[entryIdx];

      const mGroup = new THREE.Group();
      // 1. Panah melayang di atas lintasan (untuk kamera belakang/dekat/kap mesin/kokpit)
      const overheadMat = new THREE.SpriteMaterial({
        map: makeFloatingArrowTexture(isLeft, isSharp),
        transparent: true,
        depthTest: false,
      });
      const overheadArrow = new THREE.Sprite(overheadMat);
      overheadArrow.scale.set(5.4, 3.35, 1);
      overheadArrow.position.set(entryS.pos.x, entryS.pos.y + 4.4, entryS.pos.z);

      // 2. Panah datar menyala tepat di atas permukaan jalan (sangat jelas dari kamera ATAS / topdown!)
      const groundGeo = new THREE.PlaneGeometry(roadWidth * 0.62, roadWidth * 0.62);
      groundGeo.rotateX(-Math.PI / 2);
      const groundMat = new THREE.MeshBasicMaterial({
        map: makeGroundArrowTexture(isLeft, isSharp),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const groundArrow = new THREE.Mesh(groundGeo, groundMat);
      groundArrow.position.set(entryS.pos.x, entryS.pos.y + 0.36, entryS.pos.z);
      // Selaraskan +Z (bawah canvas) dengan belakang mobil, sehingga atas canvas menghadap depan jalan!
      groundArrow.rotation.y = entryS.yaw + Math.PI;

      mGroup.add(overheadArrow, groundArrow);
      mGroup.visible = false;
      group.add(mGroup);

      turnMarkers.push({
        group: mGroup,
        overheadArrow,
        groundArrow,
        baseY: entryS.pos.y + 4.4,
        entryIdx,
        peakIdx,
      });
      lastMarkerIdx = peakIdx;
      i = peakIdx + 6;
    }

    function updateTurnArrows(playerSampleIndex, cameraMode, timeSec) {
      const isTopDown = cameraMode === 'topdown';
      for (let i = 0; i < turnMarkers.length; i++) {
        const m = turnMarkers[i];
        const distAhead = (m.entryIdx - playerSampleIndex + totalSamples) % totalSamples;
        const distPast = (playerSampleIndex - m.peakIdx + totalSamples) % totalSamples;
        // Tampilkan HANYA saat mobil sudah dekat tikungan!
        const isClose = distAhead <= 16 || distPast <= 3;
        m.group.visible = isClose;
        if (!isClose) continue;

        const bob = Math.sin(timeSec * 6.5) * 0.35;
        m.overheadArrow.visible = !isTopDown;
        m.overheadArrow.position.y = m.baseY + bob;

        const pulse = 1.0 + Math.sin(timeSec * 7.5) * 0.08;
        const gScale = isTopDown ? 1.28 * pulse : 0.92 * pulse;
        m.groundArrow.scale.set(gScale, 1, gScale);
        m.groundArrow.material.opacity = isTopDown ? 0.96 : 0.72;
      }
    }

    // 5c. Jump Ramps (Trek Lompat) di setiap sirkuit!
    const ramps = [];
    const rampTex = makeRampTexture();
    const rampTopMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.45, metalness: 0.2 });
    const rampSideMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    (mapConfig.ramps || []).forEach((rt) => {
      const rIdx = Math.floor(rt * totalSamples) % totalSamples;
      const s = samples[rIdx];
      const rLen = 11.5;
      const rWidth = Math.min(8.4, roadWidth * 0.48);
      const rHeight = 2.35;
      const lat = 0;
      const rx = s.pos.x + s.right.x * lat;
      const rz = s.pos.z + s.right.z * lat;

      const rampGroup = new THREE.Group();
      const slopeLen = Math.hypot(rLen, rHeight);
      const slopeAngle = Math.atan2(rHeight, rLen);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(rWidth, 0.28, slopeLen), rampTopMat);
      deck.position.set(0, rHeight * 0.5, 0);
      deck.rotation.x = -slopeAngle;

      const base = new THREE.Mesh(new THREE.BoxGeometry(rWidth - 0.1, rHeight * 0.5, rLen * 0.52), rampSideMat);
      base.position.set(0, rHeight * 0.25, rLen * 0.24);
      rampGroup.add(deck, base);
      rampGroup.position.set(rx, s.pos.y, rz);
      rampGroup.rotation.y = s.yaw;
      group.add(rampGroup);

      ramps.push({
        x: rx,
        y: s.pos.y,
        z: rz,
        yaw: s.yaw,
        halfWidth: rWidth * 0.52,
        halfLen: rLen * 0.5,
        height: rHeight,
        cosY: Math.cos(-s.yaw),
        sinY: Math.sin(-s.yaw),
      });
    });

    // 6. Properti lingkungan lebih realistis
    if (theme.barrierType === 'city') {
      const winTexCyan = makeBuildingWindowTexture('#38bdf8');
      const winTexAmber = makeBuildingWindowTexture('#fbbf24');
      propMatrices.forEach((p, k) => {
        const h = 16 + (k * 17) % 38;
        const w = 8.5 + (k * 7) % 8;
        const d = 8.5 + (k * 5) % 8;
        const mat = new THREE.MeshStandardMaterial({
          map: k % 2 === 0 ? winTexCyan : winTexAmber,
          roughness: 0.45,
          metalness: 0.35,
        });
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        b.position.set(p.x, p.y + h / 2 - 0.3, p.z);
        b.rotation.y = p.yaw;
        group.add(b);

        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.18, 0.6, d + 0.18),
          new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? 0x06b6d4 : 0xf97316 })
        );
        strip.position.set(p.x, p.y + h - 1.1, p.z);
        strip.rotation.y = p.yaw;
        group.add(strip);
      });

      const poleGeo = new THREE.BoxGeometry(0.24, 6.4, 0.24);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6 });
      const glowGeo = new THREE.BoxGeometry(1.4, 0.26, 0.55);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      lampMatrices.forEach((mat4) => {
        const g = new THREE.Group();
        g.applyMatrix4(mat4);
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 3.2;
        const lamp = new THREE.Mesh(glowGeo, glowMat);
        lamp.position.set(0.75, 6.3, 0);
        g.add(pole, lamp);
        group.add(g);
      });
    } else if (theme.barrierType === 'timber') {
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.48, 3.8, 7);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.95 });
      const crownGeo1 = new THREE.ConeGeometry(2.9, 5.2, 8);
      const crownGeo2 = new THREE.ConeGeometry(2.1, 4.4, 8);
      const crownMat1 = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 });
      const crownMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.84 });
      const rockGeo = new THREE.DodecahedronGeometry(1.35, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });

      propMatrices.forEach((p, k) => {
        const sc = 0.88 + (k % 5) * 0.2;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(p.x, p.y + 1.9 * sc, p.z);
        trunk.scale.setScalar(sc);
        const c1 = new THREE.Mesh(crownGeo1, crownMat1);
        c1.position.set(p.x, p.y + 4.8 * sc, p.z);
        c1.scale.setScalar(sc);
        const c2 = new THREE.Mesh(crownGeo2, crownMat2);
        c2.position.set(p.x, p.y + 7.2 * sc, p.z);
        c2.scale.setScalar(sc);
        group.add(trunk, c1, c2);

        if (k % 3 === 0) {
          const rock = new THREE.Mesh(rockGeo, rockMat);
          rock.position.set(p.x + (p.side * -3), p.y + 0.5, p.z);
          rock.scale.set(1.3, 0.7, 1.0);
          group.add(rock);
        }
      });
    } else if (theme.barrierType === 'kampung') {
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.82 });
      const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
      const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78552b, roughness: 0.92 });

      propMatrices.forEach((p, k) => {
        if (k % 3 === 0) {
          const house = new THREE.Group();
          const wall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 5.6), wallMat);
          wall.position.y = 1.8;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(5.3, 2.9, 4), roofMat);
          roof.position.y = 4.95;
          roof.rotation.y = Math.PI / 4;
          const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.15), new THREE.MeshStandardMaterial({ color: 0x78350f }));
          door.position.set(0, 1.0, 2.82);
          house.add(wall, roof, door);
          house.position.set(p.x, p.y, p.z);
          house.rotation.y = p.yaw;
          group.add(house);
        } else {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 4.8, 7), trunkMat);
          trunk.position.set(p.x, p.y + 2.4, p.z);
          const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), leafMat1);
          c1.position.set(p.x, p.y + 5.0, p.z);
          const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), leafMat2);
          c2.position.set(p.x + 0.9, p.y + 5.8, p.z - 0.5);
          group.add(trunk, c1, c2);
        }
      });
    } else {
      const standMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
      const seatMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
      const roofMat = new THREE.MeshStandardMaterial({ color: mapConfig.id === 'puncak' ? 0xf59e0b : 0xef4444, roughness: 0.5 });
      const treeMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
      const treeMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.82 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.9 });

      propMatrices.forEach((p, k) => {
        if (k % 4 === 0 && k < 32) {
          const stand = new THREE.Group();
          const base = new THREE.Mesh(new THREE.BoxGeometry(13, 4.8, 7.2), standMat);
          base.position.y = 2.4;
          const tiers = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.5, 4.0), seatMat);
          tiers.position.set(0, 3.6, 1.8);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.55, 8.6), roofMat);
          roof.position.y = 5.5;
          stand.add(base, tiers, roof);
          stand.position.set(p.x, p.y, p.z);
          stand.rotation.y = p.yaw + Math.PI / 2;
          group.add(stand);
        } else {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 3.2, 7), trunkMat);
          trunk.position.set(p.x, p.y + 1.6, p.z);
          const top1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), treeMat1);
          top1.position.set(p.x, p.y + 4.1, p.z);
          const top2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), treeMat2);
          top2.position.set(p.x + 0.6, p.y + 5.1, p.z);
          group.add(trunk, top1, top2);
        }
      });
    }

    // 7. Garis Start / Finish & Gerbang Gantry + Spanduk Noerae Studio
    const startS = samples[0];
    const finishLineGeo = new THREE.PlaneGeometry(roadWidth, 3.2);
    finishLineGeo.rotateX(-Math.PI / 2);
    const finishLine = new THREE.Mesh(finishLineGeo, new THREE.MeshBasicMaterial({ map: makeCheckeredTexture() }));
    finishLine.position.set(startS.pos.x, startS.pos.y + 0.08, startS.pos.z);
    finishLine.rotation.y = startS.yaw;
    group.add(finishLine);

    const gantry = new THREE.Group();
    const gPillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.32 });
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.8, 0.85), gPillarMat);
    leftPillar.position.set(-halfWidth - 0.8, 3.9, 0);
    const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.8, 0.85), gPillarMat);
    rightPillar.position.set(halfWidth + 0.8, 3.9, 0);

    function makeSponsorTexture() {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 512, 0);
      g.addColorStop(0, '#0f172a');
      g.addColorStop(0.5, '#1e293b');
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(0, 0, 512, 10);
      ctx.fillStyle = '#06b6d4'; ctx.fillRect(0, 118, 512, 10);
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 10, 16, 108); ctx.fillRect(496, 10, 16, 108);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPONSOR RESMI', 256, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 50px system-ui, -apple-system, sans-serif';
      ctx.fillText('NOERAE STUDIO', 256, 92);
      return new THREE.CanvasTexture(c);
    }
    const sponsorMat = new THREE.MeshBasicMaterial({ map: makeSponsorTexture(), side: THREE.DoubleSide });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.4, 2.2, 1.0), gPillarMat);
    topBar.position.set(0, 7.2, 0);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth + 1.2, 1.9), sponsorMat);
    banner.position.set(0, 7.2, -0.54);
    banner.rotation.y = Math.PI;
    const bannerFront = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth + 1.2, 1.9), sponsorMat);
    bannerFront.position.set(0, 7.2, 0.54);
    gantry.add(leftPillar, rightPillar, topBar, banner, bannerFront);
    gantry.position.copy(startS.pos);
    gantry.rotation.y = startS.yaw;
    group.add(gantry);

    // Papan Sponsor Noerae Studio di pinggir lintasan
    const boardPostGeo = new THREE.BoxGeometry(0.18, 2.1, 0.18);
    const boardPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const boardFaceGeo = new THREE.PlaneGeometry(7.2, 1.75);
    for (let i = 10; i < totalSamples; i += 14) {
      if (shortcut && scOpenIndices.has(i)) continue;
      const s = samples[i];
      const side = (i / 14) % 2 === 0 ? 1 : -1;
      const bp = s.pos.clone().addScaledVector(s.right, side * (barrierOffset + 2.1));
      if (isNearShortcut(bp.x, bp.z, 5.5)) continue;
      const board = new THREE.Group();
      const postL = new THREE.Mesh(boardPostGeo, boardPostMat); postL.position.set(-2.9, 1.05, 0);
      const postR = new THREE.Mesh(boardPostGeo, boardPostMat); postR.position.set(2.9, 1.05, 0);
      const face = new THREE.Mesh(boardFaceGeo, sponsorMat); face.position.set(0, 1.95, 0);
      board.add(postL, postR, face);
      board.position.set(bp.x, s.pos.y, bp.z);
      board.rotation.y = s.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      group.add(board);
    }

    // 7c. NPC Penonton di luar pembatas
    const spectators = [];
    const shirtColors = [0xef4444, 0x06b6d4, 0xf59e0b, 0x22c55e, 0xa855f7, 0xf8fafc, 0xec4899, 0x38bdf8];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
    const legsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const headGeo = new THREE.SphereGeometry(0.24, 6, 6);
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.62, 0.28);
    const legGeo = new THREE.BoxGeometry(0.18, 0.56, 0.18);
    const armGeo = new THREE.BoxGeometry(0.13, 0.48, 0.13);

    function spawnSpectatorCluster(sampleIdx, side, count) {
      if (shortcut && scOpenIndices.has(sampleIdx % totalSamples)) return;
      const s = samples[sampleIdx % totalSamples];
      for (let c = 0; c < count; c++) {
        const along = (c - count / 2) * 1.15;
        const depth = barrierOffset + 2.4 + (c % 2) * 1.15;
        const pos = s.pos.clone().addScaledVector(s.right, side * depth).addScaledVector(s.tan, along);
        if (isNearShortcut(pos.x, pos.z, 3.2)) continue;
        const person = new THREE.Group();
        const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColors[(sampleIdx + c * 3) % shirtColors.length], roughness: 0.75 });
        const legL = new THREE.Mesh(legGeo, legsMat); legL.position.set(-0.12, 0.28, 0);
        const legR = new THREE.Mesh(legGeo, legsMat); legR.position.set(0.12, 0.28, 0);
        const torso = new THREE.Mesh(torsoGeo, shirtMat); torso.position.y = 0.88;
        const head = new THREE.Mesh(headGeo, skinMat); head.position.y = 1.44;
        const armL = new THREE.Mesh(armGeo, shirtMat); armL.position.set(-0.32, 1.05, 0);
        const armR = new THREE.Mesh(armGeo, shirtMat); armR.position.set(0.32, 1.05, 0);
        person.add(legL, legR, torso, head, armL, armR);
        person.position.set(pos.x, s.pos.y, pos.z);
        person.rotation.y = s.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        person.userData = { baseY: s.pos.y, phase: Math.random() * Math.PI * 2, armL, armR };
        group.add(person);
        spectators.push(person);
      }
    }

    for (let i = 0; i < totalSamples; i += 20) {
      spawnSpectatorCluster(i, -1, i === 0 ? 6 : 4);
      spawnSpectatorCluster(i + 4, 1, i === 0 ? 6 : 4);
    }

    function updateSpectators(timeSec) {
      for (let i = 0; i < spectators.length; i++) {
        const p = spectators[i];
        const ud = p.userData;
        const wave = Math.sin(timeSec * 5.2 + ud.phase);
        p.position.y = ud.baseY + Math.max(0, wave) * 0.22;
        ud.armL.rotation.z = -2.2 + wave * 0.45;
        ud.armR.rotation.z = 2.2 - wave * 0.45;
      }
    }

    const checkpointIndices = [
      Math.floor(totalSamples * 0.25),
      Math.floor(totalSamples * 0.5),
      Math.floor(totalSamples * 0.75),
    ];

    function checkRampHeight(x, z) {
      for (let i = 0; i < ramps.length; i++) {
        const r = ramps[i];
        const dx = x - r.x;
        const dz = z - r.z;
        const lx = dx * r.cosY - dz * r.sinY;
        const lz = dx * r.sinY + dz * r.cosY;
        if (Math.abs(lx) <= r.halfWidth && Math.abs(lz) <= r.halfLen) {
          // lz dari -halfLen (masuk rendah) ke +halfLen (bibir lompat tinggi)
          const prog = (lz + r.halfLen) / (r.halfLen * 2);
          return {
            onRamp: true,
            y: r.y + Math.max(0, Math.min(1, prog)) * r.height,
            launch: prog > 0.78,
          };
        }
      }
      return { onRamp: false, y: 0, launch: false };
    }

    function queryNearest(x, z, hintIndex) {
      let bestIdx = 0;
      let bestDistSq = Infinity;
      const startScan = hintIndex !== undefined && hintIndex >= 0 ? hintIndex - 16 : 0;
      const endScan = hintIndex !== undefined && hintIndex >= 0 ? hintIndex + 16 : totalSamples - 1;

      for (let i = startScan; i <= endScan; i++) {
        const idx = ((i % totalSamples) + totalSamples) % totalSamples;
        const p = samples[idx].pos;
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 < bestDistSq) { bestDistSq = d2; bestIdx = idx; }
      }
      if (bestDistSq > 900) {
        for (let i = 0; i < totalSamples; i++) {
          const p = samples[i].pos;
          const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
          if (d2 < bestDistSq) { bestDistSq = d2; bestIdx = i; }
        }
      }

      const s = samples[bestIdx];
      let lateral = (x - s.pos.x) * s.right.x + (z - s.pos.z) * s.right.z;
      let yOut = s.pos.y;
      let onShortcut = false;
      let maxLat = barrierOffset - 1.15;
      let activeSample = s;

      // Periksa apakah mobil berada di jalur Jalan Pintas!
      if (shortcut) {
        let bestScDist = Infinity;
        let bestScPt = null;
        let bestScIdx = -1;
        for (let i = 0; i < shortcut.points.length; i++) {
          const sp = shortcut.points[i];
          const d2 = (x - sp.pos.x) ** 2 + (z - sp.pos.z) ** 2;
          if (d2 < bestScDist) { bestScDist = d2; bestScPt = sp; bestScIdx = i; }
        }
        const atMergeZone = bestScIdx <= 4 || bestScIdx >= shortcut.points.length - 5;
        if (bestScPt && bestScDist < (shortcut.halfWidth + 3.6) ** 2) {
          onShortcut = true;
          yOut = bestScPt.pos.y + 0.08;
          if (atMergeZone || scOpenIndices.has(bestIdx)) {
            // Di pintu masuk/keluar, izinkan melewati celah pembatas dengan mulus
            maxLat = 999;
          } else if (bestScDist < bestDistSq) {
            // Di bagian tengah jalan pintas, jaga mobil tetap rapi di atas aspal pintas
            maxLat = shortcut.halfWidth - 0.85;
            lateral = (x - bestScPt.pos.x) * bestScPt.right.x + (z - bestScPt.pos.z) * bestScPt.right.z;
            activeSample = bestScPt;
          }
        }
      }

      const ramp = checkRampHeight(x, z);
      if (ramp.onRamp) {
        yOut = Math.max(yOut, ramp.y);
      }

      return {
        index: bestIdx,
        sample: activeSample,
        lateral,
        distSq: bestDistSq,
        y: yOut,
        maxLateral: maxLat,
        halfRoad: halfWidth,
        onShortcut,
        onRamp: ramp.onRamp,
        rampLaunch: ramp.launch,
      };
    }

    function getUpcomingTurn(sampleIndex) {
      // Hanya muncul ketika mobil SUDAH DEKAT dengan tikungan (+3 sampai +10 sampel)
      let maxAbs = 0;
      let bestC = 0;
      for (let k = 3; k <= 10; k++) {
        const c = samples[(sampleIndex + k) % totalSamples].signedCurve;
        if (Math.abs(c) > maxAbs) {
          maxAbs = Math.abs(c);
          bestC = c;
        }
      }
      if (bestC > 0.52) return { dir: 'sharp-left', label: '↩ TAJAM KIRI' };
      if (bestC > 0.28) return { dir: 'left', label: '↰ BELOK KIRI' };
      if (bestC < -0.52) return { dir: 'sharp-right', label: '↪ TAJAM KANAN' };
      if (bestC < -0.28) return { dir: 'right', label: '↱ BELOK KANAN' };
      return { dir: 'straight', label: '' };
    }

    function getStartPose(slotIndex) {
      const row = Math.floor(slotIndex / 2);
      const col = slotIndex % 2 === 0 ? -1 : 1;
      const sampleIdx = (((totalSamples - 4 - row * 2) % totalSamples) + totalSamples) % totalSamples;
      const s = samples[sampleIdx];
      const lateral = col * Math.min(3.1, halfWidth * 0.42);
      const pos = s.pos.clone().addScaledVector(s.right, lateral);
      return { x: pos.x, y: pos.y, z: pos.z, yaw: s.yaw, sampleIndex: sampleIdx };
    }

    const bounds = samples.reduce(
      (b, s) => ({
        minX: Math.min(b.minX, s.pos.x),
        maxX: Math.max(b.maxX, s.pos.x),
        minZ: Math.min(b.minZ, s.pos.z),
        maxZ: Math.max(b.maxZ, s.pos.z),
      }),
      { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }
    );

    scene.add(group);

    return {
      group,
      mapConfig,
      curve,
      samples,
      totalSamples,
      roadWidth,
      halfWidth,
      barrierOffset,
      checkpointIndices,
      shortcut,
      ramps,
      bounds,
      applyAtmosphere,
      queryNearest,
      getUpcomingTurn,
      updateTurnArrows,
      getStartPose,
      updateSpectators,
      dispose() {
        scene.remove(group);
        group.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      },
    };
  }

  return { buildTrack };
})();
