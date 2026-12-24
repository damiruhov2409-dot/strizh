// Real rooms. The floor you are about to reach is opened for real: walls with window holes, breakable panes,
// partitions, stairs, furniture. Everything else keeps the cheap painted rooms of the facade shader.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { G, U, SX, SZ, groups, rng, SIGNS } from './city.js';
import { S, U as L, RoomBatch, surfaceMaterial, roomShader } from './roomlight.js';
import { Furniture, ITEMS, D } from './furniture.js';
import { furnish } from './rooms.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TH = .32, RUN = 3, SW = 1.4, MAXOPEN = 3, UP = V(0, 1, 0);
const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const NRM = [V(0, 0, 1), V(0, 0, -1), V(1, 0, 0), V(-1, 0, 0)], UDIR = [1, -1, -1, 1];
const WHITE = C('#ece9e2'), TRIM = C('#f1efe9'), STEEL = C('#6d7579'), SILL = C('#6a4a31'), WOODC = C('#a9825a'), LAMPC = [3.2, 2.7, 2.05], PANEL = [2.9, 2.85, 2.6];

// where people can sit: how far from the middle to the side, how far forward
const SEAT = { sofa_a: [.42, .02], sofa_b: [.62, .06], armchair: [0, .04], lounge: [0, .02], bench: [.35, 0], bench_b: [.35, 0], chair: [0, 0], ochair: [0, 0] };
export class Interiors {
  constructor(W, packs) {
    this.W = W; this.open = []; this.queue = []; this.t = 0; this.grid = new Map(); this.shards = [];
    for (const t of W.city.tiers) { const k = this.key(t.x, t.z); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(t); t.id = this.grid.get(k).length + ':' + k; }
    for (const L of this.grid.values()) this.blind(L); W.city.land.onTiers = (L, on) => on ? this.join(L) : this.part(L);
    this.mat = surfaceMaterial(); this.furn = new Furniture(W.scene, packs);
    this.glassM = new THREE.MeshPhysicalMaterial({ color: '#a9c6c8', roughness: .05, metalness: 0, transparent: true, opacity: .16, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false });
    this.wallGlass = new THREE.MeshStandardMaterial({ color: '#cfe2e2', roughness: .04, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false }); this.wallGlass.onBeforeCompile = sh => roomShader(sh, false);
    this.lamps = [0, 1].map(() => { const l = new THREE.PointLight('#ffdcae', 0, 15, 1.7); l.position.set(0, -50, 0); W.scene.add(l); return l; });
    // glass splinters
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.4, 0, .5, -.3, 0, .1, .6, 0], 3)); tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); this.sm = new THREE.InstancedMesh(tri, new THREE.MeshStandardMaterial({ color: '#d5efef', roughness: .08, metalness: .3, side: THREE.DoubleSide, transparent: true, opacity: .75, emissive: '#7fb6b8', emissiveIntensity: .25 }), 420); this.sm.frustumCulled = false; this.sm.count = 0; W.scene.add(this.sm);
    // chairs near you are loose bodies, the rest stand still until you come close
    this.loose = {}; for (const [n, cnt, h, r, hh] of [['chair', 14, .485, .2, .48], ['ochair', 18, .55, .27, .55]]) { const mesh = this.furn.loose(n, cnt, -h), M = new THREE.Matrix4().makeTranslation(0, -60, 0); this.loose[n] = Array.from({ length: cnt }, (_, i) => { mesh.setMatrixAt(i, M); const body = W.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -60 - i, 0).setAngularDamping(.9).setLinearDamping(.35).setEnabled(false)); W.world.createCollider(RAPIER.ColliderDesc.cuboid(r, hh, r).setDensity(60).setFriction(.7).setCollisionGroups(groups(G.PROP, 0xffff)), body); const o = { body, mesh, i, h, prop: true, indoor: true, used: null, it: null }; W.city.props.push(o); return o; }); }
  }
  /** Which walls hide something else inside them: no rooms there. */
  blind(L) { for (const t of L) t.shut = t.w < 8.4 || t.d < 8.4 || L.some(o => o !== t && Math.abs(o.x - t.x) < (o.w + t.w) / 2 - .5 && Math.abs(o.z - t.z) < (o.d + t.d) / 2 - .5 && Math.min(o.y1, t.y1) - Math.max(o.y0, t.y0) > 1); }
  /** A piece of the town has been built or taken away. */
  join(list) { const S = new Set(); for (const t of list) { const k = this.key(t.x, t.z); let L = this.grid.get(k); if (!L) this.grid.set(k, L = []); L.push(t); S.add(L); t.id = `n${Math.round(t.x * 4)},${Math.round(t.z * 4)},${Math.round(t.y0)}`; } for (const L of S) this.blind(L); }
  part(list) { for (const t of list) { const O = this.open.find(o => o.t === t); if (O) this.shutUp(O); const k = this.key(t.x, t.z), L = this.grid.get(k); if (!L) continue; L.splice(L.indexOf(t), 1); if (!L.length) this.grid.delete(k); } }
  key(x, z) { return Math.round(x / SX) + ',' + Math.round(z / SZ); }
  sixBox(b, x0, x1, y0, y1, z0, z1, c) {
    b.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 1, 1, c); b.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], 1, 1, c); b.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], 1, 1, c); b.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 1, 1, c); b.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 1, 1, c); b.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], 1, 1, c);
  }
  // ---- floors of a tier: 0 is the shop level when there is one
  N(t) { return t.nf + (t.shop ? 1 : 0); }
  yb(t, k) { return t.shop ? (k === 0 ? .06 : t.base + (k - 1) * t.fh) : t.base + k * t.fh; }
  top(t, k) { return this.yb(t, k) + (k === 0 && !t.shop ? (t.y0 > 0 ? .66 : .16) : k === 0 ? .16 : .12); }
  ceil(t, k) { return this.yb(t, k + 1) - .18; }
  floorAt(t, y) { for (let k = this.N(t) - 1; k > 0; k--) if (y >= this.yb(t, k)) return k; return 0; }
  // window and door holes of one side of one floor, in world coordinates along that side
  holes(t, k, s) {
    const len = s < 2 ? t.w : t.d, mid = s < 2 ? t.x : t.z, L = [], shop = t.shop && k === 0, st = this.W.city.styles[t.s], y = this.yb(t, k), near = this.grid.get(this.key(t.x, t.z)), n = NRM[s], py = y + 1.6, blocked = a => { const px = s < 2 ? a : t.x + n.x * (t.w / 2 + .5), pz = s < 2 ? t.z + n.z * (t.d / 2 + .5) : a; return near.some(o => o !== t && Math.abs(px - o.x) < o.w / 2 && Math.abs(pz - o.z) < o.d / 2 && py > o.y0 && py < o.y1); };
    if (shop) { const l = len + .25, m = Math.max(1, Math.round(l / 5)), cw = l / m; for (let i = 0; i < m; i++) { const at = u => mid + UDIR[s] * (-l / 2 + (i + u) * cw), add = (u0, u1, y0, y1, door) => { const a = at(u0), b = at(u1), c = (a + b) / 2; if (!blocked(c)) L.push({ id: i * 2 + (door ? 1 : 0), a0: Math.min(a, b), a1: Math.max(a, b), y0, y1, door }); }; add(.078, .664, .503, 3.2, false); add(.705, .928, .2, 3.2, true); } }
    else { const m = Math.max(1, Math.round(len / 3.3)), cw = len / m, h = t.fh; for (let i = 0; i < m; i++) { const c = mid - len / 2 + (i + .5) * cw; if (blocked(c)) continue; const y0 = y + ((1 - st.h) / 2 + 1 / 32) * h; L.push({ id: i, a0: c - st.w * cw / 2, a1: c + st.w * cw / 2, y0: Math.max(y0, this.top(t, k) + .02), y1: y0 + st.h * h }); } }
    return L.sort((a, b) => a.a0 - b.a0);
  }
  // ---- build one floor
  make(O, k) {
    const t = O.t, W = this.W, b = new RoomBatch(), g = new RoomBatch(), fr = new RoomBatch(), dc = new RoomBatch(), wg = new RoomBatch(), body = W.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), F = { t, k, body, handles: [], panes: [], spots: [], seats: [], lamps: [], items: [], R: rng((Math.round(t.x * 7) * 73856093) ^ (Math.round(t.z * 7) * 19349663) ^ ((k + 3) * 83492791) ^ Math.round(t.y0)) }, R = F.R;
    const tagIn = { kind: 'inside' }, tagOut = { kind: 'building', tier: t }, y0 = this.top(t, k), y1 = this.ceil(t, k), n = this.N(t), shop = t.shop && !k, flat = t.type === 'flat' && !shop, X = t.w / 2 - TH, Z = t.d / 2 - TH, hz = Math.max(t.d > 19 ? 2.4 : 1.9, Z - 10.4), sx = t.x, sz0 = t.z - hz + .02, sz1 = sz0 + SW, bx0 = t.x - X, bx1 = t.x + X, HS = [0, 1, 2, 3].map(s => this.holes(t, k, s));
    const col = (x0, x1, a, c, z0, z1, tag = tagIn, q) => { if (x1 - x0 < .01 || c - a < .01 || z1 - z0 < .01) return; const D = RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (c - a) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (a + c) / 2, (z0 + z1) / 2).setFriction(.7).setCollisionGroups(groups(G.WORLD, 0xffff)); if (q) D.setRotation(q); const h = W.world.createCollider(D, body); W.city.info.set(h.handle, tag); F.handles.push(h.handle); return h; };
    const M4 = (x, y, z, a, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, a), V(sx, sy, sz));
    // a thing: name, place, turn; big things can be bumped into
    const thing = (n, x, y, z, a, o = {}) => { const I = ITEMS[n], s = o.s || 1, sX = o.sx || s, sY = o.sy || s, sZ = o.sz || s, it = { n, m: M4(x, y, z, a, sX, sY, sZ), rm: o.rm || b.rm, c: o.c, F }; F.items.push(it); if (!I) return it; if (SEAT[n] && !o.empty) { const [u, v] = SEAT[n], q = u ? (R() < .5 ? -u : u) : 0; F.seats.push({ p: V(x + Math.cos(a) * q + Math.sin(a) * v, y, z - Math.sin(a) * q + Math.cos(a) * v), a, n, it: null }); if (n === 'chair' || n === 'ochair') { const s = F.seats.at(-1); s.it = it; s.p.set(x, y, z); } } const [w, h, d] = [I.s[0] * sX, I.s[1] * sY, I.s[2] * sZ];
      if (n === 'chair' || n === 'ochair') { it.dyn = n; it.p = V(x, y, z); it.a = a; } else if (!o.ghost && h > .3 && w * d > .05 && y - y0 < 1.3) { const wall = I.a === 'wall', cz = wall ? d / 2 : 0, cy = y + (wall && I.p !== 'own' ? 0 : h / 2), q = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, ox = Math.sin(a) * cz, oz = Math.cos(a) * cz; col(x + ox - w / 2, x + ox + w / 2, cy - h / 2, cy + h / 2, z + oz - d / 2, z + oz + d / 2, tagIn, q); }
      if (!o.noblob && y - y0 < .06 && w * d > .02) { const wall = I.a === 'wall', cz = wall ? d / 2 : 0; F.items.push({ n: 'blob', m: M4(x + Math.sin(a) * cz, y0 + .012, z + Math.cos(a) * cz, a, w * 1.16 + .16, 1, d * 1.16 + .16), rm: it.rm }); } return it; };
    // one room: a box seen from inside, with holes where the doors and windows are
    const room = (x0, z0, x1, z1, m, holes = {}) => {
      let win = 0; const ops = [0, 1, 2, 3].map(s => { const at = s === 0 ? z1 >= t.z + Z - .01 : s === 1 ? z0 <= t.z - Z + .01 : s === 2 ? x1 >= bx1 - .01 : x0 <= bx0 + .01, lo = s < 2 ? x0 : z0, hi = s < 2 ? x1 : z1, L = [...(holes[s] || [])]; if (at) for (const h of HS[s]) if (h.a1 > lo + .05 && h.a0 < hi - .05) { L.push({ a0: Math.max(lo, h.a0), a1: Math.min(hi, h.a1), y0: h.door ? y0 : h.y0, y1: Math.min(h.y1, y1), win: h }); win |= 1 << s; } return L.sort((a, b) => a.a0 - b.a0); });
      const rm = { R: [x0, z0, x1, z1], S: [y0, y1, win, (m.lamp ?? 1) + (m.panel ? 4 : 0)], win, m }; for (const q of [b, dc, wg, g, fr]) q.rm = rm;
      const wc = s => (m.accent?.s === s ? m.accent : m);
      for (let s = 0; s < 4; s++) { const pl = s === 0 ? z1 : s === 1 ? z0 : s === 2 ? x1 : x0, lo = s < 2 ? x0 : z0, hi = s < 2 ? x1 : z1, w = wc(s), N = NRM[s].clone().negate().toArray(), sg = s % 2 ? 1 : -1, P = (a, y, o = 0) => s < 2 ? [a, y, pl + sg * o] : [pl + sg * o, y, a], flip = s === 0 || s === 3;
        const q = (a0, a1, c0, c1, o = 0, c = w.wall, l = w.wl) => { if (a1 - a0 < .004 || c1 - c0 < .004) return; const [A, B] = flip ? [a1, a0] : [a0, a1]; b.quad(P(A, c0, o), P(B, c0, o), P(B, c1, o), P(A, c1, o), N, c, l); }, cap = (a0, a1, y, o, c, l, up) => { const [A, B] = (flip ? 1 : 0) ^ (up ? 0 : 1) ? [a1, a0] : [a0, a1]; b.quad(P(A, y, o), P(B, y, o), P(B, y, 0), P(A, y, 0), [0, up ? 1 : -1, 0], c, l); };
        const band = (a0, a1, c0, c1, o, c, l) => { if (a1 - a0 < .02) return; q(a0, a1, c0, c1, o, c, l); cap(a0, a1, c1, o, c, l, true); if (c0 > y0 + .02) cap(a0, a1, c0, o, c, l, false); };
        let a = lo, sk = lo; for (const h of ops[s]) { q(a, h.a0, y0, y1); q(h.a0, h.a1, y0, h.y0); q(h.a0, h.a1, h.y1, y1); if (h.y0 < y0 + .1) { band(sk, h.a0 - (h.win ? 0 : .09), y0, y0 + .10, .016, TRIM, S.plain); sk = h.a1 + (h.win ? 0 : .09); } a = Math.max(a, h.a1); } q(a, hi, y0, y1); band(sk, hi, y0, y0 + .10, .016, TRIM, S.plain); if (m.cornice) { q(lo, hi, y1 - .07, y1, .05, WHITE, S.plain); cap(lo, hi, y1 - .07, .05, WHITE, S.plain, false); }
        // window niche: sides, sill, frame that stays when the glass goes
        for (const h of ops[s]) if (h.win) { const out = (s < 2 ? t.d : t.w) / 2 - (s < 2 ? Z : X) - .11 + (shop ? .12 : 0), dn = NRM[s], Q = (a, y, o) => P(a, y, -o), sd = NRM[s < 2 ? 2 : 0]; const side = (at, dir) => { const nn = sd.clone().multiplyScalar(dir).toArray(), f = (s < 2 ? 1 : -1) * dir * (s % 2 ? -1 : 1) > 0; const A = Q(at, h.y0, 0), B = Q(at, h.y0, out), E = Q(at, h.y1, out), G = Q(at, h.y1, 0); if (f) b.quad(B, A, G, E, nn, WHITE, S.plain); else b.quad(A, B, E, G, nn, WHITE, S.plain); }; side(h.a0, 1); side(h.a1, -1);
          const flat2 = (y, up) => { const [A, B] = (flip ? 1 : 0) ^ (up ? 1 : 0) ? [h.a0, h.a1] : [h.a1, h.a0]; b.quad(Q(A, y, 0), Q(B, y, 0), Q(B, y, out), Q(A, y, out), [0, up ? 1 : -1, 0], WHITE, S.plain); }; flat2(h.y1, false); if (h.y0 > y0 + .05) { flat2(h.y0, true); if (!shop) { const e = .10, z0 = s < 2 ? Math.min(pl, pl + sg * e) : h.a0 - .05, z1 = s < 2 ? Math.max(pl, pl + sg * e) : h.a1 + .05, x0 = s < 2 ? h.a0 - .05 : Math.min(pl, pl + sg * e), x1 = s < 2 ? h.a1 + .05 : Math.max(pl, pl + sg * e); b.box(x0, x1, h.y0 - .03, h.y0 + .006, z0, z1, TRIM, S.plain); } }
          const c0 = Q(0, 0, out - .045)[s < 2 ? 2 : 0], c1 = Q(0, 0, out + .02)[s < 2 ? 2 : 0], ba = (a0, a1, v0, v1) => s < 2 ? b.box(a0, a1, v0, v1, Math.min(c0, c1), Math.max(c0, c1), shop ? STEEL : TRIM, S.plain) : b.box(Math.min(c0, c1), Math.max(c0, c1), v0, v1, a0, a1, shop ? STEEL : TRIM, S.plain), e = .055; ba(h.a0, h.a0 + e, h.y0, h.y1); ba(h.a1 - e, h.a1, h.y0, h.y1); ba(h.a0, h.a1, h.y1 - e, h.y1); if (h.y0 > y0 + .05) ba(h.a0, h.a1, h.y0, h.y0 + e); }
      }
      // floor and ceiling, with the stairwell cut out
      const cut = holes.stair, plane = (y, up, c, l, hole) => { const q = (a, e, f, h) => { if (e - a < .01 || h - f < .01) return; if (up) b.quad([a, y, h], [e, y, h], [e, y, f], [a, y, f], [0, 1, 0], c, l); else b.quad([a, y, f], [e, y, f], [e, y, h], [a, y, h], [0, -1, 0], c, l); }; if (!hole) q(x0, x1, z0, z1); else { const [a, e, f, h] = hole; q(x0, a, z0, z1); q(e, x1, z0, z1); q(a, e, z0, f); q(a, e, h, z1); } };
      plane(y0, true, m.floor, m.fl, cut && k > 0 && cut); plane(y1, false, m.ceil || WHITE, m.cl || S.paint, cut && k < n - 1 && cut);
      // lamps stand exactly where the light of the room comes from
      const nx = Math.max(1, Math.round((x1 - x0) / 3.9)), nz = Math.max(1, Math.round((z1 - z0) / 3.9)); if (m.lamp !== 0) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + .5) * (x1 - x0) / nx, z = z0 + (j + .5) * (z1 - z0) / nz; if (cut && k < n - 1 && x > cut[0] - .7 && x < cut[1] + .7 && z > cut[2] - .3 && z < cut[3] + .3) continue; F.lamps.push(V(x, y1 - .5, z)); if (m.panel) { b.box(x - .64, x + .64, y1 - .045, y1 - .002, z - .19, z + .19, WHITE, S.plain, 't'); b.quad([x - .60, y1 - .048, z - .15], [x + .60, y1 - .048, z - .15], [x + .60, y1 - .048, z + .15], [x - .60, y1 - .048, z + .15], [0, -1, 0], PANEL, S.glow); } else if (m.pendant && y1 - y0 > 2.6) thing('pendant', x, y1, z, 0, { rm, ghost: true, noblob: true, sy: m.pendant }); else { for (let e = 0; e < 14; e++) { const a = e / 14 * 6.2832, c = (e + 1) / 14 * 6.2832, r = .24, A = [x + Math.cos(a) * r, y1 - .07, z + Math.sin(a) * r], B = [x + Math.cos(c) * r, y1 - .07, z + Math.sin(c) * r]; b.quad([x, y1 - .075, z], A, B, [x, y1 - .075, z], [0, -1, 0], LAMPC, S.glow); b.quad(A, [A[0], y1, A[2]], [B[0], y1, B[2]], B, [Math.cos((a + c) / 2), 0, Math.sin((a + c) / 2)], WHITE, S.plain); } } }
      return rm;
    };
    // a wall between rooms: only the body and the door casing, the faces belong to the rooms
    const divide = (ax, at, lo, hi, doors = [], th = .1) => { const bx = (a0, a1, c0, c1) => ax ? col(at - th / 2, at + th / 2, c0, c1, a0, a1) : col(a0, a1, c0, c1, at - th / 2, at + th / 2); let a = lo; for (const h of doors.slice().sort((p, q) => p.a0 - q.a0)) { bx(a, h.a0, y0, y1); bx(h.a0, h.a1, h.y1, y1); a = h.a1; const wi = th / 2 + .022, fb = (a0, a1, c0, c1) => ax ? b.box(at - wi, at + wi, c0, c1, a0, a1, h.frame || TRIM, h.fl || S.plain) : b.box(a0, a1, c0, c1, at - wi, at + wi, h.frame || TRIM, h.fl || S.plain); fb(h.a0 - .07, h.a0 + .012, y0, h.y1 + .07); fb(h.a1 - .012, h.a1 + .07, y0, h.y1 + .07); fb(h.a0, h.a1, h.y1 - .012, h.y1 + .07); const wt = th / 2 + .016; ax ? b.box(at - wt, at + wt, y0 - .03, y0 + .008, h.a0, h.a1, flat ? SILL : STEEL, S.plain) : b.box(h.a0, h.a1, y0 - .03, y0 + .008, at - wt, at + wt, flat ? SILL : STEEL, S.plain); } bx(a, hi, y0, y1); };
    const E = { S: this, F, t, k, n, R, b, dc, wg, y0, y1, X, Z, hz, HS, bx0, bx1, room, divide, thing, col, tagIn, shop, flat, D, sx, sz0, sz1, RUN };
    E.decal = (c, P, n) => { const [u, v, w, h] = c; dc.quad(P[0], P[1], P[2], P[3], n, [1, 1, 1], 1, [u / 8, 1 - (v + h) / 8, (u + w) / 8, 1 - v / 8]); };
    // slab under this floor
    const cut = [sx - RUN + .75, sx + RUN, sz0, sz1], up = k < n - 1; { const q = (a, e, f, h) => col(a, e, this.yb(t, k) - .17, y0, f, h); if (k > 0) { q(bx0, cut[0], t.z - Z, t.z + Z); q(cut[1], bx1, t.z - Z, t.z + Z); q(cut[0], cut[1], t.z - Z, cut[2]); q(cut[0], cut[1], cut[3], t.z + Z); } }
    // outer walls: body, panes and their thin bars
    b.rm = g.rm = fr.rm = { R: [bx0, t.z - Z, bx1, t.z + Z], S: [y0, y1, 0, .5] };
    for (let s = 0; s < 4; s++) {
      const nr = NRM[s], half = s < 2 ? t.d / 2 : t.w / 2, len = (s < 2 ? t.w : t.d) / 2, mid = s < 2 ? t.x : t.z, out = half - .02 + (shop ? .12 : 0), inn = half - TH, sg = s % 2 ? -1 : 1, base = s < 2 ? t.z : t.x, d0 = base + Math.min(sg * inn, sg * out), d1 = base + Math.max(sg * inn, sg * out), wb = (a0, a1, c0, c1) => s < 2 ? col(a0, a1, c0, c1, d0, d1, tagOut) : col(d0, d1, c0, c1, a0, a1, tagOut);
      let a = mid - len; for (const h of HS[s]) {
        wb(a, h.a0, y0, y1); a = h.a1; if (!h.door) wb(h.a0, h.a1, y0, h.y0); wb(h.a0, h.a1, Math.min(h.y1, y1), y1); if (h.door) continue; const id = `${k}.${s}.${h.id}`, plane = base + sg * (out - .09), c = (h.a0 + h.a1) / 2, ce = s < 2 ? V(c, (h.y0 + h.y1) / 2, plane) : V(plane, (h.y0 + h.y1) / 2, c), P = { id, t, F, k, s, c: ce, n: nr, w: h.a1 - h.a0, h: Math.min(h.y1, y1) - h.y0, y0: h.y0, y1: Math.min(h.y1, y1), broken: !!t.broken?.has(id) }; F.panes.push(P); if (P.broken) continue;
        P.gi = g.p.length / 3; const e = P.w / 2, Pt = (u, y, o = 0) => s < 2 ? [c + u, y, plane + o] : [plane + o, y, c + u]; g.quad(Pt(-e, P.y0), Pt(e, P.y0), Pt(e, P.y1), Pt(-e, P.y1), nr.toArray(), [1, 1, 1]);
        P.fi = fr.p.length / 3; const bar = (u0, u1, v0, v1) => s < 2 ? fr.box(c + u0, c + u1, v0, v1, plane - .03, plane + .03, shop ? STEEL : TRIM, S.plain) : fr.box(plane - .03, plane + .03, v0, v1, c + u0, c + u1, shop ? STEEL : TRIM, S.plain); bar(-.028, .028, P.y0, P.y1); if (P.h > 1.8 && !shop) bar(-e, e, (P.y0 + P.y1) / 2 - .025, (P.y0 + P.y1) / 2 + .025); P.fn = fr.p.length / 3 - P.fi;
        P.col = s < 2 ? col(h.a0, h.a1, P.y0, P.y1, plane - .03, plane + .03, { kind: 'building', tier: t, pane: P }) : col(plane - .03, plane + .03, P.y0, P.y1, h.a0, h.a1, { kind: 'building', tier: t, pane: P });
      } wb(a, mid + len, y0, y1);
    }
    furnish(E, cut); this.stairs(E, cut, up);
    F.group = new THREE.Group(); F.group.add(b.mesh(this.mat)); if (g.p.length) { F.gm = g.mesh(this.glassM, false); F.fm = fr.mesh(this.mat); F.group.add(F.gm, F.fm); } if (dc.p.length) F.group.add(dc.mesh(this.furn.decal, false)); if (wg.p.length) F.group.add(wg.mesh(this.wallGlass, false)); W.scene.add(F.group); this.dirty = true;
    return F;
  }
  // a real flight: treads with a lip, risers, closed sides, a rail with balusters, a skirt along the wall
  stairs(E, cut, up) {
    const { b, y0, y1, sx, sz0, sz1, k, t, col, D, n, F } = E, RAILC = C('#8a5f3c'), IRON = C('#2b2f31'), stone = E.shop || t.type === 'office', TR = stone ? C('#cfc9bd') : C('#a87c50'), TL = stone ? S.marble : S.oak; b.rm = F.hall;
    const balus = (x0, x1, yA, yB, z) => { const L = x1 - x0, m = Math.max(2, Math.round(L / .125)), Y = x => yA + (yB - yA) * (x - x0) / L; for (let i = 0; i <= m; i++) { const x = x0 + L * i / m, w = i % m ? .008 : .022, f = Y(x); b.box(x - w, x + w, f, f + .92, z - w, z + w, IRON, S.plain, 'td'); } const h = .055, A = [x0 - .03, yA + .92], B = [x1 + .03, yB + .92], w = .028, q = (dy, sgn, nn) => sgn; const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
      b.quad([A[0], A[1], z + w], [B[0], B[1], z + w], [B[0], B[1] + h, z + w], [A[0], A[1] + h, z + w], [0, 0, 1], RAILC, S.oak); b.quad([B[0], B[1], z - w], [A[0], A[1], z - w], [A[0], A[1] + h, z - w], [B[0], B[1] + h, z - w], [0, 0, -1], RAILC, S.oak); b.quad([A[0], A[1] + h, z + w], [B[0], B[1] + h, z + w], [B[0], B[1] + h, z - w], [A[0], A[1] + h, z - w], [nx, ny, 0], RAILC, S.oak); b.quad([A[0], A[1], z - w], [B[0], B[1], z - w], [B[0], B[1], z + w], [A[0], A[1], z + w], [-nx, -ny, 0], RAILC, S.oak); b.box(A[0] - .004, A[0], A[1], A[1] + h, z - w, z + w, RAILC, S.oak); b.box(B[0], B[0] + .004, B[1], B[1] + h, z - w, z + w, RAILC, S.oak); };
    if (up) {
      const H = this.top(t, k + 1) - y0, m = Math.round(H / .172), x0 = sx - E.RUN, dx = E.RUN * 2 / m, r = H / m, zi = sz1 - .05, zw = sz0, Y = x => y0 + (x - x0) / (E.RUN * 2) * H;
      for (let i = 0; i < m; i++) { const x = x0 + i * dx, y = y0 + i * r; b.quad([x, y, zw], [x, y, zi], [x, y + r - .03, zi], [x, y + r - .03, zw], [-1, 0, 0], WHITE, S.plain); b.box(x - .028, x + dx, y + r - .034, y + r, zw, zi + .035, TR, TL, 'rb'); }
      // outer string and the wall under it, soffit
      const o0 = -.20, z = sz1, under = k === 0; b.quad([x0 - .02, y0, z], [x0 + E.RUN * 2, under ? y0 : Y(x0 + E.RUN * 2) - .36, z], [x0 + E.RUN * 2, Y(x0 + E.RUN * 2) + .02, z], [x0 - .02, y0 + .10, z], [0, 0, 1], WHITE, under ? S.paint : S.plain); if (!under) { const a = x0 + .36 / H * E.RUN * 2; b.quad([a, y0, zw], [x0 + E.RUN * 2, Y(x0 + E.RUN * 2) - .36, zw], [x0 + E.RUN * 2, Y(x0 + E.RUN * 2) - .36, z], [a, y0, z], [H / 6.9, -.87, 0], WHITE, S.paint); }
      b.quad([x0 - .02, y0 + .06, z + .012], [x0 + 2 * E.RUN, y0 + H - .10, z + .012], [x0 + 2 * E.RUN, y0 + H + .06, z + .012], [x0 - .02, y0 + .20, z + .012], [0, 0, 1], TRIM, S.plain); if (under) b.quad([x0 + 2 * E.RUN, y0, z], [x0 + 2 * E.RUN, y0, zw], [x0 + 2 * E.RUN, y0 + H, zw], [x0 + 2 * E.RUN, y0 + H, z], [1, 0, 0], WHITE, S.paint);
      balus(x0 + .08, x0 + 2 * E.RUN, y0 + .16 + .04, y0 + H + .02, sz1 - .03);
      // hole edges in the ceiling
      const top = this.top(t, k + 1), e = y1; for (const [p, q, nn] of [[[cut[0], cut[3]], [cut[1], cut[3]], [0, 0, -1]], [[cut[1], cut[2]], [cut[0], cut[2]], [0, 0, 1]], [[cut[0], cut[2]], [cut[0], cut[3]], [1, 0, 0]], [[cut[1], cut[3]], [cut[1], cut[2]], [-1, 0, 0]]]) b.quad([q[0], e, q[1]], [p[0], e, p[1]], [p[0], top, p[1]], [q[0], top, q[1]], nn, TRIM, S.plain);
      const L = Math.hypot(E.RUN * 2, H), a = Math.atan2(H, E.RUN * 2), cx = sx + Math.sin(a) * .15, cy = y0 + H / 2 - Math.cos(a) * .15 + .02; col(cx - L / 2, cx + L / 2, cy - .15, cy + .15, sz0, sz1, E.tagIn, { x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) }); if (under) col(sx + .4, sx + E.RUN, y0, y0 + H / 2, sz0, sz1);
    }
    if (k > 0) { balus(cut[0] + .02, cut[1] - .05, y0, y0, sz1 + .05); col(cut[0], cut[1] - .9, y0, y0 + 1, sz1 + .01, sz1 + .09); }
  }
  kill(F) { const W = this.W; for (const h of F.handles) W.city.info.delete(h); W.world.removeRigidBody(F.body); W.scene.remove(F.group); F.group.traverse(o => o.geometry?.dispose()); F.dead = true; this.dirty = true; for (const n in this.loose) for (const c of this.loose[n]) if (c.used === F) this.rest(c, false); }
  // hand a loose chair back to its room
  rest(c, keep) { if (keep) { const p = c.body.translation(), a = c.body.rotation(), q = new THREE.Quaternion(a.x, a.y, a.z, a.w), o = V(0, -c.h, 0).applyQuaternion(q); c.it.p.set(p.x + o.x, p.y + o.y, p.z + o.z); c.it.m.compose(c.it.p, q, V(1, 1, 1)); c.it.q = q; c.it.hide = false; } c.used = c.it = null; c.body.setTranslation({ x: 0, y: -60 - c.i, z: 0 }, true); c.body.setEnabled(false); c.mesh.setMatrixAt(c.i, new THREE.Matrix4().makeTranslation(0, -60, 0)); c.mesh.instanceMatrix.needsUpdate = true; this.dirty = true; }
  chairs() {
    const I = this.W.hero.inside, p = this.W.hero.pos; for (const n in this.loose) for (const c of this.loose[n]) if (c.used && (c.used !== I?.F || c.body.isSleeping() && c.it.p.distanceTo(p) > 9 && V().copy(c.body.translation()).distanceTo(p) > 9)) this.rest(c, true); if (!I?.F) return;
    for (const it of I.F.items) if (it.dyn && !it.hide && it.p.distanceToSquared(p) < 30) { const c = this.loose[it.dyn].find(c => !c.used); if (!c) continue; c.used = I.F; c.it = it; it.hide = true; const q = it.q || new THREE.Quaternion().setFromAxisAngle(UP, it.a), o = V(0, c.h + .01, 0).applyQuaternion(q); c.body.setEnabled(true); c.body.setTranslation({ x: it.p.x + o.x, y: it.p.y + o.y, z: it.p.z + o.z }, true); c.body.setRotation(q, true); c.body.setLinvel({ x: 0, y: 0, z: 0 }, true); c.body.setAngvel({ x: 0, y: 0, z: 0 }, true); c.mesh.room(c.i, it.rm, it.c); this.dirty = true; }
  }

  // ---- opening and closing buildings
  caps(O) {
    const c = this.W.city, t = O.t; for (const h of O.caps) c.drop(h); O.caps = []; const tag = { kind: 'building', tier: t }, lo = this.top(t, O.f0), hi = this.ceil(t, O.f1); if (lo - t.y0 > .02) O.caps.push(c.solid(t.x, t.y0, t.z, t.w, lo - t.y0, t.d, tag)); O.caps.push(c.solid(t.x, hi, t.z, t.w, t.y1 + .6 - hi, t.d, tag)); this.uniforms();
  }
  uniforms() { for (let i = 0; i < 4; i++) { const O = this.open[i]; if (O) { const t = O.t; U.cutA.value[i].set(t.x - t.w / 2 - .2, t.z - t.d / 2 - .2, t.x + t.w / 2 + .2, t.z + t.d / 2 + .2); U.cutB.value[i].set(this.yb(t, O.f0) - (O.f0 ? 0 : 1), O.f1 === this.N(t) - 1 ? t.y1 : this.yb(t, O.f1 + 1)); } else U.cutB.value[i].set(1, 0); } }
  start(t, k) { if (t.shut) return null; let O = this.open.find(o => o.t === t); if (O) return O; if (this.open.length >= MAXOPEN) { const p = this.W.hero.pos, o = this.open.filter(o => o !== this.W.hero.inside?.O).sort((a, b) => this.dist(b.t, p) - this.dist(a.t, p))[0]; if (!o) return null; this.shutUp(o); } this.W.city.drop(t.col); O = { t, f0: k, f1: k, floors: new Map(), caps: [], used: this.t }; O.floors.set(k, this.make(O, k)); this.open.push(O); this.caps(O); return O; }
  // make sure floor k is there; neighbours are added one at a time, far floors are dropped
  reach(O, k) { if (k >= O.f0 && k <= O.f1) return true; if (k === O.f0 - 1 || k === O.f1 + 1) { O.floors.set(k, this.make(O, k)); O.f0 = Math.min(O.f0, k); O.f1 = Math.max(O.f1, k); this.caps(O); return true; } for (const F of O.floors.values()) this.kill(F); O.floors.clear(); O.floors.set(k, this.make(O, k)); O.f0 = O.f1 = k; this.caps(O); return true; }
  trim(O, a, b) { let ch = false; while (O.f0 < a) { this.kill(O.floors.get(O.f0)); O.floors.delete(O.f0++); ch = true; } while (O.f1 > b) { this.kill(O.floors.get(O.f1)); O.floors.delete(O.f1--); ch = true; } if (ch) this.caps(O); }
  shutUp(O) { for (const F of O.floors.values()) this.kill(F); for (const h of O.caps) this.W.city.drop(h); const t = O.t; t.col = this.W.city.solid(t.x, t.y0, t.z, t.w, t.y1 + .6 - t.y0, t.d, { kind: 'building', tier: t }); this.open.splice(this.open.indexOf(O), 1); this.uniforms(); }
  dist(t, p) { return Math.hypot(Math.max(0, Math.abs(p.x - t.x) - t.w / 2), Math.max(0, Math.abs(p.z - t.z) - t.d / 2), Math.max(0, t.y0 - p.y, p.y - t.y1)); }
  where(p) { for (const O of this.open) { const t = O.t; if (Math.abs(p.x - t.x) < t.w / 2 - .05 && Math.abs(p.z - t.z) < t.d / 2 - .05 && p.y > this.yb(t, O.f0) - .3 && p.y < this.ceil(t, O.f1) + .3) { const k = Math.max(O.f0, Math.min(O.f1, this.floorAt(t, p.y - .8))); return { O, k, F: O.floors.get(k) }; } } return null; }
  // the pane closest to a point of the facade
  pane(t, p, n, rad = 1.6, force = false) {
    if (!t || t.shut) return null; const k = this.floorAt(t, p.y); let O = this.open.find(o => o.t === t); if (force) { O = O || this.start(t, k); if (O) this.reach(O, k); } if (!O) return null; let b = null, bd = 1e9; for (const F of O.floors.values()) for (const P of F.panes) { if (n && P.n.dot(n) < .9) continue; const lat = P.s < 2 ? Math.abs(p.x - P.c.x) : Math.abs(p.z - P.c.z), v = Math.abs(p.y - P.c.y), d = Math.hypot(Math.max(0, lat - P.w / 2), Math.max(0, v - P.h / 2)) + lat * .01 + v * .01; if (d < bd) { bd = d; b = P; } } return bd < rad ? b : null;
  }
  smash(P, dir, quiet) {
    if (P.broken) return; P.broken = true; (P.t.broken ||= new Set()).add(P.id); const c = this.W.city, F = P.F; if (F.dead) return; c.info.delete(P.col.handle); this.W.world.removeCollider(P.col, false); const wipe = (m, i, n) => { const a = m.geometry.attributes.position; for (let j = i; j < i + n; j++) a.setXYZ(j, 0, -99, 0); a.needsUpdate = true; }; wipe(F.gm, P.gi, 4); wipe(F.fm, P.fi, P.fn);
    const u = P.s < 2 ? V(1) : V(0, 0, 1); for (let i = 0; i < 46 && this.shards.length < 420; i++) { const p = P.c.clone().addScaledVector(u, (Math.random() - .5) * P.w); p.y += (Math.random() - .5) * P.h; this.shards.push({ p, v: dir.clone().multiplyScalar(2 + Math.random() * 8).add(V((Math.random() - .5) * 5, Math.random() * 3.4, (Math.random() - .5) * 5)), r: V(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: V((Math.random() - .5) * 16, (Math.random() - .5) * 16, 0), s: .06 + Math.random() * .22, t: 2.6 + Math.random() * 2.4, f: this.top(P.t, P.k) + .02, o: P }); }
    if (!quiet) { this.W.snd.play('glass'); this.W.onGlass?.(P); }
  }
  step(dt) {
    const H = this.W.hero, p = H.pos, W = this.W; this.t += dt; const was = H.inside?.F; H.inside = H.state === 'dive' ? null : this.where(p); if (H.inside && H.inside.F !== was) W.onRoom?.(H.inside.F); let add = null;
    if (H.inside) { const { O, k } = H.inside, n = this.N(O.t); O.used = this.t; if (k + 1 < n && O.f1 <= k) add = [O.t, k + 1]; else if (k > 0 && O.f0 >= k) add = [O.t, k - 1]; else this.trim(O, k - 1, k + 1); }
    else if (H.state !== 'drive' && (this.tick = (this.tick || 0) + 1) % 3 === 0) {
      const sp = H.v.length(); let tag, y;
      if (H.state === 'zip' && H.z.tier) { tag = H.z.tier; y = H.z.p.y; } else if (sp > 9 && H.state !== 'wall') { const h = H.ray(p, H.v.clone().divideScalar(sp), Math.min(62, sp * 1.25)); const i = h && W.city.info.get(h.c.handle); if (i?.tier && -h.n.dot(H.v) > 7) { tag = i.tier; y = h.p.y; } }
      if (!tag && sp < 16 && H.state !== 'wall') { let bd = 9; for (const t of this.grid.get(this.key(p.x, p.z)) || []) { const d = this.dist(t, p); if (d < bd) { bd = d; tag = t; } } y = p.y; if (tag && (y < tag.y0 || y > tag.y1)) tag = null; }
      if (tag && !tag.shut) { const k = this.floorAt(tag, y), O = this.open.find(o => o.t === tag); if (O) O.used = this.t; if (!O || k < O.f0 || k > O.f1) add = [tag, k]; }
      for (const O of this.open) if (this.t - O.used > 4 && this.dist(O.t, p) > 45 || this.dist(O.t, p) > 130) { this.shutUp(O); break; }
    }
    if (add) { const O = this.start(add[0], add[1]); if (O) this.reach(O, add[1]); }
    if ((this.ct = (this.ct || 0) + 1) % 5 === 0) this.chairs();
  }
  render(dt, lit, day = 1) {
    if (this.dirty) { this.dirty = false; const Fs = []; for (const O of this.open) Fs.push(...O.floors.values()); this.furn.fill(Fs); }
    const sd = this.W.sky.T.room || [1, 1, 1], dk = .06 + 1.02 * day; L.uSky.value.setRGB(sd[0] * dk, sd[1] * dk, sd[2] * dk); L.uLamp.value.setRGB(1, .84, .66).multiplyScalar(.75 + .45 * lit); const p = this.W.hero.pos, Lm = []; for (const O of this.open) for (const F of O.floors.values()) for (const l of F.lamps) Lm.push([l.distanceToSquared(p), l]); { const S = this.W.city.prison; if (S.live && S.inHall(p)) for (let i = 0; i < 9; i++) for (const e of [-5, 5]) { const l = V(1305 + i * 8, Math.min(9.6, p.y + 4), 2487 + e); Lm.push([l.distanceToSquared(p), l]); } } Lm.sort((a, b) => a[0] - b[0]); let k = 0; for (const l of this.lamps) { const c = Lm[k++]; if (c && c[0] < 1600) { l.position.copy(c[1]); l.intensity = 5.2; l.distance = 15; l.color.set('#ffdcae'); } else l.intensity = 0; } if (day < .3 && !this.W.hero.inside) { const l = this.lamps[1], q = this.W.cam.position; l.position.set(q.x, q.y + 1.6, q.z); l.intensity = 7; l.distance = 17; l.color.set('#bcd2ff'); }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(); let n = 0; for (const o of this.shards) { o.t -= dt; if (!o.rest) { o.v.y -= 20 * dt; o.p.addScaledVector(o.v, dt); o.r.addScaledVector(o.w, dt); const t = o.o.t, inn = Math.abs(o.p.x - t.x) < t.w / 2 - .1 && Math.abs(o.p.z - t.z) < t.d / 2 - .1; if (inn && o.p.y < o.f || o.p.y < .2) { o.p.y = inn ? o.f : .2; o.rest = true; o.r.set(Math.PI / 2, 0, o.r.z); } } const sc = o.s * Math.min(1, o.t * 2); if (o.t > 0) this.sm.setMatrixAt(n++, M.compose(o.p, q.setFromEuler(e.set(o.r.x, o.r.y, o.r.z)), s.setScalar(sc))); } this.shards = this.shards.filter(o => o.t > 0); this.sm.count = n; this.sm.instanceMatrix.needsUpdate = true;
  }
}
