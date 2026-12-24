// People of the island: they walk their block, stop to talk or look at the phone, sit at home and at work, get scared, fall over and get up again.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups, BW, BD } from './city.js';
import { Actor } from './actor.js';
import { dress, LOOK } from './people.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (k, dt) => 1 - Math.exp(-k * dt), r = Math.random, pick = a => a[(r() * a.length) | 0], turn = a => Math.atan2(Math.sin(a), Math.cos(a)), sphere = new THREE.Sphere(V(), 1.6);

// ---- who lives here: step speed and the colours their clothes come in
const S = ['#ffffff', '#e2e9ff', '#ffe9d3', '#dcefe2', '#cfcbd4'], C = ['#e4ded2', '#b03a30', '#2f638c', '#3f7552', '#d09c3c', '#434c5c', '#ad5c90', '#7f98ae', '#8a5540', '#93b5aa', '#e58d70', '#f2ead8'], J = ['#ffffff', '#c3cee0', '#9aa6bb', '#e0d2ba', '#7d8390'], B = ['#4a4f5a', '#7a6a55', '#39434f', '#8c8577', '#5a4538'];
export const FOLK = {
  boris: { v: 1.4, top: S }, nina: { v: 1.3, top: S }, timur: { v: 1.3, top: C, bot: J }, katya: { v: 2.9, run: 1, top: ['#ffffff', '#ffb3a3', '#b9f0b0', '#ffd88a', '#d6b3ff'], bot: J }, rosa: { v: 1.05, top: C }, oleg: { v: 1.2, top: S }, grandpa: { v: .75, top: ['#ffffff', '#d9c6a2', '#b3c4d4', '#c9a08e'], bot: B }, grandma: { v: .7, top: ['#ffffff', '#cfe0ff', '#d8ffd8', '#ffe0a8'], bot: B },
  dwayne: { v: 1.35, top: C, bot: J }, pavel: { v: 1.25, top: S, bot: J }, mei: { v: 1.2, top: C, bot: J }, marcus: { v: 1.3, top: C, bot: J }, tourist: { v: 1, top: C, bot: B }, paolo: { v: 1.1, top: C, bot: B }, kevin: { v: 1.25, top: C, bot: J }, lena: { v: 1.2, top: S, bot: J }, priya: { v: 1.25, top: S, bot: S }, yusuf: { v: 1.3, top: S },
};
export const IDS = Object.keys(FOLK), LAW = ['cop', 'copf', 'inmate', 'inmate2'];
/** A copy of a person in clothes of another colour. */
export function someone(W, id, tint) {
  const g = W.gltf[id], a = new Actor(g, W.scene), f = FOLK[id] || {}, c = h => new THREE.Color(h || '#ffffff'), t = tint || { top: f.top && pick(f.top), bot: f.bot && pick(f.bot), tone: pick(['#ffffff', '#fff4ec', '#f3e6dc', '#fffaf6']) };
  dress(a.model, g.person.T, { top: c(t.top), bot: c(t.bot), tone: c(t.tone), hair: c(t.hair) }); a.detail(1); return a;
}
/** Near or far model, and what the face shows. */
export function face(A, d, dt, want) { const l = d > LOOK.near * (A.lod ? 1 : 1.2) ? 1 : 0; if (l !== A.lod) A.detail(l); if (l) return; for (const k in want) { const v = A.mood[k], w = want[k]; if (Math.abs(w - v) > .01) A.feel(k, v + (w - v) * damp(k === 'talk' ? 22 : 7, dt)); } }
// a phone for the right hand: put where the palm is when the phone move is played
const TEL = (() => { let g; return () => { if (g) return g; g = new THREE.Group(); const a = new THREE.Mesh(new THREE.BoxGeometry(.073, .152, .009), new THREE.MeshStandardMaterial({ color: '#15171a', roughness: .3, metalness: .4 })), b = new THREE.Mesh(new THREE.PlaneGeometry(.066, .143), new THREE.MeshStandardMaterial({ color: '#0b1016', roughness: .15, emissive: '#7fb4e6', emissiveIntensity: .55 })); a.castShadow = true; b.position.z = .0051; g.add(a, b); return g; }; })();
function phone(A) {
  const B = A.bones; if (!A.act.phone || !B.handR || !B.middle1R) return null; A.root.position.set(0, 0, 0); A.root.rotation.set(0, 0, 0); A.play('phone', 0); A.mixer.update(.6); A.root.updateMatrixWorld(true); const w = b => b.getWorldPosition(V()), h = w(B.handR), m = w(B.middle1R), th = w(B.thumb2R || B.thumb1R), e = w(B.head).add(V(0, .09, 0).applyQuaternion(A.root.quaternion)), c = h.clone().lerp(m, .75), n = e.clone().sub(c).normalize(), up = V(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = V().crossVectors(up, n);
  c.lerp(th, .30).addScaledVector(up, .045).addScaledVector(n, .012); const g = TEL().clone(); g.applyMatrix4(new THREE.Matrix4().copy(B.handR.matrixWorld).invert().multiply(new THREE.Matrix4().makeBasis(x, up, n).setPosition(c))); B.handR.add(g); g.visible = false; A.mixer.stopAllAction(); A.cur = null; return g;
}
export const mouth = t => clamp(.25 + .45 * Math.sin(t * 11) + .4 * Math.sin(t * 17.3 + 1), 0, 1) * (Math.sin(t * 1.9) > -.55 ? 1 : 0);

export class Citizen {
  constructor(W, id, block, i) {
    this.W = W; this.id = id; const f = this.f = FOLK[id] || { v: 1.3 }, world = this.w = W.world; this.a = someone(W, id); this.a.model.scale.setScalar(.97 + r() * .06); this.b = block; this.dir = r() < .5 ? 1 : -1; this.s = r() * 280; this.lane = 2.3 + r() * 1.7; this.base = f.v * (.92 + r() * .16); this.still = !f.run && r() < .16; this.act = null; this.mood = 0; this.wave = 0; this.wait = r() * 9; this.flee = 0; this.v = V(); this.r = .5; this.hits = 0; this.seat = null; this.mate = null; this.t = r() * 50;
    const p = this.path(this.s); this.yaw = r() * 6; this.pos = p; this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, 1.1, p.z).lockRotations().setLinearDamping(.2)); this.col = world.createCollider(RAPIER.ColliderDesc.capsule(.55, .30).setFriction(0).setDensity(130).setCollisionGroups(groups(G.NPC, 0xffff & ~G.RAG)), this.body); this.tel = phone(this.a); this.a.play('idle', 0); this.a.mixer.update(r() * 4); this.phase = i % 3; this.acc = 0;
  }
  /** A place on the way round the block that is neither under the hero's nose nor out of sight. */
  spot() { const b = this.b, H = this.W.hero, L = 2 * ((b.w || BW) + (b.l || BD)) - 16; let s = r() * L; if (b.w > 200 && H && !b.ring) for (let k = 0; k < 14; k++) { const p = this.path(s), d = Math.hypot(p.x - H.pos.x, p.z - H.pos.z); if (d > 22 && d < 135) break; s = r() * L; } return s; }
  path(s) { if (this.b.ring) { const R = this.b.ring + this.lane, a = s / R, X = this.b.x + Math.sin(a) * R, Z = this.b.z + Math.cos(a) * R; return V(X, 1.05 + this.W.city.level(X, Z), Z); } const ln = this.b.w && this.b.w < 200 ? 1.15 + (this.lane - 2.3) * .6 : this.lane, w = (this.b.w || BW) - ln * 2, d = (this.b.l || BD) - ln * 2, L = 2 * (w + d); s = ((s % L) + L) % L; const x = -w / 2, z = -d / 2; let p; if (s < w) p = [x + s, z]; else if (s < w + d) p = [x + w, z + s - w]; else if (s < 2 * w + d) p = [x + w - (s - w - d), z + d]; else p = [x, z + d - (s - 2 * w - d)]; const X = this.b.x + p[0], Z = this.b.z + p[1]; return V(X, 1.05 + this.W.city.level(X, Z), Z); }
  put(p, yaw) { if (this.away) { this.away = false; this.nap = 0; this.body.setEnabled(true); } if (this.a.rag) { this.a.dropRag(); this.a.cur = null; this.a.mixer.stopAllAction(); this.a.play('idle', 0); } this.a.rec = null; this.part(); this.pos.copy(p); this.col.setEnabled(true); this.body.setGravityScale(1, true); this.body.setTranslation(p, true); this.body.setLinvel(V(), true); this.v.set(0, 0, 0); if (yaw !== undefined) this.yaw = yaw; this.flee = 0; }
  /** Go into a room: stand there or take a seat. */
  room(p, F, seat) { this.put(p.clone().add(V(0, seat ? .85 : .9, 0)), seat ? seat.a : r() * 6); this.inside = F; this.still = true; this.act = pick(['phone', null, null]); this.seat = seat || null; if (seat) { this.col.setEnabled(false); this.body.setGravityScale(0, true); } }
  rise() { this.seat = null; this.act = null; this.col.setEnabled(true); this.body.setGravityScale(1, true); }
  move(block) { this.inside = null; this.seat = null; this.act = null; this.b = block; this.s = this.spot(); this.put(this.path(this.s)); }
  part() { const m = this.mate; this.mate = null; this.act = null; if (m?.mate === this) { m.mate = null; m.act = null; m.still = false; } }
  place() { this.a.root.position.set(this.pos.x, this.pos.y - .85, this.pos.z); this.a.root.rotation.set(0, this.yaw, 0); }
  knock(vel) { if (this.a.rag) return; if (!this.a.rec) this.place(); this.part(); if (this.seat) this.rise(); this.a.ragdoll(this.w, vel, 6); this.col.setEnabled(false); this.wave = 0; this.hits++; this.W.onKnock?.(this); }
  hit(n, dir) { dir = V(dir.x, 0, dir.z).normalize(); if (n < .85 && !(this.sore > 0) && !this.a.rec) { this.sore = 2.2; this.daze = .95; this.part(); if (this.seat) this.rise(); this.a.jolt(dir, 1); this.push = dir.clone().multiplyScalar(2.6); this.mood = 3; this.flee = this.law ? this.flee : 5; this.wave = 0; this.W.onKnock?.(this); return; } this.sore = 0; this.knock(dir.multiplyScalar(4 + n * 6).add(V(0, 2.2 + n * 2.6, 0))); }
  /** Lie, then get up; true while that lasts. */
  down(dt) {
    const A = this.a; if (!A.rag) return false; A.ragStep(dt); this.pos.copy(A.ragPos); this.body.setTranslation(this.pos, true); this.body.setLinvel(V(), true);
    if (A.rag.still > .9 && A.rag.t > 2 || A.rag.t > 7) { const h = this.w.castRay(new RAPIER.Ray(this.pos.clone().add(V(0, .4, 0)), V(0, -1, 0)), 5, true, undefined, groups(0xffff, G.WORLD)), y = h ? this.pos.y + .4 - h.timeOfImpact : .18; this.yaw = A.standUp(y, false); this.pos.y = y + .86; this.body.setTranslation(this.pos, true); this.body.setGravityScale(1, true); this.col.setEnabled(true); this.mood = 3; this.flee = 6; } return true;
  }
  chat(near) { // stop next to somebody and talk
    let b = null, bd = 9; for (const o of near) if (o !== this && !o.mate && !o.inside && !o.f.run && !o.law && !o.a.rag && !o.a.rec && o.flee < 0 && o.wave < 0) { const d = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z); if (d < bd && Math.abs(o.pos.y - this.pos.y) < .5) { bd = d; b = o; } } if (!b) return false; this.mate = b; b.mate = this; this.still = b.still = true; this.act = b.act = 'talk'; this.wait = b.wait = 14 + r() * 16; return true;
  }
  step(dt, hero, near) {
    const A = this.a, W = this.W; this.t += dt; if (this.sore > 0) this.sore -= dt; if (this.down(dt)) return; if (this.push) { this.v.copy(this.push); this.push = null; }
    const t = this.body.translation(), lv = this.body.linvel(); this.pos.set(t.x, t.y, t.z); let sp = 0; this.mood -= dt; this.wave -= dt; this.wait -= dt; this.flee -= dt; const hd = hero.pos.distanceTo(this.pos);
    if (this.inside) {
      if (this.inside.dead) { this.move(W.city.nearBlock(hero.pos.x, hero.pos.z, 60, 170)); return; } if (this.seat) { this.body.setLinvel(V(), true); if (this.seat.it?.p.distanceToSquared(this.seat.p) > .06) this.rise(); return; }
      this.v.lerp(V(), damp(8, dt)); this.body.setLinvel({ x: this.v.x, y: lv.y, z: this.v.z }, true); if (hd < 14 && (this.act !== 'phone' || hd < 4)) this.yaw += turn(Math.atan2(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z) - this.yaw) * damp(5, dt); return;
    }
    if (this.nap > 0) { this.nap -= dt; return; }
    if (hd > 165 && hero.pos.y < 120 || hd > 260 || this.pos.y < -3) { const b = W.city.nearBlock(hero.pos.x, hero.pos.z, 30, 150), far = Math.hypot(Math.max(0, Math.abs(b.x - hero.pos.x) - (b.w || BW) / 2), Math.max(0, Math.abs(b.z - hero.pos.z) - (b.l || BD) / 2)) > 240; if (far) { this.nap = .8 + r() * .8; if (!this.away) { this.away = true; this.part(); this.body.setEnabled(false); this.a.root.visible = false; } return; } if (this.away) { this.away = false; this.body.setEnabled(true); } this.move(W.city.nearBlock(hero.pos.x + clamp(hero.v.x * 2, -50, 50), hero.pos.z + clamp(hero.v.z * 2, -50, 50), 30, 120)); return; }
    if (this.mate && (this.flee > 0 || this.mate.a.rag || this.mate.flee > 0 || this.wait < 0)) this.part(); if (hd < 11 && hero.state === 'ground' && hero.v.length() < 8 && this.wave < -14 && this.mood < 0 && this.flee < 0 && !W.heat && !this.mate && this.act !== 'phone' && this.phase) this.wave = 2.6;
    if (this.daze > 0) { this.daze -= dt; this.v.lerp(V(), damp(4.5, dt)); this.act = null; }
    else if (this.flee > 0 && !A.rec) { const d = this.pos.clone().sub(hero.pos).setY(0); if (d.lengthSq() < .01) d.set(1, 0, 0); d.normalize(); if (r() < .02) this.veer = (r() - .5) * 1.2; d.applyAxisAngle(V(0, 1, 0), this.veer || 0); this.v.lerp(d.multiplyScalar(3.9), damp(5, dt)); this.act = null; }
    else {
      if (!A.rec && this.mood < 0 && this.wave < 0 && !this.still) sp = this.base; if (this.wait < 0) { this.wait = 9 + r() * 15; this.act = null; if (!this.f.run) { const k = r(); this.still = k < .3; if (k < .13 && hd < 90) this.chat(near); else if (k < .24) this.act = 'phone'; } }
      const m = this.mate, far = m && Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z); if (m && far > 1.25) { this.v.lerp(m.pos.clone().sub(this.pos).setY(0).normalize().multiplyScalar(1.15), damp(5, dt)); }
      else if (sp) { const d = this.path(this.s).sub(this.pos); d.y = 0; if (d.length() < 1.6) this.s += this.dir * 1.2; else if (d.length() > 14) this.s = this.nearest(); d.normalize(); for (const o of near) if (o !== this) { const x = this.pos.x - o.pos.x, z = this.pos.z - o.pos.z, l = Math.hypot(x, z); if (l < 1.3 && l > .01) { d.x += x * (1.3 - l) / l * 1.1; d.z += z * (1.3 - l) / l * 1.1; } } if (hd < 2.6) d.addScaledVector(this.pos.clone().sub(hero.pos).setY(0).normalize(), .9); d.normalize(); this.v.lerp(d.multiplyScalar(sp), damp(5, dt)); } else this.v.lerp(V(), damp(7, dt));
    }
    this.body.setLinvel({ x: this.v.x, y: lv.y, z: this.v.z }, true); const want = this.v.length() > .3 ? Math.atan2(this.v.x, this.v.z) : this.mate ? Math.atan2(this.mate.pos.x - this.pos.x, this.mate.pos.z - this.pos.z) : hd < 13 && (this.wave > 0 || this.mood > 0) ? Math.atan2(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z) : this.yaw; this.yaw += turn(want - this.yaw) * damp(5, dt);
  }
  nearest() { const b = this.b, L = b.ring ? (b.ring + this.lane) * 6.2832 : 2 * ((b.w || BW) + (b.l || BD)), n = Math.min(160, Math.ceil(L / 6)); let q = 0, bd = 1e9; for (let i = 0; i < n; i++) { const s = i * L / n, p = this.path(s), d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); if (d < bd) { bd = d; q = s; } } return q; }
  get speaks() { return this.act === 'talk' && this.mate && (Math.floor(this.t / 3.4) % 2 === 0) === this.s < this.mate.s; }
  clip() { const s = this.v.length(); if (this.seat) return ['sit', .3]; if (this.inside && this.flee > 0) return ['cower', .25]; if (this.wave > 0 && s < .3) return ['wave', .3]; if (s > 2.2) return ['run', .25, s / 3.1]; if (s > .25) return ['walk', .25, clamp(s, .6, 1.8)]; if (this.act === 'talk') return [this.speaks ? 'talk' : 'idle', .4]; return [this.act === 'phone' ? 'phone' : 'idle', .35]; }
  mind() { return { fear: this.flee > 0 ? .9 : 0, pain: this.a.rag ? .8 : this.a.rec ? .5 : 0, smile: this.wave > 0 ? .85 : this.mate ? .3 : 0, angry: this.mood > 0 && this.flee < 0 ? .7 : 0, talk: this.speaks || this.wave > .8 ? mouth(this.t) : 0 }; }
  render(dt, frame, hero, frustum, cam) {
    if (this.away) return; const A = this.a, d = this.pos.distanceTo(cam.position); sphere.center.copy(this.pos); const vis = d < 170 && (d < 8 || frustum.intersectsSphere(sphere)); const first = vis && !A.root.visible; A.root.visible = vis; this.acc += dt; if (!vis && !A.rag && !A.rec) return; const n = d > 45 ? 3 : d > 24 ? 2 : 1; if ((frame + this.phase) % n && !A.rag && !first) return; dt = Math.min(this.acc, .1); this.acc = 0;
    const sh = d < 60; if (this.sh !== sh) { this.sh = sh; for (const m of A.meshes) m.castShadow = sh; } face(A, d, dt, this.mind());
    if (!A.rag) { if (!A.rec) A.play(...this.clip()); this.place(); }
    if (this.tel) this.tel.visible = d < 40 && A.cur === 'phone' && !A.rag; A.animate(dt); if (d < 30) A.face(dt, this.mate ? this.mate.pos.clone().add(V(0, .7, 0)) : this.act === 'phone' && hero.pos.distanceTo(this.pos) > 3 ? null : hero.pos.clone().add(V(0, .6, 0)));
  }
}
