// The sea: real moving waves, breakers and foam on the beach, clear water over the sand. The same waves carry boats and swimmers.
import * as THREE from 'three';
export const LEVEL = -3.2;
// direction x, z; length; height
const W = [[.10, 1, 47, .40], [-.42, .9, 29, .25], [.55, .83, 17, .13], [-.8, .6, 9.5, .065], [.95, .3, 5.6, .034]].map(([x, z, l, a]) => { const d = Math.hypot(x, z), k = 2 * Math.PI / l; return [x / d * k, z / d * k, Math.sqrt(9.8 * k), a]; });
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export class Sea {
  /** beach: { x0, x1, z } — the line where the sand meets the water, the open sea lies towards -z. */
  constructor(scene, beach) {
    this.b = beach; this.t = 0; this.power = 1; const A = 144, R = 104, P = [], I = []; P.push(0, 0, 0); for (let r = 1; r <= R; r++) { const q = .8 * r + 5600 * (r / R) ** 5.2; for (let a = 0; a < A; a++) { const t = (a + (r % 2) * .5) / A * 6.28318; P.push(Math.sin(t) * q, 0, Math.cos(t) * q); } } for (let a = 0; a < A; a++) I.push(0, 1 + a, 1 + (a + 1) % A); for (let r = 1; r < R; r++) for (let a = 0; a < A; a++) { const i = 1 + (r - 1) * A + a, j = 1 + (r - 1) * A + (a + 1) % A, k = i + A, l = j + A; if (r % 2) I.push(i, k, j, j, k, l); else I.push(i, k, l, i, l, j); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I);
    const u = this.u = { uT: { value: 0 }, uPow: { value: 1 }, uB: { value: new THREE.Vector3(beach.x0, beach.x1, beach.z) } }, m = this.mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .1, metalness: 0, transparent: true, envMapIntensity: 1.25 });
    const waves = W.map(([x, z, w, a]) => `{ float p=dot(q,vec2(${x.toFixed(5)},${z.toFixed(5)}))+uT*${w.toFixed(4)}, a=${a.toFixed(4)}*fade(${(2 * Math.PI / Math.hypot(x, z)).toFixed(1)},far); h+=a*sin(p); d+=a*cos(p)*vec2(${x.toFixed(5)},${z.toFixed(5)}); }`).join('\n');
    const lib = `uniform float uT,uPow; uniform vec3 uB; float hh(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.17); } float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
      float fade(float l,float far){ return 1.-smoothstep(l*9.,l*26.,far); }
      float shore(vec2 q){ float x=max(uB.x-q.x,q.x-uB.y); return x>0.?200.+x:uB.z-q.y; }
      float open_(vec2 q){ return (.30+.70*smoothstep(-1000.,-1420.,q.y))*uPow; }
      vec3 sea(vec2 q,float far){ float h=0.; vec2 d=vec2(0.); ${waves}
        float s=shore(q), k=open_(q)*mix(.12,1.,smoothstep(0.,46.,s)); h*=k; d*=k; if(s<90.){ float n=nn(q*vec2(.021,.03))*3.1+nn(vec2(q.x*.07,3.))*1.3, p=s*.155+uT*.86+n, e=smoothstep(2.,14.,s)*(1.-smoothstep(34.,78.,s)), c=pow(max(0.,sin(p)*.5+.5),5.); h+=c*e*.72*uPow; d.y-=e*uPow*.72*5.*pow(max(0.,sin(p)*.5+.5),4.)*cos(p)*.5*.155; h+=.10*sin(uT*.86+n)*(1.-smoothstep(0.,16.,s)); } return vec3(h,d); }`;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vHt;\n${lib}`).replace('#include <begin_vertex>', `vec3 transformed=position; vec4 W0=modelMatrix*vec4(position,1.); float far=length(position.xz); vec3 S=sea(W0.xz,far*1.4); transformed.y+=S.x; vHt=S.x; vW=vec3(W0.x,W0.y+S.x,W0.z);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vHt; vec3 gN; float gF;\n${lib}`).replace('#include <map_fragment>', `
        { vec2 q=vW.xz; float far=distance(vW,cameraPosition); vec3 S=sea(q,far*.55); float s=shore(q); vec2 r=vec2(0.); float a1=1.-smoothstep(60.,420.,far), a2=1.-smoothstep(18.,120.,far), a3=1.-smoothstep(5.,42.,far);
          { vec2 p=q*.42+vec2(uT*.35,uT*.22); float e=.35; r+=vec2(nn(p+vec2(e,0.))-nn(p-vec2(e,0.)),nn(p+vec2(0.,e))-nn(p-vec2(0.,e)))*.26*a1; p=q*1.7+vec2(-uT*.8,uT*.6); r+=vec2(nn(p+vec2(e,0.))-nn(p-vec2(e,0.)),nn(p+vec2(0.,e))-nn(p-vec2(0.,e)))*.20*a2; p=q*5.3+vec2(uT*1.3,uT*.9); r+=vec2(nn(p+vec2(e,0.))-nn(p-vec2(e,0.)),nn(p+vec2(0.,e))-nn(p-vec2(0.,e)))*.17*a3; }
          gN=normalize(vec3(-S.y-r.x,1.,-S.z-r.y)); float dep=s<0.?0.:min(s*.10,14.), fr=pow(1.-max(0.,dot(gN,normalize(cameraPosition-vW))),3.);
          vec3 c=mix(vec3(.20,.46,.42),vec3(.045,.20,.235),smoothstep(.2,3.4,dep)); c=mix(c,vec3(.016,.082,.118),smoothstep(3.,13.,dep)); c+=vec3(.02,.085,.08)*smoothstep(.10,1.1,vHt)*(.6+.4*nn(q*.35));
          float fo=0., n1=nn(q*.9+vec2(uT*.2,-uT*.1)), n2=nn(q*3.1-vec2(uT*.3,uT*.15)), lace=smoothstep(.36,.62,n1*.6+n2*.5);
          if(s<90.){ float n=nn(q*vec2(.021,.03))*3.1+nn(vec2(q.x*.07,3.))*1.3, p=s*.155+uT*.86+n, sw=sin(p)*.5+.5, tail=sin(p-.95)*.5+.5, e=smoothstep(1.,7.,s)*(1.-smoothstep(26.,64.,s)); fo+=e*(smoothstep(.80,.97,sw)*(.55+.45*lace)+smoothstep(.55,1.,tail)*lace*.75); float edge=1.8+1.5*sin(uT*.86+n)+n1*1.6; fo+=(1.-smoothstep(edge*.35,edge+.8,s))*(.35+.65*lace); }
          fo+=smoothstep(.52,.95,vHt+n1*.35-.1)*lace*open_(q)*(1.-smoothstep(300.,900.,far)); gF=clamp(fo,0.,1.); c=mix(c,vec3(.90,.95,.95),gF);
          diffuseColor=vec4(c,clamp(mix(smoothstep(-.02,1.5,dep)*.90+.08,1.,max(max(gF,fr*.7),smoothstep(90.,200.,s))),0.,1.)); }`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(mix(.07,.24,smoothstep(80.,900.,distance(vW,cameraPosition))),.85,gF);`).replace('#include <normal_fragment_maps>', `normal=normalize((viewMatrix*vec4(gN,0.)).xyz);`);
    }; m.customProgramCacheKey = () => 'sea';
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.position.y = LEVEL; this.mesh.receiveShadow = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
  }
  update(dt, at) { this.t += dt; this.u.uT.value = this.t; this.u.uPow.value += (this.power - this.u.uPow.value) * Math.min(1, dt * .5); this.mesh.position.x = at.x; this.mesh.position.z = at.z; }
  shore(x, z) { const b = this.b, q = Math.max(b.x0 - x, x - b.x1); return q > 0 ? 200 + q : b.z - z; }
  /** Height of the water here and now. */
  height(x, z) { let h = 0; for (const [a, b, w, k] of W) h += k * Math.sin(a * x + b * z + this.t * w); return LEVEL + h * (.3 + .7 * smooth(-1000, -1420, z)) * this.u.uPow.value * (.12 + .88 * smooth(0, 46, this.shore(x, z))); }
}
