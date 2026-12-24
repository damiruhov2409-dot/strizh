// Magpie drones, patrols, runners and the final Nest: flying AI, sparks and slow glowing shots.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups, merge, at } from './city.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (k, dt) => 1 - Math.exp(-k * dt);
const hull = (dark, light, eye) => merge([
  { geo: (() => { const g = new THREE.SphereGeometry(.5, 18, 12); g.scale(1, .62, 1.35); return g; })(), color: dark }, { geo: (() => { const g = new THREE.SphereGeometry(.42, 16, 10); g.scale(.95, .5, 1.1); g.translate(0, -.14, .06); return g; })(), color: light },
  { geo: at(new THREE.ConeGeometry(.13, .42, 10), 0, -.02, .82, Math.PI / 2), color: '#2b2f33' }, { geo: at(new THREE.BoxGeometry(.26, .05, .8), 0, .06, -.9), color: dark }, ...[-1, 1].flatMap(s => [{ geo: at(new THREE.BoxGeometry(.85, .07, .3), s * .78, .1, 0), color: light }, { geo: at(new THREE.TorusGeometry(.42, .05, 8, 22), s * 1.25, .1, 0, Math.PI / 2), color: dark }, { geo: at(new THREE.SphereGeometry(.09, 10, 8), s * .2, .12, .58), color: eye }, { geo: at(new THREE.BoxGeometry(.05, .3, .05), s * .18, -.42, .1), color: '#4b5257' }])]);
const LOOK = { magpie: ['#1d2126', '#eef0ea', '#ff4d3d'], police: ['#1f4f86', '#eef3f7', '#7fd0ff'], runner: ['#5a2348', '#ffd24a', '#ffffff'] }; const geos = {}; const bladeG = new THREE.BoxGeometry(.76, .02, .07);
export class Drones {
  constructor(W) {
    this.W = W; this.list = []; this.shots = []; this.sparks = []; const s = this.s = W.scene; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .2 }); this.blade = new THREE.MeshBasicMaterial({ color: '#9fb0b8', transparent: true, opacity: .6 });
    this.shotG = new THREE.SphereGeometry(.26, 12, 10); this.shotM = new THREE.MeshBasicMaterial({ color: '#ff8a5c', fog: false }); this.sp = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, .13, .13), new THREE.MeshBasicMaterial({ color: '#ffd28a' }), 160); this.sp.frustumCulled = false; this.sp.count = 0; s.add(this.sp);
  }
  spawn(kind, pos, o = {}) {
    const look = o.police ? 'police' : kind === 'runner' ? 'runner' : 'magpie', g = geos[look] ||= hull(...LOOK[look]), m = new THREE.Group(), body = new THREE.Mesh(g, this.mat); body.castShadow = true; m.add(body); const bl = [-1, 1].map(s => { const b = new THREE.Mesh(bladeG, this.blade); b.position.set(s * 1.25, .13, 0); m.add(b); return b; }); const size = kind === 'heavy' ? 1.75 : kind === 'boss' ? 6 : kind === 'runner' && o.heavy ? 1.7 : 1; m.scale.setScalar(size); m.position.copy(pos); this.s.add(m);
    if (kind === 'boss') { const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, .10, 10, 60), new THREE.MeshStandardMaterial({ color: '#ef6a4c', emissive: '#ff5a3c', emissiveIntensity: 1.4 })); ring.rotation.x = Math.PI / 2; m.add(ring); m.ring = ring; }
    const D = { W: this.W, all: this, kind, police: !!o.police, m, bl, pos: m.position, v: V(), hp: o.hp || (kind === 'heavy' ? 3 : kind === 'boss' ? 14 : 1), r: size * .9, t: Math.random() * 9, fire: 1.5 + Math.random() * 2, a: Math.random() * 6.3, path: o.path, pi: 0, stun: 0, dead: false, speed: o.speed || 15, up: 0,
      hit(n, dir) { if (D.dead) return; D.hp -= n; D.stun = .7; D.v.copy(dir).multiplyScalar(kind === 'boss' ? 5 : 20); D.all.burst(D.pos, 14); if (D.hp <= 0) { D.dead = true; D.all.burst(D.pos, kind === 'boss' ? 90 : 26); D.fall = 1.4; o.onDead?.(D); D.all.W.onDrone?.(D); } } }; D.max = D.hp; this.list.push(D); return D;
  }
  shoot(from, dir, speed, k = 1, color) { const m = new THREE.Mesh(this.shotG, color ? (this.tint ||= {})[color] ||= new THREE.MeshBasicMaterial({ color, fog: false }) : this.shotM); m.scale.setScalar(k < 1 ? .5 : 1); m.position.copy(from); this.s.add(m); this.shots.push({ m, v: dir.clone().multiplyScalar(speed), t: 3.2, k }); this.W.snd.play('shot'); }
  burst(p, n) { for (let i = 0; i < n && this.sparks.length < 160; i++) this.sparks.push({ p: p.clone(), v: V(Math.random() - .5, Math.random() - .2, Math.random() - .5).multiplyScalar(14), t: .5 + Math.random() * .5 }); }
  clear(f = () => true) { for (const d of this.list) if (f(d)) { d.gone = true; this.s.remove(d.m); } this.list = this.list.filter(d => !d.gone); for (const s of this.shots) this.s.remove(s.m); this.shots.length = 0; }
  alive(f = () => true) { return this.list.filter(d => !d.dead && f(d)); }
  wall(a, d, l) { const h = this.W.world.castRay(new RAPIER.Ray(a, d), l, true, undefined, groups(0xffff, G.WORLD)); return h ? h.timeOfImpact : null; }
  step(dt) {
    const H = this.W.hero, D = this.W.diff, hp = H.pos;
    for (const d of this.list) {
      d.t += dt; for (const b of d.bl) b.rotation.y += dt * 40; if (d.m.ring) d.m.ring.rotation.z += dt * .8;
      if (d.dead) { d.fall -= dt; d.v.y -= 22 * dt; d.pos.addScaledVector(d.v, dt); d.m.rotation.x += dt * 7; d.m.rotation.z += dt * 5; if (d.fall < 0 || d.pos.y < .3) { d.gone = true; this.s.remove(d.m); this.burst(d.pos, 10); } continue; }
      if (d.stun > 0) { d.stun -= dt; d.pos.addScaledVector(d.v, dt); d.v.multiplyScalar(1 - 3 * dt); continue; }
      const to = V(); let sp = 14;
      if (d.kind === 'runner') {
        if (d.pi >= d.path.length) d.pi = 0; const q = d.path[d.pi]; to.copy(q); if (d.pos.distanceTo(q) < 7) d.pi++; const gap = d.pos.distanceTo(hp); sp = clamp(d.speed * clamp(1.55 - gap / 90, .42, 1.35), 6, 30);
      } else {
        d.a += dt * (d.kind === 'boss' ? .22 : .5); const R = d.kind === 'boss' ? 26 : d.kind === 'heavy' ? 15 : 11; to.set(hp.x + Math.sin(d.a) * R, Math.max(hp.y + (d.kind === 'boss' ? 5 : 2.5) + Math.sin(d.t * 1.3) * 2 + d.up, 3), hp.z + Math.cos(d.a) * R); const gap = d.pos.distanceTo(hp); sp = clamp(gap * .9, 7, d.kind === 'boss' ? 16 : 30);
        if ((d.look = (d.look || 0) - dt) < 0) { d.look = .3; const dir = to.clone().sub(d.pos), l = dir.length(); d.block = l > .5 && this.wall(d.pos, dir.divideScalar(l), Math.min(l, 16)) !== null; d.sees = this.wall(d.pos, hp.clone().sub(d.pos).normalize(), gap) === null; } d.up = clamp(d.up + (d.block ? 16 : -7) * dt, 0, 60); if (d.block) to.set(d.pos.x, d.pos.y + 12, d.pos.z);
        d.fire -= dt; if (d.fire < 0 && gap < 44 && d.sees && H.state !== 'rag') { d.fire = D.fire * (d.kind === 'heavy' ? .8 : d.kind === 'boss' ? .32 : 1) * (.8 + Math.random() * .5); const s = d.kind === 'boss' ? 27 : 22, T = gap / s, aim = hp.clone().addScaledVector(H.v, T * (.35 + .2 * D.i)).sub(d.pos).normalize(); aim.x += (Math.random() - .5) * .09; aim.y += (Math.random() - .5) * .09; const m = new THREE.Mesh(this.shotG, this.shotM); m.position.copy(d.pos).addScaledVector(aim, d.r + .5); this.s.add(m); this.shots.push({ m, v: aim.multiplyScalar(s), t: 3.2 }); this.W.snd.play('shot'); }
        for (const o of this.list) if (o !== d && !o.dead) { const e = d.pos.clone().sub(o.pos), l = e.length(); if (l < 3.6 && l > .01) to.addScaledVector(e, 3 / l); }
      }
      const dir = to.sub(d.pos), l = dir.length(); if (l > .01) dir.divideScalar(l); d.v.lerp(dir.multiplyScalar(Math.min(sp, l * 2.4)), damp(3.2, dt)); d.pos.addScaledVector(d.v, dt); const fl = d.kind === 'runner' ? d.v : hp.clone().sub(d.pos), y = Math.atan2(fl.x, fl.z); d.m.rotation.y += Math.atan2(Math.sin(y - d.m.rotation.y), Math.cos(y - d.m.rotation.y)) * damp(6, dt); d.m.rotation.x = clamp(Math.hypot(d.v.x, d.v.z) * .015, 0, .4);
    }
    this.list = this.list.filter(d => !d.gone);
    for (const s of this.shots) { s.t -= dt; const st = s.v.clone().multiplyScalar(dt), l = st.length(); if (this.wall(s.m.position, s.v.clone().normalize(), l) !== null) s.t = -1; s.m.position.add(st); if (s.m.position.distanceTo(hp) < 1.15) { s.t = -1; H.damage(D.dmg * (s.k || 1), s.v.clone().normalize()); this.burst(hp, 8); } if (s.t < 0) { this.s.remove(s.m); this.burst(s.m.position, 4); } } this.shots = this.shots.filter(s => s.t > 0);
    const M = new THREE.Matrix4(); let k = 0; for (const s of this.sparks) { s.t -= dt; s.v.y -= 20 * dt; s.p.addScaledVector(s.v, dt); if (s.t > 0) { M.makeScale(s.t * 1.6, s.t * 1.6, s.t * 1.6).setPosition(s.p); this.sp.setMatrixAt(k++, M); } } this.sparks = this.sparks.filter(s => s.t > 0); this.sp.count = k; this.sp.instanceMatrix.needsUpdate = true;
  }
}
