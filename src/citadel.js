// «Цитадель»: a fortress that hangs over the low roofs of downtown. Four engines, three generators, one eye.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { STEP, V, clamp, damp, R, side } from './boss.js';
import { Giant, UP, PI, CD, lerp, ease, flat, pick, Qx, Qy, box } from './giants.js';
const DECK = [[-9, 62], [9, 62], [23, 40], [23, -30], [15, -52], [-15, -52], [-23, -30], [-23, 40]], COVER = [[-11, 30, 5, 3], [11, 30, 5, 3], [-14, -2, 3, 7], [14, -2, 3, 7], [0, 12, 6, 3], [-8, -20, 5, 3], [8, -20, 5, 3]], TOW = V(0, 0, -40), EYE = V(0, 4.2, -34.4);

export class Citadel extends Giant {
  make() {
    const F = this.F; this.yaw = PI / 2; this.q = Qy(this.yaw); this.o0 = V(F.x, F.y, F.z); this.low = 0; const slab = new Float32Array(DECK.flatMap(([x, z]) => [x, 0, z, x, -4.4, z])), sh = [CD.convexHull(slab), box(0, -9, 0, 36, 9, 84), ...COVER.map(([x, z, w, d]) => box(x, 1.5, z, w, 3, d))]; for (const e of [-1, 1]) { sh.push(box(e * 21.8, .55, 5, .4, 1.1, 64)); for (const z of [34, -30]) sh.push(box(e * 28, -3.4, z, 13, 3.4, 5.5)); }
    this.hull = this.P('chull', { shape: sh, cull: false }); this.tower = this.P('ctow', { shape: [box(0, 3.6, 0, 15, 7.2, 11), box(0, 10.6, -.4, 12.4, 7, 9)] }); this.engs = []; this.guns = []; this.gens = [];
    for (const z of [34, -30]) for (const e of [-1, 1]) { const b = this.P('ceng', { shape: [CD.cylinder(2.8, 6.4)] }), f = this.P('cfan'), g = { b, f, l: V(e * 38, -3, z), spin: 1 }; g.n = this.node(b, V(0, 2.5, 0), UP, 1, [2, 3, 3], 2.5, 1.15); this.engs.push(g); }
    for (const [x, z] of [[-12, 44], [12, 44], [-17, -22], [17, -22]]) this.guns.push({ b: this.P('cgun', { shape: [box(0, 1.6, 0, 3.6, 3.2, 4)] }), c: this.P('cbar'), l: V(x, 0, z), yaw: 0, pitch: 0 });
    for (const [x, z] of [[-17, 14], [17, 14], [0, 32]]) { const b = this.P('cgen', { shape: [CD.cylinder(2.2, 1.9).setTranslation(0, 2.2, 0)] }), g = { b, l: V(x, 0, z) }; this.node(b, V(0, 4.4, 0), UP, 2, [3, 3, 4], 2.2); this.gens.push(g); }
  }
  w(l) { return V(l.x, l.y, l.z).applyQuaternion(this.q).add(this.o0); }
  loc(p) { return V(p.x, p.y, p.z).sub(this.o0).applyQuaternion(this.q.clone().invert()); }
  get mid() { return (this._m ||= V()).copy(this.state === 'fight' && this.targets[0] ? this.targets.reduce((a, b) => a.pos.distanceToSquared(this.W.hero.pos) < b.pos.distanceToSquared(this.W.hero.pos) ? a : b).pos : this.w(EYE)); }
  stand(end) { const F = this.F; return end ? this.W.city.free(V(F.x + 6, .3, F.z + 64)) : this.w(V(0, .12, 20)); }
  gaze(p) { const m = this.w(EYE); return Math.atan2(m.x - p.x, m.z - p.z); }
  get aboard() { const l = this.loc(this.W.hero.pos); return l.y > -6 && l.y < 30 && Math.abs(l.x) < 46 && Math.abs(l.z) < 66; }
  get onDeck() { const l = this.loc(this.W.hero.pos); return l.y > -.5 && l.y < 6 && Math.abs(l.x) < 23.5 && l.z > -53 && l.z < 62; }
  reset() { this.mouth = 0; }
  solve(dt) {
    const H = this.W.hero.pos; this.hull.to(this.o0, this.q); this.tower.to(this.w(TOW), this.q); for (const g of this.engs) { if (g.n.dead) g.spin *= .985; g.b.to(this.w(g.l), this.q); g.a = (g.a || 0) + dt * 19 * g.spin; g.f.to(this.w(V(g.l.x, g.l.y + 1.5, g.l.z)), this.q.clone().multiply(Qy(g.a))); }
    for (const g of this.guns) { const o = this.w(V(g.l.x, 2.2, g.l.z)), d = this.loc(H).sub(V(g.l.x, 2.2, g.l.z)); if (this.state === 'fight') { const y = Math.atan2(d.x, d.z), p = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.1, .45); let e = (y - g.yaw) % (2 * PI); if (e > PI) e -= 2 * PI; if (e < -PI) e += 2 * PI; g.yaw += clamp(e, -2.6 * dt, 2.6 * dt); g.pitch += (p - g.pitch) * damp(6, dt); } const q = this.q.clone().multiply(Qy(g.yaw)); g.b.to(this.w(g.l), q); g.c.to(V(0, 0, 1.3).applyQuaternion(q).add(o), q.clone().multiply(Qx(g.pitch))); }
    for (const g of this.gens) g.b.to(this.w(g.l), this.q); this.pins(); this.core.pos.copy(this.w(V(0, 4.2, -33.6))); this.core.r = 2.6; (this.core.out ||= V()).set(0, 0, 1).applyQuaternion(this.q);
    if (this.state === 'fight') for (const g of this.engs) if (!g.n.dead && Math.random() < .12) this.W.fx.spark(this.w(V(g.l.x + R(-3, 3), -6.4, g.l.z + R(-3, 3))), 1, { color: '#c9a0ff', v: 2, s: .7, g: 12, life: [.2, .5] });
  }
  past(n) { const g = this.engs.find(g => g.n === n); if (g) { g.spin = 0; g.f.hide(); } }
  /** Fell off: a friend throws you back up. */
  fight(dt) { super.fight(dt); const H = this.W.hero; if (this.state !== 'fight') return; const l = this.loc(H.pos); this.low = l.y < -30 && H.hp > 0 && !H.a.rag ? this.low + dt : 0; if (this.low > 1.6) { this.low = 0; const p = this.w(V(R(-6, 6), .4, 24)); H.detach(false); H.unhook(); this.W.ui.dark(); H.place(p, this.gaze(p)); this.W.C.yaw = this.gaze(p); this.W.snd.play('rocket'); this.W.fx.wave(p.clone(), 6, 18, '#b79bff', .8); this.W.ui.toast('Друзья подбросили тебя обратно на палубу'); } }
  lost(n) { const g = this.engs.find(g => g.n === n); this.W.C.shake = .8; this.far(n.pos, 'giant'); if (g) { this.W.fx.boom(n.pos, 3.4, '#c9a0ff'); this.W.fx.later(.4, () => this.W.fx.boom(this.w(V(g.l.x, -5, g.l.z)), 3, '#ff9a4a')); g.f.loose(V(R(-6, 6), 16, R(-6, 6)), 5); } }

  *arm(T = .5) { yield* this.wait(T * this.k); }
  *volley() {
    const W = this.W, H = W.hero, G = this.guns, n = [3, 4, 5][W.diff.i] + (this.stage > 2 ? 1 : 0); const L = G.map(() => { const m = this.ray.clone(); m.material = this.ray.material; m.visible = true; this.root.add(m); this.mark({ off: () => this.root.remove(m) }); return m; }); this.far(H.pos, 'charge', .5);
    yield* this.wait(.75 * this.k, k => { this.rayU.a.value = .25 + .6 * k; G.forEach((g, i) => { const a = g.c.world(V(0, 0, 5)); L[i].position.copy(a); L[i].lookAt(H.pos); L[i].scale.set(.04, .04, a.distanceTo(H.pos)); }); }); this.unmark();
    for (let i = 0; i < n; i++) { for (const g of G) { if ((i + G.indexOf(g)) % 2) continue; const a = g.c.world(V(pick([-1.15, 1.15]), 0, 5)), l = a.distanceTo(H.pos), t = H.pos.clone().addScaledVector(H.v, l / 44 * .85).add(V(R(-.6, .6), R(-.3, .5), R(-.6, .6))); this.bolt(a, t.sub(a), 44); W.fx.flash(a, '#c9a0ff', 260, .08); this.far(a, 'shot', .7); } yield* this.wait(.21 * this.k); } yield* this.wait(.5 * this.k);
  }
  *rain() { const W = this.W, H = W.hero, n = [7, 10, 13][W.diff.i] + this.stage; this.far(this.w(EYE), 'ship', .7); for (let i = 0; i < n; i++) { const h = this.loc(H.pos).add(this.loc(this.o0.clone().add(H.v)).multiplyScalar(.7)), d = i % 3 ? R(3, 13) : 0, a = R(6.28), p = V(clamp(h.x + Math.sin(a) * d, -21, 21), .08, clamp(h.z + Math.cos(a) * d, -32, 54)); this.mortar(this.w(V(R(-3, 3), 14, -40)), this.w(p), 1.35 * this.k, { r: 3.5, h: 30, s: .55 }); if (i % 2) this.far(this.o0, 'rocket', .5); yield* this.wait(.14 * this.k); } yield* this.wait(1.1 * this.k); }
  /** A lighthouse at knee height: jump over it or hide behind a block. */
  *sweep() {
    const W = this.W, a = V(0, 1.05, -33.6), e = pick([-1, 1]), n = this.stage > 2 ? 2 : 1, R0 = 100, at = b => V(Math.sin(b) * R0, 1.05, a.z + Math.cos(b) * R0); this.far(this.w(a), 'charge'); yield* this.wait(.8 * this.k, k => { this.mouth = k; this.aimline(this.w(a), this.w(at(-e * 1.15)), k); }); this.far(this.w(a), 'beam');
    for (let i = 0; i < n; i++) { const s = i % 2 ? -e : e; yield* this.wait(2.5 * this.k, k => { const b = lerp(-s * 1.15, s * 1.15, k), d = V(Math.sin(b), 0, Math.cos(b)); let l = R0; for (const [x, z, w, h] of COVER) { const tx = [(x - w / 2 - a.x) / d.x, (x + w / 2 - a.x) / d.x].sort((p, q) => p - q), tz = [(z - h / 2 - a.z) / d.z, (z + h / 2 - a.z) / d.z].sort((p, q) => p - q), t0 = Math.max(tx[0], tz[0]), t1 = Math.min(tx[1], tz[1]); if (t1 > t0 && t0 > 0) l = Math.min(l, t0); } const q = V(a.x + d.x * l, 1.05, a.z + d.z * l), end = this.shine(this.w(a), this.w(q), .42, 1); if (Math.random() < .6) W.fx.spark(end, 3, { color: '#d9b8ff', v: 9, s: .16 }); }); }
    this.ray.visible = false; this.mouth = 0; yield* this.wait(.5 * this.k);
  }
  *quake() { const n = 2 + (this.stage > 2 ? 1 : 0); for (let i = 0; i < n; i++) { const p = this.w(V(0, .05, -34)); this.W.fx.flash(p, '#c9a0ff', 900, .2); this.far(p, 'stomp'); this.wave(p, 96, 24, { dmg: .9, h: 1.7, from: 4 }); this.W.C.shake = Math.max(this.W.C.shake, .3); yield* this.wait(1.0 * this.k); } yield* this.wait(.6); }
  *drones() { const W = this.W, n = Math.min(3 + W.diff.i, 5 - W.drones.alive(d => !d.police).length); for (let i = 0; i < n; i++) W.drones.spawn('magpie', this.w(V((i - n / 2) * 6, 9, -28)), { mission: 1 }); this.far(this.o0, 'servo'); yield* this.wait(.8); }
  /** The great ray follows you, then the eye has to cool down. */
  *stare(long) {
    const W = this.W, H = W.hero, e = () => this.w(V(0, 4.2, -33.6)), p = H.pos.clone(); this.far(e(), 'charge'); yield* this.wait(1.15 * this.k, k => { this.mouth = k * 1.6; p.lerp(H.pos, k < .6 ? .12 : 0); this.aimline(e(), p, k); if (Math.random() < .5) W.fx.spark(e().add(V(R(-3, 3), R(-3, 3), R(-3, 3))), 1, { color: '#d9b8ff', v: 1, s: .2, g: 0 }); }); this.far(e(), 'beam'); let f = 0;
    yield* this.wait(2.4 * this.k, () => { const d = H.pos.clone().add(V(0, -.6, 0)).sub(p), l = d.length(); p.addScaledVector(d, Math.min(1, (6.5 + this.stage * .7) * STEP / Math.max(.01, l))); const end = this.shine(e(), p, .75, .9, false); if ((f -= STEP) < 0) { f = .16; W.fx.puff(end, 3, { color: '#6d6675', v: 4, s: [.5, 2] }); const l2 = this.loc(end); if (Math.abs(l2.y) < 1 && this.fires.length < 16) this.fires.push({ p: end.clone(), t: 3.2 }); } W.C.shake = Math.max(W.C.shake, .14); });
    this.ray.visible = false; this.mouth = 0; if (this.open) yield* this.gape(7.5);
  }
  *gape(T) { this.bare = true; this.far(this.core.pos, 'vent'); this.hint('Глаз перегрелся!', 'Беги к башне и бей', 4); yield* this.wait(T, () => { if (Math.random() < .4) this.W.fx.puff(this.core.pos, 1, { color: '#d9d2e4', v: 2, up: 3, s: [.5, 2] }); }); this.bare = false; }
  *mind(weak) {
    if (weak) { yield* this.wait(.5); yield* this.gape(9); } else yield* this.wait(.8);
    for (;;) { if (this.down) { yield* this.wait(.5); continue; } const s = this.stage, deck = this.onDeck, few = this.W.drones.alive(d => !d.police).length < 3; const L = { volley: 2.4, rain: deck ? 2.4 : .3, drones: 0 }; void few; if (s > 1 && deck) { L.sweep = 2.6; L.quake = 1.6; } if (this.open) L.stare = 5; yield* this[this.choose(L)](); yield* this.wait(R(.5, 1) * this.k); }
  }
  *rage() { this.far(this.o0, 'giant'); for (let i = 0; i < 4; i++) { this.W.fx.boom(this.w(V(R(-18, 18), 1, R(-26, 48))), 1.8); yield* this.wait(.3); } }
  *show() { for (;;) { this.mouth = .6 + .4 * Math.sin(this.clock * 3); yield; } }
  film(t, c) { if (t < 2.3) { const k = t / 2.3; c.p.copy(this.w(V(46 - k * 10, -44, 70 - k * 12))); c.l.copy(this.w(V(0, -2, 0))); c.fov = 70; } else { const k = ease((t - 2.3) / 2.5); c.p.copy(this.w(V(lerp(-24, -9, k), lerp(20, 8, k), lerp(64, 12, k)))); c.l.copy(this.w(V(0, lerp(2, 5, k), -34))); c.fov = 58; } }
  face(c, t, e) { const k = Math.min(1, t * .12); c.p.copy(this.w(V(e * 7, 2.4 + k, -15 - k * 3))); c.l.copy(this.w(V(0, 6, -36))); c.fov = 50; }
  endcam(t, c) { const p = this.W.hero.pos, d = V(this.o0.x - p.x, 0, this.o0.z - p.z).normalize(); if (t < 3.6) { c.p.copy(this.w(V(-34 + t * 3, 24, 74))); c.l.copy(this.w(V(0, 0, -6))); c.fov = 62; } else { c.p.copy(p).addScaledVector(d, -4.4).addScaledVector(side(d), 1.6).add(V(0, .4, 0)); c.l.copy(this.o0).lerp(p, .22 + .1 * (t - 3.6)); c.fov = 66; } }
  crumble() { const W = this.W; this.broken = true; for (let i = 0; i < 9; i++) W.fx.later(i * .07, () => W.fx.boom(this.w(V(R(-20, 20), R(-8, 3), -44 + i * 12)), 6, i % 2 ? '#ff9a4a' : '#c9a0ff')); W.fx.spark(this.o0.clone(), 200, { v: 46, s: .7, life: [1, 2.8], color: '#ffb070' }); W.fx.wave(this.o0.clone(), 130, 70, '#d9b8ff', 6); for (const p of this.parts) { if (p === this.hull) { p.hide(); continue; } if (p.gone || p.dyn) continue; p.loose(p.p.clone().sub(this.o0).normalize().multiplyScalar(R(6, 16)).add(V(R(-4, 4), R(4, 14), R(-4, 4))), 1.4); } for (let i = 0; i < 40; i++) { const m = this.mesh(this.rockG, this.mat0 ||= new THREE.MeshStandardMaterial({ color: '#4b4852', metalness: .5, roughness: .5, flatShading: true })), s = R(1, 4); m.scale.set(s, s * R(.2, .6), s * R(.5, 1.4)); const l = V(R(-22, 22), R(-9, 1), R(-50, 58)); m.position.copy(this.w(l)); this.shots.push({ k: 'stone', m, p: m.position, v: this.w(l).sub(this.o0).normalize().multiplyScalar(R(4, 18)).add(V(0, R(2, 14), 0)), r: s * .4, y: 0, t: -4, hit: true, spin: V(R(-3, 3), R(-3, 3), R(-3, 3)) }); } }
}
