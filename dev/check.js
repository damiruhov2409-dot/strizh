// Self-checks for the running game. In the page console: const t = await import('/dev/check.js'); t.swing()
const g = window.__game, { hero, W, world, city, rooms, THREE } = g, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f1 = x => +x.toFixed(1);
export const hold = (...k) => { for (const c in g.keys) g.keys[c] = false; for (const c of k) g.keys[c] = true; };
export const run = (sec, each, draw = 0) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { if (each?.(i) === false) return i / 60; g.advance(1 / 60, draw && i >= n - draw); } return sec; };
export const reset = (x, y, z, yaw = 0, v) => { hold(); for (const k in g.one) delete g.one[k]; hero.hp = 100; g.mayhem.heat = 0; W.drones.clear(); hero.place(V(x, y, z), yaw); g.C.yaw = yaw; g.C.pitch = -.1; if (v) { hero.v.copy(v); hero.body.setLinvel(v, true); } g.C.pos.set(x, y + 2, z); };
// fly for a while the way a player does: hold the key, let go near the top, press again
export function swing(sec = 25, x = 52, z = 40, yaw = 0, y = 45) {
  reset(x, y, z, yaw); hold('KeyW', 'Space'); let d = 0, stuck = 0, still = 0, maxStill = 0, lo = 1e9, hi = 0, wall = 0, rag = 0, sw = 0, last = hero.pos.clone(), jerk = 0, lv = V(), top = 0, dives = 0, prev = ''; const S = {};
  run(sec, i => { const s = hero.v.length(); d += hero.pos.distanceTo(last); last.copy(hero.pos); S[hero.state] = (S[hero.state] || 0) + 1; if (hero.state === 'dive' && prev !== 'dive') dives++; prev = hero.state; still = s < 1.5 ? still + 1 / 60 : 0; maxStill = Math.max(maxStill, still); lo = Math.min(lo, hero.pos.y); hi = Math.max(hi, hero.pos.y); top = Math.max(top, s); const a = hero.v.clone().sub(lv).length() * 60; if (hero.state === 'swing') jerk = Math.max(jerk, a); lv.copy(hero.v); if (hero.a.rag) rag++; }); hold();
  return { avg: f1(d / sec), top: f1(top), still: f1(maxStill), lo: f1(lo), hi: f1(hi), rag, dives, maxAcc: Math.round(jerk), states: Object.fromEntries(Object.entries(S).map(([k, v]) => [k, f1(v / 60)])) };
}
export const swings = () => [[52, 40, 0], [-52, -200, 0], [156, -420, 0], [-364, 300, Math.PI], [676, 100, 0], [-676, 0, Math.PI], [0, -429, Math.PI / 2], [260, 195, -Math.PI / 2]].map(a => ({ at: a.join(), ...swing(18, ...a) }));
// a street-facing wall of an enterable building, away from trees
export function front(pred = () => true, n = 0) { const L = city.tiers.filter(t => !t.shut && t.y0 === 0 && t.shop && pred(t)); const t = L[n % L.length]; const s = rooms.holes(t, 2, 0).length ? 0 : 1; return { t, s, sg: s ? -1 : 1 }; }
export function dive(n = 0, sp = 20) {
  const { t, s, sg } = front(t => t.y1 > 24, n), k = 2, H = rooms.holes(t, k, s), h = H[H.length >> 1], y = (h.y0 + h.y1) / 2 - .9; reset((h.a0 + h.a1) / 2, y + 2.6, t.z + sg * (t.d / 2 + 11), s ? 0 : Math.PI, V(0, 1, -sg * sp)); hold('KeyW'); let inn = 0; run(1.6, () => { if (hero.inside) inn++; }); hold(); run(.4);
  return { type: t.type, inside: !!hero.inside, state: hero.state, y: f1(hero.pos.y), floor: f1(rooms.top(t, k)), shards: rooms.shards.length, frames: inn, people: hero.inside?.F.spots.length, open: rooms.open.length };
}
export function out() { const F = hero.inside?.F; if (!F) return 'not inside'; const P = F.panes.filter(P => !P.broken).sort((a, b) => a.c.distanceTo(hero.pos) - b.c.distanceTo(hero.pos))[0]; const to = P.c.clone().sub(hero.pos).setY(0); hero.place(V(P.c.x - P.n.x * 2, rooms.top(P.t, P.k) + .02, P.c.z - P.n.z * 2), 0); run(.3); g.C.yaw = Math.atan2(P.n.x, P.n.z); hold('KeyW'); run(.15); g.press('jump'); run(.7); hold(); return { state: hero.state, inside: !!hero.inside, away: f1(V().copy(hero.pos).sub(P.c).dot(P.n)) }; }
export function stairs(n = 0) { const d = dive(n); const I = hero.inside; if (!I) return { d, fail: 1 }; const t = I.O.t, k = I.k, hz = Math.max(t.d > 19 ? 2.4 : 1.9, t.d / 2 - .32 - 10.4), z = t.z - hz + .72; hero.place(V(t.x - 3.45, rooms.top(t, k) + .02, z), Math.PI / 2); run(.3); g.C.yaw = Math.PI / 2; hold('KeyW'); let m = 0; const T = run(4, () => { m = Math.max(m, hero.pos.y); if (hero.pos.x > t.x + 3.4) return false; }); hold(); run(.2); return { from: k, to: hero.inside?.k, rise: f1(m - rooms.top(t, k) - .9), t: f1(T), state: hero.state }; }
export function shop(n = 0) { const { t, s, sg } = front(() => true, n), D = rooms.holes(t, 0, s).filter(h => h.door), h = D[D.length >> 1]; reset((h.a0 + h.a1) / 2, .25, t.z + sg * (t.d / 2 + 4), s ? 0 : Math.PI); hold('KeyW'); run(1.5); hold(); run(.3); return { doors: D.length, inside: !!hero.inside, state: hero.state, y: f1(hero.pos.y), dz: f1(Math.abs(hero.pos.z - t.z) - t.d / 2) }; }
export function car() { reset(52, .2, 40, 0); run(1); const c = city.cars.filter(c => c.parked && c.y > -5).sort((a, b) => Math.hypot(a.x - hero.pos.x, a.z - hero.pos.z) - Math.hypot(b.x - hero.pos.x, b.z - hero.pos.z))[0]; hero.place(V(c.x, .25, c.z + 1.9), 0); run(.4); g.look(); const near = !!g.near?.car; g.use(); const st = hero.state; g.C.idle = 9; hero.car.body.setTranslation({ x: 52 + 5.4, y: .8, z: 20 }, true); hero.K.yaw = 0; run(.1); const p0 = hero.pos.clone(); hold('KeyW'); let top = 0; run(6, () => { top = Math.max(top, hero.v.length()); }); const y = hero.pos.y, hits = city.cars.filter(c => c.wild).length; hold('KeyS'); run(2); hold(); g.use(); run(1.2); return { near, st, top: f1(top), dist: f1(p0.distanceTo(hero.pos)), y: f1(y), wild: hits, after: hero.state, visible: hero.a.root.visible, heat: f1(g.mayhem.heat) }; }
export function rags() { return g.crowd.slice(0, 8).map(c => { c.move(city.nearBlock(hero.pos.x, hero.pos.z, 0, 60)); c.knock(V(4, 7, 9)); let bad = 0, n = 0, worst = 0; run(1.6, () => { const R = c.a.rag; if (!R) return; for (const o of R.list) if (o.a1) { const w = (b, a) => { const t = b.translation(), q = b.rotation(); return V(a.x, a.y, a.z).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).add(t); }, e = w(o.par.body, o.a1).distanceTo(w(o.body, o.a2)); n++; if (e > .03) bad++; worst = Math.max(worst, e); } }); const T = run(7, () => !!c.a.rag); return { id: c.id, bad: +(bad / n * 100).toFixed(1), cm: f1(worst * 100), up: f1(1.6 + T) }; }); }
export function crimes() { reset(52, .2, 40, 0); run(.5); const L = []; const lev = () => L.push([g.mayhem.level, W.drones.alive(d => d.police).length]); for (let i = 0; i < 6; i++) { const c = g.crowd.filter(c => !c.a.rag && !c.inside)[0]; hero.place(V(c.pos.x, .2, c.pos.z - 2.5), 0); g.C.yaw = Math.atan2(c.pos.x - hero.pos.x, c.pos.z - hero.pos.z); g.C.pitch = 0; run(.25); g.press('hit'); run(.9); lev(); } run(12); lev(); hero.damage(999); run(4); return { levels: L, jailed: hero.pos.distanceTo(city.prison.pos) < 45, hp: hero.hp, heat: g.mayhem.heat }; }
export function escape() { const P = city.prison; const c = P.cells[1]; hero.place(c.clone(), 0); run(.4); const s = Math.sign(P.pos.z - c.z), yaw = s > 0 ? 0 : Math.PI; g.C.yaw = yaw; g.C.pitch = 0; hold('KeyW'); run(.4); for (let i = 0; i < 4; i++) { g.press('hit'); run(.7); } run(3); hold(); return { broken: P.broken, free: g.mayhem.free, moved: f1(hero.pos.distanceTo(c)), heat: f1(g.mayhem.heat) }; }
export function train() { const T = city.metro.trains[0].cars[1]; hero.place(V(T.x, city.metro.H + 3.9, T.z), T.yaw); let on = 0, far = 0; const p0 = hero.pos.clone(); run(8, () => { if (hero.ride === 'train') on++; }); return { onSec: f1(on / 60), moved: f1(p0.distanceTo(hero.pos)), state: hero.state }; }
export function fps(n = 60) { const L = []; for (let i = 0; i < n; i++) { const t = performance.now(); g.advance(1 / 60, false); L.push(performance.now() - t); } L.sort((a, b) => a - b); return { med: +L[n >> 1].toFixed(2), p95: +L[(n * .95) | 0].toFixed(2) }; }
// stand the camera in a room: tier number, floor, place inside (0..1), look
export function room(i, k, fx = .5, fz = .8, yaw = 0, pitch = -.08, type) {
  const G = window.__game, ts = G.city.tiers.filter(t => !t.shut && (type === 'shop' ? t.shop : t.type === type && t.nf > k)), t = ts[i], O = G.rooms.start(t, k); G.rooms.reach(O, k); const y = G.rooms.top(t, k); G.hero.place(new G.THREE.Vector3(t.x + (fx - .5) * (t.w - 1), y + .02, t.z + (fz - .5) * (t.d - 1)), yaw); G.C.yaw = yaw; G.C.pitch = pitch; return { t, k, O };
}
export function eye(x, y, z, tx, ty, tz) { const G = window.__game; G.cam.position.set(x, y, z); G.cam.lookAt(tx, ty, tz); G.cam.fov = 70; G.cam.updateProjectionMatrix(); G.cam.updateMatrixWorld(true); }
// photograph a unit: u and v are places inside the room in metres, from a corner to a point
export function shot(R, p, q, hide = true) {
  const G = window.__game; G.advance(1 / 60, false); G.advance(1 / 60, false); G.hero.a.model.visible = !hide; if (hide) for (const c of G.crowd) c.a.model.visible = false; const f = (a) => [a[0], R.y + a[1], a[2]]; eye(...f(p), ...f(q)); G.rooms.render(1 / 60, G.W.sky.T.lit, G.W.sky.T.day); G.W.sky.draw(G.cam); return G.renderer.info.render;
}
// open a floor and list its units with world rectangles
export function floor(i, k, type) { const r = room(i, k, .5, .52, 0, 0, type), F = r.O.floors.get(k), seen = new Map(); for (const o of F.items) if (o.n !== 'blob') { const key = o.rm.R.map(v => v.toFixed(1)).join(); if (!seen.has(key)) seen.set(key, { R: o.rm.R, n: 0, what: new Set() }); const e = seen.get(key); e.n++; e.what.add(o.n); } const G = window.__game; return { y: G.rooms.top(r.t, k), h: G.rooms.ceil(r.t, k) - G.rooms.top(r.t, k), t: r.t, rooms: [...seen.values()].map(e => ({ R: e.R.map(v => +v.toFixed(2)), n: e.n, what: [...e.what].slice(0, 7).join(' ') })) }; }
// several photos on one sheet: each is a function that draws one frame
export function sheet(list, cols = 2, from = 0, total = list.length) {
  const G = window.__game, src = G.renderer.domElement; let c = document.getElementById('sheet'); if (!c) { c = document.createElement('canvas'); c.id = 'sheet'; c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:9999;background:#000;object-fit:contain'; document.body.append(c); } const W = 1600, w = W / cols, h = w * src.height / src.width, rows = Math.ceil(total / cols); if (!from) { c.width = W; c.height = Math.round(h * rows); } const g = c.getContext('2d'); const out = []; list.forEach((f, j) => { const i = j + from; try { out.push(f()); g.drawImage(src, i % cols * w, Math.floor(i / cols) * h, w - 2, h - 2); } catch (e) { out.push(String(e)); } }); return out;
}
export const unsheet = () => document.getElementById('sheet')?.remove();
// four corners view of a room rectangle: a = 0..3 corner, look at the opposite one
export const corner = (R0, R, a = 0, h = 1.7, m = .5) => { const xs = [R[0] + m, R[2] - m], zs = [R[1] + m, R[3] - m], x = xs[a & 1], z = zs[a >> 1]; return shot(R0, [x, h, z], [xs[1 - (a & 1)], .9, zs[1 - (a >> 1)]]); };
// ready made tours: every shop, flats, offices
const NAMES = ['КОФЕ', 'КНИГИ', 'ПИЦЦА', 'ПРОДУКТЫ', 'МУЗЫКА', 'ОДЕЖДА', 'ХЛЕБ', 'БАРБЕР'];
export const shopAt = (s, lo = 18, hi = 30) => window.__game.city.tiers.filter(t => !t.shut && t.shop).findIndex(t => t.so === NAMES.indexOf(s) && t.w > lo && t.w < hi);
export const shopView = (s, f) => () => { const r = floor(shopAt(s), 0, 'shop'), t = r.t, x0 = t.x - t.w / 2 + .32, R = r.rooms.map(q => q.R).find(R => Math.abs(R[0] - x0) < .1 && R[3] > t.z + t.d / 2 - .5 && R[2] - R[0] < 12); return f ? f(r, R) : shot(r, [R[2] - 1.2, 1.75, R[3] - .6], [R[0] + 1.5, 1.0, R[1] + 1.0]); };
export const unitView = (type, i, k, n = 0, a = 0, h = 1.6) => () => { const r = floor(i, k, type), L = r.rooms.filter(q => q.R[2] - q.R[0] < 25).sort((p, q) => q.n - p.n), q = L[n % L.length]; corner(r, q.R, a, h); return q; };
// people: stand somebody on the pavement in front of the camera
const P0 = {};
export async function person(id, clip = 'idle', { d = 2.6, h = 1.5, at = 1.35, t = .4, yaw = .35, side = 0, dx = 0, mood, fov = 34, lod = 0, sun = 1 } = {}) {
  const G = window.__game, V = (x, y, z) => new G.THREE.Vector3(x, y, z); if (!P0[id]) { P0[id] = new G.Actor(await G.loadPerson(id), G.scene); } const a = P0[id]; for (const k in P0) P0[k].root.visible = k === id;
  const s = G.hero.pos, dir = Math.PI * side, x = s.x + dx, z = s.z; a.root.position.set(x, G.hero.pos.y - .9, z); a.root.rotation.y = dir + yaw; a.play(clip, 0); a.mixer.setTime(t); a.detail(lod); for (const k in a.mood) a.feel(k, mood === k ? 1 : 0); G.hero.a.root.visible = false; for (const c of G.crowd) c.a.root.visible = false;
  a.root.updateMatrixWorld(true); eye(x + Math.sin(dir) * d, G.hero.pos.y - .9 + h, z + Math.cos(dir) * d, x, G.hero.pos.y - .9 + at, z); G.cam.fov = fov; G.cam.updateProjectionMatrix(); return a;
}
export const people = P0;
// the hero himself, posed on the pavement: clip, time, turn, camera distance and height
export function me(clip = 'idle', { d = 4.2, h = 1.4, at = .98, t = .3, yaw = .5, fov = 30, bare = false, dx = 0, lod = 0, crowd = false } = {}) {
  const G = window.__game, a = G.hero.a, s = G.hero.pos; for (const c of G.crowd) c.a.root.visible = crowd; for (const k in P0) P0[k].root.visible = false; a.root.visible = true; a.helmet(!bare); a.detail(lod); a.root.position.copy(s); a.root.rotation.y = yaw; a.pivot.quaternion.identity(); a.mixer.stopAllAction(); a.cur = null; a.play(clip, 0); a.mixer.setTime(t); a.root.updateMatrixWorld(true);
  eye(s.x + dx, s.y - .9 + h, s.z + d, s.x, s.y - .9 + at, s.z); G.cam.fov = fov; G.cam.updateProjectionMatrix(); G.W.sky.draw(G.cam); return G.renderer.info.render.triangles;
}
// a group photo of the crowd: who = indexes into the crowd, n in a row; clip for all or one each
export function group(ids, clips = 'idle', { d = 6, h = 1.55, at = .95, fov = 34, gap = .95, yaw = 0, lod = 0, mood, tm = 1.2, x0 = 0, night } = {}) {
  const G = window.__game, s = G.hero.pos, y = s.y - .9; G.hero.a.root.visible = false; for (const c of [...G.crowd, ...G.police.list]) c.a.root.visible = false; for (const k in P0) P0[k].root.visible = false;
  ids.forEach((q, i) => { const c = typeof q === 'number' ? G.crowd[q] : q.a ? q : G.crowd.find(c => c.id === q) || G.police.list.find(c => c.id === q), a = c.a; a.root.visible = true; a.root.position.set(s.x + x0 + (i - (ids.length - 1) / 2) * gap, y, s.z + (i % 2) * -.35); a.root.rotation.set(0, yaw + (i % 3 - 1) * .18, 0); a.pivot.quaternion.identity(); a.mixer.stopAllAction(); a.cur = null; a.play(Array.isArray(clips) ? clips[i % clips.length] : clips, 0); a.mixer.setTime(tm + i * .21); a.detail(lod); for (const k in a.mood) a.feel(k, mood === k ? 1 : 0); a.root.updateMatrixWorld(true); });
  eye(s.x + x0, y + h, s.z + d, s.x + x0, y + at, s.z); G.cam.fov = fov; G.cam.updateProjectionMatrix(); G.W.sky.draw(G.cam); return G.renderer.info.render.triangles;
}
// look at a live person from the front: c = citizen, d = distance, side = angle off the face
export function look(c, { d = 2.4, h = 1.35, at = .95, side = .5, fov = 45 } = {}) {
  const G = window.__game, r = c.a.root, y = r.position.y, a = r.rotation.y + side; G.hero.a.root.visible = false; for (const o of G.folk || G.crowd) o.a.root.visible = o === c || o.pos.distanceTo(c.pos) < 6; c.a.detail(0); r.updateMatrixWorld(true);
  eye(r.position.x + Math.sin(a) * d, y + h, r.position.z + Math.cos(a) * d, r.position.x, y + at, r.position.z); G.cam.fov = fov; G.cam.updateProjectionMatrix(); G.W.sky.draw(G.cam); return c.id;
}
export function sitters(n = 0) { reset(52, .2, 40, 0); const d = dive(n); run(.6); const F = hero.inside?.F; return { in: d.inside, L: g.crowd.filter(c => c.inside === F && F) }; }
// ---------------- fights with bosses
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Start a duel on its roof; o.talk=false starts to fight at once. */
export async function duel(id, o = {}) {
  const G = window.__game, W = G.W, D = G.BOSS[id], r = W.city.places[D.at].roof; if (W.duel) W.duel.off(); W.duel = null; W.fx.clear(); W.view = null; W.ui.queue = []; W.ui.line = null; G.hero.hp = 100; G.hero.place(new G.THREE.Vector3(r.x - 8, r.y, r.z + 5), Math.PI / 2); const log = window.L = { win: 0, lose: 0 };
  W.duel = new G.Duel(W, id, { talk: false, win: () => { log.win++; }, lose: w => { log.lose++; log.why = w; }, ...o }); for (let i = 0; i < 200 && !W.duel.B; i++) await wait(50); for (let i = 0; i < 6; i++) G.advance(1 / 60, false); return W.duel.B ? W.duel.state : 'not loaded';
}
/** Let the time run without drawing; f(i) is called before every step. */
export function go(sec, f) { const G = window.__game, n = Math.round(sec * 60); for (let i = 0; i < n; i++) { if (f?.(i) === false) return i / 60; G.advance(1 / 60, false); } return sec; }
/** Turn the camera to the boss. */
export function eyes(at, pitch = -.1) { const G = window.__game, h = G.hero.pos, b = at || G.W.duel.B.pos; G.C.yaw = Math.atan2(b.x - h.x, b.z - h.z); G.C.pitch = pitch; G.C.idle = 0; }
/** Play the fight alone: strikes when it is worth it, otherwise runs about. Returns what happened. */
export function bot(sec, skill = .6) {
  const G = window.__game, W = G.W, B = W.duel.B, H = G.hero, S = { moves: {}, hits: 0, hurt: 0, tumbles: 0, minhp: 100 }; let hp = B.hp, me = H.hp, was = '', rag = false, t = 0; const pr = Object.getPrototypeOf(B);
  t = go(sec, i => { if (W.duel?.state !== 'fight') return false; eyes(); for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) G.keys[k] = false; if (B.open || Math.random() < .03 * skill) { if (i % 6 === 0) G.press(H.pos.distanceTo(B.pos) > 3 ? 'zip' : Math.random() < .35 ? 'kick' : 'hit'); } else { G.keys[['KeyA', 'KeyD'][Math.floor(i / 90) % 2]] = true; if (Math.random() < .012) G.press('jump'); if (H.pos.distanceTo(B.pos) > 14) G.keys.KeyW = true; }
    if (B.hp !== hp) { S.hits++; hp = B.hp; } if (H.hp < me - 1) { S.hurt++; } me = H.hp; S.minhp = Math.min(S.minhp, me); if (H.hp < 12) H.hp = 100; const r = H.state === 'rag'; if (r && !rag) S.tumbles++; rag = r; if (B.last !== was) { was = B.last; S.moves[was] = (S.moves[was] || 0) + 1; } if (![B.pos.x, B.pos.y, B.pos.z, B.yaw, H.pos.x].every(Number.isFinite)) { S.nan = true; return false; } });
  for (const k in G.keys) G.keys[k] = false; return { t: +t.toFixed(1), state: W.duel?.state, hp: +B.hp.toFixed(1), max: B.max, phase: B.phase, ...S, shots: B.shots.length, fx: W.fx.list.length, log: window.L };
}
/** Pictures of one move from the side: times in seconds from its start; c = {d, h, a, fov} camera round the middle. */
export async function moments(id, move, times, c = {}, cols = 3, prep, from = 0, total) {
  const G = window.__game, W = G.W, V3 = G.THREE.Vector3; const s = await duel(id); if (s === 'not loaded') return s; const D = W.duel, B = D.B, H = G.hero, [me, him] = D.spots(); D.state = 'fight'; B.hold = false; H.place(me, 0); B.put(him); B.a.root.position.copy(him); B.yaw = Math.atan2(me.x - him.x, me.z - him.z); B.f.set(Math.sin(B.yaw), 0, Math.cos(B.yaw)); B.a.root.rotation.y = B.yaw; go(.3, () => { B.run = B.run || B.wait(9); }); if (prep) prep(B, H); B.calm(); B.run = B[move](...(c.args || [])); const log = []; let t = 0;
  return { L: sheet(times.map(T => () => { while (t < T) { H.hp = 100; if (!B.run && !B.stun) B.run = B.wait(99); G.advance(1 / 60, false); t += 1 / 60; } const m = c.on === 'boss' ? B.pos.clone() : B.pos.clone().lerp(H.pos, .5), f = me.clone().sub(him).setY(0).normalize(), q = new V3(-f.z, 0, f.x), a = c.a ?? .5; W.view = { p: m.clone().addScaledVector(q, Math.cos(a) * (c.d || 9)).addScaledVector(f, Math.sin(a) * (c.d || 9)).add(new V3(0, c.h ?? 3, 0)), l: m.clone().add(new V3(0, c.l ?? 0, 0)), fov: c.fov || 45 }; G.advance(1 / 60, true); t += 1 / 60; return [+t.toFixed(2), B.last, B.a.cur, +B.gap().toFixed(1), +H.hp.toFixed(0), H.state, W.fx.list.length].join(' '); }), cols, from, total), end: (W.view = null) };
}
/** Several moves in one picture, a row each: [[move, times, camera, prep], ...]. */
export async function reel(id, specs, cols = 3) { const n = specs.length * cols, out = {}; let i = 0; for (const [m, t, c, p] of specs) { const r = await moments(id, m, t, c, cols, p, i, n); out[m + i] = r.L || r; i += cols; } return out; }
/** A player with quick eyes: leaves the marks, jumps over waves, strikes when it is time. lag: how late he sees a mark. */
export function play(sec = 90, { lag = .3, brave = .5 } = {}) {
  const G = window.__game, W = G.W, D = W.duel, H = G.hero, S = { hurt: 0, taken: 0, falls: 0, strikes: 0, moves: {} }, some = () => (D.all || [D.B]).filter(b => b && !b.dead), sum = () => some().reduce((a, b) => a + b.hp, 0), near = () => some().sort((a, b) => a.pos.distanceTo(H.pos) - b.pos.distanceTo(H.pos))[0]; let B = near() || D.B, me = H.hp, was = null, rag = false, wait = 0, deaths = 0, hits = 0, hp = sum(); const all = D.all?.length || 1; const fx = W.fx, one = k => G.press(k);
  const t = go(sec, i => {
    if (W.duel !== D || D.state !== 'fight') return false; const P = H.pos, L = some(); if (!L.length) return; B = L.find(b => b.open) || near(); eyes(B.pos); for (const k in G.keys) G.keys[k] = false; let dx = 0, dz = 0, run = false;
    for (const n of L.flatMap(b => b.notes)) { if (n.end !== null || n.t < lag) continue; const m = n.m, c = m.position, sx = m.scale.x, sz = m.scale.z, x = P.x - c.x, z = P.z - c.z; if (Math.abs(sx - sz) < 1e-6) { const l = Math.hypot(x, z); if (l < sx + 1) { dx += (x || .1) / (l || 1); dz += (z || .1) / (l || 1); run = true; } } else { const a = m.rotation.y, ux = Math.cos(a), uz = -Math.sin(a), s = x * ux + z * uz, q = -x * uz + z * ux; if (Math.abs(s) < sx + .9 && Math.abs(q) < sz + 1.5) { const g = s < 0 ? -1 : 1; dx += ux * g; dz += uz * g; run = true; } } }
    for (const w of L.flatMap(b => b.waves)) { if (w.soft || w.hit) continue; const l = Math.hypot(P.x - w.p.x, P.z - w.p.z), gap = l - w.r; if (gap > 0 && gap < 3.4 && H.state === 'ground') one('Space'); }
    for (const o of L.flatMap(b => b.shots)) { if (o.hit || o.ghost) continue; const v = o.v, x = P.x - o.p.x, z = P.z - o.p.z, l = Math.hypot(x, z), sp = Math.hypot(v.x, v.z); if (l < 9 && sp > 3 && (x * v.x + z * v.z) / (l * sp) > .85) { const s = (x * v.z - z * v.x) > 0 ? 1 : -1; dx += v.z / sp * s; dz -= v.x / sp * s; run = true; } }
    const F = D.F, ex = P.x - F.x, ez = P.z - F.z; if (Math.abs(ex) > F.w - 1.5) dx -= Math.sign(ex) * 1.4; if (Math.abs(ez) > F.d - 1.5) dz -= Math.sign(ez) * 1.4; const g = B.pos.distanceTo(P); wait -= 1 / 60; if (g > 42) { S.lost = (S.lost || 0) + 1; H.place(D.center, 0); return; } for (const q of B.rays || []) if (q.t > 0 && !q.hit) { const u = ((q.x ? ex : ez) - q.p) * q.s; if (u > 0 && u < 3.2 && H.state === 'ground') one('Space'); }
    if (!run) { const go = B.open || (B.pull || 0) > .95 || wait < 0 && !B.hold && (B.safe <= 0) && Math.random() < brave / 40; if (go && g < 40 && H.cool < .1 && H.state !== 'zip' && !H.a.rag && !H.a.rec) { one(g > 3.2 ? 'zip' : Math.random() < .35 ? 'kick' : 'hit'); S.strikes++; wait = B.open || S.strikes % 4 ? .22 : 1.6; } if (g < 6) { dx += (P.x - B.pos.x) / g; dz += (P.z - B.pos.z) / g; } else if (g > 12) { dx += (B.pos.x - P.x) / g; dz += (B.pos.z - P.z) / g; } if (B.hooks?.().length && B.phase < 3 && i % 260 === 0) one('KeyF'); }
    if (dx || dz) { const y = G.C.yaw, f = dx * Math.sin(y) + dz * Math.cos(y), r = -dx * Math.cos(y) + dz * Math.sin(y), l = Math.hypot(f, r); if (l > .2) { if (f / l > .38) G.keys.KeyW = true; if (f / l < -.38) G.keys.KeyS = true; if (r / l > .38) G.keys.KeyD = true; if (r / l < -.38) G.keys.KeyA = true; } }
    { const q = sum(); if (q < hp - .01) hits++; hp = q; } if (H.hp < me - 1) { S.hurt++; S.taken += me - H.hp; } me = H.hp; if (H.hp <= 0) { deaths++; H.hp = 100; me = 100; H.a.rag || H.tumble(); } const r = H.state === 'rag'; if (r && !rag) S.falls++; rag = r; if (B.last !== was) { was = B.last; S.moves[was] = (S.moves[was] || 0) + 1; }
  });
  for (const k in G.keys) G.keys[k] = false; return `${D.id || 'gang ' + D.D.at} ${W.diff.name}: ${t.toFixed(0)} c, ${!some().length ? 'WON' : D.parted ? 'LEFT' : 'hp ' + sum().toFixed(1) + ' foes ' + some().length + '/' + all}, phase ${B.phase}, hits ${hits}/${S.strikes}, hurt ${S.hurt} (${S.taken.toFixed(0)}), deaths ${deaths}, falls ${S.falls}, ` + JSON.stringify(S.moves);
}
/** The same player against the giant. */
export function giant(sec = 90, { lag = .3, brave = .5 } = {}) {
  const G = window.__game, W = G.W, D = W.duel, H = G.hero, S = { hurt: 0, taken: 0, falls: 0, strikes: 0, moves: {}, by: {}, stages: [] }, one = k => G.press(k), age = new Map(); const hurt = H.damage; H.damage = (n, d, why) => { const h0 = H.hp; hurt.call(H, n, d, why); if (H.hp < h0 - .5) { const L = new Error().stack.split('\n').slice(2, 6).map(s => (s.match(/at (?:async )?([\w.<>]+)/) || [])[1]).filter(s => s && !/Titan.hurt|^strizh/.test(s)); const k = L[0] + '<' + L[1] + (why ? ':' + why : '') + '@' + (D.last || '-'); S.by[k] = Math.round((S.by[k] || 0) + h0 - H.hp); } }; let me = H.hp, was = null, rag = false, wait = 0, deaths = 0, hits = 0, hp = D.hpLeft(), st = D.stage, wall = performance.now(), worst = 0;
  const t = go(sec, i => {
    if (W.duel !== D || D.state !== 'fight') return false; const now = performance.now(); worst = Math.max(worst, i ? now - wall : 0); wall = now; const P = H.pos, L = D.targets, B = L.sort((a, b) => a.pos.distanceTo(P) - b.pos.distanceTo(P))[0], q = B ? B.pos : D.mid; const flat = Math.hypot(q.x - P.x, q.z - P.z); G.C.yaw = Math.atan2(q.x - P.x, q.z - P.z); G.C.pitch = Math.max(-.9, Math.min(.9, Math.atan2(q.y - P.y, flat))); G.C.idle = 0; for (const k in G.keys) G.keys[k] = false; let dx = 0, dz = 0, run = false;
    const marks = [...(D.marks || []), ...D.shots.map(s => s.disc).filter(Boolean)]; for (const n of marks) { const m = n.m; if (!m?.parent) continue; age.set(m, (age.get(m) || 0) + 1 / 60); if (age.get(m) < lag) continue; const c = m.position, r = m.scale.x, x = P.x - c.x, z = P.z - c.z, l = Math.hypot(x, z) || .1; if (r > 15) { if (D.last === 'sweep' && l < r) { const h = D.sides[1].hand.p, a = Math.atan2(h.x - c.x, h.z - c.z), b = Math.atan2(x, z), d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (D.sides[1].ak > 15 && Math.abs(d) < .75 && H.state === 'ground' && P.y < 3) one(Math.random() < .5 ? 'Space' : 'dodge'); } continue; } if (l < r + 1.2) { dx += x / l; dz += z / l; run = true; } }
    for (const w of D.waves) { if (w.soft || w.hit) continue; const l = Math.hypot(P.x - w.p.x, P.z - w.p.z), gap = l - w.r; if (gap > 0 && gap < 3.6 && H.state === 'ground') one('Space'); }
    if (D.ray.visible && D.rayU.a.value > .9) { const x = P.x - D.end.x, z = P.z - D.end.z, l = Math.hypot(x, z) || .1; dx += x / l * 2; dz += z / l * 2; run = true; } for (const f of D.fires) { const x = P.x - f.p.x, z = P.z - f.p.z, l = Math.hypot(x, z) || .1; if (l < 2.6) { dx += x / l; dz += z / l; } }
    wait -= 1 / 60; if (Math.hypot(P.x - D.pos.x, P.z - D.pos.z) > 85) { S.lost = (S.lost || 0) + 1; H.place(D.spots()[0], 0); return; } if (B && (!run || D.open)) { const g = B.pos.distanceTo(P), can = H.cool < .1 && H.state !== 'zip' && !H.a.rag && !H.a.rec, go = D.open ? wait < 0 : wait < 0 && !D.zap && Math.random() < brave / 40; if (go && can && g < 44) { one(g > 3.4 ? 'zip' : Math.random() < .35 ? 'kick' : 'hit'); S.strikes++; wait = D.open ? .3 : .5; } if (!D.open && flat < 9) { dx += (P.x - q.x) / flat; dz += (P.z - q.z) / flat; } else if (flat > 26) { dx += (q.x - P.x) / flat; dz += (q.z - P.z) / flat; } } else if (!B && Math.hypot(P.x - D.pos.x, P.z - D.pos.z) < 14) { dx += (P.x - D.pos.x) / 14; dz += (P.z - D.pos.z) / 14; }
    const bx = D.box; if (P.x < bx[0] - 8) dx += 2; if (P.x > bx[1] + 12) dx -= 2; if (P.z < bx[2] - 8) dz += 2; if (P.z > bx[3] + 12) dz -= 2; if (dx || dz) { const y = G.C.yaw, f = dx * Math.sin(y) + dz * Math.cos(y), r = -dx * Math.cos(y) + dz * Math.sin(y), l = Math.hypot(f, r); if (l > .2) { if (run) G.keys.ShiftLeft = true; if (f / l > .38) G.keys.KeyW = true; if (f / l < -.38) G.keys.KeyS = true; if (r / l > .38) G.keys.KeyD = true; if (r / l < -.38) G.keys.KeyA = true; } }
    { const v = D.hpLeft(); if (v < hp - .001) hits++; hp = v; } if (D.stage !== st) { S.stages.push(Math.round(i / 60)); st = D.stage; } if (H.hp < me - 1) { S.hurt++; S.taken += me - H.hp; } me = H.hp; if (H.hp <= 0) { deaths++; H.hp = 100; me = 100; H.a.rag || H.tumble(); } const r = H.state === 'rag'; if (r && !rag) S.falls++; rag = r; if (D.last !== was) { was = D.last; if (was) S.moves[was] = (S.moves[was] || 0) + 1; }
  });
  H.damage = hurt; for (const k in G.keys) G.keys[k] = false; return `titan ${W.diff.name}: ${t.toFixed(0)} c, ${D.state === 'fight' ? 'left ' + D.hpLeft().toFixed(2) : D.state}, stage ${D.stage} (${S.stages}), hits ${hits}/${S.strikes}, hurt ${S.hurt} (${S.taken.toFixed(0)}) ${JSON.stringify(S.by)}, deaths ${deaths}, falls ${S.falls}, lost ${S.lost || 0}, worst ${worst.toFixed(0)} ms, ` + JSON.stringify(S.moves);
}
/** Keep the picture on the screen (or any canvas) as a file in renders/page. */
export async function keep(name, c, q = .92) { const G = window.__game, src = c || document.getElementById('sheet') || G.renderer.domElement, type = name.endsWith('.webp') ? 'image/webp' : name.endsWith('.png') ? 'image/png' : 'image/jpeg', b = await new Promise(r => src.toBlob(r, type, q)); return (await fetch('/dev/save/' + name, { method: 'POST', body: b })).status + ' ' + b.size; }
/** Filmed talks of the story: list of [mission, number of the talk in it]; for every one the first seconds and then the close-ups of the first lines. */
export async function talks(list, n = 3, cols = 4) {
  const G = window.__game, W = G.W, C = W.cast, { MISSIONS } = G.tale.constructor, M = MISSIONS || window.__missions, F = []; for (const [m] of list) await C.gather(M[m].steps);
  for (const [m, k] of list) {
    const steps = M[m].steps, s = steps.map((S, i) => [S, i]).filter(([S]) => S.k === 'say' && S.at)[k || 0]; if (!s) continue; const [S, i] = s;
    F.push(() => { G.tale.clean(); G.W.ui.queue = []; G.W.ui.line = null; C.scene = null; W.view = null; W.save.mission = m; W.save.step = i; C.gather(steps); W.weather(M[m].time); const p = W.city.places[S.at]; G.hero.place(new G.THREE.Vector3(p.x + 4, p.y, p.z + 4), 0); G.tale.pause = 0; go(.6); G.tale.enter(); for (let j = 0; j < 90 && !C.scene; j++) go(.05); go(1.1); draw(); return `${m}/${i} ${S.at} ${S.with} ${C.scene ? 'film' : 'NO FILM'} ${[...S.with].map(k => { const o = C.list.find(o => o.k === k && o.at === S.at); return o ? o.a.root.visible : 'нет'; })}`; });
    for (let j = 1; j < n; j++) F.push(() => { if (j === 1) go(1.4); else { W.ui.skip(); W.ui.skip(); go(.9); } draw(); return W.ui.line ? W.ui.line.who + ': ' + W.ui.line.text.slice(0, 30) : 'end'; });
  }
  return sheet(F, cols);
}
const draw = () => { const G = window.__game; G.advance(1 / 60, true); G.advance(1 / 60, true); };
/** The films around a fight: how they meet, how the boss falls and what is said after. One row per boss. */
export async function films(ids, cols = 6, only) {
  const G = window.__game, W = G.W, F = [], end = () => { for (let i = 0; i < 40 && W.view; i++) { W.ui.skip(); go(.1); } }, info = () => `${W.duel?.state} ${W.ui.line ? W.ui.line.who + ': ' + W.ui.line.text.slice(0, 26) : ''}`, hold = () => { if (W.ui.line) W.ui.line.hold = 5; };
  const D = {}; for (const id of ids) await W.load(id); await W.load('soykaface');
  for (const id of ids) {
    F.push(() => { const r = W.city.places[G.BOSS[id].at].roof; if (W.duel) W.duel.off(); W.duel = null; W.fx.clear(); W.view = null; W.ui.queue = []; W.ui.line = null; G.hero.hp = 100; G.hero.place(new G.THREE.Vector3(r.x - 8, r.y, r.z + 5), Math.PI / 2); W.duel = new G.Duel(W, id, { win: () => { D[id] = 'win'; }, lose: w => { D[id] = w; } }); return 'load'; });
  }
  const out = {}; const shots = [];
  for (const id of ids) {
    F[ids.indexOf(id)](); for (let i = 0; i < 200 && !W.duel.B; i++) await wait(50); await wait(300); const L = []; const B = W.duel.B; go(.2);
    const snap = (sec, name) => { go(sec, hold); draw(); const c = document.createElement('canvas'), src = G.renderer.domElement, w = 640, h = Math.round(w * 9 / 16), sh = src.width * 9 / 16; c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, (src.height - sh) / 2, src.width, sh, 0, 0, w, h); shots.push(c); L.push(name + ' ' + info()); };
    if (only !== 'end') { snap(.7, 'in1'); snap(1.5, 'in2'); snap(1.6, 'say1'); W.ui.skip(); W.ui.skip(); snap(1.1, 'say2'); } end(); go(.3);
    if (only !== 'start') { B.hp = .5; B.armor = false; const d = B.pos.clone().sub(G.hero.pos).setY(0).normalize(); for (let i = 0; i < 90 && !B.dead; i++) { B.guard = null; B.safe = 0; B.hold = false; B.hit(3, d); go(.1); } snap(.5, 'fall1'); snap(.9, 'fall2'); go(1.9, hold); snap(.9, 'out1'); W.ui.skip(); W.ui.skip(); snap(1.1, 'out2'); end(); go(.3); L.push('dead ' + B.dead + ' result ' + D[id]); }
    out[id] = L;
  }
  const c = document.getElementById('sheet') || document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'sheet' })), w = 640, h = 360, rows = Math.ceil(shots.length / cols); c.width = cols * w; c.height = rows * h; const g = c.getContext('2d'); shots.forEach((s, i) => g.drawImage(s, i % cols * w, Math.floor(i / cols) * h)); Object.assign(c.style, { position: 'fixed', inset: 0, width: '100vw', height: '100vh', objectFit: 'contain', background: '#000', zIndex: 99 }); return out;
}
/** Plays the whole story by itself: jumps from mark to mark, takes every step to its end and writes down how it went. */
export async function tale(from = 0, to = 34, log = window.taleLog = []) {
  const G = window.__game, W = G.W, H = G.hero, S = G.tale, vec = (x = 0, y = 0, z = 0) => new G.THREE.Vector3(x, y, z), up = vec(0, 0, 1); S.clean(); if (W.duel) W.duel.off(); W.duel = null; W.view = null; W.cast.scene = null; W.ui.queue = []; W.ui.line = null; W.save.done = false; W.save.mission = from; W.save.step = 0; S.begin(); let key = '', t = 0, last = '', real = performance.now(); const ends = [];
  while (!W.save.done && W.save.mission < to) {
    const c = S.cur, now = `${W.save.mission}/${W.save.step} ${c ? c.k : 'пауза'}`; if (now !== key) { if (key && !key.endsWith('пауза')) log.push(key + ' ' + t.toFixed(1) + (last ? ' ' + last : '')); key = now; t = 0; last = ''; await wait(0); }
    H.hp = 100; let d = .1; try {
      if (!c) { d = .2; }
      else if (c.k === 'film' || c.k === 'say') { if (c.S.at) last = `${c.S.at} ${c.S.with}` + (W.cast.scene ? ' film' : last.includes('film') ? ' film' : ''); W.ui.skip(); W.ui.skip(); }
      else if (c.k === 'go') { last = [c.p.x, c.p.y, c.p.z].map(Math.round).join(); H.place(c.p, 0); d = .3; }
      else if (c.k === 'race') { const p = c.pts[c.i]; last = c.pts.length + ' rings'; H.place(vec(p.x, p.y - .9, p.z), 0); d = .05; }
      else if (c.k === 'pick' || c.k === 'drop') { last = c.S.n + ''; H.place(c.left[0].p, 0); }
      else if (c.k === 'fix') { last = c.S.n + ''; H.place(c.left[0].p, 0); G.keys.KeyE = true; d = 1.7; }
      else if (c.k === 'save') { last = c.S.n + ''; H.place(S.carry ? c.goal.g.position : c.left[0].p, 0); d = .15; }
      else if (c.k === 'fight') { last = c.n + ''; for (const q of W.drones.alive(q => !q.police)) q.hit(9, up); d = .3; }
      else if (c.k === 'chase') { c.d.hit(1, up); d = .4; }
      else if (c.k === 'guard') { last = c.S.sec + 's'; H.place(c.p, 0); for (const q of W.drones.alive(q => !q.police)) q.hit(9, up); d = 2; }
      else if (c.k === 'brawl') { const D = c.duel; last = D.D.at + ' ' + D.all.length + ' ' + D.state; W.ui.skip(); if (D.state === 'wait') { H.place(D.center.add(vec(5, 0, 0)), 0); d = .2; } else if (D.state === 'fight') { for (const b of D.all) if (!b.dead) b.hit(1.5, vec(1, 0, 0)); d = .3; } else d = .3; }
      else if (c.k === 'titan') { const D = c.duel; last = D.state; if (D.state === 'load') { await wait(60); d = .02; } else if (D.state === 'wait') { H.place(D.spots()[0], 0); d = .2; } else if (D.state === 'fight') { for (const n of D.targets) n.hit(4, up); d = .5; } else { W.ui.skip(); d = .2; } }
      else if (c.k === 'duel') { const D = c.duel, B = D.B; last = c.S.who + ' ' + D.state; if (!B) { await wait(60); d = .02; } else if (D.state === 'wait') { H.place(D.center.add(vec(5, 0, 0)), 0); d = .2; } else if (D.state === 'fight') { for (const b of D.all) if (!b.dead) { b.guard = null; b.safe = 0; b.hold = false; b.hit(4, up); } d = .25; } else W.ui.skip(); }
      else if (c.k === 'boss') { last = 'hp ' + c.d.hp; for (const q of W.drones.alive(q => !q.police)) q.hit(1, up); d = .3; }
      go(d); if (c?.k === 'fix') G.keys.KeyE = false;
    } catch (e) { log.push('ERROR ' + key + ' ' + (e.stack || e).slice(0, 400)); break; }
    t += d; if (t > 100) { log.push('STUCK ' + key + ' ' + last + ' hero ' + [H.pos.x, H.pos.y, H.pos.z].map(Math.round) + ' ' + H.state); break; } if (performance.now() - real > 300) { real = performance.now(); await wait(4); }
  }
  G.keys.KeyE = false; log.push(`${key} ${t.toFixed(1)} ${last}`, `the end: mission ${W.save.mission} step ${W.save.step} done ${W.save.done} free ${!!W.free}`); return log.length;
}
