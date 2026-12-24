// The swift's thread: a sticky rope with weight. It flies out in a coil, snaps tight, bows in the wind, lies around corners, and falls when it is let go.
import * as THREE from 'three';
import { merge } from './city.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAIL = 9, MAIN = 42, N = TAIL + MAIN, RAD = 6, BEADS = 11, H = 1 / 120;
let rootsG, beadG;
function shared() {
  if (rootsG) return; const L = [], n = 9;
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.sin(i * 5) * .2, r = .5 + .42 * Math.abs(Math.sin(i * 2.7)), c = new THREE.CatmullRomCurve3([V(0, 0, 1), V(Math.cos(a) * r * .16, Math.sin(a) * r * .16, .62), V(Math.cos(a) * r * .55, Math.sin(a) * r * .55, .16), V(Math.cos(a) * r, Math.sin(a) * r, .02)]); L.push({ geo: new THREE.TubeGeometry(c, 9, .030, 6), color: '#ffffff' }); const f = new THREE.SphereGeometry(.085, 8, 6); f.scale(1, 1, .4); f.translate(Math.cos(a) * r, Math.sin(a) * r, .02); L.push({ geo: f, color: '#ffffff' }); }
  const pad = new THREE.SphereGeometry(.27, 14, 10); pad.scale(1, 1, .3); L.push({ geo: pad, color: '#ffffff' }); rootsG = merge(L); beadG = new THREE.SphereGeometry(1, 10, 8);
}
class Strand {
  constructor(scene, tint) {
    const g = new THREE.BufferGeometry(), n = (N + 1) * RAD, idx = []; this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < N; i++) for (let j = 0; j < RAD; j++) { const p = i * RAD + j, q = i * RAD + (j + 1) % RAD; idx.push(p, p + RAD, q, q, p + RAD, q + RAD); } g.setIndex(idx);
    this.mat = new THREE.MeshStandardMaterial({ color: '#fbfff9', emissive: tint, emissiveIntensity: .5, roughness: .3, transparent: true, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(g, this.mat); this.beads = new THREE.InstancedMesh(beadG, this.mat.clone(), BEADS); this.roots = new THREE.Mesh(rootsG, this.mat); this.roots.matrixAutoUpdate = false;
    this.flash = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 40), new THREE.MeshBasicMaterial({ color: tint, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    this.all = [this.mesh, this.beads, this.roots, this.flash]; for (const m of this.all) { m.frustumCulled = false; m.visible = false; scene.add(m); }
    this.p = new Float32Array((N + 1) * 3); this.o = new Float32Array((N + 1) * 3); this.fix = new Uint8Array(N + 1); this.state = 'off'; this.t = 0; this.slack = .02; this.len = 1; this.left = 0; this.nrm = V(0, 0, 1); this.to = V(); this.M = new THREE.Matrix4();
  }
  show(v) { for (const m of this.all) m.visible = v; }
  fire(from, to, normal) { this.state = 'on'; this.t = 0; this.to.copy(to); this.nrm.copy(normal); this.mat.opacity = this.beads.material.opacity = 1; this.fresh = true; this.slack = .02; this.fly = clamp(from.distanceTo(to) / 300, .05, .15); this.flash.position.copy(to).addScaledVector(normal, .06); this.flash.quaternion.setFromUnitVectors(V(0, 0, 1), normal); this.show(true); }
  release() { if (this.state === 'on') { this.state = 'free'; this.t = 0; this.fix.fill(0); this.fix[N] = 1; } }
  off() { this.state = 'off'; this.show(false); }
  put(i, x, y, z) { const p = this.p; i *= 3; p[i] = x; p[i + 1] = y; p[i + 2] = z; }
  /** One small step of the rope: every bead of it has inertia, weight and air around it. */
  sim(from) {
    const p = this.p, o = this.o, f = this.fix, on = this.state === 'on', k = on ? .982 : .992, g = (on ? 11 : 13) * H * H, l = this.len, lt = .23;
    for (let i = 0; i <= N; i++) { if (f[i] || !on && i < TAIL) continue; for (let c = i * 3, e = c + 3; c < e; c++) { const v = (p[c] - o[c]) * k; o[c] = p[c]; p[c] += v; } p[i * 3 + 1] -= g; }
    for (let it = 0; it < 9; it++) for (let i = on ? 0 : TAIL; i < N; i++) { const a = i * 3, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.hypot(x, y, z) || 1e-4, L = i < TAIL ? lt : l; if (d <= L) continue; const e = (d - L) / d, wa = f[i] ? 0 : 1, wb = f[i + 1] ? 0 : 1, w = wa + wb; if (!w) continue; const A = e * wa / w, B = e * wb / w; p[a] += x * A; p[a + 1] += y * A; p[a + 2] += z * A; p[b] -= x * B; p[b + 1] -= y * B; p[b + 2] -= z * B; }
  }
  update(dt, from, tension, cam, pins) {
    if (this.state === 'off') return; this.t += dt; const p = this.p, o = this.o, f = this.fix, to = this.to;
    if (this.state === 'on') {
      if (this.fresh) { this.fresh = false; for (let i = 0; i <= N; i++) this.put(i, from.x, from.y - Math.max(0, TAIL - i) * .2, from.z); o.set(p); this.at = from.clone(); }
      const D = from.distanceTo(to), h = clamp(this.t / this.fly, 0, 1), path = [to, ...(pins || []).map(q => q.p), from]; let L = 0; for (let i = 1; i < path.length; i++) L += path[i].distanceTo(path[i - 1]);
      f.fill(0); f[N] = f[TAIL] = 1; const move = V().copy(from).sub(this.at); this.at.copy(from);
      if (h < 1) { // the head of the thread is still in the air: a coil that runs out of the hand
        const d = V().copy(to).sub(from).multiplyScalar(h), dir = d.clone().normalize(), s = V().copy(dir).cross(Math.abs(dir.y) > .95 ? V(1) : UP).normalize(), u = s.clone().cross(dir), amp = clamp(D * .035, .3, 1.1); for (let i = TAIL; i <= N; i++) { const k = (i - TAIL) / MAIN, e = Math.sin(k * Math.PI) * amp * (1 - .45 * h), a = k * 17 - this.t * 50, x = Math.sin(a) * e, y = Math.cos(a) * e; this.put(i, from.x + d.x * k + s.x * x + u.x * y, from.y + d.y * k + s.y * x + u.y * y, from.z + d.z * k + s.z * x + u.z * y); } o.set(p); this.len = L / MAIN * 1.05; this.slack = .05;
      } else {
        this.slack += ((.020 + (1 - tension) * .065) - this.slack) * (1 - Math.exp(-dt * 7)); this.len = L / MAIN * (1 + this.slack); let a = 0; for (let j = 1; j < path.length - 1; j++) { a += path[j].distanceTo(path[j - 1]); const i = clamp(Math.round(N - a / L * MAIN), TAIL + 1, N - 1); f[i] = 1; this.put(i, path[j].x, path[j].y, path[j].z); o.set([path[j].x, path[j].y, path[j].z], i * 3); }
      }
      this.left = Math.min(this.left + dt, .05); const n = Math.floor(this.left / H); for (let j = 1; j <= Math.max(1, n); j++) { const k = j / Math.max(1, n) - 1; this.put(TAIL, from.x + move.x * k, from.y + move.y * k, from.z + move.z * k); this.put(N, to.x, to.y, to.z); if (n && h >= 1) this.sim(); else if (n) this.tail(); } this.left -= n * H; this.put(TAIL, from.x, from.y, from.z);
      this.mat.emissiveIntensity = .30 + .55 * tension; const e = clamp((this.t - this.fly) / .4, 0, 1); this.flash.visible = e > 0 && e < 1; this.flash.scale.setScalar(.3 + e * 2.4); this.flash.material.opacity = (1 - e) * .8; this.root(clamp((this.t - this.fly) / .14, 0, 1));
    } else {
      this.flash.visible = false; this.left = Math.min(this.left + dt, .05); for (; this.left >= H; this.left -= H) this.sim(); for (let i = 0; i < TAIL; i++) this.put(i, p[TAIL * 3], p[TAIL * 3 + 1], p[TAIL * 3 + 2]);
      const e = 1 - (this.t - 1.1) / .8; this.mat.opacity = this.beads.material.opacity = clamp(e, 0, 1); if (e <= 0) { this.off(); return; } this.root(1);
    }
    this.skin(cam);
  }
  tail() { const o = this.o, p = this.p, f = this.fix; for (let i = 0; i < TAIL; i++) { for (let c = i * 3, e = c + 3; c < e; c++) { const v = (p[c] - o[c]) * .985; o[c] = p[c]; p[c] += v; } p[i * 3 + 1] -= 12 * H * H; } for (let it = 0; it < 6; it++) for (let i = TAIL - 1; i >= 0; i--) { const a = i * 3, b = a + 3, x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2], d = Math.hypot(x, y, z) || 1e-4; if (d > .23) { const k = .23 / d; p[a] = p[b] + x * k; p[a + 1] = p[b + 1] + y * k; p[a + 2] = p[b + 2] + z * k; } } }
  // where it is glued the thread frays into roots, and they lean the way it pulls
  root(g) { const p = this.p, i = (N - 3) * 3, d = V(p[i], p[i + 1], p[i + 2]).sub(this.to), l = d.length(); if (l < .01) d.copy(this.nrm); else d.divideScalar(l); if (d.dot(this.nrm) < .15) d.addScaledVector(this.nrm, .3).normalize(); const k = g ? .5 + .6 * g + .3 * Math.sin(g * Math.PI) : .001, x = Math.abs(this.nrm.y) > .9 ? V(1) : V().copy(UP).cross(this.nrm).normalize(), y = this.nrm.clone().cross(x); this.M.makeBasis(x.multiplyScalar(k), y.multiplyScalar(k), d.multiplyScalar(1.5 * (g ? 1 : .001))).setPosition(this.to); this.roots.matrix.copy(this.M); this.roots.matrixWorldNeedsUpdate = true; }
  skin(cam) {
    const p = this.p, a0 = this.state === 'on' ? 0 : TAIL; let k = 0; const T = V(), A = V(1), B = V(), M = new THREE.Matrix4();
    for (let i = 0; i <= N; i++) {
      const q = Math.max(a0, i), a = Math.max(a0, q - 1) * 3, b = Math.min(N, q + 1) * 3, c = q * 3; T.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]).normalize(); A.copy(T).cross(Math.abs(T.y) > .95 ? V(1) : UP).normalize(); B.copy(T).cross(A); const x = p[c], y = p[c + 1], z = p[c + 2], w = clamp(Math.hypot(x - cam.x, y - cam.y, z - cam.z) * .0021, .027, .16) * (q < TAIL ? .35 + .65 * q / TAIL : 1);
      for (let j = 0; j < RAD; j++) { const e = j / RAD * 6.283, r = w * (1 + .30 * Math.cos(2 * e + i * 1.5)), u = Math.cos(e), v = Math.sin(e), nx = A.x * u + B.x * v, ny = A.y * u + B.y * v, nz = A.z * u + B.z * v; this.nor[k] = nx; this.pos[k++] = x + nx * r; this.nor[k] = ny; this.pos[k++] = y + ny * r; this.nor[k] = nz; this.pos[k++] = z + nz * r; }
    }
    const G = this.mesh.geometry.attributes; G.position.needsUpdate = G.normal.needsUpdate = true;
    for (let b = 0; b < BEADS; b++) { const f = TAIL + ((b + .5) / BEADS + this.t * .02) % 1 * MAIN, i = Math.min(N - 1, f | 0), u = f - i, c = i * 3, x = p[c] + (p[c + 3] - p[c]) * u, y = p[c + 1] + (p[c + 4] - p[c + 1]) * u, z = p[c + 2] + (p[c + 5] - p[c + 2]) * u, w = clamp(Math.hypot(x - cam.x, y - cam.y, z - cam.z) * .0021, .027, .16) * (1.6 + .4 * Math.sin(b * 4.1 + this.t * 6)); M.makeScale(w, w * 1.25, w).setPosition(x, y, z); this.beads.setMatrixAt(b, M); } this.beads.instanceMatrix.needsUpdate = true;
  }
}
/** What the hero holds: a few strands, so that the old one still falls while the next one flies. */
export class Thread {
  constructor(scene, tint = '#7ff5e2') { shared(); this.S = [0, 1, 2].map(() => new Strand(scene, tint)); this.c = this.S[0]; }
  get state() { return this.c.state; } get to() { return this.c.to; } get flash() { return this.c.flash; } get all() { return this.S.flatMap(s => s.all); }
  fire(from, to, normal) { this.c.release(); this.c = this.S.find(s => s.state === 'off') || this.S.slice().sort((a, b) => b.t - a.t)[0]; this.c.fire(from, to, normal); }
  release() { this.c.release(); }
  off() { for (const s of this.S) s.off(); }
  update(dt, from, tension, cam, pins) { dt = Math.min(dt, .05); for (const s of this.S) s.update(dt, from, tension, cam, s === this.c ? pins : null); }
}
