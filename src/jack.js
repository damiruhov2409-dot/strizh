// Taking a car: run to the door, throw the driver out or break the window, get in, away.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, UP = V(0, 1), pick = L => L[(Math.random() * L.length) | 0], FOOT = .15;
const CRY = ['Эй! Это моя машина!', 'Вернись! Там мои покупки!', 'Ты же герой! Ты должен помогать!', 'Полиция! Птица угнала мою тачку!', 'Я только вчера её помыл!', 'Да чтоб у тебя бензин кончился!'];
export class Jack {
  constructor(W, o) {
    this.W = W; this.o = o; this.on = null; const g = this.g = new THREE.Group(); this.hinge = new THREE.Group(); this.skin = new THREE.MeshStandardMaterial({ color: '#888', roughness: .35, metalness: .35 }); const box = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = true; this.hinge.add(q); }, dark = new THREE.MeshStandardMaterial({ color: '#0c1114', roughness: .15, metalness: .3 });
    box(.07, .60, 1.04, 0, .30, -.52, this.skin); box(.03, .40, .90, 0, .80, -.52, dark); box(.05, .05, 1.0, 0, 1.0, -.52, this.skin); box(.05, .42, .06, 0, .80, -1.0, this.skin); box(.10, .035, .15, 0, .50, -.90, dark); this.hole = new THREE.Mesh(new THREE.BoxGeometry(.02, .98, 1.0), new THREE.MeshBasicMaterial({ color: '#050708' })); g.add(this.hinge, this.hole); g.visible = false; W.scene.add(g);
  }
  /** The other side when a wall is in the way. */
  side(c) { const o = V(c.x, c.y + .3, c.z), l = V(Math.cos(c.r), 0, -Math.sin(c.r)); return this.W.hero.ray(o, l, c.M.W / 2 + 1.1) ? -1 : 1; }
  start(c) {
    const W = this.W, H = W.hero, T = W.city.traffic, sp = c.dyn ? c.spd || 0 : Math.abs(c.v0 ?? c.s ?? 0), own = !!c.owner && !c.parked; if (this.on || H.a.rag || H.car || c.boomed) return false; if (sp > 8 || c.k === 'bus' || H.state !== 'ground' || c.up < .6) return this.quick(c, own);
    H.detach(false); T.take(c); c.ctl = { th: 0, br: 1, st: 0, hb: 1 }; if (own) c.off |= 128; const s = this.side(c); this.on = { c, own, s, t: 0, from: H.pos.clone(), out: false, y0: H.pos.y }; H.steal = this; H.blow = H.next = null; H.col.setEnabled(false); this.skin.color.set(c.c); this.clip = 'dash'; this.rate = 1; this.f = V(Math.sin(c.r), 0, Math.cos(c.r)); const z = clamp(c.M.L * .11, .3, .8), k = clamp(c.M.H / 1.5, .9, 1.5); this.hinge.position.set(s * (c.M.W / 2 + .02), -.52, z); this.hinge.scale.setScalar(k); this.hole.position.set(s * (c.M.W / 2 - .0), -.52 + .5 * k, z - .52 * k); this.hole.scale.setScalar(k); this.place(c); return true;
  }
  /** On the move or in the air: straight in. */
  quick(c, own) { const W = this.W, H = W.hero; if (own) W.road.empty(c); if (!H.enterCar(c)) return false; this.done(c, own); return true; }
  done(c, own) { const W = this.W; W.mayhem.crime(own ? 9 : 5, own ? 'Угнана машина' : 'Машина вскрыта'); W.C.idle = 9; W.save.stat.stolen = (W.save.stat.stolen || 0) + 1; }
  place(c) { const t = c.body.translation(), q = c.body.rotation(); this.g.position.set(t.x, t.y, t.z); this.g.quaternion.set(q.x, q.y, q.z, q.w); }
  cancel() { const o = this.on, H = this.W.hero; if (!o) return; this.on = null; H.steal = null; this.g.visible = false; H.col.setEnabled(true); if (!o.out && o.own) this.W.road.empty(o.c); this.W.city.traffic.free(o.c); }
  step(dt) {
    const o = this.on, W = this.W, H = W.hero, c = o.c; o.t += dt; const t = o.t; if (H.hp <= 0 || c.boomed || !c.live) { this.cancel(); return; } c.ctl.br = 1; c.ctl.hb = 1; this.place(c); const q = this.g.quaternion, at = (x, y, z) => V(x, y, z).applyQuaternion(q).add(this.g.position), w = c.M.W / 2, z = this.hinge.position.z, stand = at(o.s * (w + .72), 0, z - .55).setY(o.y0), seat = at(o.s * .34, .12, z - .55), look = at(0, 0, z - .45).sub(stand).setY(0).normalize();
    const p = V(), A = .30, B = .56, X = o.own ? .92 : .74, E = X + .42; if (t < A) { p.lerpVectors(o.from, stand, smooth(t / A)); this.f = stand.clone().sub(o.from).setY(0); if (this.f.lengthSq() < .02) this.f = look; this.f.normalize(); this.clip = 'dash'; this.rate = 1.1; } else if (t < X) { p.copy(stand); this.f = look; this.clip = 'hook'; this.rate = 1.5; } else if (t < E) { const k = smooth((t - X) / .40); p.lerpVectors(stand, seat, k); p.y += .16 * Math.sin(k * Math.PI); this.f = V(Math.sin(c.r), 0, Math.cos(c.r)).lerp(look, 1 - k).normalize(); this.clip = 'crouch'; this.rate = 1; } else p.copy(seat);
    this.open = smooth((t - A) / .2) * (1 - smooth((t - E + .1) / .2)); this.g.visible = t > A - .05; if (!o.click && t > A) { o.click = true; W.snd.play('door'); if (!o.own) { W.snd.play('glass', .8); W.fx.spark(at(o.s * (w + .1), .45, z - .5), 22, { color: '#d5e8ea', v: 4, s: .07, life: [.4, 1], g: 14 }); this.alarm = { c, t: 8 }; } }
    if (o.own && !o.out && t > B) { o.out = true; c.off &= ~128; c.owner = 1; const parked = c.parked; c.parked = false; const m = W.road.exit(c, 'knock'); c.parked = parked; c.owner = 0; if (m) { m.guest = 0; W.blood?.splash(m.pos, look.clone().negate(), .35); W.fx.later(3.4, () => { if (!m.a.rag && !m.inside) { m.flee = 5; if (m.pos.distanceTo(H.pos) < 60 && Math.random() < .7) W.mayhem.crime(4, 'Водитель звонит в полицию'); } }); } if (!W.ui.line) W.ui.talk([['Водитель', '#ffd9a0', pick(CRY)]], () => {}); W.snd.play('hit'); }
    if (t > E - .02 && !o.shut) { o.shut = true; W.snd.play('door'); }
    H.pos.copy(p); H.v.set(0, 0, 0); H.body.setTranslation(p, true); H.body.setLinvel(H.v, true); H.state = 'ground'; H.floor = o.y0 - .9;
    if (t > E + .14) { this.on = null; H.steal = null; this.g.visible = false; H.col.setEnabled(true); H.carHue = parseInt(c.c.slice(1), 16); if (H.enterCar(c)) this.done(c, o.own); }
  }
  tick(dt) { const a = this.alarm; if (!a) return; const k = (a.t * 1.6) | 0; a.t -= dt; if (((a.t * 1.6) | 0) !== k) this.W.road.sound('horn', a.c, .8); if (a.t <= 0 || !a.c.live) this.alarm = null; }
  render() { if (!this.on) return; this.place(this.on.c); this.hinge.rotation.y = -1.2 * this.open * this.on.s; this.hole.visible = this.open > .06; }
}
