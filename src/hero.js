// STRIZH: running, swinging, zipping, wall-running, striking, riding cars and trains, tumbling.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups } from './city.js';
import { Actor, Scarf, ease, Wings } from './actor.js';
import { Thread } from './thread.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (k, dt) => 1 - Math.exp(-k * dt), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// blows: clip, seconds, when it lands (part of the clip), reach, strength
const PUNCH = [['jab', .32, .30, 1.35, .5], ['cross', .36, .34, 1.45, .5], ['hook', .42, .44, 1.35, .6], ['upper', .54, .46, 1.35, 1]], KICK = [['kick1', .54, .44, 1.75, .8], ['kick2', .60, .46, 1.75, .9], ['kick3', .74, .48, 1.85, 1.2]], AIRP = [['airpunch', .38, .36, 1.7, .6]], AIRK = [['flykick', .46, .28, 1.9, .9]];
const TWO = ['swing', 'swing_b', 'swing_f', 'shoot', 'punch', 'kick'], ONCE = ['jab', 'cross', 'hook', 'upper', 'kick1', 'kick2', 'kick3', 'airpunch', 'roll'];
/** Left-handed copies of the held poses, and moves that are played once. */
export const GAIT = { stride: 1.66, dash: 4.6 };                          // metres a second at which the feet of the two gaits do not slide
export function prepare(A) { A.stretch('walk', 'stride', 1.55, 1.35); A.stretch('run', 'dash', 1.5, 1.1); for (const n of TWO) if (A.act[n]) A.mirror(n, n + '_m'); for (const n of ONCE) if (A.act[n]) { A.act[n].setLoop(THREE.LoopOnce, 1); A.act[n].clampWhenFinished = true; } }
const HALF = .9, GRAV = 22, STEP = 1 / 60, SOLID = groups(0xffff, G.WORLD), HITS = groups(0xffff, G.WORLD | G.CAR);

export class Hero {
  constructor(gltf, scene, world, city, spawn) {
    this.world = world; this.sea = city.sea; this.city = city; const A = this.a = new Actor(gltf, scene); prepare(A); this.wings = new Wings(A, scene); A.model.position.y = -HALF; this.scarf = new Scarf(A); this.thread = new Thread(scene); this.pull = new Thread(scene, '#ffcf7a');
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(spawn.x, spawn.y + HALF + .1, spawn.z).lockRotations().setCcdEnabled(true).setGravityScale(0).setCanSleep(false));
    this.col = world.createCollider(RAPIER.ColliderDesc.capsule(HALF - .38, .38).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setDensity(110).setCollisionGroups(groups(G.HERO, G.WORLD | G.PROP | G.CAR | G.NPC)), this.body);
    this.pos = V(spawn.x, spawn.y + HALF, spawn.z); this.prev = this.pos.clone(); this.v = V(); this.f = V(0, 0, 1); this.q = new THREE.Quaternion(); this.state = 'air'; this.rope = null; this.cool = 0; this.land = 0; this.airT = 0; this.side = 1; this.time = 0; this.events = []; this.best = 0; this.wallT = 0; this.jumpT = 0;
    this.hp = 100; this.calm = 9; this.regen = 14; this.floor = 0; this.fresh = false; this.trick = null; this.armW = 0; this.base = V(); this.tick = 0; this.mark = null; this.blow = null; this.count = { m: 0, threads: 0 }; this.inside = null; this.rooms = null; this.car = null; this.lean = 0; this.acc = V(); this.was = V(); this.kill = 39; this.why = ''; this.roll = 0; this.combo = 0; this.comboT = -9; this.next = null; this.onBlow = null; this.slipT = -9; this.fury = 0; this.sharp = false; this.flips = []; this.hop = false; this.leg = { e: V(0, -1, 0), w: V() };
  }
  ray(o, d, max, grp = SOLID) { const h = this.world.castRayAndGetNormal(new RAPIER.Ray(o, d), max, true, undefined, grp, undefined, this.body); return h && { t: h.timeOfImpact, n: V(h.normal.x, h.normal.y, h.normal.z), c: h.collider, p: V().copy(o).addScaledVector(d, h.timeOfImpact) }; }
  kind(h) { return this.city.info.get(h.c.handle)?.kind; }
  holds(h) { const k = this.city.info.get(h.c.handle); return k?.kind === 'building' || !!k?.hold; }
  place(p, yaw) { this.steal?.cancel(); this.city.prepare?.(p); if (this.car) this.leaveCar(true); if (this.a.rag) this.a.dropRag(); this.a.rec = null; this.col.setEnabled(true); this.rope = null; this.thread.off(); this.state = 'air'; this.airT = 0; this.trick = this.blow = this.next = null; this.roll = 0; this.fall = 0; this.acc.set(0, 0, 0); this.was.set(0, 0, 0); this.pos.set(p.x, p.y + HALF + .05, p.z); this.prev.copy(this.pos); this.v.set(0, 0, 0); this.body.setTranslation(this.pos, true); this.body.setLinvel(this.v, true); if (yaw !== undefined) this.f.set(Math.sin(yaw), 0, Math.cos(yaw)); }

  // ---- a real place on a real wall: ahead, above and beside the line of flight
  clear(a, b, gap = .5) { const d = V().copy(b).sub(a), l = d.length(); return l < gap + .1 || !this.ray(a, d.divideScalar(l), l - gap); }
  anchor(fwd) {
    const P = this.pos, o = P.clone().add(V(0, .7, 0)), R = V(-fwd.z, 0, fwd.x), L = [], A0 = clamp(9 + Math.hypot(this.v.x, this.v.z) * .33, 10, 19);
    for (const s of [this.side, -this.side]) for (const b of [27, 22, 16, 11]) for (const a of [A0, A0 + 7, A0 - 6]) {
      const q = o.clone().addScaledVector(fwd, a); q.y += b; const h = this.ray(q, V(R.x * s, 0, R.z * s), 30); if (!h || h.t < .8 || Math.abs(h.n.y) > .3 || !this.holds(h)) continue;
      L.push([-Math.abs(b - 24) * .05 - Math.abs(a - A0 - 3) * .03 - Math.abs(h.t - 9) * .03 + (s === this.side ? .25 : 0), h]);
    }
    L.sort((x, y) => y[0] - x[0]); for (let i = 0; i < Math.min(5, L.length); i++) if (this.clear(o, L[i][1].p, .8)) return L[i][1];
    let best = null, bs = -1e9; const yaw0 = Math.atan2(fwd.x, fwd.z);                                   // open places: whatever is tall enough and in sight
    for (const yo of [0, 16, -16, 34, -34, 54, -54]) for (const el of [26, 38, 52]) { const y = yaw0 + yo * Math.PI / 180, e = el * Math.PI / 180, d = V(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)), h = this.ray(o, d, 88); if (!h || h.t < 11 || !this.holds(h) || h.p.y < P.y + 8 || h.n.y < -.5) continue; const s = -Math.abs(h.t - 32) * .03 - Math.abs(yo) * .012; if (s > bs) { bs = s; best = h; } }
    return best;
  }
  attach(h, f) {
    const lat = V(-f.z, 0, f.x).dot(V().copy(h.p).sub(this.pos)); this.rope = { p: h.p.clone(), n: h.n, at: h.p.clone(), pins: [], used: 0, L: h.p.distanceTo(this.pos), f: f.clone(), t: 0, fly: clamp(h.p.distanceTo(this.pos) / 300, .05, .15), grip: 0, still: 0, load: 0, taut: 0, ph: -1, wrapT: 0, hand: lat >= 0 ? 'R' : 'L' }; { const g = this.city.info.get(h.c?.handle)?.piece; if (g) this.rope.on = { g, l: g.local(h.p) }; }
    this.settle(true); this.lost = 0; this.soar = false; this.side = lat >= 0 ? -1 : 1; this.thread.fire(this.pos, h.p, h.n); this.state = 'swing'; this.trick = this.blow = null; this.count.threads++; this.events.push('thread');
  }
  detach(boost) {
    if (!this.rope) return; const R = this.rope; this.rope = null; this.thread.release(); this.state = 'air'; this.airT = 0; this.cool = .2; this.fresh = false; this.fall = this.v.y;
    if (boost) { const h = V(this.v.x, 0, this.v.z), s = h.length(); if (s > 1) this.v.addScaledVector(h.normalize(), 1.8); this.v.y += 3.6; this.events.push('release'); if (s > 13 && this.v.y > 7 && R.ph > .3 && Math.random() < .6) this.trick = { t: 0, d: .72, dir: Math.random() < .7 ? 1 : -1 }; }
  }
  /** Nothing to hold on to: the suit opens between arms and legs. Height turns into speed, speed into height, and the air takes its share. */
  glide(dt, camF, wish, wl) {
    const v = this.v, s0 = Math.max(4, v.length()), h = Math.hypot(v.x, v.z), g0 = Math.atan2(v.y, h), y0 = h > 1.5 ? Math.atan2(v.x, v.z) : Math.atan2(camF.x, camF.z), to = wl > .1 && wish.x * camF.x + wish.z * camF.z > -.3 ? Math.atan2(wish.x, wish.z) : Math.atan2(camF.x, camF.z), back = wl > .1 && wish.x * camF.x + wish.z * camF.z < -.3;
    const aim = s0 < 10 ? -.7 : clamp(-.2 + (camF.y + .1) * .9 + (back ? .35 : 0), -1, .3), r = .085 * s0 * dt, dg = clamp(aim - g0, -r, r), g = g0 + dg, turn = clamp(wrap(to - y0), -1.35 * dt, 1.35 * dt), y = y0 + turn; let s = s0 + (-22 * Math.sin(g) - 4.4 * (s0 / 21) ** 2 - (back ? 3 : 0)) * dt - Math.abs(dg) * s0 * .05; s = clamp(s, 4, 48);
    this.bank = (this.bank || 0) + (clamp(-turn / dt * .55, -.8, .8) - (this.bank || 0)) * damp(5, dt); v.set(Math.sin(y) * Math.cos(g) * s, Math.sin(g) * s, Math.cos(y) * Math.cos(g) * s); this.fall = v.y;
  }
  /** The thread lies around the corner of a house, and comes off again when he swings back. */
  wrap() {
    const R = this.rope, o = this.pos.clone().add(V(0, .7, 0)), N = R.pins; R.wrapT -= STEP; if (N.length && R.wrapT < 0 && this.clear(o, N.length > 1 ? N[N.length - 2].p : R.p, .7)) N.pop();
    const A = N.length ? N[N.length - 1].p : R.p, d = V().copy(A).sub(o), l = d.length(), h = l > 3 && N.length < 4 && R.t > R.fly ? this.ray(o, d.divideScalar(l), l - .8) : null, t = h && this.city.info.get(h.c.handle)?.tier;
    if (t) {
      const e = .16, w = t.w / 2 + e, g = t.d / 2 + e, top = t.y1 + .6 + e, L = [], mid = (a, b, u, v) => a + (b - a) * u / (u + v || 1); let best = null, bl = 1e9;
      for (const a of [-1, 1]) { for (const b of [-1, 1]) { const x = t.x + a * w, z = t.z + b * g, y = mid(o.y, A.y, Math.hypot(o.x - x, o.z - z), Math.hypot(A.x - x, A.z - z)); if (y < top) L.push(V(x, y, z)); } const x = t.x + a * w, z = mid(o.z, A.z, Math.abs(o.x - x), Math.abs(A.x - x)); if (Math.abs(z - t.z) < g) L.push(V(x, top, z)); const c = t.z + a * g, u = mid(o.x, A.x, Math.abs(o.z - c), Math.abs(A.z - c)); if (Math.abs(u - t.x) < w) L.push(V(u, top, c)); }
      for (const q of L) { const k = q.distanceTo(o) + q.distanceTo(A); if (k < bl && k < l * 1.5 + 2 && this.clear(o, q) && this.clear(q, A)) { bl = k; best = q; } } if (best) { N.push({ p: best }); R.wrapT = .25; }
    }
    R.used = 0; let q = R.p; for (const x of N) { R.used += x.p.distanceTo(q); q = x.p; } R.at.copy(q);
  }
  /** A pendulum on a thread of constant length. He flies in an upright plane, so with a thread glued to the side of the street the arc is still a true circle. */
  swing(dt, inp, wish, wl) {
    const R = this.rope, v = this.v, p = this.pos, f = R.f, G0 = 25; R.t += dt; if (R.on) { R.p.copy(R.on.g.world(R.on.l)); this.thread.to.copy(R.p); } this.wrap(); let vf = v.x * f.x + v.z * f.z, turn = 0;
    if (wl > .1) { const d = wrap(Math.atan2(wish.x, wish.z) - Math.atan2(f.x, f.z)); if (Math.abs(d) < 2.1) turn = clamp(d, -1.7 * dt, 1.7 * dt); else if (vf < 2.5) { f.negate(); vf = -vf; } else v.multiplyScalar(1 - 1.6 * dt); if (turn) { f.applyAxisAngle(UP, turn); v.applyAxisAngle(UP, turn); } }
    const A = R.at, sx = -f.z, sz = f.x, x = (A.x - p.x) * f.x + (A.z - p.z) * f.z, y = A.y - p.y, d = (A.x - p.x) * sx + (A.z - p.z) * sz, r = Math.hypot(x, y) || .01, nf = -x / r, ny = -y / r; vf = v.x * f.x + v.z * f.z; let vy = v.y, vs = (v.x * sx + v.z * sz) * Math.exp(-5 * dt);
    if (R.t >= R.fly && !R.held) { R.held = true; R.L = R.used + Math.hypot(r, d) + .1; }
    let rr = Math.sqrt(Math.max(30, (R.L - R.used) ** 2 - d * d)); const set = q => { rr = Math.max(5.5, q); R.L = R.used + Math.hypot(rr, d); };
    const low = A.y - rr - this.floor - HALF - 2.2; if (R.held && low < 0) set(rr + Math.max(low, -15 * dt));                                  // never into the street: the hand takes some thread in
    if (R.held && inp.sprint && R.grip >= 1 && rr > 13 && x > -rr * .3) { const q = rr - 6 * dt, k = rr / q; vf *= k; vy *= k; set(q); }           // Shift: a shorter thread swings faster
    vy -= G0 * dt; const s0 = Math.hypot(vf, vy), max = (inp.sprint ? 40 : 32) * (this.boost || 1);
    if (wl > .1 && s0 < max && wish.dot(f) > .2) { const a = (inp.sprint ? 22 : 15) * (this.boost || 1) * (1 - s0 / max) * clamp(-ny, 0, 1) * dt; vf += -ny * a; vy += nf * a; }
    { const s = Math.hypot(vf, vy), k = s > 34 ? 1 - (s - 34) * .06 * dt : 1 - (wl < .1 ? .15 : .02) * dt; vf *= k; vy *= k; }
    const vr = vf * nf + vy * ny; R.taut = 0;
    if (R.held && r > rr - .04 && vr > -.02) {
      R.taut = 1; R.grip = Math.min(1, R.grip + dt / .30); const s1 = Math.hypot(vf, vy), hard = R.grip >= 1, k = hard ? 1 : 1 - Math.exp(-dt * (5 + 70 * R.grip * R.grip)); vf -= nf * vr * k; vy -= ny * vr * k; const s2 = Math.hypot(vf, vy); if (s2 > .5) { const q = Math.min(1.05, 1 + (s1 / s2 - 1) * .92); vf *= q; vy *= q; }      // the pull turns the fall into speed along the arc
      if (hard) { const st = -vf * ny + vy * nf, a = Math.atan2(ny, nf) + st * dt / rr, q = Math.max(rr, r - 10 * dt); vf = (x + Math.cos(a) * q) / dt; vy = (y + Math.sin(a) * q) / dt; }
      else { const q = Math.hypot(vf * dt - x, vy * dt - y); if (q > rr) set(q); }
    }
    v.set(f.x * vf + sx * vs, vy, f.z * vf + sz * vs); const s2 = Math.hypot(vf, vy), pull = R.taut ? s2 * s2 / rr + G0 * -ny : 0; R.load += (clamp(pull / 55, 0, 1.2) - R.load) * damp(12, dt); R.ph = clamp(-x / rr, -1, 1); R.ang = Math.atan2(-x, y); R.vf = vf; this.best = Math.max(this.best, s2); return s2;
  }
  aim(o, d) { const h = this.ray(o, d, 150); if (!h || h.p.distanceTo(this.pos) < 5) return null; const k = this.kind(h); return k === 'building' || k === 'pole' || k === 'giant' || (k === 'ground' && h.t > 12) ? h : null; }
  zip(h) {
    const to = h.p.clone().addScaledVector(h.n, .7); let roof = false;
    if (h.n.y < .5) { const top = V(h.p.x - h.n.x * 1.1, h.p.y + 9, h.p.z - h.n.z * 1.1), d = this.ray(top, V(0, -1, 0), 9); if (d && d.t > .05 && d.n.y > .5) { to.copy(d.p).add(V(0, HALF + .5, 0)); roof = true; } } else { to.y = h.p.y + HALF + .4; roof = true; }
    const tier = this.city.info.get(h.c.handle)?.tier; let win = false; if (tier && !tier.shut && Math.abs(h.n.y) < .3 && !(roof && h.p.y > to.y - 2.6)) { win = true; to.copy(h.p).addScaledVector(h.n, .3); roof = false; }
    this.detach(false); this.z = { to, roof, t: 0, p: h.p, n: h.n, tier: win ? tier : null }; this.state = 'zip'; this.trick = null; this.thread.fire(this.pos, h.p, h.n); this.count.threads++; this.events.push('thread');
  }
  tumble(v) { if (this.a.rag || this.a.rec || this.state === 'dive') return; this.steal?.cancel(); if (this.car) this.leaveCar(); this.detach(false); if (this.state === 'zip') this.thread.release(); this.a.ragdoll(this.world, v || this.v.clone().add(V(0, 2, 0)), 5); this.col.setEnabled(false); this.state = 'rag'; this.trick = null; this.settle(false); this.events.push('thud'); }
  /** Somersaults on demand: f forward, b back, l and r over the side. Pressed again before the end, one more turn follows without a pause. */
  flip(kind) {
    if (this.a.rag || this.a.rec || this.car || this.inside || this.hp <= 0 || this.blow) return false; const T = this.trick; if (T?.man) { if (T.more.length < 3) T.more.push(kind); return true; } if (!['air', 'swing', 'wall'].includes(this.state)) return false;
    const v = this.v; if (this.state === 'swing') { if (this.rope.t < .12) return false; this.detach(true); } else if (this.state === 'wall') { v.addScaledVector(this.wall.n, 8); v.y = 9; this.state = 'air'; this.airT = 0; this.cool = .2; this.events.push('jump'); } const up = this.pos.y - this.floor - HALF, t = this.fallTime(up); if (t < .42) return false;
    if (!this.hop) { this.hop = true; v.y = Math.max(v.y, Math.min(v.y + 4.5, 7)); this.body.setLinvel(v, true); } this.soar = false; this.trick = { man: true, kind, a: 0, goal: Math.PI * 2, w: 4, more: [], n: 1 }; this.events.push('swish'); return true;
  }
  /** Seconds until the ground, if nothing changes. */
  fallTime(up) { const v = this.v.y; return (v + Math.sqrt(Math.max(0, v * v + 2 * GRAV * Math.max(0, up)))) / GRAV; }
  spin(dt) {
    const T = this.trick; if (!T?.man) return; const left = T.goal - T.a, tl = this.fallTime(this.pos.y - this.floor - HALF) - .06; let w = T.more.length ? 13 : Math.min(13, Math.sqrt(130 * Math.max(0, left)) + 1.4); if (tl < .5 && left / w > tl) w = Math.min(19, left / Math.max(.05, tl)); T.w += clamp(w - T.w, -110 * dt, 80 * dt); T.a += T.w * dt; if (T.a < T.goal - .015) return;
    if (T.quiet) { this.trick = null; return; } this.flips.push(T.kind); this.onFlip?.(this.flips); const h = Math.hypot(this.v.x, this.v.z); if (h > 2 && h < 40) { this.v.x *= 1 + 1 / h; this.v.z *= 1 + 1 / h; } if (!T.more.length) { this.trick = null; return; } const k = T.more.shift(); this.events.push('swish'); T.n++; if (k === T.kind) { T.a -= T.goal; } else { T.kind = k; T.a = 0; }
  }
  /** The flight is over: the thread, a wall or the street. What he has turned counts, unless he fell. */
  settle(ok) { this.hop = false; if (this.flips.length) { this.onFlips?.(this.flips, ok); this.flips = []; } }
  /** Out of the way: a low somersault to that side. While it lasts nothing can hit him. */
  dodge(wish, camF) {
    const up = this.pos.y - this.floor - HALF; if (this.a.rag || this.a.rec || this.car || this.hp <= 0 || this.slipT > -.16 || this.state !== 'ground' && !(this.state === 'air' && up < .5)) return false;
    const d = wish.lengthSq() > .01 ? V(wish.x, 0, wish.z).normalize() : camF.clone().negate(), fw = d.x * camF.x + d.z * camF.z, kind = fw > .75 ? 'f' : fw < -.6 ? 'b' : d.x * -camF.z + d.z * camF.x > 0 ? 'r' : 'l';
    this.blow = this.next = null; this.settle(true); this.state = 'air'; this.airT = 0; this.jumpT = .16; this.cool = .3; this.fresh = false; this.roll = this.land = 0; this.v.set(d.x * 11.5, 4.4, d.z * 11.5); this.body.setLinvel(this.v, true); this.slipT = .44; this.sharp = false;
    this.trick = { man: true, quiet: true, face: kind === 'f' ? d.clone() : camF.clone(), kind, a: 0, goal: Math.PI * 2, w: 15, more: [], n: 1 }; this.events.push('swish'); return true;
  }
  /** That one would have hit: for a moment his own blows are twice as strong. */
  saved() { if (this.sharp) return; this.sharp = true; this.fury = 1.9; this.onSharp?.(); }
  /** A punch or a kick right where he stands: no dash, at most one step towards the one in front. */
  hitWith(kind, tg, dir, n) {
    if (this.a.rag || this.a.rec || this.car || this.hp <= 0 || this.roll > 0 || this.state === 'dive' || this.state === 'zip') return false; const B = this.blow; if (B && B.t < B.dur * .72) { this.next = { kind, tg, dir }; return false; }
    if (this.state === 'swing') this.detach(false); let low = false; if (this.state === 'wall') { dir = this.wall.n.clone().negate(); tg = null; low = this.pos.y - this.floor - HALF < 1.6; this.state = 'air'; this.airT = 0; this.noWall = 1; this.v.copy(this.wall.n).multiplyScalar(.7); this.body.setLinvel(this.v, true); } const air = this.state === 'air' && !low, L = kind === 'kick' ? air ? AIRK : KICK : air ? AIRP : PUNCH; if (this.time - this.comboT > .55 || this.comboK !== L) this.combo = 0; const [clip, dur, at, reach, dmg] = L[(n ?? this.combo++) % L.length]; this.comboK = L; this.comboT = this.time + dur;
    dir = V(dir.x, 0, dir.z); if (dir.lengthSq() < .01) dir.copy(this.f); this.blow = { kind, clip, dur, at: at * dur, reach, dmg, t: 0, tg, dir: dir.normalize(), new: true, air }; this.next = null; this.trick = null; this.events.push('swish'); return true;
  }
  /** Pull yourself to an enemy on the thread and land with a kick. */
  lash(tg) {
    if (this.a.rag || this.a.rec || this.car || this.state === 'dive' || this.state === 'zip' || this.cool > .1) return false; this.detach(false); const d = V().copy(tg.pos).sub(this.pos); this.z = { tg, to: d.clone().add(this.pos), p: d.clone().add(this.pos), n: d.clone().normalize().negate(), t: 0, roof: false, tier: null }; this.state = 'zip'; if (tg.metal) { this.ghost = true; this.col.setEnabled(false); } this.trick = this.blow = null; this.thread.fire(this.pos, this.z.p, this.z.n); this.count.threads++; this.events.push('thread'); return true;
  }
  unhook() { if (this.state === 'zip') { this.thread.release(); this.state = 'air'; this.airT = 0; this.cool = .3; this.v.multiplyScalar(.4); this.body.setLinvel(this.v, true); } }
  damage(n, dir, why = 'hit') { if (this.slipT > 0 && why === 'hit' && this.hp > 0) { this.saved(); return; } if (this.hp <= 0 || this.a.rec && why !== 'fall') return; this.why = why; if (this.car) n *= .5; this.hp = Math.max(0, this.hp - n); this.calm = 0; this.events.push('hurt'); if (dir) this.v.addScaledVector(dir, 4); if (this.hp <= 0) { this.blow = this.next = null; this.tumble(); this.events.push('down'); } }

  step(dt, inp, camF) {
    this.time += dt; this.tick++; this.count.m += this.pos.distanceTo(this.prev); this.prev.copy(this.pos); const A = this.a; this.calm += dt; if (this.hp > 0 && this.hp < 100 && this.calm > 5) this.hp = Math.min(100, this.hp + this.regen * dt);
    if (this.state === 'rag') {
      A.ragStep(dt); this.pos.copy(A.ragPos); this.body.setTranslation(this.pos, true); this.body.setLinvel(V(), true); const lv = A.rag.P.hips.body.linvel(); this.v.set(lv.x, lv.y, lv.z); const wt = this.pos.y < 4 ? this.water(this.pos) : -99; if (this.pos.y < wt - .2) { if (!A.rag.wet) { A.rag.wet = true; this.events.push('splash'); } if (this.hp > 0 && A.rag.t > .8) { this.a.dropRag(); this.col.setEnabled(true); this.dip(); return; } for (const k in A.rag.P) { const b = A.rag.P[k].body, l = b.linvel(), y = b.translation().y, s = Math.exp(-2.6 * dt); b.setLinvel({ x: l.x * s, y: y < wt ? l.y * s + (GRAV * .9 + (wt - y) * 9) * dt : l.y, z: l.z * s }, true); } if (this.pos.y < -16) this.out(); }
      if (this.hp > 0 && (A.rag.still > .7 && A.rag.t > 1.4 || A.rag.t > 6)) { const g = this.ray(this.pos.clone().add(V(0, .4, 0)), V(0, -1, 0), 4, HITS), y = g ? g.p.y : this.pos.y - .2; this.pos.set(this.pos.x, y + HALF, this.pos.z); this.prev.copy(this.pos); this.body.setTranslation(this.pos, true); this.v.set(0, 0, 0); this.col.setEnabled(true); const yaw = A.standUp(y + HALF, true); this.f.set(Math.sin(yaw), 0, Math.cos(yaw)); this.q.setFromAxisAngle(UP, yaw); this.state = 'ground'; }
      return;
    }
    if (this.ghost && this.state !== 'zip') { this.ghost = false; if (!A.rag && !this.car && !this.steal && this.state !== 'dive') this.col.setEnabled(true); } if (this.steal) { this.steal.step(dt); return; } if (this.state === 'dive') { this.diveStep(dt); return; } if (this.state === 'drive') { this.driveStep(dt, inp); return; }
    const t = this.body.translation(), lv = this.body.linvel(); this.pos.set(t.x, t.y, t.z); this.v.set(lv.x, lv.y, lv.z); const v = this.v; this.acc.lerp(this.was.sub(v).divideScalar(-dt).clampLength(0, 95), damp(13, dt)); this.was.copy(v); this.cool -= dt; this.slipT -= dt; this.fury -= dt; this.roll -= dt; this.land -= dt; this.jumpT -= dt;
    if (this.tick % 5 === 0) { const h = this.ray(this.pos, V(0, -1, 0), 320, HITS); this.floor = h ? h.p.y : 0; if (this.floor < 0 && this.sea) this.floor = Math.max(this.floor, this.water(this.pos)); if (this.rope) { const a = this.ray(this.pos.clone().addScaledVector(this.rope.f, 9), V(0, -1, 0), 60); if (a && a.p.y > this.floor && a.p.y < this.pos.y - 3) this.floor = a.p.y; } }
    const right = V(-camF.z, 0, camF.x), wish = V().addScaledVector(camF, inp.y).addScaledVector(right, inp.x); wish.y = 0; const wl = Math.min(1, wish.length()); if (wl > .01) wish.normalize(); if (A.rec) { wish.set(0, 0, 0); inp = { ...inp, jump: false, hold: false }; }
    if (inp.press && this.state === 'air') this.fresh = true; if (!inp.hold) this.keepUp = false; else if (this.state !== 'ground' && this.state !== 'swim') this.keepUp = true;      // the key is still held after a landing: up again without a pause
    let ground = null; if (this.jumpT <= 0) for (const [x, z] of [[0, 0], [.25, 0], [-.25, 0], [0, .25], [0, -.25]]) { const h = this.ray(this.pos.clone().add(V(x, 0, z)), V(0, -1, 0), HALF + .16, HITS); if (h && h.n.y > .6) { ground = h; break; } }
    if (this.state === 'swim') { this.swim(dt, inp, wish, wl, ground); return; } if (this.pos.y < 3 && v.y < 3 && this.state !== 'wall' && this.sea && this.pos.y < this.water(this.pos) - (v.y < -9 ? .1 : .42) && !(ground && ground.p.y > this.water(this.pos) - 1.3)) { this.detach(false); if (this.state === 'zip') this.thread.release(); this.blow = this.next = null; this.events.push('splash'); this.dip(); return; }
    // whatever we stand on may be moving: a taxi, a flying car, a metro train
    this.base.set(0, 0, 0); this.ride = null; if (ground) { const b = ground.c.parent(), k = this.city.info.get(ground.c.handle); if (b && !b.isFixed()) { const l = b.linvel(); this.base.set(l.x, l.y, l.z); this.ride = k?.kind || 'thing'; this.rideCar = k?.car; } }
    const hs = V(v.x, 0, v.z), sp = hs.length(), slope = ground ? clamp(-(ground.n.x * (v.x - this.base.x) + ground.n.z * (v.z - this.base.z)) / ground.n.y, -9, 9) : 0;

    if (this.state === 'zip') {
      const z = this.z; if (z.tg) { z.to.copy(z.tg.pos); z.p.copy(z.to); this.thread.to.copy(z.to); this.thread.flash.visible = false; } const d = z.to.clone().sub(this.pos), L = d.length(); z.t += dt; d.normalize(); v.lerp(d.multiplyScalar(clamp(20 + z.t * 70, 20, 54)), damp(14, dt));
      if (z.tg && (z.tg.dead || z.tg.a?.rag)) { this.unhook(); return; } if (z.tg && L < (z.tg.r || .8) + 1.35) { const k = d.clone().normalize(); this.thread.release(); this.state = 'air'; this.airT = 0; this.cool = .3; this.blow = { kind: 'kick', clip: 'flykick', dur: .34, at: 9, t: .02, dir: V(k.x, 0, k.z).normalize(), new: false, air: true }; v.copy(k).multiplyScalar(-3.5).setY(6.5); const o = z.tg.out; if (o && this.pos.clone().sub(z.tg.pos).dot(o) < .8) { this.pos.copy(z.tg.pos).addScaledVector(o, (z.tg.r || 1) + .5); this.prev.copy(this.pos); this.body.setTranslation(this.pos, true); v.copy(o).multiplyScalar(3).setY(5.5); } this.body.setLinvel(v, true); z.tg.hit(1, k, this); this.events.push('hit'); this.shake = .16; return; }
      if (z.tier && L < 3.4 && this.rooms) { const P = this.rooms.pane(z.tier, z.p, z.n, 2.4, true); if (P) { this.dive(P, true); return; } z.tier = null; }
      z.gone = (z.gone ?? 0) + dt; if (z.gone > .3) { const m = z.was ? this.pos.distanceTo(z.was) : 9; (z.was ||= V()).copy(this.pos); z.gone = 0; z.jam = m < 1.1; }
      if (L < 1.6 || z.t > 3.6 || z.jam || (z.t > .3 && v.length() < 5)) { this.thread.release(); this.state = 'air'; this.airT = 0; this.cool = .3; if (z.jam && L > 1.6) { v.copy(z.n).setY(0).multiplyScalar(6.5); v.y = 10; } else if (z.roof) { v.multiplyScalar(.10); v.y = 2.5; } else { v.multiplyScalar(.15); v.y = 7; if (wl > .1) { const w = this.ray(this.pos, wish, 1.5); if (w && Math.abs(w.n.y) < .3 && this.kind(w) === 'building') { this.state = 'wall'; this.wall = { n: w.n }; this.wallT = 0; } } } }
      if (inp.jump) { this.thread.release(); this.state = 'air'; this.cool = .15; v.y += 7; }
    } else if (this.state === 'swing') {
      const s2 = this.swing(dt, inp, wish, wl), R = this.rope; const wall = wl > .1 && R.t > .15 ? this.ray(this.pos, wish, 1) : null; R.still = s2 < 1.6 && R.t > .6 ? R.still + dt : 0; const over = wl > .1 && R.grip >= 1 && R.vf > 0 && wish.dot(R.f) > .2 && (R.ang > .86 && v.y > 0 || R.ang > .34 && v.y < 1.8);
      if (wall && Math.abs(wall.n.y) < .3 && wish.dot(wall.n) < -.35 && this.kind(wall) === 'building') { this.detach(false); this.state = 'wall'; this.wall = { n: wall.n }; this.wallT = 0; v.y = Math.max(v.y, Math.min(s2, 14)); }
      else if (!inp.hold) this.detach(true); else if (R.still > .8 && wl > .1) { this.detach(false); v.addScaledVector(wish, 6); v.y += 8; }
      else if (over && (R.ang > 1.12 || this.tick % 4 === 0 && this.anchor(R.f))) this.detach(true); else if (ground && R.t > .2 && v.y < 2) { this.detach(false); this.state = 'ground'; }
    } else if (this.state === 'wall') {
      const W = this.wall, hw = this.ray(this.pos, W.n.clone().negate(), 1.3), h = hw || (this.ray(this.pos.clone().add(V(0, 2.3, 0)), W.n.clone().negate(), 1.4) ? { n: W.n.clone(), t: .55 } : null); this.wallT += dt;
      if (inp.jump) { this.state = 'air'; this.airT = 0; this.cool = .15; v.copy(W.n).multiplyScalar(9).add(V(0, 9, 0)); this.trick = { t: 0, d: .7, dir: -1 }; this.events.push('jump'); }
      else if (!h || h.n.y > .5) { this.state = 'air'; this.airT = 0; v.copy(W.n).multiplyScalar(-5.5).add(V(0, 6.5, 0)); }
      else if (wl < .1 || wish.dot(W.n) > .3) { this.state = 'air'; this.airT = 0; v.copy(W.n).multiplyScalar(3); }
      else { W.n.copy(h.n); const s = V().copy(UP).cross(W.n), k = wish.dot(s), tgt = V(0, inp.sprint ? 15 : 11, 0).addScaledVector(s, k * 9).addScaledVector(W.n, (.55 - h.t) * 9); v.lerp(tgt, damp(9, dt)); }
    } else if (ground && v.y < this.base.y + 3 + Math.max(0, slope * 1.3)) {
      if (this.trick?.man) { const r = this.trick.goal - this.trick.a; if (r > 1.2 && r < 5.3 && !this.trick.quiet) { this.trick = null; this.events.push('oops'); this.tumble(V(v.x * .7, 2.5, v.z * .7)); return; } }
      if (this.state === 'air' && this.airT > .15) { const f = -(this.fall - this.base.y); if (f > this.kill) { this.state = 'ground'; v.set(v.x * .7, 3, v.z * .7); this.shock = f; this.shake = .5; this.damage(999, null, 'fall'); return; } if (f > 11 || sp > 15 && f > 2) { this.events.push('land'); this.shock = f; const bad = f - this.kill * .72; if ((f > 15 || sp > 15) && wl > .1 && !this.inside) { this.roll = .66; this.rollV = clamp(sp, 7, 12); } else this.land = clamp(f * .018, .2, .8); if (bad > 0) { this.damage(bad / (this.kill * .28) * 60, null, 'fall'); if (this.hp <= 0) return; } } }
      this.footT = this.state === 'ground' ? (this.footT || 0) + dt : 0; if (this.state !== 'ground') this.settle(true); this.state = 'ground'; this.trick = null; this.airT = 0; this.pace = clamp((this.pace || 0) + (inp.sprint && wl > .1 ? dt / 1.1 : -dt * 3), 0, 1); const max = (inp.sprint ? 7 + 6 * this.pace : inp.walk ? 1.3 : this.brave ? 5.4 : 2.2) * (this.haste || 1) * (this.pos.y < 1 ? 1 - .5 * clamp(this.water(this.pos) - this.pos.y + HALF, 0, 1.1) : 1), tgt = wish.clone().multiplyScalar(max * wl * (this.land > .1 ? .45 : 1)), B = this.blow; if (this.roll > 0) tgt.copy(this.f).multiplyScalar(this.rollV * (.55 + this.roll * .7)); else if (B) { const g = B.tg && !B.tg.dead ? Math.hypot(B.tg.pos.x - this.pos.x, B.tg.pos.z - this.pos.z) - (B.tg.r || .5) - .95 : .15; tgt.multiplyScalar(.12).addScaledVector(B.dir, B.t < B.at ? clamp(g / Math.max(.06, B.at - B.t), -2, 6.5) : 0); } const rel = hs.clone().sub(V(this.base.x, 0, this.base.z)); rel.lerp(tgt, damp(wl > .1 ? 8 : 12, dt)); v.x = rel.x + this.base.x; v.z = rel.z + this.base.z; const sl = -(ground.n.x * rel.x + ground.n.z * rel.z) / ground.n.y; v.y = Math.abs(sl) > .05 ? this.base.y + clamp(sl, -9, 9) : Math.min(v.y, this.base.y) - 2 * dt; if (ground.t > HALF + .03 + .38 * (1 / ground.n.y - 1)) v.y -= 60 * dt; else if (this.ride) v.y = Math.min(this.base.y, 3);
      if (inp.jump || this.keepUp && wl > .1 && !B && !this.inside && this.land < .1 && this.footT > .1 && !(this.roll > .16)) { v.y = 9.4 + rel.length() * .17; this.state = 'air'; this.jumpT = .2; this.airT = 0; this.fresh = false; this.events.push('jump'); }
    } else {
      this.state = 'air'; this.airT += dt; this.fall = v.y; const dive = inp.sprint && v.y < 3 && !this.blow; v.y -= GRAV * (dive ? 1.6 : this.blow ? .55 : 1) * dt; if (this.blow?.tg && this.blow.t < this.blow.at) { const d = V().copy(this.blow.tg.pos).sub(this.pos), l = d.length(); if (l < 4.5 && l > 1.4) v.lerp(d.multiplyScalar(5 / l), damp(7, dt)); } if (!this.soar && v.dot(wish) < 13) v.addScaledVector(wish, 12 * wl * dt); if (wl > .1 && sp > 6) { const d = wrap(Math.atan2(wish.x, wish.z) - Math.atan2(v.x, v.z)); if (Math.abs(d) < 2) v.applyAxisAngle(UP, clamp(d, -.9 * dt, .9 * dt)); } const h2 = Math.hypot(v.x, v.z), cap = 36; if (h2 > cap) { v.x *= cap / h2; v.z *= cap / h2; } v.y = Math.max(v.y, dive ? -64 : -46); this.diving = dive;
      const up = this.pos.y - this.floor, when = this.fresh ? 99 : clamp(4 - (up - 22) * .28, -15, 4); if (this.state !== 'air') this.soar = false;
      const M = this.trick?.man; if (!inp.hold || this.inside || this.blow || dive || M || v.y > 2) this.soar = false; else if (this.lost > 1 && up > 2.5) this.soar = true; if (this.soar) this.glide(dt, camF, wish, wl);
      if (inp.hold && !this.inside && this.cool <= 0 && this.airT > .1 && v.y < when && !(M && up > 13 && v.y > -40)) { const f = this.heading(camF, wish, wl, sp), h = this.anchor(f); if (h) this.attach(h, f); else { this.cool = this.soar ? .25 : .1; this.lost = (this.lost || 0) + 1; if (!this.missed) this.events.push('miss'); this.missed = true; } } if (!inp.hold) this.lost = 0;
    }
    if (this.rooms && !this.inside && (this.state === 'air' || this.state === 'swing') && !A.rec) { const s1 = v.length(); if (s1 > 9) { const d = v.clone().divideScalar(s1), h = this.ray(this.pos, d, s1 * dt * 2.5 + 1.1), tag = h && this.city.info.get(h.c.handle); if (tag?.tier && -v.dot(h.n) > 9.5) { const P = this.rooms.pane(tag.tier, h.p, h.n, 1.5, true); if (P) { this.dive(P, true); return; } } } }
    if (this.inside && !A.rec && this.state !== 'dive' && (inp.jump || inp.press || wl > .1 && inp.sprint && sp > 8)) { const d = wl > .1 ? wish : V(camF.x, 0, camF.z).normalize(); let best = null, bd = 2.6; for (const P of this.inside.F.panes) { const k = -P.n.dot(d); if (k > -.55) continue; const l = Math.hypot(P.c.x - this.pos.x, P.c.z - this.pos.z); if (l < bd) { bd = l; best = P; } } if (best) { this.dive(best, false); return; } }
    if (this.state !== 'air' || !inp.hold) this.missed = false;
    if (this.inside) this.mark = null; else if (this.state === 'air' && this.tick % 6 === 0) { const f = this.heading(camF, wish, wl, sp); this.mark = this.airT > .2 ? this.anchor(f) : null; } else if (this.state !== 'air') this.mark = null;
    if (this.state === 'wall' || this.state === 'zip') this.settle(true); if (this.trick?.man) { if (this.state === 'air') this.spin(dt); else this.trick = null; } else if (this.trick && (this.trick.t += dt) > this.trick.d) this.trick = null;
    if (this.blow) { const B = this.blow; B.t += dt * (this.haste || 1); if (!B.done && B.t >= B.at) { B.done = true; this.onBlow?.(B); } if (B.t >= B.dur || this.state === 'swing' || this.state === 'wall') this.blow = null; } if (this.next && (!this.blow || this.blow.t >= this.blow.dur * .72)) { const n = this.next; this.next = null; this.blow = null; this.hitWith(n.kind, n.tg, n.dir); }
    // step onto a wall when running or flying into it
    if (this.noWall > 0) this.noWall -= dt; if ((this.state === 'air' || this.state === 'ground') && wl > .1 && !A.rec && !this.inside && !(this.noWall > 0)) { const h = this.ray(this.pos, wish, .85); if (h && Math.abs(h.n.y) < .3 && wish.dot(h.n) < -.6 && this.kind(h) === 'building' && !this.city.info.get(h.c.handle).brick?.free && (this.state === 'air' || sp > 3 || this.wantWall > .15)) { this.state = 'wall'; this.wall = { n: h.n }; this.wallT = 0; } else this.wantWall = h ? (this.wantWall || 0) + dt : 0; }
    this.edge(dt); if (this.pos.y < -16) { this.out(); return; }
    this.body.setLinvel(v, true);
  }
  heading(camF, wish, wl, sp) { const f = V(camF.x, 0, camF.z); if (wl > .1) f.add(wish); if (sp > 6) f.addScaledVector(V(this.v.x, 0, this.v.z).normalize(), .6); return f.lengthSq() > .01 ? f.normalize() : V(camF.x, 0, camF.z); }
  out() { const [x, z] = this.city.dry(this.pos.x, this.pos.z); this.place(V(x, .5, z)); }
  /** The world ends far out at sea: the wind turns us back. */
  edge(dt) { const p = this.pos, v = this.v; if (p.x < -4300) v.x += 60 * dt; if (p.x > 5150) v.x -= 60 * dt; if (p.z < -2150) v.z += 60 * dt; if (p.z > 5200) v.z -= 60 * dt; }

  // ---- in the water: float, crawl, jump out
  water(p) { const l = this.city.water?.(p.x, p.z); if (l !== null && l !== undefined) return l; return this.sea ? this.sea.height(p.x, p.z) : -3.2; }
  dip() { this.settle(true); this.state = 'swim'; this.lvl = undefined; this.trick = null; this.soar = false; this.airT = 0; this.wetT = 0; this.v.x *= .35; this.v.z *= .35; this.v.y = Math.max(this.v.y * .32, -11); this.body.setLinvel(this.v, true); }
  swim(dt, inp, wish, wl, ground) {
    const v = this.v, w = this.water(this.pos), dep = w - this.pos.y, go = wl > .1, deep = dep > 1.6; this.wetT += dt; this.fall = 0; if (ground && ground.p.y > w - 1.05 && this.wetT > .3) { this.state = 'ground'; this.body.setLinvel(v, true); return; }
    const top = inp.sprint ? 7 : 4, k = go ? wish.clone().multiplyScalar(top * wl) : V(); v.x += (k.x - v.x) * damp(2.4, dt); v.z += (k.z - v.z) * damp(2.4, dt); const sp = Math.hypot(v.x, v.z), want = clamp(.66 - sp * .16, .20, .66), lift = this.lvl === undefined ? 0 : clamp((w - this.lvl) / dt, -4, 4); this.lvl = w; if (dep < -.35) v.y -= GRAV * dt; else v.y += (lift + clamp((dep - want) * 6, -3, 4.2) - v.y) * damp(deep ? 1.9 : 10, dt);
    this.crawl = sp; this.edge(dt); const h = go ? this.ray(this.pos.clone().add(V(0, .1, 0)), wish, .95) : null;
    if (inp.jump && dep < 1.2 || h && Math.abs(h.n.y) < .5 && dep < 1.2 && this.wetT > .4) { this.state = 'air'; this.airT = 0; this.cool = .25; this.fresh = inp.jump; this.jumpT = .2; v.y = h ? 17.5 : 11.5; v.addScaledVector(wish, h ? 1.5 : 4 * wl); this.trick = h ? null : { t: 0, d: .7, dir: 1 }; this.events.push('jump', 'splash'); }
    this.body.setLinvel(v, true);
  }

  // ---- through a window, in or out; the pane bursts on the way
  dive(P, inward) {
    if (this.rope) this.detach(false); if (this.state === 'zip') this.thread.release(); const sp = Math.max(9, this.v.length()), c = P.c.clone(), floor = this.rooms.top(P.t, P.k); c.y = clamp(this.pos.y, P.y0 + .75, Math.max(P.y0 + .8, P.y1 - .6)); const e = P.n.clone().multiplyScalar(inward ? -1.9 : 1.7).add(c); if (inward) e.y = floor + HALF + .06;
    const a = this.pos.clone(), l1 = a.distanceTo(c), l2 = c.distanceTo(e), k = clamp(sp, 10, 26); this.D = { a, c, e, P, inward, t: 0, d1: l1 / k, d2: Math.max(.13, l2 / k), n: P.n.clone().multiplyScalar(inward ? -1 : 1), sp, hit: false }; this.state = 'dive'; this.trick = null; this.blow = null; this.col.setEnabled(false); this.wantWall = 0;
  }
  diveStep(dt) {
    const D = this.D; D.t += dt; this.fall = 0; const p = D.t < D.d1 ? D.a.clone().lerp(D.c, D.t / D.d1) : D.c.clone().lerp(D.e, Math.min(1, (D.t - D.d1) / D.d2)); this.v.copy(p).sub(this.pos).divideScalar(dt); this.pos.copy(p); this.body.setTranslation(p, true); this.body.setLinvel(V(), true);
    if (!D.hit && D.t >= D.d1 - .02) { D.hit = true; this.rooms.smash(D.P, D.n); this.shake = .22; }
    if (D.t >= D.d1 + D.d2) { this.col.setEnabled(true); this.prev.copy(this.pos); this.airT = 0; this.cool = .12; if (D.inward) { this.state = 'ground'; this.v.copy(D.n).multiplyScalar(Math.min(6.5, D.sp * .3)); this.land = .22; this.events.push('land'); } else { this.state = 'air'; this.v.copy(D.n).multiplyScalar(Math.max(10, Math.min(D.sp, 14))); this.v.y = 6.5; this.trick = { t: 0, d: .75, dir: 1 }; this.fresh = false; this.events.push('jump'); } this.f.copy(D.n); this.body.setLinvel(this.v, true); this.D = null; }
  }
  // ---- cars
  enterCar(c) {
    if (this.a.rag || this.a.rec || this.car || !c || c.boomed) return false; this.detach(false); if (this.state === 'zip') this.thread.release(); this.city.traffic.take(c); this.car = c; this.K = { yaw: c.r, st: 0, s: 0, th: 0 }; this.state = 'drive'; this.trick = null; this.col.setEnabled(false); this.a.root.visible = false; this.events.push('door'); return true;
  }
  leaveCar(quiet) {
    const c = this.car; if (!c) return; const yaw = c.r, q = new THREE.Quaternion().setFromAxisAngle(UP, yaw), t = c.body.translation(), l = c.body.linvel(); this.car = null; this.city.traffic.free(c); this.a.root.visible = true; this.col.setEnabled(true); if (quiet) return;
    const W2 = c.M.W / 2 + .75, side = V(W2, .35, 0).applyQuaternion(q), up = V(0, c.M.H + .4, 0), o = V(t.x, t.y + .4, t.z), w = this.ray(o, side.clone().normalize(), W2 + .4); const p = o.clone().add(w ? up : side); if (Math.hypot(l.x, l.z) > 14 || c.up < .5) p.copy(o).add(up); this.pos.copy(p); this.prev.copy(p); this.body.setTranslation(p, true); this.v.set(l.x * .8, 3.5, l.z * .8); this.body.setLinvel(this.v, true); this.state = 'air'; this.airT = 0; this.cool = .2; this.f.set(Math.sin(yaw), 0, Math.cos(yaw)); this.events.push('door');
  }
  driveStep(dt, inp) {
    const c = this.car, K = this.K, C = c.ctl, t = c.body.translation(), l = c.body.linvel(), v = c.v0 || 0, ok = c.hp > 0 && !c.boomed; C.th = C.br = 0; C.boost = !!inp.sprint; C.hb = inp.hold ? 1 : 0; if (inp.y > 0) { if (v < -1.5) C.br = 1; else C.th = ok ? 1 : 0; } else if (inp.y < 0) { if (v > 1.5) C.br = 1; else C.th = ok ? -.75 : 0; } else C.br = Math.abs(v) < .8 ? .5 : .05;
    C.st += (inp.x - C.st) * damp(inp.x ? 6 : 10, dt); K.yaw = c.r; K.s = v; K.st = C.st; K.th = C.th; this.v.set(l.x, l.y, l.z); this.pos.set(t.x, t.y + .55, t.z); this.prev.copy(this.pos); this.f.set(Math.sin(c.r), 0, Math.cos(c.r)); this.skid = c.slide || 0; this.body.setTranslation(this.pos, true); this.body.setLinvel(V(), true); this.calm = Math.max(this.calm, 0);
    if (t.y < -2.4 && t.y < this.water(t) + .3) { this.leaveCar(true); c.wild = 3; this.events.push('splash'); this.col.setEnabled(true); this.pos.y = this.water(t); this.body.setTranslation(this.pos, true); this.dip(); }
  }

  // ---- visuals
  render(dt, alpha, cam) {
    if (this.state === 'drive') { this.a.root.position.copy(this.pos); this.pull.update(dt, this.pos, 1, cam); return; }
    const A = this.a, v = this.v, rel = V(v.x - this.base.x, 0, v.z - this.base.z), hs = this.state === 'ground' ? rel.length() : Math.hypot(v.x, v.z), hand = this.rope?.hand || this.lastHand || 'R'; this.lastHand = hand;
    if (this.state !== 'rag') {
      const p = this.prev.clone().lerp(this.pos, alpha); A.root.position.copy(p); A.root.quaternion.identity(); let f = this.f.clone(), up = UP.clone(), k = 11; const flat = V(v.x, 0, v.z);
      if (!A.rec) {
        const m = hand === 'L' ? '_m' : '';
        const B = this.blow; if (this.steal) { f = this.steal.f.clone(); k = 15; A.play(this.steal.clip, .1, this.steal.rate || 1); } else if (B) { f = B.dir.clone(); k = 22; if (B.new) { B.new = false; A.cur = A.cur === B.clip ? null : A.cur; A.play(B.clip, .05, B.clip === 'flykick' ? 1 : A.act[B.clip].getClip().duration / B.dur); } else if (A.cur !== B.clip) A.play(B.clip, .08); }
        else if (this.state === 'ground') { if (hs > .4) f = rel.normalize(); if (this.roll > 0) { if (A.cur !== 'roll') A.play('roll', .06, A.act.roll.getClip().duration / .66); } else if (this.land > 0) A.play('landing', .07); else if (hs < .35 && this.brave) A.play('stance', .2); else if (hs < .35) A.play(this.ride && this.base.lengthSq() > 9 ? 'guard' : 'idle', .28); else if (hs < (A.cur === 'stride' ? 3.4 : 2.9)) A.play('stride', .24, clamp(hs / GAIT.stride, .55, 1.7)); else A.play('dash', .2, clamp(hs / GAIT.dash, .7, 1.9)); if (hs > 3) up.addScaledVector(V(f.z, 0, -f.x), clamp(this.f.clone().cross(f).y * 1.6, -.25, .25)); }
        else if (this.state === 'swim') { const s = Math.hypot(v.x, v.z); if (s > .9) f = V(v.x, 0, v.z).normalize(); k = 6; if (s > 1.3) A.play('swim', .35, clamp(s / 3.4, .7, 1.9)); else A.play('tread', .4); }
        else if (this.state === 'swing') { const R = this.rope; f = R.f.clone(); up = R.at.clone().sub(p).normalize().lerp(UP, .15).normalize(); k = R.taut ? 10 : 5; A.play((R.t < .15 ? 'shoot' : R.ph < -.30 ? 'swing_b' : R.ph > .32 ? 'swing_f' : 'swing') + m, R.t < .15 ? .06 : .30); }
        else if (this.state === 'zip') { const d = this.z.p.clone().sub(p).normalize(); f = V(d.x, 0, d.z).normalize(); const e = Math.asin(clamp(d.y, -1, 1)) - .46; up = UP.clone().multiplyScalar(Math.cos(e)).addScaledVector(f, -Math.sin(e)); k = 13; if (this.z.tg && this.z.p.distanceTo(p) < 7) { up = UP.clone().addScaledVector(f, .1).normalize(); A.play('flykick', .1); } else A.play('zip', .12); }
        else if (this.state === 'dive') { f = this.D ? this.D.n.clone() : f; const T = this.D ? clamp((this.D.t - this.D.d1) / this.D.d2, 0, 1) : 1; up = UP.clone().multiplyScalar(.45 + T * .55).addScaledVector(f, .9 * (1 - T)).normalize(); k = 18; A.play(this.D?.inward && T > .5 ? 'landing' : 'zip', .1); }
        else if (this.state === 'wall') { up = this.wall.n.clone(); f = v.clone().addScaledVector(up, -v.dot(up)); if (f.lengthSq() < .5) f.set(0, 1, 0); f.normalize(); k = 13; A.play('run', .14, clamp(v.length() / 5, .7, 2)); }
        else {
          if (hs > 1.5) f = flat.normalize(); if (this.trick?.face) { f = this.trick.face.clone(); k = 30; } const K = this.trick, T = !K ? 1 : K.man ? Math.min(K.a, K.more.length ? 9 : K.goal - K.a) > .5 || K.n > 1 && K.a < 1 ? .5 : 1 : K.t / K.d;
          if (this.soar) { const d = v.clone().normalize(), l = V(d.z, 0, -d.x).normalize(); f = d; up = l.clone().cross(d).negate(); if (up.y < 0) up.negate(); up.applyAxisAngle(d, this.bank || 0); A.play('glide', .22); k = 9; } else if (this.diving && v.y < -8) { const d = v.clone().normalize(); f = d; up = UP.clone().addScaledVector(d, -d.y); if (up.lengthSq() < .02) up.copy(this.f).negate(); up.normalize(); A.play('glide', .3); k = 6; }
          else if (T > .08 && T < .8) { A.play(K.man && K.kind !== 'f' ? K.kind === 'b' ? 'flip' : 'leap' : 'flip', .1); if (K.man && !K.quiet) k = 5; } else if (v.y > 1.5) { A.play('leap', .28); up.addScaledVector(f, -.12).normalize(); } else if (v.y < -17 && this.airT > .7) { A.play('fall', .35, clamp(-v.y / 24, .8, 1.7)); up.addScaledVector(f, clamp(hs * .01, 0, .3)).normalize(); k = 5; } else { A.play(this.airT > .5 || v.y < -6 ? 'release' : 'leap', .34); up.addScaledVector(f, clamp(hs * .012, 0, .35)).normalize(); }
        }
        if (f.y === 0 || this.state === 'ground') this.f.lerp(V(f.x, 0, f.z), damp(10, dt)).normalize();
        const z = (this.state === 'ground' ? this.f.clone() : f.clone()); z.addScaledVector(up, -z.dot(up)); if (z.lengthSq() < 1e-3) z.copy(this.f); z.normalize(); up.normalize(); const x = up.clone().cross(z).normalize(); z.copy(x).cross(up); this.q.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z)), damp(k, dt)); A.pivot.quaternion.copy(this.q);
        const K = this.trick; if (K?.man) { A.pivot.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(K.kind === 'f' || K.kind === 'b' ? V(1) : V(0, 0, 1), (K.kind === 'b' || K.kind === 'l' ? -1 : 1) * K.a)); if (K.n % 3 === 0) A.pivot.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, ease(K.a / K.goal) * Math.PI * 2)); } else if (K) A.pivot.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(1), K.dir * ease(K.t / K.d) * Math.PI * 2));
      }
    }
    A.animate(this.haste > 1 && (this.state === 'ground' || this.blow) ? dt * this.haste : dt); const on = this.rope || (this.state === 'zip' && this.z); this.armW += ((this.rope ? 1 : 0) - this.armW) * damp(this.rope ? 16 : 8, dt);
    if (!A.rag && !A.rec && this.state !== 'ground' && this.state !== 'wall' && !this.blow && this.state !== 'dive' && this.state !== 'drive') this.sway(dt, hand); else this.leg.e.lerp(V(0, -1, 0), damp(6, dt)).normalize();
    if (this.trick?.man && !A.rag) this.shape(this.trick);
    if (this.rope && !A.rag) A.reach(hand, this.rope.at, this.armW * .96); this.scarf.update(dt, v); this.wing = (this.wing || 0) + ((this.soar && this.state === 'air' && !A.rag ? 1 : 0) - (this.wing || 0)) * damp(this.soar ? 12 : 16, dt); this.wings.update(dt, this.wing);
    const grip = s => A.bones['hand' + s].getWorldPosition(V()).lerp(A.bones['middle1' + s].getWorldPosition(V()), .7); this.thread.update(dt, grip(on && !this.rope ? 'R' : hand), this.rope ? Math.min(1, this.rope.taut * .45 + this.rope.load * .6) : 1, cam, this.rope?.pins); this.pull.update(dt, grip('L'), 1, cam);
  }
  /** How the body looks inside a somersault: tucked in, stretched out, or spread like a star. */
  shape(K) {
    const A = this.a, k = ease(clamp(Math.min(K.a, K.more.length ? 9 : K.goal - K.a) / 1.1, 0, 1)), q = A.pivot.quaternion, left = V(1).applyQuaternion(q), fw = V(0, 0, 1).applyQuaternion(q); if (k < .01) return;
    if (K.kind === 'b') { A.turn('thighL', left, k * .75); A.turn('thighR', left, k * .55); A.turn('shinL', left, -k * .7); A.turn('shinR', left, -k * .55); A.turn('chest', left, -k * .35); A.turn('upper_armL', fw, k * .5); A.turn('upper_armR', fw, -k * .5); }
    else if (K.kind !== 'f') { A.turn('thighL', fw, k * .75); A.turn('thighR', fw, -k * .75); A.turn('upper_armL', fw, k * .8); A.turn('upper_armR', fw, -k * .8); }
  }
  // ---- the body hangs, lags and swings by itself: the legs are a second pendulum under the first one
  sway(dt, hand) {
    if (this.trick) return; dt = Math.min(dt, .04); const A = this.a, L = this.leg, t = this.time, up = V(0, 1).applyQuaternion(this.q), left = V(1).applyQuaternion(this.q), fw = V(0, 0, 1).applyQuaternion(this.q), s = clamp(this.v.length() / 30, .2, 1), n = (a, b = 0) => Math.sin(t * a + b) * s;
    const g = V(0, -22, 0).sub(this.acc).addScaledVector(this.v, -.42), m = g.length(), k = clamp(m, 10, 70) * 1.5; g.divideScalar(m || 1); L.w.addScaledVector(g.sub(L.e), k * dt).multiplyScalar(Math.exp(-4.4 * dt)); L.e.addScaledVector(L.w, dt).normalize();
    const down = up.clone().negate(), ax = down.clone().cross(L.e), sn = ax.length(), a = clamp(Math.atan2(sn, down.dot(L.e)), 0, .95), back = -L.e.dot(fw); if (sn > .001) { ax.divideScalar(sn); A.turn('spine', ax, -a * .20); A.turn('thighL', ax, a * .80); A.turn('thighR', ax, a * .62); A.turn('upper_arm' + (hand === 'R' ? 'L' : 'R'), ax, a * .35); }
    A.turn('shinL', left, clamp(back * .7, -.12, .7) + n(3.4, 2) * .07); A.turn('shinR', left, clamp(back * .9, -.10, .8) + n(3, .5) * .07); A.turn('forearm' + (hand === 'R' ? 'L' : 'R'), left, n(4.1) * .09);
  }
}
