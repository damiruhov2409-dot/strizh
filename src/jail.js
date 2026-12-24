// Life in the prison «Камень»: who sits, who walks in the yard, the big red button, the riot and the escape.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups } from './city.js';
import { Citizen } from './citizen.js';
import { IX, IZ, GATE, HALL } from './prison.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (x, z, y = .25) => V(IX + x, y, IZ + z), r = Math.random, damp = (k, dt) => 1 - Math.exp(-k * dt), turn = a => Math.atan2(Math.sin(a), Math.cos(a)), UP = V(0, 1, 0);
const WX = 108, WZ = 140, TRACK = { x: -20, z: 92, a: 31.3, b: 27.6 }, MINE = [5, 11, 21, 27], CRANE = 7;
const SEATS = [4, 6, 9, 20, 22, 25, 12, 28, 3, 37, 54, 19, 70, 41, 86, 14, 57, 73, 30], TONES = ['#ffffff', '#f3e2d4', '#fff6ee', '#e9d3c2'];

/** Somebody who is locked up here. */
export class Con extends Citizen {
  constructor(J, i, home) { super(J.W, i % 2 ? 'inmate2' : 'inmate', J.W.city.blocks[0], i); this.J = J; this.con = true; this.home = home; this.base = 1.15 + r() * .35; this.jog = i % 4 === 1; this.off(); }
  off() { this.on = false; this.put(V(0, -340 - r() * 40, 0)); this.body.setEnabled(false); this.a.root.visible = false; }
  call() { const h = this.home; this.on = true; this.gone = false; this.body.setEnabled(true); this.way = []; this.k = 0; this.wait = .3 + r() * 2.2; this.mode = h.cell >= 0 ? 'cell' : 'yard'; this.u = h.u || 0; const p = h.cell >= 0 ? this.J.P.cells[h.cell].clone().add(V(.5 + r() * .5, 0, 0)) : this.ring(this.u); this.put(p.setY(p.y + .9), h.cell >= 0 ? (h.cell & 16 ? Math.PI : 0) : r() * 6); this.free = false; this.swing = 0; this.war = 2; this.daze = 0; }
  ring(u) { return at(TRACK.x + Math.sin(u) * TRACK.a, TRACK.z + Math.cos(u) * TRACK.b); }
  /** The way out from where he is: past the cells, through the big door, to the hole. */
  leave() {
    const P = this.J.P, c = this.home.cell, L = []; this.mode = 'run'; this.k = 0; if (c >= 0) { const s = c & 16 ? 1 : -1, x = HALL.c0 + ((c & 15) + .5) * 4, y = HALL.y[c >> 5]; if (c >= 32) { this.mode = 'rail'; L.push(at(x + .9, HALL.z + s * 10, y), at(x + .9 + r() - .5, HALL.z + s * 7.95, y)); } else if (this.back) L.push(at(x, HALL.z + s * 11), at(x, HALL.z + s * 16)); else L.push(at(x + .9, HALL.z + s * 10), at(x + .9, HALL.z + s * 8.05), at(-15.2, HALL.z + s * 8.05), at(-14.6, HALL.z + s * 1.3), at(-6, HALL.z + s * 1.2)); void P; }
    this.way = L;
  }
  /** Outside: to the nearest hole, or to the gate to shout. */
  hole() {
    const L = this.J.P.holes; if (!L.length) return false; const h = L.sort((a, b) => a.distanceToSquared(this.pos) - b.distanceToSquared(this.pos))[0], x = h.x - IX, z = h.z - IZ, side = Math.abs(x) > WX - 1, e = Math.sign(side ? x : z), out = side ? [[x - e * 5, z], [x + e * 5, z], [e * 123, z]] : [[x, z - e * 5], [x, z + e * 5], [x, e * 157]];
    if (side && e < 0) out.push([-123, (z < GATE ? -1 : 1) * 157], [123, (z < GATE ? -1 : 1) * 157]); else if (!side) out.push([123, e * 157]); out.push([123, GATE], [141, GATE + (r() - .5) * 6], [262, GATE + (r() - .5) * 5]); this.way = out.map(([x, z]) => at(x, z)); this.k = 0; this.mode = 'flee'; return true;
  }
  feel(dir, dt) { const o = this.pos.clone().add(V(0, -.2, 0)), ray = q => this.w.castRay(new RAPIER.Ray(o, q), 1.5, true, undefined, groups(0xffff, G.WORLD | G.CAR)); this.side ||= r() < .5 ? 1 : -1; if ((this.turnT = (this.turnT || 0) - dt) < 0) { this.turnT = .16; let k = 0; for (; k < 6; k++) if (!ray(dir.clone().applyAxisAngle(UP, this.side * k * .5))) break; this.bend = k === 6 ? 0 : this.side * k * .5; } return dir.applyAxisAngle(UP, this.bend || 0); }
  step(dt, hero, near) {
    if (!this.on) return; const W = this.W, J = this.J, P = J.P; this.t += dt; if (this.sore > 0) this.sore -= dt; if (this.down(dt)) return; if (this.push) { this.v.copy(this.push); this.push = null; }
    const t = this.body.translation(), lv = this.body.linvel(); this.pos.set(t.x, t.y, t.z); if (this.pos.y < -3) { this.off(); this.gone = true; return; } this.mood -= dt; this.flee -= dt; this.swing -= dt; this.war -= dt; const hd = hero.pos.distanceTo(this.pos); let dir = null, sp = 0;
    if (this.daze > 0) this.daze -= dt;
    else if (this.mode === 'cell') { const c = this.home.cell, D = P.doors[c], B = P.backs[c]; this.back = B.gone; if (D.open > .7 || D.free || B.gone) { this.wait -= dt; if (this.wait < 0) this.leave(); } }
    else if (this.mode === 'yard') {
      if (P.riot || P.broken && P.holes.length) { this.wait -= dt; if (this.wait < 0 && !this.hole()) { this.mode = 'crowd'; this.spot = at(74 + r() * 22, GATE + (r() - .5) * 12); } }
      else if (this.home.pair) { const o = this.home.pair; dir = null; this.face = o.pos; } else { const q = this.ring(this.u), d = q.sub(this.pos).setY(0); if (d.length() < 2) this.u += .07 * (this.home.dir || 1); dir = d.normalize(); sp = this.jog ? 2.9 : this.base; }
    }
    else if (this.mode === 'crowd') { if (!this.hole()) { const d = this.spot.clone().sub(this.pos).setY(0); if (d.length() > 1.2) { dir = this.feel(d.normalize(), dt); sp = 3.2; } } }
    else if (this.mode !== 'cheer' && this.way.length) {
      const q = this.way[this.k]; if (!q) { if (this.mode === 'rail') this.mode = 'cheer'; else if (this.mode === 'flee') { this.off(); this.gone = true; return; } else if (!this.hole()) { this.mode = 'crowd'; this.spot = at(74 + r() * 22, GATE + (r() - .5) * 12); } }
      else { const d = q.clone().sub(this.pos).setY(0), l = d.length(); if (l < (this.mode === 'flee' ? 1.6 : .7)) { this.k++; this.slow = 0; } else { dir = d.divideScalar(l); if (this.mode === 'flee' && this.k < 2) dir = this.feel(dir, dt); sp = 4.1; this.slow = Math.hypot(lv.x, lv.z) < .6 ? (this.slow || 0) + dt : 0; if (this.slow > 2.5) { this.slow = 0; if (this.mode === 'flee' && this.k > 2) this.k++; else this.pos.lerp(q, .5), this.body.setTranslation(this.pos.setY(q.y + .9), true); } } }
      if (this.mode === 'flee' && !this.free && (Math.abs(this.pos.x - IX) > WX + 2 || Math.abs(this.pos.z - IZ) > WZ + 2)) { this.free = true; J.freed(); }
      if (this.mode === 'flee' && this.k > 2 && hd > 95) { this.off(); this.gone = true; return; }
    }
    if (P.riot && this.war < 0 && this.mode !== 'cell' && !this.a.rec) { this.war = .5; const c = W.police.list.find(c => c.on && c.hp > 0 && !c.a.rag && c.pos.distanceTo(this.pos) < 2); if (c) { this.war = 1.6 + r(); const d = c.pos.clone().sub(this.pos).setY(0).normalize(); this.face = c.pos; if (r() < .55) { this.swing = .5; this.hook = r() < .5; W.fx.later(.2, () => { if (c.on && !c.a.rag && c.pos.distanceTo(this.pos) < 2.4) { c.hit(r() < .4 ? 1 : .5, d); if (hd < 40) W.snd.play('hit', Math.max(.1, 1 - hd / 40)); } }); } else { c.punch = .6; c.did = 1; c.yaw = Math.atan2(-d.x, -d.z); W.fx.later(.2, () => { if (this.on && !this.a.rag && c.pos.distanceTo(this.pos) < 2.4) { this.hit(r() < .5 ? 1 : .5, d.negate()); if (hd < 40) W.snd.play('hit', Math.max(.1, 1 - hd / 40)); } }); } } }
    if (dir && this.swing < 0) { for (const c of near) if (c !== this && c.con) { const x = this.pos.x - c.pos.x, z = this.pos.z - c.pos.z, l = Math.hypot(x, z); if (l < 1 && l > .01) { dir.x += x * (1 - l) / l * .8; dir.z += z * (1 - l) / l * .8; } } dir.normalize(); this.v.lerp(dir.multiplyScalar(sp), damp(6, dt)); } else this.v.lerp(V(), damp(8, dt));
    this.body.setLinvel({ x: this.v.x, y: lv.y, z: this.v.z }, true); const look = this.swing > 0 && this.face ? this.face : hd < 12 ? hero.pos : this.mode === 'yard' && this.face || null, f = this.v.length() > .3 ? Math.atan2(this.v.x, this.v.z) : look ? Math.atan2(look.x - this.pos.x, look.z - this.pos.z) : this.mode === 'cell' || this.mode === 'cheer' ? (this.home.cell & 16 ? Math.PI : 0) : this.yaw; this.yaw += turn(f - this.yaw) * damp(7, dt);
  }
  clip() { const s = this.v.length(); if (this.swing > 0) return [this.hook ? 'hook' : 'punch', .08]; if (s > 2.2) return ['run', .2, s / 3.1]; if (s > .25) return ['walk', .25, Math.min(1.8, Math.max(.6, s))]; if (this.flee > 0 && this.mode === 'cell') return ['cower', .25]; if (this.J.P.riot || this.J.P.broken && this.mode !== 'yard') return [(this.phase + (this.t / 5 | 0)) % 3 ? 'cheer' : 'wave', .3]; if (this.home.pair) return [Math.floor(this.t / 3.4 + (this.home.first ? 1 : 0)) % 2 ? 'talk' : 'idle', .4]; return ['idle', .35]; }
  mind() { const loud = this.J.P.riot || this.J.P.broken; return { fear: 0, pain: this.a.rag ? .8 : this.a.rec ? .5 : 0, smile: loud ? .8 : 0, angry: loud ? .1 : .4, talk: 0 }; }
  render(dt, frame, hero, frustum, cam) { if (this.on) super.render(dt, frame, hero, frustum, cam); }
}

export class Jail {
  constructor(W, n = 20) {
    this.W = W; this.P = W.city.prison; this.P.backs = this.P.bricks.filter(b => b.kind === 'back'); const yard = Math.min(10, Math.round(n * .4)); this.free = 0; this.run = null; this.siren = 0; this.day = null;
    this.all = Array.from({ length: n }, (_, i) => { const k = i - yard; if (k >= 0) return new Con(this, i, { cell: SEATS[k % SEATS.length] }); if (i < 4) { const g = i >> 1, p = [[-60, 60], [2, 58]][g]; return new Con(this, i, { u: 0, p: at(p[0] + (i & 1 ? .95 : 0), p[1] + (i & 1 ? .2 : 0)), first: !(i & 1) }); } return new Con(this, i, { u: i * 1.13, dir: i % 3 ? 1 : -1 }); });
    this.P.fill(new Set([...MINE, CRANE, ...this.all.map(c => c.home.cell)])); for (let i = 0; i < Math.min(4, yard); i++) this.all[i].home.pair = this.all[i ^ 1]; this.P.onGlass = p => { W.snd.play('glass'); W.fx.spark(p, 30, { color: '#cfe6ea', v: 4, s: .1, life: [.5, 1.2], g: 14 }); };
  }
  get out() { return this.all.filter(c => c.on); }
  get loud() { return this.P.riot || this.P.broken > 0; }
  get lawful() { const s = this.W.save; const t = this.W.story; return s.mode === 'story' && !s.done && !this.W.free && !t?.rest && t?.cur?.k !== 'free'; }
  reset() { for (const c of this.all) if (c.on) c.off(); for (const c of this.all) c.gone = false; this.free = 0; this.day = null; }
  freed() { this.free++; const W = this.W; W.save.stat.freed = (W.save.stat.freed || 0) + 1; if (this.free < 4 || this.free % 4 === 0) W.ui.toast(`Сбежало из «Камня»: ${this.free}`); W.mayhem.crime(3, ''); }
  /** What the E key does here. */
  near() { const P = this.P, h = this.W.hero.pos; if (!P.live || this.lawful || P.riot || h.distanceTo(P.desk) > 2.6 || h.y < P.desk.y) return null; return { run: () => this.open(), text: 'E: открыть все камеры' }; }
  open() { const W = this.W, P = this.P; P.unlock(true); P.alarm = 60; for (let i = 0; i < 6; i++) W.fx.later(i * .13, () => W.snd.play('clang', .8)); W.ui.banner('Бунт в «Камне»', 'Все камеры открыты. Проломи стену, и они побегут'); W.mayhem.crime(24, ''); W.C.shake = .3; }
  /** Caught: a night behind bars. */
  lock() {
    const W = this.W, P = this.P, H = W.hero, i = MINE[(r() * MINE.length) | 0]; if (H.car) H.leaveCar?.(); W.letGo?.(); P.rebuild(); this.reset(); const c = P.cells[i], yaw = i & 16 ? Math.PI : 0; H.hp = 100; H.place(c.clone().add(V(.5, .12, 0)), yaw); W.C.yaw = yaw; W.C.pitch = -.05; W.C.pos.copy(H.pos); this.run = { t: 0, i, out: false }; W.ui.banner('Ты за решёткой', 'Тюрьма «Камень». Выбей решётку ногой и беги', 5);
  }
  update(dt) {
    const W = this.W, P = this.P, H = W.hero; if (!P.live) { if (this.was) { this.was = false; this.reset(); this.run = null; } return; } this.was = true; const day = !['night', 'storm'].includes(W.save.time); if (this.day !== day) { this.day = day; if (!this.loud) for (const c of this.all) { if (c.gone) continue; const want = c.home.cell >= 0 || day; if (want && !c.on) { c.call(); if (c.home.p) c.put(c.home.p.clone().setY(1.15)); } else if (!want && c.on) c.off(); } }
    P.step(dt); const in2 = P.near(H.pos), hot = W.heat > 0; if (hot && in2) P.alarm = Math.max(P.alarm, 2.5); if (P.alarm > 0 && in2 && (this.siren -= dt) < 0) { this.siren = 2.9; W.snd.play('howl', .55); }
    const R = this.run; if (R) {
      R.t += dt; const out = Math.abs(H.pos.x - IX) > WX + 1.5 || Math.abs(H.pos.z - IZ) > WZ + 1.5, cell = P.doors[R.i], loose = cell.free || cell.open > .5 || P.backs[R.i].gone; if (!R.cell && loose) { R.cell = true; W.ui.goal('Выберись за стену', 'Побег', ''); W.ui.toast('Красная кнопка на втором ярусе открывает все камеры'); }
      if (out && !H.dead) { this.run = null; W.ui.goal(null); const s = W.save.stat; s.escapes = (s.escapes || 0) + 1; const rec = !W.save.best.jail || R.t < W.save.best.jail; if (rec) W.save.best.jail = +R.t.toFixed(1); W.snd.play('win'); W.ui.banner('Побег удался', `За ${Math.round(R.t)} с` + (rec ? '. Новый рекорд' : `. Рекорд ${Math.round(W.save.best.jail)} с`)); W.persist(); }
    }
  }
  draw(dt) {
    const W = this.W, P = this.P, H = W.hero; if (!P.live) return; const hot = W.heat > 0 || !!this.run?.cell; P.look(W.cam.position); if (P.draw(dt, H.pos, hot) && hot && !P.inHall(H.pos)) { W.seen = 1; if (this.run && !W.heat && !this.lit) { this.lit = true; W.mayhem.crime(12, 'Прожектор поймал тебя'); } } else this.lit = false;
  }
}
