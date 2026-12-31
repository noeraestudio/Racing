/* ============================================================================
 * PEMBANGUN TRACK 3D & PEMBATAS JALAN — ABRIZAM RACING
 * ============================================================================
 * Membangun 4 map balapan (Sirkuit, Hutan, Kota, Kampung) dari spline tertutup
 * Catmull-Rom lengkap dengan:
 *  - Pembatas jalan 3D kiri & kanan sesuai tema (wajib di setiap map!)
 *  - Garis start/finish + gerbang + strip lintasan
 *  - Properti lingkungan khas (tribun, pohon, gedung neon, rumah kampung)
 *  - Fungsi queryNearest(x, z, hint) untuk collision pembatas anti keluar jalur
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

  function makeRoadTexture(theme) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#' + theme.roadColor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 256, 256);

    // Tekstur grain halus agar kecepatan terasa nyata
    for (let i = 0; i < 1400; i++) {
      const a = Math.random() * 0.08;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }

    // Garis tepi kiri/kanan
    ctx.fillStyle = '#' + theme.lineColor.toString(16).padStart(6, '0');
    ctx.globalAlpha = 0.72;
    ctx.fillRect(10, 0, 7, 256);
    ctx.fillRect(239, 0, 7, 256);

    // Garis putus-putus tengah
    ctx.globalAlpha = 0.85;
    for (let y = 0; y < 256; y += 64) {
      ctx.fillRect(124, y, 8, 34);
    }
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 36);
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
    g.addColorStop(0.65, '#' + bottomHex.toString(16).padStart(6, '0'));
    g.addColorStop(1, '#' + bottomHex.toString(16).padStart(6, '0'));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    return new THREE.CanvasTexture(c);
  }

  function buildTrack(scene, mapConfig) {
    const group = new THREE.Group();
    const theme = mapConfig.theme;
    const roadWidth = mapConfig.roadWidth;
    const halfWidth = roadWidth / 2;

    // 1. Langit gradien & fog sesuai tema map
    scene.background = makeSkyTexture(theme.skyTop, theme.skyBottom);
    scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);

    // 2. Bangun spline tertutup & sampel titik rapat
    const ctrlVecs = mapConfig.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(ctrlVecs, true, 'catmullrom', 0.45);
    const totalSamples = 220;
    const samples = [];

    for (let i = 0; i < totalSamples; i++) {
      const t = i / totalSamples;
      const pos = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      // Normal horizontal ke kanan (menggunakan cross tangent x UP)
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      samples.push({
        index: i,
        t,
        pos,
        tan,
        right,
        yaw: Math.atan2(tan.x, tan.z),
      });
    }

    // 3. Tanah dasar luas
    const groundGeo = new THREE.PlaneGeometry(900, 900);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: theme.groundColor,
      roughness: 0.96,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.35;
    group.add(ground);

    // 4. Mesh permukaan jalan (strip segitiga mengikuti spline)
    const roadPositions = [];
    const roadUvs = [];
    const roadIndices = [];
    const kerbPositionsA = [];
    const kerbPositionsB = [];
    const kerbWidth = 1.25;

    for (let i = 0; i <= totalSamples; i++) {
      const s = samples[i % totalSamples];
      const vCoord = (i / totalSamples) * 1.0;

      const leftP = s.pos.clone().addScaledVector(s.right, -halfWidth);
      const rightP = s.pos.clone().addScaledVector(s.right, halfWidth);
      roadPositions.push(leftP.x, leftP.y + 0.02, leftP.z);
      roadPositions.push(rightP.x, rightP.y + 0.02, rightP.z);
      roadUvs.push(0, vCoord);
      roadUvs.push(1, vCoord);

      if (i < totalSamples) {
        const base = i * 2;
        roadIndices.push(base, base + 1, base + 2);
        roadIndices.push(base + 1, base + 3, base + 2);
      }

      // Bahu/kerb kiri & kanan
      if (i < totalSamples) {
        const n = samples[(i + 1) % totalSamples];
        const target = i % 2 === 0 ? kerbPositionsA : kerbPositionsB;

        const pushQuad = (a0, b0, a1, b1) => {
          target.push(a0.x, a0.y + 0.05, a0.z, b0.x, b0.y + 0.05, b0.z, a1.x, a1.y + 0.05, a1.z);
          target.push(b0.x, b0.y + 0.05, b0.z, b1.x, b1.y + 0.05, b1.z, a1.x, a1.y + 0.05, a1.z);
        };
        // Kiri
        pushQuad(
          s.pos.clone().addScaledVector(s.right, -halfWidth - kerbWidth),
          s.pos.clone().addScaledVector(s.right, -halfWidth),
          n.pos.clone().addScaledVector(n.right, -halfWidth - kerbWidth),
          n.pos.clone().addScaledVector(n.right, -halfWidth)
        );
        // Kanan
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

    const roadMat = new THREE.MeshStandardMaterial({
      map: makeRoadTexture(theme),
      roughness: mapConfig.id === 'hutan' ? 0.92 : 0.72,
      metalness: 0.05,
    });
    group.add(new THREE.Mesh(roadGeo, roadMat));

    const kerbGeoA = new THREE.BufferGeometry();
    kerbGeoA.setAttribute('position', new THREE.Float32BufferAttribute(kerbPositionsA, 3));
    kerbGeoA.computeVertexNormals();
    group.add(new THREE.Mesh(kerbGeoA, new THREE.MeshStandardMaterial({ color: theme.kerbA, roughness: 0.8 })));

    const kerbGeoB = new THREE.BufferGeometry();
    kerbGeoB.setAttribute('position', new THREE.Float32BufferAttribute(kerbPositionsB, 3));
    kerbGeoB.computeVertexNormals();
    group.add(new THREE.Mesh(kerbGeoB, new THREE.MeshStandardMaterial({ color: theme.kerbB, roughness: 0.8 })));

    // 5. Pembatas jalan 3D kiri & kanan sesuai tema map (anti keluar lintasan)
    const barrierOffset = halfWidth + kerbWidth * 0.78;
    const bMatPrimary = new THREE.MeshStandardMaterial({
      color:
        theme.barrierType === 'guardrail'
          ? 0xcbd5e1
          : theme.barrierType === 'timber'
          ? 0x6d4c2f
          : theme.barrierType === 'city'
          ? 0x64748b
          : 0xb68952, // bambu kampung
      roughness: 0.78,
      metalness: theme.barrierType === 'guardrail' ? 0.65 : 0.05,
    });
    const bMatAccent = new THREE.MeshStandardMaterial({
      color:
        theme.barrierType === 'guardrail'
          ? 0xef4444
          : theme.barrierType === 'timber'
          ? 0x4b5563
          : theme.barrierType === 'city'
          ? 0xf97316
          : 0xe5e7eb, // tembok rendah / putih kampung
      roughness: 0.8,
    });
    const bMatPost = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

    // Buat segmen pembatas dengan mesh tergabung/efisien per 2 sampel agar ringan di HP
    const barrierPositionsP = [];
    const barrierPositionsA = [];
    const postMatrices = [];
    const propMatrices = [];
    const lampMatrices = [];
    const dummy = new THREE.Object3D();

    function pushWallQuad(target, p0, p1, yBottom, yTop) {
      target.push(
        p0.x, yBottom, p0.z, p1.x, yBottom, p1.z, p0.x, yTop, p0.z,
        p1.x, yBottom, p1.z, p1.x, yTop, p1.z, p0.x, yTop, p0.z
      );
      // Balik sisi supaya terlihat dari dalam & luar
      target.push(
        p0.x, yBottom, p0.z, p0.x, yTop, p0.z, p1.x, yBottom, p1.z,
        p1.x, yBottom, p1.z, p0.x, yTop, p0.z, p1.x, yTop, p1.z
      );
    }

    for (let i = 0; i < totalSamples; i++) {
      const s = samples[i];
      const n = samples[(i + 1) % totalSamples];

      [-1, 1].forEach((side) => {
        const p0 = s.pos.clone().addScaledVector(s.right, side * barrierOffset);
        const p1 = n.pos.clone().addScaledVector(n.right, side * barrierOffset);
        const y0 = s.pos.y;

        if (theme.barrierType === 'guardrail') {
          // Guardrail besi tinggi + strip ban/merah-putih di bawah
          pushWallQuad(barrierPositionsP, p0, p1, y0 + 0.55, y0 + 1.08);
          pushWallQuad(i % 2 === 0 ? barrierPositionsA : barrierPositionsP, p0, p1, y0 + 0.0, y0 + 0.52);
        } else if (theme.barrierType === 'timber') {
          // Pagar kayu gelondongan & tanggul batu rendah
          pushWallQuad(barrierPositionsP, p0, p1, y0 + 0.55, y0 + 1.05);
          pushWallQuad(barrierPositionsA, p0, p1, y0 - 0.1, y0 + 0.5);
        } else if (theme.barrierType === 'city') {
          // Trotoar beton tinggi + barrier oranye berselang-seling
          pushWallQuad(barrierPositionsP, p0, p1, y0 - 0.1, y0 + 0.48);
          pushWallQuad(i % 2 === 0 ? barrierPositionsA : barrierPositionsP, p0, p1, y0 + 0.48, y0 + 1.18);
        } else {
          // Kampung: pagar bambu + tembok rendah selang-seling
          pushWallQuad(barrierPositionsA, p0, p1, y0 - 0.1, y0 + 0.52);
          pushWallQuad(barrierPositionsP, p0, p1, y0 + 0.62, y0 + 1.08);
        }

        // Tiang / ban / pot pinggir jalan tiap 3 sampel
        if (i % 3 === 0) {
          dummy.position.set(p0.x, y0 + 0.65, p0.z);
          dummy.rotation.set(0, s.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          postMatrices.push(dummy.matrix.clone());
        }

        // Lampu jalan kota tiap 7 sampel
        if (theme.barrierType === 'city' && i % 7 === 0) {
          const lp = s.pos.clone().addScaledVector(s.right, side * (barrierOffset + 1.2));
          dummy.position.set(lp.x, y0, lp.z);
          dummy.rotation.set(0, s.yaw + (side > 0 ? Math.PI : 0), 0);
          dummy.updateMatrix();
          lampMatrices.push(dummy.matrix.clone());
        }

        // Properti pinggir lintasan (pohon / gedung / rumah / tribun)
        if (i % 5 === 0) {
          const distExtra =
            theme.barrierType === 'city'
              ? 12 + Math.random() * 14
              : theme.barrierType === 'guardrail'
              ? 12 + Math.random() * 18
              : 6 + Math.random() * 16;
          const pp = s.pos.clone().addScaledVector(s.right, side * (barrierOffset + distExtra));
          propMatrices.push({ x: pp.x, y: y0, z: pp.z, yaw: s.yaw, side, idx: i });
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

    // Tiang pembatas / pot / ban
    if (postMatrices.length > 0) {
      let postGeo;
      if (theme.barrierType === 'guardrail') {
        postGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.72, 10);
      } else if (theme.barrierType === 'kampung') {
        postGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.95, 8);
      } else {
        postGeo = new THREE.BoxGeometry(0.32, 1.32, 0.32);
      }
      const postInst = new THREE.InstancedMesh(postGeo, bMatPost, postMatrices.length);
      postMatrices.forEach((m, idx) => postInst.setMatrixAt(idx, m));
      postInst.instanceMatrix.needsUpdate = true;
      group.add(postInst);
    }

    // 6. Properti lingkungan khas per tema
    if (theme.barrierType === 'city') {
      // Gedung-gedung malam neon
      const bColors = [0x1e293b, 0x0f172a, 0x334155, 0x1e1b4b];
      propMatrices.forEach((p, k) => {
        const h = 14 + (k * 17) % 36;
        const w = 8 + (k * 7) % 8;
        const d = 8 + (k * 5) % 8;
        const mat = new THREE.MeshStandardMaterial({ color: bColors[k % bColors.length], roughness: 0.65 });
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        b.position.set(p.x, p.y + h / 2 - 0.3, p.z);
        b.rotation.y = p.yaw;
        group.add(b);

        // Pita neon di puncak gedung
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.15, 0.55, d + 0.15),
          new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? 0x06b6d4 : 0xf97316 })
        );
        strip.position.set(p.x, p.y + h - 1.2, p.z);
        strip.rotation.y = p.yaw;
        group.add(strip);
      });

      // Lampu jalan kota
      const poleGeo = new THREE.BoxGeometry(0.24, 6.2, 0.24);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569 });
      const glowGeo = new THREE.BoxGeometry(1.1, 0.25, 0.45);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      lampMatrices.forEach((mat4) => {
        const g = new THREE.Group();
        g.applyMatrix4(mat4);
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 3.1;
        const lamp = new THREE.Mesh(glowGeo, glowMat);
        lamp.position.set(0.6, 6.1, 0);
        g.add(pole, lamp);
        group.add(g);
      });
    } else if (theme.barrierType === 'timber') {
      // Hutan lebat: pohon pinus & batu besar
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.44, 3.6, 6);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.95 });
      const crownGeo = new THREE.ConeGeometry(2.6, 6.8, 7);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.9 });
      const rockGeo = new THREE.DodecahedronGeometry(1.3, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92 });

      propMatrices.forEach((p, k) => {
        const s = 0.85 + (k % 5) * 0.2;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(p.x, p.y + 1.8 * s, p.z);
        trunk.scale.setScalar(s);
        const crown = new THREE.Mesh(crownGeo, crownMat);
        crown.position.set(p.x, p.y + 5.8 * s, p.z);
        crown.scale.setScalar(s);
        group.add(trunk, crown);

        if (k % 3 === 0) {
          const rock = new THREE.Mesh(rockGeo, rockMat);
          rock.position.set(p.x + (p.side * -3), p.y + 0.5, p.z);
          rock.scale.set(1.2, 0.7, 1.0);
          group.add(rock);
        }
      });
    } else if (theme.barrierType === 'kampung') {
      // Kampung Indonesia: rumah atap genteng oranye & pohon kelapa/tropis
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.85 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78552b, roughness: 0.95 });

      propMatrices.forEach((p, k) => {
        if (k % 3 === 0) {
          // Rumah kampung sederhana
          const house = new THREE.Group();
          const wall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.6, 5.5), wallMat);
          wall.position.y = 1.8;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(5.1, 2.8, 4), roofMat);
          roof.position.y = 4.9;
          roof.rotation.y = Math.PI / 4;
          house.add(wall, roof);
          house.position.set(p.x, p.y, p.z);
          house.rotation.y = p.yaw;
          group.add(house);
        } else {
          // Pohon rindang / palem kampung
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 4.6, 6), trunkMat);
          trunk.position.set(p.x, p.y + 2.3, p.z);
          const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.3, 7, 6), leafMat);
          canopy.position.set(p.x, p.y + 5.2, p.z);
          group.add(trunk, canopy);
        }
      });
    } else {
      // Sirkuit: tribun penonton, menara & pohon tepi sirkuit
      const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
      const treeMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.9 });

      propMatrices.forEach((p, k) => {
        if (k % 4 === 0 && k < 30) {
          const stand = new THREE.Group();
          const base = new THREE.Mesh(new THREE.BoxGeometry(12, 4.8, 7), standMat);
          base.position.y = 2.4;
          const roof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.6, 8), roofMat);
          roof.position.y = 5.4;
          stand.add(base, roof);
          stand.position.set(p.x, p.y, p.z);
          stand.rotation.y = p.yaw + Math.PI / 2;
          group.add(stand);
        } else {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 3.0, 6), trunkMat);
          trunk.position.set(p.x, p.y + 1.5, p.z);
          const top = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), treeMat);
          top.position.set(p.x, p.y + 4.0, p.z);
          group.add(trunk, top);
        }
      });
    }

    // 7. Garis Start / Finish & Gerbang Gantry
    const startS = samples[0];
    const finishLineGeo = new THREE.PlaneGeometry(roadWidth, 3.2);
    finishLineGeo.rotateX(-Math.PI / 2);
    const finishLineMat = new THREE.MeshBasicMaterial({ map: makeCheckeredTexture() });
    const finishLine = new THREE.Mesh(finishLineGeo, finishLineMat);
    finishLine.position.set(startS.pos.x, startS.pos.y + 0.08, startS.pos.z);
    finishLine.rotation.y = startS.yaw;
    group.add(finishLine);

    const gantry = new THREE.Group();
    const gPillarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.35 });
    const gBannerMat = new THREE.MeshBasicMaterial({ map: makeCheckeredTexture() });
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.6, 0.8), gPillarMat);
    leftPillar.position.set(-halfWidth - 0.8, 3.8, 0);
    const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.6, 0.8), gPillarMat);
    rightPillar.position.set(halfWidth + 0.8, 3.8, 0);
    // Tekstur spanduk sponsor resmi: NOERAE STUDIO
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

      // Pita aksen merah & cyan khas balap
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(0, 0, 512, 10);
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(0, 118, 512, 10);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 10, 16, 108);
      ctx.fillRect(496, 10, 16, 108);

      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPONSOR RESMI', 256, 40);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 50px system-ui, -apple-system, sans-serif';
      ctx.fillText('NOERAE STUDIO', 256, 92);

      return new THREE.CanvasTexture(c);
    }

    const sponsorTex = makeSponsorTexture();
    const sponsorMat = new THREE.MeshBasicMaterial({ map: sponsorTex, side: THREE.DoubleSide });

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

    // 7b. Spanduk Sponsor Noerae Studio di pinggir lintasan seluruh map
    const boardPostGeo = new THREE.BoxGeometry(0.18, 2.1, 0.18);
    const boardPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const boardFaceGeo = new THREE.PlaneGeometry(7.2, 1.75);
    for (let i = 10; i < totalSamples; i += 14) {
      const s = samples[i];
      const side = (i / 14) % 2 === 0 ? 1 : -1;
      const bp = s.pos.clone().addScaledVector(s.right, side * (barrierOffset + 2.1));
      const board = new THREE.Group();
      const postL = new THREE.Mesh(boardPostGeo, boardPostMat);
      postL.position.set(-2.9, 1.05, 0);
      const postR = new THREE.Mesh(boardPostGeo, boardPostMat);
      postR.position.set(2.9, 1.05, 0);
      const face = new THREE.Mesh(boardFaceGeo, sponsorMat);
      face.position.set(0, 1.95, 0);
      board.add(postL, postR, face);
      board.position.set(bp.x, s.pos.y, bp.z);
      board.rotation.y = s.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      group.add(board);
    }

    // 7c. NPC Penonton di pinggir sirkuit (di luar pembatas agar aman)
    const spectators = [];
    const shirtColors = [0xef4444, 0x06b6d4, 0xf59e0b, 0x22c55e, 0xa855f7, 0xf8fafc, 0xec4899, 0x38bdf8];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
    const legsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const headGeo = new THREE.SphereGeometry(0.24, 6, 6);
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.62, 0.28);
    const legGeo = new THREE.BoxGeometry(0.18, 0.56, 0.18);
    const armGeo = new THREE.BoxGeometry(0.13, 0.48, 0.13);

    function spawnSpectatorCluster(sampleIdx, side, count) {
      const s = samples[sampleIdx % totalSamples];
      for (let c = 0; c < count; c++) {
        const along = (c - count / 2) * 1.15;
        const depth = barrierOffset + 2.4 + (c % 2) * 1.15;
        const pos = s.pos
          .clone()
          .addScaledVector(s.right, side * depth)
          .addScaledVector(s.tan, along);

        const person = new THREE.Group();
        const shirtMat = new THREE.MeshStandardMaterial({
          color: shirtColors[(sampleIdx + c * 3) % shirtColors.length],
          roughness: 0.75,
        });
        const legL = new THREE.Mesh(legGeo, legsMat);
        legL.position.set(-0.12, 0.28, 0);
        const legR = new THREE.Mesh(legGeo, legsMat);
        legR.position.set(0.12, 0.28, 0);
        const torso = new THREE.Mesh(torsoGeo, shirtMat);
        torso.position.y = 0.88;
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 1.44;
        const armL = new THREE.Mesh(armGeo, shirtMat);
        armL.position.set(-0.32, 1.05, 0);
        const armR = new THREE.Mesh(armGeo, shirtMat);
        armR.position.set(0.32, 1.05, 0);
        person.add(legL, legR, torso, head, armL, armR);
        person.position.set(pos.x, s.pos.y, pos.z);
        // Menghadap ke dalam lintasan
        person.rotation.y = s.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        person.userData = {
          baseY: s.pos.y,
          phase: Math.random() * Math.PI * 2,
          armL,
          armR,
        };
        group.add(person);
        spectators.push(person);
      }
    }

    // Tempatkan kelompok penonton di area start/finish & tikungan ramai
    for (let i = 0; i < totalSamples; i += 18) {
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

    // 8. Checkpoint index untuk validasi lap (3 checkpoint merata di sekitar track)
    const checkpointIndices = [
      Math.floor(totalSamples * 0.25),
      Math.floor(totalSamples * 0.5),
      Math.floor(totalSamples * 0.75),
    ];

    // Query titik terdekat track untuk fisika pembatas jalan & AI waypoint
    function queryNearest(x, z, hintIndex) {
      let bestIdx = 0;
      let bestDistSq = Infinity;

      const startScan = hintIndex !== undefined && hintIndex >= 0 ? hintIndex - 16 : 0;
      const endScan = hintIndex !== undefined && hintIndex >= 0 ? hintIndex + 16 : totalSamples - 1;

      for (let i = startScan; i <= endScan; i++) {
        const idx = ((i % totalSamples) + totalSamples) % totalSamples;
        const p = samples[idx].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }

      // Fallback full scan jika mobil berpindah jauh (mis. teleport/reset)
      if (bestDistSq > 900) {
        for (let i = 0; i < totalSamples; i++) {
          const p = samples[i].pos;
          const dx = x - p.x;
          const dz = z - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = i;
          }
        }
      }

      const s = samples[bestIdx];
      const dx = x - s.pos.x;
      const dz = z - s.pos.z;
      const lateral = dx * s.right.x + dz * s.right.z;

      return {
        index: bestIdx,
        sample: s,
        lateral,
        distSq: bestDistSq,
        y: s.pos.y,
        maxLateral: barrierOffset - 1.15,
        halfRoad: halfWidth,
      };
    }

    // Ambil titik posisi grid start untuk hingga 9+ mobil (Pemain + 8 Bot)
    function getStartPose(slotIndex) {
      const row = Math.floor(slotIndex / 2);
      const col = slotIndex % 2 === 0 ? -1 : 1;
      const sampleIdx = (((totalSamples - 4 - row * 2) % totalSamples) + totalSamples) % totalSamples;
      const s = samples[sampleIdx];
      const lateral = col * Math.min(3.1, halfWidth * 0.42);
      const pos = s.pos.clone().addScaledVector(s.right, lateral);
      return {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        yaw: s.yaw,
        sampleIndex: sampleIdx,
      };
    }

    // Data 2D sederhana untuk Mini-map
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
      bounds,
      queryNearest,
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
