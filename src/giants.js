// The machines of «Ноль»: a sea serpent, a drill, a flying fortress and a black sun. The models come from scripts/giants.py, every move is worked out here.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { STEP, V, clamp, damp, R, wrap, side } from './boss.js';
import { closeup } from './scene.js';
import { skin, T, glowM, RAY, unpack } from './titan.js';

export const UP = V(0, 1), PI = Math.PI, CD = RAPIER.ColliderDesc, groups = (m, f) => ((m << 16) | f) >>> 0, lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), M4 = new THREE.Matrix4(), Qx = a => new THREE.Quaternion().setFromAxisAngle(V(1), a), Qy = a => new THREE.Quaternion().setFromAxisAngle(UP, a), pick = L => L[(Math.random() * L.length) | 0];
const Z90 = Qx(PI / 2);
export const box = (x, y, z, w, h, d) => CD.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z), tube = (r, l, z = 0) => CD.cylinder(l / 2, r).setTranslation(0, 0, z).setRotation(Z90), ball = (x, y, z, r) => CD.ball(r).setTranslation(x, y, z);
let GEO = null, load = null;
export const loadGiants = () => load ||= fetch('./assets/giants.bin').then(r => r.arrayBuffer()).then(b => { GEO = unpack(b); for (const k in GEO) if ('ce'.includes(k[0])) { const a = GEO[k].attributes.aMat.array; for (let i = 2; i < a.length; i += 4) if (a[i] === 6) a[i] = 7; } return GEO; });

/** A part that moves on rails: the world feels it, the picture is smooth between two ticks. */
export class Piece {
  constructor(B, name, o = {}) {
    const W = B.W; Object.assign(this, { B, name, k: o.k || 1, p: V(0, -300, 0), q: new THREE.Quaternion(), p0: V(0, -300, 0), q0: new THREE.Quaternion(), cols: [], on: true, up: V(0, 1) }); const m = this.m = new THREE.Mesh(GEO[name], o.mat || B.mat); m.scale.setScalar(this.k); m.castShadow = m.receiveShadow = true; m.frustumCulled = o.cull !== false; B.root.add(m); B.parts.push(this);
    if (o.shape) { this.body = W.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -300, 0)); const tag = { kind: 'giant', piece: this, hold: o.hold !== false }; for (const d of o.shape) { const c = W.world.createCollider(d.setFriction(.9).setCollisionGroups(groups(1, 0xffff)), this.body); this.cols.push(c); W.city.info.set(c.handle, tag); } }
  }
  to(p, q) { this.p.copy(p); this.q.copy(q); return this; }
  world(l) { return V(l.x, l.y, l.z).multiplyScalar(this.k).applyQuaternion(this.q).add(this.p); }
  /** How far a point is from this part (0: inside) and the nearest place on it. */
  gap(w, out) { if (this.name === 'esph') { const d = w.distanceTo(this.p) || 1; (out || V()).copy(w).sub(this.p).multiplyScalar(Math.min(1, 15 / d)).add(this.p); return Math.max(0, d - 15); } const b = this.m.geometry.boundingBox, l = this.near_ ||= V(); l.copy(w).sub(this.p).applyQuaternion(this.qi_ ||= new THREE.Quaternion().copy(this.q).invert()).divideScalar(this.k); const c = (out || V()).copy(l); b.clampPoint(c, c); const d = l.distanceTo(c) * this.k; c.multiplyScalar(this.k).applyQuaternion(this.q).add(this.p); this.qi_ = null; return d; }
  before() { this.p0.copy(this.p); this.q0.copy(this.q); }
  after() { if (this.dyn) { const t = this.body.translation(), r = this.body.rotation(); this.p.set(t.x, t.y, t.z); this.q.set(r.x, r.y, r.z, r.w); } else if (this.body) { this.body.setNextKinematicTranslation(this.p); this.body.setNextKinematicRotation(this.q); } }
  snap() { this.before(); if (this.body) { this.body.setTranslation(this.p, true); this.body.setRotation(this.q, true); } this.draw(1); }
  draw(k) { this.m.position.lerpVectors(this.p0, this.p, k); this.m.quaternion.slerpQuaternions(this.q0, this.q, k); }
  /** Solid again only when nobody stands inside it: otherwise he would be thrown away. */
  solid(on, h) { if (this.on === on || this.dyn || on && h && this.gap(h) < .55) return; this.on = on; for (const c of this.cols) c.setEnabled(on); }
  hide() { this.gone = true; this.m.visible = false; this.solid(false); }
  loose(v, w = 1) {
    if (this.dyn || this.gone) return; const M = this.B.W.world; if (!this.body) { this.body = M.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); this.cols = [M.createCollider(ball(0, 0, 0, 1), this.body)]; } this.dyn = true; const b = this.body; b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.setTranslation(this.p, true); b.setRotation(this.q, true); for (const c of this.cols) { c.setEnabled(true); c.setDensity(40); c.setFriction(.8); c.setRestitution(.1); c.setCollisionGroups(groups(32, 0xffff & ~32)); }
    b.setLinvel(v, true); b.setAngvel({ x: R(-w, w), y: R(-w, w), z: R(-w, w) }, true); b.setAngularDamping(.6); b.enableCcd(true);
  }
  off() { const W = this.B.W; for (const c of this.cols) W.city.info.delete(c.handle); if (this.body) W.world.removeRigidBody(this.body); this.body = null; this.cols = []; }
}

/** What all of them share: weak points, pain, waves and shells, the film before and after. o: { quick, met(), win(), lose(why), free, team }. */
export class Giant {
  constructor(W, id, G, o = {}) {
    const i = W.diff.i; Object.assign(this, { W, o, id, G, D: { at: G.at, name: G.name, color: G.color }, F: { x: G.c[0], y: G.c[1], z: G.c[2], w: 20, d: 14 }, state: 'load', all: [], t: 0, time: 0, clock: 0, away: 0, stage: 1, dmg: [7, 12, 18][i], k: [1.28, 1, .85][i], grace: 0, shots: [], waves: [], fires: [], marks: [], parts: [], nodes: [], hearts: G.heart.map(h => h[i]), run: null, open: false, bare: false, worn: 0, since: 0, awake: 1, helpT: 11, mute: 0, mouth: 0 });
    this.root = new THREE.Group(); W.scene.add(this.root); this.coreC = new THREE.Color(0, 0, 0); this.glow = new THREE.Color().setRGB(...G.core);
    loadGiants().then(() => { if (this.state !== 'load') return; this.mat = skin(this.coreC); this.gear(); this.core = { metal: true, pos: V(0, -300, 0), r: 2, dead: false, hp: this.hearts[0], hit: (k, d, who) => this.hitCore(k, d, who) }; this.make(); if (o.stage > 1) { this.stage = Math.min(o.stage, this.hearts.length); this.worn = this.stage - 1; this.core.hp = this.hearts[this.stage - 1]; } this.all_ = this.nodes.reduce((a, n) => a + n.max, 0) + this.hearts.reduce((a, b) => a + b, 0); for (const n of this.nodes) if (n.act < this.stage) { n.dead = true; n.hp = 0; n.m.hide(); this.past?.(n); } this.solve(STEP); for (const p of this.parts) p.snap(); W.compile(this.root); this.state = 'wait'; });
  }
  get center() { return V(this.F.x, this.F.y, this.F.z); }
  get B() { return this.core ? { pos: this.mid, phase: this.stage, a: { root: this.root } } : null; }
  get target() { return this.state === 'fight' ? this.core ? this.mid : null : this.state === 'end' || this.state === 'done' ? null : this.center; }
  get targets() { return this.state !== 'fight' ? [] : this.open ? this.bare ? [this.core] : [] : this.nodes.filter(n => n.act === this.stage && !n.dead && n.seen !== false); }
  get hooks() { return []; }
  get wide() { return this.state === 'fight' ? this.G.wide || 2.4 : 0; }
  spots() { return [this.stand(), this.center]; }
  P(name, o) { return new Piece(this, name, o); }
  gear() { const cyl = new THREE.CylinderGeometry(1, 1, 1, 26, 1, true).translate(0, .5, 0).rotateX(PI / 2), v = this.rayU = { c: { value: new THREE.Color().setRGB(...this.G.core).multiplyScalar(1.1) }, a: { value: 0 }, t: T.uT }; this.ray = new THREE.Mesh(cyl, glowM(RAY, v)); this.ray.frustumCulled = false; this.ray.renderOrder = 5; this.ray.visible = false; this.root.add(this.ray); this.shellG = new THREE.SphereGeometry(1, 14, 10); this.shellM = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...this.G.core).multiplyScalar(1.6) }); this.rockG = new THREE.DodecahedronGeometry(.62, 0); this.rockM = new THREE.MeshStandardMaterial({ color: '#6d655c', roughness: .95, flatShading: true }); }
  /** A weak point on a part: l where, u which way it looks. */
  node(part, l, u, act, hp = [3, 3, 4], r = 1.7, k = 1) { const c = new THREE.Color(0, 0, 0), h = hp[this.W.diff.i], n = { metal: true, part, l, act, c, hp: h, max: h, dead: false, flash: 0, r, pos: V(0, -300, 0), q: new THREE.Quaternion().setFromUnitVectors(UP, u.clone().normalize()), m: this.P('gnode', { mat: skin(c), k }), hit: (d, v, who) => this.hitNode(n, d, v, who) }; this.nodes.push(n); return n; }
  pins() { for (const n of this.nodes) { if (n.m.dyn) continue; n.m.to(n.part.world(n.l), n.part.q.clone().multiply(n.q)); (n.out ||= V()).set(0, 1, 0).applyQuaternion(n.m.q); n.pos.copy(n.m.p).addScaledVector(n.out, .8 * n.m.k); } }

  far(p, s, k = 1) { this.W.snd.play(s, k * clamp(1.3 - flat(p, this.W.hero.pos) / 190, .12, 1)); }
  hurt(n, dir, push = 0, up) { const W = this.W, H = W.hero; if (H.slipT > 0 && H.hp > 0) { this.grace = Math.max(this.grace, .3); H.saved(); return false; } if (this.grace > 0 || H.hp <= 0 || H.a.rag || H.a.rec || H.state === 'dive' || W.view || this.state !== 'fight') return false; this.grace = 1.05; H.damage(this.dmg * n, dir.clone().setY(0)); if (push && H.hp > 0) H.tumble(dir.clone().setY(0).normalize().multiplyScalar(push * .8).add(V(0, up ?? 3 + push * .3, 0))); W.C.shake = Math.max(W.C.shake, .25 + n * .1); return true; }
  wave(p, far, speed, o = {}) { const w = this.W.fx.wave(p, far, speed, o.color || this.G.color, o.h || 1.7, o.from || 1.5); w.dmg = (o.dmg ?? 1) * .7; w.push = o.push ?? 0; this.waves.push(w); return w; }
  /** Which part can be reached with a hand from here? */
  reach(p, r, d) { let b = r, best = null; const c = V(); for (const q of this.parts) { if (q.gone || q.dyn || !q.body) continue; const g = q.gap(p, c); if (g >= b) continue; const x = c.x - p.x, z = c.z - p.z, l = Math.hypot(x, z); if (l > .7 && (x * d.x + z * d.z) / l < .1) continue; b = g; best = { q, p: c.clone() }; } return best; }
  /** A blow on the armour: more than half of it goes to the nearest weak point. */
  graze(o, k, d, who) {
    const W = this.W, L = this.nodes.filter(n => n.act === this.stage && !n.dead); W.fx.spark(o.p, 12, { v: 7, s: .12, color: '#ffd9a0' }); if (!this.told) { this.told = true; W.ui.toast('По железу урон меньше, по светящимся шарам полный!'); }
    if (this.open) { const b = this.bare; this.bare = true; this.hitCore(b ? k : k * .6, d, who); if (this.open && !this.core.dead) this.bare = b; return; } const n = L.sort((a, b) => a.pos.distanceToSquared(o.p) - b.pos.distanceToSquared(o.p))[0]; if (n) this.hitNode(n, k * .6, d, who);
  }
  hint(a, b, s = 2.4) { const u = this.W.ui, id = this.hintId = (this.hintId || 0) + 1; u.style(a, b); this.W.fx.later(s, () => { if (this.hintId === id) u.style(null); }); }
  blow(k, who) { if (who?.fury > 0) { k *= 2; who.fury = 0; this.W.C.slow = Math.max(this.W.C.slow || 0, .3); this.W.snd.play('stomp'); } return k; }
  hitNode(n, k, d, who) {
    if (n.dead || n.act !== this.stage || this.open || this.state !== 'fight') return; const W = this.W; n.hp -= this.blow(Math.max(.3, k), who); n.flash = 1; if (n.hp > 0) this.hint('Узел ' + '●'.repeat(Math.ceil(n.hp)) + '○'.repeat(Math.max(0, n.max - Math.ceil(n.hp))), '', 1.6); T.uFlash.value = .5; W.fx.spark(n.pos, 34, { v: 13, s: .22, color: this.G.color }); W.fx.flash(n.pos, this.G.color, 700, .2); W.snd.play('clang'); W.C.shake = Math.max(W.C.shake, .18); W.C.slow = Math.max(W.C.slow || 0, .05); void d; this.jolt?.(n); if (n.hp > 0) return;
    n.dead = true; n.hp = 0; n.c.setRGB(0, 0, 0); W.fx.boom(n.pos.clone(), 2.2); W.fx.spark(n.pos, 60, { v: 20, s: .3, life: [.5, 1.3] }); W.fx.wave(n.pos.clone(), 7, 22, this.G.color, .8); W.snd.play('ship'); W.C.slow = .5; W.C.shake = .5; const left = this.nodes.filter(q => q.act === this.stage && !q.dead).length; this.hint('Узел разбит', left ? `Осталось: ${left}` : this.G.bare, 2.4); this.lost?.(n); if (!left) { this.open = true; this.core.hp = this.hearts[this.stage - 1]; this.opened(); }
  }
  hitCore(k, d, who) {
    if (!this.open || !this.bare || this.core.dead || this.state !== 'fight') return; const W = this.W, p = this.core.pos; this.core.hp -= this.blow(Math.max(.3, k), who); if (this.core.hp > 0) this.hint('Сердце ' + '●'.repeat(Math.ceil(this.core.hp)) + '○'.repeat(Math.max(0, this.hearts[this.stage - 1] - Math.ceil(this.core.hp))), '', 1.6); T.uFlash.value = .8; this.coreFlash = 1; W.fx.flash(p, this.G.color, 1400, .22); W.fx.spark(p, 46, { v: 17, s: .26, color: this.G.color }); W.fx.wave(p.clone(), 5, 20, this.G.color, .6); W.snd.play('clang'); W.snd.play('hit'); W.C.shake = Math.max(W.C.shake, .3); W.C.slow = Math.max(W.C.slow || 0, .09); void d; this.jolt?.(null); if (this.core.hp > 0) return;
    this.open = this.bare = false; if (this.stage >= this.hearts.length) { this.finish(); return; } this.stage++; this.worn = this.stage - 1; this.core.hp = this.hearts[this.stage - 1]; W.fx.boom(p.clone(), 3); W.C.slow = .8; W.C.shake = .7; W.snd.play('ship'); this.calm(); this.run = this.anger(); if (!this.nodes.some(n => n.act === this.stage)) { this.open = true; }
  }
  /** Its eyes are full of noise: a pause to hit back. */
  *jam(s) { this.bare = this.open; this.jawW = .9; this.irisW = 1; yield* this.wait(s, () => { if (Math.random() < .3) this.W.fx.spark(this.mid.clone().add(V(R(-6, 6), R(-4, 6), R(-6, 6))), 3, { color: '#ff7fd4', v: 6, s: .3 }); }); this.bare = false; this.reset?.(); this.run = this.mind(); yield; }
  opened() { this.calm(); this.run = this.mind(true); }
  *anger() { const W = this.W; this.far(this.mid, 'giant'); W.ui.banner(this.G.name, this.G.fury[this.stage - 2] || '', 2.6); if (this.stage === this.hearts.length && this.G.sky) this.mood(this.G.sky); yield* this.rage?.() ?? this.wait(1.4); this.run = this.mind(); yield; }
  hard() { if (this.kill) this.W.hero.kill = this.kill; this.kill = 0; }
  hpLeft() { let a = 0; for (const n of this.nodes) a += Math.max(0, n.hp); this.hearts.forEach((h, i) => { a += i + 1 > this.stage ? h : i + 1 === this.stage ? Math.max(0, this.core.hp) : 0; }); return a / this.all_; }
  /** A friend helps: the nearest weak point is hit from afar. */
  struck(k = 1) { const L = this.targets, W = this.W; if (!L.length) return null; const t = L.slice().sort((a, b) => a.pos.distanceToSquared(W.hero.pos) - b.pos.distanceToSquared(W.hero.pos))[0]; return { pos: t.pos.clone(), hit: () => t.hit(k, V(0, 0, 1), null) }; }

  // ---------------------------------------------------------------- the mind
  calm() { this.run?.return?.(); this.run = null; this.unmark(); this.ray.visible = false; this.bare = false; this.reset?.(); }
  mark(m) { const off = m.off; m.off = (...a) => { this.marks = this.marks.filter(q => q !== m); return off.apply(m, a); }; this.marks.push(m); return m; }
  unmark() { for (const m of [...this.marks]) m.off(); this.marks = []; }
  *wait(s, each) { for (let t = 0; t < s; t += STEP) { each?.(t / s, t); yield; } }
  /** One of the moves by weight, never the same twice. */
  choose(L) { delete L[this.last]; let sum = 0; for (const k in L) sum += Math.max(0, L[k]); let r = Math.random() * sum, k = Object.keys(L)[0]; for (const n in L) if ((r -= Math.max(0, L[n])) < 0) { k = n; break; } return this.last = k; }
  get down() { const H = this.W.hero; return H.hp <= 0 || !!H.a.rag; }
  lead(t) { const H = this.W.hero; return V(H.pos.x + H.v.x * t, 0, H.pos.z + H.v.z * t); }

  // ---------------------------------------------------------------- what flies
  mesh(g, m) { const o = new THREE.Mesh(g, m); o.castShadow = true; this.W.scene.add(o); return o; }
  /** A shell that falls on a marked place. */
  mortar(from, to, sec, o = {}) { const W = this.W, r = o.r || 3.4, m = this.mesh(o.rock ? this.rockG : this.shellG, o.rock ? this.rockM : this.shellM); m.scale.setScalar(o.s || (o.rock ? 1.7 : .42)); m.position.copy(from); this.shots.push({ k: 'mortar', m, p: m.position, a: from.clone(), b: from.clone().lerp(to, .5).add(V(0, o.h || 16, 0)), c: to.clone(), t: 0, T: sec, r, dmg: o.dmg ?? 1.1, rock: o.rock, disc: W.fx.disc(to, r, sec, o.color || '#ff5a2e') }); }
  bolt(from, dir, speed, o = {}) { const m = this.mesh(this.shellG, this.shellM); m.castShadow = false; m.scale.set(.32, .32, 1.5); m.position.copy(from); m.lookAt(from.clone().add(dir)); this.shots.push({ k: 'bolt', m, p: m.position, v: dir.clone().normalize().multiplyScalar(speed), t: 0, dmg: o.dmg ?? .8 }); }
  stones(p, n, v = 1) { const H = this.W.hero; for (let i = 0; i < n; i++) { const a = R(2 * PI), w = i < 2 ? V(H.pos.x - p.x, 0, H.pos.z - p.z).multiplyScalar(1 / 1.6).add(V(R(-1, 1), 10, R(-1, 1))) : V(Math.sin(a) * R(4, 14), R(8, 17), Math.cos(a) * R(4, 14)), m = this.mesh(this.rockG, this.rockM), s = R(.5, 1.6); m.scale.set(s, s * R(.6, 1), s * R(.7, 1.2)); m.position.copy(p).add(V(0, .6, 0)); this.shots.push({ k: 'stone', m, p: m.position, v: w.multiplyScalar(v), r: s * .7, y: p.y, t: 0, spin: V(R(-6, 6), R(-6, 6), R(-6, 6)) }); } }
  /** The beam from a to b; hurts whoever is near it. */
  shine(a, b, r, dmg = 1, stop = true) { const W = this.W, d = V().copy(b).sub(a), L = d.length(); d.divideScalar(L); let l = L + (stop ? 0 : 60); const h = W.world.castRay(new RAPIER.Ray(a, d), l + 1, true, undefined, groups(0xffff, 1), undefined, undefined, c => W.city.info.get(c.handle)?.kind !== 'giant'); if (h) l = Math.min(l, h.timeOfImpact); this.ray.visible = true; this.ray.position.copy(a); this.ray.lookAt(b); this.ray.scale.set(r, r, l); this.rayU.a.value = 1; const H = W.hero, q = H.pos.clone().sub(a), k = clamp(q.dot(d), 0, l), n = q.addScaledVector(d, -k); if (dmg && n.length() < r + .62) this.hurt(dmg, V(H.pos.x - a.x, 0, H.pos.z - a.z).normalize(), 9); return V().copy(a).addScaledVector(d, l); }
  aimline(a, b, k) { this.ray.visible = true; this.ray.position.copy(a); this.ray.lookAt(b); this.ray.scale.set(.05, .05, a.distanceTo(b)); this.rayU.a.value = .35 + .5 * k; }
  fly(dt) {
    const W = this.W, H = W.hero, h = H.pos; for (const w of this.waves) { if (w.hit) continue; const d = flat(w.p, h), y = h.y - .9 - w.p.y; if (Math.abs(d - w.r) < .9 && y < w.high * .72 && y > -1.5) { w.hit = true; this.hurt(w.dmg, V(h.x - w.p.x, 0, h.z - w.p.z).normalize(), w.push); } } this.waves = this.waves.filter(w => w.live);
    for (const s of this.shots) {
      s.t += dt;
      if (s.k === 'stone') { s.v.y -= 16 * dt; s.p.addScaledVector(s.v, dt); s.m.rotation.x += s.spin.x * dt; s.m.rotation.y += s.spin.y * dt; if (s.p.distanceTo(h) < s.r + .75 && s.v.lengthSq() > 9 && !s.hit) { s.hit = true; this.hurt(.55, V(s.v.x, 0, s.v.z).normalize()); } const f = s.y + s.r * .5; if (s.p.y < f && s.v.y < 0) { if (s.v.y < -3) { s.v.multiplyScalar(.35); s.v.y *= -1; s.spin.multiplyScalar(.4); } else { s.p.y = f; s.v.set(0, 0, 0); s.spin.set(0, 0, 0); } } if (s.t > 6) { s.p.y -= dt * .8; if (s.t > 7.5) s.dead = true; } }
      else if (s.k === 'mortar') { const k = Math.min(1, s.t / s.T), was = s.p.clone(); s.p.copy(s.a).multiplyScalar((1 - k) ** 2).addScaledVector(s.b, 2 * k * (1 - k)).addScaledVector(s.c, k * k); s.m.rotation.x += dt * 5; if (!s.rock) W.fx.spark(was, 1, { v: 1.2, s: .45, color: this.G.color, g: 0, life: [.1, .25] }); if (k >= 1) { s.dead = true; const p = s.c.clone(); W.fx.boom(p.clone().add(V(0, .3, 0)), 1.15, s.rock ? '#ffb070' : this.G.color); if (s.rock) W.fx.puff(p, 8, { v: 6, s: [.6, 2.4] }); W.C.shake = Math.max(W.C.shake, clamp(.4 - p.distanceTo(h) / 90, 0, .4)); if (p.distanceTo(h) < s.r + .6 && Math.abs(h.y - p.y) < 3.4) this.hurt(s.dmg, V(h.x - p.x, 0, h.z - p.z), 8); } }
      else if (s.k === 'bolt') { const d = s.v.clone().multiplyScalar(dt), hit = H.ray(s.p, s.v.clone().normalize(), s.v.length() * dt); const q = h.clone().sub(s.p), k = clamp(q.dot(d) / d.lengthSq(), 0, 1); if (q.addScaledVector(d, -k).length() < .95 && !s.miss) { if (this.hurt(s.dmg, s.v.clone().setY(0).normalize())) s.dead = true; s.miss = true; } s.p.add(d); if (hit || s.t > 3.5) { s.dead = true; if (hit) { W.fx.spark(hit.p, 14, { color: this.G.color, v: 7, s: .14 }); W.fx.flash(hit.p, this.G.color, 300, .1); } } }
      if (s.dead) { W.scene.remove(s.m); s.disc?.off(); }
    } this.shots = this.shots.filter(s => !s.dead);
    for (const q of this.fires) { q.t -= dt; if (Math.random() < .22) W.fx.spark(q.p.clone().add(V(R(-.5, .5), .2, R(-.5, .5))), 1, { v: 1.6, s: .55, color: this.G.color, g: -6, life: [.25, .6] }); if (flat(q.p, h) < 1 && Math.abs(h.y - .9 - q.p.y) < 1.2 && H.state === 'ground') this.hurt(.25, V(h.x - q.p.x, 0, h.z - q.p.z).normalize()); } this.fires = this.fires.filter(q => q.t > 0);
  }
  mood(k) { const W = this.W, S = W.sky; if (S.name === k) return; this.sky0 ??= S.name; S.set(k, W.city); W.fx.flash(this.mid.clone().add(V(0, 9, 0)), '#ffffff', 5200, .4); W.snd.play('thunder'); }
  calmSky() { if (!this.sky0) return; this.W.sky.set(this.sky0, this.W.city); this.sky0 = null; }

  // ---------------------------------------------------------------- one tick
  step(dt) {
    this.t += dt; if (!this.core || this.state === 'load' || this.state === 'off') return; const W = this.W, H = W.hero; this.clock += dt; this.grace -= dt; if (H.a.rag || H.a.rec) this.grace = Math.max(this.grace, 1); this.since = 0; for (const p of this.parts) p.before();
    if (this.state === 'wait') { if (H.pos.distanceTo(this.center) < (this.G.near || 60) && H.state !== 'rag' && H.state !== 'dive' && !H.a.rec && !H.car && H.hp > 0) this.meet(); }
    else if (this.state === 'intro') this.intro(dt); else if (this.state === 'fight') this.fight(dt); else if (this.state === 'final') this.final(dt); else if (this.state === 'end') this.ending();
    if (this.state === 'off') return; if (this.run && this.run.next().done) this.run = null; if (!this.broken) { const keep = this.parts.filter(p => p.dyn).map(p => [p, p.p.clone(), p.q.clone()]); this.solve(dt); for (const [p, a, b] of keep) { p.p.copy(a); p.q.copy(b); } } for (const p of this.parts) if (!p.gone) p.after(); this.fly(dt);
  }
  fight(dt) {
    const W = this.W, p = W.hero.pos; this.time += dt; W.ui.boss(this.G.name, this.hpLeft(), this.open, this.stage); this.away = p.distanceTo(this.center) > (this.G.far || 135) ? this.away + dt : 0; if (this.away > 2 && !this.warned) { this.warned = true; W.ui.toast(`Вернись: «${this.G.name}» ещё цел!`); } if (this.away > 11) { this.away = 0; this.o.lose?.('Ты улетел слишком далеко.'); return; }
    if (this.o.team?.length && (this.helpT -= dt) < 0 && !W.ui.line) { this.helpT = R(12, 17); W.team?.support(this.o.team[(this.helpI = (this.helpI ?? -1) + 1) % this.o.team.length], this); }
  }
  render(dt) {
    if (!this.core) return; this.since += dt; const k = clamp(this.since / STEP, 0, 1); for (const p of this.parts) if (!p.gone) p.draw(k); T.uT.value = (T.uT.value + dt) % 1000; T.uFlash.value = Math.max(0, T.uFlash.value - dt * 4); this.coreFlash = Math.max(0, (this.coreFlash || 0) - dt * 4); const want = this.broken ? .8 : this.worn * .28; T.uSoot.value += (want - T.uSoot.value) * damp(1.5, dt);
    const pulse = .72 + .28 * Math.sin(this.clock * 5.5); for (const n of this.nodes) { n.flash = Math.max(0, n.flash - dt * 4); if (n.dead) n.c.setRGB(0, 0, 0); else n.c.copy(this.glow).multiplyScalar(n.act === this.stage && !this.open && this.state === 'fight' ? pulse * 1.3 + n.flash * 3 : .16); if (n.dead && !this.broken && !n.m.gone && Math.random() < dt * 5) this.W.fx.puff(n.pos, 1, { color: '#26231f', s: [.5, 2.4], v: .6, up: 2.2, a: .5, life: [.8, 1.7] }); }
    if (this.broken) this.coreC.setRGB(0, 0, 0); else this.coreC.copy(this.glow).multiplyScalar(this.awake * (.35 + (this.open && this.bare ? pulse * 1.2 : .15) + this.mouth * 1.6 + this.coreFlash * 3)); const L = this.broken ? 0 : this.awake; T.uLamp.value.set('#ffe2b4').multiplyScalar(5 * L); T.uBeac.value = L; if (this.state !== 'off') this.paint?.(dt, k); this.W.fx.over = this.state === 'fight' ? (this._over ||= V()).copy(this.mid).lerp(this.W.hero.pos, .5) : null;
  }

  // ---------------------------------------------------------------- the beginning and the end
  meet() {
    const W = this.W, H = W.hero; this.kill = H.kill; H.kill *= 1.6; W.mayhem.panic(this.center, 160); if (!this.nodes.some(n => n.act === this.stage)) this.open = true;
    if (this.o.quick || this.o.talk === false) { this.state = 'fight'; if (this.G.lift) H.place(this.stand(), this.gaze(this.stand())); this.run = this.mind(); W.ui.banner(this.G.name, this.G.title, 2.6); return; }
    W.letGo?.(); H.pull.release(); const p = this.stand(); H.place(p, this.gaze(p)); H.body.setLinvel(V(), true); this.state = 'intro'; this.t = 0; W.view = this.cam = { p: V(), l: V(), fov: 46 }; this.shot = 0; this.run = this.show();
  }
  gaze(p) { const m = this.G.look ? V(...this.G.look) : this.mid; return Math.atan2(m.x - p.x, m.z - p.z); }
  intro() {
    const W = this.W, H = W.hero, c = this.cam, t = this.t, who = W.ui.line?.who, T0 = this.G.film || 4.8; W.C.shake = 0; if (t < T0) { this.film(t, c); if (!this.shot && t > 1.1) { this.shot = 1; W.ui.banner(this.G.name, this.G.title, 3.4); } } else if (this.shot < 2) { this.shot = 2; this.c0 = t; W.ui.talk(this.G.say, () => { this.ok = true; }); }
    if (this.shot === 2) { if (who !== this.who) { this.who = who; this.c0 = t; this.flip = !this.flip; } if (who === 'Стриж') closeup(W, c, H.a, H.f, side(H.f).multiplyScalar(this.flip ? 1 : -1), t - this.c0, 1.75); else this.face(c, t - this.c0, this.flip ? 1 : -1); }
    if (this.ok) { this.ok = false; W.view = null; W.C.yaw = this.gaze(H.pos); W.C.pitch = .16; this.state = 'fight'; this.calm(); this.run = this.mind(); this.o.met?.(); }
  }
  finish() {
    const W = this.W, H = W.hero; this.calm(); this.hard(); this.open = false; this.core.dead = true; this.state = 'final'; this.t = 0; W.ui.boss(null); W.ui.style(null); for (const s of this.shots) { W.scene.remove(s.m); s.disc?.off(); } this.shots = []; this.waves = []; this.fires = []; W.letGo?.(); H.detach(false); H.unhook(); const p = this.stand(true); H.place(p, this.gaze(p)); H.hp = Math.max(H.hp, 40); W.view = this.cam = { p: V(), l: V(), fov: 50 }; W.C.slow = 1; W.snd.play('ship'); W.fx.boom(this.core.pos.clone(), 3); this.run = this.die(); this.bangT = 0; this.final(0);
  }
  *die() { yield* this.wait(3); }
  bang(q, k) { const W = this.W; W.fx.boom(q.clone(), k, this.G.color); W.fx.spark(q, 40, { v: 18, s: .3, life: [.5, 1.4] }); T.uFlash.value = .7; }
  final(dt) {
    const W = this.W, t = this.t, c = this.cam; this.bangT -= dt; if (t < 3.6 && this.bangT < 0) { this.bangT = R(.18, .42); const p = pick(this.parts.filter(p => !p.gone && p.p.y > -4)) || this.parts[0]; this.bang(p.p, R(1.4, 2.6)); this.far(p.p, 'boom', .8); W.C.shake = 0; } if (t >= 3.6 && !this.broken) { W.ui.dark('#fff'); W.snd.play('giant'); W.snd.play('boom'); this.crumble(); } this.endcam(t, c); if (t > (this.G.fall || 7.4)) { this.state = 'end'; this.t = 0; this.shot = 0; }
  }
  crumble() { const W = this.W, o = this.core.pos.clone(); this.broken = true; W.fx.boom(o, 5, this.G.color); W.fx.wave(V(o.x, this.F.y, o.z), 80, 46, this.G.color, 5); W.fx.spark(o, 160, { v: 34, s: .4, life: [.7, 2.2] }); for (const q of this.parts) if (!q.gone) { const d = q.p.clone().sub(o).setY(0); if (d.lengthSq() > .01) d.normalize(); q.loose(d.multiplyScalar(R(2, 7)).add(V(R(-1, 1), R(1, 6), R(-1, 1))), .9); } }
  ending() {
    const W = this.W, H = W.hero, c = this.cam, a = H.f, who = W.ui.line?.who; if (!this.shot) { this.shot = 1; if (H.hp <= 0) H.hp = 30; if (this.o.talk === false) { W.view = null; this.state = 'done'; this.o.win?.(); return; } W.ui.talk(this.G.out, () => { this.ok = true; }); this.c0 = 0; } if (who !== this.who) { this.who = who; this.c0 = this.t; }
    if (who === 'Стриж') closeup(W, c, H.a, H.f, side(H.f), this.t - this.c0, 1.7); else { const k = Math.min(1, (this.t - this.c0) * .1); c.p.copy(H.pos).addScaledVector(a, -3.4 + k * .4).addScaledVector(side(a), 1.5).add(V(0, .75, 0)); c.l.copy(H.pos).addScaledVector(a, 8).add(V(0, 1.1 + k * 1.5, 0)); c.fov = 50; } if (this.ok) { this.ok = false; W.view = null; W.C.yaw = Math.atan2(H.f.x, H.f.z); this.state = 'done'; this.o.win?.(); }
  }
  leave() { const W = this.W; if (W.view === this.cam) W.view = null; W.fx.over = null; let t = 0; this.state = 'gone'; this.calmSky(); W.fx.add({ tick: dt => { t += dt; for (const p of this.parts) if (!p.gone) { p.before(); p.after(); p.draw(1); } if (t < 14 || t < 120 && flat(W.hero.pos, this.F) < 200) return true; this.off(true); return false; } }); }
  off(keep = false) {
    if (this.state === 'off') return; this.state = 'off'; this.hard(); const W = this.W; if (!keep) this.calmSky(); W.fx.over = null; if (W.view && W.view === this.cam) W.view = null; W.ui.boss(null); this.run = null; for (const s of this.shots) { W.scene.remove(s.m); s.disc?.off(); } this.shots = []; this.unmark(); for (const p of this.parts) p.off(); this.parts = []; W.scene.remove(this.root); this.gone?.(); if (W.hero.rope?.on) W.hero.detach(false);
  }
}
