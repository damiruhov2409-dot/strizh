// Animated character with living eyes, a physical ragdoll and a stand-up recovery.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import RAPIER from 'rapier';
import { G, groups, DEPTH } from './city.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1), t1 = V(), t2 = V(), t3 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new THREE.Matrix4();
export const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const loader = new GLTFLoader();
export const load = url => loader.loadAsync(url);

// part, end bone, radius, parent part, joint, [limit deg, stiffness] / hinge sign
const PARTS = [
  ['hips', 'chest', .125, null], ['chest', 'neck', .14, 'hips', 'cone', 32, 26], ['head', null, .105, 'chest', 'cone', 38, 3],
  ...['L', 'R'].flatMap(s => [
    ['upper_arm' + s, 'forearm' + s, .048, 'chest', 'cone', 95, 1.6], ['forearm' + s, 'hand' + s, .042, 'upper_arm' + s, 'hinge', -1],
    ['thigh' + s, 'shin' + s, .070, 'hips', 'cone', 70, 13], ['shin' + s, 'foot' + s, .052, 'thigh' + s, 'hinge', 1]]),
];

export class Actor {
  constructor(gltf, scene) {
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.fresh = true; { const A = this, up = THREE.Object3D.prototype.updateMatrixWorld; this.root.updateMatrixWorld = function (force) { if (!force && (!this.visible || !A.fresh)) return; A.fresh = false; up.call(this, true); }; }     // sixty bones are only worked out when somebody sees them move
    this.model = clone(gltf.scene); this.pivot.add(this.model); this.root.add(this.pivot); scene.add(this.root);
    this.bones = {}; this.meshes = [];
    this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.customDepthMaterial = o.geometry.morphAttributes.position ? DEPTH.morph : DEPTH.skin; this.meshes.push(o); } });
    { let sk = null; for (const m of this.meshes) if (m.isSkinnedMesh) { if (sk && sk.bones.length === m.skeleton.bones.length && sk.bones.every((b, i) => b === m.skeleton.bones[i])) m.skeleton = sk; else sk ||= m.skeleton; } }   // one skeleton for all meshes of a person
    this.person = gltf.person; this.hero = gltf.hero; this.far = this.meshes.filter(m => /1$/.test(m.name)); this.close = this.meshes.filter(m => !/1$/.test(m.name)); this.morph = this.close.filter(m => m.morphTargetDictionary); this.mood = { blink: 0, talk: 0, smile: 0, angry: 0, fear: 0, pain: 0 }; this.lod = 0; this.bare = false; if (this.far.length) this.detail(0);
    this.mixer = new THREE.AnimationMixer(this.model); this.act = {};
    for (const c of gltf.animations) this.act[c.name.replace(/^(\d\d|office|student|courier|vendor|builder|grandpa|jogger|tourist)_/, '')] = this.mixer.clipAction(c);
    this.model.updateMatrixWorld(true); this.rest = {}; this.axes = {};
    for (const n in this.bones) { this.rest[n] = this.bones[n].quaternion.clone(); }
    for (const n of ['hips', 'chest', 'head', 'lidL', 'lidR', 'eyeL', 'eyeR']) if (this.bones[n]) { const i = this.bones[n].getWorldQuaternion(Q()).invert(); this.axes[n] = { l: X.clone().applyQuaternion(i), u: Y.clone().applyQuaternion(i), f: Z.clone().applyQuaternion(i) }; }
    this.W0 = {}; const ord = this.order = []; this.model.traverse(o => { if (o.isBone) { ord.push(o); this.W0[o.name] = o.getWorldQuaternion(Q()); } });
    this.moved = []; this.blinkT = 1 + Math.random() * 4; this.blink = 0; this.look = 0; this.lookDir = V(0, 0, 1); this.rag = null; this.rec = null; this.cur = null;
  }
  /** 1 is a person, 1.2 is somebody you look up to. */
  grow(k) { this.size = k; this.pivot.scale.setScalar(k); }
  detail(l) { if (!this.far.length) return; this.lod = l; const ok = m => !this.hero || (/^Helmet/.test(m.name) ? !this.bare : /^(Body|Hair)/.test(m.name) ? this.bare : true); for (const m of this.close) m.visible = !l && ok(m); for (const m of this.far) m.visible = !!l && ok(m); }
  /** The hero can take his helmet off. */
  helmet(on) { this.bare = !on; this.detail(this.lod); }
  feel(k, v) { this.mood[k] = v; if (this.lod) return; for (const m of this.morph) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = v; } }
  play(name, fade = .22, speed = 1) {
    const a = this.act[name]; if (!a) return; a.timeScale = speed; if (this.cur === name) return;
    const p = this.act[this.cur]; a.reset(); a.timeScale = speed; a.setEffectiveWeight(1);
    if (p && fade > 0) { p.fadeOut(fade); a.fadeIn(fade); } else if (p) p.stop(); a.play(); this.cur = name;
  }
  // build a left/right mirrored copy of a held pose
  mirror(name, out) {
    const a = this.act[name], sw = n => n.replace(/([LR])(?=(_\d+)?$)/, c => c === 'L' ? 'R' : 'L'), D = {}, hp = V(); a.reset().play(); this.mixer.update(0); this.model.updateMatrixWorld(true);
    for (const o of this.order) D[o.name] = o.getWorldQuaternion(Q()).multiply(this.W0[o.name].clone().invert()); this.bones.hips.getWorldPosition(hp); hp.x *= -1; this.bones.hips.parent.worldToLocal(hp);
    const T = [new THREE.VectorKeyframeTrack('hips.position', [0], hp.toArray())], W = {}; for (const o of this.order) { const d = D[sw(o.name)] || D[o.name], w = new THREE.Quaternion(d.x, -d.y, -d.z, d.w).multiply(this.W0[o.name]); W[o.name] = w; const pq = W[o.parent.name] || o.parent.getWorldQuaternion(Q()); T.push(new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', [0], pq.clone().invert().multiply(w).toArray())); }
    a.stop(); this.act[out] = this.mixer.clipAction(new THREE.AnimationClip(out, -1, T));
  }
  /** The same gait with longer steps: the legs swing k times as far about their middle, the arms m times, and the hips sink so that the lowest foot still touches the ground. */
  stretch(name, out, k, m = 1) {
    const a = this.act[name]; if (!a || this.act[out]) return; const c = a.getClip(), N = Math.max(12, Math.round(c.duration * 30)), S = [], H = [], low = [], hips = this.bones.hips, feet = ['footL', 'footR', 'toeL', 'toeR'].map(n => this.bones[n]), how = n => /^thigh/.test(n) ? k : /^(shin|foot)/.test(n) ? 1 + (k - 1) * .45 : /^(upper_arm|forearm)/.test(n) ? m : 1;
    const y = () => { this.model.updateMatrixWorld(true); return Math.min(...feet.map(b => b.getWorldPosition(t1).y)); }; this.mixer.stopAllAction(); a.reset(); a.setEffectiveWeight(1); a.setEffectiveTimeScale(1); a.play();
    for (let i = 0; i < N; i++) { a.time = c.duration * i / N; this.mixer.update(0); S.push(this.order.map(o => o.quaternion.clone())); H.push(hips.position.clone()); low.push(y()); }
    const mid = this.order.map((o, j) => { const s = Q().set(0, 0, 0, 0); for (const L of S) { const q = L[j], g = q.dot(S[0][j]) < 0 ? -1 : 1; s.set(s.x + q.x * g, s.y + q.y * g, s.z + q.z * g, s.w + q.w * g); } return s.normalize(); }), V1 = [], P = [], T = []; a.stop();
    for (let i = 0; i <= N; i++) { const L = S[i % N], row = []; this.order.forEach((o, j) => { const e = how(o.name), q = L[j].clone(); if (e !== 1) { const d = mid[j].clone().invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const h = Math.acos(Math.min(1, d.w)), s = Math.sin(h); if (s > 1e-5) { const f = Math.sin(h * e) / s; d.set(d.x * f, d.y * f, d.z * f, Math.cos(h * e)); q.copy(mid[j]).multiply(d); } } o.quaternion.copy(q); row.push(q); }); hips.position.copy(H[i % N]); const dy = low[i % N] - y(), w = hips.getWorldPosition(V()); w.y += dy; hips.parent.worldToLocal(w); P.push(w); V1.push(row); }
    const at = P.map((_, i) => i / N * c.duration); T.push(new THREE.VectorKeyframeTrack('hips.position', at, P.flatMap(p => p.toArray()))); this.order.forEach((o, j) => T.push(new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', at, V1.flatMap(r => r[j].toArray())))); this.act[out] = this.mixer.clipAction(new THREE.AnimationClip(out, c.duration, T).optimize());
  }
  /** A bone moved by hand goes back before the next frame: the mixer writes only the values that changed, so in a held pose the turns would add up. */
  keep(b) { const u = b.userData; if (u.kept) return; (u.q0 ||= Q()).copy(b.quaternion); (u.p0 ||= V()).copy(b.position); u.kept = true; this.moved.push(b); }
  undo(back) { for (const b of this.moved) { if (back) { b.quaternion.copy(b.userData.q0); b.position.copy(b.userData.p0); } b.userData.kept = false; } this.moved.length = 0; }
  // rotate a bone about a world axis, after the animation has been applied
  turn(n, axis, ang) { const b = this.bones[n]; this.keep(b); b.updateWorldMatrix(true, false); b.getWorldQuaternion(q1); q3.setFromAxisAngle(axis, ang).multiply(q1); b.parent.getWorldQuaternion(q2).invert(); b.quaternion.copy(q2.multiply(q3)); }
  // swing the whole arm so that the palm sits on the line shoulder -> target
  reach(side, target, w) {
    const u = this.bones['upper_arm' + side], h = this.bones['hand' + side]; this.keep(u); u.updateWorldMatrix(true, true); const s = u.getWorldPosition(V()), a = h.getWorldPosition(V()).sub(s).normalize(), d = target.clone().sub(s).normalize(); q1.setFromUnitVectors(a, d); q3.identity().slerp(q1, w); u.getWorldQuaternion(q2); q3.multiply(q2); u.parent.getWorldQuaternion(q2).invert(); u.quaternion.copy(q2.multiply(q3)); u.updateWorldMatrix(false, true);
  }
  animate(dt) { this.fresh = true;
    if (this.rag) { this.sync(); return; }
    this.undo(true); this.mixer.update(dt);
    if (this.rec) this.recover(dt); const J = this.shook; if (J) { J.w += (-J.a * 190 - J.w * 13) * dt; J.a += J.w * dt; if (Math.abs(J.a) + Math.abs(J.w) * .05 < .01) this.shook = null; else { this.turn('spine', J.x, J.a * .55); this.turn('chest', J.x, J.a * .5); this.turn('head', J.x, J.a * .8); } }
  }
  /** A blow lands: chest and head are thrown back and come forward again. */
  jolt(dir, k = 1) { this.shook = { x: V(dir.z, 0, -dir.x).normalize(), a: 0, w: 7.5 * k }; }
  // ---- eyes, lids and head follow a point of interest
  face(dt, target) {
    const b = this.bones; if (!b.eyeL) return;
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 1.8 + Math.random() * 4.5; this.blink = .17; } this.blink = Math.max(0, this.blink - dt);
    const down = this.rag ? .95 : Math.sin(Math.min(1, this.blink / .17) * Math.PI);
    if (this.morph.length) this.feel('blink', Math.max(down, this.mood.pain * .4)); else if (b.lidL) for (const n of ['lidL', 'lidR']) b[n].quaternion.copy(this.rest[n]).multiply(q1.setFromAxisAngle(this.axes[n].l, down * 1.06));
    if (this.rag) return;
    this.root.updateWorldMatrix(true, false); b.head.updateWorldMatrix(true, false); b.head.getWorldPosition(t1); b.chest.getWorldQuaternion(q2);
    let want = 0; if (target) { t2.copy(target).sub(t1); const d = t2.length(); t2.normalize(); t3.copy(this.axes.chest.f).applyQuaternion(q2); want = d < 26 && t2.dot(t3) > .12 ? 1 : 0; if (want) this.lookDir.lerp(t2, 1 - Math.exp(-7 * dt)).normalize(); }
    this.look += (want - this.look) * (1 - Math.exp(-4 * dt));
    if (this.look > .02) {
      this.keep(b.head);       b.head.getWorldQuaternion(q2); t3.copy(this.axes.head.f).applyQuaternion(q2);
      q1.setFromUnitVectors(t3, this.lookDir); q3.identity().slerp(q1, this.look * .72); q3.multiply(q2); b.head.parent.getWorldQuaternion(q2).invert(); b.head.quaternion.copy(q2.multiply(q3)); b.head.updateWorldMatrix(false, false);
      for (const n of ['eyeL', 'eyeR']) { b[n].quaternion.copy(this.rest[n]); b[n].updateWorldMatrix(false, false); b[n].getWorldQuaternion(q2); t3.copy(this.axes[n].f).applyQuaternion(q2); q1.setFromUnitVectors(t3, this.lookDir); const a = 2 * Math.acos(Math.min(1, Math.abs(q1.w))); q3.identity().slerp(q1, Math.min(1, .42 / Math.max(a, .001)) * this.look).multiply(q2); b[n].parent.getWorldQuaternion(q2).invert(); b[n].quaternion.copy(q2.multiply(q3)); }
    }
  }
  // ---- ragdoll
  ragdoll(world, vel, spin = 3) {
    if (this.rag) return; this.undo(false); this.root.updateMatrixWorld(true); this.rec = null; const P = {}, list = [], b = this.bones; this.world = world;
    const ax = (n, k) => this.axes[n][k].clone().applyQuaternion(b[n].getWorldQuaternion(Q()));
    for (const [n, end, r0, par, joint, lim, k] of PARTS) { const big = this.size || 1, r = r0 * big;
      const p0 = b[n].getWorldPosition(V()), qb = b[n].getWorldQuaternion(Q()), p1 = end ? b[end].getWorldPosition(V()) : p0.clone().addScaledVector(V(0, 1, 0).applyQuaternion(qb), .2 * big);
      const d = p1.clone().sub(p0), len = d.length(); d.normalize(); const mid = p0.clone().add(p1).multiplyScalar(.5), rq = Q().setFromUnitVectors(Y, d);
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(mid.x, mid.y, mid.z).setLinearDamping(.08).setAngularDamping(joint === 'hinge' ? 2.2 : 1.7).setCcdEnabled(true));
      world.createCollider(RAPIER.ColliderDesc.capsule(Math.max(len / 2 - r * .5, .02), r).setRotation(rq).setDensity(n === 'hips' || n === 'chest' ? 820 : 950).setFriction(.85).setRestitution(.05).setCollisionGroups(groups(G.RAG, G.WORLD | G.PROP | G.CAR)), body);
      const o = { n, body, bone: b[n], qOff: qb, pOff: p0.clone().sub(mid), dir: d, par: P[par], lim: lim * Math.PI / 180, k, joint, len }; P[n] = o; list.push(o);
      if (!par) continue; const pb = P[par], pm = pb.body.translation(), a1 = { x: p0.x - pm.x, y: p0.y - pm.y, z: p0.z - pm.z }, a2 = { x: p0.x - mid.x, y: p0.y - mid.y, z: p0.z - mid.z }; o.a1 = a1; o.a2 = a2;
      if (joint === 'cone') {
        world.createImpulseJoint(RAPIER.JointData.spherical(a1, a2), pb.body, body, true);
        const s = n.endsWith('L') ? 1 : -1, up = ax(par, 'u'), l = ax(par, 'l'), f = ax(par, 'f');
        o.ref = n === 'chest' || n === 'head' ? up : n.startsWith('thigh') ? up.multiplyScalar(-.9).addScaledVector(f, .4).addScaledVector(l, s * .1) : up.multiplyScalar(-.75).addScaledVector(l, s * .6).addScaledVector(f, .35); o.ref.normalize();
      } else {
        const c = pb.dir.clone().cross(d), flex = Math.asin(Math.min(1, c.length())); let axis = ax(par === 'thighL' || par === 'thighR' ? 'hips' : 'chest', 'l').multiplyScalar(lim);
        if (c.length() > .18) axis = c.normalize(); else { axis.addScaledVector(d, -axis.dot(d)).normalize(); }
        const j = world.createImpulseJoint(RAPIER.JointData.revolute(a1, a2, axis), pb.body, body, true); j.setLimits(-flex + .03, 2.35 - flex);
      }
    }
    for (const o of list) { o.body.setLinvel({ x: vel.x + (Math.random() - .5), y: vel.y + Math.random(), z: vel.z + (Math.random() - .5) }, true); }
    P.chest.body.setAngvel({ x: (Math.random() - .5) * spin, y: (Math.random() - .5) * spin, z: (Math.random() - .5) * spin }, true);
    this.rag = { P, list, t: 0, still: 0 };
  }
  ragStep(dt) {
    const R = this.rag; if (!R) return; R.t += dt;
    for (const o of R.list) {
      if (o.joint !== 'cone') continue; const a = o.body.rotation(), b = o.par.body.rotation();
      t1.copy(o.dir).applyQuaternion(q1.set(a.x, a.y, a.z, a.w)); t2.copy(o.ref).applyQuaternion(q2.set(b.x, b.y, b.z, b.w)); const ang = Math.acos(Math.min(1, Math.max(-1, t1.dot(t2))));
      if (ang > o.lim) { t3.copy(t1).cross(t2); if (t3.lengthSq() < 1e-6) continue; t3.normalize().multiplyScalar(o.k * Math.min(ang - o.lim, .8) * dt * 6); o.body.applyTorqueImpulse(t3, true); t3.negate(); o.par.body.applyTorqueImpulse(t3, true); }
    }
    for (const o of R.list) { const l = o.body.linvel(), s = Math.hypot(l.x, l.y, l.z); if (s > 32) o.body.setLinvel({ x: l.x * 32 / s, y: l.y * 32 / s, z: l.z * 32 / s }, true); const w = o.body.angvel(), q = Math.hypot(w.x, w.y, w.z); if (q > 22) o.body.setAngvel({ x: w.x * 22 / q, y: w.y * 22 / q, z: w.z * 22 / q }, true); }
    const v = R.P.hips.body.linvel(); R.still = Math.hypot(v.x, v.y, v.z) < .5 ? R.still + dt : 0;
  }
  get ragPos() { const t = this.rag.P.hips.body.translation(); return t1.set(t.x, t.y, t.z).clone(); }
  sync() {
    const h = this.rag.P.hips.body.translation(); this.root.position.set(h.x, h.y - .95 * (this.size || 1), h.z); this.root.quaternion.identity(); this.pivot.quaternion.identity(); this.root.updateMatrixWorld(true);
    for (const o of this.rag.list) {
      const t = o.body.translation(), a = o.body.rotation(); q1.set(a.x, a.y, a.z, a.w); q3.copy(q1).multiply(o.qOff); o.bone.parent.updateWorldMatrix(true, false);
      if (o.n === 'hips') { t2.copy(o.pOff).applyQuaternion(q1).add(t); o.bone.parent.worldToLocal(t2); o.bone.position.copy(t2); }
      o.bone.parent.getWorldQuaternion(q2).invert(); o.bone.quaternion.copy(q2.multiply(q3)); o.bone.updateWorldMatrix(false, false);
    }
  }
  dropRag() { for (const o of this.rag.list) this.world.removeRigidBody(o.body); this.rag = null; }
  // choose where to stand, remember the lying pose and blend up through a crouch
  standUp(ground, feet) {
    this.sync(); const b = this.bones, snap = {}, hp = b.hips.getWorldPosition(V()), qh = b.hips.getWorldQuaternion(Q()), f = this.axes.hips.f.clone().applyQuaternion(qh), u = this.axes.hips.u.clone().applyQuaternion(qh);
    const dir = f.y < 0 ? u : u.clone().negate(); dir.y = 0; if (dir.lengthSq() < .01) dir.set(0, 0, 1); dir.normalize();
    for (const n in b) snap[n] = b[n].quaternion.clone(); const yaw = Math.atan2(dir.x, dir.z); this.dropRag();
    this.root.position.set(hp.x, ground, hp.z); this.root.rotation.set(0, feet ? 0 : yaw, 0); this.pivot.quaternion.setFromAxisAngle(Y, feet ? yaw : 0); this.root.updateMatrixWorld(true);
    const lp = b.hips.parent.worldToLocal(hp.clone()); q1.copy(qh); b.hips.parent.getWorldQuaternion(q2).invert(); snap.hips = q2.clone().multiply(q1);
    this.rec = { t: 0, snap, lp }; this.cur = null; this.mixer.stopAllAction(); this.play('crouch', 0); return yaw;
  }
  recover(dt) {
    const R = this.rec; R.t += dt; const w = ease(R.t / .75);
    if (w < 1) { for (const n in R.snap) this.keep(this.bones[n]); for (const n in R.snap) this.bones[n].quaternion.slerpQuaternions(R.snap[n], q1.copy(this.bones[n].quaternion), w); this.bones.hips.position.lerpVectors(R.lp, t1.copy(this.bones.hips.position), w); }
    else if (this.cur === 'crouch') this.play('idle', .7); if (R.t > 1.45) this.rec = null;
  }
}

// ---------------------------------------------------------------- swallow-tail scarf (rope physics)
export class Scarf {
  constructor(actor) {
    this.a = actor; this.ch = ['L', 'R'].map(s => { const b = [1, 2, 3, 4, 5].map(i => actor.bones[`tail${s}_${i}`]); const len = b.map((x, i) => i < 4 ? b[i + 1].position.length() : b[4].position.length()); return { b, len, p: null, o: null, s: s === 'L' ? 1 : -1 }; }); this.t = 0;
  }
  update(dt, vel) {
    dt = Math.min(dt, .033); if (dt <= 0) return; this.t += dt; const a = this.a; a.root.updateMatrixWorld(true);
    const cq = a.bones.chest.getWorldQuaternion(Q()), back = a.axes.chest.f.clone().applyQuaternion(cq).negate(), up = a.axes.chest.u.clone().applyQuaternion(cq), left = a.axes.chest.l.clone().applyQuaternion(cq), cp = a.bones.chest.getWorldPosition(V());
    const sp = vel.length(), wind = vel.clone().multiplyScalar(-1.5);
    for (const c of this.ch) {
      const r = c.b[0].getWorldPosition(V()); if (!c.p || c.p[0].distanceTo(r) > 6) { c.p = [r.clone()]; for (let i = 0; i < 5; i++) c.p.push(c.p[i].clone().addScaledVector(back, .05).add(V(0, -c.len[i], 0))); c.o = c.p.map(x => x.clone()); }
      c.p[0].copy(r); c.o[0].copy(r);
      for (let i = 1; i < 6; i++) {
        const p = c.p[i], o = c.o[i], v = p.clone().sub(o).multiplyScalar(.955); o.copy(p); const f = 1.2 + sp * .32, n = Math.sin(this.t * (5 + sp * .35) - i * 1.1 + c.s * .7) * f, m = Math.cos(this.t * (3.7 + sp * .22) - i * .9 + c.s) * f * .6;
        p.add(v); p.addScaledVector(wind, dt * dt * 5).addScaledVector(left, (n + c.s * 1.5) * dt * dt * 3).addScaledVector(up, m * dt * dt * 3); p.y -= 9.8 * dt * dt * 1.1;
      }
      for (let k = 0; k < 7; k++) for (let i = 0; i < 5; i++) {
        const A = c.p[i], B = c.p[i + 1], d = t1.copy(B).sub(A), l = d.length() || 1e-4, e = (l - c.len[i]) / l; if (i) { A.addScaledVector(d, e * .5); B.addScaledVector(d, -e * .5); } else B.addScaledVector(d, -e);
        const off = t2.copy(B).sub(cp).dot(back); const hgt = t2.dot(up); if (hgt < .42 && hgt > -1.2 && off < .20) B.addScaledVector(back, (.20 - off) * .6);
      }
      for (let i = 0; i < 5; i++) {
        const b = c.b[i]; b.quaternion.copy(a.rest[b.name]); b.updateWorldMatrix(false, false); b.getWorldQuaternion(q1); t1.set(0, 1, 0).applyQuaternion(q1); t2.copy(c.p[i + 1]).sub(c.p[i]).normalize();
        q3.setFromUnitVectors(t1, t2).multiply(q1); b.parent.getWorldQuaternion(q2).invert(); b.quaternion.copy(q2.multiply(q3)); b.updateWorldMatrix(false, false);
      }
    }
  }
}
/** Cloth between arm and leg, folded away until there is air to lie on. */
export class Wings {
  constructor(actor, scene, color = '#1fa79c') {
    this.a = actor; this.n = 9; this.m = 7; this.t = 0; const c = this.n * this.m, g = this.g = new THREE.BufferGeometry(), idx = [], col = new Float32Array(c * 6), A = new THREE.Color(color), B = new THREE.Color('#16343a'), E = new THREE.Color('#f2a63b'), q = new THREE.Color();
    for (let s = 0; s < 2; s++) for (let i = 0; i < this.n; i++) for (let j = 0; j < this.m; j++) { const o = s * c + i * this.m + j; q.copy(i === this.n - 1 ? E : j % 3 === 0 ? B : A); q.toArray(col, o * 3); if (i < this.n - 1 && j < this.m - 1) idx.push(o, o + this.m, o + 1, o + 1, o + this.m, o + this.m + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p = new Float32Array(c * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.castShadow = true; scene.add(this.mesh);
  }
  update(dt, open) {
    this.mesh.visible = open > .03 && this.a.root.visible; if (!this.mesh.visible) return; this.t += dt; const b = this.a.bones, w = n => b[n].getWorldPosition(V()), T = this.t, P = V(), L = V(), R = V(), N = V(), p = this.p; let k = 0; this.a.root.updateMatrixWorld(true); const mid = w('spine');
    for (const s of ['L', 'R']) {
      const S = w('upper_arm' + s), E = w('forearm' + s), H = w('hand' + s), K = w('shin' + s), F = w('foot' + s), hip = w('thigh' + s); hip.addScaledVector(V().copy(hip).sub(mid).projectOnVector(V().copy(S).sub(w('upper_arm' + (s === 'L' ? 'R' : 'L')))).normalize(), .07); const foot = K.clone().lerp(F, .55), arm = [S, E, H], leg = [S, hip, K, foot]; N.copy(H).sub(S).cross(V().copy(hip).sub(S)).normalize(); if (s === 'R') N.negate();
      for (let i = 0; i < this.n; i++) {
        const t = i / (this.n - 1), x = t * 2, y = t * 3, xi = Math.min(1, x | 0), yi = Math.min(2, y | 0); L.lerpVectors(leg[yi], leg[yi + 1], y - yi); R.lerpVectors(arm[xi], arm[xi + 1], x - xi);
        for (let j = 0; j < this.m; j++) { const u = j / (this.m - 1), e = Math.sin(u * Math.PI); P.lerpVectors(L, R, u * open).lerp(S, e * t * t * .20); P.addScaledVector(N, e * Math.sin(t * Math.PI * .8 + .3) * .10 * open + Math.sin(T * 27 - t * 9 + u * 6) * .018 * e * (.3 + t)); p[k++] = P.x; p[k++] = P.y; p[k++] = P.z; }
      }
    }
    this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
  }
}
