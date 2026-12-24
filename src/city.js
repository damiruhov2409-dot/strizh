// The whole island: districts, landmarks, elevated metro, prison, bridge, traffic and loose props.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { arena } from './arenas.js';
import { buildShore, EX0 } from './shore.js';
import { Traffic, T as CT } from './cars.js';
import { buildLand, crossAt, ZN, E1, EZ2, W0, W1, WZ2, NAMES, BRIDGES } from './land.js';
import { bridges } from './sites.js';
import { Skin, skinMat } from './homes.js';
import { shopMaterial, clothMaterial, bladeMaterial, poolMaterial, shopRow, lampLight, nearLamps, LAMP, GLOW } from './street.js';

export const G = { WORLD: 1, HERO: 2, RAG: 4, PROP: 8, NPC: 16, CAR: 32 };
export const groups = (m, f) => ((m << 16) | f) >>> 0;
import { BW, BD, SX, SZ, NX, NZ, WALK, rng, hash } from './grid.js';
export { BW, BD, SX, SZ, NX, NZ, WALK, rng, hash };

// ---------------------------------------------------------------- textures
function canvas(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const STYLES = [
  { wall: '#a87c66', trim: '#d6c3a8', glass: '#33434e', w: .46, h: .58, brick: 1 },
  { wall: '#cdbf9f', trim: '#e9dfc8', glass: '#3a4a55', w: .44, h: .62 },
  { wall: '#979da1', trim: '#b9bfc2', glass: '#2f4352', w: .62, h: .56 },
  { wall: '#4f6f80', trim: '#88a5b2', glass: '#5b8296', w: .90, h: .84 },
  { wall: '#6a6266', trim: '#978c8c', glass: '#2b3a46', w: .52, h: .66, brick: 1 },
  { wall: '#dcd8cc', trim: '#f2eee3', glass: '#3c5563', w: .74, h: .50 },
  { wall: '#8a4f3d', trim: '#e0cfae', glass: '#2d3a42', w: .40, h: .60, brick: 1 },
  { wall: '#28424c', trim: '#3f6470', glass: '#4fa3a5', w: .94, h: .90 },
];
// Shared by every facade: boxes where real interiors are open (windows are cut out there), lamp level, daylight.
/** Once a still mesh is on the graphics card, its copy in memory is not needed. */
const drain = function () { this.array = null; }; export const lean = g => { g.computeBoundingSphere(); for (const k in g.attributes) g.attributes[k].onUpload(drain); g.index?.onUpload(drain); return g; };
export const U = { dark: { value: new THREE.Vector4(1, 0, 1, 0) }, wet: { value: 0 }, cutA: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, cutB: { value: Array.from({ length: 4 }, () => new THREE.Vector2(1, 0)) }, lit: { value: .75 }, day: { value: 1 } };
const VERT = m => m.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz; vWn=normal;');
const CUT = 'varying vec3 vWp; varying vec3 vWn; uniform vec4 cutA[4]; uniform vec2 cutB[4]; uniform float uLit; uniform float uDay;\nbool isCut(){ for(int i=0;i<4;i++){ if(vWp.x>cutA[i].x&&vWp.x<cutA[i].z&&vWp.z>cutA[i].y&&vWp.z<cutA[i].w&&vWp.y>cutB[i].x&&vWp.y<cutB[i].y) return true; } return false; }\n';
const hook = (sh, own) => { sh.uniforms.cutA = U.cutA; sh.uniforms.cutB = U.cutB; sh.uniforms.uLit = U.lit; sh.uniforms.uDay = U.day; Object.assign(sh.uniforms, own); sh.vertexShader = VERT(sh.vertexShader); };
const ROOM = `
vec2 uWin; vec3 gRoom; float gGlass;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.17); }
${GLOW}
float lit1(vec2 id,float seed){ float a=h1(id+seed), f=h1(vec2(id.y*3.7+floor(id.x*.125)*5.,seed+9.1)); return step(a,clamp(.03+uLit*.21,.05,.30)*(f<.18?2.4:f<.55?1.:.42)); }
vec3 room(vec2 id, vec2 p, vec3 d, float seed){
  float a=h1(id+seed), b=h1(id*1.7+seed+31.1), c=h1(id*2.3+seed+77.7); d=mix(d,vec3(1e-4),lessThan(abs(d),vec3(1e-4))); vec3 inv=1./d, t3=(step(0.,d)-vec3(p,0.))*inv; float t=min(min(t3.x,t3.y),t3.z); vec3 q=vec3(p,0.)+d*t;
  vec3 wall=b<.33?vec3(.76,.69,.57):b<.6?vec3(.47,.58,.60):b<.82?vec3(.72,.55,.45):vec3(.62,.64,.60), col=wall*.8; float glow=0.;
  if(t==t3.z){ col=wall; vec2 w=q.xy; float s0=.08+.4*a; float shelf=step(s0,w.x)*step(w.x,s0+.3)*step(w.y,.66); if(shelf>.5&&c<.6){ float row=fract(w.y*8.); col=row<.18?vec3(.25,.17,.11):mix(vec3(.55,.30,.22),vec3(.25,.42,.45),h1(vec2(floor(w.x*46.),floor(w.y*8.))+id)); } if(c>.35&&abs(w.x-(.86-.5*a))<.11&&abs(w.y-.62)<.10) col=mix(vec3(.75,.45,.25),vec3(.25,.45,.6),c); if(c>.8&&abs(w.x-.78)<.12&&w.y<.70) col=vec3(.42,.29,.19); }
  else if(t==t3.y){ if(d.y<0.) col=b<.5?vec3(.40,.28,.19):vec3(.34,.37,.40); else { col=vec3(.80); glow=smoothstep(.17,.13,length((q.xz-vec2(.5,.45))*vec2(1.,.6))); } }
  float tp=.55*inv.z; vec2 o=p+d.xy*tp; if(d.z>0.&&tp<t){ float x0=.10+.35*c; if(o.y<.25&&o.x>x0&&o.x<x0+.42){ col=mix(vec3(.24,.40,.44),vec3(.62,.38,.26),a)*(o.y>.21?1.15:.85); q.z=.55; } else if(c>.55&&length((o-vec2(x0+.55,.42))*vec2(1.,.8))<.11){ col=vec3(.28,.45,.24); q.z=.55; } }
  float on=lit1(id,seed); vec3 day=col*uDay*(.62-.44*q.z), lamp=(col*(1.05-.35*q.z)+glow*2.2)*lampC(h1(id*1.3+seed+3.7))*(.30+uLit*.62); return day+on*lamp;
}
`;
// ---- every wall of the city is one material: the eight styles are layers of three texture arrays, the layer comes with the vertex
function layers(N, L, srgb) { const d = new Uint8Array(N * N * 4 * L); return { put(k, px) { for (let y = 0; y < N; y++) d.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), (k * N + y) * N * 4); }, tex() { const t = new THREE.DataArrayTexture(d, N, N, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; t.image.data = null; }; return t; } }; }
const pixels = (w, draw) => { const c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d', { willReadFrequently: true }); draw(g); return g.getImageData(0, 0, w, w).data; };
function normals(a, N, k) {
  const o = new Uint8Array(N * N * 4), H = (x, y) => a[(((y + N) % N) * N + (x + N) % N) * 4];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const nx = (H(x - 1, y) - H(x + 1, y)) / 255 * k, ny = (H(x, y + 1) - H(x, y - 1)) / 255 * k, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4; o[i] = (nx / l * .5 + .5) * 255; o[i + 1] = (ny / l * .5 + .5) * 255; o[i + 2] = (1 / l * .5 + .5) * 255; o[i + 3] = 255; } return o;
}
function facades(r) {
  const L = STYLES.length, A = layers(1024, L, true), R = layers(512, L), Nm = layers(512, L);
  STYLES.forEach((s, k) => {
    const N = 4, cell = (g, C, fn) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const w = C * s.w, h = C * s.h; fn(x * C + (C - w) / 2, y * C + (C - h) / 2 - C / 32, w, h); } };
    A.put(k, pixels(1024, g => {
      const C = 256; g.fillStyle = s.wall; g.fillRect(0, 0, 1024, 1024);
      if (s.brick) for (let y = 0; y < 1024; y += 16) for (let x = (y / 16 % 2) * -16; x < 1024; x += 32) { const v = r(); g.fillStyle = v < .5 ? `rgba(0,0,0,${.02 + v * .09})` : `rgba(255,255,255,${(v - .5) * .08})`; g.fillRect(x, y, 30, 14); }
      else { for (let i = 0; i < 1600; i++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; g.fillRect(r() * 1024, r() * 1024, 4 + r() * 60, 3); } g.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < 1024; y += 64) g.fillRect(0, y, 1024, 2); for (let x = 0; x < 1024; x += 128) g.fillRect(x, 0, 2, 1024); }
      cell(g, C, (x, y, w, h) => { const l = g.createLinearGradient(0, y + h, 0, y + h + 70); l.addColorStop(0, 'rgba(20,18,16,.28)'); l.addColorStop(1, 'rgba(20,18,16,0)'); g.fillStyle = l; g.fillRect(x - 6, y + h, w + 12, 70); });       // rain streaks under the sills
      g.fillStyle = s.trim; for (let y = 0; y < N; y++) g.fillRect(0, y * C + C - 15, 1024, 11); g.fillStyle = 'rgba(0,0,0,.30)'; for (let y = 0; y < N; y++) g.fillRect(0, y * C + C - 4, 1024, 5);
      cell(g, C, (x, y, w, h) => { g.fillStyle = s.trim; g.fillRect(x - 11, y - 11, w + 22, h + 27); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 11, y + h + 14, w + 22, 4); g.fillStyle = '#26323a'; g.fillRect(x, y, w, h); g.fillStyle = s.trim; g.fillRect(x + w / 2 - 4, y, 8, h); if (s.h > .55) g.fillRect(x, y + h * .5 - 3, w, 6); });
    }));
    R.put(k, pixels(512, g => { const C = 128; g.fillStyle = 'rgb(0,222,0)'; g.fillRect(0, 0, 512, 512); cell(g, C, (x, y, w, h) => { g.fillStyle = 'rgb(255,18,255)'; g.fillRect(x, y, w, h); g.fillStyle = 'rgb(0,150,255)'; g.fillRect(x + w / 2 - 2, y, 4, h); if (s.h > .55) g.fillRect(x, y + h * .5 - 1.5, w, 3); }); }));
    Nm.put(k, normals(pixels(512, g => { const C = 128; g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, 512, 512); if (s.brick) { g.fillStyle = '#8a8a8a'; for (let y = 0; y < 512; y += 8) { g.fillRect(0, y + 7, 512, 1); for (let x = (y / 8 % 2) * 8; x < 512; x += 16) g.fillRect(x + 15, y, 1, 8); } } g.fillStyle = '#e8e8e8'; for (let y = 0; y < N; y++) g.fillRect(0, y * C + C - 8, 512, 6); cell(g, C, (x, y, w, h) => { g.fillStyle = '#d4d4d4'; g.fillRect(x - 5, y - 5, w + 10, h + 13); g.fillStyle = '#505050'; g.fillRect(x, y, w, h); g.fillStyle = '#909090'; g.fillRect(x + w / 2 - 2, y, 4, h); if (s.h > .55) g.fillRect(x, y + h * .5 - 1.5, w, 3); }); }), 512, 2.2));
  });
  const dot = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); dot.needsUpdate = true;               // only switches the library's own code on
  const m = new THREE.MeshStandardMaterial({ map: dot, roughnessMap: dot, normalMap: dot, roughness: 1, vertexColors: true, envMapIntensity: 1.25 }), own = { uMapA: { value: A.tex() }, uRghA: { value: R.tex() }, uNrmA: { value: Nm.tex() }, uWinA: { value: STYLES.map(s => new THREE.Vector2((1 - s.h) / 2 + 1 / 32, s.h)) }, uEnvA: { value: STYLES.map(s => s.w > .7 ? 1.52 : 1) }, uWid: { value: STYLES.map(s => new THREE.Vector3(s.w, s.w > .7 ? .045 : .19, s.brick || 0)) } };
  m.onBeforeCompile = sh => {
    hook(sh, own); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sty; flat varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=sty;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform highp sampler2DArray uMapA,uRghA,uNrmA; uniform vec2 uWinA[${L}]; uniform float uEnvA[${L}]; uniform vec3 uWid[${L}]; flat varying float vS; vec4 gRgh; vec2 gUv,gDx,gDy; float gRev;\n` + CUT + ROOM).replace('#include <map_fragment>', `
      int sk=int(vS+.5); uWin=uWinA[sk]; gUv=vMapUv; gDx=dFdx(vMapUv); gDy=dFdy(vMapUv); gRev=0.; vec3 wd=uWid[sk]; vec2 cl0=vMapUv*4., p0=fract(cl0); float fw0=max(fwidth(cl0.x),fwidth(cl0.y)); bool inW=abs(p0.x-.5)<wd.x*.5&&p0.y>uWin.x&&p0.y<uWin.x+uWin.y; if(inW&&isCut()) discard; vec3 nW=normalize(vWn), tW=cross(vec3(0.,1.,0.),nW), vW=normalize(vWp-cameraPosition);
      if(inW&&fw0<.16){ vec2 sh=vec2(dot(vW,tW)/3.3,vW.y/3.5)/max(.12,-dot(vW,nW))*wd.y, p2=p0+sh; if(abs(p2.x-.5)<wd.x*.5&&p2.y>uWin.x&&p2.y<uWin.x+uWin.y) gUv+=sh*.25; else gRev=p2.y>=uWin.x+uWin.y?.34:p2.y<=uWin.x?.86:.60; }
      gRgh=textureGrad(uRghA,vec3(gUv,vS),gDx,gDy); diffuseColor*=textureGrad(uMapA,vec3(gUv,vS),gDx,gDy);
      if(gRev>0.){ gRgh=vec4(0.,.85,0.,1.); diffuseColor.rgb=textureGrad(uMapA,vec3((floor(cl0)+vec2(.5+wd.x*.5+.02,uWin.x+uWin.y*.5))*.25,vS),gDx,gDy).rgb*vColor.rgb*gRev; }
      else if(!inW&&wd.z>.5&&!(abs(p0.x-.5)<wd.x*.5+.045&&p0.y>uWin.x-.066&&p0.y<uWin.x+uWin.y+.045)&&p0.y>.062){ float u=dot(vWp,tW), v=vWp.y; vec2 bq=vec2(u/.235,v/.080); float br=floor(bq.y); bq.x+=.5*mod(br,2.); float px=max(fwidth(u)/.235,fwidth(v)/.080), nr=1.-smoothstep(.22,.85,px); if(nr>0.){ vec2 g=fract(bq); float j=smoothstep(.0,.075,min(g.x,1.-g.x))*smoothstep(.0,.17,min(g.y,1.-g.y)), k=h1(vec2(floor(bq.x),br)); diffuseColor.rgb*=mix(1.,.74+.46*k+.10*step(.93,k),nr); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.33,.29)*(.55+.45*vColor.r),(1.-j)*.62*nr); } diffuseColor.rgb*=.90+.18*h1(floor(vec2(u,v)*.45)); }
      if(inW&&gRev==0.&&fw0<.16) diffuseColor.rgb*=1.-.45*smoothstep(uWin.x+uWin.y-.05,uWin.x+uWin.y,fract(gUv.y*4.));
      gRoom=vec3(0.); gGlass=0.; { vec4 fm=gRgh; vec2 cl=gUv*4.; float far=smoothstep(.10,.42,fw0);
      if(fm.r>.4){ gGlass=fm.r; vec3 n0=normalize(vWn), t0=cross(vec3(0.,1.,0.),n0), v=normalize(vWp-cameraPosition); vec2 id=floor(cl), p=fract(cl); float seed=floor(dot(vColor.rgb,vec3(811.,433.,977.)))+dot(n0,vec3(3.,0.,7.)); float a=h1(id+seed);
        float on=lit1(id,seed); vec3 av=mix(vec3(.20,.24,.26)*uDay,lampC(h1(id*1.3+seed+3.7))*(.25+uLit*.50),on), rm=av;
        if(far<1.){ vec3 d=vec3(dot(v,t0)/3.3,v.y/3.5,-dot(v,n0)/4.4); rm=room(id,p,d,seed); float wy=(p.y-uWin.x)/uWin.y, bl=h1(id*3.1+seed+5.)*.75-.18; if(wy>1.-bl) rm=vec3(.80,.74,.62)*(uDay*.55+on*uLit*.42)*mix(vec3(1.),lampC(h1(id*1.3+seed+3.7)),uLit*.6)*(.86+.14*step(.5,fract(p.y*42.))); }
        gRoom=mix(rm,av,far)*vec3(.88,.96,.95); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015,.02,.022),gGlass); } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*gRgh.g;').replace('#include <normal_fragment_maps>', 'if(gRev==0.) normal=normalize(tbn*(textureGrad(uNrmA,vec3(gUv,vS),gDx,gDy).xyz*2.-1.));')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n radiance*=uEnvA[sk];').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gRoom*gGlass*.92;');
  };
  m.own = own; return m;
}
export const SIGNS = ['КОФЕ', 'КНИГИ', 'ПИЦЦА', 'ПРОДУКТЫ', 'МУЗЫКА', 'ОДЕЖДА', 'ХЛЕБ', 'БАРБЕР'];
function shops(r) { for (let i = 0; i < 8; i++) r(); return shopMaterial(hook, CUT); }      // (eight throws of the dice, as before: the town must stay the same)

// ---------------------------------------------------------------- mesh batching
export class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.k = null; this.sty = 0; }
  /** Everything after this belongs to a facade style. */
  style(s) { this.k ||= []; this.sty = s; return this; }
  quad(a, b, c, d, n, uw, vh, col, uo = 0) {
    const k = this.p.length / 3; this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]); for (let j = 0; j < 4; j++) { this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); if (this.k) this.k.push(this.sty); }
    this.u.push(uo, 0, uo + uw, 0, uo + uw, vh, uo, vh); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** Any four corners with their own places in the picture. */
  raw(P, n, uv, col) { const k = this.p.length / 3; for (let i = 0; i < 4; i++) { const p = P[i]; this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); this.u.push(uv[i][0], uv[i][1]); if (this.k) this.k.push(this.sty); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  // mode: 'f' facade cells, '' flat colour with a lid
  box(x, y0, z, w, h, d, col, mode = '', uo = 0) {
    const X = w / 2, Z = d / 2, y1 = y0 + h, ru = v => mode === 'f' ? Math.max(1, Math.round(v / 3.3)) / 4 : mode === 's' ? Math.max(1, Math.round(v / 5)) / 16 : 1, rv = mode === 'f' ? Math.max(1, Math.round(h / 3.5)) / 4 : 1;
    this.quad([x - X, y0, z + Z], [x + X, y0, z + Z], [x + X, y1, z + Z], [x - X, y1, z + Z], [0, 0, 1], ru(w), rv, col, uo);
    this.quad([x + X, y0, z - Z], [x - X, y0, z - Z], [x - X, y1, z - Z], [x + X, y1, z - Z], [0, 0, -1], ru(w), rv, col, uo);
    this.quad([x + X, y0, z + Z], [x + X, y0, z - Z], [x + X, y1, z - Z], [x + X, y1, z + Z], [1, 0, 0], ru(d), rv, col, uo);
    this.quad([x - X, y0, z - Z], [x - X, y0, z + Z], [x - X, y1, z + Z], [x - X, y1, z - Z], [-1, 0, 0], ru(d), rv, col, uo);
    if (!mode) this.quad([x - X, y1, z + Z], [x + X, y1, z + Z], [x + X, y1, z - Z], [x - X, y1, z - Z], [0, 1, 0], w / 4, d / 4, col);
  }
  /** Bake a small ready-made model (non-indexed or indexed, with colours) into the batch. */
  add(geo, x, y, z, ry = 0, s = 1) {
    const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, a = Math.cos(ry), b = Math.sin(ry), k = this.p.length / 3; for (let i = 0; i < P.count; i++) { const px = P.getX(i) * s, pz = P.getZ(i) * s, nx = N.getX(i), nz = N.getZ(i); this.p.push(x + px * a + pz * b, y + P.getY(i) * s, z - px * b + pz * a); this.n.push(nx * a + nz * b, N.getY(i), -nx * b + nz * a); this.u.push(0, 0); this.c.push(C.getX(i), C.getY(i), C.getZ(i)); } if (geo.index) for (let i = 0; i < geo.index.count; i++) this.i.push(k + geo.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(k + i);
  }
  mesh(mat, cast = true) {
    const g = new THREE.BufferGeometry(); if (this.k) g.setAttribute('sty', new THREE.Float32BufferAttribute(this.k, 1));
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}

export function merge(list) {             // [{geo, color}] -> one vertex-coloured geometry
  const P = [], N = [], C = [], c = new THREE.Color();
  for (const { geo, color } of list) {
    const g = geo.index ? geo.toNonIndexed() : geo; c.set(color);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
export const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

/** Shadow materials, one for every kind of thing: sharing one makes the library re-check the shader at every change. */
export const DEPTH = { inst: new THREE.MeshDepthMaterial(), skin: new THREE.MeshDepthMaterial(), morph: new THREE.MeshDepthMaterial() };
const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e0 = new THREE.Euler(), sc = new THREE.Vector3(), p0 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
function instanced(parent, geo, mat, list, tint, cull = false) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => { M.compose(p0.set(o.x, o.y || 0, o.z), q.setFromEuler(e0.set(0, o.r || 0, 0)), sc.setScalar(o.s || 1)); m.setMatrixAt(i, M); if (tint) m.setColorAt(i, new THREE.Color(o.c)); });
  m.castShadow = m.receiveShadow = true; m.frustumCulled = cull; if (cull) m.computeBoundingSphere(); m.matrixAutoUpdate = false; if (!mat.alphaTest) m.customDepthMaterial = DEPTH.inst; parent.add(m); return m;
}

// ---------------------------------------------------------------- where is what
export const DISTRICTS = { ...NAMES,  small: ['Бруклин', '#b98f78'], brown: ['Бруклин-Хайтс', '#a06a50'], green: ['Парк', '#5f8a4c'], beach: ['Кони-Айленд', '#dcc48f'], fun: ['Луна-парк', '#d9695a'], isle: ['Остров Свободы', '#5f8a4c'], park: ['Центральный парк', '#5f8a4c'], center: ['Деловой центр', '#7f98a8'], old: ['Кирпичный квартал', '#a87860'], glass: ['Набережная', '#6fa9b4'], port: ['Порт', '#8b8172'], mid: ['Мидтаун', '#a7a294'] };
const district = (i, j) => Math.abs(i) <= 1 && j >= 1 && j <= 5 ? 'park' : j <= -11 ? 'port' : Math.abs(i) <= 3 && j <= -2 ? 'center' : i <= -6 ? 'old' : i >= 7 ? 'glass' : 'mid';
// parts: [width, height from, height to, depth, dx, dz, facade]
const LAND = {
  base: { i: -4, j: 2, name: 'База «Попутный ветер»', sign: ['ПОПУТНЫЙ ВЕТЕР', '#f2a63a', '#14202a'], parts: [[40, 0, 38, 30, 0, 0, 0]], at: [0, 38, 6] },
  tower: { i: 0, j: -6, name: 'Башня «Вертикаль»', sign: ['ВЕРТИКАЛЬ', '#e8f4f2', '#8f2f2a'], parts: [[64, 0, 46, 48, 0, 0, 7], [50, 46, 120, 38, 0, 0, 7], [36, 120, 196, 28, 0, 0, 7], [22, 196, 250, 18, 0, 0, 7]], at: [0, 250, 0], mast: 40, deck: [48, 42] },
  clock: { i: -7, j: -2, name: 'Часовая башня Сэма', parts: [[52, 0, 16, 40, 0, 0, 6], [17, 16, 66, 17, 0, 0, 6]], at: [0, 66, 0], clock: 1 },
  hospital: { i: 5, j: 3, name: 'Больница', sign: ['БОЛЬНИЦА', '#ffffff', '#1f8a5b'], parts: [[62, 0, 30, 24, 0, -10, 5], [26, 0, 44, 20, 0, 12.1, 5]], at: [0, 44, 9], cross: 1, arena: 0 },
  library: { i: 3, j: 0, name: 'Библиотека', parts: [[58, 0, 17, 40, 0, 0, 1], [30, 17, 26, 24, 0, 0, 1]], at: [0, 26, 0], columns: 1 },
  station: { i: -2, j: 8, name: 'Вокзал', sign: ['ВОКЗАЛ', '#f4e6c4', '#5a3a2c'], parts: [[70, 0, 20, 46, 0, 0, 1], [54, 20, 30, 34, 0, 0, 1]], at: [0, 30, 0], columns: 1 },
  studio: { i: 6, j: 8, name: 'Студия «Эфир 7»', sign: ['ЭФИР 7', '#ffd24a', '#5a2348'], parts: [[44, 0, 58, 34, 0, 0, 3], [26, 58, 74, 22, 0, 0, 3]], at: [0, 74, 5], mast: 26, deck: [42, 36] },
  docks: { i: -5, j: -13, name: 'Склад №12', sign: ['СКЛАД 12', '#e6ddc8', '#44525a'], parts: [[68, 0, 14, 48, 0, 0, 6]], at: [0, 14, 10], crane: 1 },
  garden: { i: 0, j: 3, name: 'Оранжерея', parts: [[40, 0, 10, 28, 0, 0, 7]], at: [0, 10, 0] },
  museum: { i: 3, j: 6, name: 'Музей', parts: [[60, 0, 18, 42, 0, 0, 5], [20, 18, 28, 20, 0, 0, 5]], at: [0, 28, 0], columns: 1 },
  hotel: { i: 1, j: 17, name: 'Отель «Каштан»', bare: 1, sign: ['КАШТАН', '#f4e6c4', '#2f5a3a'], parts: [[70, 0, 22, 46, 0, 0, 1], [58, 22, 64, 26, 0, -9, 1], [16, 22, 74, 40, -21, 0, 1], [16, 22, 74, 40, 21, 0, 1]], at: [0, 64, -9] },
  gallery: { i: 3, j: 27, name: 'Музей искусств', bare: 1, parts: [[72, 0, 21, 44, 0, 0, 5], [30, 21, 30, 26, 0, 0, 5]], at: [0, 30, 0], columns: 1 },
  cathedral: { i: -4, j: 41, name: 'Собор', bare: 1, spires: 1, parts: [[24, 0, 30, 50, 0, 0, 5], [12, 0, 52, 12, -17, 18.6, 5], [12, 0, 52, 12, 17, 18.6, 5]], at: [0, 30, 0] },
  college: { i: -8, j: 42, name: 'Университет', bare: 1, dome: 1, parts: [[70, 0, 15, 18, 0, -17, 6], [70, 0, 15, 12, 0, 20, 6], [26, 0, 22, 24, 0, 3, 1]], at: [0, 22, 3], columns: 0 },
  police: { i: -8, j: 9, name: 'Полицейское управление', tint: [.52, .57, .64], sign: ['ПОЛИЦИЯ', '#eaf4ff', '#1f4a7a'], parts: [[60, 0, 17, 40, 0, 0, 5], [30, 17, 27, 26, 0, -3, 5]], at: [0, 27, -3], columns: 1 },
};
const landAt = {}; for (const k in LAND) landAt[LAND[k].i + ',' + LAND[k].j] = k;

export function buildCity(scene, world, seed = 20, opt = {}) {
  let rr = rng(seed), rec = null; const r = () => rr(), reseed = s => { rr = rng(s); }, keep = c => { rec?.push(c); return c; };
  const memo = new Map(), once = (k, f) => { let v = memo.get(k); if (v === undefined) memo.set(k, v = f()); return v; }, info = new Map(), tiers = [], blocks = [], chunks = [], roofs = [], places = {}, view = opt.view || 900;
  lampLight(opt.quality ?? 1); const clothM = clothMaterial(), bladeM = bladeMaterial(), poolM = poolMaterial(U.lit), facM = facades(r), shopMat = shops(r), std = o => new THREE.MeshStandardMaterial({ roughness: .8, ...o }), vc = std({ vertexColors: true });
  // the physics looks through everything it knows again and again: only what is near the player (or near somebody who stands far away) is awake
  const BED = 130, beds = new Map(), rest = (c, x, z, rad) => { if (rad > 120 || rec) return; const i = Math.floor(x / BED), j = Math.floor(z / BED), k = i + ',' + j; let b = beds.get(k); if (!b) beds.set(k, b = { x: (i + .5) * BED, z: (j + .5) * BED, on: true, S: new Set() }); b.S.add(c); c.bed = b; };
  let turn = 0; const wake = (p, who, now = false) => { if (!now && turn++ % 8) return; const others = who ? who() : []; let n = now ? 1e9 : 400; const far = (b, q) => Math.hypot(Math.max(0, Math.abs(b.x - q.x) - BED / 2), Math.max(0, Math.abs(b.z - q.z) - BED / 2)); for (const b of beds.values()) { const on = far(b, p) < (b.on ? 460 : 390) || others.some(q => far(b, q) < 30); if (on === b.on) continue; b.on = on; for (const c of b.S) c.setEnabled(on); if ((n -= b.S.size) < 0) break; } };
  const solid = (x, y0, z, w, h, d, tag, fr = .7, yaw = 0) => {
    const D = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y0 + h / 2, z).setFriction(fr).setCollisionGroups(groups(G.WORLD, 0xffff)); if (yaw) D.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
    const c = world.createCollider(D); info.set(c.handle, tag); rest(c, x, z, Math.hypot(w, d) / 2); return keep(c);
  };
  const K = { ground: { kind: 'ground' }, building: { kind: 'building' }, pole: { kind: 'pole' }, metro: { kind: 'building', metro: true }, home: { kind: 'building', home: true }, sand: { kind: 'ground', sand: true } };
  const LX = NX * SX + BW / 2 + 26, LZ = NZ * SZ + BD / 2 + 26, BRZ = SZ / 2, BRL = 560;
  solid(0, -8, (ZN - LZ) / 2, LX * 2, 8, ZN + LZ, K.ground, .9);
  const col = (h, v = 1) => { const c = new THREE.Color(h).multiplyScalar(v); return [c.r, c.g, c.b]; };
  let fac, shop, cloth, blade, pool, plain, paint, trees, lamps, tanks, vents, fires;                                    // batches of the chunk under construction

  /** Is there a pavement in front of this point? */
  const onWalk = (x, z) => { const b = now.at; return !b || Math.abs(x - b.x) > (b.w || BW) / 2 - WALK - .6 || Math.abs(z - b.z) > (b.l || BD) / 2 - WALK - .6; };
  const front = (x, z, w, d, so, fire, quiet) => { const S = { shop, cloth, blade, pool }; for (const [nx, nz, l, o] of [[0, 1, w, d], [0, -1, w, d], [1, 0, d, w], [-1, 0, d, w]]) { const ax = x + nx * o / 2, az = z + nz * o / 2, open = onWalk(ax + nx * 2, az + nz * 2); shopRow(S, [ax, 0, az], [nx, 0, nz], l, so, open && quiet === nz && nz ? 'shed' : open, fire && fire[1] === nz && nz ? (fire[0] - x) * nz : 1e9); } };
  // a roof of planks on steel posts over the pavement: the house above it is being repaired
  const shed = (x, z, w, d, row) => { const g = col('#2a5b45'), st = col('#6f7476'), zw = z + row * d / 2, L = w - .5, zc = zw + row * 1.85, zo = zw + row * 3.55, n = Math.max(2, Math.round(L / 2.6)); plain.box(x, 3.5, zc, L, .22, 3.7, col('#7a6248')); solid(x, 3.5, zc, L, .22, 3.7, K.building); for (const [bz, bw, bd] of [[zo, L, .08]]) { plain.box(x, 3.72, bz, bw, 1.05, bd, g); solid(x, 3.72, bz, bw, 1.05, bd + .06, K.building); } for (const s of [-1, 1]) plain.box(x + s * L / 2, 3.72, zc, .08, 1.05, 3.6, g); for (let i = 0; i <= n; i++) { const px = x - L / 2 + .1 + i * (L - .2) / n; for (const pz of [zo, zw + row * .35]) { plain.box(px, .18, pz, .09, 3.34, .09, st); plain.box(px, .18, pz, .24, .05, .24, st); } solid(px, .18, zo, .12, 3.3, .12, K.pole); plain.box(px, 3.34, zc, .08, .16, 3.5, st); } plain.box(x, 3.2, zo, L, .08, .06, st); plain.box(x, 1.1, zo, L, .05, .05, st); };

  const tower = (x, z, w, d, h, s, tint, steps, row, D0) => {
    steps = steps.map(([f, i]) => [f, Math.min(i, w * .15, d * .2)]);
    const B = fac.style(s), t = tint[0]; let y = 0;
    steps.forEach(([f, ins], k) => {
      const y1 = h * f, W = w - ins * 2, D = d - ins * 2, base = k ? y : 4.6;
      const so = k ? 0 : (r() * 8) | 0; if (!k) { const cover = row && w > 13 && D0 !== 'port' && hash(Math.round(x), Math.round(z), 5, 77) < .06; front(x, z, W + .25, D + .25, so, STYLES[s].brick && h < 62 && D0 !== 'port' && row ? [x + (Math.round(w / 3.3) % 2 ? 0 : 1.65), row] : null, cover ? row : 9); if (cover) shed(x, z, W, D + .25, row); plain.box(x, 4.2, z, W + .7, .42, D + .7, col('#8d8577', t)); }
      B.box(x, base, z, W, y1 - base, D, tint, 'f');
      plain.box(x, y1 - .15, z, W + .8, .75, D + .8, col(STYLES[s].trim, t * .92)); plain.box(x, y1 + .55, z, W - .1, .06, D - .1, col('#5b5751', t));
      const o = { x, z, w: W, d: D, y0: y, y1, base, s, so, tint, shop: !k, row, type: D0 === 'old' || (D0 !== 'center' && D0 !== 'port' && h < 60) ? 'flat' : 'office' }; o.col = solid(x, y, z, W, y1 + .6 - y, D, tierInfo(o)); y = y1;
    });
    if (STYLES[s].brick && h < 62 && D0 !== 'port') { const nf = tiers.at(-steps.length).nf, fh = tiers.at(-steps.length).fh; for (let k = 1; k < nf; k++) fires.push({ x: x + (Math.round(w / 3.3) % 2 ? 0 : 1.65), y: 4.6 + k * fh, z: z + row * (d / 2), r: row > 0 ? 0 : Math.PI }); }
    const ins = steps.at(-1)[1], W = w - ins * 2, D = d - ins * 2, top = h + .6; roofs.push({ x, y: top, z, w: W, d: D });
    if (h < 78 && W > 11 && r() < .5) { const px = x + (r() - .5) * (W - 8), pz = z + (r() - .5) * (D - 8); tanks.push({ x: px, y: top, z: pz, s: .9 + r() * .35 }); solid(px, top, pz, 3.2, 7.4, 3.2, K.building); }
    for (let i = 0; i < 1 + r() * 3; i++) { const vx = x + (r() - .5) * (W - 5), vz = z + (r() - .5) * (D - 5), Q = 1 + r(); vents.push({ x: vx, y: top, z: vz, s: Q, r: r() * 6 }); solid(vx, top, vz, Q * 1.1, Q * .9, Q * 1.1, K.building); }
    if (h > 118) { plain.box(x, top, z, 5, 9, 5, col('#b9ad95')); plain.box(x, top + 9, z, 2.4, 8, 2.4, col('#cfc4ab')); plain.box(x, top + 17, z, .45, 16, .45, col('#e0d8c6')); solid(x, top, z, 5, 9, 5, K.building); }
  };
  /** A building made of any boxes: [{x, z, w, d, y0, y1, s}]. */
  const mass = (parts, tint, o0 = {}) => {
    const t = tint[0]; parts.forEach((m, n) => {
      const B = fac.style(m.s), sh = o0.shop && m.y0 === 0, base = sh ? 4.6 : m.y0, so = sh ? (r() * 8) | 0 : 0; if (sh) { front(m.x, m.z, m.w + .25, m.d + .25, so, null, 9); plain.box(m.x, 4.2, m.z, m.w + .7, .42, m.d + .7, col('#8d8577', t)); }
      B.box(m.x, base, m.z, m.w, m.y1 - base, m.d, tint, 'f'); const tr = m.s === 3 || m.s === 7 ? .12 : .8; plain.box(m.x, m.y1 - .15, m.z, m.w + tr, .75, m.d + tr, col(STYLES[m.s].trim, t * .92)); plain.box(m.x, m.y1 + .55, m.z, m.w - .1, .06, m.d - .1, col('#5b5751', t));
      const o = { x: m.x, z: m.z, w: m.w, d: m.d, y0: m.y0, y1: m.y1, base, s: m.s, so, tint, shop: sh, type: o0.type || 'office' }; o.col = solid(m.x, m.y0, m.z, m.w, m.y1 + .6 - m.y0, m.d, tierInfo(o)); if (parts[n + 1]?.x === m.x && parts[n + 1]?.y0 > 1) return;
      const top = m.y1 + .6, W = m.w, D = m.d; roofs.push({ x: m.x, y: top, z: m.z, w: W, d: D }); const cl = n && parts[0].y1 > 1 ? 0 : 1; for (let i = 0; i < 1 + r() * (1 + W * D / 500); i++) { const vx = m.x + (r() - .5) * (W - 5), vz = m.z + (r() - .5) * (D - 5), Q = 1 + r() * 1.3; if (cl && parts.some((p, i) => i !== n && p.y1 > m.y1 && Math.abs(p.x - vx) < p.w / 2 + 1.4 && Math.abs(p.z - vz) < p.d / 2 + 1.4)) continue; vents.push({ x: vx, y: top, z: vz, s: Q, r: r() * 6 }); solid(vx, top, vz, Q * 1.1, Q * .9, Q * 1.1, K.building); }
      if (o0.type === 'flat' && r() < .7) { const px = m.x + (r() - .5) * (W - 6), pz = m.z + (r() - .5) * (D - 6); tanks.push({ x: px, y: top, z: pz, s: .9 + r() * .3 }); solid(px, top, pz, 3.2, 7.4, 3.2, K.building); }
      if (m.y1 > 60 && W > 14) { const px = m.x + (r() - .5) * W * .3, w = W * .42, d = D * .44; plain.box(px, top, m.z, w, 4.2, d, col('#a9a69c', t)); plain.box(px, top + 4.2, m.z, w + .3, .3, d + .3, col('#6d6a64', t)); solid(px, top, m.z, w, 4.5, d, K.building); if (m.y1 > 110) { plain.box(px, top + 4.5, m.z, .5, 14 + r() * 14, .5, col('#cfd4d4')); plain.box(px, top + 18, m.z, .8, .8, .8, col('#d8564a')); } }
    });
  };
  const tierInfo = (o, k0) => { o.nf = Math.max(1, Math.round((o.y1 - o.base) / 3.5)); o.fh = (o.y1 - o.base) / o.nf; const t = { kind: 'building', tier: o }; tiers.push(o); return t; };
  const height = (D, dc) => D === 'center' ? 62 + r() ** 1.3 * 150 : D === 'old' ? 14 + r() * 20 : D === 'port' ? 10 + r() * 13 : D === 'glass' ? 34 + r() ** 1.5 * 86 : 26 + r() ** 1.6 * 100 * (1.15 - dc * .5);
  const palette = (D, h) => D === 'old' ? [0, 4, 6][(r() * 3) | 0] : D === 'port' ? [6, 4, 2][(r() * 3) | 0] : D === 'glass' ? [3, 7, 5, 3][(r() * 4) | 0] : h > 90 ? [1, 2, 3, 7, 5, 3][(r() * 6) | 0] : (r() * 7) | 0;

  // ---- props that belong to landmarks
  const signTex = (text, fg, bg) => once('s' + text + fg + bg, () => canvas(1024, 192, g => { g.fillStyle = bg; g.fillRect(0, 0, 1024, 192); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(14, 14, 996, 164); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 128; do { g.font = `700 ${f -= 4}px Bahnschrift, "Segoe UI", sans-serif`; } while (g.measureText(text).width > 930); g.fillText(text, 512, 102); }));
  // a wide platform on top of a tower: steps under it, a painted ring, lamps on the edge
  const deck = (k, cx, cz, y, last, [W, D], group) => {
    const [w, , , d] = last; [[.30, -4.6, 1.5], [.62, -3.1, 1.5]].forEach(([f, o, h]) => plain.box(cx, y + o, cz, w + (W - w) * f, h, d + (D - d) * f, col('#8f8a7e'))); plain.box(cx, y - 1.6, cz, W, 1.6, D, col('#b8b1a2')); plain.box(cx, y, cz, W, .6, D, col('#4b4a48')); plain.box(cx, y + .55, cz, W - .1, .06, D - .1, col('#55534f')); solid(cx, y - 1.6, cz, W, 2.2, D, K.building);
    for (const s of [-1, 1]) { plain.box(cx, y + .61, cz + s * (D / 2 - .5), W - .6, .03, .5, col('#d8a52c')); plain.box(cx + s * (W / 2 - .5), y + .61, cz, .5, .03, D - .6, col('#d8a52c')); }
    const r0 = Math.min(W, D) * .33, tex = canvas(512, 512, g => { g.translate(256, 256); g.strokeStyle = 'rgba(232,226,210,.86)'; g.lineWidth = 20; g.beginPath(); g.arc(0, 0, 236, 0, 7); g.stroke(); g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 196, 0, 7); g.stroke(); g.fillStyle = 'rgba(232,226,210,.86)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 250px Bahnschrift, sans-serif'; g.fillText(k === 'studio' ? '7' : 'В', 0, 14); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 420; i++) { const q = Math.random; g.fillStyle = `rgba(0,0,0,${q() * .5})`; g.beginPath(); g.arc(q() * 512 - 256, q() * 512 - 256, q() * 7, 0, 7); g.fill(); } }), m = new THREE.Mesh(new THREE.CircleGeometry(r0, 64), new THREE.MeshStandardMaterial({ map: tex, color: '#b4b4b4', transparent: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; m.position.set(cx, y + .63, cz); m.receiveShadow = true; group.add(m);
    const L = [], a = W / 2 - .45, b = D / 2 - .45; for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) L.push([i / 3 * a, s * b], [s * a, i / 3 * b]); const lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .14, .22, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a4a').multiplyScalar(1.8) }), L.length); L.forEach(([x, z], i) => lamp.setMatrixAt(i, new THREE.Matrix4().setPosition(cx + x, y + .72, cz + z))); group.add(lamp);
  };
  const landmark = (k, cx, cz, group) => {
    const L = LAND[k], flat = L.tint || [1, 1, 1];
    L.parts.forEach(([w, y0, y1, d, dx, dz, s], n) => {
      const x = cx + dx, z = cz + dz; fac.style(s).box(x, y0, z, w, y1 - y0, d, flat, 'f'); plain.box(x, y1 - .15, z, w + .9, .75, d + .9, col(STYLES[s].trim)); plain.box(x, y1 + .55, z, w - .1, .06, d - .1, col('#5b5751')); const o = { x, z, w, d, y0, y1, base: y0, s, type: 'office' }; o.col = solid(x, y0, z, w, y1 + .6 - y0, d, tierInfo(o));
      if (n === L.parts.length - 1) roofs.push({ x, y: y1 + .6, z, w, d, land: k });
    });
    const [ax, ay, az] = L.at; places[k] = { id: k, name: L.name, x: cx + ax, y: ay + .6, z: cz + az }; const last = L.parts.at(-1), dk = L.deck; { const q = L.parts[L.arena ?? L.parts.length - 1]; if (q) places[k].roof = { x: cx + (dk ? 0 : q[4]), y: q[2] + .6, z: cz + (dk ? 0 : q[5]), w: dk ? dk[0] : q[0], d: dk ? dk[1] : q[3] }; }
    if (dk) deck(k, cx, cz, L.at[1], last, dk, group);
    if (L.bare) delete places[k].roof; if (places[k].roof) arena(k, places[k].roof, { group, solid, merge, at, K, tree: (g, pots, bush) => { instanced(g, trunkG, vc, pots, false, true); instanced(g, crownG, crownM, [...pots, ...bush], true, true).receiveShadow = false; } });
    if (L.sign) { const [t, fg, bg] = L.sign, W = Math.min(last[0] - 4, 26), tex = signTex(t, fg, bg), m = once('m' + k, () => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .55, roughness: .5 })), y = L.at[1] + 4.6, zz = cz + (dk ? 0 : last[5]) - (dk ? dk[1] : last[3]) / 2 + 1; for (const s of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(W, W * .1875), m); p.position.set(cx + last[4], y, zz + (s ? -.12 : .12)); p.rotation.y = s; group.add(p); } plain.box(cx + last[4], y - W * .094 - .3, zz, W + .6, W * .1875 + .6, .2, col('#2a3238')); for (const o of [-.4, .4]) plain.box(cx + last[4] + W * o, L.at[1], zz, .3, 4, .3, col('#2a3238')); solid(cx + last[4], L.at[1], zz, W, 7.4, .3, K.building); }
    if (L.mast) { const y = L.at[1] + .6, x = cx - (dk ? dk[0] / 2 - 2.2 : 0), z = cz - (dk ? dk[1] / 2 - 2.2 : 0); plain.box(x, y, z, 1.4, L.mast * .55, 1.4, col('#c9d0d2')); plain.box(x, y + L.mast * .55, z, .5, L.mast * .45, .5, col('#d8564a')); solid(x, y, z, 1.4, L.mast * .55, 1.4, K.building); }
    if (L.clock) {
      const face = canvas(256, 256, g => { g.fillStyle = '#f3ead2'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.lineWidth = 9; g.strokeStyle = '#3a2a20'; g.stroke(); for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate(i * Math.PI / 6); g.fillStyle = '#3a2a20'; g.fillRect(-4, -112, 8, i % 3 ? 14 : 26); g.restore(); } for (const [a, l, w] of [[.9, 62, 11], [5.1, 92, 7]]) { g.save(); g.translate(128, 128); g.rotate(a); g.fillStyle = '#3a2a20'; g.fillRect(-w / 2, -l, w, l + 12); g.restore(); } });
      const m = new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: .6, transparent: true }); for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(5.6, 40), m); p.position.set(cx + Math.sin(i * Math.PI / 2) * 8.62, 56, cz + Math.cos(i * Math.PI / 2) * 8.62); p.rotation.y = i * Math.PI / 2; group.add(p); }
    }
    if (L.cross) { const c = col('#25b06f'); plain.box(cx - 8, 44.6, cz + 14, 6, .5, 2, c); plain.box(cx - 8, 44.6, cz + 14, 2, .5, 6, c); }
    if (L.columns) { const [w, , y1, d] = L.parts[0]; for (let n = 0; n < 8; n++) { const x = cx - w / 2 + 4 + n * (w - 8) / 7; for (const s of [-1, 1]) { plain.box(x, 0, cz + s * (d / 2 + 1.2), 1.3, y1 - 1.4, 1.3, col('#e4dcc8')); solid(x, 0, cz + s * (d / 2 + 1.2), 1.3, y1 - 1.4, 1.3, K.building); } } for (const s of [-1, 1]) plain.box(cx, y1 - 1.4, cz + s * (d / 2 + 1), w, 1.9, 2.6, col('#d9cfb8')); }
    if (L.spires) {
      const PI = Math.PI, s = new Skin(), st = '#cdc6b4', dk2 = '#b3ac9a', slate = '#4f6a62', { cone, tube } = shore.kit; s.on(cx, cz); for (const e of [-1, 1]) { s.quad([e * 12.9, 29.6, -25.8 * e], [e * 12.9, 29.6, 25.8 * e], [0, 43, 25.8 * e], [0, 43, -25.8 * e], slate, 2); s.tri([-12.2 * e, 30.4, e * 25.1], [12.2 * e, 30.4, e * 25.1], [0, 42.4, e * 25.1], st, 7); }
      for (const e of [-1, 1]) for (let i = 0; i < 7; i++) { const z = -21 + i * 6.2; if (z > 11) continue; s.box(e * 13.6, 0, z, 3.4, 20, 1.3, st, 7); s.box(e * 12.8, 20, z, 1.8, 7, 1.1, st, 7); cone(s, e * 14.4, 20, z, .9, 5, dk2, st, 4); s.on(cx + e * 12.12, cz + z + 3.1, e * PI / 2); s.quad([-1.2, 7, 0], [1.2, 7, 0], [1.2, 21, 0], [-1.2, 21, 0], '#3b4f7a', 3.2 + i * .04, [[0, 0], [1, 0], [1, 1], [0, 1]]); s.tri([-1.2, 21, 0], [1.2, 21, 0], [0, 24, 0], '#7a3b4a', 3.3); s.on(cx, cz); }
      for (const e of [-1, 1]) { const X = e * 17; s.on(cx, cz); s.box(X, 51.6, 18.6, 13.2, 1.4, 13.2, dk2, 7); cone(s, X, 53, 18.6, 6.7, 30, st, dk2, 8); s.box(X, 82, 18.6, .3, 4, .3, '#d9b25a'); s.box(X, 84.3, 18.6, 1.6, .3, .3, '#d9b25a'); for (const a of [-1, 1]) for (const b of [-1, 1]) { s.box(X + a * 5.8, 0, 18.6 + b * 5.8, 1.7, 53, 1.7, st, 7); cone(s, X + a * 5.8, 53, 18.6 + b * 5.8, 1.2, 9, dk2, st, 6); } for (const [y, h] of [[16, 13], [34, 14]]) for (const f of [-1.7, 1.7]) { s.on(cx + X, cz + 24.75, 0); s.quad([f - .9, y, 0], [f + .9, y, 0], [f + .9, y + h, 0], [f - .9, y + h, 0], '#2b3a44', 3.15, [[0, 0], [1, 0], [1, 1], [0, 1]]); s.tri([f - .9, y + h, 0], [f + .9, y + h, 0], [f, y + h + 2, 0], '#2b3a44', 3.15); } s.on(cx, cz); }
      const z = 25.16, ring = (R, y, k, col1, o) => { for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI, b = (i + 1) / 24 * 2 * PI; s.tri([Math.sin(b) * R, y + Math.cos(b) * R, z + o], [Math.sin(a) * R, y + Math.cos(a) * R, z + o], [0, y, z + o], i % 2 ? col1 : k, i % 2 ? 0 : 3.2); } }; ring(5.4, 24, dk2, st, .02); ring(4.6, 24, '#8a4a5e', '#3b5f8f', .06); for (const [x, w, h] of [[0, 4.6, 11], [-8, 2.6, 7], [8, 2.6, 7]]) { for (let i = 0; i < 3; i++) { const g = w + 1.6 - i * .8, H = h + 1.4 - i * .7, q = z + .05 + i * .05; s.quad([x - g / 2, 0, q], [x + g / 2, 0, q], [x + g / 2, H, q], [x - g / 2, H, q], i % 2 ? st : dk2, 7); s.tri([x - g / 2, H, q], [x + g / 2, H, q], [x, H + g * .8, q], i % 2 ? st : dk2, 7); } s.quad([x - w / 2, .3, z + .2], [x + w / 2, .3, z + .2], [x + w / 2, h, z + .2], [x - w / 2, h, z + .2], '#5a3a24', 12); s.tri([x - w / 2, h, z + .2], [x + w / 2, h, z + .2], [x, h + w * .8, z + .2], '#5a3a24', 12); }
      s.on(0, 0); hull([[-12.5, 30.2], [12.5, 30.2], [0, 42.8]].flatMap(([a, b]) => [[cx + a, b, cz - 25], [cx + a, b, cz + 25]]), K.building); for (const e of [-1, 1]) hull([...[0, 1, 2, 3, 4, 5].map(i => [cx + e * 17 + Math.sin(i / 3 * PI) * 6.4, 53, cz + 18.6 + Math.cos(i / 3 * PI) * 6.4]), [cx + e * 17, 83, cz + 18.6]], K.building); void tube; group.add(s.mesh(skinMat()));
    }
    if (L.dome) { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI / 2, b = (i + 1) / 8 * Math.PI / 2; for (let q = 0; q < 20; q++) { const p = q / 20 * 6.2832, u = (q + 1) / 20 * 6.2832, P = (t, e) => [cx + Math.sin(t) * Math.cos(e) * 10, 27 + Math.sin(e) * 10, cz + 3 + Math.cos(t) * Math.cos(e) * 10], n = [Math.sin((p + u) / 2) * Math.cos(a), Math.sin(a), Math.cos((p + u) / 2) * Math.cos(a)]; plain.quad(P(p, a), P(u, a), P(u, b), P(p, b), n, 1, 1, col('#6f9a8c')); } } for (let q = 0; q < 16; q++) { const p = q / 16 * 6.2832; plain.box(cx + Math.sin(p) * 9.6, 22.6, cz + 3 + Math.cos(p) * 9.6, 1.1, 4.6, 1.1, col('#e4dcc8')); } plain.box(cx, 22.6, cz + 3, 16, 4.6, 16, col('#cfc7b4')); plain.box(cx, 36.8, cz + 3, 1.6, 4, 1.6, col('#d9b04c')); solid(cx, 22.6, cz + 3, 17, 9, 17, K.building); solid(cx, 31.6, cz + 3, 11, 5, 11, K.building); places[k].y = 23.2; places[k].z = cz + 13.6; }
    if (L.crane) { for (const s of [-1, 1]) { const x = cx + s * 22, z = cz - 27; plain.box(x, 0, z, 2, 46, 2, col('#d8782c')); solid(x, 0, z, 2, 46, 2, K.building); plain.box(x, 44, z - 10, 1.8, 1.8, 40, col('#e08a38')); solid(x, 44, z - 10, 1.8, 1.8, 40, K.building); } }
  };

  // ---- shared detail geometry
  const ico = (x, y, z, s) => at(new THREE.IcosahedronGeometry(s, 1), x, y, z);
  const puff = (x, y, z, k, c) => { const g = new THREE.IcosahedronGeometry(k, 2), a = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const n = 1 + .16 * Math.sin(v.x * 7.3 / k + x * 3) * Math.sin(v.y * 6.1 / k + z) + .10 * Math.sin(v.z * 11 / k + y); a.setXYZ(i, v.x * n, v.y * n * .9, v.z * n); } g.translate(x, y, z); return { geo: g, color: c }; };
  const leafT = canvas(512, 512, g => { g.clearRect(0, 0, 512, 512); for (let i = 0; i < 620; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 236, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, l = 13 + r() * 17, v = .55 + r() * .45; g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${(112 * v + 18) | 0},${(150 * v + 14) | 0},${(62 * v) | 0})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * .62, l, 0); g.quadraticCurveTo(0, l * .62, -l, 0); g.fill(); g.strokeStyle = 'rgba(30,50,16,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } });
  const crownG = (() => { const P = [], N = [], UV = [], v = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Matrix4(), e = new THREE.Euler(), C0 = new THREE.Vector3(0, 3.7, 0); for (let k = 0; k < 34; k++) { const a = k * 2.399, t = (k + .5) / 34, el = Math.acos(1 - 1.75 * t), R = 1.02 + .26 * Math.sin(k * 5.1), c = new THREE.Vector3(Math.sin(el) * Math.cos(a) * R, Math.cos(el) * R * .92 + 3.75, Math.sin(el) * Math.sin(a) * R), s = .78 + .22 * Math.sin(k * 3.3); m.makeRotationFromEuler(e.set(r() * 6.28, r() * 6.28, r() * 6.28)); for (const [x, y, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { v.set(x * s, y * s, 0).applyMatrix4(m).add(c); P.push(v.x, v.y, v.z); n.copy(v).sub(C0).normalize(); N.push(n.x, n.y * .8 + .25, n.z); UV.push(uu, vv); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); return g; })();
  const crownM = new THREE.MeshStandardMaterial({ map: leafT, alphaTest: .42, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .6, color: '#a3b08c' }); crownM.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
  const trunkG = merge([{ geo: at(new THREE.CylinderGeometry(.09, .19, 3.3, 8), 0, 1.65, 0), color: '#5d483a' }, ...[[.45, 3.1, .2, .1, -.6], [-.4, 3.0, .15, -.2, .55], [.05, 3.2, -.45, -.6, 0]].map(([x, y, z, a, b]) => ({ geo: at(new THREE.CylinderGeometry(.035, .07, 1.3, 5), x, y, z, a, 0, b), color: '#5d483a' }))]);
  const signalG = merge([{ geo: at(new THREE.CylinderGeometry(.075, .13, 5.7, 8), 0, 2.85, 0), color: '#2c3335' }, { geo: at(new THREE.CylinderGeometry(.2, .24, .5, 8), 0, .25, 0), color: '#2c3335' }, { geo: at(new THREE.BoxGeometry(.09, .1, 3.9), 1.36, 5.5, 1.36, 0, Math.PI / 4), color: '#2c3335' }, { geo: at(new THREE.BoxGeometry(.05, .05, 2.0), .68, 5.0, .68, .52, Math.PI / 4), color: '#2c3335' }, { geo: at(new THREE.BoxGeometry(.40, 1.12, .40), 2.7, 4.86, 2.7), color: '#c8962a' }, { geo: at(new THREE.BoxGeometry(.10, .22, .10), 2.7, 5.5, 2.7), color: '#2c3335' }, { geo: at(new THREE.BoxGeometry(.34, .44, .16), .16, 2.6, .16, 0, Math.PI / 4), color: '#2c3335' }]), benchG = merge([...[-.2, 0, .2].map(z => ({ geo: at(new THREE.BoxGeometry(1.8, .05, .16), 0, .45, z), color: '#8a5c3a' })), ...[.66, .86].map(y => ({ geo: at(new THREE.BoxGeometry(1.8, .15, .05), 0, y, -.32), color: '#8a5c3a' })), ...[-.75, .75].map(x => ({ geo: at(new THREE.BoxGeometry(.07, .9, .6), x, .45, -.05), color: '#2c3335' }))]), hydrG = merge([{ geo: at(new THREE.CylinderGeometry(.14, .17, .6, 10), 0, .3, 0), color: '#c8452f' }, { geo: at(new THREE.SphereGeometry(.15, 10, 8), 0, .62, 0), color: '#c8452f' }, { geo: at(new THREE.CylinderGeometry(.07, .07, .46, 8), 0, .42, 0, 0, 0, Math.PI / 2), color: '#e8b04a' }]);
  // the lamps of the traffic lights: one mesh to a piece of town, the shader knows the time
  const lampM = new THREE.MeshBasicMaterial(); lampM.onBeforeCompile = sh => { sh.uniforms.uT = CT.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSg; uniform float uT; varying vec3 vSg; varying vec2 vQ;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float t=mod(uT+aSg.x,26.), st=aSg.y>.5?(t<14.2?2.:t<22.6?0.:t<24.6?1.:2.):(t<11.2?0.:t<13.2?1.:2.); float on=step(abs(st-aSg.z),.1); vec3 c=aSg.z>1.5?vec3(1.,.10,.06):aSg.z>.5?vec3(1.,.62,.08):vec3(.10,1.,.42); vSg=c*mix(.045,2.6,on); vQ=uv;`); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSg; varying vec2 vQ;').replace('#include <map_fragment>', 'float rr=length(vQ-.5); if(rr>.5) discard; diffuseColor.rgb=vSg*(1.15-.9*rr);'); };
  const phase = k => { const i = (k / 4096 | 0) - 50, j = (k & 4095) - 50; return ((i + j) & 1) * 13 + (((i * 7 + j * 13) % 5 + 5) % 5) * .8; };
  const lampsOf = L => { const P = [], S = [], T = [], I = []; for (const o of L) { if (!o.k) continue; const s = o.r ? -1 : 1, x = o.x + 2.7 * s, y = (o.y || 0) + 4.86, z = o.z + 2.7 * s, ph = phase(o.k); for (const [ax, nx, nz] of [[0, 0, 1], [0, 0, -1], [1, 1, 0], [1, -1, 0]]) for (const [n, dy] of [[2, .34], [1, 0], [0, -.34]]) { const k = P.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + nx * .215 + nz * u * .15, y + dy + v * .15, z + nz * .215 - nx * u * .15); S.push(ph, ax, n); T.push((u + 1) / 2, (v + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); } } if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSg', new THREE.Float32BufferAttribute(S, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); const m = new THREE.Mesh(g, lampM); m.matrixAutoUpdate = false; return m; };
  // pavement slabs, gravel roofs, stained concrete: drawn from the world position
  const paveM = std({ vertexColors: true, roughness: .86 }); paveM.onBeforeCompile = sh => { sh.uniforms.uWet = U.wet; sh.vertexShader = VERT(sh.vertexShader); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform float uWet; float gRg; float hh(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.17); } float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q=vWn.y>.5?vWp.xz:vec2(vWp.x+vWp.z,vWp.y); float w=fwidth(q.x)+fwidth(q.y), near=1.-smoothstep(.02,.35,w), fine=1.-smoothstep(.004,.05,w); vec3 c=diffuseColor.rgb; float st=.90+.16*nn(q*.35)+near*(.10*nn(q*5.)-.05); gRg=.86; bool up=vWn.y>.5;
      if(up&&vWp.y<.3&&c.g>c.r*1.15){ float a=nn(q*.09), b=nn(q*.8), d=nn(q*vec2(17.,9.))*nn(q*vec2(11.,23.)); c=mix(vec3(.080,.150,.036),vec3(.150,.185,.055),smoothstep(.30,.9,a)); c*=.80+.30*b+(d-.25)*.9*near; c*=.94+.10*smoothstep(-.15,.15,sin((q.x+q.y)*1.45)); c=mix(c,vec3(.17,.135,.085)*(.8+.4*nn(q*3.)),smoothstep(.70,.92,nn(q*.31+9.))*.7); st=1.; gRg=.95; }
      else if(up&&vWp.y<.3&&c.r>c.b*1.55){ c*=.62; st=.86+.22*nn(q*.6)+.34*(nn(q*13.)-.5)*near; gRg=.95; }
      else if(up&&vWp.y<.3){ vec2 g=abs(fract(q/1.5)-.5), id=floor(q/1.5); float l=smoothstep(.478,.492,max(g.x,g.y)); c*=.62; st*=1.-.42*l*near; st*=.88+.20*hh(id); st*=1.-.16*smoothstep(.45,.85,nn(q*.7+4.)*nn(q*2.6)*1.9); vec2 gc=floor(q*2.6), gf=fract(q*2.6)-.5-(vec2(hh(gc),hh(gc+3.))-.5)*.6; st*=1.-.42*step(.70,hh(gc+5.))*smoothstep(.085,.05,length(gf))*fine; float cr=abs(nn(q*.8+nn(q*2.3)*1.2)-.5); st*=1.-.34*(1.-smoothstep(.003,.014,cr))*step(.62,hh(floor(q/4.5)+2.))*fine; vec2 sc=floor(q/5.), sf=fract(q/5.)-.5; st*=1.-.24*step(.72,hh(sc+11.))*smoothstep(.36,.10,length(sf+(vec2(nn(q*1.7),nn(q*1.7+8.))-.5)*.35));
        if(abs(q.x)<1085.&&q.y>-1130.){ vec2 e=vec2(41.,31.)-abs(q-floor(q/vec2(104.,78.)+.5)*vec2(104.,78.)); float k=min(e.x,e.y), al=e.x<e.y?q.y:q.x; if(k>0.&&k<.34){ c=vec3(.33,.325,.315); st=.86+.22*nn(q*7.)*near+.08*hh(vec2(floor(al/1.9),1.)); st*=1.-.55*smoothstep(.480,.494,abs(fract(al/1.9)-.5))*near; st*=1.-.5*smoothstep(.30,.335,k)*near; } } gRg=mix(.86,.30,uWet*.75); st*=1.-.30*uWet; }
      else if(up){ st*=.93+.14*near*hh(floor(q*14.)); vec2 g=abs(fract(q/6.)-.5); st*=1.-.22*smoothstep(.488,.497,max(g.x,g.y))*near; } else st*=1.-.16*nn(vec2(q.x*2.4,q.y*.25)); diffuseColor.rgb=c*st; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRg;'); };
  const treeG = merge([{ geo: at(new THREE.CylinderGeometry(.09, .18, 2.9, 7), 0, 1.45, 0), color: '#5d483a' }, { geo: at(new THREE.CylinderGeometry(.05, .08, 1.3, 5), .3, 2.9, .1, 0, 0, -.5), color: '#5d483a' }, puff(0, 3.8, 0, 1.25, '#6f8f45'), puff(.85, 3.3, .3, .85, '#64853f'), puff(-.75, 3.4, -.45, .92, '#7c9b4c'), puff(.15, 4.7, -.15, .82, '#8aa957'), puff(-.2, 3.2, .85, .75, '#5f7f3b')]);
  const bar = (x, y, z, w, h, d, c = '#2f3638') => ({ geo: at(new THREE.BoxGeometry(w, h, d), x, y, z), color: c });
  const fireG = merge([bar(0, .02, .62, 3.5, .06, 1.15), ...[-1.72, 1.72].flatMap(x => [bar(x, .5, 1.17, .05, 1, .05), bar(x, .98, .62, .05, .05, 1.15)]), ...[-1.15, -.58, 0, .58, 1.15].map(x => bar(x, .5, 1.17, .03, 1, .03)), bar(0, .98, 1.17, 3.5, .05, .05), bar(0, .5, 1.17, 3.5, .03, .03), ...[-.25, .25].map(o => ({ geo: (() => { const g = new THREE.BoxGeometry(.05, 4.0, .06); g.rotateZ(.62); g.translate(-.3, 1.72, .62 + o); return g; })(), color: '#2f3638' })), ...Array.from({ length: 8 }, (_, k) => bar(.80 - k * .30, .25 + k * .42, .62, .22, .04, .5, '#3c4446'))]);
  const lampG = merge([{ geo: at(new THREE.CylinderGeometry(.07, .11, 6, 6), 0, 3, 0), color: '#30383a' }, { geo: at(new THREE.BoxGeometry(1.9, .09, .09), .9, 5.95, 0), color: '#30383a' }, { geo: at(new THREE.BoxGeometry(.7, .12, .26), 1.7, 5.9, 0), color: '#3b4547' }]);
  const glowG = at(new THREE.BoxGeometry(.56, .05, .2), 1.7, 5.82, 0), glowM = new THREE.MeshStandardMaterial({ color: '#ffe2b0', emissive: '#ffd49a', emissiveIntensity: 2.2 }), leafM = std({ vertexColors: true, roughness: .9 });
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ geo: at(new THREE.BoxGeometry(.16, 2.4, .16), a, 1.2, b), color: '#4b4541' }));
  const tankG = merge([...legs, { geo: at(new THREE.CylinderGeometry(1.6, 1.7, 3.2, 12), 0, 4, 0), color: '#94704f' }, { geo: at(new THREE.CylinderGeometry(1.73, 1.73, .12, 12), 0, 3.2, 0), color: '#4b4541' }, { geo: at(new THREE.CylinderGeometry(1.73, 1.73, .12, 12), 0, 4.8, 0), color: '#4b4541' }, { geo: at(new THREE.ConeGeometry(1.85, 1.3, 12), 0, 6.2, 0), color: '#6d6158' }]);
  const ventG = merge([{ geo: at(new THREE.BoxGeometry(1.1, .8, 1.1), 0, .4, 0), color: '#a5a8a6' }, { geo: at(new THREE.CylinderGeometry(.38, .38, .12, 10), 0, .84, 0), color: '#4c5254' }]);
  const paintM = std({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }); paintM.onBeforeCompile = sh => { sh.vertexShader = VERT(sh.vertexShader); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying vec3 vWn; float hh(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.17); } float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>\n{ vec2 q=vWp.xz; float w=fwidth(q.x)+fwidth(q.y), n=nn(q*1.3)*.45+nn(q*7.)*.35+nn(q*23.)*.20, k=mix(.30,smoothstep(.50,.66,n),1.-smoothstep(.03,.4,w)); diffuseColor.rgb=mix(diffuseColor.rgb*(.80+.25*nn(q*.4)),vec3(.075,.077,.082),k*.85); }`); };
  const wht = col('#b2afa4'), yel = col('#e0a93a'), flat = (x, z, w, d, c) => paint.quad([x - w / 2, .025, z + d / 2], [x + w / 2, .025, z + d / 2], [x + w / 2, .025, z - d / 2], [x - w / 2, .025, z - d / 2], [0, 1, 0], 1, 1, c);

  // ---- blocks, three by three to a chunk
  const cross = (i, j) => i >= -NX && i < NX && j >= -NZ ? (50 + i) * 4096 + 50 + j : 0;
  const CH = 3, tints = ['#ffffff', '#e8f0c8', '#cfe3b4', '#ffe9b8', '#dfe8d8'];
  // a piece of the town: collect, then turn into a few meshes that can be switched off together
  const now = {}, begin = () => { fac = new Batch().style(0); shop = new Batch(); cloth = new Batch(); blade = new Batch(); pool = new Batch(); now.at = null; plain = new Batch(); paint = new Batch(); trees = []; lamps = []; tanks = []; vents = []; fires = []; return Object.assign(now, { fac, shop, plain, paint, tanks, vents, fires, trees, lamps, signals: [], benches: [], hydr: [], group: new THREE.Group(), detail: new THREE.Group(), t0: tiers.length, b0: blocks.length }); };
  function* fin(x, z, o = {}) {
    const { signals, benches, hydr, group, detail, t0, b0 } = now, street = new Batch(), put = (g, b, m, c) => { const e = b.mesh(m, c); lean(e.geometry); g.add(e); };
    if (fac.p.length) { put(group, fac, facM); yield; } if (shop.p.length) put(group, shop, shopMat); if (cloth.p.length) put(detail, cloth, clothM); if (blade.p.length) put(detail, blade, bladeM); if (pool.p.length) { put(detail, pool, poolM, false); detail.children.at(-1).receiveShadow = false; detail.children.at(-1).renderOrder = 1; } for (const o of tanks) plain.add(tankG, o.x, o.y, o.z, 0, o.s); if (plain.p.length) { put(group, plain, paveM); yield; } if (paint.p.length) put(detail, paint, paintM, false);
    // everything small that stands on the street is one mesh
    const soft = trees.some(t => Math.abs(t.x - 52) < 125 && Math.abs(t.z - 122) < 105); let n = 0, crown = null, trunk = null; for (const [g, L] of [[trunkG, soft ? [] : trees], [signalG, signals], [benchG, benches], [hydrG, hydr], [lampG, lamps], [ventG, vents]]) for (const o of L) { street.add(g, o.x, o.y || 0, o.z, o.r || 0, o.s || 1); if (++n % 60 === 0) yield; } if (street.p.length) { put(detail, street, vc); yield; } const sl = lampsOf(signals); if (sl) detail.add(sl);
    if (trees.length) { const cr = instanced(detail, crownG, crownM, trees, true, true); cr.receiveShadow = false; if (soft) { crown = cr; trunk = instanced(detail, trunkG, vc, trees, false, true); } } hydr.forEach(t => solid(t.x, t.y, t.z, .34, .7, .34, K.pole)); for (const t of trees) { t.col = solid(t.x, t.y, t.z, .32, 2.8 * t.s, .32, K.pole); if (++n % 60 === 0) yield; }
    if (lamps.length) instanced(detail, glowG, glowM, lamps, false, true).castShadow = false; lamps.forEach(t => solid(t.x, t.y, t.z, .2, 6, .2, K.pole));
    if (fires.length) instanced(detail, fireG, vc, fires, false, true);
    group.add(detail); const C = { x, z, group, detail, rad: 170, own: tiers.slice(t0), blk: blocks.slice(b0), trees: trees.slice(), crown, trunk, lamps: lamps.filter(t => !t.std).map(t => [t.x + Math.cos(t.r || 0) * 1.7, (t.y || 0) + 5.77, t.z - Math.sin(t.r || 0) * 1.7]), ...o }; scene.add(group); chunks.push(C); return C;
  }
  const finish = (x, z, o) => { const g = fin(x, z, o); for (;;) { const s = g.next(); if (s.done) return s.value; } };
  for (let ci = -NX; ci <= NX; ci += CH) for (let cj = -NZ; cj <= NZ; cj += CH) {
    const { signals, benches, hydr, group } = begin();
    const i1 = Math.min(NX, ci + CH - 1), j1 = Math.min(NZ, cj + CH - 1);
    for (let i = ci; i <= i1; i++) for (let j = cj; j <= j1; j++) {
      const cx = i * SX, cz = j * SZ, D = district(i, j), park = D === 'park', land = landAt[i + ',' + j]; const B = { i, j, x: cx, z: cz, park, d: D, land, h: 0 }; blocks.push(B); now.at = B;
      plain.box(cx, 0, cz, BW, .18, BD, col(park ? '#a49c8c' : D === 'port' ? '#98948b' : '#b1aca2')); solid(cx, 0, cz, BW, .18, BD, K.ground, .9);
      for (const sx of [-1, 1]) for (let k = -2; k <= 2; k++) { const o = { x: cx + sx * (BW / 2 - 1), y: .18, z: cz + k * 13 }; if (k % 2) lamps.push({ ...o, std: 1, r: sx > 0 ? 0 : Math.PI }); else if (D !== 'port') trees.push({ ...o, s: .95 + r() * .5, r: r() * 6, c: tints[(r() * 5) | 0] }); }
      for (const [sx, sz] of [[1, 1], [-1, -1]]) signals.push({ x: cx + sx * (BW / 2 - .7), y: .18, z: cz + sz * (BD / 2 - .7), r: sx > 0 ? 0 : Math.PI, k: cross(sx > 0 ? i : i - 1, sz > 0 ? j : j - 1) }); hydr.push({ x: cx + (BW / 2 - 1.1) * (r() < .5 ? 1 : -1), y: .18, z: cz + 6 + r() * 5 }); if (D !== 'port') for (const sx of [-1, 1]) if (r() < .7) benches.push({ x: cx + sx * (BW / 2 - 1.5), y: .18, z: cz - 7 + r() * 3, r: sx > 0 ? -Math.PI / 2 : Math.PI / 2 });
      if (park) {
        plain.box(cx, .18, cz, BW - 12, .05, BD - 12, col('#6f8f4e')); plain.box(cx, .2, cz, 4, .06, BD - 12, col('#c9bca0')); plain.box(cx, .2, cz, BW - 12, .06, 4, col('#c9bca0'));
        for (let k = 0; k < 24; k++) { const x = (r() - .5) * (BW - 20), z = (r() - .5) * (BD - 18); if (land ? Math.abs(x) > 24 || Math.abs(z) > 18 : Math.abs(x) > 5 && Math.abs(z) > 5) trees.push({ x: cx + x, y: .2, z: cz + z, s: 1.2 + r() * 1.3, r: r() * 6, c: tints[(r() * 5) | 0] }); }
      }
      if (land) { const keepR = rr; if (land === 'police') rr = rng(4242); landmark(land, cx, cz, group); rr = keepR; B.h = LAND[land].at[1]; } else if (!park) {
        const dc = Math.hypot(i / NX, j / NZ);
        for (const row of [-1, 1]) {
          const n = D === 'old' ? 4 + (r() * 2 | 0) : D === 'port' ? 1 + (r() * 2 | 0) : 2 + (r() * 2 | 0), W = BW - WALK * 2, Dp = (BD - WALK * 2) / 2; let x0 = cx - W / 2; const cut = Array.from({ length: n }, () => .7 + r() * .6), sum = cut.reduce((a, b) => a + b);
          for (const c of cut) { const w = W * c / sum, h = height(D, dc), t = .86 + r() * .28; tower(x0 + w / 2, cz + row * Dp / 2, w - .05, Dp - .05, h, palette(D, h), [t, t * (.97 + r() * .05), t * (.95 + r() * .07)], h > 85 ? [[.52, 0], [.80, 3.2], [1, 6.6]] : h > 48 ? [[.68, 0], [1, 3]] : [[1, 0]], row, D); x0 += w; B.h = Math.max(B.h, h); }
        }
      }
      if (i < NX) { const x = (i + .5) * SX; for (const o of [-.16, .16]) flat(x + o, cz, .12, BD - 8, yel); for (const o of [-5.5, 5.5]) for (let k = -3; k <= 3; k++) flat(x + o, cz + k * 8, .14, 3.4, wht); for (const s of [-1, 1]) for (let k = 0; k < 9; k++) flat(x - 9.6 + k * 2.4, cz + s * (BD / 2 - 2), 1.1, 3, wht); }
      if (j < NZ) for (let k = -4; k <= 4; k++) flat(cx + k * 8, (j + .5) * SZ, 3.4, .14, wht);
    }
    finish((ci + i1) / 2 * SX, (cj + j1) / 2 * SZ);
  }

  // ---- island, river, bridge
  const noise = canvas(256, 256, g => { g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 5000; i++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.09)'; g.fillRect(r() * 256, r() * 256, 2, 2); } }); noise.repeat.set(280, 280);
  const roadM = std({ color: '#56585c', roughness: .95, map: noise }); roadM.onBeforeCompile = sh => { sh.vertexShader = VERT(sh.vertexShader); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying vec3 vWn; float gWet; float hh(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.17); } float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`).replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q=vWp.xz; float w=fwidth(q.x)+fwidth(q.y), nr=1.-smoothstep(.03,.5,w); float a=nn(q*.21), b=nn(q*vec2(1.7,.12)); float s=.86+.26*a+.10*(b-.5); float cr=abs(nn(q*.55+nn(q*1.9)*1.3)-.5); s*=1.-.17*(1.-smoothstep(.004,.018,cr))*nr*step(.45,nn(q*.07+5.)); vec2 pc=floor(q/9.), pf=fract(q/9.); float pt=step(.80,hh(pc))*step(.2,pf.x)*step(pf.x,.62)*step(.3,pf.y)*step(pf.y,.78); s*=1.-.16*pt; vec2 mc=floor(q/26.), mf=(fract(q/26.)-.5)*26.; float md=length(mf-vec2(hh(mc)*9.-4.,hh(mc+7.)*9.-4.)); s*=1.-.45*(1.-smoothstep(.40,.43,md))*nr; s*=1.+.05*(hh(floor(q*22.))-.5)*nr*2.; if(abs(q.x)<1095.&&q.y>-1140.){ vec2 o=abs(q-(floor(q/vec2(104.,78.))+.5)*vec2(104.,78.)); float ln=o.x<11.?abs(o.x-(o.x<5.5?2.75:8.25)):o.y<4.6?abs(o.y-2.3):9.; float tr=1.-smoothstep(.10,.46,abs(ln-.82)), al=o.x<11.?q.y:q.x; s*=1.-.13*tr*(.6+.6*nn(vec2(al*.05,ln)))*(1.-smoothstep(.2,1.2,w)); s*=1.-.30*(1.-smoothstep(.0,.42,ln))*smoothstep(.55,.80,nn(vec2(al*.35,ln*2.+3.)))*nr; } diffuseColor.rgb*=s; gWet=smoothstep(.52,.62,nn(q*.16+3.)); }`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if(roughness<.5) roughnessFactor=mix(roughnessFactor,.04,gWet);`); };
  const plate = (x0, x1, z0, z1, y = 0) => { const w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(w, d), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / 2240, u.getY(i) * d / 2240); const m = new THREE.Mesh(g, roadM); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); return m; };
  const ground = plate(-LX, LX, -LZ, ZN), gaps = x => BRIDGES.filter(b => Math.abs(b.x0 - x) < 9 || Math.abs(b.x1 - x) < 9).map(b => b.z);
  plain = new Batch(); fac = new Batch().style(0);
  // a wall by the water with openings for the bridges: up = the wall runs along z
  const quay = (up, at, a, b, cut = []) => { const L = [a]; for (const c of cut.filter(c => c > a && c < b).sort((p, q) => p - q)) L.push(c - 10.5, c + 10.5); L.push(b); for (let i = 0; i < L.length; i += 2) { const m = (L[i] + L[i + 1]) / 2, l = L[i + 1] - L[i], [x, z, w, d] = up ? [at, m, 1.2, l] : [m, at, l, 1.2]; plain.box(x, -7, z, w, 7.9, d, col('#8c877c')); solid(x, 0, z, w, .9, d, K.pole); } for (const c of cut) plain.box(up ? at : c, -7, up ? c : at, up ? 1.2 : 21, 6.98, up ? 21 : 1.2, col('#8c877c')); };
  quay(0, .6 - LZ, -LX, LX); quay(0, ZN - .6, -LX, LX); quay(1, .6 - LX, -LZ, ZN, gaps(-LX)); quay(1, LX - .6, -LZ, ZN, gaps(LX));
  const bx = LX + BRL / 2; plain.box(bx, -1.2, BRZ, BRL + 4, 1.2, 20, col('#6a6d70')); solid(bx, -1.2, BRZ, BRL + 4, 1.2, 20, K.ground, .9); for (const s of [-1, 1]) { plain.box(bx, 0, BRZ + s * 9.7, BRL, 1.1, .5, col('#5f7f86')); solid(bx, 0, BRZ + s * 9.7, BRL, 1.1, .5, K.pole); }
  for (const tx of [LX + 120, LX + BRL - 120]) { for (const s of [-1, 1]) { plain.box(tx, -6, BRZ + s * 11, 7, 98, 4, col('#5f8890')); solid(tx, -6, BRZ + s * 11, 7, 98, 4, K.building); } for (const y of [24, 56, 86]) { plain.box(tx, y, BRZ, 5, 5, 20, col('#5f8890')); solid(tx, y, BRZ, 5, 5, 20, K.building); } }
  const cable = x => { const a = LX + 120, b = LX + BRL - 120; if (x < a) return 4 + (x - LX) / 120 * 86; if (x > b) return 4 + (LX + BRL - x) / 120 * 86; const t = (x - (a + b) / 2) / ((b - a) / 2); return 12 + 78 * t * t; };
  for (let x = LX; x < LX + BRL; x += 8) for (const s of [-1, 1]) { const y0 = cable(x), y1 = cable(x + 8), n = Math.ceil(Math.abs(y1 - y0) / 3) + 1; for (let k = 0; k < n; k++) plain.box(x + 8 * (k + .5) / n, y0 + (y1 - y0) * (k + .5) / n - .35, BRZ + s * 11, 8 / n + .1, .8 + Math.abs(y1 - y0) / n, .7, col('#7fa6ad')); plain.box(x, 0, BRZ + s * 10.4, .16, y0, .16, col('#9fbcc0')); }
  places.bridge = { id: 'bridge', name: 'Большой мост', x: LX + 120, y: 91.2, z: BRZ };
  scene.add(plain.mesh(paveM));
  for (let k = 0; k < 420; k++) { const a = k / 420 * Math.PI * 2, R = 2050 + r() * 700, z = Math.sin(a) * R, h = 24 + r() * r() * 170; if (z < -1150) continue; r(); r(); r(); void h; }                    // (the same dice as before, or the old town would change)

  // ---- elevated metro: a loop above the avenues, platforms and running trains
  const line = (X, Z, Z0, names, ends, id0) => {
    const R = 14, H = 9.2, a = 2 * (X - R), b = 2 * (Z - R), c = Math.PI * R / 2, L = 2 * (a + b) + 4 * c, tr = [];
    const legs2 = [[-X + R, -Z, 1, 0, a], [X, -Z + R, 0, 1, b], [X - R, Z, -1, 0, a], [-X, Z - R, 0, -1, b]];
    const at2 = (s, o = {}) => { s = ((s % L) + L) % L; for (const [x, z0, dx, dz, l] of legs2) { const z = z0 + Z0; if (s < l) { o.x = x + dx * s; o.z = z + dz * s; o.yaw = Math.atan2(dx, dz); o.dx = dx; o.dz = dz; o.turn = false; return o; } s -= l; if (s < c) { const t = s / R, ex = x + dx * l, ez = z + dz * l, nx = -dz, nz = dx; o.x = ex + dx * Math.sin(t) * R + nx * (1 - Math.cos(t)) * R; o.z = ez + dz * Math.sin(t) * R + nz * (1 - Math.cos(t)) * R; o.dx = dx * Math.cos(t) + nx * Math.sin(t); o.dz = dz * Math.cos(t) + nz * Math.sin(t); o.yaw = Math.atan2(o.dx, o.dz); o.turn = true; return o; } s -= c; } return at2(0, o); };
    const seg = [], pil = [], step = 6.5, n = Math.round(L / step), sl = L / n, o = {}; for (let k = 0; k < n; k++) { at2((k + .5) * sl, o); seg.push({ x: o.x, y: H, z: o.z, r: o.yaw }); solid(o.x, H - .9, o.z, 5.4, .9, sl + .3, K.metro, .8, o.yaw); if (k % 4 === 0 && !o.turn) { pil.push({ x: o.x, z: o.z, r: o.yaw }); solid(o.x, 0, o.z, 1, H - .9, 1, K.pole); } }
    const railG = merge([{ geo: at(new THREE.BoxGeometry(5.4, .5, sl + .08), 0, -.3, 0), color: '#4c5a5c' }, ...[-2.55, 2.55].map(x => ({ geo: at(new THREE.BoxGeometry(.3, 1.1, sl + .08), x, -.5, 0), color: '#3d6a66' })), ...[-.75, .75].map(x => ({ geo: at(new THREE.BoxGeometry(.12, .14, sl + .08), x, .05, 0), color: '#a9b0b0' })), ...[-2, 0, 2].map(z => ({ geo: at(new THREE.BoxGeometry(2.6, .08, .3), 0, 0, z), color: '#6b5442' }))]);
    instanced(scene, railG, vc, seg); instanced(scene, merge([{ geo: at(new THREE.BoxGeometry(.9, H - .8, .9), 0, (H - .8) / 2, 0), color: '#3d6a66' }, { geo: at(new THREE.BoxGeometry(5, .7, .8), 0, H - 1.1, 0), color: '#3d6a66' }]), vc, pil);
    const stops = ends(a, b, c), sp = new Batch(), grp = new THREE.Group();
    stops.forEach((s, k) => { at2(s, o); const rx = -o.dz, rz = o.dx, hor = Math.abs(o.dx) > .5, px = o.x + rx * 4.6, pz = o.z + rz * 4.6, w = hor ? 46 : 3.6, d = hor ? 3.6 : 46; sp.box(px, H - .2, pz, w, .5, d, col('#b8b2a4')); solid(px, H - .2, pz, w, .5, d, K.metro, .8); sp.box(px, H + 4, pz, w * (hor ? .8 : 1.1), .3, d * (hor ? 1.1 : .8), col('#2f6b66')); solid(px, H + 4, pz, w * (hor ? .8 : 1.1), .3, d * (hor ? 1.1 : .8), K.metro, .8); for (const t of [-.32, 0, .32]) { sp.box(px + (hor ? 46 * t : 0), H + .3, pz + (hor ? 0 : 46 * t), .3, 3.8, .3, col('#24413f')); sp.box(px + (hor ? 46 * t : 0), 0, pz + (hor ? 0 : 46 * t), .7, H - .2, .7, col('#3d6a66')); }
      const tex = signTex('М  ' + names[k], '#ffffff', '#1c6f68'); for (const f of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.5), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .5 })); m.position.set(px, H + 5.1, pz); m.rotation.y = (hor ? 0 : Math.PI / 2) + f; m.translateZ(.06); grp.add(m); } k += id0; places['metro' + k] = { id: 'metro' + k, name: 'Метро «' + names[k - id0] + '»', x: px, y: H + 4.3, z: pz, metro: true }; });
    grp.add(sp.mesh(vc)); scene.add(grp);
    const CARL = 15.4, win = []; for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) win.push({ geo: at(new THREE.BoxGeometry(.06, 1.1, 1.5), s * 1.43, 2.3, k * 2.05), color: '#ffe9b8' });
    const carG = merge([{ geo: at(new THREE.BoxGeometry(2.8, 2.7, CARL), 0, 1.95, 0), color: '#c7d0d0' }, { geo: at(new THREE.BoxGeometry(2.86, .45, CARL + .02), 0, 1.15, 0), color: '#1f9a8e' }, { geo: at(new THREE.BoxGeometry(2.5, .22, CARL - .4), 0, 3.4, 0), color: '#8d989a' }, { geo: at(new THREE.BoxGeometry(2.2, .5, CARL - 2), 0, .4, 0), color: '#2a3032' }, ...[-1, 1].flatMap(s => [{ geo: at(new THREE.BoxGeometry(1.9, .9, .06), 0, 2.4, s * (CARL / 2 + .01)), color: '#22323a' }, { geo: at(new THREE.BoxGeometry(.4, .25, .08), .9, 1.2, s * (CARL / 2 + .02)), color: '#fff3cf' }]), ...win]);
    const NT = 3, NC = 4, cars = new THREE.InstancedMesh(carG, std({ vertexColors: true, roughness: .4, metalness: .2 }), NT * NC); cars.castShadow = cars.receiveShadow = true; cars.frustumCulled = false; cars.customDepthMaterial = DEPTH.inst; scene.add(cars);
    for (let t = 0; t < NT; t++) { const T = { s: L * t / NT + 40, v: 14, wait: 0, cars: [] }; for (let k = 0; k < NC; k++) { const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); const cc = world.createCollider(RAPIER.ColliderDesc.cuboid(1.42, 1.72, CARL / 2).setTranslation(0, 1.85, 0).setFriction(.9).setCollisionGroups(groups(G.CAR, 0xffff)), body); info.set(cc.handle, { kind: 'train' }); T.cars.push({ body, x: 0, z: 0, yaw: 0, vel: new THREE.Vector3() }); } tr.push(T); }
    let first = true; const step2 = dt => { tr.forEach((T, ti) => {
      if (T.wait > 0) { T.wait -= dt; T.v = 0; } else { let gap = 1e9; for (const s of stops) { const g = ((s + 24 - T.s) % L + L) % L; if (g < gap) gap = g; } const tgt = T.skip > 0 ? 17 : Math.max(1.4, Math.min(17, Math.sqrt(gap * 3.4))); T.skip = Math.max(0, (T.skip || 0) - dt); T.v += Math.max(-9 * dt, Math.min(3 * dt, tgt - T.v)); if (gap < .5 && !T.skip) { T.wait = 6; T.skip = 5; } }
      T.s += T.v * dt; T.cars.forEach((c, k) => { at2(T.s - k * (CARL + .8), o); const px = c.x, pz = c.z; c.x = o.x; c.z = o.z; c.yaw = o.yaw; c.vel.set(o.dx * T.v, 0, o.dz * T.v); const Q = { x: 0, y: Math.sin(o.yaw / 2), z: 0, w: Math.cos(o.yaw / 2) }; if (first) { c.body.setTranslation({ x: o.x, y: H + .12, z: o.z }, true); c.body.setRotation(Q, true); } else { c.body.setNextKinematicTranslation({ x: o.x, y: H + .12, z: o.z }); c.body.setNextKinematicRotation(Q); } }); }); first = false; }; step2(0);
    const draw = back => { tr.forEach((T, ti) => T.cars.forEach((c, k) => { at2(T.s - T.v * back - k * (CARL + .8), o); M.compose(p0.set(o.x, H + .12, o.z), q.setFromAxisAngle(Y, o.yaw), one); cars.setMatrixAt(ti * NC + k, M); })); cars.instanceMatrix.needsUpdate = true; }; draw(0);
    return { trains: tr, step: step2, draw, at: at2, L, H, X, Z, Z0 };
  }, lineA = line(4.5 * SX, 7.5 * SZ, 0, ['Южная', 'Портовая', 'Стеклянная', 'Мостовая', 'Больничная', 'Вокзальная', 'Кирпичная', 'Часовая'], (a, b, c) => [a * .25, a * .75, a + c + b * .2, a + c + b * .55, a + c + b * .85, a + b + 2 * c + a * .5, 2 * a + b + 3 * c + b * .3, 2 * a + b + 3 * c + b * .7], 0), lineB = line(3.5 * SX, 21 * SZ, 37.5 * SZ, ['Площадь огней', 'Музейная', 'Садовая', 'Янтарная', 'Гарлем', 'Соборная', 'Озёрная', 'Западная'], (a, b, c) => [a * .5, a + c + b * .23, a + c + b * .5, a + c + b * .8, a + b + 2 * c + a * .5, 2 * a + b + 3 * c + b * .25, 2 * a + b + 3 * c + b * .55, 2 * a + b + 3 * c + b * .85], 8);
  const metro = { ...lineA, lines: [lineA, lineB], trains: [...lineA.trains, ...lineB.trains], step: dt => { lineA.step(dt); lineB.step(dt); }, draw: b => { lineA.draw(b); lineB.draw(b); } };

  let land = null;
  // ---- the other side of the river, the beach, the sea
  const hull = (pts, tag, fr = .8) => { const D = RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flat())); if (!D) return null; const c = keep(world.createCollider(D.setFriction(fr).setCollisionGroups(groups(G.WORLD, 0xffff)))); info.set(c.handle, tag); { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, , z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } rest(c, (x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2); } return c; };
  const collide = (body, x, y, z, ox, oy, oz, tag) => { const c = world.createCollider(RAPIER.ColliderDesc.cuboid(x, y, z).setTranslation(ox, oy, oz).setFriction(.9).setCollisionGroups(groups(G.CAR, 0xffff)), body); info.set(c.handle, tag); return c; };
  const shape = (D, tag) => { const c = keep(world.createCollider(D.setCollisionGroups(groups(G.WORLD, 0xffff)))); info.set(c.handle, tag); return c; };
  const shore = buildShore({ scene, world, r, solid, hull, collide, shape, once, K, begin, finish, fin, now, tower, col, flat, blocks, roofs, places, signTex, roadM, std, statue: opt.statue }), sea = shore.sea;

  // ---- a giant foot: the trees under it lie down, and stand again when he is gone
  const felled = [], fM = new THREE.Matrix4(), fQ = new THREE.Quaternion(), fE = new THREE.Euler(), fP = new THREE.Vector3(), fS = new THREE.Vector3();
  const crush = (x, z, r) => { for (const C of chunks) { if (!C.crown) continue; let hit = false; C.trees.forEach((t, i) => { const dx = t.x - x, dz = t.z - z; if (t.flat || Math.hypot(dx, dz) > r) return; t.flat = hit = true; const m = new THREE.Matrix4(), q = new THREE.Matrix4(), a = Math.atan2(dx || .01, dz), s = t.s; C.crown.getMatrixAt(i, m); C.trunk.getMatrixAt(i, q); felled.push({ C, i, t, m, q, p: { ...t.col.translation() } });
    C.crown.setMatrixAt(i, fM.compose(fP.set(t.x + Math.sin(a) * 2.6 * s, t.y + .02, t.z + Math.cos(a) * 2.6 * s), fQ.setFromEuler(fE.set(0, t.r, 0, 'YXZ')), fS.set(s * 1.3, s * .13, s * 1.3))); C.trunk.setMatrixAt(i, fM.compose(fP.set(t.x, t.y + .12, t.z), fQ.setFromEuler(fE.set(Math.PI / 2 - .04, a, 0, 'YXZ')), fS.set(s, s, s))); t.col.setTranslation({ x: t.x, y: -90, z: t.z }); }); if (hit) C.crown.instanceMatrix.needsUpdate = C.trunk.instanceMatrix.needsUpdate = true; } };
  const uncrush = () => { for (const o of felled) { o.t.flat = false; o.C.crown.setMatrixAt(o.i, o.m); o.C.trunk.setMatrixAt(o.i, o.q); o.C.crown.instanceMatrix.needsUpdate = o.C.trunk.instanceMatrix.needsUpdate = true; o.t.col.setTranslation(o.p); } felled.length = 0; };
  // ---- traffic lives around the player: avenues and streets with traffic lights, parked cars along the streets
  const still = roofs.slice(), drop = c => { c.bed?.S.delete(c); info.delete(c.handle); world.removeCollider(c, false); };
  // new land: ground, quays, bridges
  for (const [x0, x1, z0, z1] of [[shore.EX1, E1, shore.EZ0, EZ2], [EX0, shore.EX1, shore.EZ1, EZ2], [W1, W0, shore.EZ0, WZ2]]) { plate(x0, x1, z0, z1); solid((x0 + x1) / 2, -8, (z0 + z1) / 2, x1 - x0, 8, z1 - z0, K.ground, .9); }
  plain = new Batch(); quay(1, EX0 + .6, shore.EZ0, EZ2, [...gaps(EX0), 2487]); quay(0, EZ2 - .6, EX0, E1); quay(1, E1 - .6, shore.EZ0, EZ2); quay(0, shore.EZ0 + .6, shore.EX1, E1); quay(1, W0 - .6, shore.EZ0, WZ2, gaps(W0)); quay(1, W1 + .6, shore.EZ0, WZ2); quay(0, WZ2 - .6, W1, W0); quay(0, shore.EZ0 + .6, W1, W0); scene.add(plain.mesh(paveM));
  land = buildLand({ scene, world, info, r, reseed, record: L => { rec = L; }, solid, hull, collide, shape, K, begin, fin, now, tower, mass, col, flat, blocks, chunks, roofs, tiers, places, landmark, landAt, LAND, shore, own: shore.own, quality: opt.quality ?? 1, drop, facOwn: facM.own, signTex, once, cross }); bridges({ solid, hull, K, places, scene, skin: shore.skin, kit: shore.kit }, BRIDGES);
  const lanes = land.lanes;
  const light = (ax, k) => { const t = (CT.uT.value + phase(k)) % 26; return ax ? (t < 14.2 ? 2 : t < 22.6 ? 0 : t < 24.6 ? 1 : 2) : t < 11.2 ? 0 : t < 13.2 ? 1 : 2; };
  const parking = (hx, hz) => { const ci = Math.round(hx / SX), cj = Math.round(hz / SZ - .5), want = []; for (let j = cj - 3; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) if (Math.abs(i) <= NX && j >= -NZ && (j < NZ || land.open(i, j) && land.open(i, j + 1))) for (const s of [-1, 1]) for (let n = -3; n <= 3; n++) if (hash(i, j, n * 2 + s, seed) < .5) want.push([i * SX + n * 9.6 + (hash(i, j, n, seed + 3) - .5) * 1.2, (j + .5) * SZ + s * 6.75, s * Math.PI / 2, `${i},${j},${s},${n}`]); want.push(...shore.parking(hx, hz), ...land.parking(hx, hz)); return want; };
  const traffic = new Traffic({ scene, world, info, lanes, parking, light, crossAt, quality: opt.quality ?? 1, seed }), cars = traffic.cars, throwCar = (c, v, spin) => traffic.throwCar(c, v, spin), carModel = (c, k) => traffic.ghost(c, k);

  // ---- loose props with real physics, recycled around the player
  const props = [], kinds = [
    { n: 60, geo: new THREE.BoxGeometry(.6, .5, .5), mat: std({ color: '#b98b57' }), shape: () => RAPIER.ColliderDesc.cuboid(.3, .25, .25), h: .25, dens: 60 },
    { n: 40, geo: merge([{ geo: new THREE.CylinderGeometry(.3, .25, .85, 14), color: '#3e5a52' }, { geo: at(new THREE.CylinderGeometry(.33, .33, .07, 14), 0, .42, 0), color: '#26352f' }]), mat: vc, shape: () => RAPIER.ColliderDesc.cylinder(.43, .3), h: .44, dens: 90 },
    { n: 40, geo: merge([{ geo: new THREE.ConeGeometry(.2, .62, 14), color: '#ee7b22' }, { geo: at(new THREE.BoxGeometry(.46, .05, .46), 0, -.32, 0), color: '#2b2f31' }]), mat: vc, shape: () => RAPIER.ColliderDesc.cone(.33, .22), h: .35, dens: 50 },
  ];
  const nearBlock = (x, z, d0, d1) => shore.inside(x, z, 40) && z < -900 || z < -LZ - 200 && x > 900 ? shore.nearBlock(x, z, d0, d1) : land.any(x, z, d0, d1) || (x > EX0 - 300 ? shore.nearBlock(x, z, d0, d1) : blocks[0]);
  const scatter = (o, x, z, d0, d1) => { let b = nearBlock(x, z, d0, d1); for (let k = 0; k < 5 && b.kind === 'cpark'; k++) b = nearBlock(x, z, d0, d1); const onX = Math.random() < .5, s = Math.random() < .5 ? -1 : 1, BW = b.w || 82, BD = b.l || 62, X = b.x + (onX ? (Math.random() - .5) * (BW - 8) : s * (BW / 2 - 4.4)), Z = b.z + (onX ? s * (BD / 2 - 4.4) : (Math.random() - .5) * (BD - 8)); o.body.setTranslation({ x: X, y: .2 + o.h + land.level(X, Z), z: Z }, true); o.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); o.body.setLinvel({ x: 0, y: 0, z: 0 }, true); o.body.setAngvel({ x: 0, y: 0, z: 0 }, true); };
  for (const k of kinds) {
    const mesh = instanced(scene, k.geo, k.mat, Array.from({ length: k.n }, () => ({ x: 0, y: -50, z: 0 })));
    for (let i = 0; i < k.n; i++) { const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 300, 0).setAngularDamping(.6).setLinearDamping(.12)); world.createCollider(k.shape().setDensity(k.dens).setFriction(.7).setRestitution(.18).setCollisionGroups(groups(G.PROP, 0xffff)), body); props.push({ body, mesh, i, h: k.h, prop: true, fresh: true }); }
  }
  const updateProps = h => {
    for (const o of props) { if (o.indoor && !o.used) continue; const t = o.body.translation(); if (!o.indoor && (o.fresh || o.off || Math.hypot(t.x - h.x, t.z - h.z) > 280 || t.y < -2)) { const now = performance.now(); if (o.nap > now) continue; o.nap = 0; scatter(o, h.x, h.z, o.fresh ? 0 : 90, 230); o.fresh = false; const q = o.body.translation(), far = Math.hypot(q.x - h.x, q.z - h.z) > 290; if (far) o.nap = now + 900 + Math.random() * 900; if (far !== !!o.off) { o.off = far; o.body.setEnabled(!far); } } else if (o.body.isSleeping()) continue; const n = o.body.translation(), a = o.body.rotation(); M.compose(p0.set(n.x, n.y, n.z), q.set(a.x, a.y, a.z, a.w), one); o.mesh.setMatrixAt(o.i, M); o.mesh.instanceMatrix.needsUpdate = true; }
  };
  let tv = 0; const update = (dt, h, dv = view, fog = 3000) => { sea.update(dt, h); shore.draw(dt, h, U.lit.value); land.far.update(h, fog); if ((tv -= dt) > 0) return; tv = .2; if (LAMP[0]) { const L = []; for (const c of chunks) if (c.lamps?.length && Math.hypot(c.x - h.x, c.z - h.z) < c.rad + 95) L.push(...c.lamps); nearLamps(L, h, land.holes); } for (const c of chunks) { const d = Math.hypot(c.x - h.x, c.z - h.z) - c.rad; c.group.visible = d < dv; if (c.part) land.far.show(c.part, !c.group.visible); c.detail.visible = d < Math.min(dv, c.det || 330); if (c.hi) { c.hi.visible = d < 70; if (c.lo) c.lo.visible = d >= 70; } } };
  const lights = (v, day = 1) => { U.lit.value = v; U.day.value = day; CT.uLit.value = v; LAMP[0] = v > .5 ? (v - .5) * 270 : 0; bladeM.emissiveIntensity = .06 + v * .62; glowM.emissiveIntensity = 1.2 + v * 3; };
  const route = land.route;
  const near = (p, d0, d1, n, sd = 1, y0 = 0, y1 = 999, homes = false) => { const R = rng(seed * 7 + sd * 101), fit = o => { const d = Math.hypot(o.x - p.x, o.z - p.z); return d >= d0 && d <= d1 && o.w > 9 && o.d > 9 && o.y > y0 && o.y < y1 && !o.land && !!o.home === homes; }, out = []; let c = still.filter(fit); if (!c.length) c = roofs.filter(fit); while (out.length < n && c.length) { const o = c.splice((R() * c.length) | 0, 1)[0]; if (out.every(u => Math.hypot(u.x - o.x, u.z - o.z) > 26)) out.push(new THREE.Vector3(o.x, o.y, o.z + (o.d / 2 - 1.8))); } return out; };
  const roofAt = (x, z) => roofs.find(o => Math.abs(o.x - x) < o.w / 2 && Math.abs(o.z - z) < o.d / 2);
  return { crush, uncrush, info, tiers, solid, drop, ready: shopMat.ready, grass: land.grass, merge, crown: [crownG, crownM], carModel, ground, shore, sea, styles: STYLES, vc, blocks, cars, props, roofs, places, prison: land.stone, metro, route, near, roofAt, nearBlock, throwCar, traffic, land, old: (x, z) => Math.abs(x) <= LX && Math.abs(z) <= LZ || shore.inside(x, z, 40) || z < -LZ, level: land.level, water: land.lake, wake, prepare: (p, R) => { wake(p, null, true); land.prepare(p, R); }, stream: land.stream, dry: land.dry, free: p => { const q = p.clone(); for (let k = 0; k < 60; k++) { let hit = false; world.intersectionsWithShape({ x: q.x, y: q.y + .95, z: q.z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(.3), c => { hit = true; return false; }, undefined, groups(0xffff, G.WORLD)); if (!hit) return q; q.y += 4; } return q; }, updateProps, update, lights, LX, LZ, BRZ, BRL, district: (x, z) => { const d = land.name(x, z); return d && DISTRICTS[d] ? DISTRICTS[d][0] : d || shore.name(x, z); } };
}
