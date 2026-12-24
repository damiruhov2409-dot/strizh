// Blood: drops fly from a heavy blow and leave small stains, somebody who lies for long leaves a puddle. The settings can switch it off.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups } from './city.js';
import { settings } from './save.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), ALL = groups(0xffff, G.WORLD), Z = V(0, 0, 1), RED = new THREE.Color('#5c0a08').convertSRGBToLinear(), N = 70;
const blot = k => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), dot = (x, y, r) => { g.beginPath(); for (let i = 0; i <= 22; i++) { const a = i / 22 * 6.283, q = r * (1 + .16 * Math.sin(a * 3 + k) + .1 * Math.sin(a * 7 + k * 2)); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }; g.fillStyle = '#fff'; if (k === 2) { dot(128, 128, 92); dot(190, 170, 34); dot(70, 80, 30); } else { dot(128, 128, k ? 46 : 60); for (let i = 0; i < 26; i++) { const a = R(6.283), d = R(50, 118); dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, R(2, 15) * (1.25 - d / 130)); } for (let i = 0; i < 7; i++) { const a = R(6.283), l = R(60, 112); g.lineWidth = R(3, 9); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); g.stroke(); } } const t = new THREE.CanvasTexture(c); return t; };
export class Blood {
  constructor(W) {
    this.W = W; this.on = settings().blood !== false; this.t = 0; const g = new THREE.PlaneGeometry(1, 1); this.sets = [0, 1, 2].map(k => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#4a0706', alphaMap: blot(k), transparent: true, depthWrite: false, roughness: .18, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), N); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; W.scene.add(m); return { m, list: [], dirty: false }; }); this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.r = new THREE.Quaternion();
  }
  stain(k, p, n, s, grow) { const S = this.sets[k]; if (S.list.length >= N) S.list.shift(); S.list.push({ p: p.clone().addScaledVector(n, .012 + R(.01)), n: n.clone(), s, a: R(6.283), t: 0, grow: grow || .12 }); S.dirty = true; }
  hitAt(o, d, max) { const h = this.W.world.castRayAndGetNormal(new RAPIER.Ray(o, d), max, true, undefined, ALL); return h ? { p: V(o.x, o.y, o.z).addScaledVector(d, h.timeOfImpact), n: V(h.normal.x, h.normal.y, h.normal.z) } : null; }
  /** k: how hard, from a scratch (.3) to a heavy blow (1.5). */
  splash(p, dir, k = .7) {
    if (!this.on) return; const W = this.W, d = V(dir?.x || 0, 0, dir?.z || 0); if (d.lengthSq() > .001) d.normalize(); const day = .35 + .65 * (W.fx.day ?? 1), c = RED.clone().multiplyScalar(day); for (let i = 0; i < 5 + k * 9; i++) W.fx.dust.put({ t: 0, p: p.clone().add(V(R(-.08, .08), R(-.08, .08), R(-.08, .08))), v: d.clone().multiplyScalar(R(1, 4.4) * k).add(V(R(-1.4, 1.4), R(.2, 2.6), R(-1.4, 1.4))), s0: R(.05, .13), s1: R(.03, .07), life: R(.3, .65), a: 2.4, c, r: R(6), w: 0, g: 11, drag: .6 });
    const n = k < .5 ? 1 : k < 1 ? 2 : 3; for (let i = 0; i < n; i++) { const o = d.clone().multiplyScalar(R(.4, 1.8) * k).add(V(R(-.5, .5), 0, R(-.5, .5))), l = o.length() || .01, u = o.clone().divideScalar(l), w = this.hitAt(p, u, l); if (w && Math.abs(w.n.y) < .5) { this.stain(i % 2, w.p, w.n, R(.22, .5) * (.6 + k * .4)); continue; } const f = this.hitAt(p.clone().add(o), V(0, -1, 0), 4); if (f) this.stain(i % 2, f.p, f.n, R(.2, .52) * (.6 + k * .5)); }
  }
  pool(p) { if (!this.on) return; const f = this.hitAt(p.clone().add(V(0, .4, 0)), V(0, -1, 0), 2.5); if (f && f.n.y > .8) this.stain(2, f.p, f.n, R(.7, 1.15), 5); }
  /** Somebody was knocked off his feet. */
  knock(c, hard = 1) { if (!this.on) return; const v = c.a.rag?.P?.hips?.body?.linvel?.() || { x: 0, z: 0 }; this.splash(c.pos.clone().add(V(0, .35, 0)), V(v.x, 0, v.z), .5 + hard * .5); this.W.fx.later(1.7, () => { if (c.a.rag && R() < .75) this.pool(c.pos); }); }
  render(dt) {
    this.t += dt; for (const S of this.sets) { let live = S.dirty; for (const o of S.list) { o.t += dt; if (o.t < o.grow || o.t > 46) live = true; } if (!live) continue; S.dirty = false; S.list = S.list.filter(o => o.t < 52); let i = 0; for (const o of S.list) { const k = Math.min(1, .25 + .75 * o.t / o.grow) * (o.t > 46 ? Math.max(.01, (52 - o.t) / 6) : 1); this.q.setFromUnitVectors(Z, o.n).multiply(this.r.setFromAxisAngle(Z, o.a)); S.m.setMatrixAt(i++, this.M.compose(o.p, this.q, V(o.s * k, o.s * k, 1))); } S.m.count = i; S.m.instanceMatrix.needsUpdate = true; }
  }
}
