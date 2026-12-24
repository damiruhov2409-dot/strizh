// Officers on foot: they guard the prison, run after you when you misbehave, shoot stun darts and swing their fists.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups } from './city.js';
import { Citizen } from './citizen.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), damp = (k, dt) => 1 - Math.exp(-k * dt), r = Math.random, turn = a => Math.atan2(Math.sin(a), Math.cos(a)), UP = V(0, 1, 0);
const GUN = (() => { let g; return () => { if (g) return g; g = new THREE.Group(); const m = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .45, metalness: .3, ...o }), b = (w, h, d, x, y, z, mt, rx = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 1, 1, 1), mt); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; g.add(q); }, K = m('#1c2024'), Y = m('#f2b52c', { roughness: .5, metalness: 0 }); b(.032, .042, .19, 0, .028, .05, K); b(.034, .028, .10, 0, .058, .06, Y); b(.030, .105, .045, 0, -.042, -.012, K, .22); b(.040, .040, .035, 0, .030, .150, Y); b(.012, .012, .02, 0, .032, .172, m('#7fe6ff', { emissive: '#4fd0ff', emissiveIntensity: 2 })); return g; }; })();
export class Cop extends Citizen {
  constructor(W, i) { super(W, i % 3 === 2 ? 'copf' : 'cop', W.city.blocks[0], i); this.law = true; this.hp = 3; this.fire = 1; this.aimT = 0; this.stuck = 0; this.punch = 0; this.post = null; this.on = false; this.arm(); this.off(); }
  arm() { const A = this.a; A.play('aim', 0); A.mixer.update(0); A.root.position.set(0, 0, 0); A.root.rotation.set(0, 0, 0); A.root.updateMatrixWorld(true); const h = A.bones.handR, w = A.bones.forearmR.getWorldPosition(V()), p = h.getWorldPosition(V()), g = GUN().clone(), f = p.clone().sub(w).normalize(); const M = new THREE.Matrix4().makeTranslation(p.x + .012, p.y + .035, p.z + .085); M.premultiply(new THREE.Matrix4()); g.applyMatrix4(new THREE.Matrix4().copy(h.matrixWorld).invert().multiply(M)); h.add(g); this.gun = g; g.visible = false; A.cur = null; A.mixer.stopAllAction(); A.play('idle', 0); void f; }
  off() { this.on = false; this.put(V(0, -300 - r() * 40, 0)); this.body.setEnabled(false); this.a.root.visible = false; }
  call(p, post = null) { this.body.setEnabled(true); this.on = true; this.hp = 3; this.post = post; this.stuck = 0; this.fire = 1 + r(); this.t = r() * 9; this.put(p.clone().setY(p.y + .9), post ? post.yaw : r() * 6); this.out = 0; }
  knock(vel) { if (this.a.rag) return; this.hp--; super.knock(vel); }
  see(hero) { const o = this.pos.clone().add(V(0, .6, 0)), d = hero.pos.clone().sub(o), l = d.length(); return l < 46 && !this.w.castRay(new RAPIER.Ray(o, d.divideScalar(l)), l - .8, true, undefined, groups(0xffff, G.WORLD)); }
  step(dt, hero, near) {
    if (!this.on) return; const A = this.a, W = this.W; this.t += dt; if (this.down(dt)) { this.flee = 0; this.mood = 0; return; }
    const t = this.body.translation(), lv = this.body.linvel(); this.pos.set(t.x, t.y, t.z); this.punch -= dt; this.fire -= dt; if (this.pos.y < -4) { this.off(); return; } const to = hero.pos.clone().sub(this.pos), up = to.y; to.y = 0; const d = to.length(), hunt = W.heat > 0 && !A.rec && this.hp > 0 && hero.state !== 'rag' && !hero.dead; let want = 0, dir = V();
    if (this.hp <= 0) { this.out += dt; if (this.out > 9 && d > 12 || this.out > 25) { this.off(); return; } }
    else if (this.daze > 0) { this.daze -= dt; this.aimT = 0; this.punch = -.2; }
    else if (this.post && (W.heat <= 0 || d > 70)) { const p = V().copy(this.post.p).sub(this.pos).setY(0); if (p.length() > .5) { dir = p.normalize(); want = 1.5; } this.stuck = 0; }
    else if (hunt) {
      if ((this.lookT = (this.lookT || 0) - dt) < 0) { this.lookT = .25; this.sees = this.see(hero); } if (this.sees) { W.seen = 1; if (d < 1.7 && Math.abs(up) < 1.3 && this.punch < -.5) { this.punch = .6; this.did = 0; } if (this.fire < 0 && d > 3) { this.aimT = 1.05; this.fire = W.diff.fire * (1.1 + r() * .7); this.shot = 0; } }
      const keep = up > 3 ? 13 : this.sees && this.t % 9 < 4 ? 8 : 1.35; if (d > keep && this.aimT <= 0 && this.punch < 0) { dir = to.clone().divideScalar(d); want = d > 5 ? 5.2 : 3.4; }
    } else if (W.heat <= 0 && !this.post) { dir = to.clone().negate().normalize(); want = 1.5; if (d > 55 || this.t > 40 && !this.a.root.visible) { this.off(); return; } }
    if (this.aimT > 0) { this.aimT -= dt; if (this.aimT < .62 && !this.shot) { this.shot = 1; const o = this.pos.clone().add(V(0, .55, 0)).addScaledVector(V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), .75), s = 25, T = o.distanceTo(hero.pos) / s, aim = hero.pos.clone().addScaledVector(hero.v, T * (.25 + .2 * W.diff.i)).sub(o).normalize(); aim.x += (r() - .5) * .07; aim.y += (r() - .5) * .07; W.drones.shoot(o, aim, s, .55, '#7fe0ff'); } }
    if (this.punch > 0 && this.punch < .42 && !this.did) { this.did = 1; if (d < 2.1 && Math.abs(up) < 1.4) { hero.damage(W.diff.dmg * .7, to.clone().normalize()); W.snd.play('hit'); } }
    if (want) { // walk round walls: feel ahead, slide along them
      const o = this.pos.clone().add(V(0, -.2, 0)), ray = q => this.w.castRay(new RAPIER.Ray(o, q), 1.5, true, undefined, groups(0xffff, G.WORLD | G.CAR)); this.side = this.side || (r() < .5 ? 1 : -1); if ((this.turnT = (this.turnT || 0) - dt) < 0) { this.turnT = .14; let k = 0; for (; k < 6; k++) { const q = dir.clone().applyAxisAngle(UP, this.side * k * .5); if (!ray(q)) break; } this.bend = k === 6 ? 0 : this.side * k * .5; } dir.applyAxisAngle(UP, this.bend || 0);
      for (const c of near) if (c !== this) { const x = this.pos.x - c.pos.x, z = this.pos.z - c.pos.z, l = Math.hypot(x, z); if (l < 1.3 && l > .01) { dir.x += x * (1.3 - l) / l; dir.z += z * (1.3 - l) / l; } } dir.normalize(); this.v.lerp(dir.multiplyScalar(want), damp(6, dt)); this.stuck = Math.hypot(lv.x, lv.z) < .7 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.2) { this.stuck = 0; this.side *= -1; this.lost = (this.lost || 0) + 1; if (this.lost > 3 && !this.post) { this.lost = 0; this.off(); return; } }
    } else this.v.lerp(V(), damp(9, dt));
    this.body.setLinvel({ x: this.v.x, y: lv.y, z: this.v.z }, true); const f = this.aimT > 0 || this.punch > 0 || hunt && want < 1 ? Math.atan2(to.x, to.z) : this.v.length() > .3 ? Math.atan2(this.v.x, this.v.z) : this.post ? this.post.yaw : this.yaw; this.yaw += turn(f - this.yaw) * damp(9, dt);
  }
  clip() { const s = this.v.length(); if (this.hp <= 0) return ['dizzy', .4]; if (this.punch > 0) return [this.t % 2 < 1 ? 'punch' : 'hook', .08]; if (this.aimT > 0) return ['aim', .15]; if (s > 2.2) return ['run', .2, s / 3.1]; if (s > .25) return ['walk', .25, Math.min(1.8, Math.max(.6, s))]; return [this.W.heat > 0 ? 'stance' : 'guard', .3]; }
  mind() { return { fear: 0, pain: this.a.rag || this.hp <= 0 ? .8 : 0, smile: 0, angry: this.W.heat > 0 ? .8 : .1, talk: 0 }; }
  render(dt, frame, hero, frustum, cam) { if (!this.on) return; this.gun.visible = this.W.heat > 0 && this.hp > 0 && !this.a.rag; super.render(dt, frame, hero, frustum, cam); }
}
/** The whole force: how many are on the street depends on how angry the city is. */
export class Police {
  constructor(W, n) { this.W = W; this.list = Array.from({ length: n }, (_, i) => new Cop(W, i)); this.wait = 0; const c = W.city.prison.guards; this.posts = c.posts.slice(0, Math.round(n * .7)).map(([p, yaw]) => ({ p, yaw })); this.doors = c.doors; }
  get out() { return this.list.filter(c => c.on); }
  update(dt, level) {
    const W = this.W, H = W.hero, S = W.city.prison, near = S.live && S.near(H.pos, 40); this.wait -= dt;
    for (const p of this.posts) if (near && (!p.c || !p.c.on || p.c.post !== p)) { if (p.gone > 0) { p.gone -= dt; continue; } const c = this.list.find(c => !c.on); if (c && !level) { p.c = c; c.call(p.p, p); } } else if (!near && p.c?.on && p.c.post === p) { p.c.off(); p.c = null; } else if (p.c?.on && p.c.hp <= 0) p.gone = 40;
    if (!level || this.wait > 0 || H.state === 'rag') return; const want = [0, 2, 3, 5, 6, 8][level], on = this.list.filter(c => c.on && !c.post && c.hp > 0).length; if (on >= want) return; const c = this.list.find(c => !c.on); if (!c) return; this.wait = 1.6; if (near && S.near(H.pos, -5)) { const L = this.doors.filter(p => { const d = p.distanceTo(H.pos); return d > 13 && d < 130; }).sort((a, b) => a.distanceTo(H.pos) - b.distanceTo(H.pos)), v = W.cam.getWorldDirection(V()), p = L.find(p => p.clone().sub(W.cam.position).normalize().dot(v) < .5) || L[(r() * Math.min(3, L.length)) | 0]; if (p) c.call(p); return; } const b = W.city.nearBlock(H.pos.x, H.pos.z, 26, 62); if (!b) return; c.b = b; const L = Array.from({ length: 10 }, () => c.path(r() * 280)).filter(p => Math.hypot(p.x - H.pos.x, p.z - H.pos.z) > 22), p = L.find(p => { const d = p.clone().sub(W.cam.position); return d.dot(W.cam.getWorldDirection(V())) < 0 || d.length() > 45; }) || L[0]; if (p) c.call(p.setY(.2));
  }
}
