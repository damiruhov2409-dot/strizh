// The gang of the street: a few of them circle round, one steps in at a time. And the rival who flies the same rings.
import * as THREE from 'three';
import { Boss, STEP } from './boss.js';
import { Actor } from './actor.js';
import { Thread } from './thread.js';
import { dress, dressHero } from './people.js';
import { prepare } from './hero.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1), R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), pick = L => L[(Math.random() * L.length) | 0], flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- moves borrowed from another figure: the same bones, only the hips are higher or lower
const base = n => n.replace(/^\d+_/, ''), tall = g => { let h = 1; g.scene.traverse(o => { if (o.isBone && o.name === 'hips') h = o.position.length() || 1; }); return h; };
export function lend(to, from, test) { const k = tall(to) / tall(from); return from.animations.filter(a => test(base(a.name))).map(a => { const c = a.clone(); for (const t of c.tracks) if (t.name.endsWith('.position')) for (let i = 0; i < t.values.length; i++) t.values[i] *= k; return c; }); }
const FIGHT = /^(stance|punch|hook|hurt|dizzy|run|guard)$/, AIR = /^(leap|release|shoot|swing|swing_b|swing_f|flip|zip|landing|glide|15_lookout|victory)$/, MEN = ['oleg', 'dwayne', 'timur', 'marcus', 'paolo', 'kevin'], TOPS = ['#ef7d2a', '#d96a24', '#f08c3c', '#c9601f', '#e58331'];
const fighter = (W, id) => { const k = 'gang_' + id; if (!W.gltf[k]) { const g = W.gltf[id]; W.gltf[k] = { scene: g.scene, person: g.person, animations: [...g.animations.filter(a => !FIGHT.test(base(a.name))), ...lend(g, W.gltf.inmate, n => FIGHT.test(n))] }; } return k; };

// a shell of «Ноль»: a smooth figure with a light instead of a face
let SHELL = null; const shell = () => SHELL ||= { m: new THREE.MeshStandardMaterial({ color: '#e6e8ee', roughness: .24, metalness: .5 }), b: new THREE.MeshStandardMaterial({ color: '#2b2a33', roughness: .3, metalness: .75 }), g: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, .9, 4) }), v: new THREE.TorusGeometry(.088, .017, 8, 22, Math.PI * .92).rotateX(-Math.PI / 2).rotateY(Math.PI * 1.04), d: new THREE.CylinderGeometry(.05, .05, .02, 20).rotateX(Math.PI / 2) };
class Thug extends Boss {
  constructor(W, gang, i, n, big) {
    const id = MEN[(i + gang.salt) % MEN.length], c = h => new THREE.Color(h); super(W, fighter(W, id), { name: big ? 'Вышибала' : 'Громила', hp: big ? [3.4, 4.4, 5.6] : [1.7, 2.3, 3.1], r: .5, up: .9, rad: .33, speed: big ? 2.3 : 2.7, grip: 10, glow: 0, color: '#ff9a3c', lines: [], tint: { top: c(pick(TOPS)), bot: c('#4a4d55'), tone: c('#ffffff'), hair: c('#8d8780') } }, gang.F);
    this.gang = gang; this.big = big; this.i = i; this.n = n; this.tired = R(.4, 1.6); if (big) this.a.model.scale.setScalar(1.1); this.go = R() < .5 ? 1 : -1; if (gang.kind === 'shell') { const s = shell(); this.metal = true; this.name = 'Оболочка'; this.max = this.hp *= .92; this.a.model.traverse(o => { if (!o.isMesh) return; if (/^Hair/.test(o.name)) o.visible = false; else o.material = big ? s.b : s.m; o.castShadow = true; }); this.fix('head', 0, 1.655, .015, new THREE.Mesh(s.v, s.g)); this.fix('chest', 0, 1.33, .15, new THREE.Mesh(s.d, s.g)); }
  }
  *brain() {
    const G = this.gang, H = this.H; if (this.tired <= 0 && G.now.size < G.slots && H.hp > 0) { G.now.add(this); try { yield* this.attack(); } finally { G.now.delete(this); this.tired = R(1.1, 2.6) * this.pause; } return; }
    const a = this.i / this.n * 6.283 + G.t * .22 * G.way, far = 3.9 + (this.i % 2) * 1.1, p = this.keep(V(H.pos.x + Math.sin(a) * far, 0, H.pos.z + Math.cos(a) * far), .8); this.clip = null; for (let t = 0; t < .35; t += STEP) { this.turn(6); const x = p.x - this.pos.x, z = p.z - this.pos.z, l = Math.hypot(x, z); this.want.set(x, 0, z).multiplyScalar(l > .4 ? Math.min(l > 6 ? this.D.speed * 1.4 : 1.9, l * 1.4) / l : 0); this.tired -= STEP; yield; }
  }
  *attack() {
    yield* this.close(1.75, 3, this.D.speed * 1.45); if (this.gap() > 3 || Math.abs(this.high()) > 1.7) { if (this.gap() < 22) yield* this.brick(); return; }
    if (this.big) { yield* this.swing('hook', .8, { reach: 2.1, r: 1.45, dmg: .95, push: 8, step: 5, after: .55 }); return; }
    yield* this.swing('punch', .52, { reach: 1.8, r: 1.1, dmg: .5, step: 4, after: .22 }); if (R() < .3 + this.W.diff.i * .2 && this.gap() < 2.6) yield* this.swing('hook', .42, { reach: 1.8, r: 1.15, dmg: .6, step: 4, after: .4 }); this.clip = null; yield* this.wait(.35);
  }
  /** The hero is up on something: whatever lies about flies at him. */
  *brick() {
    const w = .7 * this.k, m = new THREE.Mesh(this.gang.stone, this.gang.stoneM); m.castShadow = true; this.shot('hook', .3 / w, .12); for (let t = 0; t < w; t += STEP) { this.turn(8); this.want.set(0, 0, 0); yield; } const H = this.H, p = this.bone('handR'), d = H.pos.clone().addScaledVector(H.v, .25).sub(p), T = clamp(d.length() / 15, .35, 1.3); this.snd('throw'); this.fire({ m, p, v: V(d.x / T, d.y / T + 6 * T, d.z / T), g: 12, r: .35, dmg: .5, life: 3, spin: V(R(9), R(9), R(9)) }); yield* this.wait(.5); this.clip = null;
  }
  hit(n, dir) {
    if (this.over || this.hold) return; const W = this.W, at = this.pos.clone().addScaledVector(dir, -.4).setY(clamp(this.H.pos.y + .3, this.pos.y - .3, this.pos.y + .75)); this.hp = Math.max(0, this.hp - n); this.flash = 1; this.pain = .8; this.a.jolt(dir, .8 + n * .6); this.fx.spark(at, 8, { v: 6, s: .1, dir: dir.clone().negate() }); this.fx.puff(at, 2, { s: [.15, .6], v: 1.5, a: .28, life: [.2, .45] }); W.C.shake = Math.max(W.C.shake, .07 + n * .05);
    if (this.metal) { this.fx.spark(at, 14, { v: 8, s: .13, color: '#d9b8ff' }); this.snd('clang'); } if (this.hp <= 0) { if (this.metal) { this.fx.flash(this.pos, '#c9a0ff', 500, .15); this.fx.spark(this.pos, 30, { v: 9, s: .16, color: '#d9b8ff' }); } this.fall(dir, n); return; } this.calm(); this.run = this.reel(dir, n);
  }
  *reel(dir, n) { this.tired = Math.max(this.tired, .5); this.shot('hurt', this.big && n < .8 ? 1.9 : 1.2); this.v.addScaledVector(dir, this.big ? 2.5 : 4.5); yield* this.wait(this.big && n < .8 ? .25 : .62); this.clip = null; }
  fall(dir, n = 1) { if (!this.metal) this.W.money?.drop(this.pos.clone(), R(14, 60)); this.calm(); this.over = STEP; this.stun = 0; this.snd('hit'); this.a.root.updateMatrixWorld(true); this.a.ragdoll(this.W.world, dir.clone().setY(0).normalize().multiplyScalar(4 + n * 2.4).add(V(0, 3.4 + n, 0)), 4); this.col.setEnabled(false); this.W.C.slow = this.gang.left ? .13 : 1; }
}

/** A street fight. o: { at, n, big, say, win(), lose(why) } — the same face to the game as a duel. */
export class Brawl {
  constructor(W, o) {
    const r = W.city.places[o.at].roof, f = r?.f; this.W = W; this.o = o; this.kind = o.kind; this.mates = []; this.D = { at: o.at, name: o.kind === 'shell' ? 'Оболочки' : 'Банда' }; this.F = o.F ? { ...o.F } : { x: r.x + f.x, y: r.y, z: r.z + f.z, w: f.w, d: f.d }; this.t = 0; this.time = 0; this.away = 0; this.fell = 0; this.now = new Set(); this.slots = [1, 1, 2][W.diff.i]; this.way = R() < .5 ? 1 : -1; this.salt = (o.salt || 0) + o.at.length; this.stone = new THREE.DodecahedronGeometry(.15, 0); this.stoneM = new THREE.MeshStandardMaterial({ color: '#8a7f73', roughness: .9 }); this.state = 'wait';
    const n = o.n + (o.big || 0), c = this.center; this.all = Array.from({ length: n }, (_, i) => new Thug(W, this, i, n, i >= o.n)); this.all.forEach((b, i) => { const a = i / n * 6.283 + .4, p = b.keep(V(c.x + Math.sin(a) * Math.min(3.4, this.F.w - 1), 0, c.z + Math.cos(a) * Math.min(3.4, this.F.d - 1)), 1); b.put(p); b.yaw = Math.atan2(c.x - p.x, c.z - p.z); b.a.root.position.copy(p); b.a.root.rotation.y = b.yaw; W.compile(b.a.root); }); if (o.mates?.length) W.team.mates(o.mates, this.F, () => this.targets).then(L => { if (this.state === 'off') L.forEach(m => m.off()); else { this.mates = L; if (this.state === 'fight') for (const m of L) m.go = true; } });
  }
  get center() { return V(this.F.x, this.F.y, this.F.z); }
  get left() { return this.all.filter(b => !b.dead).length; }
  get B() { const h = this.W.hero.pos; return this.all.filter(b => !b.dead).sort((a, b) => a.pos.distanceToSquared(h) - b.pos.distanceToSquared(h))[0] || null; }
  get target() { return this.state === 'end' || this.state === 'done' ? null : this.B?.pos || this.center; }
  get targets() { return this.state === 'fight' ? this.all.filter(b => !b.dead) : []; }
  get hooks() { return []; }
  spots() { const c = this.center; return [c.clone().add(V(0, 0, Math.min(8, this.F.d - 1))), c]; }
  step(dt) {
    const W = this.W, H = W.hero, F = this.F; this.t += dt; for (const b of this.all) b.step(dt); for (const m of this.mates) m.step(dt); const d = flat(H.pos, F), y = H.pos.y - F.y;
    if (this.state === 'wait') { if (d < Math.max(F.w, F.d) + 6 && y > -3 && y < 14 && H.state !== 'rag' && !H.car && H.hp > 0) { this.state = 'fight'; for (const b of this.all) b.hold = false; for (const m of this.mates) m.go = true; if (this.kind !== 'shell') this.all[0].snd('roar'); else W.snd.play('charge'); if (this.o.say) W.ui.talk(this.o.say, () => {}); } }
    else if (this.state === 'fight') {
      this.time += dt; this.away = d > Math.max(F.w, F.d) + 45 || y > 60 || y < -14 ? this.away + dt : 0; if (this.away > 2.5 && !this.warned) { this.warned = true; W.ui.toast('Вернись, драка не закончена!'); } if (this.away > 12) { this.away = 0; this.o.lose?.('Ты улетел слишком далеко.'); return; }
      if (!this.left) { this.state = 'end'; this.t = 0; W.snd.play('win'); }
    } else if (this.state === 'end' && this.t > 1.9) { this.state = 'done'; this.o.win?.(); }
  }
  render(dt) { for (const b of this.all) b.render(dt); for (const m of this.mates) m.render(dt); }
  off() { this.state = 'off'; for (const b of this.all) b.off(); for (const m of this.mates) m.off(); this.all = []; this.mates = []; }
}

/** Сойка flies the same rings: a real figure on a real thread, faster when you are fast. */
export class Rival {
  constructor(W, pts, time, style) {
    this.W = W; this.t = 0; this.s = 0; this.k = -1; this.q = new THREE.Quaternion(); const h = W.hero.pos, P = [h.clone().add(V(4, 2, 4)), ...pts.map((p, i) => { const a = pts[i - 1] || h, d = V(p.x - a.x, 0, p.z - a.z).normalize(); return p.clone().add(V(-d.z * 3.4, 3.2, d.x * 3.4)); })]; this.P = P; this.D = [0]; for (let i = 1; i < P.length; i++) this.D.push(this.D[i - 1] + P[i].distanceTo(P[i - 1])); this.L = this.D.at(-1); this.v0 = [13, 16.5, 21][W.diff.i]; this.pos = P[0].clone(); this.gone = false;
    if (style === 'shade') { this.a = new Actor(W.gltf.strizh, W.scene); dressHero(this.a.model, W.gltf.strizh.hero, 2.0).color.set('#5d5670'); prepare(this.a); this.a.model.position.y = -.88; this.line = new Thread(W.scene, '#b03cff'); W.compile(this.a.root); } else W.load('soyka').then(() => { if (this.gone) return; const g = W.gltf.soyka, h0 = W.gltf.strizh; W.gltf.soyka_air ||= { scene: g.scene, person: g.person, animations: [...g.animations.filter(a => !AIR.test(base(a.name))), ...lend(g, h0, n => AIR.test(n))] }; this.a = new Actor(W.gltf.soyka_air, W.scene); dress(this.a.model, g.person.T); prepare(this.a); this.a.model.position.y = -.88; this.line = new Thread(W.scene, '#7ab8ff'); W.compile(this.a.root); });
  }
  /** How far along the way the hero is: rings passed plus the way to the next one. */
  mine(i) { const h = this.W.hero.pos, n = Math.min(i + 1, this.P.length - 1); return this.D[n] - Math.min(this.D[n] - this.D[n - 1], h.distanceTo(this.P[n])); }
  step(dt, i) { this.t += dt; const gap = this.gap = this.s - this.mine(i), k = clamp(1 - gap * .006, .55, 1.4); if (this.t > 1.2) this.s = Math.min(this.L, this.s + this.v0 * k * dt * (1 + .22 * Math.cos(this.u * 6.283 - Math.PI))); return this.s >= this.L; }
  get u() { let k = 1; while (k < this.D.length - 1 && this.D[k] < this.s) k++; this.n = k; return clamp((this.s - this.D[k - 1]) / Math.max(1, this.D[k] - this.D[k - 1]), 0, 1); }
  at(s) { let k = 1; while (k < this.D.length - 1 && this.D[k] < s) k++; const l = this.D[k] - this.D[k - 1], u = clamp((s - this.D[k - 1]) / Math.max(1, l), 0, 1), p = this.P[k - 1].clone().lerp(this.P[k], u); p.y -= Math.min(12, l * .15) * Math.sin(u * Math.PI) ** 1.4; return p; }
  render(dt) {
    const A = this.a; if (!A) return; const u = this.u, p = this.at(this.s), f = this.at(Math.min(this.L, this.s + 1.5)).sub(this.at(Math.max(0, this.s - 1.5))), run = f.lengthSq() > .01; if (!run) f.set(0, 0, 1); f.normalize(); this.pos.copy(p); const cam = this.W.cam.position, far = cam.distanceTo(p);
    if (this.k !== this.n && u > .07 && this.s < this.L) { this.k = this.n; const a = this.P[this.n - 1], b = this.P[this.n], m = a.clone().lerp(b, .55), l = V(-(b.z - a.z), 0, b.x - a.x).normalize(), sd = this.n % 2 ? 1 : -1, w = this.W.drones.wall(m, l.clone().multiplyScalar(sd), 40); this.end = m.addScaledVector(l, sd * (w ?? 14)); this.end.y = Math.max(a.y, b.y) + 24; this.m = sd > 0 ? '' : '_m'; this.line.fire(p, this.end, l.multiplyScalar(-sd)); } else if (u > .86 && this.line.state !== 'off') this.line.release();
    const on = u > .07 && u < .86, up = UP.clone(); if (on && this.end) up.copy(this.end).sub(p).normalize().lerp(UP, .3).normalize(); A.play(this.s >= this.L ? 'idle' : on ? (u < .16 ? 'shoot' : u < .42 ? 'swing_b' : u > .62 ? 'swing_f' : 'swing') + (A.act['swing' + this.m] ? this.m : '') : 'leap', u < .16 ? .1 : .3);
    if (this.s >= this.L) { f.y = 0; f.normalize(); up.copy(UP); } const x = up.clone().cross(f).normalize(), z = x.clone().cross(up); this.q.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z)), 1 - Math.exp(-9 * dt)); A.root.position.copy(p); A.pivot.quaternion.copy(this.q); A.root.visible = far < 420; const lod = far > 40 ? 1 : 0; if (lod !== A.lod) A.detail(lod); A.animate(dt); A.root.updateMatrixWorld(true); this.line.update(dt, A.bones[this.m === '_m' ? 'handL' : 'handR'].getWorldPosition(V()), on ? 1 : 0, cam);
  }
  off() { this.gone = true; if (this.a) { this.line.off(); this.W.scene.remove(this.a.root); this.a.mixer.stopAllAction(); } }
}
