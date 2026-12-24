// Free-world chaos: crimes raise the heat, patrols hunt you down, prison can be broken in and out.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, groups } from './city.js';
import { someone, face } from './citizen.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r = Math.random;
export class Mayhem {
  constructor(W) {
    this.W = W; this.heat = 0; this.quiet = 0; this.wait = 0; this.stars = 0; this.free = 0; const P = W.city.prison; this.P = P;
    this.inmates = P.cells.filter((_, i) => i % 2 === 0).map((c, i) => { const a = someone(W, i % 2 ? 'inmate2' : 'inmate', { tone: ['#ffffff', '#f3e2d4', '#fff6ee'][i % 3] }); a.root.position.copy(c); a.play('idle', 0); a.mixer.update(r() * 4); return { a, c: c.clone(), pos: c.clone(), out: false, v: V(), yaw: r() * 6, t: 0 }; });
  }
  crime(n, text) { const W = this.W; if (W.save.mode === 'story' && !W.save.done) return; const b = this.level; this.heat = Math.min(100, this.heat + n); this.quiet = 0; W.save.stat.chaos += n; if (text) W.ui.toast(text); if (this.level > b) { W.snd.play('alarm'); W.ui.toast(['', 'Тебя заметили', 'Патруль уже в воздухе', 'Объявлен розыск', 'Весь остров ищет тебя', 'Город на ушах'][this.level]); } }
  get level() { return this.heat <= 0 ? 0 : Math.min(5, Math.ceil(this.heat / 20)); }
  panic(p, rad = 26) { for (const c of this.W.crowd) if (c.pos.distanceTo(p) < rad && !c.a.rag) c.flee = 5 + r() * 5; }
  smash(p, rad, dir, pow) { const n = this.P.smash(p, rad, dir, pow); if (n) { this.W.snd.play('crash'); this.W.drones.burst(p, 20); this.crime(9, this.P.broken === n ? 'Стена тюрьмы проломлена' : ''); this.panic(p, 60); } return n; }
  jail() { const W = this.W; W.drones.clear(d => d.police); this.heat = 0; this.wait = 6; this.P.rebuild(); this.reset(); const c = this.P.cells[[1, 3, 5, 9, 11][(r() * 5) | 0]]; W.hero.hp = 100; W.hero.place(c.clone().add(V(0, .1, 0)), c.z < this.P.pos.z ? 0 : Math.PI); W.C.yaw = c.z < this.P.pos.z ? 0 : Math.PI; W.ui.banner('Ты за решёткой', 'Бей по стене левой кнопкой мыши и беги'); }
  reset() { for (const o of this.inmates) { o.out = false; o.t = 0; o.pos.copy(o.c); o.a.root.visible = true; } this.free = 0; }
  update(dt) {
    const W = this.W, H = W.hero; W.heat = this.heat; const pol = W.drones.alive(d => d.police), seen = !!W.seen || pol.some(d => d.sees && d.pos.distanceTo(H.pos) < 60); W.seen = 0; if (this.heat > 0) { this.quiet = seen ? 0 : this.quiet + dt; if (this.quiet > 9) { this.heat = Math.max(0, this.heat - 4.5 * dt); if (!this.heat) { W.ui.toast('Патруль потерял след'); W.drones.clear(d => d.police); } } }
    const L = this.level; if (L !== this.stars) { this.stars = L; W.ui.stars(L); } this.wait -= dt; if (L > (H.pos.y > 25 ? 0 : 1) && this.wait < 0 && pol.length < L * 1.4 && H.state !== 'rag') { this.wait = 4.2 - L * .45; const a = r() * 6.283, p = H.pos.clone().add(V(Math.sin(a) * 70, 30, Math.cos(a) * 70)); W.drones.spawn(L > 2 && r() < .3 ? 'heavy' : 'magpie', p, { police: true, onDead: () => this.crime(7) }); }
    // prisoners make a run for it as soon as there is a hole
    const P = this.P, near = Math.hypot(P.pos.x - H.pos.x, P.pos.z - H.pos.z) < 200; for (const o of this.inmates) {
      o.a.root.visible = near && !o.gone; if (!near) continue; if (!o.out && P.broken) { const hole = P.bricks.find(b => b.free && Math.hypot(b.x - o.c.x, b.z - o.c.z) < 5.5); if (hole) { o.out = true; o.gone = false; this.free++; this.crime(4, `Заключённый на свободе: ${this.free} из ${this.inmates.length}`); const s = Math.sign(P.pos.z - o.c.z); o.way = [V(o.c.x, .2, o.c.z + s * 6.5), V(P.pos.x, .2, P.pos.z), V(P.pos.x + (r() < .5 ? -1 : 1) * 27, .2, P.pos.z + (r() - .5) * 10)]; o.k = 0; } }
      if (o.out && !o.gone) { o.t += dt; const wall = o.k >= 3 && P.bricks.find(b => b.free && Math.abs(Math.abs(b.x - P.pos.x) - 33) < 1.5 || b.free && Math.abs(Math.abs(b.z - P.pos.z) - 23) < 1.5); let to = o.way[o.k]; if (o.k >= 3) to = wall ? V(b2(wall.x, P.pos.x, 40), .2, b2(wall.z, P.pos.z, 32)) : V(o.pos.x, .2, o.pos.z); const d = to.clone().sub(o.pos).setY(0), l = d.length(); if (l < .8) { if (o.k < 3) o.k++; else if (wall) { o.gone = true; o.a.root.visible = false; } } else { d.divideScalar(l); o.pos.addScaledVector(d, 4 * dt); o.yaw = Math.atan2(d.x, d.z); } }
    }
    function b2(v, c, lim) { return Math.abs(v - c) > lim * .6 ? c + Math.sign(v - c) * (Math.abs(v - c) + 14) : v; }
    if (P.broken && Math.hypot(P.pos.x - H.pos.x, P.pos.z - H.pos.z) > 420) { P.rebuild(); this.reset(); for (const o of this.inmates) o.gone = false; }
  }
  render(dt) { for (const o of this.inmates) if (o.a.root.visible) { o.last ||= o.pos.clone(); const run = o.out && o.pos.distanceTo(o.last) > .001; o.last.copy(o.pos); const d = o.pos.distanceTo(this.W.cam.position); face(o.a, d, dt, { smile: this.P.broken ? .9 : 0, angry: this.P.broken ? 0 : .5 }); o.a.play(run ? 'run' : this.P.broken && !o.out ? 'cheer' : 'idle', .2, run ? 1.3 : 1); o.a.root.position.copy(o.pos); o.a.root.rotation.y = o.out ? o.yaw : o.c.z < this.P.pos.z ? 0 : Math.PI; o.a.animate(dt); o.a.face(dt, this.W.hero.pos); } }
}
