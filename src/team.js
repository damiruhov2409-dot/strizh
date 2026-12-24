// The team: people who once fought the hero now fight beside him. And two more who fight against him: his own shadow and the engineer who loves zero.
import * as THREE from 'three';
import { Boss, STEP, V, clamp, damp, R, side } from './boss.js';
import { BOSS } from './bosses.js';
import { lend } from './gang.js';
import { dressHero } from './people.js';
import { WHO } from './story-data.js';
const pick = L => L[(Math.random() * L.length) | 0], UP = V(0, 1), nop = () => {};
export const TEAM = { kuvalda: 'B', volt: 'Z', pomeha: 'P', bastion: 'T', exo: 'K', soyka: 'J' };

// ---------------------------------------------------------------- figures with borrowed moves
const base = n => n.replace(/^\d+_/, '');
async function figure(W, load, id, from) { const a = await load(id), b = await load(from), have = new Set(a.animations.map(c => base(c.name))); return { scene: a.scene, person: a.person || b.person, animations: [...a.animations, ...lend(a, b, n => !have.has(n))] }; }

/** The copy of the hero: faster than anybody, but it learned only what it saw. */
class Shade extends BOSS.soyka.cls {
  build() { super.build(); const m = dressHero(this.a.model, this.W.gltf.strizh.hero, 2.0); m.color.set('#5d5670'); this.u = { ...m.userData.u, uFlash: { value: new THREE.Color(0, 0, 0) } }; }
  fall(dir) { Boss.prototype.fall.call(this, dir); this.line.release(); }
  *brain() { yield* super.brain(); if (this.phase > 1 && R() < .4) yield* this.twins(); }
  /** Three of it run at once, one is real. */
  *twins() { const W = this.W, n = 3, w = .7 * this.k, L = []; this.turn(99); const c = this.lead(.2); for (let i = 0; i < n; i++) { const a = R(6.28) + i * 2.1, d = V(Math.sin(a), 0, Math.cos(a)), b = this.room(d.clone().negate(), 9, c), p = c.clone().addScaledVector(d, -b), l = b + this.room(d, 9, c); L.push({ p, d, l, m: this.note(this.fx.lane(p, d, l, 1.6, w + i * .32, '#b03cff')) }); } this.snd('glint'); this.pose('crouch', 1, .1); yield* this.wait(w); let hit = false; this.armor = true; for (const q of L) { q.m.off(); this.put(q.p); this.a.root.position.copy(q.p); this.yaw = this.a.root.rotation.y = Math.atan2(q.d.x, q.d.z); this.pose('run', 3, .03); this.tilt = .5; this.snd('swish'); this.fx.trail(() => this.pos.clone(), q.l / 46 + .05, '#b03cff', 1, .4); let h = false; yield* this.dash(this.foot().addScaledVector(q.d, q.l), 46, () => { if (!h && this.near(this.pos, 1.1)) { h = this.hurt(.8, q.d, 4); if (h) this.snd('hit'); hit ||= h; } }); yield* this.wait(.06); } this.tilt = 0; this.armor = false; this.clip = null; void W; if (!hit) yield* this.daze(2.2, 4); }
}

/** Scrap iron does what he wants. */
class Magnet extends Boss {
  build() { this.junk = []; this.orb = 0; const m = this.iron = new THREE.MeshStandardMaterial({ color: '#6a6f78', metalness: .85, roughness: .38 }); this.shape = [new THREE.BoxGeometry(.7, .5, .9), new THREE.CylinderGeometry(.3, .3, .9, 12), new THREE.BoxGeometry(1.5, .16, .5), new THREE.TorusGeometry(.42, .13, 8, 18)]; const g = this.halo = new THREE.Mesh(new THREE.TorusGeometry(.62, .05, 10, 40), new THREE.MeshStandardMaterial({ color: '#30121a', emissive: '#ff3a5a', emissiveIntensity: 2.6 })); this.fix('chest', 0, 1.5, -.26, g); for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.075, .085, .2, 14), g.material); this.fix(s > 0 ? 'handL' : 'handR', s * .28, .86, 0, b); } this.box = new THREE.BoxGeometry(2.6, 2.6, 5.2); this.boxM = new THREE.MeshStandardMaterial({ color: '#a4402e', roughness: .6, metalness: .4 }); void m; }
  gone() { for (const o of this.junk) this.W.scene.remove(o.m); this.junk = []; }
  each(dt) { this.orb += dt * (2 + this.phase * .4); this.halo.rotation.z += dt * 3; const n = this.junk.length; this.junk.forEach((o, i) => { o.t += dt; const a = this.orb + i / n * 6.283, k = Math.min(1, o.t / .7), to = V(this.pos.x + Math.sin(a) * 2.5, this.pos.y + .3 + Math.sin(a * 2 + i) * .5, this.pos.z + Math.cos(a) * 2.5); o.m.position.lerpVectors(o.from, to, k * k * (3 - 2 * k)); if (k >= 1) o.from.copy(to); o.m.rotation.x += dt * 2; o.m.rotation.y += dt * 3; if (k >= 1 && !this.over && o.m.position.distanceTo(this.H.pos) < .95) this.hurt(.4, this.dir(), 0); }); }
  scrap(n) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(pick(this.shape), this.iron), a = R(6.28), p = this.keep(V(this.pos.x + Math.sin(a) * R(4, 9), 0, this.pos.z + Math.cos(a) * R(4, 9)), .5); m.castShadow = true; m.position.copy(p); this.W.scene.add(m); this.fx.puff(p, 4, { v: 2, s: [.3, 1] }); this.junk.push({ m, from: p.clone(), t: -i * .06 }); } this.snd('servo'); }
  *brain() { const p = this.phase, g = this.gap(); if (!this.junk.length) { this.shot('taunt', 1.4, .12); this.scrap(4 + p); yield* this.wait(.75 * this.k); this.clip = null; } yield* this.close(9, 1.2, this.D.speed); yield* this[this.pick({ volley: 3, crate: 2, pull: g < 14 ? 2 : .6, rail: p > 1 ? 2.2 : 0 })](); yield* this.rest(.3); }
  *volley() {
    const L = this.junk; this.shot('throw', 1.1, .1); yield* this.wait(.34 * this.k); while (L.length) { const o = L.shift(), H = this.H, d = H.pos.clone().addScaledVector(H.v, .3).sub(o.m.position), T = clamp(d.length() / 23, .2, 1); this.W.scene.remove(o.m); this.fire({ m: o.m, p: o.m.position.clone(), v: d.divideScalar(T).add(V(0, 2.6 * T, 0)), g: 5.2, r: .5, dmg: .55, push: 0, life: 2.6, spin: V(R(9), R(9), R(9)) }); this.snd('throw'); if (L.length % 3 === 0) this.shot('throw', 1.5, .06); for (let t = 0; t < .19 * this.k; t += STEP) { this.turn(10); yield; } } this.clip = null; yield* this.daze(2.1, 4);
  }
  /** A whole container from above. */
  *crate() { const n = this.phase, w = 1.05 * this.k; this.shot('slam', .5, .12); for (let i = 0; i < n; i++) { const p = i ? this.keep(this.lead(.4).add(V(R(-5, 5), 0, R(-5, 5))), 1.5) : this.lead(.35), m = new THREE.Mesh(this.box, this.boxM), d = this.note(this.fx.disc(p, 3.1, w, '#ff3a5a')), y = R(3); m.castShadow = true; m.rotation.y = y; this.W.scene.add(m); let t = 0; const top = p.clone().add(V(0, 17, 0)); m.position.copy(top); this.W.fx.add({ tick: dt => { t += dt; const k = Math.min(1, t / w); m.position.y = p.y + 1.3 + 16 * (1 - k ** 3); if (k >= 1 && !m.done) { m.done = true; d.off(); this.snd('crash'); this.shake(.4); this.fx.crack(p, 2.6); this.fx.puff(p, 14, { v: 8, s: [.5, 2] }); if (this.near(p, 2.9, 3)) this.hurt(1.3, this.dir(p).negate(), 8); if (i === 0) this.wave(p, 9, 13, { dmg: .7, color: '#ff8aa0' }); } if (k >= 1 && t > w + 1.6) m.position.y -= dt * 2.2; return t < w + 3.2; }, kill: () => this.W.scene.remove(m) }); yield* this.wait(.4 * this.k); } yield* this.wait(w); this.clip = null; if (this.phase < 2) yield* this.wait(.4); }
  *pull() {
    const w = 1.25 * this.k, H = this.H, m = this.note(this.fx.disc(this.foot(), 4.6, w, '#ff3a5a')); this.armor = true; this.pose('stance', 1, .1); this.snd('charge'); for (let t = 0; t < w; t += STEP) { m.at(this.foot()); this.turn(10); if (R() < .4) this.fx.bolt(this.bone('handR'), this.pos.clone().add(V(R(-3, 3), R(0, 2), R(-3, 3))), { w: .05, color: '#ff8aa0', life: .12 }); if (H.state !== 'zip' && !H.a.rag && !H.a.rec && this.gap() > 2.4 && this.gap() < 17) { const d = this.dir().negate(), v = H.body.linvel(); H.body.setLinvel({ x: v.x + d.x * 26 * STEP, y: v.y, z: v.z + d.z * 26 * STEP }, true); } yield; }
    m.off(); this.armor = false; this.shot('slam', 1.8, .05); this.snd('boom'); this.fx.flash(this.pos, '#ff5a7a', 900, .2); this.shake(.45); const hit = this.near(this.foot(), 4.3, 2.2) && this.hurt(1.4, this.dir(), 13); this.wave(this.foot(), 12, 15, { dmg: .8, color: '#ff8aa0' }); yield* this.wait(.35); this.clip = null; if (!hit) yield* this.daze(2.4, 4);
  }
  /** Two poles and everything between them. */
  *rail() { const n = 1 + this.phase; for (let i = 0; i < n; i++) { const c = this.lead(.25), a = R(3.14), d = V(Math.sin(a), 0, Math.cos(a)), b = this.room(d.clone().negate(), 22, c), p = c.clone().addScaledVector(d, -b), l = b + this.room(d, 22, c), w = .8 * this.k, m = this.note(this.fx.lane(p, d, l, 2, w, '#ff3a5a')); this.shot('hook', 1.2, .08); for (let t = 0; t < w; t += STEP) { this.turn(8); yield; } m.off(); const e = p.clone().addScaledVector(d, l), h = V(0, .9, 0); this.fx.bolt(p.clone().add(h), e.clone().add(h), { w: .4, color: '#ff8aa0', life: .3, fork: 4 }); this.snd('zap'); const q = this.H.pos.clone().sub(p).setY(0), k = clamp(q.dot(d), 0, l), o = q.addScaledVector(d, -k); if (o.length() < 1.3 && this.high() < 2.2 && this.high() > -1.5) this.hurt(1, side(d), 7); yield* this.wait(.12); } this.clip = null; yield* this.wait(.3); }
}
const S = k => t => [...WHO[k], t], [X, Y, ME, T, N] = ['X', 'Y', 'I', 'T', 'N'].map(S);
Object.assign(BOSS, {
  shade: { cls: Shade, until: undefined, name: 'Тень', title: 'Твоя копия без совести', color: '#c06bff', at: 'hospital', moods: { 3: 'storm' }, hp: [15, 20, 27], up: .9, rad: .36, r: .66, speed: 6.6, grip: 12, lines: ['Запомнил. Повторяю.', 'Я уже лучше тебя!'],
    say: [X('Стриж. Рост сто семьдесят шесть. Любимое слово: «доставка».'), ME('А ты, значит, я. Только без чувства юмора.'), X('Юмор удалён. Он замедляет.')], out: [X('Ошибка… Ты сделал то… чего не было в записи…'), ME('Это называется «придумал на ходу».')] },
  magnet: { cls: Magnet, name: 'Магнит', title: 'Инженер, который полюбил ноль', color: '#ff5a7a', at: 'docks', moods: { 2: 'storm' }, hp: [15, 21, 28], up: .92, rad: .36, r: .66, speed: 3.6, grip: 9, glow: 1, lines: ['Железо меня слышит!', 'Всё станет тихо и ровно!'],
    say: [Y('Не подходи. Всё железо на этой крыше уже на моей стороне.'), ME('Ты человек. Ноль сотрёт и тебя.'), Y('Конечно. Зато какая будет тишина.')], out: [Y('Глупые… Громкие… Живые…'), ME('Да. Нам нравится.')] },
  bastion2: { of: 'bastion', at: 'tower', until: .42, title: 'Последний на посту', lines: ['Принято. Дерёшься честно.', 'Щит не нужен.'],
    say: [T('Стой. Объект закрыт.'), ME('Бастион, тут никого нет уже месяц.'), T('Приказа уйти не было. Хочешь пройти, покажи, чего стоишь.')], out: [T('Достаточно. Щит опускаю.'), ME('Крепко стоишь. Нам такой и нужен.')] },
});
void N;

// ---------------------------------------------------------------- beside the hero
/** An old enemy on your side: his own moves, but aimed at your enemies. foes() gives everybody he may hit. */
export class Mate {
  constructor(W, id, F, foes, i = 0) {
    const me = this; Object.assign(this, { W, id, foes, tg: null, wait: .4 + i * .3, go: false, t: 0 }); const m = this.mark = { pos: V(F.x, F.y + .9, F.z), v: V(), f: V(0, 0, 1), hp: 100, state: 'ground', slipT: 0, cool: 0, fury: 0, jumpT: 0, airT: 0, blow: null, z: null, car: null, inside: null, events: [], count: {}, a: { rag: null, rec: null, root: new THREE.Object3D(), bones: W.hero.a.bones, act: {}, jolt: nop, size: 1 }, body: { linvel: () => m.v, setLinvel: nop, translation: () => m.pos, setTranslation: nop }, col: { setEnabled: nop }, thread: { release: nop, fire: nop }, pull: { release: nop }, ray: (...a) => W.hero.ray(...a), detach: nop, unhook: nop, saved: nop, tumble: nop, place: nop, hitWith: nop, damage: (n, dir) => me.strike(n, dir) };
    const quiet = { line: true }; for (const k of ['toast', 'talk', 'style', 'banner', 'boss', 'timer', 'prompt', 'goal', 'dark']) quiet[k] = nop; const w = Object.create(W, { hero: { value: m }, ui: { value: quiet }, told: { value: true, writable: true }, C: { value: { shake: 0, slow: 0, yaw: 0, pitch: 0 } }, duel: { value: null }, fx: { value: Object.create(W.fx, { flash: { value: (p, c, i, s) => W.fx.flash(p, c, i * .16, s) } }) } });
    const b = this.b = new BOSS[id].cls(w, id, { ...BOSS[id], lines: [], moods: null }, F), a = i / 3 * 6.283 + 1, p = b.keep(V(F.x + Math.sin(a) * Math.min(6, F.w - 1), 0, F.z + Math.cos(a) * Math.min(6, F.d - 1)), 1); b.put(p); b.a.root.position.copy(p); b.phase = 2; b.hold = true; b.mate = true; W.compile(b.a.root); W.fx.puff(p, 10, { v: 4, s: [.6, 2] });
  }
  strike(n, dir) { const t = this.tg; if (!t || t.dead) return; t.hit(clamp(n / this.b.dmg * .62, .3, 1.5), V().copy(dir).setY(0).normalize(), null); }
  step(dt) {
    this.t += dt; const b = this.b, L = this.foes(), m = this.mark; this.wait -= dt; if (!this.tg || this.tg.dead || !L.includes(this.tg) || this.wait < -3) { this.tg = L.slice().sort((p, q) => p.pos.distanceToSquared(b.pos) - q.pos.distanceToSquared(b.pos))[L.length > 2 && Math.random() < .4 ? 1 : 0] || null; if (this.wait < -3) this.wait = 0; } if (this.tg) { m.pos.copy(this.tg.pos); if (this.tg.v) m.v.copy(this.tg.v); }
    const on = this.go && this.wait <= 0 && !!this.tg; if (b.hold === on) { b.hold = !on; if (!on) { b.calm(); b.clip = null; b.stun = 0; b.armor = false; } } if (b.stun > .3) b.stun = .3; b.hp = b.max; b.over = 0; if (!on) { m.pos.copy(this.W.hero.pos); b.turn(3); } b.step(dt);
  }
  render(dt) { this.b.render(dt); }
  off() { this.W.fx.puff(this.b.pos.clone(), 12, { v: 3, s: [.6, 2.2] }); this.b.off(); }
}

const CALL = {
  volt: ['Лови разряд!', 'Подсветить? Подсвечу!', 'Не моргай!'], kuvalda: ['Посторонись, птичка!', 'Держи подарок!', 'Ломаю! Наконец-то!'], exo: ['Дроны «Вертикали» снова в деле. На этот раз за вас.', 'Ракеты. Не благодарите.'], pomeha: ['Реклама! Он нас не слышит!', 'Помехи в эфире! Бей, пока моргает!'], bastion: ['Щит держу!', 'Прикрываю!'], soyka: ['Лови! И не падай.', 'Дыши. Я рядом.'],
};
export class Team {
  constructor(W) {
    this.W = W; const load = W.load; W.load = async k => k === 'shade' ? W.gltf.shade ||= await figure(W, load, 'strizh', 'soyka') : k === 'magnet' ? W.gltf.magnet ||= await figure(W, load, 'pavel', 'soyka') : load(k);
  }
  async mates(ids, F, foes) { await Promise.all(ids.map(k => this.W.load(k))); return ids.map((k, i) => new Mate(this.W, k, F, foes, i)); }
  /** One of them helps in the fight with a machine. */
  support(id, D) {
    const W = this.W, H = W.hero, t = D.struck(1); if (!t && ['volt', 'kuvalda', 'exo'].includes(id)) { D.helpT = 2; return; } W.ui.talk([[...WHO[TEAM[id]], pick(CALL[id])]], () => {});
    if (id === 'volt') { W.fx.later(.5, () => { if (D.state !== 'fight') return; W.fx.bolt(t.pos.clone().add(V(R(-12, 12), 60, R(-12, 12))), t.pos, { w: .7, color: '#9fe8ff', life: .4, jag: .14, fork: 5 }); W.fx.flash(t.pos, '#9fe8ff', 2600, .25); W.snd.play('thunder'); W.snd.play('zap'); t.hit(); }); }
    else if (id === 'kuvalda') { const m = new THREE.Mesh(D.rockG, D.rockM), a = H.pos.clone().add(V(R(-20, 20), 3, R(14, 26))), b = t.pos.clone(); m.scale.setScalar(3.4); m.castShadow = true; W.scene.add(m); let k = 0; W.snd.play('throw'); W.fx.add({ tick: dt => { k += dt / .9; m.position.lerpVectors(a, b, Math.min(1, k)); m.position.y += 14 * 4 * k * (1 - k) * .5; m.rotation.x += dt * 6; if (k < 1) return true; W.fx.boom(b, 2.4); W.snd.play('crash'); if (D.state === 'fight') t.hit(); return false; }, kill: () => W.scene.remove(m) }); }
    else if (id === 'exo') { for (let i = 0; i < 6; i++) W.fx.later(.3 + i * .13, () => { const p = t.pos.clone().add(V(R(-3, 3), R(-2, 3), R(-3, 3))); W.fx.bolt(p.clone().add(V(R(-20, 20), 40, R(-20, 20))), p, { w: .12, color: '#ffb35a', jag: .01, fork: 0, life: .2 }); W.fx.boom(p, 1.3); W.snd.play('boom', .5); if (i === 5 && D.state === 'fight') t.hit(); }); W.snd.play('rocket'); }
    else if (id === 'pomeha') { if (D.state === 'fight') { D.calm(); D.run = D.jam(3.2); } W.snd.play('static'); W.fx.flash(D.mid.clone(), '#ff7fd4', 3000, .4); }
    else if (id === 'bastion') { W.skills.guard = Math.max(W.skills.guard, 5.5); W.skills.shell.visible = true; W.snd.play('charge'); }
    else if (id === 'soyka') { H.hp = Math.min(100, H.hp + 35); H.fury = 1; W.snd.play('ring'); W.fx.wave(H.pos.clone().add(V(0, -.8, 0)), 4, 12, '#b79bff', .6); }
  }
}
