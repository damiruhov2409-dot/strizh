// «Колосс»: a tower crane that learned to walk. Thirty metres, four weak joints and one heart. The model comes from scripts/titan.py, every move is worked out here.
import * as THREE from 'three';
import { inkOf } from './paint.js';
import RAPIER from 'rapier';
import { STEP, V, clamp, damp, R, wrap, side } from './boss.js';
import { closeup } from './scene.js';

const UP = V(0, 1), PI = Math.PI, groups = (m, f) => ((m << 16) | f) >>> 0, CD = RAPIER.ColliderDesc, lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const HIP = V(2.9, -.8, 0), SHO = V(7.4, 6.8, -.2), THIGH = 7.6, SHIN = 6.8, UARM = 8.2, FARM = 9.2, ANKLE = 1.9;

// ---------------------------------------------------------------- the model
let GEO = null;
/** The file of a machine: a head that lists the parts, then their numbers. Big parts are stored smaller (s). */
export function unpack(b) {
  const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, out = {};
  for (const k in H) {
    const h = H[k], s = h.s || 1, g = out[k] = new THREE.BufferGeometry(), q = new Int16Array(b, o + h.pos, h.n * 4), p = new Float32Array(h.n * 3), col = new Uint8Array(b, o + h.col, h.n * 4); for (let i = 0; i < h.n; i++) { p[i * 3] = q[i * 4] / 1500 * s; p[i * 3 + 1] = q[i * 4 + 1] / 1500 * s; p[i * 3 + 2] = q[i * 4 + 2] / 1500 * s; if (s > 1) col[i * 4 + 3] = 135 + col[i * 4 + 3] * .47; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + h.nor, h.n * 4), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(b, o + h.mat, h.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(h.big ? new Uint32Array(b, o + h.idx, h.k) : new Uint16Array(b, o + h.idx, h.k), 1)); g.boundingBox = new THREE.Box3(V(...h.lo), V(...h.hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  }
  return out;
}
export async function loadTitan(url = './assets/titan.bin') { return GEO ||= unpack(await (await fetch(url)).arrayBuffer()); }
export const T = { uT: { value: 0 }, uLamp: { value: new THREE.Color(0, 0, 0) }, uSoot: { value: 0 }, uFlash: { value: 0 }, uBeac: { value: 0 } };
const NOISE = 'float h3(vec3 p){ p=fract(p*vec3(.1031,.1130,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); } float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }';
export function skin(core) {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 1.05 }); m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, T, { uCore: { value: core } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol, aMat; varying vec4 vCol, vMat; varying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCol=aCol; vMat=aMat; vLoc=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vCol, vMat; varying vec3 vLoc; uniform vec3 uCore, uLamp; uniform float uT, uSoot, uFlash, uBeac;\n' + NOISE)
      .replace('#include <color_fragment>', `float kind=floor(vMat.z*255.+.5), ao=vCol.a, chip=0., soot=0.; { vec3 c=vCol.rgb*vCol.rgb; float n1=n3(vLoc*.55), n2=n3(vLoc*3.1+7.), n4=n3(vec3(vLoc.x*4.,vLoc.y*.45,vLoc.z*4.)), pt=kind>6.5?.2:(kind>.5&&kind<1.5||kind>5.5)?1.:0.;
        if(kind>.5&&kind<1.5){ float q=(vLoc.x+vLoc.y+vLoc.z)*.8, s=fract(q), w=fwidth(q); c=mix(c,vec3(.012),smoothstep(.5-w,.5+w,s)*(1.-smoothstep(1.-w,1.,s))); }
        chip=smoothstep(.69,.73,n3(vLoc*6.3)*.6+n2*.42)*pt; c*=.80+.36*n1; c=mix(c,vec3(.10,.07,.048),smoothstep(.55,.86,n4)*.45*pt); c=mix(c,vec3(.19,.175,.16),chip); c=mix(c*vec3(.42,.37,.32),c,smoothstep(.02,.42,ao));
        soot=min(1.,uSoot*smoothstep(.30,.72,n1*.65+n2*.35+uSoot*.30-.08)); c=mix(c,vec3(.012,.011,.010),soot*.93); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMat.x+chip*.08+soot*.4+(n3(vLoc*1.7)-.5)*.16,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(vMat.y,.75,chip)*(1.-soot);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fz=abs(dot(normalize(vNormal),normalize(vViewPosition))); if(kind>1.5&&kind<2.5) totalEmissiveRadiance+=uCore*(.30+.95*fz*fz)*(.7+.6*n3(vLoc*2.4+vec3(0.,uT*1.7,0.))); else if(kind>2.5&&kind<3.5) totalEmissiveRadiance+=uLamp; else if(kind>3.5&&kind<4.5) totalEmissiveRadiance+=uLamp*vec3(.030,.022,.012); else if(kind>4.5&&kind<5.5) totalEmissiveRadiance+=vec3(4.5,.25,.12)*uBeac*step(.55,fract(uT*.9));
          totalEmissiveRadiance+=vec3(1.,.55,.25)*uFlash*(.12+.6*(1.-fz)); }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float a=mix(1.,smoothstep(0.,.55,ao),.85); reflectedLight.indirectDiffuse*=a; reflectedLight.indirectSpecular*=a; reflectedLight.directDiffuse*=mix(1.,a,.35); }');
  }; m.customProgramCacheKey = () => 'titan'; return m;
}
const box = (x, y, z, w, h, d) => CD.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z), rod = (y0, y1, z, r) => CD.capsule(Math.abs(y1 - y0) / 2, r).setTranslation(0, (y0 + y1) / 2, z), ball = (x, y, z, r) => CD.ball(r).setTranslation(x, y, z);
const SHAPE = { thigh: () => [rod(0, -7.2, 0, 1.2)], shin: () => [rod(-.4, -6.4, .1, 1.3)], foot: () => [box(0, -1.1, .4, 3.9, 1.5, 6)], pelvis: () => [box(0, -.3, 0, 6.2, 2.9, 3.6)], torso: () => [box(0, 5.4, -.1, 10.2, 6.9, 4.7), box(0, 1.2, 0, 3.6, 2.4, 3.6), box(0, 5.4, -3.1, 6.4, 5.4, 1.8)], head: () => [box(0, 1.7, 0, 3.5, 2.8, 3.5)], uarm: s => [ball(.7 * s, .1, 0, 1.9), rod(-1, -7.4, 0, .95)], farm: () => [rod(.2, -8.6, 0, 1.25)], maul: () => [box(0, -2.7, 0, 3.4, 3.9, 3.2)], claw: () => [ball(0, -2.9, 0, 1.9)], mast: () => [box(0, 6.8, 0, 1.7, 13.6, 1.7)], jib: () => [box(0, .6, 4.5, 1.2, 1.3, 20)], gate: () => [box(0, 0, .4, 2.2, 4.4, .5)] };
const M4 = new THREE.Matrix4(), Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
/** How a part hangs between two joints: a above, b below, its face towards front. */
const frame = (a, b, front) => { const y = V().copy(a).sub(b).normalize(), z = front.clone().addScaledVector(y, -front.dot(y)).normalize(), x = V().crossVectors(y, z); return new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(x, y, z)); };
/** Two bones from a to b, the joint between them goes towards hint. */
const bend = (a, b, l1, l2, hint) => { const d = V().copy(b).sub(a), L = clamp(d.length(), Math.abs(l1 - l2) + .2, l1 + l2 - .03), u = d.normalize(), k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), n = hint.clone().addScaledVector(u, -hint.dot(u)).normalize(); return { mid: a.clone().addScaledVector(u, k).addScaledVector(n, h), end: a.clone().addScaledVector(u, L), n }; };

class Piece {
  constructor(boss, name, s = 1, o = {}) {
    this.boss = boss; this.name = name; this.s = s; this.p = V(0, -200, 0); this.q = new THREE.Quaternion(); this.p0 = this.p.clone(); this.q0 = this.q.clone(); const W = boss.W, m = this.m = new THREE.Mesh(GEO[name], o.mat || boss.mat); m.scale.x = s; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; boss.root.add(m); this.cols = []; this.on = true;
    if (SHAPE[name]) { this.body = W.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -200, 0)); const tag = { kind: 'giant', piece: this, hold: ['torso', 'head', 'mast', 'jib', 'pelvis'].includes(name) }; for (const d of SHAPE[name](s)) { const c = W.world.createCollider(d.setFriction(.9).setCollisionGroups(groups(1, 0xffff)), this.body); this.cols.push(c); W.city.info.set(c.handle, tag); } }
  }
  to(p, q) { this.p.copy(p); this.q.copy(q); }
  world(l) { return V(l.x * this.s, l.y, l.z).applyQuaternion(this.q).add(this.p); }
  local(w) { const l = w.clone().sub(this.p).applyQuaternion(this.q.clone().invert()); l.x *= this.s; return l; }
  before() { this.p0.copy(this.p); this.q0.copy(this.q); }
  after() { if (this.dyn) { const t = this.body.translation(), r = this.body.rotation(); this.p.set(t.x, t.y, t.z); this.q.set(r.x, r.y, r.z, r.w); } else if (this.body) { this.body.setNextKinematicTranslation(this.p); this.body.setNextKinematicRotation(this.q); } }
  /** How far a point is from this part and the nearest place on it. */
  gap(w, out) { const l = this.local(w), c = this.m.geometry.boundingBox.clampPoint(l, V()), d = l.distanceTo(c); out.copy(this.world(V(c.x * this.s, c.y, c.z).divide(V(this.s, 1, 1)))); return d; }
  draw(k) { this.m.position.lerpVectors(this.p0, this.p, k); this.m.quaternion.slerpQuaternions(this.q0, this.q, k); }
  solid(on) { if (this.on === on || this.dyn) return; this.on = on; for (const c of this.cols) c.setEnabled(on); }
  /** It comes off and falls. */
  loose(v, w = 1) {
    if (this.dyn) return; const M = this.boss.W.world; if (!this.body) { this.body = M.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); this.cols = [M.createCollider(ball(0, 0, 0, .8), this.body)]; } this.dyn = true; const b = this.body; b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.setTranslation(this.p, true); b.setRotation(this.q, true); for (const c of this.cols) { c.setEnabled(true); c.setDensity(60); c.setFriction(.8); c.setRestitution(.12); c.setCollisionGroups(groups(32, 0xffff & ~32)); }
    b.setLinvel(v, true); b.setAngvel({ x: R(-w, w), y: R(-w, w), z: R(-w, w) }, true); b.setAngularDamping(.6); b.enableCcd(true);
  }
  off() { const W = this.boss.W; for (const c of this.cols) W.city.info.delete(c.handle); if (this.body) W.world.removeRigidBody(this.body); this.body = null; this.cols = []; }
}

// ---------------------------------------------------------------- what flies and shines
export const SECTOR = 'uniform float k, a, t, r0, a0, a1; uniform vec3 c; varying vec2 p; void main(){ float d = length( p ), an = atan( p.x, -p.y ), u = ( an - a0 ) / ( a1 - a0 ); if ( d > 1. || d < r0 || u < 0. || u > 1. ) discard; float w = fwidth( d ) + .003, rim = max( smoothstep( .975 - w, .975 + w, d ), 1. - smoothstep( r0 + .02 - w, r0 + .02 + w, d ) ), fill = 1. - smoothstep( k - .01, k + .01, u ), front = fill * smoothstep( k - .10, k, u ), hat = step( .5, fract( u * 11. - t * 1.6 + d * 2. ) ); gl_FragColor = vec4( c * ( 1.1 + rim * .6 + front * .9 ), a * clamp( rim * .95 + fill * ( .20 + .16 * hat ) + front * .45 + .07, 0., 1. ) ); }';
const VS = 'varying vec2 p; varying vec3 n, e; void main(){ p = uv; vec4 m = modelViewMatrix * vec4( position, 1. ); n = normalMatrix * normal; e = -m.xyz; gl_Position = projectionMatrix * m; }';
export const glowM = (frag, u) => inkOf({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: VS, fragmentShader: frag });
export const RAY = 'uniform vec3 c; uniform float a, t; varying vec2 p; varying vec3 n, e; void main(){ float f = abs( dot( normalize( n ), normalize( e ) ) ), w = .8 + .2 * sin( p.y * 90. - t * 60. ); gl_FragColor = vec4( mix( c, vec3( 1. ), smoothstep( .55, .95, f ) ) * ( 1. + 2. * f * f ) * w, a * smoothstep( .05, .75, f ) ); }';
const CONE = 'uniform vec3 c; uniform float a; varying vec2 p; varying vec3 n, e; void main(){ float f = abs( dot( normalize( n ), normalize( e ) ) ); gl_FragColor = vec4( c, a * pow( p.y, 1.8 ) * smoothstep( .0, .75, f ) * .55 ); }';

const PLAN = { knee: [3, 3, 4], sh: [3, 4, 4], heart: [[4, 5, 6], [5, 6, 7], [8, 11, 14]] };

/** The last fight. o: { quick, stage, met(), win(), lose(why), talk }: the same face to the game as a duel. */
export class Titan {
  constructor(W, o = {}) {
    const p = W.city.places.meadow, i = W.diff.i; Object.assign(this, { W, o, id: 'core', D: { at: 'meadow', name: 'Колосс', color: '#ffb347' }, F: { x: p.x, y: p.y, z: p.z, w: 20, d: 14 }, state: 'load', all: [], t: 0, time: 0, clock: 0, away: 0, stage: o.stage || 1, box: [-24, 128, 60, 184], dmg: [7, 12, 18][i], k: [1.28, 1, .86][i], grace: 0, shots: [], waves: [], fires: [], run: null, open: false, last: '', worn: 0, since: 0, awake: 0 });
    this.pos = V(26, .2, 104); this.yaw = Math.atan2(p.x - 26, p.z - 104); this.vel = V(); this.want = V(); this.root = new THREE.Group(); W.scene.add(this.root); loadTitan().then(() => { if (this.state === 'load') this.make(); });
  }
  get center() { return V(this.F.x, this.F.y, this.F.z); }
  get f() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get B() { return this.torso ? { pos: this.mid, phase: this.stage, a: { root: this.root } } : null; }
  get mid() { return (this._mid ||= V()).copy(this.torso.p).add(V(0, 4, 0)); }
  get target() { return this.state === 'fight' && this.torso ? this.mid : this.state === 'end' || this.state === 'done' ? null : this.center; }
  get targets() { return this.state !== 'fight' ? [] : this.open ? [this.core] : this.nodes.filter(n => n.live && !n.dead); }
  get hooks() { return []; }
  get wide() { return this.state === 'fight' ? 2.2 : 0; }
  spots() { const c = this.center; return [c.clone().add(V(8, 0, 6)), this.pos.clone()]; }
  P(name, s, o) { const p = new Piece(this, name, s, o); this.parts.push(p); return p; }
  make() {
    const W = this.W, i = W.diff.i; this.parts = []; this.coreC = new THREE.Color(0, 0, 0); this.mat = skin(this.coreC); this.pelvis = this.P('pelvis'); this.torso = this.P('torso'); this.head = this.P('head'); this.mast = this.P('mast'); this.jib = this.P('jib'); this.nodes = []; this.sides = [1, -1].map(e => {
      const o = { e, thigh: this.P('thigh', e), shin: this.P('shin', e), foot: this.P('foot', e), uarm: this.P('uarm', e), farm: this.P('farm', e), hand: this.P(e > 0 ? 'maul' : 'claw'), gate: this.P('gate', e), fp: V(), fy: ANKLE, pitch: 0, fyaw: this.yaw, step: null, down: true, ap: V(e * 9, 8.5, 3), av: V(), ag: V(e * 9, 8.5, 3), ak: 6.5, hang: 0, hg: 0 };
      for (const kind of ['knee', 'sh']) { const c = new THREE.Color(0, 0, 0), hp = PLAN[kind][i], n = { metal: true, kind, e, c, hp, max: hp, dead: false, live: false, pos: V(0, -200, 0), r: 1.25, flash: 0, m: this.P('node', e, { mat: skin(c) }), hit: (k, d, who) => this.hitNode(n, k, d, who) }; this.nodes.push(n); o[kind] = n; } return o;
    });
    this.core = { metal: true, pos: V(0, -200, 0), r: 1.7, dead: false, hp: 0, hit: (k, d, who) => this.hitCore(k, d, who) };
    this.g = { hip: 9.5, lean: .72, roll: 0, twist: 0, hy: 0, hp: .5, jib: .6, gate: 0 }; this.c = { ...this.g }; this.cv = {}; for (const k in this.g) this.cv[k] = 0; this.SP = { hip: [5.5, .9], lean: [5.5, .8], roll: [5.5, .7], twist: [6, .9], hy: [6, .9], hp: [6, .9], jib: [1.7, .6], gate: [9, .75] };
    this.shift = V(); this.mode = 'kneel'; for (const o of this.sides) { const q = this.kneelAt(o); o.fp.copy(q.p); o.fy = q.y; o.pitch = q.a; o.fyaw = this.yaw; o.ap.set(o.e * 8.6, 4.9, 8.8); o.ag.copy(o.ap); o.hang = o.hg = 1; }
    if (this.stage > 2) { for (const o of this.sides) { o.gate.gone = true; if (o.e > 0) for (const p of [o.uarm, o.farm, o.hand, o.sh.m]) p.gone = true; } } this.gear(); this.lamp(0); this.solve(0); for (const p of this.parts) { p.before(); p.after(); p.body?.setTranslation(p.p, true); p.body?.setRotation(p.q, true); p.draw(1); if (p.gone) this.lose(p); }
    W.compile(this.root); this.state = 'wait';
  }
  /** Lamps, light cones, the beam, rockets: made once, shown when needed. */
  gear() {
    const cone = new THREE.CylinderGeometry(.42, 5.2, 34, 28, 1, true).translate(0, -17, 0).rotateX(-PI / 2), u = this.coneU = { c: { value: new THREE.Color('#ffe9c4') }, a: { value: 0 } }; this.cones = [-1, 1].map(s => { const m = new THREE.Mesh(cone, glowM(CONE, u)); m.position.set(s * 1.02, .98, 2.05); m.rotation.x = .10; m.renderOrder = 4; this.head.m.add(m); return m; });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 26, 1, true).translate(0, .5, 0).rotateX(PI / 2), v = this.rayU = { c: { value: new THREE.Color(3.4, 1.0, .28) }, a: { value: 0 }, t: T.uT }; this.ray = new THREE.Mesh(cyl, glowM(RAY, v)); this.ray.frustumCulled = false; this.ray.renderOrder = 5; this.ray.visible = false; this.root.add(this.ray); this.end = V();
    const body = new THREE.CylinderGeometry(.2, .2, 1.5, 12), nose = new THREE.ConeGeometry(.2, .55, 12).translate(0, 1.02, 0); this.rocketG = [body, nose]; this.rocketM = [new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: .45 }), new THREE.MeshStandardMaterial({ color: '#c23a22', roughness: .4 })]; const r = this.rocket(); r.position.set(0, -190, 0); this.root.add(r); this.stoneG = new THREE.DodecahedronGeometry(.62, 0); this.stoneM = new THREE.MeshStandardMaterial({ color: '#6d655c', roughness: .95, flatShading: true }); const s = new THREE.Mesh(this.stoneG, this.stoneM); s.position.set(0, -190, 0); this.root.add(s);
  }
  rocket() { const g = new THREE.Group(); this.rocketG.forEach((q, i) => { const m = new THREE.Mesh(q, this.rocketM[i]); m.castShadow = true; g.add(m); }); return g; }
  lamp(k, hot = false) { T.uLamp.value.set(hot ? '#ff5a30' : '#ffe2b4').multiplyScalar(7 * k); T.uBeac.value = k; this.coneU.a.value = k * (.16 + .34 * (1 - (this.W.sky.T.day ?? 1))); this.coneU.c.value.set(hot ? '#ff8a5c' : '#ffe9c4'); }

  // ---------------------------------------------------------------- how it stands
  ground(x, z) { return Math.abs(x - Math.round(x / 104) * 104) < 41 && Math.abs(z - Math.round(z / 78) * 78) < 31 ? .2 : 0; }
  loc(w) { const x = w.x - this.pos.x, z = w.z - this.pos.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw); return V(x * c - z * s, w.y - this.pos.y, x * s + z * c); }
  out(l) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return V(this.pos.x + l.x * c + l.z * s, this.pos.y + l.y, this.pos.z - l.x * s + l.z * c); }
  kneelAt(o) { const p = this.out(V(o.e * 3.5, 0, -6)); return { p, y: 1.6, a: 1.05 }; }
  homeOf(o, lead = 0) { const p = this.out(V(o.e * 3.35, 0, .25)); return p.addScaledVector(this.vel, lead); }
  solve(dt) {
    const c = this.c, g = this.g, v = this.cv; for (const k in this.SP) { const [w, z] = this.SP[k]; v[k] += ((g[k] - c[k]) * w * w - 2 * z * w * v[k]) * dt; c[k] += v[k] * dt; }
    const [L, Rr] = this.sides, lift = Math.max(L.fy, Rr.fy) - ANKLE, sup = !L.down ? Rr : !Rr.down ? L : null, to = V(); if (sup && this.mode === 'stand') to.copy(sup.fp).sub(this.pos).setY(0).multiplyScalar(.30); this.shift.lerp(to, damp(5, dt)); const qr = Q(0, this.yaw), sway = this.loc(this.pos.clone().add(this.shift)).x;
    // the pelvis stays within the reach of both legs
    let hip = c.hip + Math.min(.5, lift * .06); const base = V(this.pos.x + this.shift.x, 0, this.pos.z + this.shift.z), y0 = this.pos.y; for (const o of this.sides) { const j = V(o.e * HIP.x, 0, 0).applyQuaternion(qr).add(base), d = Math.hypot(j.x - o.fp.x, j.z - o.fp.z); hip = Math.min(hip, o.fy + Math.sqrt(Math.max(9, 14.22 ** 2 - d * d))); } this.hipNow = this.hipNow === undefined ? hip : Math.min(hip, this.hipNow + 14 * dt); hip = this.hipNow;
    const qp = Q(c.lean * .28, this.yaw + c.twist * .12, c.roll * .5 - sway * .03), pp = base.clone().setY(y0 + hip + .8); this.pelvis.to(pp, qp); const wp = V(0, .9, 0).applyQuaternion(qp).add(pp), qt = Q(c.lean, this.yaw + c.twist, c.roll - sway * .045); this.torso.to(wp, qt); const at = (x, y, z) => V(x, y, z).applyQuaternion(qt).add(wp);
    this.head.to(at(0, 9.1, 1.1), qt.clone().multiply(Q(c.hp - c.lean * .55, c.hy, 0))); this.mast.to(at(0, 9.4, -2), qt); const jp = V(0, 9.9, 0).applyQuaternion(qt).add(this.mast.p); this.jib.to(jp, qt.clone().multiply(Q(0, c.jib, 0)));
    for (const o of this.sides) {
      const e = o.e, h = V(e * HIP.x, HIP.y, HIP.z).applyQuaternion(qp).add(pp), a = V(o.fp.x, y0 + o.fy, o.fp.z), kn = this.mode === 'kneel' ? this.kneel ?? 1 : this.kneel ?? 0, ff = V(Math.sin(o.fyaw * .5 + this.yaw * .5), 0, Math.cos(o.fyaw * .5 + this.yaw * .5)), sd = V(1, 0, 0).applyQuaternion(qr).multiplyScalar(e), hint = ff.clone().addScaledVector(sd, .16).addScaledVector(UP, -1.6 * kn), l = bend(h, a, THIGH, SHIN, hint);
      o.thigh.to(h, frame(h, l.mid, ff.clone().addScaledVector(UP, .01))); o.shin.to(l.mid, frame(l.mid, l.end, ff.clone().addScaledVector(UP, -1.2 * kn))); o.foot.to(l.end, Q(o.pitch, o.fyaw)); o.knee.m.to(o.thigh.world(V(1.55, -THIGH, 0)), o.thigh.q); o.knee.pos.copy(o.thigh.world(V(2.0, -THIGH, .1)));
      // arms: the hand is a weight on a spring, the elbow looks back and out
      const w = o.ak, G = o.ag; o.av.x += ((G.x - o.ap.x) * w * w - 1.7 * w * o.av.x) * dt; o.av.y += ((G.y - o.ap.y) * w * w - 1.7 * w * o.av.y) * dt; o.av.z += ((G.z - o.ap.z) * w * w - 1.7 * w * o.av.z) * dt; o.ap.addScaledVector(o.av, dt); o.hang += (o.hg - o.hang) * damp(7, dt);
      const s = at(e * SHO.x, SHO.y, SHO.z), back = V(e * .75, -.25, -1).applyQuaternion(qt), r = bend(s, this.out(o.ap), UARM, FARM, back), fr = r.n.clone().negate(); o.uarm.to(s, frame(s, r.mid, fr)); o.farm.to(r.mid, frame(r.mid, r.end, fr)); const d = r.end.clone().sub(r.mid).normalize().lerp(V(0, -1, 0), o.hang).normalize(), face = V(0, 0, 1).applyQuaternion(qr); if (o.hang < .5) face.copy(fr); o.hand.to(r.end, frame(r.end, r.end.clone().add(d), face.addScaledVector(UP, .02)));
      o.sh.m.to(o.uarm.world(V(2.15, .6, 0)), o.uarm.q.clone().multiply(Q(0, 0, .27 * e))); o.sh.pos.copy(o.uarm.world(V(2.7, .75, 0))); o.gate.to(at(e * 2.2, 5, 2.1), qt.clone().multiply(Q(0, e * c.gate * 2.1, 0)));
    }
    this.core.pos.copy(at(0, 5, 3)); this.coreAt = at(0, 5, 2.5);
  }

  // ---------------------------------------------------------------- walking
  walk(dt) {
    const B = this.box; if (this.mode !== 'stand') { this.vel.multiplyScalar(Math.exp(-5 * dt)); for (const o of this.sides) { const q = this.kneelAt(o); o.fp.lerp(q.p, damp(3.4, dt)); o.fy += (q.y - o.fy) * damp(4, dt); o.pitch += (q.a - o.pitch) * damp(4, dt); o.fyaw += wrap(this.yaw - o.fyaw) * damp(4, dt); o.step = null; o.down = true; } return; }
    const err = o => flat(o.fp, this.homeOf(o)); if (!this.pin) { const late = clamp(1.7 - Math.max(...this.sides.map(err)) / 6.5, .15, 1); this.vel.lerp(this.want, damp(1.8, dt)); this.pos.addScaledVector(this.vel, dt * late); this.pos.x = clamp(this.pos.x, B[0], B[1]); this.pos.z = clamp(this.pos.z, B[2], B[3]); } else { this.vel.multiplyScalar(Math.exp(-4 * dt)); this.pos.x += (this.pin.x - this.pos.x) * damp(this.pinK || 3.2, dt); this.pos.z += (this.pin.z - this.pos.z) * damp(this.pinK || 3.2, dt); }
    for (const o of this.sides) if (o.step) {
      const s = o.step; s.t += dt; const k = clamp(s.t / s.T, 0, 1), e = ease(k); if (k < .7) s.to.copy(this.homeOf(o, .34)); o.fp.lerpVectors(s.from, s.to, e); o.fy = ANKLE + Math.sin(k * PI) ** .8 * s.h * (k < .5 ? 1 : 1 - (k - .5) * .2); o.pitch = Math.sin(k * PI * 2) * .30; o.fyaw = s.y0 + wrap(this.yaw - s.y0) * e; if (k >= 1) { o.step = null; o.down = true; o.fy = ANKLE; o.pitch = 0; this.thump(o, .75); }
    }
    if (this.sides.every(o => o.down)) { const L = this.sides.map(o => [err(o) + Math.abs(wrap(this.yaw - o.fyaw)) * 4.5, o]).sort((a, b) => b[0] - a[0])[0]; if (L[0] > (this.vel.lengthSq() > 1 ? 1.9 : 2.7)) { const o = L[1], sp = Math.hypot(this.vel.x, this.vel.z); o.down = false; o.step = { t: 0, T: clamp(1.02 - sp * .035, .66, 1), h: 2.5, from: o.fp.clone(), to: this.homeOf(o, .34), y0: o.fyaw }; this.far(o.fp, 'servo', .5); } }
  }
  /** A foot or a fist comes down: dust, cracks, cars hop, trees fall, people run. */
  thump(o, k = 1, at = null) {
    const W = this.W, H = W.hero, p = (at || o.fp).clone(); p.y = this.ground(p.x, p.z); const d = flat(p, H.pos); W.fx.puff(p.clone().add(V(0, .3, 0)), 10 + k * 8 | 0, { v: 7 + k * 4, s: [1.1, 3.6 * Math.sqrt(k)], up: 1.4, a: .42, life: [.7, 1.7], spread: 2 }); W.fx.crack(p, 2.6 + k * 1.4); W.C.shake = Math.max(W.C.shake, clamp(k * .55 * (1.15 - d / 75), 0, .8)); this.far(p, 'giant', Math.min(1, .55 + k * .35)); W.city.crush(p.x, p.z, 4.6 + k); this.cars(p, 4.6 + k * 1.2, k); for (const c of W.crowd) { const l = flat(c.pos, p); if (l < 90 && !c.a.rag) c.flee = 7 + R(5); if (l < 5.5 && !c.a.rag) c.hit(.6, V(c.pos.x - p.x, 0, c.pos.z - p.z)); }
    if (!at && this.state === 'fight' && Math.abs(H.pos.x - p.x) < 3.4 && Math.abs(H.pos.z - p.z) < 4.2 && H.pos.y - p.y < 4) { const a = V(H.pos.x - p.x, 0, H.pos.z - p.z); if (a.lengthSq() < .04) a.copy(side(this.f)); a.normalize(); if (!H.a.rag) { H.pos.addScaledVector(a, 4); H.body.setTranslation(H.pos, true); } this.hurt(1.2 * k, a, 11); }
  }
  far(p, s, k = 1) { this.W.snd.play(s, k * clamp(1.25 - flat(p, this.W.hero.pos) / 170, .1, 1)); }
  cars(p, r, k) { const T = this.W.city.traffic; for (const c of T.cars) { if (!c.live || c.y < -20 || c === this.held) continue; const x = c.x - p.x, z = c.z - p.z, d = Math.hypot(x, z) || .1; if (d > r + c.M.L * .35) continue; T.wake(c); const q = 1 - d / (r + 6), m = Math.sqrt(1.45 / c.M.m); c.body.setLinvel({ x: x / d * 8 * q * m, y: (3 + 6 * k * q) * m, z: z / d * 8 * q * m }, true); c.body.setAngvel({ x: R(-2, 2), y: R(-2, 2), z: R(-2, 2) }, true); c.pv = null; if (d < 3.4) T.hurt(c, V(0, c.M.half.y * 2, 0), 'y', 1, 16 + 10 * k); if (c.owner) c.getOut ??= .6; } }

  // ---------------------------------------------------------------- pain, given and taken
  hurt(n, dir, push = 0, up) { const W = this.W, H = W.hero; if (H.slipT > 0 && H.hp > 0) { this.grace = Math.max(this.grace, .3); H.saved(); return false; } if (this.grace > 0 || H.hp <= 0 || H.a.rag || H.a.rec || H.state === 'dive' || W.view || this.state !== 'fight') return false; this.grace = .55; H.damage(this.dmg * n, dir.clone().setY(0)); if (push && H.hp > 0) H.tumble(dir.clone().setY(0).normalize().multiplyScalar(push).add(V(0, up ?? 3 + push * .3, 0))); W.C.shake = Math.max(W.C.shake, .25 + n * .1); return true; }
  wave(p, far, speed, o = {}) { const w = this.W.fx.wave(p, far, speed, o.color || '#ffb070', o.h || 1.9, o.from || 1.5); w.dmg = o.dmg ?? 1; w.push = o.push ?? 9; this.waves.push(w); return w; }
  blow(k, who) { if (who?.fury > 0) { k *= 2; who.fury = 0; this.W.C.slow = Math.max(this.W.C.slow || 0, .3); this.W.snd.play('stomp'); } return k; }
  /** Which part can be reached with a hand; a blow on the armour gives part of its force to the nearest weak joint. */
  reach(p, r, d) { let b = r, best = null; const c = V(); for (const q of this.parts || []) { if (q.gone || q.dyn || !q.body) continue; const g = q.gap(p, c); if (g >= b) continue; const x = c.x - p.x, z = c.z - p.z, l = Math.hypot(x, z); if (l > .7 && (x * d.x + z * d.z) / l < .1) continue; b = g; best = { q, p: c.clone() }; } return best; }
  graze(o, k, d, who) { this.W.fx.spark(o.p, 12, { v: 7, s: .12, color: '#ffd9a0' }); if (!this.told) { this.told = true; this.W.ui.toast('По железу урон меньше, по светящимся местам полный!'); } if (this.open) { this.hitCore(k * .6, d, who); return; } const n = this.nodes.filter(n => n.live && !n.dead).sort((a, b) => a.pos.distanceToSquared(o.p) - b.pos.distanceToSquared(o.p))[0]; if (n) this.hitNode(n, k * .6, d, who); }
  hitNode(n, k, d, who) {
    if (n.dead || !n.live || this.state !== 'fight') return; const W = this.W; n.hp -= this.blow(Math.max(.3, k), who); n.flash = 1; T.uFlash.value = .5; W.fx.spark(n.pos, 34, { v: 13, s: .22, color: '#ffc27a' }); W.fx.flash(n.pos, '#ffb060', 700, .2); W.fx.puff(n.pos, 5, { color: '#4a4642', s: [.5, 2.2], v: 3 }); W.snd.play('clang'); W.C.shake = Math.max(W.C.shake, .18); W.C.slow = Math.max(W.C.slow || 0, .05); this.cv.roll += n.e * (n.kind === 'sh' ? -.9 : .55); this.cv.lean += .35; this.sting = (this.time - (this.stingT ?? -9) < 3.2 ? this.sting : 0) + 1; this.stingT = this.time; void d;
    if (n.hp <= 0) { this.burst(n); return; } if (this.sting >= 2 && !this.zap) this.zap = { n, t: 0 };
  }
  burst(n) {
    const W = this.W; n.dead = true; n.hp = 0; n.c.setRGB(0, 0, 0); this.zap = null; this.sting = 0; W.fx.boom(n.pos.clone(), 2.2); W.fx.spark(n.pos, 60, { v: 20, s: .3, life: [.5, 1.3] }); W.fx.wave(n.pos.clone(), 7, 22, '#ffb070', .8); W.snd.play('ship'); W.C.slow = .55; W.C.shake = .5; const left = this.nodes.filter(q => q.live && !q.dead).length; W.ui.style(n.kind === 'knee' ? 'Колено сломано' : 'Плечо сломано', left ? 'Остался ещё один сустав' : 'Он падает! Бей в сердце'); W.fx.later(1.8, () => W.ui.style(null));
    this.calm(); this.run = left ? this.reel(n) : this.collapse();
  }
  hitCore(k, d, who) {
    if (!this.open || this.core.dead || this.state !== 'fight') return; const W = this.W, p = this.coreAt; this.core.hp -= this.blow(Math.max(.3, k), who); T.uFlash.value = .8; this.coreFlash = 1; W.fx.flash(p, '#ffd0a0', 1400, .22); W.fx.spark(p, 46, { v: 17, s: .26, dir: this.f, color: '#ffd28a' }); W.fx.wave(p.clone(), 5, 20, '#ffb070', .6); W.snd.play('clang'); W.snd.play('hit'); W.C.shake = Math.max(W.C.shake, .3); W.C.slow = Math.max(W.C.slow || 0, .09); this.cv.lean -= .5; if (this.core.hp <= 0) this.next(); void d;
  }
  /** Falls are as dangerous as before again. */
  hard() { if (this.kill) this.W.hero.kill = this.kill; this.kill = 0; }
  /** One heart less. */
  next() {
    const W = this.W, p = this.coreAt.clone(); this.open = false; this.zap = null; if (this.stage >= 3) { this.finish(); return; } this.stage++; this.worn = this.stage - 1; const best = W.known ||= {}; best.titan = Math.max(best.titan || 1, this.stage); W.fx.boom(p, 3); W.C.slow = .8; W.C.shake = .7; W.snd.play('ship'); this.calm(); this.run = this.anger();
  }
  lose(p) { p.gone = true; p.m.visible = false; p.solid(false); }
  hpLeft() { const i = this.W.diff.i, s = this.stage, n = k => this.nodes.filter(q => q.kind === k).reduce((a, q) => a + Math.max(0, q.hp), 0), K = PLAN.knee[i] * 2, S = PLAN.sh[i] * 2, H = PLAN.heart.map(h => h[i]), all = K + S + H[0] + H[1] + H[2], c = Math.max(0, this.core.hp || H[s - 1]); return (s === 1 ? n('knee') + c + S + H[1] + H[2] : s === 2 ? n('sh') + c + H[2] : c) / all; }
  aim(kind) { for (const n of this.nodes) { n.live = n.kind === kind; } }

  // ---------------------------------------------------------------- the mind
  calm() { this.run?.return?.(); this.run = null; for (const m of this.marks || []) m.off(); this.marks = []; this.want.set(0, 0, 0); this.pin = null; this.raze = false; if (this.held) { const c = this.held; this.held = null; this.W.city.traffic.throwCar(c, { x: 0, y: 2, z: 0 }, 2); c.by = null; } this.ray.visible = false; for (const o of this.sides) { o.ak = 6.5; if (!o.down && !o.step) { o.step = { t: 0, T: .5, h: 0, from: o.fp.clone(), to: o.fp.clone(), y0: o.fyaw }; } o.foot.solid(true); o.hand.solid(true); } }
  mark(m) { (this.marks ||= []).push(m); return m; }
  *wait(s, each) { for (let t = 0; t < s; t += STEP) { each?.(t / s, t); yield; } }
  /** Look and turn towards a point; rate in radians a second. */
  turn(rate, to = this.W.hero.pos) { const a = Math.atan2(to.x - this.pos.x, to.z - this.pos.z), d = wrap(a - this.yaw); this.yaw = wrap(this.yaw + clamp(d, -rate * STEP, rate * STEP)); return Math.abs(d); }
  idle() { const g = this.g; g.hip = this.stage > 2 ? 14.6 : 15.6; g.lean = this.stage > 2 ? .14 : .05; g.roll = 0; g.twist = 0; for (const o of this.sides) { o.ak = 6; o.hg = .25; const w = this.vel.length(), k = Math.sin(this.clock * (1.2 + w * .22) + (o.e > 0 ? 0 : PI)); o.ag.set(o.e * 9.3, 8.7 + k * .3 + w * .08, 2.6 + k * (.4 + w * .32)); } }
  *mind() {
    yield* this.wait(.5 * this.k, () => this.idle());
    for (;;) {
      const H = this.W.hero; yield* this.come(); const d = flat(H.pos, this.pos), s = this.stage, high = H.pos.y > 14, L = {}; if (H.hp <= 0 || H.a.rag) { yield* this.wait(.4, () => { this.idle(); this.turn(.7); }); continue; }
      if (d < 21 && !high) { L.stomp = 3; if (s < 3) L.smash = 3; L.sweep = 2.4; } else if (d < 30) { L.stomp = 1.4; if (s < 3) L.smash = 1.6; } if (d > 24 || high) L.toss = 2; if (s > 1) { L.rockets = 2.2; if (d > 14) L.toss = 1.6; } if (s > 2) { L.leap = d > 12 ? 2.4 : 1; if (this.time - (this.beamT ?? -9) > 11) L.beam = 9; } if (s === 1 && !Object.keys(L).length) L.toss = 1; delete L[this.last];
      let sum = 0; for (const k in L) sum += L[k]; let r = Math.random() * sum, k = Object.keys(L)[0] || 'stomp'; for (const n in L) if ((r -= L[n]) < 0) { k = n; break; } this.last = k; yield* this[k](); this.calmAfter(); yield* this.wait((s > 2 ? .55 : .85) * this.k, () => { this.idle(); this.turn(.6); });
    }
  }
  calmAfter() { for (const m of this.marks || []) m.off(); this.marks = []; this.pin = null; this.raze = false; for (const o of this.sides) { o.foot.solid(true); o.hand.solid(true); } }
  *come() {
    const H = this.W.hero, B = this.box; for (let t = 0; t < 4.5; t += STEP) { this.idle(); const x = clamp(H.pos.x, B[0], B[1]) - this.pos.x, z = clamp(H.pos.z, B[2], B[3]) - this.pos.z, d = Math.hypot(x, z), off = this.turn(.95 / this.k), go = d > 17 ? 1 : d < 7.5 ? -.7 : 0; this.want.set(x, 0, z).multiplyScalar(d > .5 ? go * (this.stage > 1 ? 7.4 : 6.2) * clamp(1.2 - off, .15, 1) / d : 0); if (off < .5 && (go === 0 || t > 1.6 && d < 34 || t > 3)) break; yield; } this.want.set(0, 0, 0);
  }
  /** A point on the ground near the hero that a limb can reach. */
  near(lead, r0, r1, cone = 1.2) { const H = this.W.hero, x = H.pos.x + H.v.x * lead - this.pos.x, z = H.pos.z + H.v.z * lead - this.pos.z, d = clamp(Math.hypot(x, z), r0, r1), a = this.yaw + clamp(wrap(Math.atan2(x, z) - this.yaw), -cone, cone), p = V(this.pos.x + Math.sin(a) * d, 0, this.pos.z + Math.cos(a) * d); p.y = this.ground(p.x, p.z); return p; }

  // ---------------------------------------------------------------- what it can do
  *stomp() {
    for (let n = 0; n < (this.stage > 1 ? 2 : 1) + (this.W.diff.i > 1 ? 1 : 0); n++) {
      const W = this.W, H = W.hero, x = this.loc(H.pos).x, o = this.sides[x > 0 ? 0 : 1], q = this.sides[x > 0 ? 1 : 0], T = (n ? .85 : 1.15) * this.k; yield* this.wait(.05); while (!q.down) yield; o.step = null; o.down = false; const from = o.fp.clone(), p = this.near(.2, 5, 13, 1.1), m = this.mark(W.fx.disc(p, 5.2, T + .16)); this.far(o.fp, 'servo'); this.pin = V(q.fp.x, 0, q.fp.z).lerp(this.pos, .55);
      yield* this.wait(T, k => { this.turn(.7, p); if (k < .46) p.lerp(this.near(.15, 5, 13, 1.1), .06); m.at(p); const e = ease(clamp(k * 1.25, 0, 1)); o.fp.lerpVectors(from, p, e * .92); o.fy = ANKLE + 7.4 * ease(clamp(k * 1.5, 0, 1)); o.pitch = -.42 * e; this.g.lean = -.16; this.g.roll = o.e * .10; o.fyaw += wrap(this.yaw - o.fyaw) * .05; }); o.foot.solid(false);
      this.pin = V((q.fp.x + p.x) / 2, 0, (q.fp.z + p.z) / 2); this.pinK = 11; this.g.lean = .30; const y = o.fy, f0 = o.fp.clone(); yield* this.wait(.16, k => { o.fy = lerp(y, ANKLE, k * k); o.fp.lerpVectors(f0, p, k); o.pitch = -.42 * (1 - k); }); this.pinK = 0; o.fp.copy(p); o.fy = ANKLE; o.pitch = 0; o.down = true; m.off(); this.thump(o, 1.7); this.wave(p, 27, 17, { dmg: 1, push: 9 }); if (flat(H.pos, p) < 5.2 && H.pos.y < 5) this.hurt(1.9, V(H.pos.x - p.x, 0, H.pos.z - p.z), 14); yield* this.wait(.22); o.foot.solid(true); yield* this.wait(.35 * this.k, () => { this.g.lean = .1; });
    } this.pin = null;
  }
  *smash() {
    const W = this.W, H = W.hero, o = this.sides[0], T = 1.25 * this.k, p = this.near(.25, 10, 17.5, .9), m = this.mark(W.fx.disc(p, 5, T + .2)); this.far(p, 'servo'); o.ak = 7;
    yield* this.wait(T, k => { if (k < .5) { p.lerp(this.near(.2, 10, 17.5, .9), .06); m.at(p); } this.turn(.5, p); const l = this.loc(p); o.ag.set(lerp(10, 5, k) + l.x * .25, 33, 1.5); o.hg = 0; this.g.lean = -.20; this.g.twist = .25; this.g.hip = 15.2; this.sides[1].ag.set(-10.5, 10, 1); });
    o.hand.solid(false); o.farm.solid(false); const l = this.loc(p); o.ak = 17; o.hg = 1; this.g.lean = .66; this.g.hip = 11.6; this.g.twist = -.30; this.SP.lean[0] = 11; this.SP.hip[0] = 10; yield* this.wait(.2, () => o.ag.set(l.x, 4.85, l.z)); m.off(); this.thump(null, 2, p); this.wave(p, 24, 18, { dmg: 1, push: 9 }); this.stones(p, 9); if (flat(H.pos, p) < 5 && H.pos.y < 6) this.hurt(2.2, V(H.pos.x - p.x, 0, H.pos.z - p.z), 15);
    yield* this.wait(.25); o.hand.solid(true); o.farm.solid(true); this.SP.lean[0] = this.SP.hip[0] = 5.5; yield* this.wait(1.1 * this.k); o.ak = 5; this.idle(); yield* this.wait(.45);
  }
  *sweep() {
    const W = this.W, H = W.hero, o = this.sides[1], T = 1.15 * this.k, a0 = -1.75, a1 = 1.35, far = 20, m = this.mark(W.fx.mark(SECTOR, T + .1, '#ff5a2e', { r0: { value: .25 }, a0: { value: a0 }, a1: { value: a1 } })); m.m.scale.set(far, 1, far); this.far(this.pos, 'servo'); o.ak = 7; const place = () => { m.m.position.set(this.pos.x, this.ground(this.pos.x, this.pos.z) + .07, this.pos.z); m.m.rotation.y = this.yaw; }; place();
    yield* this.wait(T, k => { place(); if (k < .5) this.turn(.5); this.g.hip = 11.2; this.g.lean = .34; this.g.twist = -1.15; this.g.roll = .10; o.hg = .35; o.ag.set(Math.sin(a0) * 15, 6.2, Math.cos(a0) * 15); this.sides[0].ag.set(9.5, 9, -2); }); const S = .72 * Math.sqrt(this.k); o.ak = 19; this.SP.twist[0] = 9; this.far(this.pos, 'whoosh'); let hit = false; o.hand.solid(false); o.farm.solid(false); W.fx.trail(() => o.hand.world(V(0, -3, 0)), S + .1, '#ffb070', 1.6, .3);
    yield* this.wait(S, k => { const a = lerp(a0, a1, ease(k)); this.g.twist = lerp(-1.15, .95, ease(k)); o.ag.set(Math.sin(a) * 15, 5.2, Math.cos(a) * 15); const l = this.loc(H.pos), r = Math.hypot(l.x, l.z), b = Math.atan2(l.x, l.z); if (!hit && r > 4.5 && r < far && l.y < 5.2 && Math.abs(wrap(b - a)) < .30) hit = this.hurt(1.6, V(Math.cos(this.yaw + a), 0, -Math.sin(this.yaw + a)), 18, 8); const q = o.hand.world(V(0, -3.4, 0)); if (Math.random() < .5) W.fx.puff(q.setY(.4), 2, { v: 5, s: [.8, 2.6], a: .4 }); this.cars(o.hand.p.clone().setY(0), 3.5, .8); });
    m.off(); this.SP.twist[0] = 6; o.ak = 5; yield* this.wait(.2); o.hand.solid(true); o.farm.solid(true); yield* this.wait(.5 * this.k); this.idle(); yield* this.wait(.3);
  }
  stones(p, n) { const W = this.W, H = W.hero; for (let i = 0; i < n; i++) { const a = R(2 * PI), v = i < 2 ? V(H.pos.x - p.x, 0, H.pos.z - p.z).multiplyScalar(1 / 1.5).add(V(R(-1, 1), 9.5, R(-1, 1))) : V(Math.sin(a) * R(4, 13), R(8, 16), Math.cos(a) * R(4, 13)), m = new THREE.Mesh(this.stoneG, this.stoneM), s = R(.5, 1.5); m.scale.set(s, s * R(.6, 1), s * R(.7, 1.2)); m.castShadow = true; m.position.copy(p).add(V(0, .6, 0)); W.scene.add(m); this.shots.push({ k: 'stone', m, p: m.position, v, r: s * .7, t: 0, spin: V(R(-6, 6), R(-6, 6), R(-6, 6)) }); } }
  *rockets() {
    const W = this.W, H = W.hero, n = [5, 7, 9][W.diff.i] + (this.stage > 2 ? 2 : 0); this.far(this.pos, 'ship', .6); yield* this.wait(.55 * this.k, () => { this.idle(); this.g.lean = .22; this.g.hip = 14; this.turn(.8); });
    for (let i = 0; i < n; i++) {
      const e = i % 2 ? -1 : 1, from = V(e * (2.72 + (i >> 1) % 3 * .68), 9.75 + ((i / 6 | 0) % 2) * .72, .3).applyQuaternion(this.torso.q).add(this.torso.p), a = R(2 * PI), d = i % 3 === 0 ? 0 : R(3.5, 12), to = V(H.pos.x + H.v.x * .8 + Math.sin(a) * d, 0, H.pos.z + H.v.z * .8 + Math.cos(a) * d); to.y = d < 1 || H.pos.y < 3 ? Math.max(0, H.floor) : this.ground(to.x, to.z); const m = this.rocket(), T0 = 2.1 * this.k + R(.25); m.position.copy(from); W.scene.add(m); this.far(from, 'rocket', .8); W.fx.puff(from, 6, { v: 4, s: [.6, 2.4], a: .5 }); W.fx.flash(from, '#ffc890', 600, .12);
      const top = from.clone().lerp(to, .35).setY(from.y + R(16, 26)), side_ = V(R(-9, 9), 0, R(-9, 9)); top.add(side_); this.shots.push({ k: 'rocket', m, p: m.position, a: from, b: top, c: to, T: T0, t: 0, disc: W.fx.disc(to.clone().setY(to.y + .06), 3.6, T0) }); yield* this.wait(.15 * this.k, () => this.turn(.5));
    } yield* this.wait(.7 * this.k);
  }
  *toss() {
    const W = this.W, H = W.hero, C = W.city.traffic, o = this.sides[1], T = .62 * this.k; const free = c => !c.driven && !c.fire && c !== H.car && c.M.L < 6.2, here = this.out(V(-11.5, 0, 7.5)); let c = C.cars.filter(c => free(c) && c.live && flat(c, here) < 60 && c.y < 3).sort((a, b) => flat(a, here) - flat(b, here))[0] || C.cars.find(c => free(c) && (!c.live || flat(c, H.pos) > 200)); if (!c) return;
    o.ak = 8; yield* this.wait(T, () => { this.turn(.4); this.g.hip = 11.4; this.g.lean = .42; this.g.twist = -.5; this.g.roll = .14; o.hg = 1; o.ag.set(-11.5, 5.3, 7.5); }); const at = o.hand.world(V(0, -4.2, 0)); if (!c.live) { c.x = at.x; c.y = 1; c.z = at.z; } if (c.trap || c.owner) { c.getOut = undefined; c.owner = 0; c.off &= ~128; } C.wake(c); this.held = c; this.far(at, 'crunch'); W.fx.puff(at, 14, { v: 6 }); W.fx.spark(at, 20, { v: 8 }); C.hurt(c, V(.6, c.M.half.y, 0), 'x', 1, 9);
    yield* this.wait(.85 * this.k, k => { this.turn(.9); this.g.hip = 15.2; this.g.lean = -.22; this.g.twist = -.45; this.g.roll = 0; o.hg = 0; o.ag.set(-10.5, lerp(12, 33, ease(clamp(k * 1.6, 0, 1))), -1.5); });
    const p = V(H.pos.x, 0, H.pos.z), d0 = flat(p, this.pos), F = clamp(d0 / 30, .95, 1.7); p.x += H.v.x * F * .45; p.z += H.v.z * F * .45; p.y = Math.max(0, H.floor); const m = this.mark(W.fx.disc(p, 6, F + .3)); o.ak = 15; this.SP.lean[0] = 9; this.SP.twist[0] = 9; this.far(this.pos, 'whoosh'); yield* this.wait(.24, () => { this.g.lean = .5; this.g.twist = .5; o.ag.set(-4, 20, 15); });
    this.held = null; const q = V(c.x, c.y, c.z), v = V((p.x - q.x) / F, (p.y + .8 - q.y) / F + 7 * F, (p.z - q.z) / F); C.throwCar(c, v, 4); c.by = null; c.wild = 20; this.shots.push({ k: 'car', c, p: q, to: p, t: 0, T: F, m: null }); this.SP.lean[0] = 5.5; this.SP.twist[0] = 6; yield* this.wait(F * .7, () => { this.g.lean = .2; }); this.idle(); yield* this.wait(.3);
  }
  *beam() {
    const W = this.W, H = W.hero, T = 1.35 * this.k, A = V().copy(H.pos); this.beamT = this.time; this.far(this.pos, 'charge'); this.say('K', ['Смотри в сердце, Стриж!', 'Полная мощность!', 'Гори!'][(this.beamN = (this.beamN || 0) + 1) % 3]);
    yield* this.wait(T, k => { this.turn(1.1); this.idle(); this.g.lean = -.12; this.g.hip = 15; this.sides[1].ag.set(-13, 15, -3); this.heat = k; A.lerp(V(H.pos.x, Math.max(0, H.pos.y - .9), H.pos.z), .05); this.point(A, .06 + k * .05, .35); if (Math.random() < .4) W.fx.spark(this.coreAt, 3, { v: 9, s: .3, color: '#ffb060', g: 0 }); });
    // it starts beside him and runs after him, a little slower than he can run
    const s = side(V(A.x - this.pos.x, 0, A.z - this.pos.z).normalize()).multiplyScalar(Math.random() < .5 ? 13 : -13); A.add(s); A.y = Math.max(0, H.pos.y - .9); this.far(this.pos, 'beam'); let burn = 0; const sp = [6.4, 8, 9.4][W.diff.i]; let calm = 0;
    yield* this.wait(3.1, () => { this.turn(.8, A); this.g.lean = clamp(Math.atan2(this.coreAt.y - A.y, Math.max(6, flat(A, this.coreAt))) * .5, -.25, .5); this.g.twist = 0; const to = V(H.pos.x, Math.max(0, H.pos.y - .9), H.pos.z).sub(A), l = to.length(); calm -= STEP; A.addScaledVector(to, Math.min(1, sp * (calm > 0 ? .1 : 1) * STEP / (l || 1))); const e = this.point(A, .55 + .12 * Math.sin(this.clock * 40), 1); this.heat = 1.4; W.C.shake = Math.max(W.C.shake, .10);
      const a = this.coreAt, d = e.clone().sub(a), k = clamp(V().copy(H.pos).sub(a).dot(d) / d.lengthSq(), 0, 1), near = a.clone().addScaledVector(d, k).distanceTo(H.pos); if (near < 1.6 && calm <= 0 && this.hurt(1, V(H.pos.x - e.x, 0, H.pos.z - e.z).lengthSq() > .01 ? V(H.pos.x - e.x, 0, H.pos.z - e.z).normalize() : this.f, 10)) calm = 1.3; if ((burn -= STEP) < 0) { burn = .09; W.fx.spark(e, 7, { v: 9, s: .22, color: '#ff9a4a' }); W.fx.puff(e, 1, { color: '#3a3530', s: [.8, 3], v: 2, up: 2, a: .5 }); if (e.y < 1) { this.fires.push({ p: e.clone(), t: 3.2 }); if (this.fires.length % 3 === 0) { W.fx.crack(e, 1.6); this.cars(e, 2, .3); } } } });
    this.ray.visible = false; this.heat = 0; this.far(this.pos, 'vent');
    // too hot: the heart lies bare
    this.open = true; this.cold = true; this.W.ui.style('Перегрев', 'Бей в сердце!'); W.fx.later(1.6, () => W.ui.style(null)); yield* this.wait([6.4, 5.4, 4.8][W.diff.i], k => { this.g.hip = 12.6; this.g.lean = .34; this.g.hp = .4; this.g.twist = 0; for (const o of this.sides) { o.ag.set(o.e * 8, 6.4, 4.5); o.hg = 1; } if (Math.random() < .35) W.fx.puff(this.torso.world(V(R(-4, 4), R(2, 8), 2.4)), 1, { color: '#dfe3e6', s: [.6, 2.6], v: 1.5, up: 3, a: .35, life: [.6, 1.3] }); void k; }); this.open = false; this.cold = false; this.far(this.pos, 'ship', .7);
  }
  /** The beam from the heart to a; returns where it ends. */
  point(a, r, k) { const o = this.coreAt.clone().addScaledVector(this.f, .8), d = V().copy(a).sub(o), l = d.length(); d.divideScalar(l); const h = this.W.world.castRay(new RAPIER.Ray(o, d), l + 30, true, undefined, groups(0xffff, 1), undefined, undefined, c => this.W.city.info.get(c.handle)?.kind !== 'giant'), L = h ? h.timeOfImpact : l; this.ray.visible = true; this.ray.position.copy(o); this.ray.lookAt(o.clone().add(d)); this.ray.scale.set(r, r, L); this.rayU.a.value = k; return this.end.copy(o).addScaledVector(d, L); }
  *leap() {
    const W = this.W, H = W.hero, B = this.box, T = .95 * this.k; yield* this.wait(.05); while (!this.sides.every(o => o.down)) yield; this.far(this.pos, 'charge', .7); const to = V(clamp(H.pos.x, B[0], B[1]), 0, clamp(H.pos.z, B[2], B[3])), from = this.pos.clone(), F = 1.2, m = this.mark(W.fx.disc(to, 10.5, T + F)); this.pin = from; yield* this.wait(T, k => { this.turn(1.2, to); if (k < .75) { to.lerp(V(clamp(H.pos.x + H.v.x * .5, B[0], B[1]), 0, clamp(H.pos.z + H.v.z * .5, B[2], B[3])), .05); m.at(to); } this.g.hip = 9.6; this.g.lean = .5; for (const o of this.sides) { o.ag.set(o.e * 10, 9, -5); o.hg = 0; } for (const e of [-1, 1]) if (Math.random() < .5) W.fx.puff(this.torso.world(V(e * 1.55, 7, -4)), 2, { color: '#ffb070', s: [.8, 3], v: 3, up: -2, a: .5 }); });
    this.far(this.pos, 'rocket'); this.far(this.pos, 'boom', .7); W.fx.puff(from, 30, { v: 14, s: [1.5, 5], up: 2 }); W.C.shake = .4; this.mode = 'air'; this.pin = null; const rel = this.sides.map(o => o.fp.clone().sub(this.pos)); for (const o of this.sides) o.foot.solid(false); this.g.hip = 13.4; this.g.lean = .1;
    yield* this.wait(F, k => { this.pos.lerpVectors(from, to, ease(k) * .35 + k * .65); this.pos.y = this.ground(to.x, to.z) + 17 * 4 * k * (1 - k); this.sides.forEach((o, i) => { o.fp.copy(this.pos).add(rel[i]).setY(0); const q = this.homeOf(o); o.fp.lerp(q, k); o.pitch = .7 * Math.sin(k * PI); o.fy = ANKLE + 1.6 * Math.sin(k * PI); o.ag.set(o.e * 12, 17, 1); }); if (Math.random() < .8) for (const e of [-1, 1]) { const q = this.torso.world(V(e * 1.55, 6.5, -4.2)); W.fx.spark(q, 3, { v: 5, s: .5, color: '#ff9a4a', g: 6 }); W.fx.puff(q, 1, { color: '#8a837a', s: [1, 3.4], v: 2, up: -3, a: .5 }); } });
    this.mode = 'stand'; this.pos.y = .2; m.off(); for (const o of this.sides) { o.fy = ANKLE; o.pitch = 0; o.fyaw = this.yaw; this.thump(o, 2.2); } const p = to.clone().setY(this.ground(to.x, to.z)); this.wave(p, 42, 21, { dmg: 1.2, push: 11, h: 2.1, from: 5 }); this.cars(p, 13, 1.2); W.fx.puff(p, 40, { v: 20, s: [2, 6], up: 3, life: [1, 2.4] }); W.C.shake = .9; this.g.hip = 10.8; this.g.lean = .45; if (flat(H.pos, p) < 10 && H.pos.y < 7) this.hurt(2.4, V(H.pos.x - p.x, 0, H.pos.z - p.z), 18); yield* this.wait(.2); for (const o of this.sides) o.foot.solid(true); yield* this.wait(1.1 * this.k);
  }
  *reel(n) { this.g.hip = n.kind === 'knee' ? 12.5 : 14; this.g.roll = -n.e * .20; this.g.lean = .3; for (const o of this.sides) { o.ag.set(o.e * 12, 12, 5); o.hg = .4; } this.say('K', n.kind === 'knee' ? 'Колено? У него их два!' : 'Не трогай руки!'); yield* this.wait(1.6); this.run = this.mind(); yield; }
  *collapse() {
    const W = this.W, i = W.diff.i; this.open = false; this.vel.set(0, 0, 0); this.g.lean = -.2; this.g.roll = R(-.12, .12); this.g.hip = 14; for (const o of this.sides) o.ag.set(o.e * 13, 22, 3); yield* this.wait(.75); this.mode = 'kneel'; this.kneel = 0; this.g.hip = 9.0; this.g.lean = .62; this.g.roll = 0; this.g.twist = 0; this.g.hp = .55; for (const o of this.sides) { o.ak = 8; o.ag.set(o.e * 8.6, 4.9, 9.4); o.hg = 1; } this.far(this.pos, 'ship', .8);
    yield* this.wait(.55, k => { this.kneel = k; }); this.kneel = undefined; for (const o of this.sides) { this.thump(null, 1.6, o.shin.p.clone()); this.thump(null, .9, o.hand.world(V(0, -4, 0))); } W.C.shake = .8; this.g.gate = 1; this.core.hp = PLAN.heart[this.stage - 1][i]; yield* this.wait(.45); this.open = true; this.say('M', this.stage < 2 ? 'Створки открылись! Бей в сердце!' : 'Снова открылся! Давай!'); const T = [12.5, 10.5, 9][i];
    yield* this.wait(T, k => { if (Math.random() < .25) W.fx.spark(this.nodes[Math.random() * 4 | 0].pos, 5, { v: 6 }); this.g.lean = .62 + .02 * Math.sin(k * 60); if (k > .8) this.heat = Math.random() < .5 ? .6 : 0; }); this.open = false; this.heat = 0; const kind = this.stage < 2 ? 'knee' : 'sh'; for (const n of this.nodes) if (n.kind === kind) { n.dead = false; n.hp = Math.ceil(n.max / 2); } this.say('K', 'Аварийное питание! Вставай!'); yield* this.rise(); this.run = this.mind(); yield;
  }
  *rise(T = 1.9) { this.g.gate = 0; this.far(this.pos, 'ship'); this.far(this.pos, 'servo'); this.mode = 'stand'; this.g.lean = .25; for (const o of this.sides) { o.ak = 5; o.step = null; o.down = true; } for (let t = 0; t < T; t += STEP) { this.kneel = Math.max(0, 1 - t * 1.4); this.g.hip = lerp(10, 15.6, ease(clamp(t / T, 0, 1))); for (const o of this.sides) { if (o.pitch > 0 && o.down) o.pitch = Math.max(0, o.pitch - STEP * 2); if (o.fy > ANKLE - .3 && o.down && !o.step) o.fy += (ANKLE - o.fy) * .1; if (t > .4) o.ag.set(o.e * 11, 11 + 5 * Math.sin(t / T * PI), 4); o.hg = .2; } yield; } this.kneel = undefined; }
  /** The next stage: something breaks, something new wakes up. */
  *anger() {
    const W = this.W, s = this.stage, [L] = this.sides; this.g.gate = 0; if (s === 2) this.say('K', 'Ладно. Ты сам просил. Ракеты!'); if (s === 3) { this.say('K', 'Хватит! Всю энергию в сердце!'); this.mood('storm'); const n = side(this.f); for (const p of [L.uarm, L.farm, L.hand, L.sh.m]) p.loose(n.clone().multiplyScalar(-6).add(V(0, 5, 0)), .8); L.torn = true; W.fx.boom(L.uarm.p.clone(), 3.4); for (const o of this.sides) o.gate.loose(this.f.multiplyScalar(13).addScaledVector(n, -o.e * 6).add(V(0, 8, 0)), 3); }
    this.nodes.forEach(n => { if (n.kind === 'sh') { n.live = s === 2; } else { n.live = false; } }); yield* this.rise(2.1); this.far(this.pos, 'ship'); for (const o of this.sides) o.ag.set(o.e * 14, 24, 2); this.g.lean = -.25; this.wave(this.pos.clone(), 24, 26, { dmg: 0, push: 12 }).soft = true; W.C.shake = .6; if (s === 3) this.core.hp = PLAN.heart[2][W.diff.i]; yield* this.wait(1.1); W.ui.toast(s === 2 ? 'Теперь светятся плечи. Цепляйся нитью к самому «Колоссу»!' : 'После луча сердце перегревается. Жди и бей!'); this.run = this.mind(); yield;
  }
  /** Standing on it does not stay unnoticed. */
  shrug() {
    const W = this.W, H = W.hero; this.rider = H.state === 'ground' && H.ride === 'giant' && !this.open ? (this.rider || 0) + STEP : 0; if (this.rider > 1.3 && !this.zap) this.zap = { ride: true, t: 0 }; const z = this.zap; if (!z) return; z.t += STEP; const p = z.ride ? this.torso.world(V(R(-5, 5), R(2, 9), R(-2, 2))) : z.n.pos; if (Math.random() < .6) W.fx.spark(p, 4, { color: '#9fe8ff', v: 6, s: .2, g: 0 }); if (z.t < .75 * this.k) return; this.zap = null; this.sting = 0; this.rider = 0;
    for (let i = 0; i < 5; i++) { const a = z.ride ? this.torso.world(V(R(-5, 5), R(3, 9), R(-2, 2))) : z.n.pos.clone(); W.fx.bolt(a, a.clone().add(V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(4, 7))), { w: .22, life: .3, color: '#9fe8ff' }); } W.fx.flash(p, '#9fe8ff', 1200, .2); W.snd.play('zap'); if (z.ride ? H.ride === 'giant' || H.pos.distanceTo(this.mid) < 8 : H.pos.distanceTo(z.n.pos) < 6.5) { const d = V(H.pos.x - this.pos.x, 0, H.pos.z - this.pos.z).normalize(); if (!this.hurt(.8, d, 14, 7) && !H.a.rag && this.grace <= .3) this.shove(d, 14, 7); }
  }
  shove(dir, k, up = 4) { const H = this.W.hero; if (H.a.rag || H.a.rec) return; H.detach(false); H.unhook(); H.state = 'air'; H.airT = 0; H.blow = null; H.jumpT = .2; H.cool = Math.max(H.cool, .25); H.body.setLinvel({ x: dir.x * k, y: up, z: dir.z * k }, true); }
  say(who, t) { if (this.W.ui.line || this.state !== 'fight') return; this.W.ui.talk([[...(who === 'K' ? ['Виктор Крейн', '#ff7a66'] : ['Мира, диспетчер', '#ffb347']), t]]); }
  mood(k) { const W = this.W, S = W.sky; if (S.name === k) return; this.sky0 ??= S.name; S.set(k, W.city); W.fx.flash(this.mid.clone().add(V(0, 9, 0)), '#ffffff', 5200, .4); W.snd.play('thunder'); }
  calmSky() { if (!this.sky0) return; this.W.sky.set(this.sky0, this.W.city); this.sky0 = null; }

  // ---------------------------------------------------------------- one tick
  step(dt) {
    this.t += dt; if (!this.torso) return; const W = this.W, H = W.hero; this.clock += dt; this.grace -= dt; this.since = 0; for (const p of this.parts) p.before();
    if (this.state === 'wait') { const d = flat(H.pos, this.pos), c = flat(H.pos, this.F); if ((d < 62 || c < 26 || this.o.free) && H.pos.y < 70 && H.state !== 'rag' && H.state !== 'dive' && !H.a.rec && !H.car && H.hp > 0) this.meet(); }
    else if (this.state === 'intro') this.intro(dt); else if (this.state === 'fight') this.fight(dt); else if (this.state === 'final') this.final(dt); else if (this.state === 'end') this.ending(dt);
    if (this.state === 'off') return; if (this.run && this.run.next().done) this.run = null; if (!this.broken) { this.walk(dt); if (this.held) { const q = this.sides[1].hand, p = q.world(V(0, -4.4, 0)), c = this.held, l = p.clone().sub(V(c.x, c.y, c.z)); c.body.setTranslation(p, true); c.body.setRotation(q.q, true); c.body.setLinvel({ x: l.x * 20, y: l.y * 20, z: l.z * 20 }, true); c.pv = null; c.wild = 14; } const keep = this.parts.filter(p => p.dyn).map(p => [p, p.p.clone(), p.q.clone()]); this.solve(dt); for (const [p, a, b] of keep) { p.p.copy(a); p.q.copy(b); } } for (const p of this.parts) if (!p.gone || p.dyn) p.after(); this.fly(dt);
  }
  fight(dt) {
    const W = this.W, H = W.hero, p = H.pos; this.time += dt; this.shrug(); W.ui.boss('Колосс', this.hpLeft(), this.open, this.stage); const out = Math.max(this.box[0] - p.x, p.x - this.box[1], this.box[2] - p.z, p.z - this.box[3], 0); this.away = out > 95 || p.y > 130 ? this.away + dt : 0; if (this.away > 2 && !this.warned) { this.warned = true; W.ui.toast('Вернись к «Колоссу»!'); } if (this.away > 10) { this.away = 0; this.o.lose?.('Ты улетел слишком далеко.'); return; } this.g.hy = clamp(wrap(Math.atan2(p.x - this.head.p.x, p.z - this.head.p.z) - this.yaw - this.c.twist), -1.1, 1.1); if (!this.open && this.mode !== 'kneel') this.g.hp = clamp(Math.atan2(this.head.p.y + 1 - p.y, Math.max(3, flat(p, this.head.p))), -.5, .4); this.g.jib = this.clock * .10 % (2 * PI) > PI ? .7 : -.5;
  }
  /** Waves on the ground, stones, rockets, cars and fire. */
  fly(dt) {
    const W = this.W, H = W.hero, h = H.pos; for (const w of this.waves) { if (w.hit || w.soft) continue; const d = flat(w.p, h), y = h.y - .9 - w.p.y; if (Math.abs(d - w.r) < .9 && y < w.high * .72 && y > -1.5) { w.hit = true; this.hurt(w.dmg, V(h.x - w.p.x, 0, h.z - w.p.z).normalize(), w.push); } } this.waves = this.waves.filter(w => w.live);
    for (const s of this.shots) {
      s.t += dt; if (s.k === 'stone') { s.v.y -= 16 * dt; s.p.addScaledVector(s.v, dt); s.m.rotation.x += s.spin.x * dt; s.m.rotation.y += s.spin.y * dt; if (s.p.distanceTo(h) < s.r + .75 && s.v.lengthSq() > 9 && !s.hit) { s.hit = true; this.hurt(.55, V(s.v.x, 0, s.v.z).normalize()); } if (s.p.y < s.r * .5 && s.v.y < 0) { if (s.v.y < -3) { W.fx.puff(s.p, 3, { v: 3, s: [.4, 1.5] }); s.v.multiplyScalar(.35); s.v.y *= -1; s.spin.multiplyScalar(.4); } else { s.p.y = s.r * .5; s.v.set(0, 0, 0); s.spin.set(0, 0, 0); } } if (s.t > 7) { s.p.y -= dt * .8; if (s.t > 8.5) s.dead = true; } }
      else if (s.k === 'rocket') { const k = Math.min(1, s.t / s.T), e = k * k * .55 + k * .45, was = s.p.clone(); s.p.copy(s.a).multiplyScalar((1 - e) ** 2).addScaledVector(s.b, 2 * e * (1 - e)).addScaledVector(s.c, e * e); const d = s.p.clone().sub(was); if (d.lengthSq() > 1e-6) s.m.quaternion.setFromUnitVectors(UP, d.normalize()); s.n = (s.n || 0) + 1; const tail = s.p.clone().addScaledVector(d, -.9); if (s.n % 2) W.fx.puff(tail, 1, { color: '#b5aea4', s: [.35, 1.7], v: .5, up: .3, a: .42, life: [.5, 1.1], spread: .05 }); W.fx.spark(tail, 1, { v: 1.5, s: .5, color: '#ffb35a', g: 0, life: [.08, .16] }); if (k >= 1) { s.dead = true; s.disc?.off(); const p = s.c.clone(); W.fx.boom(p.clone().add(V(0, .4, 0)), 1.25); W.fx.crack(p, 2); W.C.shake = Math.max(W.C.shake, clamp(.4 - p.distanceTo(h) / 90, 0, .4)); this.cars(p, 3, .5); W.city.crush(p.x, p.z, 1.6); if (p.distanceTo(h) < 4.1) this.hurt(1.15, V(h.x - p.x, 0, h.z - p.z), 9); } }
      else if (s.k === 'car') { const c = s.c; if (s.t > s.T - .06 || c.y < s.to.y + .9 && s.t > .4) { s.dead = true; W.city.traffic.boom(c); W.city.crush(s.to.x, s.to.z, 3); } }
      if (s.dead && s.m) W.scene.remove(s.m);
    } this.shots = this.shots.filter(s => !s.dead);
    for (const q of this.fires) { q.t -= dt; if (Math.random() < .22) W.fx.spark(q.p.clone().add(V(R(-.5, .5), .2, R(-.5, .5))), 1, { v: 1.6, s: .55, color: Math.random() < .5 ? '#ff8a2e' : '#ffc04a', g: -6, life: [.25, .6] }); if (flat(q.p, h) < 1.3 && h.y - q.p.y < 1.7 && H.state === 'ground') this.hurt(.45, V(h.x - q.p.x, 0, h.z - q.p.z).normalize()); } this.fires = this.fires.filter(q => q.t > 0);
  }
  render(dt) {
    if (!this.torso) return; this.since += dt; const k = clamp(this.since / STEP, 0, 1), W = this.W; for (const p of this.parts) if (!p.gone || p.dyn) p.draw(k); T.uT.value = (T.uT.value + dt) % 1000; T.uFlash.value = Math.max(0, T.uFlash.value - dt * 4); this.coreFlash = Math.max(0, (this.coreFlash || 0) - dt * 4); const want = this.broken ? .80 : this.worn * .30; T.uSoot.value += (want - T.uSoot.value) * damp(1.5, dt);
    const pulse = .72 + .28 * Math.sin(this.clock * 5.5), on = this.state === 'fight'; for (const n of this.nodes) { n.flash = Math.max(0, n.flash - dt * 4); if (n.dead) n.c.setRGB(0, 0, 0); else if (n.live && !this.open) n.c.setRGB(3.4, 1.15, .22).multiplyScalar(pulse + n.flash * 3); else n.c.setRGB(.5, .16, .03).multiplyScalar(this.awake); if (n.dead && !this.broken && Math.random() < dt * 5) W.fx.puff(n.pos, 1, { color: '#26231f', s: [.5, 2.4], v: .6, up: 2.2, a: .5, life: [.8, 1.7] }); }
    const h = this.heat || 0; if (this.broken) this.coreC.setRGB(0, 0, 0); else if (this.cold) this.coreC.setRGB(1.2, 2.6, 4).multiplyScalar(pulse + this.coreFlash * 3); else this.coreC.setRGB(3.2, 1.0, .20).multiplyScalar(this.awake * (.5 + (this.open ? pulse : .25) + h * 2.2 + this.coreFlash * 3)); void on; if (!this.broken && this.awake) this.lamp(this.awake, this.stage > 2);
    this.W.fx.over = this.state === 'fight' ? (this.over ||= V()).copy(this.pos).lerp(W.hero.pos, .5).setY(12) : null;
  }

  // ---------------------------------------------------------------- the beginning
  meet() {
    const W = this.W, H = W.hero; this.kill = H.kill; H.kill *= 1.6; W.mayhem.panic(this.pos, 160); this.aim(this.stage < 2 ? 'knee' : this.stage < 3 ? 'sh' : ''); this.worn = this.stage - 1; if (this.stage === 2) for (const n of this.nodes) if (n.kind === 'knee') { n.dead = true; n.hp = 0; } if (this.stage > 2) { for (const n of this.nodes) { n.dead = true; n.hp = 0; } this.core.hp = PLAN.heart[2][W.diff.i]; this.sides[0].torn = true; }
    if (this.o.talk === false || this.o.quick || this.stage > 1) { this.state = 'fight'; this.run = this.wake(); W.ui.banner('Колосс', 'Последний кран Крейна', 2.6); return; }
    W.letGo?.(); H.pull.release(); const d = V(this.F.x - this.pos.x, 0, this.F.z - this.pos.z).normalize(), p = this.pos.clone().addScaledVector(this.f, 40); p.y = this.ground(p.x, p.z); H.place(p, this.yaw + PI); H.body.setLinvel(V(), true); void d; this.state = 'intro'; this.t = 0; W.view = this.cam = { p: V(), l: V(), fov: 40 }; this.shot = 0; this.run = this.wake();
  }
  *wake() { const slow = this.state === 'intro', T = slow ? 1.7 : .5; this.far(this.pos, 'charge', .6); yield* this.wait(T, k => { this.awake = k < .4 ? (Math.random() < .5 ? 0 : .8) : clamp(k * 1.3, 0, 1); if (Math.random() < .3) this.W.fx.puff(this.torso.world(V(R(-5, 5), R(0, 8), R(-3, 3))), 1, { s: [.6, 2.4], v: 1, up: -1, a: .4 }); }); this.awake = 1; this.far(this.pos, 'ship'); this.g.hp = -.1; yield* this.rise(slow ? 3.1 : 1.7); if (slow) { this.far(this.pos, 'ship'); for (const o of this.sides) o.ag.set(o.e * 14, 25, 3); this.g.lean = -.22; yield* this.wait(1.5); this.stood = true; for (;;) { this.idle(); yield; } } this.run = this.mind(); yield; }
  intro(dt) {
    const W = this.W, H = W.hero, c = this.cam, t = this.t, f = this.f, s = side(f), p = this.pos, who = W.ui.line?.who; W.C.shake = 0; void dt; this.jolt = Math.max(0, (this.jolt || 0) - dt); const J = V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(t > 1.7 && t < 5 ? .10 : 0);
    if (t < 1.75) { const k = t / 1.75; c.p.copy(this.head.p).addScaledVector(f, 10 - k * 2.5).addScaledVector(s, 3.4 - k).add(V(0, -1.5, 0)); c.l.copy(this.head.p).add(V(0, 1.2, 0)); c.fov = 40; }
    else if (t < 5.4) { const k = (t - 1.75) / 3.65; c.p.copy(p).addScaledVector(f, 44 - k * 4).addScaledVector(s, 7 - k * 3).add(V(0, 1.5 + k * .6, 0)); c.l.copy(p).add(V(0, 12 + 9 * ease(k), 0)); c.fov = 52; if (!this.shot) { this.shot = 1; W.ui.banner('Колосс', 'Последний кран Крейна', 4); } }
    else if (this.shot < 2) { this.shot = 2; this.c0 = t; W.ui.talk([['Виктор Крейн', '#ff7a66', 'Броня была для переговоров. А это «Колосс». Он для города.'], ['Стриж', '#5fe3d2', 'Он же строительный кран.'], ['Виктор Крейн', '#ff7a66', 'Был. Теперь он строит только то, что скажу я.'], ['Мира, диспетчер', '#ffb347', 'Стриж, у него светятся колени! Бей туда, притягивайся нитью!']], () => { this.ok = true; }); }
    if (this.shot === 2) { if (who !== this.who) { this.who = who; this.c0 = t; this.flip = !this.flip; } const k = Math.min(1, (t - this.c0) * .14); if (who === 'Стриж') closeup(W, c, H.a, H.f, side(H.f).multiplyScalar(this.flip ? 1 : -1), t - this.c0, 1.75); else if (who === 'Мира, диспетчер') { const q = this.sides[0].knee.pos; c.p.copy(q).addScaledVector(f, 9 - k * 2).addScaledVector(s, -7).add(V(0, -1, 0)); c.l.copy(q); c.fov = 38; } else { c.p.copy(this.head.p).addScaledVector(f, 13 - k * 3).addScaledVector(s, this.flip ? 5 : -5).add(V(0, -2.5, 0)); c.l.copy(this.head.p).add(V(0, .6, 0)); c.fov = 42; } }
    c.p.add(J); if (this.ok) { this.ok = false; W.view = null; W.C.yaw = Math.atan2(p.x - H.pos.x, p.z - H.pos.z); W.C.pitch = .22; this.state = 'fight'; this.calm(); this.run = this.mind(); this.o.met?.(); }
  }

  // ---------------------------------------------------------------- the end
  finish() {
    const W = this.W, H = W.hero; this.calm(); this.hard(); this.open = false; this.core.dead = true; this.state = 'final'; this.t = 0; W.ui.boss(null); W.ui.style(null); for (const s of this.shots) { if (s.m) W.scene.remove(s.m); s.disc?.off(); } this.shots = []; this.waves = []; this.fires = []; W.letGo?.(); H.detach(false); H.unhook(); const p = this.pos.clone().addScaledVector(this.f, 36), B = this.box; p.x = clamp(p.x, B[0] - 12, B[1] + 12); p.z = clamp(p.z, B[2] - 12, B[3] + 12); p.y = this.ground(p.x, p.z); H.place(p, Math.atan2(this.pos.x - p.x, this.pos.z - p.z)); H.hp = Math.max(H.hp, 30); this.i = 0; W.view = this.cam = { p: V(), l: V(), fov: 46 }; this.g.lean = -.28; this.g.hip = 15; for (const o of this.sides) o.ag.set(o.e * 13, 24, 5); this.kneel = undefined; this.mode = 'stand'; W.C.slow = 1.1; W.snd.play('ship'); W.fx.boom(this.coreAt.clone(), 3); this.final(0);
  }
  final(dt) {
    const W = this.W, H = W.hero, t = this.t, c = this.cam, f = this.f, s = side(f), p = this.pos, bang = (q, k) => { W.fx.boom(q.clone(), k); W.fx.spark(q, 40, { v: 18, s: .3, life: [.5, 1.4] }); T.uFlash.value = .7; this.jolt = .3; this.cv.roll += R(-1.2, 1.2); this.cv.lean += R(-.8, .8); }, [L, Rt] = this.sides;
    const Z = [[.35, () => bang(this.coreAt, 1.6)], [.95, () => bang(this.torso.world(V(3.6, 7, 2.6)), 2)], [1.5, () => bang(this.head.p, 2)], [2.15, () => { bang(L.knee.pos, 2.4); this.g.roll = -.2; }], [2.7, () => { bang(Rt.sh.pos, 2.6); if (!Rt.torn) { Rt.torn = true; for (const q of [Rt.uarm, Rt.farm, Rt.hand, Rt.sh.m]) q.loose(s.clone().multiplyScalar(5).add(V(0, 4, 0)), .8); } }], [3.2, () => { bang(this.mast.world(V(0, 4, 0)), 2.4); this.mast.loose(s.clone().multiplyScalar(-4).add(V(0, 3, 0)), .7); this.jib.loose(s.clone().multiplyScalar(-9).add(V(0, 5, 0)), .9); }], [3.6, () => { this.mode = 'kneel'; this.g.hip = 9; this.g.lean = .35; this.g.roll = 0; }], [4.15, () => { this.thump(null, 2.4, this.pos.clone()); this.jolt = .5; }], [4.75, () => {
      this.broken = true; T.uLamp.value.setRGB(0, 0, 0); T.uBeac.value = 0; this.coneU.a.value = 0; const o = this.coreAt.clone(); W.fx.boom(o, 5); W.fx.boom(this.pos.clone().add(V(0, 3, 0)), 4); W.fx.wave(p.clone(), 80, 46, '#ffd9a0', 5); W.fx.wave(p.clone(), 60, 30, '#ffb070', 3); W.fx.puff(p, 60, { v: 26, s: [2.5, 8], up: 5, life: [1.4, 3.4], a: .6, spread: 4 }); W.fx.spark(o, 160, { v: 34, s: .4, life: [.7, 2.2] }); for (const q of this.parts) if (!q.gone || q.dyn) { const d = q.p.clone().sub(o).setY(0).normalize(); q.loose(d.multiplyScalar(R(2, 7)).add(V(R(-1, 1), R(2, 8), R(-1, 1))), 1.1); } this.jolt = .9; W.snd.play('giant'); W.snd.play('boom'); W.ui.dark('#fff'); this.sky0 ??= W.sky.name; W.sky.set('dawn', W.city); }], [5.6, () => W.snd.play('win')]];
    while (this.i < Z.length && t >= Z[this.i][0]) Z[this.i++][1](); this.jolt = Math.max(0, (this.jolt || 0) - dt * .9); const J = V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(this.jolt * .7); if (t < 4.7 && Math.random() < .3) { const q = this.coreAt; W.fx.bolt(q.clone(), q.clone().add(V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(4, 9))), { w: .25, color: '#ffb060', life: .25 }); this.heat = R(0, 2); }
    if (t < 1.95) { c.p.copy(this.torso.p).addScaledVector(f, 17 - t).addScaledVector(s, 6).add(V(0, 1.5, 0)); c.l.copy(this.coreAt).add(V(0, 1, 0)); c.fov = 50; }
    else if (t < 4.7) { const k = (t - 1.95) / 2.75, a = V(H.pos.x - p.x, 0, H.pos.z - p.z).normalize(); c.p.copy(H.pos).addScaledVector(a, 4.4 - k * .8).addScaledVector(side(a), 1.7).add(V(0, -.05 + k * .3, 0)); c.l.copy(p).add(V(0, 14.5 - k * 4, 0)); c.fov = 58; }
    else { const k = (t - 4.7) / 3.2; c.p.copy(p).addScaledVector(f, 30 + k * 5).addScaledVector(s, 27).add(V(0, 5 + k * 5, 0)); c.l.copy(p).add(V(0, 7 - k * 3, 0)); c.fov = 54; }
    c.p.add(J); c.l.add(J.multiplyScalar(.4)); if (t > 7.9) { this.state = 'end'; this.t = 0; this.shot = 0; }
  }
  ending() {
    const W = this.W, H = W.hero, c = this.cam; if (!this.shot) { this.shot = 1; if (this.o.talk === false) { W.view = null; this.state = 'done'; this.o.win?.(); return; } if (H.hp <= 0) H.hp = 30; W.ui.talk([['Мира, диспетчер', '#ffb347', 'Он упал! Весь город видел! Стриж, ты живой?'], ['Стриж', '#5fe3d2', 'Живой. Газон жалко.'], ['Мира, диспетчер', '#ffb347', 'Смотри. Рассвет.']], () => { this.ok = true; }); this.c0 = 0; }
    const who = W.ui.line?.who, a = H.f; if (who !== this.who) { this.who = who; this.c0 = this.t; this.flip = !this.flip; } if (this.t - this.c0 > 0 && who !== 'Стриж') { const k = Math.min(1, (this.t - this.c0) * .1); c.p.copy(H.pos).addScaledVector(a, -3.4 + k * .4).addScaledVector(side(a), 1.5).add(V(0, .75, 0)); c.l.copy(H.pos).addScaledVector(a, 8).add(V(0, 1.1 + k * 1.5, 0)); c.fov = 50; } else closeup(W, c, H.a, H.f, side(H.f), this.t - this.c0, 1.7);
    if (this.ok) { this.ok = false; W.view = null; W.C.yaw = Math.atan2(H.f.x, H.f.z); this.state = 'done'; this.o.win?.(); }
  }
  /** The story goes on, the wreck stays until nobody looks. */
  leave() { const W = this.W; if (W.view === this.cam) W.view = null; W.fx.over = null; let t = 0; this.state = 'gone'; W.fx.add({ tick: dt => { t += dt; for (const p of this.parts) { p.before(); p.after(); p.draw(1); } if (t < 20 || t < 240 && flat(W.hero.pos, this.pos) < 260) return true; this.off(true); return false; } }); }
  off(keepSky = false) {
    if (this.state === 'off') return; this.state = 'off'; this.hard(); const W = this.W; if (!keepSky) this.calmSky(); W.fx.over = null; if (W.view && W.view === this.cam) W.view = null; W.ui.boss(null); this.run = null; if (this.held) { this.held = null; } for (const s of this.shots) { if (s.m) W.scene.remove(s.m); s.disc?.off(); } this.shots = []; for (const m of this.marks || []) m.off(); this.marks = []; for (const p of this.parts || []) p.off(); this.parts = []; W.scene.remove(this.root); W.city.uncrush(); const H = W.hero; if (H.rope?.on) H.detach(false);
  }
}
/** Everything of his that needs a shader is drawn once behind the loading screen. */
export function probe(W, p) { const g = new THREE.Group(), m = new THREE.Mesh(GEO.node, skin(new THREE.Color(1, 1, 1))), q = new THREE.PlaneGeometry(); m.castShadow = m.receiveShadow = true; g.add(m, new THREE.Mesh(q, glowM(RAY, { c: { value: new THREE.Color() }, a: { value: 1 }, t: T.uT })), new THREE.Mesh(q, glowM(CONE, { c: { value: new THREE.Color() }, a: { value: 1 } })), new THREE.Mesh(new THREE.DodecahedronGeometry(.2), new THREE.MeshStandardMaterial({ flatShading: true }))); g.position.copy(p); g.traverse(o => { o.frustumCulled = false; }); W.scene.add(g); const s = W.fx.mark(SECTOR, 9, '#ff5a2e', { r0: { value: .2 }, a0: { value: -1 }, a1: { value: 1 } }); s.m.position.copy(p); return () => W.scene.remove(g); }
