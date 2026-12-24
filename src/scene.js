// Story people in flesh and blood: where they wait, how a talk with them is filmed, and the opening film.
import * as THREE from 'three';
import { V, UP, side, wrap, damp } from './boss.js';
import { Actor } from './actor.js';
import { dress } from './people.js';
import { mouth, face } from './citizen.js';

/** Nothing between the camera and the one it looks at. */
export function clearView(W, c) { const d = c.p.clone().sub(c.l), l = d.length(), w = W.drones.wall(c.l, d.divideScalar(l), l); if (w !== null) c.p.lerp(c.l, 1 - Math.max(.3, w - .2) / l); }
/** A close-up: c = {p, l, fov}, a is filmed, f is where he looks, s is the side the camera stands on, t seconds since the cut. */
export function closeup(W, c, a, f, s, t, far = 1.7) { const h = a.bones.head.getWorldPosition(V()).add(V(0, .07, 0)), k = Math.min(1, t * .12); c.p.copy(h).addScaledVector(f, far - k * .25).addScaledVector(s, .55).add(V(0, .03, 0)); c.l.copy(h).addScaledVector(s, -.16).add(V(0, -.09, 0)); c.fov = 33; clearView(W, c); }

const BODY = { M: 'mira', S: 'sam', A: 'ada', J: 'soykaface', K: 'crane', B: 'kuvalda', Z: 'volt', T: 'bastion', P: 'pomeha' }, SIZE = { B: 1.2, Z: 1.05, T: 1.12 }, MOOD = { M: { smile: .35 }, S: { smile: .25 }, A: { smile: .3 }, J: { smile: .12 }, K: { angry: .3 } }, DIR = { base: V(0, 0, 1), clock: V(1), studio: V(-1), tower: V(0, 0, 1), garden: V(-1), pier: V(0, 0, -1), fun: V(0, 0, 1), beach: V(0, 0, 1), statue: V(0, 0, 1), station: V(0, 0, 1), hospital: V(0, 0, 1), docks: V(0, 0, 1) }, ROW = [[0], [-.34, .34], [-.56, 0, .56], [-.78, -.27, .27, .78], [-1, -.5, 0, .5, 1]], TINT = { S: { hair: new THREE.Color('#b3afa8') } };
/** What they say when nothing happens. */
const CHAT = {
  M: ['Стриж, на линии. Точнее, на крыше.', 'Семнадцать звонков за утро. Один просил передать кота.', 'Кофе? Он ужасный, зато его много.', 'Видела сверху, как ты приземлился. Восемь из десяти.', 'Если увидишь рыжего кота с адресом на ошейнике, это наш заказ.'],
  S: ['Часы не спешат. Это все остальные опаздывают.', 'Нить держит за стену. Нет стены рядом, нет и полёта.', 'Шестерёнка крутится сто лет и ни разу не жаловалась.', 'Смола опять липнет к рукам. Значит, хорошая.', 'Не вставай на парапет. Ну вот, встал.'],
  A: ['Ада, «Эфир 7». Для тебя просто Ада.', 'Опять скажут, что я снимаю только тебя. А кого ещё, голубей?', 'Крыша, ветер, солнце. Лучшая студия на острове.', 'Один вопрос: ты хоть иногда ходишь пешком?', 'Рейтинг хороший. Когда ты падаешь, ещё лучше.'],
  J: ['Медленно летаешь. Но уже лучше.', 'Оранжерея тихая. Поэтому я здесь.', 'Хочешь реванш? Встань у красной метки.', 'Нить у меня та же. Почерк другой.', 'Я больше не работаю на «Вертикаль». Но костюм оставила.'],
  K: ['Выпустите меня, и я сделаю вид, что мы не знакомы.', 'Здесь нет вида. Совсем. Это пытка.', 'Я писал жалобу на еду. На двенадцати листах.', 'Небо… Оно хоть ещё на месте?', 'Мой адвокат тоже боится высоты.'],
};

export class Cast {
  constructor(W) { this.W = W; this.list = []; this.scene = null; this.t = 0; this.run = 0; }
  async add(k, at, i, n, extra = {}) {
    const W = this.W, g = await W.load(BODY[k]), p = extra.p || W.city.places[at], d = extra.d || DIR[at], q = extra.p ? p.clone() : V(p.x, p.y, p.z).addScaledVector(d.clone().applyAxisAngle(UP, ROW[n - 1][i]), 2.3), a = new Actor(g, W.scene); dress(a.model, g.person.T, TINT[k]); if (SIZE[k]) a.grow(SIZE[k]); a.detail(1); a.root.visible = false; a.play('idle', 0); a.mixer.update(Math.random() * 3);
    const o = { k, at, a, p: q, r: .5, home: V(p.x, p.y, p.z), yaw: extra.p ? Math.atan2(d.x, d.z) : Math.atan2(p.x - q.x, p.z - q.z), on: false, wave: 0, met: false, ...extra }; a.root.position.copy(q); a.root.rotation.y = o.yaw; W.compile(a.root); return o;
  }
  /** Everybody who is needed in this mission goes to his place. */
  async gather(steps) {
    const run = ++this.run, want = []; steps.forEach((S, i) => { if (S.k === 'say' && S.at) [...S.with].forEach((k, j, L) => { let o = want.find(o => o.k === k && o.at === S.at); if (!o) want.push(o = { k, at: S.at, i: j, n: L.length, m: [] }); o.m.push(i); }); });
    for (const o of this.list) { const w = want.find(w => w.k === o.k && w.at === o.at); o.m = w?.m || []; if (w) w.has = true; } for (const w of want) if (!w.has) { const o = await this.add(w.k, w.at, w.i, w.n, { m: w.m }); if (run !== this.run) { this.W.scene.remove(o.a.root); return; } this.list.push(o); } this.steps = steps;
  }
  /** The free city: everyone at home, Crane behind bars. */
  async live() { const C = this.W.city.prison?.cells?.[7]; for (const [k, at] of [['M', 'base'], ['S', 'clock'], ['A', 'studio'], ['J', 'garden']]) { const p = this.W.city.places[at], d = DIR[at], r = p.roof?.f, q = r ? V(p.roof.x + r.x - r.w * .72, p.y, p.roof.z + r.z + r.d * .7) : V(p.x, p.y, p.z).addScaledVector(d, 2.3); this.list.push(await this.add(k, at, 0, 1, { p: q, d: d.clone().negate(), m: [0], free: true })); } if (C) this.list.push(await this.add('K', 'prison', 0, 1, { p: C.clone().add(V(-.5, 0, 1.15 * (Math.sign(this.W.city.prison.pos.z - C.z) || 1))), d: V(0, 0, Math.sign(this.W.city.prison.pos.z - C.z) || 1), m: [0], free: true })); }
  /** Is he there at step s: a talk is still ahead and no fight with a boss before it. */
  due(o, s) { if (o.free) return this.W.duel?.D.at !== o.at || this.W.duel.state === 'wait' || this.W.duel.state === 'load'; for (const m of o.m) if (m >= s && !this.steps.slice(s, m).some(S => S.k === 'duel' || S.k === 'titan' || S.k === 'giant')) return true; return false; }
  near() { const h = this.W.hero.pos; return this.scene ? null : this.list.find(o => o.free && o.a.root.visible && Math.hypot(o.p.x - h.x, o.p.z - h.z) < 2.6 && Math.abs(o.p.y + .9 - h.y) < 1.6); }
  chat(o) { const L = CHAT[o.k], i = o.said = ((o.said ?? Math.floor(Math.random() * L.length)) + 1) % L.length; this.W.ui.talk([[this.names[o.k][0], this.names[o.k][1], L[i]]]); o.talk = 1; }
  /** Film the talk. Returns false while somebody is still on the way. */
  start(S, lines, done) {
    const W = this.W, H = W.hero, L = [...S.with].map(k => this.list.find(o => o.k === k && o.at === S.at)); if (L.some(o => !o) || H.state === 'rag' || H.a.rec || H.state === 'dive' || H.car) return false; W.letGo(); const p = W.city.places[S.at], d = DIR[S.at], here = V(p.x, p.y, p.z); for (const o of L) { o.a.root.visible = o.on = o.met = true; }
    H.pull.release(); H.place(here, Math.atan2(d.x, d.z)); H.v.set(0, 0, 0); H.body.setLinvel(V(), true); W.C.yaw = Math.atan2(d.x, d.z); W.C.pitch = -.08; this.scene = { S, L, t: 0, cut: 0, who: undefined, d, s: side(d), done, c: { p: V(), l: V(), fov: 40 } }; W.view = this.scene.c; W.ui.talk(lines, () => { if (this.scene) this.scene.ok = true; }); return true;
  }
  /** The first minute of the story: the island at dawn, the avenue, the roof. */
  film(lines, done) { const W = this.W, p = W.city.places.base; W.hero.place(V(p.x - 17, p.y, p.z + 6), 2); W.hero.v.set(0, 0, 0); W.C.yaw = 2; W.C.pitch = -.1; this.scene = { film: 1, t: 0, done, c: { p: V(), l: V(), fov: 50 }, o: V(p.x, p.y, p.z) }; W.view = this.scene.c; W.ui.talk(lines, () => { if (this.scene) this.scene.ok = true; }); }
  shots(q, dt) {
    const W = this.W, H = W.hero, c = q.c; q.t += dt; q.cut += dt;
    if (q.film) {
      const t = q.t, A = 6.6, B = 12.8, e = x => x * x * (3 - 2 * x), h = H.a.root.position; c.far = t < B;
      if (t < A) { const k = t / A; c.p.set(64 - 40 * k, 88 - 24 * k, 505 - 160 * k); c.l.set(4, 118, -468); c.fov = 46; }
      else if (t < B) { const k = (t - A) / (B - A); c.p.set(52, 4 + 30 * e(k), 40 - 150 * k); c.l.set(52, 12 + 34 * k, -300); c.fov = 62; }
      else { const k = e(Math.min(1, (t - B) / 8)), a = 2.95 - k * .85, r = 4.6 - k * 1.7; c.p.copy(h).add(V(Math.sin(a) * r, 1.05 - k * .15, Math.cos(a) * r)); c.l.copy(h).add(V(0, 1.02 + k * .14, 0)); c.fov = 42; }
    }
    else { const who = W.ui.line?.who; if (who !== q.who) { q.who = who; q.cut = 0; q.n = (q.n || 0) + 1; } const m = q.L[0], o = q.L.find(o => this.names[o.k][0] === who); if (q.t < 2.1 && q.L.length > 1) { const k = q.t / 2.1; c.p.copy(H.a.root.position).addScaledVector(q.d, -1.9 + k * .3).addScaledVector(q.s, 1.15 - k * .2).add(V(0, 1.82, 0)); c.l.copy(q.L[1].a.root.position).add(V(0, 1.1, 0)); c.fov = 40; clearView(W, c); } else if (q.t < 2.1) { const k = q.t / 2.1, mid = H.a.root.position.clone().lerp(m.a.root.position, .5); c.p.copy(mid).addScaledVector(q.s, 4 - k * .5).addScaledVector(q.d, -.6).add(V(0, 1.55, 0)); c.l.copy(mid).add(V(0, 1.12, 0)); c.fov = 38; clearView(W, c); } else if (o) closeup(W, c, o.a, V(Math.sin(o.a.root.rotation.y), 0, Math.cos(o.a.root.rotation.y)), q.s, q.cut, 1.55); else closeup(W, c, H.a, q.d, q.s, q.cut, 1.75); }
    if (q.ok) { this.scene = null; W.view = null; q.done(); }
  }
  render(dt) {
    this.t += dt; const W = this.W, H = W.hero, cam = W.cam.position, s = W.save.step, war = W.drones.alive(d => !d.police).length > 0 || W.duel?.state === 'fight', line = W.ui.line?.who;
    for (const o of this.list) {
      const on = this.scene?.L?.includes(o) || this.due(o, s), A = o.a, far = o.p.distanceTo(cam); if (on !== o.on && (on || far > 50 || W.view || W.duel)) o.on = on; A.root.visible = o.on && far < 260; if (!A.root.visible) continue; const h = H.pos, gap = o.p.distanceTo(h), speak = line === this.names[o.k][0] && (this.scene?.L?.includes(o) || o.talk && gap < 9); if (!line) o.talk = 0;
      if (!o.hi && gap < 26 && gap > 6 && !war && !this.scene) { o.hi = 1; o.wave = 2.4; } if (gap > 80) o.hi = 0; o.wave -= dt; const clip = this.scene || speak ? speak ? 'talk' : 'idle' : war ? o.k === 'J' ? 'stance' : 'cower' : o.wave > 0 ? 'wave' : 'idle'; A.play(clip, .35); let y = o.yaw; if (gap < 9 && !this.scene) y = Math.atan2(h.x - o.p.x, h.z - o.p.z); A.root.rotation.y += wrap(y - A.root.rotation.y) * damp(3, dt);
      const q = this.scene, film = q?.L?.includes(o) && speak; face(A, far, dt, { talk: speak ? mouth(this.t) : 0, fear: war && o.k !== 'J' ? .7 : 0, ...MOOD[o.k] }); A.animate(dt); A.face(dt, film ? q.c.p.clone().lerp(h.clone().add(V(0, .7, 0)), .45) : gap < 12 ? h.clone().add(V(0, .7, 0)) : null);
    }
    if (this.scene) this.shots(this.scene, dt);
  }
  off() { this.scene = null; for (const o of this.list) this.W.scene.remove(o.a.root); this.list = []; }
}
