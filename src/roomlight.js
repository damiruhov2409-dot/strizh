// Light inside rooms. Every surface knows the room it belongs to: its walls, its lamps, the side with the windows.
// From that the shader gets dark corners, daylight that fades away from the window and lamps mirrored in the floor.
import * as THREE from 'three';
export const S = { paint: 1, herring: 2, laminate: 3, planks: 4, terrazzo: 5, marble: 6, checker: 7, tile: 8, oak: 9, longtile: 10, brick: 11, linen: 12, wool: 13, concrete: 14, ceiling: 15, paper: 16, asphalt: 17, pave: 18, pavers: 19, brick2: 20, brown: 21, sand: 22, bitumen: 23, tar: 24, plain: 25, metal: 26, glow: 0 };
const TILE = [2.2, 1.5, 2.2, 2, 1.5, 2.6, 1.8, 1.8, 1.2, 1.2, 1.5, .4, .5, 2.6, 1.2, .9, 4, 2.4, 1.6, 2.6, 1.8, 2.6, 3.2, 4], NEUTRAL = new Set([0, 8, 11, 12, 13, 15]);
export const U = { uSky: { value: new THREE.Color(1, 1, 1) }, uLamp: { value: new THREE.Color(1, .85, .66) }, uOut: { value: .05 }, uSurf: { value: null }, uSurfN: { value: null }, uTile: { value: TILE.map((t, i) => new THREE.Vector2(t, NEUTRAL.has(i) ? 1.36 : 1)) } };

export async function loadSurfaces(renderer) {
  const S0 = 512, C = 6, N = 24, one = async (url, srgb) => {
    const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = S0; c.height = S0; const g = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(S0 * S0 * 4 * N);
    for (let i = 0; i < N; i++) { g.drawImage(im, i % C * S0, (i / C | 0) * S0, S0, S0, 0, 0, S0, S0); d.set(g.getImageData(0, 0, S0, S0).data, i * S0 * S0 * 4); if (i % 6 === 5) await new Promise(r => setTimeout(r, 0)); }
    const t = new THREE.DataArrayTexture(d, S0, S0, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  }; [U.uSurf.value, U.uSurfN.value] = await Promise.all([one('./assets/surf_d.webp', true), one('./assets/surf_n.webp', false)]);
}

const LIGHT = `
uniform vec3 uSky, uLamp; uniform float uOut; flat varying vec4 vR; flat varying vec4 vS; varying vec3 vRP;
vec3 lampAt(vec3 P){ vec2 sz=vR.zw-vR.xy, n=max(vec2(1.),floor(sz/3.9+.5)), c=sz/n, i=floor(clamp((P.xz-vR.xy)/c,vec2(0.),n-.01)); return vec3(vR.x+(i.x+.5)*c.x,vS.y-.16,vR.y+(i.y+.5)*c.y); }
float lampK(){ return vS.w>3.5?vS.w-4.:vS.w; }
vec4 sides(){ float w=vS.z; return mod(floor(vec4(w,w*.5,w*.25,w*.125)+.001),2.); }
vec3 roomDiff(vec3 P, vec3 N, out float ao){
  vec3 lo=vec3(vR.x,vS.x,vR.y), hi=vec3(vR.z,vS.y,vR.w), a=max(P-lo,0.), b=max(hi-P,0.), m=1.-abs(N), oa=(.7*exp(-a*7.)+.3*exp(-a*1.8))*m, ob=(.7*exp(-b*7.)+.3*exp(-b*1.8))*m;
  ao=(1.-.40*oa.x)*(1.-.40*ob.x)*(1.-.46*oa.y)*(1.-.34*ob.y)*(1.-.40*oa.z)*(1.-.40*ob.z);
  vec3 L=lampAt(P)-P; float d2=dot(L,L), nl=dot(N,L)/sqrt(d2+.01); vec3 e=uLamp*lampK()*(1.15*max(nl,0.)/(1.+d2*.12)+.21+.05*N.y);
  vec4 D=vec4(b.z,a.z,b.x,a.x), fc=vec4(N.z,-N.z,N.x,-N.x)*.5+.5; e+=uSky*(dot(sides(),(.10+.90*fc*fc)/(1.+D*D*.11))+.07); return e/(1.+.30*max(e-.45,0.));
}
vec3 roomSpec(vec3 P, vec3 N, vec3 V, float rough, vec3 F0){
  vec3 lo=vec3(vR.x,vS.x,vR.y), hi=vec3(vR.z,vS.y,vR.w), r=reflect(V,N); r=mix(r,vec3(1e-4),lessThan(abs(r),vec3(1e-4))); vec3 tm=max((lo-P)/r,(hi-P)/r); float t=max(min(tm.x,min(tm.y,tm.z)),0.); vec3 H=P+r*t; float k=.03+rough*rough*(.25+t*.9); vec4 sd=sides();
  vec3 c=uLamp*lampK()*.23+uSky*(.05+.10*min(1.,dot(sd,vec4(1.)))); float win=0.;
  if(t==tm.y){ if(r.y>0.){ vec2 q=abs((H-lampAt(H)).xz); float l; if(vS.w>3.5) l=smoothstep(.62+k,.62-min(k,.6),q.x)*smoothstep(.17+k,.17-min(k,.16),q.y)*min(1.,.34/(.17+k)); else l=smoothstep(.24+k,.24-min(k,.23),length(q))*min(1.,.2/(.12+k*k*2.)); c+=uLamp*lampK()*9.*l; } }
  else { bool az=t==tm.z; float s=az?(r.z>0.?sd.x:sd.y):(r.x>0.?sd.z:sd.w); float u=fract(((az?H.x-vR.x:H.z-vR.y))/3.3); k=min(k,.45); win=s*smoothstep(.36+k*.5,.36-k*.5,abs(u-.5))*smoothstep(vS.x+.75-k,vS.x+.75+k,H.y)*smoothstep(vS.y-.25+k,vS.y-.25-k,H.y); c+=uSky*3.4*win; }
  float f=pow(1.-clamp(dot(-V,N),0.,1.),5.); vec3 F=F0+(max(vec3(1.-rough),F0)-F0)*f; return c*F*(1.-rough*rough*.92);
}`;
const APPLY = `#include <lights_fragment_end>
  { vec3 wn=inverseTransformDirection(normal,viewMatrix), vv=normalize(vRP-cameraPosition); float rao; vec3 re=roomDiff(vRP,wn,rao); reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*uOut+re*rao*diffuseColor.rgb*(1.-metalnessFactor);
    reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*uOut+roomSpec(vRP,wn,vv,roughnessFactor,mix(vec3(.04),diffuseColor.rgb,metalnessFactor))*rao; }`;
const noLamps = THREE.ShaderChunk.lights_fragment_begin.replace(/NUM_POINT_LIGHTS > 0/g, 'NUM_POINT_LIGHTS > 99');
export function roomShader(sh, inst) {
  for (const k of ['uSky', 'uLamp', 'uOut']) sh.uniforms[k] = U[k];
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aR; attribute vec4 aS; ${inst ? 'attribute vec4 aC; varying vec4 vC;' : ''} flat varying vec4 vR; flat varying vec4 vS; varying vec3 vRP;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vR=aR; vS=aS; ${inst ? 'vC=aC;' : ''} { vec4 rp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n rp=instanceMatrix*rp;\n#endif\n vRP=(modelMatrix*rp).xyz; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LIGHT + (inst ? '\nvarying vec4 vC;' : '')).replace('#include <lights_fragment_begin>', noLamps).replace('#include <lights_fragment_end>', APPLY);
  if (inst) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=vC.rgb;');
}
// one material for everything that is built from flat pieces: walls, floors, stairs
export function surfaceMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }); m.onBeforeCompile = sh => {
    roomShader(sh, false); for (const k of ['uSurf', 'uSurfN', 'uTile']) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL; flat varying float vL; flat varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=aL; vN0=normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uSurf, uSurfN; uniform vec2 uTile[24]; flat varying float vL; flat varying vec3 vN0;')
      .replace('#include <map_fragment>', `vec3 sT, sB, sN=normalize(vN0), an=abs(sN); vec2 sq; vec4 sd=vec4(1.), sn=vec4(.5,.5,.42,1.); int li=int(abs(vL)+.5)-1; if(an.y>.6){ sq=vec2(vRP.x,-vRP.z); sT=vec3(1.,0.,0.); sB=vec3(0.,0.,-1.); } else if(an.z>an.x){ sq=vRP.xy; sT=vec3(1.,0.,0.); sB=vec3(0.,1.,0.); } else { sq=vRP.zy; sT=vec3(0.,0.,1.); sB=vec3(0.,1.,0.); }
        if(vL<0.){ sq=sq.yx; vec3 s0=sT; sT=sB; sB=s0; } if(li>=0&&li<24){ sq/=uTile[li].x; sd=texture(uSurf,vec3(sq,float(li))); sd.rgb*=uTile[li].y; sn=texture(uSurfN,vec3(sq,float(li))); sn.b=mix(textureLod(uSurfN,vec3(sq,float(li)),6.).b,sn.b,.4); if(li==0){ sd.rgb=mix(vec3(1.),sd.rgb,.30); sn.xy=mix(vec2(.5),sn.xy,.55); sn.b=mix(.78,sn.b,.4); } } diffuseColor.rgb*=sd.rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=li==25?.3:sn.b;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=li==25?1.:0.;')
      .replace('#include <normal_fragment_maps>', 'if(li>=0&&li<24){ vec3 nt=vec3(sn.xy*2.-1.,0.); nt.z=sqrt(max(.05,1.-dot(nt.xy,nt.xy))); normal=normalize((viewMatrix*vec4(sT*nt.x+sB*nt.y+sN*nt.z,0.)).xyz); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(li<0){ totalEmissiveRadiance+=vColor.rgb; diffuseColor.rgb*=.2; }');
  }; return m;
}

// quads that remember their room
export class RoomBatch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.r = []; this.s = []; this.i = []; this.rm = null; }
  quad(a, b, c, d, n, col, lay = 1, uv) {
    const k = this.p.length / 3, { R, S } = this.rm; this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let j = 0; j < 4; j++) { this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); this.l.push(lay); this.r.push(R[0], R[1], R[2], R[3]); this.s.push(S[0], S[1], S[2], S[3]); }
    if (uv) this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); else this.u.push(0, 0, 1, 0, 1, 1, 0, 1); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // skip: letters of the faces that nobody sees (f b r l t d)
  box(x0, x1, y0, y1, z0, z1, c, lay = 1, skip = '') {
    if (x1 - x0 < .001 || y1 - y0 < .001 || z1 - z0 < .001) return; const q = (k, ...a) => { if (!skip.includes(k)) this.quad(...a, c, lay); };
    q('f', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); q('b', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]); q('r', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    q('l', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]); q('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]); q('d', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
  }
  mesh(mat, cast = true) {
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('aL', this.l, 1); f('aR', this.r, 4); f('aS', this.s, 4); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}
