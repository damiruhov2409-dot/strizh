// What happens on the road: crashes are heard and seen, drivers get out, cars burn, people are hit or saved.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { Beacon } from './story.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), r = Math.random, WALLS = ((0xffff << 16) | 1) >>> 0;

export function roads(o) {
  const { W, city, hero, cam, C, snd, ui, mayhem, crowd, lawless, blame } = o, T = city.traffic, at = c => V(c.x, c.y, c.z); let tick = 0, lastCrime = 0, people = [], sign = null, told = 0;
  const vol = p => clamp(1.12 - cam.position.distanceTo(p) / 140, 0, 1) ** 2, sound = (k, c, v = 1) => { const a = vol(at(c)) * v; if (a > .015) snd.play(k, a); };
  const free = c => !c.a.rag && !c.a.rec && !c.inside && !c.mate && !c.guest && (!c.a.root.visible || c.pos.distanceTo(cam.position) > 75);
  /** The driver appears next to the door: shocked, thankful or running away. */
  function exit(c, how) {
    c.owner = 0; c.off &= ~128; c.trap = false; if (c.k === 'police' || Math.hypot(c.x - hero.pos.x, c.z - hero.pos.z) > 150) return null; const m = crowd.find(free); if (!m) return null;
    const w = c.M.W / 2 + .55, sx = Math.cos(c.r), sz = -Math.sin(c.r), side = W.world.castRay(new RAPIER.Ray({ x: c.x, y: c.y + .3, z: c.z }, { x: sx, y: 0, z: sz }), w + .5, true, undefined, WALLS) ? -1 : 1, p = V(c.x + sx * w * side, .95, c.z + sz * w * side); m.inside = null; m.seat = null; m.still = false; m.act = null; m.b = city.nearBlock(p.x, p.z, 0, 60); m.put(p, c.r + side * Math.PI / 2); m.s = m.nearest(); m.guest = how === 'flee' ? 0 : 9; m.wave = 0; m.mood = -1; m.wait = 9;
    if (how === 'flee') { m.flee = 7; } else if (how === 'thank') { m.still = true; m.wave = 4; m.yaw = Math.atan2(hero.pos.x - p.x, hero.pos.z - p.z); } else if (how === 'knock') m.knock(V(sx * side * 4, 4.5, sz * side * 4)); else { m.still = true; m.act = r() < .5 ? 'phone' : null; m.daze = 2.4; } snd.play('door', vol(p)); return m;
  }
  const mine = (c, d) => c.driven || c.by === 'hero' && T.time - c.byT < 9 || !!d && (d.driven || d.by === 'hero' && T.time - d.byT < 9);
  T.W = {
    fx: W.fx, drama: () => !W.view && !W.duel && hero.pos.y < 120 && !hero.inside, near: (k, c) => sound(k, c, .7),
    shards(p, n) { W.fx.spark(p, n, { color: '#d5e8ea', v: 5, s: .07, life: [.5, 1.3], g: 14, floor: .04 }); if (r() < .6) snd.play('glass', vol(p) * .6); },
    crash(c, p, s, d) {
      const v = vol(p), own = c === hero.car || d && d === hero.car; if (v > .01) { snd.play(s > 9 ? 'smash' : s > 4.5 ? 'crunch' : 'thud', v * clamp(.25 + s * .06, 0, 1)); if (s > 4) W.fx.spark(p, Math.min(26, s * 1.4 | 0), { color: '#ffcf8a', v: 3 + s * .45, s: .09, life: [.2, .7], g: 15, floor: .04 }); if (s > 6) W.fx.puff(p, 4, { color: '#8d8880', s: [.4, 1.8], v: 2, a: .35, life: [.4, 1] }); }
      if (own) { C.shake = Math.max(C.shake, Math.min(.6, s * .032)); if (s > 13 && c === hero.car) hero.damage((s - 13) * 1.5, null, 'crash'); if (s > 9) C.slow = Math.max(C.slow || 0, .05); }
      if (c.owner && !c.driven && (c.hp < 62 || s > 7) && c.getOut === undefined) c.getOut = 1.4 + r() * 1.8; if (c.owner && c.hp < 40 && s > 8 && !c.trap && r() < .45) { c.trap = true; c.fire ||= .01; }
      if (mine(c, d) && s > 5 && (c.owner || d?.owner || c.parked || d?.parked) && T.time - lastCrime > 1.6) { lastCrime = T.time; blame(); mayhem.crime(4, s > 8 ? 'Авария' : ''); mayhem.panic(p, 24); } else if (s > 6) for (const q of crowd) if (q.pos.distanceTo(p) < 11 && !q.a.rag) q.flee = 2 + r() * 2;
    },
    boom(c, p) {
      const g = V(p.x, .06, p.z), v = Math.max(.12, vol(p)), d = hero.pos.distanceTo(p); W.fx.boom(p.clone().add(V(0, .7, 0)), 2.6); W.fx.puff(p, 18, { color: '#ff8f35', s: [1, 4.4], v: 6, up: 4, a: .95, life: [.25, .7] }); W.fx.puff(p, 26, { color: '#211d1b', s: [1.4, 6.5], v: 4.5, up: 5, a: .8, life: [1.3, 3.2], spread: 1.2 }); W.fx.wave(g, 13, 30, '#ffb070'); W.fx.crack(g, 3.4); snd.play('boom', v); snd.play('smash', v * .7); C.shake = Math.max(C.shake, clamp(1 - d / 60, 0, .8));
      if (c.trap || c.owner) { const w = c.trap; exit(c, 'knock'); if (w && d < 90) ui.toast('Водителя выбросило взрывом. Он весь в саже, но живой'); }
      if (hero.car === c) { hero.leaveCar(true); hero.pos.set(p.x, p.y + 1.9, p.z); hero.body.setTranslation(hero.pos, true); hero.tumble(V((r() - .5) * 7, 12, (r() - .5) * 7)); hero.damage(38, null, 'crash'); } else if (d < 9 && !hero.car) { hero.damage((9 - d) * 6, null, 'crash'); if (d < 6.5 && hero.hp > 0) hero.tumble(hero.pos.clone().sub(p).setY(0).normalize().multiplyScalar(9 - d).add(V(0, 7, 0))); }
      const hit = mine(c); if (hit) { blame(); mayhem.crime(9, 'Взрыв на улице'); } for (const q of o.folk) { const l = q.pos.distanceTo(p); if (l < 8 && !q.inside) q.knock(q.pos.clone().sub(p).setY(0).normalize().multiplyScalar(9 - l).add(V(0, 5, 0))); else if (l < 70) q.flee = 6 + r() * 4; }
    },
  };
  T.walkers = () => people;
  return {
    skid: 0, sound, exit, empty(c) { if (c.owner && !c.parked) exit(c, 'flee'); c.owner = 0; c.off &= ~128; },
    rescue(c) { const m = exit(c, 'thank'); c.getOut = undefined; W.save.stat.saved = (W.save.stat.saved || 0) + 1; ui.toast('Водитель спасён. Отойди подальше, сейчас рванёт!'); snd.play('win'); mayhem.heat = Math.max(0, mayhem.heat - 25); if (c.fire) c.fire = Math.max(c.fire, 12.5); return m; },
    step(dt) {
      tick++; const h = hero.pos, folk = o.folk; let sk = 0; for (const c of T.dyn) if (c.slide) sk = Math.max(sk, c.slide * vol(at(c))); this.skid = sk;
      if (tick % 6 === 0) { people = []; for (const c of folk) if (c.pos.y < 1.5 && !c.inside && !c.a.rag) people.push({ x: c.pos.x, z: c.pos.z, r: .45 }); if (h.y < 1.7 && !hero.car && hero.state !== 'swing') people.push({ x: h.x, z: h.z, r: .6 }); }
      // drivers get out as soon as the wreck stands still
      let help = null; for (const c of T.dyn) { if (c.trap && c.owner) { const d = Math.hypot(c.x - h.x, c.z - h.z); if (d < 170 && (!help || d < help.d)) help = { c, d }; if (!c.fire && !c.boomed) c.fire = .01; continue; } if (c.driven || c.getOut === undefined || (c.spd || 0) > .8) continue; if ((c.getOut -= dt) < 0) { c.getOut = undefined; if (c.owner) exit(c, 'shock'); } }
      if (help) { if (!sign) { sign = new Beacon(W.scene, '#ff9a4a', .5, 'Помоги'); } sign.at(at(help.c)); if (T.time - told > 20 && help.d < 120) { told = T.time; ui.toast('Авария! Водитель не может выйти из горящей машины'); } } else if (sign) { sign.off(); sign = null; } sign?.tick(T.time);
      for (const m of crowd) if (m.guest > 0 && (m.guest -= dt) <= 0) { m.guest = 0; m.still = false; m.act = null; }
      // people and the hero under the wheels
      const run = T.cars.filter(q => q.live && (q.dyn ? q.spd > 2.5 : !q.parked && q.s > 2.5) && Math.abs(q.x - h.x) < 170 && Math.abs(q.z - h.z) < 170), over = (q, p, air, nose = air) => { const dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) return null; const s = Math.sin(q.r), k = Math.cos(q.r); if (Math.abs(dx * k - dz * s) > q.M.W / 2 + air || Math.abs(dx * s + dz * k) > q.M.L / 2 + nose || p.y > q.y - .75 + q.M.H + .3 || p.y < q.y - 1.6) return null; const l = q.dyn ? q.body.linvel() : { x: q.vx || 0, z: q.vz || 0 }, w = (l.x * dx + l.z * dz) / (Math.hypot(dx, dz) || 1); return w > 1.5 ? { l, dx, dz, v: Math.hypot(l.x, l.z) } : null; };
      for (const c of folk) { if (c.a.rag || c.inside || c.pos.y > 5) continue; for (const q of run) { const k = over(q, c.pos, .32); if (!k) continue; if (q.driven || q.by === 'hero' && q.dyn) blame(); c.knock(V(k.l.x * .75 + k.dx, 2.6 + k.v * .16, k.l.z * .75 + k.dz)); snd.play('thud', vol(c.pos)); break; } }
      if (hero.state !== 'rag' && hero.state !== 'dive' && !hero.car && !hero.a.rec && h.y < 6) for (const q of run) { if (q === W.held?.car) continue; const k = over(q, h, .3, .56); if (!k || k.v < 4) continue; hero.tumble(V(k.l.x * .9 + k.dx * 1.5, 3 + k.v * .28, k.l.z * .9 + k.dz * 1.5)); hero.damage(Math.min(45, k.v * 1.1), null, 'crash'); snd.play('crunch', .7); q.mad = null; if (!q.dyn) { q.s *= .4; sound('horn', q, .8); } break; }
    },
  };
}
