// What every boss can do: walk, turn, warn, hit, get tired, fall. A move is a generator, each yield is one physics step.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups } from './city.js';
import { Actor } from './actor.js';
import { dress } from './people.js';
import { mouth } from './citizen.js';

export const STEP = 1 / 60, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (k, dt) => 1 - Math.exp(-k * dt), R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), side = f => V(-f.z, 0, f.x), UP = V(0, 1);
const flatLen = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Boss {
  /** F: the roof {x, y, z, w, d}, w and d are half sizes. */
  constructor(W, id, D, F) {
    Object.assign(this, { W, id, D, F, fx: W.fx, name: D.name, r: (D.r || .7) * (D.size || 1), phase: 1, t: 0, grace: 0, safe: 0, combo: 0, comboT: 0, stun: 0, left: 0, over: 0, hold: true, armor: false, run: null, clip: null, fly: false, pain: 0, flash: 0, shots: [], waves: [], notes: [], timers: [], last: '', tilt: 0, lean: 0, speaks: false });
    const i = W.diff.i, g = W.gltf[id]; this.max = this.hp = D.hp[i]; this.dmg = [7, 12, 18][i]; this.k = [1.3, 1, .84][i]; this.pause = [1.3, 1, .7][i]; const A = this.a = new Actor(g, W.scene); dress(A.model, g.person.T, D.tint); A.detail(0); if (D.size) A.grow(D.size); this.u = A.meshes.find(m => m.name === 'Body').material.userData.u; this.glow = this.u.uGlow.value = D.glow || 3;
    const big = D.size || 1; this.up = (D.up || .95) * big; this.pos = V(F.x, F.y + this.up, F.z); this.v = V(); this.want = V(); this.yaw = 0; this.f = V(0, 0, 1); this.body = W.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(this.pos.x, this.pos.y + .05, this.pos.z).lockRotations().setCanSleep(false)); const rad = (D.rad || .42) * big; this.col = W.world.createCollider(RAPIER.ColliderDesc.capsule(this.up - rad, rad).setFriction(0).setDensity(420).setCollisionGroups(groups(G.NPC, 0xffff & ~G.RAG)), this.body);
    A.root.position.set(F.x, F.y, F.z); A.play('idle', 0); this.build?.();
  }
  // ---- where things are
  get open() { return this.stun > 0; }
  get dead() { return this.over > 0; }
  get H() { return this.W.hero; }
  foot(p = this.pos) { return V(p.x, this.F.y, p.z); }
  ahead(l) { return this.foot().addScaledVector(this.f, l); }
  gap(p = this.H.pos) { return flatLen(this.pos, p); }
  high() { return this.H.pos.y - .9 - this.F.y; }
  dir(p = this.H.pos) { const d = V(p.x - this.pos.x, 0, p.z - this.pos.z); return d.lengthSq() > .001 ? d.normalize() : this.f.clone(); }
  /** The nearest place on the roof. */
  keep(p, m = 1) { const F = this.F; return V(clamp(p.x, F.x - F.w + m, F.x + F.w - m), F.y, clamp(p.z, F.z - F.d + m, F.z + F.d - m)); }
  /** Where the hero will be in t seconds. */
  lead(t, m = .6) { const H = this.H, k = [.35, .65, .95][this.W.diff.i]; return this.keep(H.pos.clone().addScaledVector(H.v, t * k), m); }
  /** How far one can run along d before the edge or a wall. */
  room(d, max = 40, from = this.pos) { const F = this.F, x = d.x > 0 ? (F.x + F.w - from.x) / d.x : d.x < 0 ? (F.x - F.w - from.x) / d.x : 99, z = d.z > 0 ? (F.z + F.d - from.z) / d.z : d.z < 0 ? (F.z - F.d - from.z) / d.z : 99, l = Math.max(.5, Math.min(x, z, max)), w = this.W.drones.wall(V(from.x, F.y + .9, from.z), d, l); return w === null ? l : Math.max(.5, w - .5); }
  bone(n, off) { const p = this.a.bones[n].getWorldPosition(V()); return off ? p.add(off) : p; }
  /** A point given in the standing figure, fixed to a bone. */
  fix(bone, x, y, z, o = new THREE.Object3D()) { const b = this.a.bones[bone], A = this.a; A.root.updateMatrixWorld(true); const m = b.matrixWorld.clone().invert(); o.position.copy(V(x, y, z).multiplyScalar(A.size || 1).add(A.root.position).applyMatrix4(m)); const q = new THREE.Quaternion(); b.getWorldQuaternion(q); o.quaternion.copy(q.invert()); b.add(o); return o; }
  at(o) { return o.getWorldPosition(V()); }

  // ---- how it moves and what it plays
  turn(rate = 6, to = this.H.pos) { const y = Math.atan2(to.x - this.pos.x, to.z - this.pos.z), d = wrap(y - this.yaw); this.yaw += clamp(d, -rate * STEP, rate * STEP); this.f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); return Math.abs(d); }
  pose(name, speed = 1, fade = .16) { const c = this.a.act[name]; if (!c) return; c.setLoop(THREE.LoopRepeat, Infinity); this.clip = name; this.a.play(name, fade, speed); }
  shot(name, speed = 1, fade = .08) { const A = this.a, c = A.act[name]; if (!c) return null; c.setLoop(THREE.LoopOnce, 1); c.clampWhenFinished = true; if (A.cur === name) c.reset(); A.play(name, fade, speed); c.timeScale = speed; this.clip = name; return c; }
  put(p) { this.body.setTranslation({ x: p.x, y: p.y + this.up, z: p.z }, true); this.body.setLinvel(V(), true); this.pos.set(p.x, p.y + this.up, p.z); }
  *wait(s) { for (let t = 0; t < s; t += STEP) yield; }
  *rest(s) { this.clip = null; for (let t = 0; t < s * this.pause; t += STEP) { this.turn(4); this.want.set(0, 0, 0); yield; } }
  /** Walk up to the hero until he is d metres away, not longer than s seconds. */
  *close(d, s, speed = this.D.speed) { this.clip = null; for (let t = 0; t < s; t += STEP) { this.turn(5); const g = this.gap(); if (g < d) break; this.want.copy(this.f).multiplyScalar(speed * (1 + .16 * (this.phase - 1))); yield; } this.want.set(0, 0, 0); }
  /** Jump: h is the height of the arc. */
  *jump(to, T, h) { const a = this.foot(), b = this.keep(to); a.y = Math.max(this.F.y, this.pos.y - this.up); this.fly = true; for (let t = 0; t < T; t += STEP) { const s = t / T, p = a.clone().lerp(b, s); p.y += 4 * h * s * (1 - s); this.put(p); yield; } this.put(b); this.fly = false; this.v.set(0, 0, 0); }
  /** Straight dash along the floor; each(p) is called on the way. */
  *dash(to, speed, each) { const a = this.foot(), b = this.keep(to), l = Math.max(.1, flatLen(a, b)); this.fly = true; for (let s = 0; s < l; s += speed * STEP) { this.put(a.clone().lerp(b, s / l)); each?.(s / l); yield; } this.put(b); this.fly = false; this.v.set(0, 0, 0); }
  pick(o) { const L = Object.entries(o).filter(([k, w]) => w > 0).map(([k, w]) => [k, k === this.last ? w * .3 : w]); let s = R(L.reduce((a, [, w]) => a + w, 0)); for (const [k, w] of L) if ((s -= w) <= 0) return this.last = k; return this.last = L[0][0]; }

  // ---- warnings, waves, things in the air
  note(o) { this.notes.push(o); return o; }
  later(s, fn) { this.timers.push({ t: s, fn }); }
  /** Damage for the hero; push throws him off his feet. */
  hurt(n, dir, push = 0) { const H = this.H; if (H.slipT > 0 && H.hp > 0) { this.grace = Math.max(this.grace, .3); H.saved(); return false; } if (this.grace > 0 || H.hp <= 0 || H.a.rag || H.a.rec || H.state === 'dive' || H.state === 'zip' && H.z?.tg === this) return false; this.grace = .5; H.damage(this.dmg * n, dir.clone().setY(0)); if (push && H.hp > 0) H.tumble(dir.clone().setY(0).normalize().multiplyScalar(push).add(V(0, 3 + push * .3, 0))); const C = this.W.C; C.shake = Math.max(C.shake, .22 + n * .1); return true; }
  /** Push the hero away without hurting him. */
  shove(dir, k, up = 4) { const H = this.H; if (H.a.rag || H.a.rec) return; H.detach(false); H.unhook(); if (H.state === 'ground' || H.state === 'swing') { H.state = 'air'; H.airT = 0; H.blow = null; } H.jumpT = .2; H.cool = Math.max(H.cool, .25); H.body.setLinvel({ x: dir.x * k, y: up, z: dir.z * k }, true); }
  near(p, r, h = 2.6) { return flatLen(p, this.H.pos) < r + .35 && this.high() < h && this.high() > -2.5; }
  wave(p, far, speed, o = {}) { const w = this.fx.wave(p, far, speed, o.color, o.h || 1.1); w.dmg = o.dmg ?? 1.1; w.push = o.push ?? 7; w.soft = o.soft; this.waves.push(w); return w; }
  fire(o) { o.t = 0; o.r ??= .4; if (o.m) { o.m.position.copy(o.p); this.W.scene.add(o.m); } this.shots.push(o); return o; }
  shake(k) { const C = this.W.C, d = this.gap(); C.shake = Math.max(C.shake, k * clamp(1.4 - d / 40, .2, 1)); }
  snd(k) { this.W.snd.play(k); }
  say(t) { if (!this.W.ui.line) this.W.ui.talk([[this.name, this.D.color, t]]); }
  stepShots(dt) {
    const H = this.H; for (const o of this.shots) {
      o.t += dt; o.tick?.(o, dt); if (o.dead) continue; if (o.g) o.v.y -= o.g * dt; const st = o.v.clone().multiplyScalar(dt), l = st.length(); if (!o.ghost && l > 1e-4) { const w = this.W.drones.wall(o.p, st.clone().divideScalar(l), l + o.r * .4); if (w !== null) { o.p.addScaledVector(st, Math.max(0, w - o.r * .3) / l); o.dead = true; o.land?.(o); continue; } }
      const a = o.p.clone(); o.p.add(st); if (o.m) { o.m.position.copy(o.p); if (o.spin) { o.m.rotation.x += o.spin.x * dt; o.m.rotation.y += o.spin.y * dt; o.m.rotation.z += o.spin.z * dt; } if (o.aim && l > 1e-4) o.m.quaternion.setFromUnitVectors(V(0, 0, 1), st.divideScalar(l)); }
      const d = H.pos.clone().sub(a), k = l > 1e-4 ? clamp(d.dot(o.v) / (o.v.lengthSq() * dt), 0, 1) : 0; if (!o.hit && a.addScaledVector(o.v, dt * k).distanceTo(H.pos) < o.r + .6 && this.hurt(o.dmg ?? 1, o.v.clone().normalize(), o.push || 0)) { o.hit = true; o.touch?.(o); if (!o.pierce) { o.dead = true; if (o.boomy) o.land?.(o); } } if (o.t > (o.life || 5) || o.p.y < this.F.y - 60) { o.dead = true; o.end?.(o); }
    }
    for (const o of this.shots) if (o.dead && o.m && !o.keep) this.W.scene.remove(o.m); this.shots = this.shots.filter(o => !o.dead);
    for (const w of this.waves) { if (w.hit || w.soft) continue; const d = flatLen(w.p, H.pos), y = H.pos.y - .9 - w.p.y; if (Math.abs(d - w.r) < .8 && y < w.high * .75 && y > -1.5) { w.hit = true; this.hurt(w.dmg, V(H.pos.x - w.p.x, 0, H.pos.z - w.p.z).normalize(), w.push); } } this.waves = this.waves.filter(w => w.live);
  }

  /** A short gleam: the blow comes now. */
  glint(p = this.bone('handR')) { this.fx.glow.put({ t: 0, p, v: V(0, .3, 0), s0: 1.9, s1: .2, life: .26, a: 1, c: new THREE.Color('#ffe9c4'), r: 0, w: 0, g: 0, drag: 0 }); this.snd('glint'); }
  // ---- being hit
  hit(n, dir, who) {
    if (this.over || this.hold) return; const H = this.H, W = this.W, sharp = who === H && H.fury > 0 && this.safe <= 0, at = this.pos.clone().addScaledVector(dir, -this.r * .8).setY(clamp(H.pos.y + .2, this.pos.y - .4, this.pos.y + .7)), g = this.safe > 0 ? {} : this.guard?.(dir);
    if (sharp) { n *= 2.2; H.fury = 0; this.armor = false; this.fx.flash(at, '#ffd9a0', 1100, .25); this.fx.wave(this.foot(), 3.4, 17, '#ffd9a0', 1.5); this.fx.spark(at, 26, { v: 15, s: .2 }); this.snd('stomp'); W.C.slow = Math.max(W.C.slow || 0, .28); } else if (g) { if (g.miss) return; this.fx.spark(at, 16, { color: g.color || '#dfe8ee', v: 9 }); this.snd('clang'); this.shove(dir.clone().negate(), g.push ?? 9, g.push < 9 ? 3 : 6); g.then?.(at); return; }
    const k = (this.open ? 1.5 : 1) * (this.weak?.(dir) || 1); this.hp = Math.max(this.least || 0, this.hp - n * k); this.combo += n; this.comboT = 2.4; this.pain = .5; this.flash = 1; this.a.jolt(dir, .5 + n * .4); this.fx.spark(at, 12 + 10 * k, { v: 11, dir: dir.clone().negate() }); this.fx.glow.put({ t: 0, p: at.clone(), v: V(), s0: .5, s1: 1.5 + n, life: .11, a: .9, c: new THREE.Color('#fff0d8'), r: 0, w: 0, g: 0, drag: 0 }); this.fx.puff(at, 3, { s: [.2, .8], v: 2, a: .3, life: [.25, .5] }); W.C.shake = Math.max(W.C.shake, .12 * k);
    if (this.hp <= 0) { if (!W.duel?.finish?.(this, dir)) this.fall(dir); return; } const p = this.hp <= this.max / 3 ? 3 : this.hp <= this.max * 2 / 3 ? 2 : 1;
    if (p > this.phase) { this.phase = p; this.calm(); this.stun = 0; this.run = this.change(p); } else if (this.open) { if ((this.left -= n) <= 0) { this.stun = 0; this.calm(); this.rise(); this.run = this.burst(); } else { this.shot('hurt', 1.5); this.v.addScaledVector(dir, 3); } }
    else if (this.combo >= 2.9) { this.calm(); this.run = this.burst(); } else if (!this.armor) { this.calm(); this.run = this.flinch(dir); }
  }
  *flinch(dir) { this.shot('hurt', 1.5); this.v.addScaledVector(dir, 5); yield* this.wait(.34); this.clip = null; }
  /** Enough: throws the hero off and attacks again. */
  *burst() { this.safe = 1.1; this.pose('crouch', 1, .1); this.want.set(0, 0, 0); yield* this.wait(.2); this.wave(this.foot(), 6.5, 24, { soft: true, color: this.D.color }); this.fx.puff(this.foot(), 14, { v: 7 }); this.snd('stomp'); if (this.gap() < 6 && this.high() < 4) this.shove(this.dir(), 15, 6); this.combo = 0; this.shot('hurt', 1.2); yield* this.wait(.25); this.clip = null; }
  /** Angrier: a new part of the fight begins. */
  *change(p) { this.safe = 9; this.combo = 0; this.turn(9); this.pose('taunt', 1.5); this.snd('roar'); this.say(this.D.lines[p - 2]); this.W.duel?.mood?.(p); this.wave(this.foot(), 9, 24, { soft: true, color: this.D.color }); if (this.gap() < 8 && this.high() < 5) this.shove(this.dir(), 17, 7); this.angry?.(p); yield* this.wait(1.7); this.safe = .2; this.clip = null; }
  /** Out of breath: s seconds, up to n hits. Write it last in a move. */
  *daze(s, n = 4) { this.stun = s * [1.35, 1, .8][this.W.diff.i]; this.left = n; this.armor = false; this.want.set(0, 0, 0); this.pose('dizzy', 1, .2); if (!this.W.told) { this.W.told = true; this.W.ui.toast('Он выдохся. Бей сейчас!'); } yield; }
  rise() { this.clip = null; }
  /** Drop whatever it was doing. */
  calm() { const r = this.run; this.run = null; try { r?.return(); } catch { /* it stops itself: the move just never goes on */ } for (const o of this.notes) o.off(); this.notes = []; this.timers = []; this.want.set(0, 0, 0); this.fly = false; this.armor = false; this.clip = null; this.tilt = 0; this.stop?.(); }
  fall(dir) {
    this.calm(); this.over = STEP; this.stun = 0; for (const o of this.shots) if (o.m) this.W.scene.remove(o.m); this.shots = []; this.waves = []; const F = this.F, c = V(F.x - this.pos.x, 0, F.z - this.pos.z), edge = Math.min(F.w - Math.abs(c.x), F.d - Math.abs(c.z)), d = edge < 7 ? c.normalize() : dir.clone().setY(0).normalize(); this.snd('crash'); this.shake(.6); this.W.C.slow = 1.3; this.fx.flash(this.pos.clone().add(V(0, .6, 0)), '#ffe2b8', 900, .3); this.a.root.updateMatrixWorld(true); this.a.ragdoll(this.W.world, d.multiplyScalar(6).add(V(0, 5, 0)), 4); this.col.setEnabled(false); this.lost?.();
  }
  /** Lines of thread that glue the beaten one to the floor. */
  tie() {
    const m = new THREE.MeshStandardMaterial({ color: '#cfdad5', emissive: '#5fe3d2', emissiveIntensity: .05, roughness: .45 }), g = new THREE.CylinderGeometry(.011, .018, 1, 7).translate(0, .5, 0), b = new THREE.SphereGeometry(.06, 10, 7).scale(1, .35, 1), grp = this.knot = new THREE.Group(), y = this.floorAt(this.a.ragPos) + .02; for (const n of ['chest', 'chest', 'chest', 'hips', 'hips', 'forearmL', 'forearmR', 'shinL', 'shinR']) { const p = this.bone(n), c = this.a.ragPos, o = V(p.x - c.x, 0, p.z - c.z), a = Math.atan2(o.x, o.z) + R(-.9, .9), t = V(p.x + Math.sin(a) * R(.5, .95), y, p.z + Math.cos(a) * R(.5, .95)), top = p.clone().add(V(R(-.1, .1), .16, R(-.1, .1))), d = top.clone().sub(t), s = new THREE.Mesh(g, m), q = new THREE.Mesh(b, m); s.position.copy(t); s.scale.y = d.length(); s.quaternion.setFromUnitVectors(UP, d.normalize()); q.position.copy(t); s.castShadow = true; grp.add(s, q); } this.W.scene.add(grp); this.snd('thread');
  }
  floorAt(p) { const h = this.W.world.castRay(new RAPIER.Ray(p.clone().add(V(0, 1, 0)), V(0, -1, 0)), 60, true, undefined, groups(0xffff, G.WORLD)); return h ? p.y + 1 - h.timeOfImpact : this.F.y; }

  // ---- every step, every frame
  step(dt) {
    this.t += dt; this.grace -= dt; this.safe -= dt; if ((this.comboT -= dt) < 0) this.combo = 0; if (this.over) { this.over += dt; if (this.a.rag) { this.a.ragStep(dt); this.pos.copy(this.a.ragPos); if (!this.knot && this.over > 1.9) this.tie(); } else { const t = this.body.translation(); this.pos.set(t.x, t.y, t.z); this.body.setLinvel({ x: 0, y: this.body.linvel().y, z: 0 }, true); } this.each?.(dt); return; }
    this.stepShots(dt); for (const o of this.timers) if ((o.t -= dt) <= 0) { o.done = true; o.fn(); } this.timers = this.timers.filter(o => !o.done); const b = this.body, t = b.translation(), l = b.linvel(), F = this.F; if (!this.fly) this.pos.set(t.x, t.y, t.z);
    if (this.hold) this.want.set(0, 0, 0); else if (this.stun > 0) { this.want.set(0, 0, 0); if (this.a.cur === 'hurt' && this.a.act.hurt.paused || !this.clip) this.pose('dizzy', 1, .2); if (R() < dt * 5) this.fx.spark(this.bone('head', V(R(-.3, .3), .35, R(-.3, .3))), 1, { color: '#ffe08a', v: 1.5, g: 2, s: .16 }); if ((this.stun -= dt) <= 0) { this.calm(); this.rise(); } } else { this.run ||= this.brain(); if (this.run.next().done) this.run = null; } if (this.over) return;
    if (!this.fly) { this.v.lerp(this.want, damp(this.D.grip || 9, dt)); const x = this.pos.x - F.x, z = this.pos.z - F.z, m = .7; if (Math.abs(x) > F.w - m) this.v.x = -Math.sign(x) * 3 * (Math.abs(x) - F.w + m) * 3; if (Math.abs(z) > F.d - m) this.v.z = -Math.sign(z) * 3 * (Math.abs(z) - F.d + m) * 3; b.setLinvel({ x: this.v.x, y: Math.min(l.y, 2) - 10 * dt, z: this.v.z }, true); if (this.pos.y < F.y - 4) this.put(this.keep(this.pos, 3)); } this.f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.each?.(dt);
  }
  render(dt) {
    const A = this.a, H = this.H, cam = this.W.cam.position; this.flash = Math.max(0, this.flash - dt * 7); this.u.uFlash.value.setRGB(.9, .42, .2).multiplyScalar(this.flash ** 2 * .8); this.pain = Math.max(0, this.pain - dt);
    const far = cam.distanceTo(this.pos) > 45 ? 1 : 0; if (far !== A.lod) A.detail(far);
    if (!A.rag) { const p = V(this.pos.x, this.pos.y - this.up, this.pos.z); if (A.root.position.distanceTo(p) > 4) A.root.position.copy(p); else A.root.position.lerp(p, damp(this.fly ? 60 : 24, dt)); A.root.rotation.y += wrap(this.yaw - A.root.rotation.y) * damp(20, dt); this.lean += (this.tilt - this.lean) * damp(9, dt); A.pivot.rotation.x = this.lean; if (!this.clip) { const s = this.v.dot(this.f), l = Math.hypot(this.v.x, this.v.z); if (l < .35) A.play(this.hold ? 'idle' : 'stance', .25); else if (l < 2.9) A.play('walk', .22, clamp(l / 1.05, .6, 2.3) * (s < -.2 ? -1 : 1)); else A.play('run', .18, clamp(l / 3.4, .7, 2.4)); } }
    A.animate(dt); if (!A.rag) this.dress?.(dt); if (!A.lod) { const w = { angry: this.over ? 0 : this.hold ? .35 : .75, pain: this.over || this.pain ? .8 : this.open ? .4 : 0, talk: this.speaks ? mouth(this.t) : 0 }; for (const k in w) { const v = A.mood[k]; if (Math.abs(w[k] - v) > .01) A.feel(k, v + (w[k] - v) * damp(k === 'talk' ? 22 : 9, dt)); } } A.face(dt, this.over ? null : this.speaks && this.look || H.pos.clone().add(V(0, .6, 0)));
  }
  off() { this.calm(); for (const o of this.shots) if (o.m) this.W.scene.remove(o.m); this.shots = []; for (const w of this.waves) w.far = 0; const A = this.a; if (A.rag) A.dropRag(); this.gone?.(); if (this.knot) this.W.scene.remove(this.knot); this.W.scene.remove(A.root); A.mixer.stopAllAction(); this.W.world.removeRigidBody(this.body); }

  // ---- moves that several of them share
  /** One blow with an arm: warning, step in, hit. */
  *swing(clip, wind, o = {}) { const { reach: reach0 = 2.4, r: r0 = 1.9, dmg = 1.1, push = 0, step = 6, after = .36 } = o, big = this.a.size || 1, reach = reach0 * big, r = r0 * big, w = wind * this.k, m = this.note(this.fx.disc(this.ahead(reach * .8), r, w, o.color)), c = this.shot(clip, .18 / w, .12); let lit = false; for (let t = 0; t < w; t += STEP) { if (!lit && t > w - .27) { lit = true; this.glint(this.bone(clip === 'hook' ? 'handL' : 'handR')); } this.turn(t < w * .8 ? 7 : 1.5); this.want.copy(this.f).multiplyScalar(this.gap() > reach ? 3.2 : .6); m.at(this.ahead(reach * .8)); yield; } m.off(); c.timeScale = 1.05; this.v.addScaledVector(this.f, step); this.want.set(0, 0, 0); this.snd('whoosh'); if (this.near(this.ahead(reach * .8), r)) { this.hurt(dmg, this.f, push); this.snd('hit'); this.fx.spark(this.H.pos.clone(), 14, { color: this.D.color }); } o.on?.(); yield* this.wait(after); this.clip = null; }
  /** Leap onto the hero. */
  *leap(o = {}) { const { T = 1, h = 7, r = 3.6, dmg = 1.7, push = 11, far = 12 } = o, w = .35 * this.k; this.armor = true; this.pose('crouch', 1, .12); let to = this.lead(T * .6); const m = this.note(this.fx.disc(to, r, w + T, o.color)); for (let t = 0; t < w; t += STEP) { this.turn(9); to = this.lead(T * .5); m.at(to); yield; } this.snd('whoosh'); this.fx.puff(this.foot(), 14, { v: 6 }); this.shot('slam', .59 / T * 1.02, .1); yield* this.jump(to, T, h); m.off(); this.land(to, r, dmg, push, far, o); yield* this.wait(.55); this.clip = null; this.armor = false; }
  land(p, r, dmg, push, far, o = {}) { this.shake(.6); this.snd('stomp'); this.fx.crack(p, r * .95); this.fx.puff(p, 26, { v: 8, s: [.8, 3], life: [.7, 1.6] }); this.fx.spark(p, 16, { color: this.D.color, v: 10 }); if (this.near(p, r, 2.4)) this.hurt(dmg, this.dir(), push); if (far) this.wave(p, far, 13, { color: o.color || this.D.color }); }
}
