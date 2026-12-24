// Cars: twelve models made in Blender, traffic with lights and turns, springs and tyres, dents, broken glass, parts that fly off, smoke and fire.
import * as THREE from 'three';
import RAPIER from 'rapier';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), R0 = Math.random, G = { WORLD: 1, CAR: 32 }, groups = (m, f) => ((m << 16) | f) >>> 0;
export const MODELS = {}, LOW = .75;                                 // a body's middle hangs this high above the road

// boxes: [bottom, top, front, rear, half width]; mass in tons, pull in m/s², top speed in m/s
const SPEC = {
  sedan: { m: 1.45, a: 7, top: 47, box: [[.27, 1.0, 2.38, -2.36, .89], [1.0, 1.44, .70, -1.30, .66]] }, hatch: { m: 1.15, a: 6.6, top: 44, box: [[.27, 1.02, 2.0, -2.0, .86], [1.02, 1.47, .55, -1.72, .66]] }, suv: { m: 2.1, a: 6.6, top: 45, box: [[.33, 1.17, 2.33, -2.33, .93], [1.17, 1.73, .62, -2.10, .74]] },
  sport: { m: 1.4, a: 11, top: 62, box: [[.2, .9, 2.2, -2.2, .94], [.9, 1.23, .42, -1.30, .62]] }, pickup: { m: 2.4, a: 6.6, top: 43, box: [[.42, 1.25, 2.82, -2.82, .98], [1.25, 1.87, .95, -.80, .80]] }, van: { m: 2.5, a: 5.4, top: 38, box: [[.32, 1.25, 2.7, -2.7, .99], [1.25, 2.51, 1.35, -2.70, .93]] },
  classic: { m: 1.9, a: 6.4, top: 42, box: [[.28, .97, 2.66, -2.66, .96], [.97, 1.38, .60, -1.15, .68]] }, bus: { m: 9, a: 3.4, top: 28, box: [[.38, 3.06, 5.95, -5.95, 1.25]] }, truck: { m: 6.5, a: 3.6, top: 30, box: [[.52, 2.6, 3.78, 1.66, 1.10], [.92, 3.35, 1.46, -3.80, 1.22]] },
}; SPEC.taxi = { ...SPEC.sedan }; SPEC.police = { ...SPEC.sedan, m: 1.6, a: 9.5, top: 56 }; SPEC.ambulance = { ...SPEC.van, a: 6.4, top: 42 };
const MIX = [['sedan', 22], ['hatch', 15], ['suv', 17], ['sport', 5], ['pickup', 9], ['van', 9], ['classic', 4], ['taxi', 13], ['police', 2], ['ambulance', 1], ['bus', 3], ['truck', 4]], STILL = [['sedan', 26], ['hatch', 22], ['suv', 20], ['sport', 6], ['pickup', 10], ['van', 8], ['classic', 6]];
const HUES = ['#d3d5d2', '#d3d5d2', '#b4b9bc', '#8b9094', '#17191c', '#17191c', '#4b5055', '#1d3357', '#7a1a1a', '#0f5a55', '#a3341f', '#d8d0bd', '#2f4a36', '#2f6f9a'], OWN = { taxi: ['#f0ae14'], police: ['#10141b'], ambulance: ['#d2d5d1'], bus: ['#c6cac7'], van: ['#cdd0cd', '#cdd0cd', '#b4b9bc', '#1d3357', '#7a1a1a'], truck: ['#2f6f9a', '#a3341f', '#e6e7e4', '#2f4a36'], sport: ['#b51414', '#f0ae14', '#17191c', '#1a56a8', '#e6e7e4', '#e0641a'], classic: ['#4d8f8a', '#a3341f', '#d8d0bd', '#17191c', '#7f9fb4'] };
const TOPS = ['#ffffff', '#b03a30', '#2f638c', '#3f7552', '#d09c3c', '#434c5c', '#7f98ae', '#8a5540', '#e4ded2'];
const pick = (L, r) => { let s = L.reduce((a, b) => a + b[1], 0) * r; for (const [k, w] of L) if ((s -= w) <= 0) return k; return L[0][0]; };
export const hue = (k, r) => { const L = OWN[k] || HUES; return L[(r * L.length) | 0]; };

function shape(b, o, d) {
  const P = new Int16Array(b, o + d.pos, d.n * 3), F = new Float32Array(P.length), g = new THREE.BufferGeometry(); for (let i = 0; i < P.length; i++) F[i] = P[i] / 4000;
  g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + d.nor, d.n * 4), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(b, o + d.col, d.n * 4), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(b, o + d.mat, d.n * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(d.big ? new Uint32Array(b, o + d.idx, d.k) : new Uint16Array(b, o + d.idx, d.k), 1)); g.boundingSphere = new THREE.Sphere(V(), 9); g.parts = d.parts; return g;
}
export async function loadCars(url = './assets/cars.bin') {
  if (MODELS.sedan) return; const b = await (await fetch(url)).arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  for (const k in h) { const m = h[k]; for (const l of ['near', 'glass', 'mid', 'far']) m[l] = shape(b, 4 + n, m[l]); MODELS[k] = { ...m, ...SPEC[k], k, half: V(m.W / 2, m.H / 2, m.L / 2), wb: m.axles[0] - m.axles[1] }; }
}

// ---------------------------------------------------------------- how a car is drawn
export const T = { uT: { value: 0 }, uLit: { value: 0 } };
const HEAD = `attribute vec4 aCol, aMat, iPaint, iState, iWheel, iD0, iD1, iD2, iD3; uniform vec4 uAx; uniform vec3 uHalf; uniform float uT, uLit;
varying vec4 vCol, vMat; varying vec3 vLoc, vHue, vGlow; varying float vDent, vSoot; vec3 cP; vec3 cN;
bool bit(float f, float n){ return mod(floor(f/exp2(n)),2.)>.5; }
void dent(vec4 d){ if(d.w<.004) return; float R=.32+d.w*2.3; vec3 k=vec3(1.,1.25,1.); float w=1.-smoothstep(0.,R,distance(cP*k,d.xyz*k)); if(w<=0.) return; vec3 q=(d.xyz-vec3(0.,uHalf.y,0.))/uHalf, a=abs(q); a*=a; a*=a; vec3 dir=-normalize(sign(q)*vec3(a.x,a.y*.55,a.z)+vec3(1e-4)); float n=sin(cP.x*13.+cP.y*17.+d.x*9.)*sin(cP.z*15.-cP.y*9.+d.z*7.); cP+=dir*d.w*w*(.80+.34*n); vDent=max(vDent,min(1.,w*d.w*6.)); }
void car(){ cP=position; cN=normal; vDent=0.; float id=floor(aMat.w*255.+.5), part=floor(id/16.), gl=id-part*16.; bool off=false;
  if(part>3.5&&part<7.5){ int w=int(part)-4; off=bit(iState.x,float(3+w)); float sx=(w==0||w==2)?1.:-1.; vec3 c=vec3(sx*uAx.z,uAx.w,w<2?uAx.x:uAx.y), q=cP-c; float s=sin(iState.z), o=cos(iState.z); q=vec3(q.x,q.y*o-q.z*s,q.y*s+q.z*o); cN=vec3(cN.x,cN.y*o-cN.z*s,cN.y*s+cN.z*o); if(w<2){ s=sin(iState.w); o=cos(iState.w); q=vec3(q.x*o-q.z*s,q.y,q.x*s+q.z*o); cN=vec3(cN.x*o-cN.z*s,cN.y,cN.x*s+cN.z*o); } cP=c+q; cP.y+=w==0?iWheel.x:w==1?iWheel.y:w==2?iWheel.z:iWheel.w; }
  else { if(part>.5&&part<3.5) off=bit(iState.x,part-1.); else if(part>7.5) off=!bit(iState.x,part-1.); dent(iD0); dent(iD1); dent(iD2); dent(iD3); }
  if(off) cP=vec3(0.,-900.,0.);
  vCol=aCol; vMat=aMat; vLoc=position; vHue=iPaint.rgb; vSoot=iPaint.w; vGlow=vec3(0.); float L=position.x>0.?1.:0.;
  if(gl>.5){ if(gl<1.5){ bool br=bit(iState.y,L>.5?8.:9.); vGlow=br?vec3(0.):vec3(1.,.93,.80)*(bit(iState.y,12.)?.35+uLit*3.6:.06); } else if(gl<2.5){ bool br=bit(iState.y,L>.5?10.:11.); vGlow=br?vec3(0.):vec3(1.,.035,.02)*((bit(iState.y,12.)?.10+uLit*.75:.03)+(bit(iState.y,13.)?1.7:0.)); } else if(gl<3.5){ vGlow=bit(iState.y,L>.5?14.:15.)&&fract(uT*1.4)<.5?vec3(2.2,.75,.06):vec3(0.); } else if(gl<4.5) vGlow=vCol.rgb*vCol.rgb*(.45+uLit*1.1); else if(bit(iState.y,16.)){ float f=fract(uT*1.7+(gl<5.5?0.:.5)); vGlow=(gl<5.5?vec3(1.,.04,.03):vec3(.05,.16,1.))*(f<.5&&fract(f*6.)<.6?5.:.15); } }
}
`;
const FRAG = `varying vec4 vCol, vMat; varying vec3 vLoc, vHue, vGlow; varying float vDent, vSoot; uniform float uT, uLit; float h3(vec3 p){ p=fract(p*vec3(.1031,.1130,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); } float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }\n`;
const CREASE = `if(vDent>.02){ vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); normal=normalize(mix(normal,fn,min(.85,vDent*1.6))); }`;
function dress(mat, M, key, glass) {
  const own = { uAx: { value: new THREE.Vector4(M.axles[0], M.axles[1], M.track, M.R) }, uHalf: { value: M.half }, ...T };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, own); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD + (glass ? 'varying vec4 vSt; varying vec3 vLn;' : '')).replace('#include <beginnormal_vertex>', 'car(); vec3 objectNormal=cN;' + (glass ? ' vSt=iState; vLn=normal;' : '')).replace('#include <begin_vertex>', `vec3 transformed=cP-vec3(0.,${LOW},0.);`);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG + (glass ? 'varying vec4 vSt; varying vec3 vLn; uniform vec3 uHalf; bool bit(float f, float n){ return mod(floor(f/exp2(n)),2.)>.5; }' : ''));
    if (glass) f = f.replace('#include <color_fragment>', `float kind=floor(vMat.z*255./40.+.5), crk=0.; { vec3 c=vCol.rgb*vCol.rgb; diffuseColor=vec4(c,kind<1.5?.50:kind<2.5?.20:.78);
        float zone=abs(vLn.x)>.62?(vLn.x>0.?2.:3.):(vLoc.z>-uHalf.z*.28?0.:1.); if(kind<1.5){ if(bit(vSt.y,4.+zone)) discard; if(bit(vSt.y,zone)){ vec2 q=zone<1.5?vec2(vLoc.x-.18,vLoc.y-uHalf.y*1.55):vec2(vLoc.z+.1,vLoc.y-uHalf.y*1.55); float r=length(q), a=atan(q.y,q.x); float ray=abs(fract(a*2.55+n3(vec3(q*3.,1.))*1.1)-.5), ring=abs(fract(sqrt(r)*5.5+n3(vec3(a*3.,r*2.,3.))*.9)-.5); crk=max(smoothstep(.055,.0,ray)*smoothstep(1.3,.1,r),smoothstep(.05,0.,ring)*smoothstep(.8,.05,r)); crk=max(crk,smoothstep(.13,.0,r)*.8); diffuseColor=mix(diffuseColor,vec4(.86,.90,.92,.85),crk); } }
        else { bool L=vLoc.x>0.; if(bit(vSt.y,kind<2.5?(L?8.:9.):(L?10.:11.))) discard; } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.01),vSoot*.9); diffuseColor.a=mix(diffuseColor.a,1.,vSoot*.6); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vMat.x,.6,max(crk,vSoot));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(kind>2.5) totalEmissiveRadiance+=vec3(.9,.02,.01)*((bit(vSt.y,12.)?uLit*.30:0.)+(bit(vSt.y,13.)?.62:0.));')
      .replace('#include <opaque_fragment>', '{ float fr=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),4.); diffuseColor.a=mix(diffuseColor.a,1.,fr*.8*step(kind,1.5)); }\n#include <opaque_fragment>');
    else f = f.replace('#include <color_fragment>', `float pm=vMat.z, scr=0.; { vec3 c=vCol.rgb*vCol.rgb; c=mix(c,vHue,pm); if(vDent>.05){ scr=smoothstep(.62,.72,n3(vLoc*vec3(9.,14.,9.))+vDent*.22)*pm; c=mix(c,vec3(.16,.155,.15),scr*.85); } float d=n3(vLoc*3.); c=mix(c,vec3(.10,.085,.07),(1.-smoothstep(.18,.62,vLoc.y))*.22*d*pm); if(vSoot>0.) c=mix(c,vec3(.011,.010,.009)*(.6+d),min(1.,vSoot*(.75+.6*d))); diffuseColor.rgb=c*mix(1.,vCol.a,.82); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMat.x+scr*.35+vSoot*.55,.03,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y*(1.-vSoot);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + CREASE)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vGlow*(1.-vSoot);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat*=pm*(1.-scr)*(1.-vSoot);\n#endif').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=vCol.a; reflectedLight.indirectSpecular*=mix(1.,vCol.a,.75);');
    sh.fragmentShader = f;
  }; mat.customProgramCacheKey = () => 'car-' + key; return mat;
}
const KEYS = ['iPaint', 'iState', 'iWheel', 'iD0', 'iD1', 'iD2', 'iD3'];
class Pool {                                                         // all cars of one model at one distance
  constructor(scene, geo, mat, cap, share) {
    const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; this.cap = cap; this.n = 0; this.extra = 0;
    this.A = share ? share.A : Object.fromEntries(KEYS.map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return [k, a]; })); for (const k of KEYS) g.setAttribute(k, this.A[k]);
    const m = this.mesh = new THREE.InstancedMesh(g, mat, cap); if (share) m.instanceMatrix = share.mesh.instanceMatrix; else m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; m.receiveShadow = !share; scene.add(m);
  }
  push(c) {
    const i = this.n; if (i >= this.cap) return false; this.n++; const o = i * 4, A = this.A; this.mesh.instanceMatrix.array.set(c.mx, i * 16); const p = A.iPaint.array; p[o] = c.rgb[0]; p[o + 1] = c.rgb[1]; p[o + 2] = c.rgb[2]; p[o + 3] = c.soot; const s = A.iState.array; s[o] = c.off; s[o + 1] = c.bits; s[o + 2] = c.spin; s[o + 3] = c.st; const w = A.iWheel.array; for (let k = 0; k < 4; k++) w[o + k] = clamp(c.sus[k], -.14, .13);
    for (let k = 0; k < 4; k++) { const d = c.dents[k], a = A[KEYS[3 + k]].array; if (d) { a[o] = d.x; a[o + 1] = d.y; a[o + 2] = d.z; a[o + 3] = d.w; } else a[o + 3] = 0; } return true;
  }
  done() { const m = this.mesh, n = this.n; m.count = n; if (!n) return; const up = (a, k) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }; up(m.instanceMatrix, 16); for (const k of KEYS) up(this.A[k], 4); }
}

// ---------------------------------------------------------------- tyre marks on the road
class Skids {
  constructor(scene, n = 700) { this.n = n; this.i = 0; const g = this.g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 16), 4).setUsage(THREE.DynamicDrawUsage)); for (let k = 0; k < n; k++) I.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#0b0b0c', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m); }
  add(a, b, w, k) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, x = -dz / l * w / 2, z = dx / l * w / 2, o = this.i * 12, P = this.g.attributes.position, C = this.g.attributes.color; P.array.set([a.x + x, a.y + .03, a.z + z, b.x + x, b.y + .03, b.z + z, b.x - x, b.y + .03, b.z - z, a.x - x, a.y + .03, a.z - z], o); for (let q = 0; q < 4; q++) C.array.set([1, 1, 1, k], this.i * 16 + q * 4); P.needsUpdate = C.needsUpdate = true; this.i = (this.i + 1) % this.n; }
}

const DEEP = new THREE.MeshDepthMaterial(); DEEP.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position-vec3(0.,${LOW},0.);`); }; DEEP.customProgramCacheKey = () => 'car-deep';
const MX = new THREE.Matrix4(), M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), ONE = V(1, 1, 1), P0 = V(), X = V(), U = V(), F = V(), Pw = V(), H = V(), fw = V(), lat = V(), vp = V(), J = V(), D0 = V(), YA = V(0, 1, 0), SOLID = groups(0xffff, G.WORLD | G.CAR), CG = groups(G.CAR, 0xffff);
const yq = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

const first = (a, v) => { let i = 0, j = a.length; while (i < j) { const m = (i + j) >> 1; if (a[m] < v) i = m + 1; else j = m; } return i; };            // how many of the sorted numbers are smaller
export class Traffic {
  /** lanes: [{ax, s, at, lo, hi, v, cx, ck, ch, d0, d1}]: places of the crossings on it, their names, how far before them one stops, is there an end of the road. */
  constructor({ scene, world, info, lanes, parking, quality = 1, seed = 20, light, crossAt }) {
    Object.assign(this, { scene, world, info, lanes, parking, light, crossAt, riders: null }); this.Q = quality; this.time = 0; this.tick = 0; this.dyn = new Set(); this.ghosts = new Set(); this.bits = []; this.block = []; this.W = null; this.far = [300, 380, 460][quality]; this.lod = [[13, 55], [22, 85], [32, 120]][quality]; this.calmT = 25; this.boxes = new Map(); this.sirens = 0;
    for (const l of lanes) { l.cars = []; l.gap ||= 40; } this.skids = new Skids(scene); this.pools = {}; this.frustum = new THREE.Frustum(); let s = seed * 77 + 5; const r = this.r = () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
    for (const k in MODELS) { const M = MODELS[k], near = new Pool(scene, M.near, dress(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.15 }), M, 'near'), 12), glass = new Pool(scene, M.glass, dress(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, envMapIntensity: 1.6 }), M, 'glass', true), 12, near), simple = dress(new THREE.MeshStandardMaterial({ envMapIntensity: 1.2 }), M, 'plain'), mid = new Pool(scene, M.mid, simple, 60), far = new Pool(scene, M.far, simple, 90); near.mesh.renderOrder = 0; glass.mesh.renderOrder = 3; mid.mesh.castShadow = true; mid.mesh.customDepthMaterial = DEEP; mid.mesh.onBeforeShadow = () => { mid.mesh.count = mid.all; }; mid.mesh.onAfterShadow = () => { mid.mesh.count = mid.n0; }; mid.all = mid.n0 = 0; this.pools[k] = { near, glass, mid, far }; }
    const NM = this.NM = [130, 170, 210][quality], NP = this.NP = [60, 80, 100][quality]; this.cars = Array.from({ length: NM + NP }, (_, i) => this.make(pick(i < NM ? MIX : STILL, r()), i >= NM));
    // light on the asphalt in front of a car
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (const x of [44, 84]) { const q = g.createRadialGradient(x, 104, 2, x, 74, 60); q.addColorStop(0, 'rgba(255,224,172,.36)'); q.addColorStop(.35, 'rgba(255,222,168,.17)'); q.addColorStop(1, 'rgba(255,220,165,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } const pg = new THREE.PlaneGeometry(5.4, 9.5); pg.rotateX(-Math.PI / 2); pg.rotateY(Math.PI); pg.translate(0, .05 - LOW, 5.2);
    this.beam = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false }), 70); this.beam.frustumCulled = false; this.beam.count = 0; this.beam.renderOrder = 2; scene.add(this.beam);
    // the dark place under a car
    const c2 = document.createElement('canvas'); c2.width = 64; c2.height = 128; const g2 = c2.getContext('2d'), im = g2.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = Math.max(0, Math.abs(x - 31.5) / 32 - .62) / .38, v = Math.max(0, Math.abs(y - 63.5) / 64 - .80) / .20, k = clamp(1 - Math.hypot(u, v), 0, 1); im.data[(y * 64 + x) * 4 + 3] = 255 * k * k * (3 - 2 * k) * .86; } g2.putImageData(im, 0, 0); const sg = new THREE.PlaneGeometry(1.34, 1.16); sg.rotateX(-Math.PI / 2);
    this.shade = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: '#000', map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1.5 }), 260); this.shade.frustumCulled = false; this.shade.count = 0; this.shade.renderOrder = 1; scene.add(this.shade);
  }
  make(k, parked) {
    const M = MODELS[k], w = this.world, c = { k, M, parked, x: 0, y: -60, z: 0, r: 0, v: 0, s: 0, wild: 0, driven: false, L: null, slot: null, hp: 100, off: 0, bits: 0, soot: 0, spin: 0, st: 0, sus: [0, 0, 0, 0], dents: [], mx: new Float32Array(16), ctl: { th: 0, br: 0, st: 0, hb: 0 }, dyn: false, pv: null, live: false, slip: [null, null, null, null], id: this.nid = (this.nid || 0) + 1 };
    this.tint(c, hue(k, this.r())); c.body = w.createRigidBody((parked ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.kinematicPositionBased()).setTranslation(0, -60, 0).setAngularDamping(.35).setLinearDamping(.02)); const m = M.m * 1000, h = M.half, com = Math.min(.62, M.H * .30) - LOW; c.com = com;
    c.cols = M.box.map(([y0, y1, z0, z1, hw]) => w.createCollider(RAPIER.ColliderDesc.cuboid(hw, (y1 - y0) / 2, (z0 - z1) / 2).setTranslation(0, (y0 + y1) / 2 - LOW, (z0 + z1) / 2).setFriction(.45).setRestitution(.12).setDensity(0).setCollisionGroups(CG), c.body)); c.col = c.cols[0]; for (const q of c.cols) this.info.set(q.handle, { kind: 'car', car: c });
    c.body.setAdditionalMassProperties(m, { x: 0, y: com, z: 0 }, { x: m * (h.z * h.z * 4 + 1.6) / 11, y: m * (h.z * h.z * 4 + 3.4) / 11, z: m * (h.x * h.x * 4 + 1.6) / 9 }, { x: 0, y: 0, z: 0, w: 1 }, false); c.body.setEnabled(false); return c;
  }
  tint(c, hex) { const q = new THREE.Color(hex); c.c = hex; c.rgb = [q.r, q.g, q.b]; }
  mend(c) { c.hp = 100; c.off = 0; c.bits = 0; c.soot = 0; c.dents = []; c.st = 0; c.sus = [0, 0, 0, 0]; c.fire = 0; c.trap = false; c.siren = false; c.boomed = false; c.mad = null; c.getOut = undefined; c.owner = c.parked ? 0 : 1; c.out = false; c.by = null; c.ctl = { th: 0, br: 0, st: 0, hb: 0 }; if (c.owner) c.off |= 128; }
  hide(c) { this.leave(c); c.live = false; c.dyn = false; this.dyn.delete(c); c.wild = 0; c.x = 0; c.y = -60; c.z = 0; c.v = 0; c.body.setBodyType(c.parked ? RAPIER.RigidBodyType.Fixed : RAPIER.RigidBodyType.KinematicPositionBased, false); c.body.setTranslation({ x: 0, y: -60, z: 0 }, false); c.body.setEnabled(false); this.mend(c); }
  leave(c) { if (c.L) { const k = c.L.cars.indexOf(c); if (k >= 0) c.L.cars.splice(k, 1); c.L = null; } c.turn = null; }

  // ---- a place in the traffic
  spawn(c, hx, hz, any) {
    this.hide(c); const far = this.far, L = this.lanes.filter(l => l.ax ? Math.abs(l.at - hz) < far * .8 && hx > l.lo - far * .8 && hx < l.hi + far * .8 : Math.abs(l.at - hx) < far * .8 && hz > l.lo - far * .8 && hz < l.hi + far * .8), big = c.M.L > 7;
    for (let n = 0; n < 6 && L.length; n++) {
      const l = L[(R0() * L.length) | 0]; if (big && l.slim) continue; const me = l.ax ? hx : hz, t = me + (any ? (R0() - .5) * far * 1.7 : (R0() < .5 ? -1 : 1) * far * (.55 + R0() * .35)); if (t < l.lo || t > l.hi || l.cars.some(o => Math.abs(o.t - t) < l.gap * .5 + (o.M.L + c.M.L) / 2) || !any && Math.hypot(l.at - (l.ax ? hz : hx), t - me) < far * .45) continue; { const i = first(l.cx, t); if (i < l.cx.length && l.cx[i] - t < l.ch[i] + 4 || i > 0 && t - l.cx[i - 1] < l.ch[i - 1] + 4) continue; }
      c.L = l; l.cars.push(c); c.t = t; c.s = l.v * (.85 + R0() * .3); c.want = l.v * (.88 + R0() * .3); c.r = l.ax ? l.s * Math.PI / 2 : l.s > 0 ? 0 : Math.PI; c.shift = 0; c.wait = 0; c.live = true; this.place(c); c.y = LOW; return true;
    } return false;
  }
  place(c) { const l = c.L; if (l.ax) { c.x = c.t; c.z = l.at + c.shift; } else { c.x = l.at + c.shift; c.z = c.t; } c.v = l.s * c.s; }
  // ---- what a driver does: keep the distance, stop at the red light, do not block the crossing
  follow(c, dt) {
    const l = c.L, t = c.t, hl = c.M.L / 2; let want = c.want, lead = 1e9, ls = 0; const stop = g => { want = Math.min(want, Math.sqrt(Math.max(0, g) * 9)); };
    for (const o of l.cars) if (o !== c) { const g = (o.t - t) * l.s - hl - o.M.L / 2; if (g > -3 && g < lead) { lead = g; ls = o.s; } } if (lead < 40) want = Math.min(want, Math.max(0, ls * .92 + (lead - 2.4) * .8), Math.sqrt(Math.max(0, lead - 1.6) * 8 + ls * ls));
    if (c.mad) { want = c.mad.v; if ((c.mad.t -= dt) < 0) c.mad = null; } else {
      const N = l.cx.length; if (N) {
        let k = l.s > 0 ? first(l.cx, t + hl) : first(l.cx, t - hl) - 1; const dist = k => (l.cx[k] - l.s * l.ch[k] - t) * l.s - hl; if (k >= 0 && k < N && dist(k) < -1.6) k += l.s;
        if (k >= 0 && k < N) { const g = dist(k), key = l.ck[k], st = this.light(l.ax, key), end = l.s > 0 ? k === N - 1 && l.d1 : k === 0 && l.d0; if (g < 34) { if (st === 2 && g > -1.4 || st === 1 && g > c.s * c.s / 12) stop(g - .3); else if (g > -1 && g < 7) { const b = this.boxes.get(key); if (b && b[1 - l.ax] || lead < l.ch[k] * 2 + c.M.L + 3 && ls < 1.5) stop(g - .3); } }
          if (c.turnAt !== key && g < 16 && g > 2) { c.turnAt = key; c.goR = end || l.outer && c.M.L < 7 && R0() < .16; } if (end && g < 20) c.goR = true; if (c.goR && g < 26) { want = Math.min(want, 4.6 + Math.max(0, g) * .34); if (g < 1.2 && st !== 2 && this.turn(c, k, end)) return; if (end) stop(g - .5); } }
      }
      if (l.main) { const left = l.s > 0 ? l.hi - t : t - l.lo; if (left < 70) { this.swerve(c); stop(left - 5); } } else if (l.thru && R0() < .03) { const o = this.lanes.find(q => q.main && q.s === l.s && Math.abs(q.at - l.at) < 7 && t > q.lo && t < q.hi && (q.s > 0 ? q.hi - t : t - q.lo) > 220); if (o) this.swerve(c); }
    }
    for (const o of this.block) { const a = l.ax ? o.x : o.z, b = l.ax ? o.z : o.x; if (Math.abs(b - l.at - c.shift) > o.r + c.M.W / 2 + .25) continue; const g = (a - t) * l.s - hl - o.r; if (g > -1 && g < 34) { stop(g - 1.2); if (g < 14) c.wait += dt; } }
    if (c.wait > 2.2 && c.s < .5) { c.wait = -4 - R0() * 5; this.say(c, 'horn'); if (c.stuck = (c.stuck || 0) + 1, c.stuck > 1) this.swerve(c); } else if (c.s > 3) { c.stuck = 0; if (c.wait > 0) c.wait = 0; }
    const s0 = c.s, down = c.mad ? 14 : 9; c.s = Math.max(0, s0 + clamp(want - s0, -down * dt, (c.M.a * .42) * dt)); c.brake = want < s0 - .4 || c.s < .15;
  }
  swerve(c) { const l = c.L, o = this.lanes.find(q => q !== l && q.ax === l.ax && q.s === l.s && Math.abs(q.at - l.at) < 7 && c.t > q.lo && c.t < q.hi && !q.cars.some(e => Math.abs(e.t - c.t) < 9)); if (!o) return; c.shift += l.at - o.at; l.cars.splice(l.cars.indexOf(c), 1); o.cars.push(c); c.L = o; }
  turn(c, k, must) {                                                  // to the right at a crossing; where the road ends, to the left if need be
    const l = c.L, at = l.cx[k], side = s => this.lanes.filter(q => q.ax !== l.ax && !q.main && q.s === s && Math.abs(q.at - at) < 9 && l.at + s * 9 > q.lo && l.at + s * 9 < q.hi).sort((a, b) => Math.abs(b.at - at) - Math.abs(a.at - at))[0], right = l.ax ? l.s : -l.s, o = side(right) || must && side(-right); c.goR = !!must; if (!o) return false;
    const a = V(c.x, 0, c.z), q = l.ax ? V(o.at, 0, c.z) : V(c.x, 0, o.at), e = q.clone(); e[o.ax ? 'x' : 'z'] += o.s * 7.5; const et = o.ax ? e.x : e.z; if (et < o.lo || et > o.hi || o.cars.some(u => Math.abs(u.t - et) < 8 + (u.M.L + c.M.L) / 2)) return false; c.goR = false; if (o.ax) e.z = o.at; else e.x = o.at;
    c.L.cars.splice(c.L.cars.indexOf(c), 1); c.L = o; o.cars.push(c); c.t = et; c.shift = 0; c.turn = { a, q, e, u: 0, len: a.distanceTo(q) * .55 + q.distanceTo(e) * .55 + a.distanceTo(e) * .45 }; c.blink = 15; return true;
  }
  // ---- out of the traffic, into the hands of physics
  wake(c, vel, spin) {
    const b = c.body; if (!c.dyn) { const a = c.r, v = c.parked || !c.L ? 0 : c.s; const was = c.turn; this.leave(c); void was; c.live = true; c.dyn = true; this.dyn.add(c); b.setEnabled(true); b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.setTranslation({ x: c.x, y: c.y, z: c.z }, true); b.setRotation(yq(a), true); b.setLinvel({ x: Math.sin(a) * v, y: 0, z: Math.cos(a) * v }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.enableCcd(true); c.ctl = { th: 0, br: c.parked ? 0 : 1, st: (R0() - .5) * .5, hb: c.parked ? 1 : 0 }; c.pv = null; c.born = this.time; }
    c.wild = Math.max(c.wild, 14); if (vel) b.setLinvel(vel, true); if (spin) b.setAngvel({ x: (R0() - .5) * spin, y: (R0() - .5) * spin, z: (R0() - .5) * spin }, true); c.pv = null;
  }
  throwCar(c, vel, spin = 2) { this.wake(c, vel, spin); c.by = 'hero'; c.byT = this.time; }
  take(c) { this.wake(c); c.driven = true; c.wild = 0; c.owner = 0; c.off &= ~128; c.trap = false; c.body.setAngvel({ x: 0, y: 0, z: 0 }, true); return c; }
  free(c) { c.driven = false; c.wild = 20; c.ctl = { th: 0, br: 0, st: 0, hb: 1 }; }
  say(c, k) { this.W?.near?.(k, c); }

  // ---- springs, tyres, engine: forces for one tick
  sim(c, dt) {
    const b = c.body, M = c.M, t = b.translation(), q = b.rotation(), l = b.linvel(), w = b.angvel(), m = M.m * 1000, K = c.ctl; Q0.set(q.x, q.y, q.z, q.w); X.set(1, 0, 0).applyQuaternion(Q0); U.set(0, 1, 0).applyQuaternion(Q0); F.set(0, 0, 1).applyQuaternion(Q0); c.x = t.x; c.y = t.y; c.z = t.z; const spd = Math.hypot(l.x, l.y, l.z);
    if (c.pv) { const dx = l.x - c.pv.x, dy = l.y - c.pv.y + 14 * dt, dz = l.z - c.pv.z, s = Math.hypot(dx, dy, dz); if (s > 1.1) this.crash(c, V(dx, dy, dz), s); }
    let sl = 0; const v = l.x * F.x + l.y * F.y + l.z * F.z, cx = t.x + U.x * c.com, cy = t.y + U.y * c.com, cz = t.z + U.z * c.com, g4 = m * 3.5, kS = g4 / .10, cS = .95 * Math.sqrt(kS * m / 4), I = V(), A = V(); let on = 0; const lim = .60 / (1 + (Math.abs(v) / 15) ** 1.35), stT = K.st * lim; c.st += (stT - c.st) * (1 - Math.exp(-(c.driven ? 9 : 4) * dt)); c.v0 = v; const dead = c.hp <= 0 || !c.driven && !c.owner;
    for (let i = 0; i < 4; i++) {
      if (c.off & 8 << i) { c.sus[i] = 0; continue; } const lx = (i & 1 ? -1 : 1) * M.track, lz = M.axles[i >> 1], y0 = M.R + .34 - LOW; Pw.set(t.x + X.x * lx + U.x * y0 + F.x * lz, t.y + X.y * lx + U.y * y0 + F.y * lz, t.z + X.z * lx + U.z * y0 + F.z * lz);
      const len = .34 + M.R + .13, hit = this.world.castRayAndGetNormal(new RAPIER.Ray(Pw, { x: -U.x, y: -U.y, z: -U.z }), len, true, undefined, SOLID, undefined, b); if (!hit) { c.sus[i] = Math.max(-.13, c.sus[i] - dt * 1.2); c.slip[i] = null; continue; }
      const toi = hit.timeOfImpact, x = clamp(.34 + M.R - toi, -.13, .16); c.sus[i] = x; H.copy(Pw).addScaledVector(U, -toi); const rx = H.x - cx, ry = H.y - cy, rz = H.z - cz; vp.set(l.x + w.y * rz - w.z * ry, l.y + w.z * rx - w.x * rz, l.z + w.x * ry - w.y * rx); const n = hit.normal, vu = vp.dot(U), N = Math.max(0, g4 + kS * x + (x > .12 ? kS * 6 * (x - .12) : 0) - cS * vu); if (U.y < .25) continue; on++;
      const st = i < 2 ? c.st : 0; fw.copy(F).multiplyScalar(Math.cos(st)).addScaledVector(X, -Math.sin(st)); const fn = fw.x * n.x + fw.y * n.y + fw.z * n.z; fw.x -= n.x * fn; fw.y -= n.y * fn; fw.z -= n.z * fn; fw.normalize(); lat.set(n.y * fw.z - n.z * fw.y, n.z * fw.x - n.x * fw.z, n.x * fw.y - n.y * fw.x); const vl = vp.dot(fw), vs = vp.dot(lat);
      let fx = -vl * m * .02, mu = c.driven ? 1.35 : .95; const rear = i > 1; if (!dead && K.th) { const top = K.th < 0 ? 11 : M.top * (K.boost ? 1.12 : 1); fx += K.th * m * M.a * (K.boost ? 1.3 : 1) * (c.hp < 30 ? .6 : 1) * .25 * Math.max(0, 1 - Math.sign(K.th) * vl / top) * 1.15; } if (K.br) fx += -Math.sign(vl) * Math.min(K.br * m * 2.9, Math.abs(vl) * m * .25 / dt * .5); if (K.hb && rear) { fx += -Math.sign(vl) * Math.min(m * 1.5, Math.abs(vl) * m * .25 / dt * .5); mu *= .62; } let fy = -vs * m * .25 / dt * .42;
      const cap = mu * N, f = Math.hypot(fx, fy); const slide = f > cap; if (slide) { const k = cap / f; fx *= k; fy *= k; } if (slide && spd > 4 && (K.hb || K.br || Math.abs(vs) > 2.4)) { const p = c.slip[i]; if (p && p.distanceToSquared(H) > .09) { if (p.distanceToSquared(H) < 9) this.skids.add(p, H, .2, Math.min(.62, .22 + Math.abs(vs) * .05)); p.copy(H); } else if (!p) c.slip[i] = H.clone(); c.smokeT = (c.smokeT || 0) + dt; sl = Math.max(sl, clamp(Math.max(Math.abs(vs) * .13, K.br || K.hb ? .55 : 0), 0, 1)); } else c.slip[i] = null;
      J.copy(fw).multiplyScalar(fx * dt).addScaledVector(lat, fy * dt); I.add(J); const lift = M.H * .16; A.add(P0.set(rx + U.x * lift, ry + U.y * lift, rz + U.z * lift).cross(J)); J.set(U.x * N * dt, U.y * N * dt, U.z * N * dt); I.add(J); A.add(P0.set(rx, ry, rz).cross(J));
    }
    b.applyImpulse(I, true); b.applyTorqueImpulse(A, true); c.on = on; c.slide = sl; c.spin += v / M.R * dt * (K.hb && Math.abs(v) > 2 ? .15 : 1);
    if (c.driven) { const a = b.angvel(); if (on > 1) { const want = -v * Math.tan(c.st) / M.wb * (K.hb ? 1.6 : 1), dw = (want - a.y) * (K.hb ? .05 : .13); b.setAngvel({ x: a.x, y: a.y + dw, z: a.z }, true); } else if (U.y < .5 || !on) { const e = P0.copy(U).cross(YA); b.setAngvel({ x: a.x + e.x * 4.5 * dt - a.x * dt, y: a.y - K.st * 1.6 * dt, z: a.z + e.z * 4.5 * dt - a.z * dt }, true); if (U.y < .35 && spd < 2.5 && (c.flipT = (c.flipT || 0) + dt) > 1.1) { c.flipT = 0; b.setTranslation({ x: t.x, y: t.y + 1.1, z: t.z }, true); b.setRotation(yq(Math.atan2(F.x, F.z)), true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); } } }
    c.r = Math.atan2(F.x, F.z); c.up = U.y; const l2 = b.linvel(); c.pv = { x: l2.x, y: l2.y, z: l2.z }; c.brake = K.br > 0 || K.hb > 0; c.v = v; c.spd = spd;
  }
  // ---- metal meets something hard
  crash(c, dv, s) {
    const b = c.body, t = b.translation(), q = b.rotation(); Q0.set(q.x, q.y, q.z, q.w); Q1.copy(Q0).invert(); let n = 0, mate = null; const P = V(); for (const col of c.cols) this.world.contactPairsWith(col, o => { const k = this.info.get(o.handle); this.world.contactPair(col, o, m => { for (let i = 0; i < m.numSolverContacts(); i++) { const p = m.solverContactPoint(i); if (p) { P.add(p); n++; } } }); if (k?.car) mate = k.car; });
    const d = V().copy(dv).applyQuaternion(Q1), h = c.M.half, L = n ? P.divideScalar(n).sub(V(t.x, t.y, t.z)).applyQuaternion(Q1) : V(); L.y += LOW; if (Math.abs(d.y) > Math.hypot(d.x, d.z) * 1.6 && s < 7) return; const e = [Math.abs(d.x) / h.x, Math.abs(d.y) / h.y * .6, Math.abs(d.z) / h.z * 1.5], a = e[2] >= e[0] && e[2] >= e[1] ? 'z' : e[0] >= e[1] ? 'x' : 'y'; const side = -Math.sign(d[a]) || 1;
    if (!n) L.set((R0() - .5) * h.x, h.y * .9, (R0() - .5) * h.z); if (a === 'y') L.y = side > 0 ? h.y * 2 : .3; else L[a] = side * h[a]; L.x = clamp(L.x, -h.x, h.x); L.z = clamp(L.z, -h.z, h.z); L.y = clamp(L.y, .3, h.y * 2); this.hurt(c, L, a, side, s, mate);
  }
  hurt(c, L, a, side, s, mate) {
    if (c.lastHit > this.time - .12 && c.lastS >= s) return; c.lastHit = this.time; c.lastS = s; const k = c.M.L > 7 ? .55 : 1, deep = clamp((s - .6) * .030 * k, 0, .52); if (deep > .02) { const o = c.dents.find(o => Math.hypot(o.x - L.x, o.y - L.y, o.z - L.z) < .55 + o.w); if (o) { o.w = Math.min(.62, o.w + deep * .5); } else { if (c.dents.length > 3) { let m = 0; c.dents.forEach((q, i) => { if (q.w < c.dents[m].w) m = i; }); if (c.dents[m].w < deep) c.dents.splice(m, 1); } if (c.dents.length < 4) c.dents.push(new THREE.Vector4(L.x, L.y, L.z, deep)); } }
    c.hp -= Math.max(0, s - 2) * (c.driven ? 2.1 : 3) * k; const front = a === 'z' && side > 0, rear = a === 'z' && side < 0, bit = n => { c.bits |= 1 << n; }, p = this.world3(c, L), W = this.W;
    if (s > 3.4) { if (front) { if (L.x > -.3) bit(8); if (L.x < .3) bit(9); } if (rear) { if (L.x > -.3) bit(10); if (L.x < .3) bit(11); } const z = front ? 0 : rear ? 1 : L.x > 0 ? 2 : 3; if (a === 'y') { if (s > 4) for (const q of [0, 1, 2, 3]) bit(R0() < .5 ? q : q + 4); } else if (s > (z > 1 ? 4.5 : 7)) bit(z + (s > (z > 1 ? 6.5 : 13) ? 4 : 0)); if (s > 9) bit(0); W?.shards?.(p, Math.min(26, s * 2 | 0)); }
    if (s > 6.5 && front && R0() < s * .05) this.shed(c, 1, p); if (s > 6.5 && rear && R0() < s * .05) this.shed(c, 2, p); if (s > 9.5 && front && R0() < s * .045) this.shed(c, 0, p); if (s > 12 && a !== 'y' && R0() < .5) { const i = (L.z > 0 ? 0 : 2) + (L.x > 0 ? 0 : 1); this.shed(c, 3 + i, p); }
    if (c.hp < (c.driven ? 12 : 26) && !c.fire && s > 6 && (c.driven || R0() < .5)) c.fire = .01; if (s > 2.4) W?.crash?.(c, p, s, mate); if (!c.driven && c.owner && s > 3) c.shock = this.time;
  }
  world3(c, L) { const t = c.body.translation(), q = c.body.rotation(); return V(L.x, L.y - LOW, L.z).applyQuaternion(Q1.set(q.x, q.y, q.z, q.w)).add(t); }
  shed(c, n, from) {                                                  // hood, bumpers, wheels leave the car and fly
    if (c.off & 1 << n || n < 3 && !c.M.near.parts[n + 1]) return; const part = n < 3 ? n + 1 : n + 1, g0 = c.M.near, r = g0.parts[part]; if (!r) return; c.off |= 1 << n; const C = V(), box = new THREE.Box3(), P = g0.attributes.position, I = g0.index; for (let i = 0; i < r[1]; i += 7) box.expandByPoint(P0.fromBufferAttribute(P, I.getX(r[0] + i))); box.getCenter(C); const h = box.getSize(V()).multiplyScalar(.5);
    if (this.bits.length > 15) this.drop(this.bits.shift()); const p = this.world3(c, C), q = c.body.rotation(), l = c.body.linvel(), body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + .05, p.z).setRotation(q).setLinvel(l.x * .8 + (R0() - .5) * 4, 2.5 + R0() * 3.5, l.z * .8 + (R0() - .5) * 4).setAngvel({ x: (R0() - .5) * 8, y: (R0() - .5) * 8, z: (R0() - .5) * 8 }).setAngularDamping(.4));
    this.world.createCollider((n > 2 ? RAPIER.ColliderDesc.roundCylinder(Math.max(.05, h.x - .03), h.y - .03, .03).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : RAPIER.ColliderDesc.cuboid(h.x, Math.max(.04, h.y * .6), h.z)).setDensity(n > 2 ? 60 : 30).setFriction(.7).setRestitution(n > 2 ? .45 : .2).setCollisionGroups(groups(8, G.WORLD | G.CAR)), body);
    const key = c.k + part, pool = this.scrap ||= {}, m = (pool[key] ||= []).find(o => !o.visible) || this.piece(c, part, r, pool[key]); m.visible = true; m.geometry.attributes.iPaint.array.set([...c.rgb, c.soot]); m.geometry.attributes.iPaint.needsUpdate = true; for (let k = 0; k < 4; k++) { const d = n < 3 && c.dents[k], a = m.geometry.attributes['iD' + k]; a.array.set(d ? [d.x, d.y, d.z, d.w] : [0, 0, 0, 0]); a.needsUpdate = true; } this.bits.push({ body, m, C, t: 0 }); void from;
  }
  piece(c, part, r, list) { const g0 = c.M.near, g = new THREE.InstancedBufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); g.setDrawRange(r[0], r[1]); g.boundingSphere = g0.boundingSphere; for (const k of KEYS) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); const m = new THREE.InstancedMesh(g, this.pools[c.k].near.mesh.material, 1); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m); list.push(m); return m; }
  drop(o) { o.m.visible = false; this.world.removeRigidBody(o.body); }
  // ---- fire goes on for a while and ends with a bang
  burn(c, dt) {
    const W = this.W; if (!W?.fx) return; const p = this.world3(c, V(0, c.M.H * .55, c.M.L * .36)); c.pt = (c.pt || 0) - dt; const near = this.hero && p.distanceTo(this.hero) < 130;
    if (c.smokeT > .07 && near) { c.smokeT = 0; W.fx.puff(this.world3(c, V((R0() - .5) * c.M.W, .15, -c.M.L * .36)), 1, { color: '#cfcfcf', s: [.4, 1.9], v: .8, up: .7, a: .22, life: [.5, 1.1] }); }
    if (c.pt < 0 && near && (c.hp < 52 || c.fire)) { c.pt = c.fire ? .06 : c.hp < 25 ? .12 : .26; W.fx.puff(p, 1, { color: c.fire || c.hp < 25 ? '#1d1c1b' : '#b9bcbd', s: [.35, c.fire ? 3.4 : 2], v: .6, up: 2.4, a: c.fire ? .62 : .32, life: [1, 2.1], spread: .35 }); if (c.fire) W.fx.spark(p.clone().add(V((R0() - .5) * .8, .1, (R0() - .5) * .6)), 2, { color: R0() < .5 ? '#ff8a2e' : '#ffc04a', v: 1.1, s: .42, life: [.25, .6], g: -5 }); }
    if (c.fire) { c.fire += dt; c.soot = Math.min(.55, c.fire * .028); if (c.fire > (c.driven ? 7 : 17)) this.boom(c); }
  }
  boom(c) {
    if (c.boomed) return; c.boomed = true; c.fire = 0; c.soot = 1; c.hp = -1; c.bits |= 0xff0; const p = V(c.x, c.y, c.z), W = this.W; for (const n of [0, 1, 2]) this.shed(c, n, p); if (R0() < .6) this.shed(c, 3 + (R0() * 4 | 0), p); this.wake(c); const l = c.body.linvel(); c.body.setLinvel({ x: l.x, y: 6.5, z: l.z }, true); c.body.setAngvel({ x: (R0() - .5) * 3, y: (R0() - .5) * 2, z: (R0() - .5) * 3 }, true); c.pv = null; c.off &= ~128;
    for (const o of this.cars) if (o !== c && o.live && Math.abs(o.x - c.x) < 11 && Math.abs(o.z - c.z) < 11 && Math.abs(o.y - c.y) < 5) { const d = V(o.x - c.x, 0, o.z - c.z), k = d.length(); if (k > 11) continue; this.wake(o); d.divideScalar(k || 1).multiplyScalar((11 - k) * .8 / Math.sqrt(o.M.m)); const v = o.body.linvel(); o.body.setLinvel({ x: v.x + d.x, y: v.y + (11 - k) * .28, z: v.z + d.z }, true); o.pv = null; o.hp -= (11 - k) * 5; o.bits |= 0xf; } W?.boom?.(c, p);
  }

  // ---- one physics tick
  step(dt, h) {
    this.time += dt; this.tick++; T.uT.value = this.time % 1000; this.hero = h; const tk = this.tick, far = this.far; this.block.length = 0; for (const c of this.dyn) if (c.y < 3 && (c.spd || 0) < 6) this.block.push({ x: c.x, z: c.z, r: Math.abs(Math.sin(c.r)) > .7 === true ? 1.6 : 1.6, c }); if (this.walkers) for (const p of this.walkers()) this.block.push(p);
    if (tk % 3 === 0) { this.boxes.clear(); for (const c of this.cars) if (c.live && !c.parked && !c.dyn && c.L?.cx.length) { const l = c.L, X = l.cx; let k = first(X, c.t); if (k > 0 && (k === X.length || c.t - X[k - 1] < X[k] - c.t)) k--; if (Math.abs(c.t - X[k]) < l.ch[k] - 3 + c.M.L / 2) { let b = this.boxes.get(l.ck[k]); if (!b) this.boxes.set(l.ck[k], b = [0, 0]); b[l.ax]++; } } for (const o of this.block) if (o.c) { const k = this.crossAt(o.x, o.z); if (k) this.boxes.set(k, [1, 1]); } }
    this.park(h.x, h.z);
    this.cars.forEach((c, i) => {
      if (c.dyn) return; if (c.parked) return; if (!c.L) { if ((i + tk) % 40 === 0) this.spawn(c, h.x, h.z); return; } const l = c.L, d = Math.abs(c.x - h.x) + Math.abs(c.z - h.z);
      if ((i + tk) % 3 === 0) this.follow(c, dt * 3); if (c.t < l.lo - 3 || c.t > l.hi + 3 || (i + tk) % 20 === 0 && Math.max(Math.abs(c.x - h.x), Math.abs(c.z - h.z)) > far) { this.spawn(c, h.x, h.z); return; }
      if (!c.L) return; const x0 = c.x, z0 = c.z; if (c.turn) { const q = c.turn; q.u += Math.min(c.s, 6.5) * dt / q.len; if (q.u >= 1) { c.turn = null; c.blink = 0; c.r = l.ax ? l.s * Math.PI / 2 : l.s > 0 ? 0 : Math.PI; this.place(c); } else { const u = q.u, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), e = u * u; c.x = q.a.x * a + q.q.x * b + q.e.x * e; c.z = q.a.z * a + q.q.z * b + q.e.z * e; c.r = Math.atan2(c.x - x0, c.z - z0); } }
      else { c.t += l.s * c.s * dt; if (c.shift) { const k = Math.sign(c.shift) * Math.min(Math.abs(c.shift), c.s * .28 * dt); c.shift -= k; c.r = (l.ax ? l.s * Math.PI / 2 : l.s > 0 ? 0 : Math.PI) + (l.ax ? 1 : -1) * l.s * Math.sign(c.shift) * Math.min(.2, Math.abs(c.shift) * .3) * (c.s > .5 ? 1 : 0); } this.place(c); }
      c.spin += c.s / c.M.R * dt; c.vx = (c.x - x0) / dt; c.vz = (c.z - z0) / dt; const b = c.body; if (d < 150) { if (!c.near) { c.near = true; b.setEnabled(true); b.setTranslation({ x: c.x, y: LOW, z: c.z }, false); b.setRotation(yq(c.r), false); } b.setNextKinematicTranslation({ x: c.x, y: LOW, z: c.z }); b.setNextKinematicRotation(yq(c.r)); } else if (c.near) { c.near = false; b.setEnabled(false); }
    });
    // whatever moves by itself hits the others before they notice: they wake up first
    for (const c of this.dyn) { this.sim(c, dt); if (c.fire || c.hp < 52 || c.smokeT > .07) this.burn(c, dt); }
    for (const c of this.dyn) { if ((c.spd || 0) < 1.6) continue; const reach = c.M.L / 2 + 7; for (const o of this.cars) if (!o.dyn && o.live && Math.abs(o.x - c.x) < reach + o.M.L / 2 && Math.abs(o.z - c.z) < reach + o.M.L / 2 && Math.abs(o.y - c.y) < 2.4 && this.touch(c, o, .16 + (c.spd || 0) * .035)) { this.wake(o); o.by = c.driven ? 'hero' : c.by; o.byT = this.time; } }
    if (this.mad) { const { a, b } = this.mad; if (!a.L || !b.L || a.dyn || b.dyn || (this.mad.t -= dt) < 0) { a.mad = b.mad = null; this.mad = null; } else if (this.touch(a, b, .3)) { this.wake(a); this.wake(b); for (const c of [a, b]) { c.ctl.br = .15; c.by = null; } this.mad = null; } }
    for (const c of this.dyn) { if (c.driven) continue; c.wild -= dt; const d = Math.hypot(c.x - h.x, c.z - h.z); if (c.y < -8 || c.wild <= 0 && d > 70 || c.wild < -70 && d > 34 || d > far) { if (c.parked) this.hide(c); else this.spawn(c, h.x, h.z); } else if (!c.parked && c.owner && c.hp > 62 && c.wild < 8 && c.up > .9 && (c.spd || 0) < .4 && tk % 30 === 0 && d > 14) this.rejoin(c); }
    for (const o of this.bits) if ((o.t += dt) > 26) o.dead = true; if (tk % 60 === 0) { this.bits.filter(o => o.dead).forEach(o => this.drop(o)); this.bits = this.bits.filter(o => !o.dead); }
    if ((this.calmT -= dt) < 0) { this.calmT = 1.2; if (this.W?.drama?.() && this.setup(h)) this.calmT = 55 + R0() * 70; }
  }
  /** How far is a point from the side of a car? */
  gap(c, p) { const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.r), k = Math.cos(c.r), dy = p.y - c.y; return Math.hypot(Math.max(0, Math.abs(dx * k - dz * s) - c.M.W / 2), Math.max(0, Math.abs(dx * s + dz * k) - c.M.L / 2), Math.max(0, Math.abs(dy - c.M.H / 2 + LOW) - c.M.H / 2 - .5)); }
  /** A blow from outside at a point. */
  poke(c, p, d, s) { const t = c.body.translation(), q = c.body.rotation(), h = c.M.half; Q1.set(q.x, q.y, q.z, q.w).invert(); const L = p.clone().sub(V(t.x, t.y, t.z)).applyQuaternion(Q1), n = d.clone().applyQuaternion(Q1); L.y += LOW; const a = Math.abs(n.x) / h.x > Math.abs(n.z) / h.z ? 'x' : 'z', side = -Math.sign(n[a]) || 1; L[a] = side * h[a]; L.x = clamp(L.x, -h.x, h.x); L.z = clamp(L.z, -h.z, h.z); L.y = clamp(L.y, .35, h.y * 1.7); this.hurt(c, L, a, side, s); }
  /** Do two cars overlap, seen from above, with some air around them? */
  touch(a, b, air) { const ca = Math.cos(a.r), sa = Math.sin(a.r), cb = Math.cos(b.r), sb = Math.sin(b.r), dx = b.x - a.x, dz = b.z - a.z, wa = a.M.W / 2 + air, la = a.M.L / 2 + air, wb = b.M.W / 2, lb = b.M.L / 2, k = Math.abs(ca * cb + sa * sb), j = Math.abs(ca * sb - sa * cb); return Math.abs(dx * ca - dz * sa) < wa + wb * k + lb * j && Math.abs(dx * sa + dz * ca) < la + lb * k + wb * j && Math.abs(dx * cb - dz * sb) < wb + wa * k + la * j && Math.abs(dx * sb + dz * cb) < lb + la * k + wa * j; }
  rejoin(c) { const l = this.lanes.find(l => Math.abs((l.ax ? c.z : c.x) - l.at) < 1.3 && Math.cos(c.r - (l.ax ? l.s * Math.PI / 2 : l.s > 0 ? 0 : Math.PI)) > .93 && (l.ax ? c.x : c.z) > l.lo && (l.ax ? c.x : c.z) < l.hi); if (!l || l.cars.some(o => Math.abs(o.t - (l.ax ? c.x : c.z)) < (o.M.L + c.M.L) / 2 + 1)) return; this.dyn.delete(c); c.dyn = false; c.wild = 0; c.L = l; l.cars.push(c); c.t = l.ax ? c.x : c.z; c.shift = (l.ax ? c.z : c.x) - l.at; c.s = 0; c.y = LOW; c.near = true; c.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); }
  setup(h) {                                                          // somebody runs a red light
    if (this.dyn.size > 7) return false; const near = this.cars.filter(c => c.L?.cx.length && !c.turn && c.s > 3 && Math.abs(c.x - h.x) < 170 && Math.abs(c.z - h.z) < 170), A = near.filter(c => !c.L.ax && c.M.L < 7), B = near.filter(c => c.L.ax); for (const a of A) for (const b of B) { const x = a.L.at, z = b.L.at, d = Math.hypot(x - h.x, z - h.z); if (d < 34 || d > 150) continue; const la = (z - a.z) * a.L.s, lb = (x - b.x) * b.L.s; if (la < 12 || lb < 9 || la > 60 || lb > 50) continue; const clear = (c, l) => !c.L.cars.some(o => o !== c && (o.t - c.t) * c.L.s > 0 && (o.t - c.t) * c.L.s < l + 6); if (!clear(a, la) || !clear(b, lb)) continue; const t = clamp(Math.max(la / 21, lb / 15), .8, 5); a.mad = { v: la / t, t: t + 2 }; b.mad = { v: lb / t, t: t + 2 }; this.mad = { a, b, t: t + 2 }; this.say(a, 'horn'); return true; } return false;
  }
  park(hx, hz) {
    const k = Math.round(hx / 40) + ',' + Math.round(hz / 40); if (k === this.cell) return; this.cell = k; const want = this.parking(hx, hz).sort((a, b) => Math.hypot(a[0] - hx, a[1] - hz) - Math.hypot(b[0] - hx, b[1] - hz)); want.length = Math.min(want.length, this.NP); want.reverse(); const pool = this.cars.filter(c => c.parked && !c.dyn), have = new Set(this.cars.filter(c => c.parked).map(c => c.slot)), need = want.filter(w => !have.has(w[3])), ok = new Set(want.map(w => w[3]));
    for (const c of pool) if (!ok.has(c.slot)) { const w = need.pop(); if (!w) { if (c.live) this.hide(c); c.slot = null; continue; } if (c.dents.length || c.hp < 100) this.mend(c); c.slot = w[3]; c.live = true; c.x = w[0]; c.y = LOW; c.z = w[1]; c.r = w[2]; c.s = c.v = 0; c.off &= ~128; c.body.setEnabled(true); c.body.setTranslation({ x: c.x, y: LOW, z: c.z }, false); c.body.setRotation(yq(c.r), false); }
  }

  // ---- every frame: who is drawn how
  draw(cam, back) {
    const P = this.pools, lit = T.uLit.value, [n0, n1] = this.lod, zoom = cam.projectionMatrix.elements[5] / 1.6, cp = cam.position; for (const k in P) { const p = P[k]; p.near.n = p.mid.n = p.far.n = 0; } this.frustum.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const S = new THREE.Sphere(V(), 4), late = []; let beams = 0, dark = 0;
    const show = c => {
      let x = c.x, y = c.y, z = c.z; if (c.obj) { const e = c.obj.matrixWorld; c.obj.updateMatrixWorld(); M4.copy(e); x = e.elements[12]; y = e.elements[13]; z = e.elements[14]; } else if (c.dyn) { const t = c.body.translation(), q = c.body.rotation(), l = c.body.linvel(); x = t.x - l.x * back; y = t.y - l.y * back; z = t.z - l.z * back; M4.compose(P0.set(x, y, z), Q0.set(q.x, q.y, q.z, q.w), ONE); } else { if (!c.parked) { x -= (c.vx || 0) * back; z -= (c.vz || 0) * back; } const dip = c.parked ? 0 : c.dip = (c.dip || 0) + ((c.brake && c.s > .6 ? .016 : 0) - (c.dip || 0)) * .12; M4.compose(P0.set(x, y, z), Q0.setFromAxisAngle(YA, c.r), ONE); if (dip > .001) M4.multiply(MX.makeRotationX(dip)); }
      const d = Math.hypot(x - cp.x, y - cp.y, z - cp.z) / zoom; S.center.set(x, y, z); S.radius = c.M.L > 7 ? 7.5 : 3.6; const seen = this.frustum.intersectsSphere(S); if (!seen && d > 60) return; M4.toArray(c.mx); if (!c.obj) c.bits = (c.bits & 0xfff) | (lit > .3 && (c.L || c.driven || c.dyn && c.hp > 0 && !c.parked) ? 1 << 12 : 0) | (c.brake && !c.parked || c.driven && c.brake ? 1 << 13 : 0) | (c.blink ? 1 << c.blink : 0) | (c.dyn && !c.driven && c.owner && c.hp > 0 ? 3 << 14 : 0) | (c.siren ? 1 << 16 : 0);
      const p = P[c.k]; if (!seen) { late.push(c); return; } if (d < n0 && p.near.push(c)) late.push(c); else if (d < n1) p.mid.push(c); else p.far.push(c);
      if (this.riders && d < n1 * .8 && (c.off & 128 || c.driven || c.obj) && c.soot < .9) { const m = c.M, y = m.seat[2] + (m.L > 7 ? .55 : .385), k = Math.min(.98, (m.H - .1 - y) / .84); MX.makeScale(k, k, k).setPosition(m.seat[0], y - LOW, m.seat[1] - .05); this.riders[c.driven || c.obj ? 5 : c.k === 'police' ? 4 : c.id % 4].push(MX.premultiply(M4), c.top ||= new THREE.Color(TOPS[c.id % TOPS.length]).toArray()); }
      if (d < 170 && dark < 260 && (!c.dyn || c.up > .8 && c.on > 1)) { MX.makeScale(c.M.W, 1, c.M.L).setPosition(0, .045 - LOW, 0); this.shade.setMatrixAt(dark++, MX.premultiply(M4)); }
      if (lit > .3 && c.bits & 1 << 12 && d < 110 && (c.bits & 0x300) !== 0x300 && beams < 70 && (c.up === undefined || c.up > .9 || !c.dyn)) this.beam.setMatrixAt(beams++, M4);
    };
    for (const c of this.cars) if (c.live) show(c); for (const c of this.ghosts) if (c.obj.parent && c.obj.visible) show(c);
    for (const k in P) { const p = P[k]; p.mid.n0 = p.mid.n; } for (const c of late) P[c.k].mid.push(c); for (const k in P) { const p = P[k]; p.near.done(); p.glass.mesh.count = p.near.n; p.mid.all = p.mid.n; p.mid.done(); p.mid.mesh.count = p.mid.n0; p.mid.mesh.visible = p.mid.all > 0; p.far.done(); }
    if (this.riders) for (const q of this.riders) q.done(); this.shade.count = dark; this.shade.visible = dark > 0; if (dark) this.shade.instanceMatrix.needsUpdate = true; this.beam.count = beams; this.beam.visible = beams > 0; if (beams) { this.beam.instanceMatrix.needsUpdate = true; this.beam.material.opacity = clamp((lit - .25) * .75, 0, .6); }
    for (const o of this.bits) { const t = o.body.translation(), q = o.body.rotation(); M4.compose(P0.set(t.x, t.y, t.z), Q0.set(q.x, q.y, q.z, q.w), ONE); MX.makeTranslation(-o.C.x, LOW - o.C.y, -o.C.z); M4.multiply(MX); o.m.setMatrixAt(0, M4); o.m.instanceMatrix.needsUpdate = true; }
  }
  /** A car that somebody else drives: an object to move around, drawn with all the others. */
  ghost(color, k = 'sedan') { const o = new THREE.Object3D(), c = { k: MODELS[k] ? k : 'sedan', obj: o, off: 128, bits: 0, soot: 0, spin: 0, st: 0, sus: [0, 0, 0, 0], dents: [], mx: new Float32Array(16) }; c.M = MODELS[c.k]; this.tint(c, color); o.car = c; this.ghosts.add(c); return o; }
}

