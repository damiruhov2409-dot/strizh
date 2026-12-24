// Free-world chaos: crimes raise the heat, patrols hunt you down, and in the end there is the prison (jail.js).
import * as THREE from 'three';
import { Jail } from './jail.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r = Math.random;
export class Mayhem {
  constructor(W, size) {
    this.W = W; this.heat = 0; this.quiet = 0; this.wait = 0; this.stars = 0; this.P = W.city.prison; W.jail = this.house = new Jail(W, size);
  }
  crime(n, text) { const W = this.W; if (W.save.mode === 'story' && !W.save.done && !W.story?.rest || this.truce) return; const b = this.level; this.heat = Math.min(100, this.heat + n); this.quiet = 0; W.save.stat.chaos += n; if (text) W.ui.toast(text); if (this.level > b) { W.snd.play('alarm'); W.ui.toast(['', 'Тебя заметили', 'Патруль уже в воздухе', 'Объявлен розыск', 'Весь остров ищет тебя', 'Город на ушах'][this.level]); } }
  get level() { return this.heat <= 0 ? 0 : Math.min(5, Math.ceil(this.heat / 20)); }
  panic(p, rad = 26) { for (const c of this.W.crowd) if (c.pos.distanceTo(p) < rad && !c.a.rag) c.flee = 5 + r() * 5; }
  smash(p, rad, dir, pow, dmg = 9) { const was = this.P.broken, n = this.P.smash(p, rad, dir, pow, dmg), W = this.W; if (n > 0) { W.snd.play('crash'); W.fx.puff(p, 16, { color: '#b9ae99', v: 3.4, up: 1.4, s: [.5, 2.6], a: .5, life: [.7, 1.9] }); this.crime(was ? 5 : 9, was ? '' : 'Пролом в тюрьме «Камень»'); this.panic(p, 60); } else if (n < 0) { W.snd.play('thud'); W.fx.puff(p, 6, { color: '#b9ae99', v: 1.8, up: .6, s: [.2, .9], a: .5, life: [.3, .8] }); } return n; }
  jail() { this.W.drones.clear(d => d.police); this.heat = 0; this.wait = 6; for (const c of this.W.police.list) if (c.on && !c.post) c.off(); this.house.lock(); }
  update(dt) {
    const W = this.W, H = W.hero; this.truce = ['intro', 'fight', 'final', 'finish'].includes(W.duel?.state); if (this.truce && this.heat) { this.heat = 0; W.drones.clear(d => d.police); for (const c of W.police.list) if (c.on && !c.post) c.off(); W.ui.toast('Патруль отошёл: теперь у города враг покрупнее'); } W.heat = this.heat; const pol = W.drones.alive(d => d.police), seen = !!W.seen || pol.some(d => d.sees && d.pos.distanceTo(H.pos) < 60); W.seen = 0; if (this.heat > 0) { this.quiet = seen ? 0 : this.quiet + dt; const soft = W.skills?.level('shade') || 0; if (this.quiet > 9 - soft * 2.5) { this.heat = Math.max(0, this.heat - 4.5 * (1 + soft * .5) * dt); if (!this.heat) { W.ui.toast('Патруль потерял след'); W.drones.clear(d => d.police); } } }
    const L = this.level; if (L !== this.stars) { this.stars = L; W.ui.stars(L); } this.wait -= dt; if (L > (H.pos.y > 25 ? 0 : 1) && this.wait < 0 && pol.length < L * 1.4 && H.state !== 'rag') { this.wait = 4.2 - L * .45; const a = r() * 6.283, p = H.pos.clone().add(V(Math.sin(a) * 70, 30, Math.cos(a) * 70)); W.drones.spawn(L > 2 && r() < .3 ? 'heavy' : 'magpie', p, { police: true, onDead: () => this.crime(7) }); }
    this.house.update(dt);
  }
  render(dt) { this.house.draw(dt); }
}
