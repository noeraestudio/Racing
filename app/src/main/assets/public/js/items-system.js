/* ============================================================================
 * SISTEM ITEM JALAN, TURBO ORB & SENJATA ACAK — ABRIZAM RACING
 * ============================================================================
 * Item di jalur balap:
 *  - Turbo Orb (Cyan): langsung mengisi nitro +40% & dorongan kecepatan kecil.
 *  - Kotak Item Acak (?): memberi 1 item acak untuk tombol ITEM:
 *      * missile (Rudal)   : mengejar lawan di depan & meledak!
 *      * bomb    (Bom)     : ranjau berkedip di belakang mobil.
 *      * oil     (Minyak)  : genangan licin membuat lawan tergelincir.
 *      * shield  (Perisai) : kubah energi pelindung 6 detik.
 *      * boost   (Turbo+)  : dorongan super kencang + nitro penuh.
 *      * emp     (EMP)     : gelombang kejut petir memperlambat lawan sekitar.
 * ========================================================================== */

window.AbrizamItems = (function () {
  const ITEM_DEFS = {
    missile: { id: 'missile', label: 'RUDAL', icon: '🚀', color: '#ef4444' },
    bomb:    { id: 'bomb',    label: 'BOM',    icon: '💣', color: '#f97316' },
    oil:     { id: 'oil',     label: 'MINYAK', icon: '🛢️', color: '#a855f7' },
    shield:  { id: 'shield',  label: 'PERISAI',icon: '🛡️', color: '#06b6d4' },
    boost:   { id: 'boost',   label: 'TURBO+', icon: '⚡', color: '#facc15' },
    emp:     { id: 'emp',     label: 'EMP',    icon: '💥', color: '#38bdf8' },
  };
  const ITEM_POOL = ['missile', 'bomb', 'oil', 'shield', 'boost', 'emp', 'missile', 'boost'];

  let sceneRef = null;
  let rootGroup = null;
  let pickups = [];     // { mesh, x, y, z, kind: 'turbo'|'box', respawnTimer, phase }
  let hazards = [];     // { mesh, kind: 'bomb'|'oil', ownerId, x, y, z, life }
  let projectiles = []; // { mesh, ownerId, x, y, z, yaw, speed, life, targetId }
  let waves = [];       // { mesh, x, y, z, life, maxLife, maxRadius }
  let blasts = [];      // { mesh, vx, vy, vz, life, maxLife }

  function makeBoxTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#facc15');
    g.addColorStop(0.5, '#f97316');
    g.addColorStop(1, '#ec4899');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 64, 70);
    return new THREE.CanvasTexture(c);
  }

  let boxTex = null;

  function ensureGroup(scene) {
    sceneRef = scene;
    if (!rootGroup) {
      rootGroup = new THREE.Group();
      scene.add(rootGroup);
    } else if (rootGroup.parent !== scene) {
      scene.add(rootGroup);
    }
  }

  function clearAll() {
    if (!rootGroup) return;
    while (rootGroup.children.length > 0) {
      const ch = rootGroup.children[0];
      rootGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
    }
    pickups = [];
    hazards = [];
    projectiles = [];
    waves = [];
    blasts = [];
  }

  function spawnPickupAt(x, y, z, kind, phase) {
    let mesh;
    if (kind === 'turbo') {
      const g = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.68, 0),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x06b6d4,
          emissiveIntensity: 0.7,
          roughness: 0.2,
          metalness: 0.3,
        })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.92, 0.08, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      ring.rotation.x = Math.PI / 2;
      g.add(core, ring);
      mesh = g;
    } else {
      if (!boxTex) boxTex = makeBoxTexture();
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 1.45, 1.45),
        new THREE.MeshStandardMaterial({
          map: boxTex,
          emissive: 0xd97706,
          emissiveIntensity: 0.28,
          roughness: 0.25,
          metalness: 0.35,
        })
      );
    }
    mesh.position.set(x, y + 1.25, z);
    rootGroup.add(mesh);
    pickups.push({ mesh, x, baseY: y + 1.25, z, kind, respawnTimer: 0, phase: phase || 0 });
  }

  function setupForTrack(scene, track) {
    ensureGroup(scene);
    clearAll();
    if (!track) return;

    const total = track.totalSamples;
    const hw = track.halfWidth;

    // Barisan kotak item acak (?) tiap ~32 sampel
    for (let i = 16; i < total - 10; i += 32) {
      const s = track.samples[i];
      [-hw * 0.48, 0, hw * 0.48].forEach((lat, idx) => {
        const px = s.pos.x + s.right.x * lat;
        const pz = s.pos.z + s.right.z * lat;
        spawnPickupAt(px, s.pos.y, pz, idx === 1 ? 'box' : 'turbo', i * 0.1 + idx);
      });
    }

    // Turbo Orb tambahan di jalur lurus agar isi turbo terasa seru
    for (let i = 28; i < total - 8; i += 36) {
      const s = track.samples[i];
      const lat = ((i % 72 === 28) ? -1 : 1) * hw * 0.32;
      spawnPickupAt(s.pos.x + s.right.x * lat, s.pos.y, s.pos.z + s.right.z * lat, 'turbo', i * 0.2);
    }

    // Bonus kotak item + turbo orb di sepanjang jalan pintas!
    if (track.shortcut && track.shortcut.points && track.shortcut.points.length > 2) {
      const mid = track.shortcut.points[Math.floor(track.shortcut.points.length / 2)];
      spawnPickupAt(mid.pos.x, mid.pos.y, mid.pos.z, 'box', 1.2);
      const q1 = track.shortcut.points[Math.floor(track.shortcut.points.length * 0.28)];
      spawnPickupAt(q1.pos.x, q1.pos.y, q1.pos.z, 'turbo', 2.4);
      const q3 = track.shortcut.points[Math.floor(track.shortcut.points.length * 0.72)];
      spawnPickupAt(q3.pos.x, q3.pos.y, q3.pos.z, 'turbo', 3.1);
    }
  }

  function spawnBlast(x, y, z, colorHex, count) {
    if (!rootGroup) return;
    const geo = new THREE.SphereGeometry(0.32, 6, 6);
    for (let i = 0; i < (count || 12); i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1.0 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y + 0.8, z);
      rootGroup.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 14;
      blasts.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 4 + Math.random() * 10,
        vz: Math.sin(ang) * spd,
        life: 0.55,
        maxLife: 0.55,
      });
    }
  }

  function grantRandomItem(racer) {
    const id = ITEM_POOL[Math.floor(Math.random() * ITEM_POOL.length)];
    racer.heldItem = id;
    return ITEM_DEFS[id];
  }

  function hitRacer(target, kind, hooks) {
    if (!target || target.finished) return;
    if (target.shieldTimer > 0) {
      target.shieldTimer = 0;
      spawnBlast(target.x, target.y, target.z, 0x38bdf8, 10);
      if (target.isPlayer && hooks && hooks.onToast) hooks.onToast('🛡️ Perisai menahan serangan!');
      return;
    }
    if (kind === 'oil') {
      target.spinTimer = 1.4;
      target.speed *= 0.55;
      if (target.isPlayer && hooks && hooks.onToast) hooks.onToast('🛢️ Tergelincir minyak!');
    } else if (kind === 'emp') {
      target.spinTimer = 0.7;
      target.speed *= 0.45;
      target.empSlowTimer = 2.0;
      if (target.isPlayer && hooks && hooks.onToast) hooks.onToast('💥 Terkena gelombang EMP!');
    } else {
      // Rudal / Bom
      target.speed *= 0.32;
      target.vy = Math.max(target.vy || 0, 10.5);
      target.airborne = true;
      target.spinTimer = 1.1;
      spawnBlast(target.x, target.y, target.z, 0xf97316, 16);
      window.AbrizamAudio.playExplosion();
      if (target.isPlayer && hooks && hooks.onToast) hooks.onToast(kind === 'bomb' ? '💣 Terkena Bom!' : '🚀 Terkena Rudal!');
    }
  }

  function useItem(racer, allRacers, track, hooks) {
    if (!racer || !racer.heldItem || racer.finished || !rootGroup) return false;
    const itemId = racer.heldItem;
    racer.heldItem = null;
    if (racer.isPlayer) window.AbrizamAudio.playItemUse(itemId);

    const fwdX = Math.sin(racer.yaw);
    const fwdZ = Math.cos(racer.yaw);

    if (itemId === 'boost') {
      racer.nitro = racer.stats.nitroCap;
      racer.boostTimer = 2.2;
      racer.speed = Math.min(racer.stats.topSpeed + racer.stats.nitroPower + 12, racer.speed + 16);
      spawnBlast(racer.x - fwdX * 1.8, racer.y, racer.z - fwdZ * 1.8, 0xfacc15, 10);
      if (racer.isPlayer && hooks && hooks.onToast) hooks.onToast('⚡ TURBO SUPER AKTIF!');
    } else if (itemId === 'shield') {
      racer.shieldTimer = 6.0;
      if (racer.isPlayer && hooks && hooks.onToast) hooks.onToast('🛡️ Perisai aktif (6 detik)!');
    } else if (itemId === 'missile') {
      const mGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 1.85, 8),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      body.rotation.x = Math.PI / 2;
      const tail = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      tail.position.z = -1.0;
      mGroup.add(body, tail);
      const sx = racer.x + fwdX * 3.0;
      const sz = racer.z + fwdZ * 3.0;
      mGroup.position.set(sx, racer.y + 1.0, sz);
      mGroup.rotation.y = racer.yaw;
      rootGroup.add(mGroup);

      // Cari lawan terdekat di depan
      let targetId = null;
      let bestDist = Infinity;
      allRacers.forEach((other) => {
        if (other.id === racer.id || other.finished) return;
        const dx = other.x - racer.x;
        const dz = other.z - racer.z;
        const d = Math.hypot(dx, dz);
        const ahead = dx * fwdX + dz * fwdZ;
        if (ahead > 2 && d < 120 && d < bestDist) {
          bestDist = d;
          targetId = other.id;
        }
      });

      projectiles.push({
        mesh: mGroup,
        ownerId: racer.id,
        x: sx,
        y: racer.y + 1.0,
        z: sz,
        yaw: racer.yaw,
        speed: Math.max(66, racer.speed + 30),
        life: 4.5,
        targetId,
      });
      if (racer.isPlayer && hooks && hooks.onToast) hooks.onToast('🚀 Rudal meluncur!');
    } else if (itemId === 'bomb') {
      const bGroup = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.72, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.7 })
      );
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      light.position.y = 0.72;
      bGroup.add(sphere, light);
      const bx = racer.x - fwdX * 3.8;
      const bz = racer.z - fwdZ * 3.8;
      bGroup.position.set(bx, racer.y + 0.65, bz);
      rootGroup.add(bGroup);
      hazards.push({ mesh: bGroup, light, kind: 'bomb', ownerId: racer.id, x: bx, y: racer.y, z: bz, life: 18 });
      if (racer.isPlayer && hooks && hooks.onToast) hooks.onToast('💣 Bom dipasang di belakang!');
    } else if (itemId === 'oil') {
      const geo = new THREE.CylinderGeometry(2.15, 2.25, 0.06, 16);
      const mat = new THREE.MeshStandardMaterial({ color: 0x0b0b12, roughness: 0.1, metalness: 0.9, transparent: true, opacity: 0.88 });
      const puddle = new THREE.Mesh(geo, mat);
      const ox = racer.x - fwdX * 4.0;
      const oz = racer.z - fwdZ * 4.0;
      puddle.position.set(ox, racer.y + 0.06, oz);
      rootGroup.add(puddle);
      hazards.push({ mesh: puddle, kind: 'oil', ownerId: racer.id, x: ox, y: racer.y, z: oz, life: 22 });
      if (racer.isPlayer && hooks && hooks.onToast) hooks.onToast('🛢️ Minyak licin dituang!');
    } else if (itemId === 'emp') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.25, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(racer.x, racer.y + 0.8, racer.z);
      rootGroup.add(ring);
      waves.push({ mesh: ring, x: racer.x, y: racer.y, z: racer.z, life: 0.65, maxLife: 0.65, maxRadius: 24 });
      allRacers.forEach((other) => {
        if (other.id === racer.id) return;
        const d = Math.hypot(other.x - racer.x, other.z - racer.z);
        if (d < 24) hitRacer(other, 'emp', hooks);
      });
      if (racer.isPlayer && hooks && hooks.onToast) hooks.onToast('💥 Gelombang EMP dilepaskan!');
    }

    return true;
  }

  function update(dt, timeSec, allRacers, track, hooks) {
    if (!rootGroup) return;

    // 1. Animasi & pengambilan pickup di jalan
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (p.respawnTimer > 0) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) p.mesh.visible = true;
        continue;
      }
      p.mesh.rotation.y += dt * (p.kind === 'turbo' ? 2.8 : 1.9);
      p.mesh.position.y = p.baseY + Math.sin(timeSec * 3.5 + p.phase) * 0.28;

      for (let j = 0; j < allRacers.length; j++) {
        const r = allRacers[j];
        if (r.finished) continue;
        const dx = r.x - p.x;
        const dz = r.z - p.z;
        if (dx * dx + dz * dz < 6.8 && Math.abs(r.y - (p.baseY - 1.25)) < 4.0) {
          p.mesh.visible = false;
          p.respawnTimer = p.kind === 'turbo' ? 6.0 : 8.0;

          if (p.kind === 'turbo') {
            r.nitro = Math.min(r.stats.nitroCap, r.nitro + r.stats.nitroCap * 0.50);
            r.speed = Math.min(r.stats.topSpeed + r.stats.nitroPower, r.speed + 4.5);
            if (r.isPlayer) {
              window.AbrizamAudio.playItemPickup(true);
              if (hooks && hooks.onToast) hooks.onToast('⚡ Turbo terisi! Tekan NOS');
            }
          } else {
            if (!r.heldItem) {
              const def = grantRandomItem(r);
              if (r.isPlayer) {
                window.AbrizamAudio.playItemPickup(false);
                if (hooks && hooks.onToast) hooks.onToast(`Dapat item: ${def.icon} ${def.label}!`);
              }
            } else {
              // Kalau sudah pegang item, kasih bonus nitro
              r.nitro = Math.min(r.stats.nitroCap, r.nitro + 25);
              if (r.isPlayer) window.AbrizamAudio.playItemPickup(true);
            }
          }
          break;
        }
      }
    }

    // 2. Update proyektil Rudal
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        rootGroup.remove(pr.mesh);
        projectiles.splice(i, 1);
        continue;
      }

      if (pr.targetId) {
        const tgt = allRacers.find((x) => x.id === pr.targetId);
        if (tgt && !tgt.finished) {
          const desired = Math.atan2(tgt.x - pr.x, tgt.z - pr.z);
          let diff = desired - pr.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          pr.yaw += Math.max(-4.5 * dt, Math.min(4.5 * dt, diff));
        }
      }

      pr.x += Math.sin(pr.yaw) * pr.speed * dt;
      pr.z += Math.cos(pr.yaw) * pr.speed * dt;
      if (track) {
        const q = track.queryNearest(pr.x, pr.z, undefined);
        pr.y = q.y + 1.0;
      }
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      pr.mesh.rotation.y = pr.yaw;

      let exploded = false;
      for (let j = 0; j < allRacers.length; j++) {
        const r = allRacers[j];
        if (r.id === pr.ownerId || r.finished) continue;
        const d2 = (r.x - pr.x) ** 2 + (r.z - pr.z) ** 2;
        if (d2 < 8.5) {
          hitRacer(r, 'missile', hooks);
          exploded = true;
          break;
        }
      }
      if (exploded) {
        rootGroup.remove(pr.mesh);
        projectiles.splice(i, 1);
      }
    }

    // 3. Update ranjau Bom & genangan Minyak
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.life -= dt;
      if (h.kind === 'bomb' && h.light) {
        h.light.visible = Math.floor(timeSec * 8) % 2 === 0;
      }
      let remove = h.life <= 0;
      if (!remove) {
        for (let j = 0; j < allRacers.length; j++) {
          const r = allRacers[j];
          if (r.finished) continue;
          if (r.id === h.ownerId && h.life > (h.kind === 'bomb' ? 16.8 : 20.8)) continue;
          const d2 = (r.x - h.x) ** 2 + (r.z - h.z) ** 2;
          const hitRad = h.kind === 'bomb' ? 6.2 : 7.5;
          if (d2 < hitRad && Math.abs(r.y - h.y) < 2.2) {
            hitRacer(r, h.kind, hooks);
            remove = true;
            break;
          }
        }
      }
      if (remove) {
        rootGroup.remove(h.mesh);
        hazards.splice(i, 1);
      }
    }

    // 4. Gelombang EMP
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.life -= dt;
      if (w.life <= 0) {
        rootGroup.remove(w.mesh);
        waves.splice(i, 1);
        continue;
      }
      const p = 1 - w.life / w.maxLife;
      const rad = 1 + p * w.maxRadius;
      w.mesh.scale.set(rad, rad, 1);
      w.mesh.material.opacity = (1 - p) * 0.85;
    }

    // 5. Partikel ledakan
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i];
      b.life -= dt;
      if (b.life <= 0) {
        rootGroup.remove(b.mesh);
        b.mesh.material.dispose();
        blasts.splice(i, 1);
        continue;
      }
      b.vy -= 22 * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      const ratio = b.life / b.maxLife;
      b.mesh.scale.setScalar(ratio * 1.4);
      b.mesh.material.opacity = ratio;
    }
  }

  return {
    ITEM_DEFS,
    setupForTrack,
    clearAll,
    useItem,
    update,
  };
})();
