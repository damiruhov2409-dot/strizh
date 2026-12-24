// World with friends: direct browser-to-browser links, joined by a short room code. Everything received is checked.
import * as THREE from 'three';
import { Peer } from 'peerjs';
import { Actor, Scarf, Wings } from './actor.js';
import { dressHero } from './people.js';
import { Thread } from './thread.js';
import { prepare } from './hero.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PRE = 'strizh-game-v1-', MAX = 8;
export const code = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => AB[b % AB.length]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const str = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, n), num = (a, n, lim = 2e7) => Array.isArray(a) && a.length === n && a.every(x => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < lim);
const CLIPS = new Set(['idle', 'walk', 'run', 'stride', 'dash', 'crouch', 'swing', 'swing_m', 'zip', 'leap', 'release', 'flip', 'glide', 'landing', 'kick', 'punch', 'punch_m', 'guard', 'victory', 'stand', 'jab', 'cross', 'hook', 'upper', 'kick1', 'kick2', 'kick3', 'flykick', 'airpunch', 'fall', 'roll', 'stance', 'shoot', 'shoot_m', 'swing_b', 'swing_b_m', 'swing_f', 'swing_f_m', 'swim', 'tread', 'drive', 'sit', 'stand2', 'hurt', 'dizzy']);
const open = id => new Promise((ok, no) => { const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }), t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 15000); p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', e => { clearTimeout(t); no(e); }); });

export class Net {
  constructor(name) { this.name = str(name, 16) || 'Стриж'; this.links = new Map(); this.players = new Map(); this.t = 0; this.on = {}; }
  async host(world) { this.isHost = true; this.world = world; for (let i = 0; ; i++) { this.code = code(); try { this.peer = await open(PRE + this.code); break; } catch (e) { if (e.type !== 'unavailable-id' || i > 3) throw e; } } this.id = this.peer.id; this.peer.on('connection', c => { if (this.links.size >= MAX - 1) { c.on('open', () => c.close()); return; } this.wire(c); }); this.peer.on('disconnected', () => { if (!this.peer.destroyed) this.peer.reconnect(); }); return this.code; }
  async join(cd) { this.code = cleanCode(cd); this.peer = await open(); this.id = this.peer.id; const c = this.peer.connect(PRE + this.code, { reliable: true, serialization: 'json' }); return new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), 15000); this.peer.on('error', e => { clearTimeout(t); no(e); }); this.gotWorld = w => { clearTimeout(t); ok(w); }; this.wire(c); }); }
  wire(c) {
    c.on('open', () => { this.links.set(c.peer, c); c.send({ t: 'hi', id: this.id, name: this.name }); if (this.isHost) { c.send({ t: 'world', seed: this.world.seed, name: this.world.name, time: this.world.time }); for (const [id, p] of this.players) c.send({ t: 'hi', id, name: p.name }); } });
    c.on('data', d => { try { this.take(c, d); } catch { /* a malformed message is simply ignored */ } }); const bye = () => { if (!this.links.delete(c.peer)) return; if (this.isHost) { this.leave(c.peer); this.send({ t: 'bye', id: c.peer }); } else { for (const id of [...this.players.keys()]) this.leave(id); this.on.lost?.(); } }; c.on('close', bye); c.on('error', bye);
  }
  send(m, but) { for (const [id, c] of this.links) if (id !== but && c.open) c.send(m); }
  take(c, d) {
    if (!d || typeof d !== 'object') return; const id = this.isHost ? c.peer : str(d.id, 80); if (d.t === 'world' && !this.isHost) { if (!Number.isInteger(d.seed) || d.seed < 0 || d.seed > 1e9) return; this.gotWorld?.({ seed: d.seed, name: str(d.name, 28), time: ['day', 'sunset', 'night', 'storm', 'dawn'].includes(d.time) ? d.time : 'sunset' }); return; } if (!id || id === this.id) return;
    if (d.t === 'hi') { if (this.players.size < MAX) { const nw = !this.players.has(id); this.players.set(id, { ...(this.players.get(id) || {}), id, name: str(d.name, 16) || 'Стриж' }); if (nw) this.on.join?.(this.players.get(id)); } }
    else if (d.t === 's') { const p = this.players.get(id); if (!p || !num(d.p, 3, 1e5) || !num(d.q, 4, 2) || !num(d.v, 3, 200)) return; p.next = { p: V(...d.p), q: new THREE.Quaternion(...d.q).normalize(), v: V(...d.v), clip: CLIPS.has(d.c) ? d.c : 'idle', rate: Math.min(2.2, Math.max(.3, +d.r || 1)), rope: num(d.w, 3, 1e5) ? V(...d.w) : null, hand: d.h === 'L' ? 'L' : 'R', down: !!d.d, car: num(d.k, 7) ? d.k : null }; p.seen = performance.now(); }
    else if (d.t === 'chat') { const p = this.players.get(id), text = str(d.text, 140); if (p && text) this.on.chat?.(p.name, text); } else if (d.t === 'hit') { if (d.to === this.id && num(d.v, 3, 60)) this.on.hit?.(V(...d.v)); } else if (d.t === 'bye' && !this.isHost) this.leave(id); else if (d.t !== 'bye' && d.t !== 'hit') return;
    if (this.isHost && d.t !== 'bye') this.send({ ...d, id }, id);
  }
  leave(id) { const p = this.players.get(id); if (!p) return; this.players.delete(id); p.body?.off(); this.on.leave?.(p); }
  chat(text) { this.send({ t: 'chat', id: this.id, text: str(text, 140) }); }
  hit(id, v) { this.send({ t: 'hit', id: this.id, to: id, v: v.toArray().map(x => +x.toFixed(2)) }); }
  tick(dt, H) { if ((this.t -= dt) > 0) return; this.t = 1 / 15; const f = a => a.map(x => +x.toFixed(3)), A = H.a; this.send({ t: 's', id: this.id, p: f(H.a.rag ? H.pos.toArray() : A.root.position.toArray()), q: f(A.pivot.quaternion.toArray()), v: f(H.v.toArray()), c: A.rag ? 'crouch' : A.cur, r: +(A.act[A.cur]?.timeScale || 1).toFixed(2), w: H.rope ? f(H.rope.p.toArray()) : H.state === 'zip' ? f(H.z.p.toArray()) : 0, h: H.rope?.hand || 'R', d: A.rag ? 1 : 0, k: H.car ? [...f(Object.values(H.car.body.rotation())), H.carHue || 0, Math.max(0, KINDS.indexOf(H.car.k)), +(H.K.st || 0).toFixed(2)] : 0 }); }
  close() { this.peer?.destroy(); }
}
const HUES = ['#ef6a4c', '#b79bff', '#ffd24a', '#7be08a', '#ff8fb4', '#8fd3ff', '#c9f06a'];
const KINDS = ['sedan', 'hatch', 'suv', 'sport', 'pickup', 'van', 'classic', 'taxi', 'police', 'ambulance', 'bus', 'truck'];
export class Friend {                    // another player, drawn from the last few messages
  constructor(W, p, i) {
    this.W = W; this.p = p; const A = this.a = new Actor(W.gltf.strizh, W.scene); prepare(A); A.model.position.y = -.9; this.scarf = new Scarf(A); const hue = HUES[i % HUES.length]; this.thread = new Thread(W.scene, hue); this.wings = new Wings(A, W.scene, hue); this.wing = 0; this.pos = V(0, -80, 0); this.q = new THREE.Quaternion(); this.v = V(); this.r = .7; this.arm = 0; A.play('idle', 0);
    { const h = {}; new THREE.Color(hue).getHSL(h); dressHero(A.model, W.gltf.strizh.hero, (h.h - .487) * Math.PI * 2); A.detail(0); }                 // his own colour instead of teal
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '600 52px Bahnschrift, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = Math.min(500, g.measureText(p.name).width + 48); g.fillStyle = 'rgba(12,30,36,.72)'; g.beginPath(); g.roundRect(256 - w / 2, 10, w, 76, 20); g.fill(); g.fillStyle = hue; g.fillText(p.name, 256, 50); this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, fog: false, transparent: true })); W.scene.add(this.tag); p.body = this;
  }
  ride(k) {
    if (!k) { if (this.car) { this.W.scene.remove(this.car); this.W.city.traffic.ghosts.delete(this.car.car); this.car = null; } return; }
    if (!this.car || this.car.kind !== k[5]) { this.ride(null); this.car = this.W.city.carModel('#' + (Math.abs(k[4]) & 0xffffff).toString(16).padStart(6, '0'), KINDS[k[5]]); this.car.kind = k[5]; this.car.quaternion.set(k[0], k[1], k[2], k[3]).normalize(); this.W.scene.add(this.car); }
    const o = this.car, g = o.car, q = new THREE.Quaternion(k[0], k[1], k[2], k[3]).normalize(), v = this.p.next.v; o.quaternion.slerp(q, .25); o.position.copy(this.pos).add(V(0, -.55, 0)); g.st = k[6] * .4; g.spin += V(0, 0, 1).applyQuaternion(o.quaternion).dot(v) / 60 / g.M.R; g.bits = this.W.sky.T.lit > .3 ? 4096 : 0;
  }
  hit(n, dir) { this.W.net.hit(this.p.id, dir.clone().multiplyScalar(14).add(V(0, 5, 0))); }
  render(dt, cam) {
    const n = this.p.next; if (!n) return; if (n !== this.last) { this.last = n; this.target = n.p.clone(); if (this.pos.distanceTo(n.p) > 40) this.pos.copy(n.p); if (n.rope && !this.rope) this.thread.fire(this.pos, n.rope, V(0, 0, 1)); if (!n.rope && this.rope) this.thread.release(); this.rope = n.rope; if (n.rope && this.thread.to && n.rope.distanceTo(this.thread.to) > 1) this.thread.fire(this.pos, n.rope, V(0, 0, 1)); }
    this.target.addScaledVector(n.v, dt); this.pos.addScaledVector(n.v, dt).lerp(this.target, 1 - Math.exp(-9 * dt)); this.q.slerp(n.q, 1 - Math.exp(-12 * dt)); const A = this.a; this.ride(n.car); A.root.visible = !n.car; if (this.lod !== (this.pos.distanceTo(cam) > 16)) { this.lod = this.pos.distanceTo(cam) > 16; A.detail(this.lod ? 1 : 0); } A.root.position.copy(this.pos); A.pivot.quaternion.copy(this.q); A.play(n.clip, .15, n.rate); A.animate(dt); this.arm += ((this.rope ? 1 : 0) - this.arm) * Math.min(1, dt * 12); if (this.rope) A.reach(n.hand, this.rope, this.arm); this.scarf.update(dt, n.v); this.wing += ((A.cur === 'glide' && !n.car && n.v.y > -14 ? 1 : 0) - this.wing) * (1 - Math.exp(-12 * dt)); this.wings.update(dt, this.wing); this.thread.update(dt, A.bones['hand' + n.hand].getWorldPosition(V()), 1, cam); const d = this.pos.distanceTo(cam), s = Math.max(1.6, d * .055); this.tag.position.copy(this.pos).add(V(0, 1.5 + s * .1, 0)); this.tag.scale.set(s * 1.6, s * .3, 1);
  }
  off() { const s = this.W.scene; this.ride(null); s.remove(this.a.root, this.tag, this.wings.mesh); this.thread.all.forEach(m => s.remove(m)); }
}
