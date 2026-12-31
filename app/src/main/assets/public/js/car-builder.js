/* ============================================================================
 * PEMBUAT MOBIL 3D PROCEDURAL — ABRIZAM RACING
 * ============================================================================
 * Membangun 5 siluet mobil 3D berbeda menggunakan primitif Three.js:
 * Hatchback, Sedan Sport, SUV Off-Road, Pickup Drift, dan Supercar.
 * Arah depan mobil lokal = sumbu +Z.
 * ========================================================================== */

window.AbrizamCarBuilder = (function () {
  const wheelGeoCache = {};

  function getWheelGeo(radius, width) {
    const key = `${radius.toFixed(2)}_${width.toFixed(2)}`;
    if (!wheelGeoCache[key]) {
      wheelGeoCache[key] = new THREE.CylinderGeometry(radius, radius, width, 16);
      wheelGeoCache[key].rotateZ(Math.PI / 2);
    }
    return wheelGeoCache[key];
  }

  function createWheel(radius, width, rimColor) {
    const pivot = new THREE.Group();
    const spin = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.85,
      metalness: 0.08,
    });
    const tire = new THREE.Mesh(getWheelGeo(radius, width), tireMat);
    spin.add(tire);

    const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.03, 12);
    rimGeo.rotateZ(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: rimColor || 0xe2e8f0,
      roughness: 0.28,
      metalness: 0.78,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spin.add(rim);

    // Palang velg supaya putaran roda terlihat jelas
    const spokeGeo = new THREE.BoxGeometry(width + 0.06, radius * 0.95, 0.09);
    const spokeMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
    const spoke1 = new THREE.Mesh(spokeGeo, spokeMat);
    const spoke2 = new THREE.Mesh(spokeGeo, spokeMat);
    spoke2.rotation.x = Math.PI / 2;
    spin.add(spoke1, spoke2);

    pivot.add(spin);
    pivot.userData.spin = spin;
    return pivot;
  }

  function addBox(parent, w, h, l, mat, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }

  function buildCar(carId, colorHex) {
    const root = new THREE.Group();
    const bodyTilt = new THREE.Group();
    root.add(bodyTilt);

    const paintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex || '#ef4444'),
      roughness: 0.22,
      metalness: 0.56,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.62,
      metalness: 0.35,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.14,
      metalness: 0.92,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.95,
      transparent: true,
      opacity: 0.86,
    });
    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfefce8 });
    const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // Parameter roda default
    let wRadius = 0.38;
    let wWidth = 0.28;
    let wTrack = 0.98;
    let wFrontZ = 1.28;
    let wRearZ = -1.28;
    let rimColor = 0xe2e8f0;
    let hoodY = 1.1;
    let cockpitPos = { x: 0, y: 1.16, z: 0.05 };
    let exhaustOffsets = [[-0.45, 0.34, -2.05], [0.45, 0.34, -2.05]];

    if (carId === 'hatchback') {
      wRadius = 0.35; wTrack = 0.96; wFrontZ = 1.22; wRearZ = -1.22;
      hoodY = 0.96; cockpitPos = { x: 0, y: 1.18, z: 0.1 };
      exhaustOffsets = [[-0.42, 0.32, -1.96], [0.42, 0.32, -1.96]];

      // Bodi kompak membulat
      addBox(bodyTilt, 1.86, 0.56, 3.85, paintMat, 0, 0.62, 0);
      addBox(bodyTilt, 1.9, 0.16, 3.92, trimMat, 0, 0.34, 0);
      // Kabin hatchback tinggi sampai belakang
      addBox(bodyTilt, 1.62, 0.56, 2.2, paintMat, 0, 1.15, -0.35);
      addBox(bodyTilt, 1.54, 0.42, 0.12, glassMat, 0, 1.12, 0.78, -0.34);
      addBox(bodyTilt, 1.52, 0.4, 0.12, glassMat, 0, 1.14, -1.44, 0.25);
      addBox(bodyTilt, 1.66, 0.36, 1.55, glassMat, 0, 1.14, -0.35);
      // Spoiler atap kecil
      addBox(bodyTilt, 1.6, 0.08, 0.32, trimMat, 0, 1.44, -1.42, 0.18);
      // Lampu
      addBox(bodyTilt, 0.42, 0.16, 0.1, headlightMat, -0.58, 0.68, 1.92);
      addBox(bodyTilt, 0.42, 0.16, 0.1, headlightMat, 0.58, 0.68, 1.92);
      addBox(bodyTilt, 0.44, 0.16, 0.1, taillightMat, -0.58, 0.72, -1.92);
      addBox(bodyTilt, 0.44, 0.16, 0.1, taillightMat, 0.58, 0.72, -1.92);
      // Grill
      addBox(bodyTilt, 0.85, 0.22, 0.08, trimMat, 0, 0.52, 1.93);
    } else if (carId === 'sedan') {
      wRadius = 0.37; wTrack = 1.02; wFrontZ = 1.42; wRearZ = -1.42;
      rimColor = 0xf1f5f9;
      hoodY = 0.92; cockpitPos = { x: 0, y: 1.12, z: 0.05 };
      exhaustOffsets = [[-0.52, 0.32, -2.26], [0.52, 0.32, -2.26]];

      // Bodi sedan panjang aerodinamis
      addBox(bodyTilt, 1.96, 0.5, 4.42, paintMat, 0, 0.58, 0);
      addBox(bodyTilt, 2.02, 0.15, 4.48, trimMat, 0, 0.32, 0);
      // Kabin miring
      addBox(bodyTilt, 1.68, 0.48, 1.95, paintMat, 0, 1.06, -0.1);
      addBox(bodyTilt, 1.62, 0.38, 0.14, glassMat, 0, 1.04, 0.9, -0.46);
      addBox(bodyTilt, 1.6, 0.36, 0.14, glassMat, 0, 1.04, -1.08, 0.48);
      addBox(bodyTilt, 1.72, 0.32, 1.38, glassMat, 0, 1.05, -0.1);
      // Spoiler sport belakang
      addBox(bodyTilt, 0.1, 0.24, 0.22, trimMat, -0.68, 0.95, -2.02);
      addBox(bodyTilt, 0.1, 0.24, 0.22, trimMat, 0.68, 0.95, -2.02);
      addBox(bodyTilt, 1.88, 0.08, 0.38, trimMat, 0, 1.08, -2.08, 0.14);
      // Strip balap kap mesin
      addBox(bodyTilt, 0.28, 0.03, 4.2, chromeMat, 0, 0.85, 0.05);
      // Lampu
      addBox(bodyTilt, 0.48, 0.13, 0.1, headlightMat, -0.62, 0.62, 2.2);
      addBox(bodyTilt, 0.48, 0.13, 0.1, headlightMat, 0.62, 0.62, 2.2);
      addBox(bodyTilt, 1.4, 0.12, 0.08, taillightMat, 0, 0.66, -2.21);
      addBox(bodyTilt, 0.9, 0.22, 0.08, trimMat, 0, 0.48, 2.21);
    } else if (carId === 'suv') {
      wRadius = 0.46; wWidth = 0.34; wTrack = 1.1; wFrontZ = 1.42; wRearZ = -1.42;
      rimColor = 0xcbd5e1;
      hoodY = 1.24; cockpitPos = { x: 0, y: 1.48, z: 0.12 };
      exhaustOffsets = [[-0.54, 0.42, -2.28], [0.54, 0.42, -2.28]];

      // Bodi tinggi gagah SUV off-road
      addBox(bodyTilt, 2.12, 0.72, 4.44, paintMat, 0, 0.84, 0);
      addBox(bodyTilt, 2.18, 0.22, 4.54, trimMat, 0, 0.48, 0);
      // Kabin kotak besar
      addBox(bodyTilt, 1.9, 0.66, 2.65, paintMat, 0, 1.5, -0.45);
      addBox(bodyTilt, 1.8, 0.48, 0.14, glassMat, 0, 1.46, 0.9, -0.26);
      addBox(bodyTilt, 1.78, 0.46, 0.14, glassMat, 0, 1.46, -1.78, 0.15);
      addBox(bodyTilt, 1.94, 0.42, 2.1, glassMat, 0, 1.46, -0.45);
      // Roof rack + lampu sorot atap
      addBox(bodyTilt, 1.52, 0.08, 1.9, trimMat, 0, 1.88, -0.5);
      addBox(bodyTilt, 0.28, 0.12, 0.12, headlightMat, -0.45, 1.92, 0.38);
      addBox(bodyTilt, 0.28, 0.12, 0.12, headlightMat, 0, 1.92, 0.38);
      addBox(bodyTilt, 0.28, 0.12, 0.12, headlightMat, 0.45, 1.92, 0.38);
      // Ban serep belakang
      const spare = new THREE.Mesh(getWheelGeo(0.4, 0.24), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }));
      spare.rotation.y = Math.PI / 2;
      spare.position.set(0, 1.0, -2.32);
      bodyTilt.add(spare);
      // Bullbar depan
      addBox(bodyTilt, 1.8, 0.26, 0.18, chromeMat, 0, 0.62, 2.28);
      // Lampu
      addBox(bodyTilt, 0.44, 0.2, 0.1, headlightMat, -0.66, 0.92, 2.21);
      addBox(bodyTilt, 0.44, 0.2, 0.1, headlightMat, 0.66, 0.92, 2.21);
      addBox(bodyTilt, 0.34, 0.32, 0.1, taillightMat, -0.82, 0.96, -2.21);
      addBox(bodyTilt, 0.34, 0.32, 0.1, taillightMat, 0.82, 0.96, -2.21);
    } else if (carId === 'pickup') {
      wRadius = 0.43; wWidth = 0.32; wTrack = 1.08; wFrontZ = 1.54; wRearZ = -1.48;
      rimColor = 0xfbbf24;
      hoodY = 1.12; cockpitPos = { x: 0, y: 1.38, z: 0.42 };
      exhaustOffsets = [[-0.58, 0.38, -2.38], [0.58, 0.38, -2.38]];

      // Sasis & bodi pickup drift
      addBox(bodyTilt, 2.08, 0.62, 4.72, paintMat, 0, 0.72, 0);
      addBox(bodyTilt, 2.14, 0.18, 4.78, trimMat, 0, 0.42, 0);
      // Kabin depan saja
      addBox(bodyTilt, 1.86, 0.62, 1.58, paintMat, 0, 1.32, 0.35);
      addBox(bodyTilt, 1.76, 0.44, 0.12, glassMat, 0, 1.3, 1.14, -0.32);
      addBox(bodyTilt, 1.76, 0.42, 0.12, glassMat, 0, 1.3, -0.44, 0.08);
      addBox(bodyTilt, 1.9, 0.38, 1.12, glassMat, 0, 1.3, 0.36);
      // Bak belakang terbuka + rollbar drift
      addBox(bodyTilt, 1.66, 0.18, 1.7, trimMat, 0, 0.94, -1.38);
      addBox(bodyTilt, 0.1, 0.62, 0.1, chromeMat, -0.78, 1.28, -0.58);
      addBox(bodyTilt, 0.1, 0.62, 0.1, chromeMat, 0.78, 1.28, -0.58);
      addBox(bodyTilt, 1.64, 0.1, 0.1, chromeMat, 0, 1.58, -0.58);
      addBox(bodyTilt, 0.1, 0.62, 1.2, chromeMat, -0.78, 1.25, -1.16, 0.45);
      addBox(bodyTilt, 0.1, 0.62, 1.2, chromeMat, 0.78, 1.25, -1.16, 0.45);
      // Wing drift di ekor bak
      addBox(bodyTilt, 1.96, 0.08, 0.32, trimMat, 0, 1.15, -2.26, 0.16);
      // Lampu
      addBox(bodyTilt, 0.48, 0.18, 0.1, headlightMat, -0.66, 0.8, 2.35);
      addBox(bodyTilt, 0.48, 0.18, 0.1, headlightMat, 0.66, 0.8, 2.35);
      addBox(bodyTilt, 0.32, 0.34, 0.1, taillightMat, -0.84, 0.82, -2.35);
      addBox(bodyTilt, 0.32, 0.34, 0.1, taillightMat, 0.84, 0.82, -2.35);
    } else if (carId === 'hypercar') {
      // Hypercar GT — agresif, sayap ganda, sirip tengah, aksen neon
      wRadius = 0.36; wWidth = 0.36; wTrack = 1.1; wFrontZ = 1.48; wRearZ = -1.48;
      rimColor = 0x38bdf8;
      hoodY = 0.72; cockpitPos = { x: 0, y: 0.92, z: 0.12 };
      exhaustOffsets = [[-0.28, 0.32, -2.38], [0, 0.34, -2.38], [0.28, 0.32, -2.38]];

      addBox(bodyTilt, 2.16, 0.34, 4.68, paintMat, 0, 0.44, 0);
      addBox(bodyTilt, 2.24, 0.12, 4.78, trimMat, 0, 0.24, 0);
      addBox(bodyTilt, 2.0, 0.2, 1.35, paintMat, 0, 0.5, 1.72, 0.16);
      addBox(bodyTilt, 0.22, 0.04, 4.5, chromeMat, 0, 0.63, 0.02);
      // Side aero pods
      addBox(bodyTilt, 0.3, 0.34, 1.45, trimMat, -1.04, 0.52, -0.3);
      addBox(bodyTilt, 0.3, 0.34, 1.45, trimMat, 1.04, 0.52, -0.3);
      // Kokpit jet + roof scoop + shark fin
      addBox(bodyTilt, 1.54, 0.36, 2.15, glassMat, 0, 0.82, 0.08);
      addBox(bodyTilt, 1.1, 0.12, 1.05, paintMat, 0, 1.0, 0.0);
      addBox(bodyTilt, 0.14, 0.34, 1.15, paintMat, 0, 1.0, -1.05);
      // Dual endplate GT Wing
      addBox(bodyTilt, 0.08, 0.48, 0.55, trimMat, -0.96, 0.94, -2.22);
      addBox(bodyTilt, 0.08, 0.48, 0.55, trimMat, 0.96, 0.94, -2.22);
      addBox(bodyTilt, 2.22, 0.08, 0.52, paintMat, 0, 1.12, -2.24, 0.18);
      // Lampu LED futuristik
      addBox(bodyTilt, 0.62, 0.08, 0.12, headlightMat, -0.66, 0.52, 2.34);
      addBox(bodyTilt, 0.62, 0.08, 0.12, headlightMat, 0.66, 0.52, 2.34);
      addBox(bodyTilt, 1.88, 0.09, 0.09, taillightMat, 0, 0.56, -2.35);
    } else {
      // Supercar — rendah, lebar, sayap belakang GT agresif
      wRadius = 0.36; wWidth = 0.34; wTrack = 1.07; wFrontZ = 1.44; wRearZ = -1.44;
      rimColor = 0xfde047;
      hoodY = 0.76; cockpitPos = { x: 0, y: 0.94, z: 0.1 };
      exhaustOffsets = [[-0.22, 0.32, -2.32], [0.22, 0.32, -2.32]];

      // Bodi ceper aerodinamis
      addBox(bodyTilt, 2.1, 0.38, 4.56, paintMat, 0, 0.48, 0);
      addBox(bodyTilt, 2.18, 0.12, 4.68, trimMat, 0, 0.25, 0);
      // Nose splitter depan miring
      addBox(bodyTilt, 1.95, 0.22, 1.2, paintMat, 0, 0.56, 1.65, 0.14);
      // Side air intake
      addBox(bodyTilt, 0.26, 0.36, 1.15, trimMat, -1.0, 0.54, -0.45);
      addBox(bodyTilt, 0.26, 0.36, 1.15, trimMat, 1.0, 0.54, -0.45);
      // Kokpit jet rendah
      addBox(bodyTilt, 1.56, 0.38, 2.1, glassMat, 0, 0.84, 0.08);
      addBox(bodyTilt, 1.26, 0.12, 1.18, paintMat, 0, 1.03, -0.04);
      // Rear diffuser + GT Wing besar
      addBox(bodyTilt, 0.1, 0.38, 0.28, trimMat, -0.78, 0.82, -2.1);
      addBox(bodyTilt, 0.1, 0.38, 0.28, trimMat, 0.78, 0.82, -2.1);
      addBox(bodyTilt, 2.14, 0.08, 0.48, trimMat, 0, 1.04, -2.18, 0.16);
      // Lampu LED tipis
      addBox(bodyTilt, 0.56, 0.09, 0.12, headlightMat, -0.66, 0.55, 2.26);
      addBox(bodyTilt, 0.56, 0.09, 0.12, headlightMat, 0.66, 0.55, 2.26);
      addBox(bodyTilt, 1.78, 0.1, 0.09, taillightMat, 0, 0.58, -2.28);
    }

    // Spion samping realistis di semua mobil
    addBox(bodyTilt, 0.22, 0.12, 0.18, trimMat, -wTrack + 0.02, hoodY + 0.04, 0.62);
    addBox(bodyTilt, 0.22, 0.12, 0.18, trimMat, wTrack - 0.02, hoodY + 0.04, 0.62);

    // Sorotan lampu depan lembut ke aspal
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamGeo = new THREE.PlaneGeometry(1.1, 4.4);
    beamGeo.rotateX(-Math.PI / 2);
    const beamL = new THREE.Mesh(beamGeo, beamMat);
    beamL.position.set(-0.62, 0.08, wFrontZ + 2.8);
    const beamR = new THREE.Mesh(beamGeo, beamMat);
    beamR.position.set(0.62, 0.08, wFrontZ + 2.8);
    root.add(beamL, beamR);

    // Kubah Perisai Energi (muncul saat item PERISAI aktif)
    const shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.65, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        wireframe: false,
        depthWrite: false,
      })
    );
    shieldMesh.scale.set(0.75, 0.62, 1.15);
    shieldMesh.position.y = 0.95;
    shieldMesh.visible = false;
    root.add(shieldMesh);

    // 4 roda (2 depan dapat belok, 2 belakang tetap)
    const wheelFL = createWheel(wRadius, wWidth, rimColor);
    const wheelFR = createWheel(wRadius, wWidth, rimColor);
    const wheelRL = createWheel(wRadius, wWidth, rimColor);
    const wheelRR = createWheel(wRadius, wWidth, rimColor);

    wheelFL.position.set(wTrack, wRadius, wFrontZ);
    wheelFR.position.set(-wTrack, wRadius, wFrontZ);
    wheelRL.position.set(wTrack, wRadius, wRearZ);
    wheelRR.position.set(-wTrack, wRadius, wRearZ);

    root.add(wheelFL, wheelFR, wheelRL, wheelRR);

    // Api semburan Nitro di knalpot
    const nitroFlames = [];
    const flameGeo = new THREE.ConeGeometry(0.18, 1.15, 8);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    exhaustOffsets.forEach(([ex, ey, ez]) => {
      const f = new THREE.Mesh(flameGeo, flameMat);
      f.position.set(ex, ey, ez - 0.55);
      f.visible = false;
      bodyTilt.add(f);
      nitroFlames.push(f);
    });

    // Bayangan lembut di bawah mobil (ringan untuk performa HP)
    const shadowGeo = new THREE.PlaneGeometry(wTrack * 2.55, Math.abs(wFrontZ - wRearZ) + 1.9);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.04;
    root.add(shadow);

    // Indikator lampu rem menyala
    const brakeGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff2222,
      transparent: true,
      opacity: 0.0,
    });
    const brakeGlow = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.24, 0.14), brakeGlowMat);
    brakeGlow.position.set(0, 0.66, wRearZ - 0.95);
    bodyTilt.add(brakeGlow);

    // Dasbor sederhana untuk Kamera Kokpit
    const dash = new THREE.Group();
    const dashBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.22, 0.32),
      new THREE.MeshBasicMaterial({ color: 0x0f172a })
    );
    dashBody.position.set(0, -0.26, 0.52);
    const wheelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.025, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    wheelRing.position.set(0.24, -0.18, 0.42);
    dash.add(dashBody, wheelRing);
    dash.position.set(cockpitPos.x, cockpitPos.y, cockpitPos.z);
    dash.visible = false;
    bodyTilt.add(dash);

    // --- LABEL NAMA PEMBALAP (SATU SAJA, MELAYANG DI ATAS MOBIL) ---
    let nameSprite = null;

    function makeNameTexture(text, isPlayer) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 64);

      ctx.fillStyle = isPlayer ? 'rgba(6, 182, 212, 0.92)' : 'rgba(15, 23, 42, 0.84)';
      const r = 18;
      ctx.beginPath();
      ctx.moveTo(r + 8, 8);
      ctx.lineTo(248 - r, 8);
      ctx.quadraticCurveTo(248, 8, 248, 8 + r);
      ctx.lineTo(248, 56 - r);
      ctx.quadraticCurveTo(248, 56, 248 - r, 56);
      ctx.lineTo(r + 8, 56);
      ctx.quadraticCurveTo(8, 56, 8, 56 - r);
      ctx.lineTo(8, 8 + r);
      ctx.quadraticCurveTo(8, 8, r + 8, 8);
      ctx.closePath();
      ctx.fill();

      ctx.lineWidth = 4;
      ctx.strokeStyle = isPlayer ? '#ffffff' : 'rgba(148, 163, 184, 0.8)';
      ctx.stroke();

      ctx.fillStyle = isPlayer ? '#0f172a' : '#f8fafc';
      ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = (text || 'Pembalap').slice(0, 14).toUpperCase();
      ctx.fillText(label, 128, 33);

      const tex = new THREE.CanvasTexture(c);
      return tex;
    }

    function setDriverName(text, isPlayer) {
      if (!text) return;
      const tex = makeNameTexture(text, isPlayer);
      const labelY = carId === 'suv' ? 2.72 : carId === 'pickup' ? 2.52 : 2.28;

      if (!nameSprite) {
        const sMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        nameSprite = new THREE.Sprite(sMat);
        nameSprite.scale.set(2.35, 0.58, 1);
        nameSprite.position.set(0, labelY, 0);
        root.add(nameSprite);
      } else {
        if (nameSprite.material.map) nameSprite.material.map.dispose();
        nameSprite.material.map = tex;
        nameSprite.material.needsUpdate = true;
      }
    }

    root.userData = {
      bodyTilt,
      paintMat,
      wheels: [wheelFL, wheelFR, wheelRL, wheelRR],
      frontWheels: [wheelFL, wheelFR],
      nitroFlames,
      brakeGlowMat,
      hoodY,
      cockpitPos,
      dash,
      setColor(hex) {
        paintMat.color.set(hex);
      },
      setDriverName,
      setLabelVisible(vis) {
        if (nameSprite) nameSprite.visible = !!vis;
      },
      setShieldActive(active) {
        shieldMesh.visible = !!active;
      },
      setVisuals(speed, steerAngle, isNitro, isBraking, dt, pitchAngle) {
        // Putar roda sesuai kecepatan
        const rotDelta = (speed / Math.max(0.3, wRadius)) * dt;
        this.wheels.forEach((w) => {
          w.userData.spin.rotation.x += rotDelta;
        });
        // Belok roda depan (ingat: sumbu +Z ke depan, kanan = -X)
        const visualSteer = -steerAngle * 0.45;
        this.frontWheels.forEach((w) => {
          w.rotation.y = visualSteer;
        });
        // Kemiringan bodi saat belok & lompat di ramp
        bodyTilt.rotation.z = THREE.MathUtils.lerp(bodyTilt.rotation.z, steerAngle * Math.min(1, Math.abs(speed) / 35) * 0.06, 0.2);
        bodyTilt.rotation.x = THREE.MathUtils.lerp(bodyTilt.rotation.x, pitchAngle || 0, 0.2);
        // Api nitro
        nitroFlames.forEach((fl) => {
          fl.visible = !!isNitro;
          if (isNitro) {
            fl.scale.set(0.85 + Math.random() * 0.35, 0.85 + Math.random() * 0.35, 0.75 + Math.random() * 0.7);
          }
        });
        // Lampu rem
        brakeGlowMat.opacity = isBraking ? 0.85 : 0.0;
      },
    };

    return root;
  }

  return { buildCar };
})();
