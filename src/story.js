// Plays the missions: markers, rings, parcels, rescues, repairs, chases, fights.
import * as THREE from 'three';
import { TEAM } from './team.js';
import { MISSIONS, CHAPTERS, WHO } from './story-data.js';
import { IDS, someone, face } from './citizen.js';
import { Duel } from './bosses.js';
import { Titan } from './titan.js';
import { Cast } from './scene.js';
import { Brawl, Rival } from './gang.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Beacon {          // tall light column with a floating marker
  constructor(scene, color = '#ffb347', s = 1, label) {
    this.g = new THREE.Group(); this.s = scene; const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d'), l = x.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,.75)'); x.fillStyle = l; x.fillRect(0, 0, 4, 128); const t = new THREE.CanvasTexture(c);
    this.col = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * s, 1.5 * s, 90, 24, 1, true), new THREE.MeshBasicMaterial({ color, map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, opacity: .55 })); this.col.position.y = 45; this.d = new THREE.Mesh(new THREE.OctahedronGeometry(.75 * s), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .9, roughness: .3 })); this.d.position.y = 2.6; this.g.add(this.col, this.d); scene.add(this.g);
    if (label) { const k = document.createElement('canvas'); k.width = 512; k.height = 96; const y = k.getContext('2d'); y.font = '600 60px Bahnschrift, sans-serif'; y.textAlign = 'center'; y.textBaseline = 'middle'; const w = y.measureText(label).width + 56; y.fillStyle = 'rgba(11,34,39,.82)'; y.beginPath(); y.roundRect(256 - w / 2, 6, w, 84, 14); y.fill(); y.fillStyle = color; y.fillText(label, 256, 51); const q = new THREE.CanvasTexture(k); q.colorSpace = THREE.SRGBColorSpace; const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: q, transparent: true, fog: false, depthWrite: false })); p.scale.set(5.4 * s, 1.0 * s, 1); p.position.y = 4.6 * s + .4; this.g.add(p); }
  }
  at(p) { this.g.position.copy(p); this.g.visible = true; return this; }
  tick(t) { this.d.rotation.y = t * 2; this.d.position.y = 2.6 + Math.sin(t * 3) * .25; }
  off() { this.s.remove(this.g); }
}
const RG = new THREE.TorusGeometry(5, .28, 10, 44);

Cast.prototype.names = WHO;
export class Story {
  static MISSIONS = MISSIONS;
  constructor(W) { this.W = W; this.t = 0; this.items = []; this.cur = null; this.pause = 0; this.cast = W.cast; this.rest = null; W.city.places.fort = { x: 126, y: .25, z: -824, id: 'fort' }; if (W.save.done && W.save.mission < MISSIONS.length) W.save.done = false; }
  /** The game starts or goes on: abilities already earned, then the errand or the free time before it. */
  wake() { const s = this.W.save, K = this.W.skills; for (let i = 0; i < s.mission; i++) { const g = MISSIONS[i]?.gift; if (g && !K.level(g)) s.skills[g] = 1; const j = MISSIONS[i]?.join; if (j && !(s.team ||= []).includes(j)) s.team.push(j); } K.show(); this.free(); }
  /** Between two errands the city belongs to you: the next one waits at a light. */
  free() {
    const W = this.W, s = W.save, m = this.mission; if (!m || s.step || s.mission < 3) { this.begin(); return; } this.clean(); const h = W.hero.pos, a = m.from && W.city.places[m.from], q = a && h.distanceTo(a) < 1100 ? a : W.city.near(h, 45, 190, 1, s.mission * 7 + 3)[0] || h, p = V(q.x, q === h ? q.y - .9 : q.y, q.z); W.weather(m.time); this.rest = { t: 0, p, b: new Beacon(W.scene, '#ffb347', 1, 'Дальше').at(p) }; W.ui.goal('Дальше: «' + m.t + '»', 'Свободное время. Делай что хочешь', 'N: начать сразу');
  }
  now() { if (!this.rest || this.rest.t < .8 || this.pause > 0) return; if (this.W.jail.run) { this.W.ui.toast('Сначала выберись из тюрьмы'); return; } this.go(); }
  sign() { const W = this.W, m = this.mission; if (!W.jail.run && !W.money.courier.job) W.ui.goal('Дальше: «' + m.t + '»', 'Свободное время. Делай что хочешь', 'N: начать сразу'); }
  go() { const W = this.W, r = this.rest; if (!r) return; if (W.hero.car) W.hero.leaveCar(); W.jail.pardon?.(); r.b.off(); this.rest = null; W.letGo(); W.mayhem.heat = 0; W.drones.clear(d => d.police); for (const c of W.police.list) if (c.on && !c.post) c.off(); W.money.courier.end(''); this.begin(); }
  get mission() { return MISSIONS[this.W.save.mission]; }
  begin() { const s = this.W.save; if (s.mission >= MISSIONS.length) { s.done = true; this.W.ui.goal(null); return; } const m = this.mission; this.cast.gather(m.steps); this.W.weather(m.time); if (m.from && !s.step) this.bring(m); this.W.ui.banner(m.t, `Глава ${m.ch + 1}. ${CHAPTERS[m.ch]}`); this.pause = 2.6; this.next = () => this.enter(); }
  /** The next errand begins somewhere else: skip the way there. */
  bring(m) { const W = this.W, C = W.city.places, p = C[m.from], H = W.hero; if (H.pos.distanceTo(p) < 220) return; const t = m.steps.map(s => C[s.at]).find(q => q && q !== p), yaw = t ? Math.atan2(t.x - p.x, t.z - p.z) : 0; W.letGo(); W.ui.dark(); H.place(V(p.x, p.y + .1, p.z), yaw); W.C.yaw = yaw; W.C.pitch = -.12; }
  sub() { const m = this.mission; return m ? `Глава ${m.ch + 1} · ${m.t}` : ''; }
  point(at, d = [40, 200], n = 1, o = {}) {
    const C = this.W.city; if (typeof at !== 'string') return [at]; if (o.spots) return o.spots.map(p => typeof p === 'string' ? V(C.places[p].x, C.places[p].y, C.places[p].z) : V(...p)); if (o.cabins) return C.shore.cabins(n); if (o.homes) return C.near(C.places[at], d[0], d[1], n, this.W.save.mission * 13 + this.W.save.step, 0, 1, true); if (at.startsWith('near:')) { const [, id, a, b, k] = at.split(':'); return C.near(C.places[id], +a, +b, 1, +k + this.W.save.mission); }
    const p = C.places[at]; if (o.bridge) return Array.from({ length: n }, (_, i) => o.stand ? V(C.LX + 150 + i * 90, .2, C.BRZ + (i % 2 ? 5 : -5)) : V(C.LX + (i < 2 ? 120 : C.BRL - 120), 91.2, C.BRZ + (i % 2 ? 11 : -11))); if (n === 1 && !o.many) return [V(p.x, p.y, p.z)];
    let r = C.near(p, d[0], d[1], n, this.W.save.mission * 13 + this.W.save.step, o.y || 0); if (r.length < n) r = r.concat(C.near(p, 20, d[1] + 260, n - r.length, 77 + this.W.save.step, 0)); return r;
  }
  enter() {
    const W = this.W, s = W.save, S = this.mission.steps[s.step]; this.clean(); W.city.shore.power = !(this.mission.dark > s.step); this.home = W.hero.pos.clone(); this.home.y -= .9; this.failT = 0; const st = this.cur = { S, k: S.k, i: 0, hold: 0 }, U = W.ui, D = W.diff; U.goal(S.text || null, this.sub()); U.timer(null);
    const mark = (p, c) => { const b = new Beacon(W.scene, c).at(p); this.items.push(b); return b; }, len = (a, b) => a.distanceTo(b);
    const lines = S.lines?.map(([w, t]) => [...WHO[w], t]), ok = () => { st.ok = true; };
    if (S.k === 'film') { U.goal(null); this.cast.film(lines, ok); }
    else if (S.k === 'say' && S.at) { U.goal(null); st.wait = 5; st.lines = lines; }
    else if (S.k === 'say') { U.goal(null); U.talk(lines, ok); }
    else if (S.k === 'go') { st.p = this.point(S.at)[0]; mark(st.p); }
    else if (S.k === 'race') {
      const to = W.city.places[S.to], a = W.hero.pos; let r = W.city.route(a, to, 85); if (r.length < 4) r = W.city.route(a, V(to.x + 300 * Math.sign(-to.x || 1), 0, to.z + 240 * Math.sign(-to.z || 1)), 85).concat(W.city.route(V(to.x + 300 * Math.sign(-to.x || 1), 0, to.z + 240 * Math.sign(-to.z || 1)), to, 85));
      const base = clamp(a.y, 24, 44); st.pts = r.map((p, i) => V(p.x, i ? 27 + 9 * Math.sin(i * 1.1) : (27 + base) / 2, p.z)); let L = len(a, st.pts[0]); st.pts.forEach((p, i) => { if (i) L += len(p, st.pts[i - 1]); });
      st.time = st.max = Math.round((L / (S.tight ? 17 : 13) + 14) * D.time); st.rings = st.pts.map((p, i) => { const m = new THREE.Mesh(RG, new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff9a2e', emissiveIntensity: 1, transparent: true, fog: false })), q = st.pts[i + 1] || p, o = st.pts[i - 1] || a; m.position.copy(p); m.lookAt(p.clone().add(V(q.x - o.x, 0, q.z - o.z))); W.scene.add(m); this.items.push({ off: () => W.scene.remove(m) }); return m; }); if (S.vs) { st.vs = new Rival(W, st.pts, st.time, S.vs); st.time = undefined; this.items.push(st.vs); }
    } else if (S.k === 'pick' || S.k === 'drop') { st.pts = this.point(S.at, S.d, S.n, { ...S, many: 1 }); st.left = st.pts.map(p => ({ p, b: mark(p, S.k === 'pick' ? '#5fe3d2' : '#ffb347') })); if (S.k === 'drop') { st.time = Math.round((S.n * 24 + 22) * D.time); } }
    else if (S.k === 'fix') { st.left = this.point(S.at, S.d, S.n, { ...S, many: 1 }).map(p => ({ p, b: mark(p, '#5fe3d2') })); }
    else if (S.k === 'save') {
      const pts = this.point(S.at, S.d || [40, 230], S.n, { ...S, many: 1, stand: 1 }); st.left = pts.map((p, i) => { const a = someone(W, IDS[(i * 7 + W.save.mission) % IDS.length]); a.root.position.copy(p); a.play(S.cabins ? 'cower' : 'wave', 0); this.items.push({ off: () => W.scene.remove(a.root) }); return { p, a, b: mark(p, '#ef6a4c') }; });
      st.safe = S.cabins ? [V(2150, .16, -860), V(2178, .16, -858), V(2164, .16, -852)] : S.bridge ? [V(W.city.LX - 40, .2, W.city.BRZ)] : pts.map((p, i) => { const b = W.city.nearBlock(p.x, p.z, 60, 150); return V(b.x, .2, b.z + 28); }); st.goal = new Beacon(W.scene, '#7be08a'); st.goal.g.visible = false; this.items.push(st.goal);
    } else if (S.k === 'fight') { const n = Math.max(1, Math.round(S.n * D.count)), h = Math.round(S.heavy * D.count); for (let i = 0; i < n + h; i++) { const a = i / (n + h) * 6.283, p = W.hero.pos.clone().add(V(Math.sin(a) * 30, 14 + i % 3 * 3, Math.cos(a) * 30)); W.drones.spawn(i < n ? 'magpie' : 'heavy', p, { mission: 1 }); } st.n = n + h; }
    else if (S.k === 'chase') { const a = W.hero.pos, E = W.city.shore, over = E.inside(a.x, a.z, 40), far = Object.values(W.city.places).filter(p => !p.metro && W.city.old(p.x, p.z) && !['bridge', 'statue', 'prison', 'police'].includes(p.id) && E.inside(p.x, p.z, 40) === over).sort((p, q) => Math.hypot(q.x - a.x, q.z - a.z) - Math.hypot(p.x - a.x, p.z - a.z)), path = [...W.city.route(a, far[0], 45), ...W.city.route(far[0], far[1], 45), ...W.city.route(far[1], a, 45)].map((p, i) => V(p.x, 26 + 8 * Math.sin(i * .7), p.z)); st.d = W.drones.spawn('runner', path[0].clone(), { path, hp: S.hp, heavy: S.heavy, speed: [15, 18, 21][D.i] }); mark(st.d.pos, '#ffd24a'); st.b = this.items.at(-1); st.lost = 0; }
    else if (S.k === 'guard') { st.p = this.point(S.at)[0]; mark(st.p, '#8fd3ff'); st.left = S.sec; st.wave = 0; }
    else if (S.k === 'brawl') { const D = st.duel = new Brawl(W, { F: S.F, kind: S.kind, mates: S.mates, at: S.at, n: Math.max(2, Math.round(S.n * [.8, 1, 1.3][W.diff.i])), big: S.big ? Math.max(1, S.big + (W.diff.i > 1 ? 1 : 0)) : 0, salt: s.mission, say: lines, win: () => { st.ok = true; }, lose: why => this.fail(why) }); W.duel = D; mark(D.center, '#ff9a3c'); st.b = this.items.at(-1); this.items.push({ off: () => { if (W.duel === D) W.duel = null; if (D.state === 'done') W.fx.later(9, () => D.off()); else D.off(); } }); }
    else if (S.k === 'duel') { const seen = W.known ||= {}, D = st.duel = new Duel(W, S.who, { quick: seen[S.who], met: () => { seen[S.who] = true; }, win: () => { st.ok = true; }, lose: why => this.fail(why) }); W.duel = D; mark(D.center, '#ff6a4a'); st.b = this.items.at(-1); this.items.push({ off: () => { D.off(); if (W.duel === D) W.duel = null; } }); }
    else if (S.k === 'titan') { const seen = W.known ||= {}, D = st.duel = new Titan(W, { stage: seen.titan || 1, quick: seen.colossus, met: () => { seen.colossus = true; }, win: () => { seen.titan = 1; st.ok = true; }, lose: why => this.fail(why) }); W.duel = D; mark(D.center, '#ff6a4a'); st.b = this.items.at(-1); this.items.push({ off: () => { if (D.state === 'done') D.leave(); else D.off(); if (W.duel === D) W.duel = null; } }); }
    else if (S.k === 'giant') { const seen = W.known ||= {}, key = 'giant-' + S.who, D = st.duel = W.giant(S.who, { team: (s.team || []).filter(k => k !== 'soyka' || S.who !== 'citadel'), stage: seen[key + 's'] || 1, quick: seen[key], met: () => { seen[key] = true; }, win: () => { seen[key + 's'] = 1; st.ok = true; }, lose: why => { seen[key + 's'] = D.stage; this.fail(why); } }); st.near = S.near; mark(D.G.post ? V(...D.G.post) : D.center, '#c77dff'); st.b = this.items.at(-1); this.items.push({ off: () => { if (D.state === 'done') D.leave(); else { if (D.state !== 'off' && D.stage > 1) seen[key + 's'] = D.stage; D.off(); } if (W.duel === D) W.duel = null; } }); }
    else if (S.k === 'car') { const p = W.city.places[S.at], b = W.city.nearBlock(p.x, p.z, 0, 400), X = b.x, Z = b.z + (b.l || 56) / 2 + 7.5; st.p = V(X, W.city.level(X, Z) + .05, Z); mark(st.p, '#8be07a'); }
    else if (S.k === 'free') { const P = W.city.prison; st.p = P.door.clone(); mark(st.p, '#ff6a4a'); st.b = this.items.at(-1); P.alarm = 0; }
    else if (S.k === 'boss') { const p = W.city.places.tower; st.d = W.drones.spawn('boss', V(p.x, p.y + 26, p.z + 20), { hp: [10, 14, 20][D.i] }); st.wave = 6; }
    W.persist();
  }
  clean() { for (const i of this.items) i.off(); this.items = []; this.W.drones.clear(d => !d.police); this.W.ui.timer(null); this.W.ui.boss(null); this.W.ui.prompt(null); this.cur = null; this.carry = null; }
  fail(why) { const W = this.W; if (this.pause > 0) return; W.ui.toast(why + ' Попробуй ещё раз.'); this.clean(); this.pause = 2.2; this.next = () => { W.hero.hp = 100; W.hero.place(this.home); this.enter(); }; }
  down() { this.fail('Тебя сбили.'); }
  done() {
    const W = this.W, s = W.save; this.clean(); s.step++; if (s.step < this.mission.steps.length) { this.enter(); return; }
    const paid = 250 + 45 * s.mission + 90 * W.diff.i, gift = this.mission.gift; W.money.add(paid); if (gift) W.fx.later(4.2, () => W.skills.give(gift)); const join = this.mission.join; if (join && !(s.team ||= []).includes(join)) { s.team.push(join); W.fx.later(gift ? 9.5 : 4.2, () => W.ui.banner('В команде новенький', WHO[TEAM[join]][0] + ' теперь на твоей стороне', 4)); } s.step = 0; s.mission++; W.snd.play('win'); W.persist(); const m = MISSIONS[s.mission]; W.ui.banner('Задание выполнено', m ? 'Награда $' + paid + '. Дальше: ' + m.t : 'Сюжет пройден. Город теперь свободен, летай где хочешь'); if (!m) { s.done = true; W.persist(); W.ui.goal(null); W.finish?.(); return; } this.pause = 4; this.next = () => this.free();
  }
  get target() {
    if (this.rest) return this.rest.p; const c = this.cur; if (!c) return null; const h = this.W.hero.pos, nearest = a => a.slice().sort((x, y) => x.p.distanceTo(h) - y.p.distanceTo(h))[0]?.p; if (c.k === 'duel' || c.k === 'brawl' || c.k === 'titan' || c.k === 'giant') return c.duel.target; if (c.k === 'go' || c.k === 'guard' || c.k === 'car' || c.k === 'free') return c.p; if (c.k === 'race') return c.pts[c.i]; if (c.k === 'chase' || c.k === 'boss') return c.d.pos; if (c.k === 'save' && this.carry) return c.goal.g.position; if (c.left && c.left.length) return nearest(c.left); if (c.k === 'fight') { const d = this.W.drones.alive(d => !d.police).sort((a, b) => a.pos.distanceTo(h) - b.pos.distanceTo(h))[0]; return d?.pos; } return null;
  }
  update(dt, inp) {
    this.t += dt; for (const i of this.items) i.tick?.(this.t); if (this.pause > 0) { this.pause -= dt; if (this.pause <= 0) this.next(); return; }
    if (this.rest) { const r = this.rest, h = this.W.hero.pos; r.t += dt; r.b.tick(this.t); this.sign(); if (r.t > 1.5 && Math.hypot(r.p.x - h.x, r.p.z - h.z) < 4.5 && Math.abs(r.p.y + .9 - h.y) < 5 && !this.W.hero.a.rag && !this.W.money.courier.job && this.W.mayhem.level < 1) this.go(); return; }
    const c = this.cur; if (!c) return; const W = this.W, H = W.hero, h = H.pos, U = W.ui, S = c.S, by = (p, r, y = 7) => Math.hypot(p.x - h.x, p.z - h.z) < r && Math.abs(p.y + .9 - h.y) < y;
    if (c.time !== undefined) { c.time -= dt; U.timer(c.time); if (c.time <= 0) { this.fail('Время вышло.'); return; } }
    if (c.k === 'film') { if (c.ok) this.done(); }
    else if (c.k === 'say') { if (c.wait !== undefined) { const ok = () => { c.ok = true; }; if (this.cast.start(S, c.lines, ok)) c.wait = undefined; else if ((c.wait -= dt) < 0) { c.wait = undefined; U.talk(c.lines, ok); } } if (c.ok) this.done(); }
    else if (c.k === 'car') { const C = W.hero.car, h = W.hero.pos; W.ui.prompt(C ? null : 'Садись в любую машину: E у двери', 0); if (C && Math.hypot(c.p.x - h.x, c.p.z - h.z) < 9 && (C.spd || 0) < 9) { W.hero.leaveCar(); this.done(); } }
    else if (c.k === 'free') { const P = W.city.prison, h = W.hero.pos; if (!c.in && Math.hypot(c.p.x - h.x, c.p.z - h.z) < 3.4) { c.in = true; c.p = P.desk.clone(); c.b.at(c.p); W.ui.toast('Кнопка наверху, у перил второго яруса'); } if (P.alarm > 40 || P.riot) this.done(); }
    else if (c.k === 'duel' || c.k === 'titan' || c.k === 'giant') { c.b.g.visible = c.duel.state === 'wait' || c.duel.state === 'load'; if (c.ok) this.done(); }
    else if (c.k === 'brawl') { const D = c.duel; c.b.g.visible = D.state === 'wait'; U.goal(S.text, this.sub(), `${D.all.length - D.left} / ${D.all.length}`); if (c.ok) this.done(); }
    else if (c.k === 'go') { if (by(c.p, 7, 6) && H.state !== 'rag') this.done(); }
    else if (c.k === 'race') { c.rings.forEach((m, i) => { m.visible = i >= c.i && i < c.i + 4; m.material.opacity = i === c.i ? 1 : .32; m.scale.setScalar(i === c.i ? 1.12 + .05 * Math.sin(this.t * 6) : 1); }); { const v = c.vs, end = v?.step(dt, c.i); U.goal(S.text, this.sub(), `${c.i} / ${c.pts.length}` + (v ? v.gap > 0 ? ` · Сойка впереди на ${Math.round(v.gap)} м` : ` · ты впереди на ${Math.round(-v.gap)} м` : '')); if (end) { this.fail('Сойка была быстрее.'); return; } } if (h.distanceTo(c.pts[c.i]) < 7) { W.snd.play('ring'); if (++c.i >= c.pts.length) this.done(); } }
    else if (c.k === 'pick' || c.k === 'drop') { const n = S.n - c.left.length; U.goal(S.text, this.sub(), `${n} / ${S.n}`); c.left = c.left.filter(o => { if (!by(o.p, 5, 5)) return true; o.b.g.visible = false; W.snd.play('ring'); return false; }); if (!c.left.length) this.done(); }
    else if (c.k === 'fix') {
      U.goal(S.text, this.sub(), `${S.n - c.left.length} / ${S.n}`); const o = c.left.find(o => by(o.p, 7.5, 7)); if (o) { U.prompt('Держи E', c.hold / 1.5); if (inp.use) { if (!c.hold) { H.pull.fire(h, o.p.clone().add(V(0, .4, 0)), V(0, 1, 0)); W.snd.play('thread'); } c.hold += dt; if (c.hold > 1.5) { c.hold = 0; H.pull.release(); o.b.g.visible = false; c.left.splice(c.left.indexOf(o), 1); W.snd.play('ring'); U.prompt(null); if (!c.left.length) this.done(); } } else if (c.hold) { c.hold = 0; H.pull.release(); } } else { if (c.hold) H.pull.release(); c.hold = 0; U.prompt(null); }
    } else if (c.k === 'save') {
      U.goal(this.carry ? 'Отнеси человека к зелёной метке' : S.text, this.sub(), `${S.n - c.left.length} / ${S.n}`);
      if (!this.carry) { const o = c.left.find(o => by(o.p, 3.6, 4)); if (o && H.state !== 'rag') { this.carry = o; o.b.g.visible = false; o.a.play('crouch', .2); c.goal.at(c.safe[(S.n - c.left.length) % c.safe.length]); W.snd.play('ring'); } } else if (H.state === 'rag') { this.carry.p.copy(this.home); this.carry.p.copy(h).setY(Math.max(.2, H.floor)); this.carry.a.root.position.copy(this.carry.p); this.carry.a.root.quaternion.identity(); this.carry.a.pivot.quaternion.identity(); this.carry.a.play('wave', .2); this.carry.b.at(this.carry.p); c.goal.g.visible = false; this.carry = null; }
      else if (by(c.goal.g.position, 8, 5)) { const o = this.carry; o.a.root.position.copy(c.goal.g.position); o.a.root.quaternion.identity(); o.a.play('idle', .3); c.left.splice(c.left.indexOf(o), 1); this.carry = null; c.goal.g.visible = false; W.snd.play('ring'); if (!c.left.length) this.done(); }
    } else if (c.k === 'fight') { const n = W.drones.alive(d => !d.police).length; U.goal(S.text, this.sub(), `${c.n - n} / ${c.n}`); if (!n) this.done(); }
    else if (c.k === 'chase') { c.b.at(c.d.pos); const g = c.d.pos.distanceTo(h); U.goal(S.text, this.sub(), `${Math.round(g)} м`); if (c.d.dead) this.done(); else { c.lost = g > 330 ? c.lost + dt : 0; if (c.lost > 10) this.fail('Дрон ушёл.'); } }
    else if (c.k === 'guard') { const n = W.drones.alive(d => !d.police).length; c.left -= dt; U.timer(c.left); c.wave -= dt; if (c.wave < 0 && n < 4 + W.diff.i * 2) { c.wave = 7; for (let i = 0; i < 2 + W.diff.i; i++) { const a = Math.random() * 6.3; W.drones.spawn(Math.random() < .25 ? 'heavy' : 'magpie', c.p.clone().add(V(Math.sin(a) * 45, 16, Math.cos(a) * 45))); } } this.failT = Math.hypot(c.p.x - h.x, c.p.z - h.z) > 110 ? this.failT + dt : 0; if (this.failT > 8) this.fail('Ты улетел слишком далеко.'); else if (c.left <= 0) this.done(); }
    else if (c.k === 'boss') { U.boss('Ядро «Купола»', c.d.hp / c.d.max); c.wave -= dt; if (c.wave < 0) { c.wave = 13 - W.diff.i * 2; if (W.drones.alive(d => d.kind !== 'boss').length < 4) for (let i = 0; i < 1 + W.diff.i; i++) W.drones.spawn('magpie', c.d.pos.clone().add(V(i * 4 - 4, 4, 0))); } if (c.d.dead) this.done(); }
  }
  render(dt) {
    this.cur?.vs?.render(dt); const c = this.cur; if (!c || !c.left?.forEach) return; for (const o of c.left) if (o.a) { if (o === this.carry) { const H = this.W.hero; o.a.root.position.copy(H.a.root.position); o.a.pivot.quaternion.copy(H.a.rag ? new THREE.Quaternion() : H.a.pivot.quaternion); o.a.model.position.set(0, -.62, -.42); } else o.a.model.position.set(0, 0, 0); face(o.a, o.a.root.position.distanceTo(this.W.cam.position), dt, { fear: o === this.carry ? .5 : .8, talk: 0 }); o.a.animate(dt); o.a.face(dt, this.W.hero.pos); }
  }
}
