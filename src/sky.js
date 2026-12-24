// Light, sky, clouds, rain, reflections and the final picture: everything that depends on the time of day.
import * as THREE from 'three';
import { inkOf } from './paint.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U as CU } from './city.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), c3 = h => new THREE.Color(h);
//            sun direction        sun colour, power   hemisphere                power  horizon    middle     zenith     clouds lit / dark   cover fog    lamps day  exposure env
export const TIMES = {
  dawn:   { d: [.80, .20, .42],  s: ['#ffc391', 3.2], h: ['#b9cbe0', '#8d7b6e', 1.6], sky: ['#f7c79c', '#b9bfcd', '#5f86b4'], cl: ['#ffe2c6', '#a98f98'], cov: .50, fog: [190, 2300], lit: .55, day: .72, ex: 1.04, env: .85, bloom: .30 },
  day:    { d: [-.42, .78, .44], s: ['#fff1dc', 3.9], h: ['#cfe3f5', '#8c8272', 1.5], sky: ['#cfe0ea', '#86b4dc', '#3a78bd'], cl: ['#ffffff', '#aebccb'], cov: .46, fog: [330, 3100], lit: .12, day: 1.0, ex: .98, env: .70, bloom: .16 },
  sunset: { d: [-.72, .26, .50], s: ['#ffb273', 3.7], h: ['#b8c6dc', '#94765c', 1.7], sky: ['#ffb27a', '#c59aa0', '#4f6fa3'], cl: ['#ffd0a0', '#8d6f80'], cov: .52, fog: [220, 2500], lit: .70, day: .74, ex: 1.06, env: .85, bloom: .34 },
  night:  { d: [.46, .62, -.52], s: ['#b4c6ea', 1.25], h: ['#6b7da8', '#43393a', 1.35], sky: ['#45434c', '#192136', '#060a16'], cl: ['#494e62', '#161a28'], cov: .42, fog: [170, 2100], lit: 1.25, day: .10, ex: 1.18, env: .50, bloom: .44, stars: 1 },
  storm:  { d: [-.30, .80, .40], s: ['#c3d0d8', 1.25], h: ['#93a3ae', '#5c5a58', 1.35], sky: ['#8e9ba3', '#6b7881', '#48535d'], cl: ['#a3afb6', '#4a545d'], cov: .95, fog: [70, 900], lit: 1.0, day: .42, ex: 1.08, env: .60, bloom: .44, rain: 1 },
};
const SKY = `varying vec3 vD; uniform vec3 sun,sunC,c0,c1,c2,k0,k1; uniform float cov,time,stars;
float h(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.17); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
void main(){ vec3 d=normalize(vD); float y=max(d.y,0.), k=max(dot(d,sun),0.); vec3 c=mix(c0,c1,smoothstep(0.,.24,y)); c=mix(c,c2,smoothstep(.14,.85,y));
  c+=sunC*(pow(k,6.)*.16+pow(k,60.)*.22)*(1.-stars*.8); float disc=smoothstep(.99935,.99965,k);
  if(stars>0.){ vec2 g=d.xz/(d.y+.35)*150.; float s=h(floor(g)); vec2 q=fract(g)-.5; c+=stars*step(.985,s)*smoothstep(.22,.0,length(q))*(.5+.5*sin(time*2.+s*400.))*smoothstep(.04,.3,y)*vec3(.9,.95,1.1); }
  float a=0.; if(d.y>.015){ vec2 p=d.xz/(d.y+.10)*1.15+vec2(time*.006,time*.0025); float f=fb(p), e=fb(p+sun.xz*.16+3.1*0.); a=smoothstep(1.-cov,1.32-cov,f+.18)*smoothstep(.015,.16,d.y); float lit=clamp(.55+(f-e)*3.2,0.,1.); vec3 cl=mix(k1,k0,lit)+sunC*pow(k,10.)*.35*(1.-a*.6); c=mix(c,cl,a*.92); }
  c+=sunC*disc*(stars>0.?1.4:9.)*(1.-a); gl_FragColor=vec4(c,1.); }`;

// Soft shade where things meet: under cars, in corners, at the feet of people. Worked out from the depth of the picture at half size.
const FULL = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
class Shade extends Pass {
  constructor(cam, w, h, n) {
    super(); this.cam = cam; const rt = () => new THREE.WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), { format: THREE.RGFormat, type: THREE.HalfFloatType, depthBuffer: false }); this.a = rt(); this.b = rt(); this.q = new FullScreenQuad(); const M = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FULL, fragmentShader: f, depthTest: false, depthWrite: false });
    this.m1 = M({ tD: { value: null }, K: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() } }, `uniform highp sampler2D tD; uniform vec4 K; uniform vec2 px; varying vec2 v; float zz(vec2 u){ return K.x*K.y/(K.y-(K.y-K.x)*textureLod(tD,u,0.).r); } vec3 at(vec2 u){ float z=zz(u); return vec3((u*2.-1.)*K.zw*z,-z); }
      void main(){ vec3 P=at(v); float z=-P.z; if(z>150.){ gl_FragColor=vec4(1.,z,0.,1.); return; } vec3 a=at(v+vec2(px.x,0.))-P, b=P-at(v-vec2(px.x,0.)), c=at(v+vec2(0.,px.y))-P, d=P-at(v-vec2(0.,px.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
        float R=1.25, ig=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.2832, s=0.; vec2 r=min(vec2(R)/(K.zw*z*2.),vec2(.16)); for(int i=0;i<${n};i++){ float t=(float(i)+.5)/${n}., g=ig+float(i)*2.4; vec3 q=at(v+vec2(cos(g),sin(g))*r*t)-P; float l=dot(q,q); s+=max(0.,dot(q,N)-.02-z*.0022)/(l+.05)*max(0.,1.-l/(R*R*1.6)); }
        float o=clamp(1.-s*1.25/${n}.,0.,1.); gl_FragColor=vec4(mix(o,1.,smoothstep(70.,150.,z)),z,0.,1.); }`);
    this.m2 = M({ tA: { value: null }, dir: { value: new THREE.Vector2() } }, `uniform sampler2D tA; uniform vec2 dir; varying vec2 v; void main(){ vec2 c=texture2D(tA,v).rg; float s=c.r*.28, w=.28; for(int i=1;i<4;i++){ float k=i==1?.22:i==2?.14:.07; for(int e=-1;e<2;e+=2){ vec2 t=textureLod(tA,v+dir*float(i*e),0.).rg; float g=k*max(0.,1.-abs(t.g-c.g)/(.12+c.g*.02)); s+=t.r*g; w+=g; } } gl_FragColor=vec4(s/w,c.g,0.,1.); }`);
    this.m3 = M({ tC: { value: null }, tA: { value: null } }, `uniform sampler2D tC,tA; varying vec2 v; void main(){ vec4 c=texture2D(tC,v); float o=texture2D(tA,v).r, l=max(c.r,max(c.g,c.b)); o=mix(pow(o,1.5),1.,smoothstep(.7,2.4,l)); c.rgb*=mix(vec3(o),vec3(1.),.10*vec3(1.2,1.,.8)); gl_FragColor=c; }`);
  }
  setSize(w, h) { this.a.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.b.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); }
  render(r, out, inp) { const c = this.cam, t = Math.tan(c.fov * Math.PI / 360) / c.zoom, W = this.a.width, H = this.a.height, go = (m, to) => { this.q.material = m; r.setRenderTarget(to); this.q.render(r); }, u = this.m1.uniforms; u.tD.value = inp.depthTexture; u.K.value.set(c.near, c.far, t * c.aspect, t); u.px.value.set(1 / W, 1 / H); go(this.m1, this.a); const b = this.m2.uniforms; b.tA.value = this.a.texture; b.dir.value.set(1 / W, 0); go(this.m2, this.b); b.tA.value = this.b.texture; b.dir.value.set(0, 1 / H); go(this.m2, this.a); this.m3.uniforms.tC.value = inp.texture; this.m3.uniforms.tA.value = this.a.texture; go(this.m3, this.renderToScreen ? null : out); }
}
export class Sky {
  constructor(renderer, scene, quality = 1) {
    this.r = renderer; this.scene = scene; this.q = quality; const u = this.u = { sun: { value: V(0, 1) }, sunC: { value: c3('#fff') }, c0: { value: c3('#fff') }, c1: { value: c3('#fff') }, c2: { value: c3('#fff') }, k0: { value: c3('#fff') }, k1: { value: c3('#fff') }, cov: { value: .5 }, time: { value: 0 }, stars: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(3200, 40, 24), inkOf({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY })); this.dome.renderOrder = -9; this.dome.frustumCulled = false; scene.add(this.dome);
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); this.sun = new THREE.DirectionalLight('#fff', 3); const S = this.sun.shadow, R = this.R = [70, 120, 165][quality], m = [2048, 3072, 4096][quality]; this.sun.castShadow = true; S.mapSize.set(m, m); Object.assign(S.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 900 }); S.bias = -.00035; S.normalBias = .09; S.radius = 2.2; scene.add(this.hemi, this.sun, this.sun.target); scene.fog = new THREE.Fog('#ccc', 100, 1500);
    this.pm = new THREE.PMREMGenerator(renderer);
    // rain: streaks in a box that travels with the camera
    const N = 5200, p = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e.set([0, 1], i * 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    this.rain = new THREE.LineSegments(g, inkOf({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, cam: { value: V() } }, vertexShader: 'attribute float e; uniform float t; uniform vec3 cam; varying float a; void main(){ vec3 B=vec3(46.,34.,46.), v=position*B; v.y-=t*(26.+8.*fract(position.x*91.)); v.x+=t*3.; v=mod(v-cam+B*.5,B)-B*.5+cam; v.y+=e*.85; v.x-=e*.10; a=.30*(1.-smoothstep(12.,23.,length(v-cam))); gl_Position=projectionMatrix*viewMatrix*vec4(v,1.); }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.78,.86,.92,a); }' })); this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain); this.flash = 0; this.nextFlash = 6;
  }
  set(name, city) {
    const T = this.T = TIMES[name] || TIMES.sunset; this.name = TIMES[name] ? name : 'sunset'; const u = this.u; u.sun.value.set(...T.d).normalize(); u.sunC.value.set(T.s[0]); [u.c0, u.c1, u.c2].forEach((x, i) => x.value.set(T.sky[i])); u.k0.value.set(T.cl[0]); u.k1.value.set(T.cl[1]); u.cov.value = T.cov; u.stars.value = T.stars || 0; this.sun.color.set(T.s[0]); this.sun.intensity = T.s[1]; this.hemi.color.set(T.h[0]); this.hemi.groundColor.set(T.h[1]); this.hemi.intensity = T.h[2]; this.scene.fog.color.set(T.sky[0]).lerp(c3(T.sky[1]), .35); this.scene.fog.near = T.fog[0]; this.scene.fog.far = T.fog[1]; this.r.toneMappingExposure = T.ex; this.rain.visible = !!T.rain; if (this.bloom) this.bloom.strength = T.bloom;
    if (city) { city.lights(T.lit, T.day); CU.wet.value = T.rain ? 1 : 0; city.sea.power = T.rain ? 1.55 : 1; city.ground.material.roughness = T.rain ? .34 : .95; city.ground.material.color.set(T.rain ? '#3f4247' : '#56585c'); city.ground.material.envMapIntensity = T.rain ? 1.6 : 1; } this.dirty = true;
  }
  // reflections: a picture of the real skyline taken from above the player
  // (the first one is only the sky: with some reflection always there, every material needs one program and not two)
  first() { if (this.env) return; const t = new THREE.Scene(), d = this.dome, p = d.position.clone(); d.position.set(0, 0, 0); t.add(d); this.env = this.pm.fromScene(t, 0, 1, 3600, { size: 256 }); this.scene.add(d); d.position.copy(p); this.scene.environment = this.env.texture; }
  capture(pos) { this.dirty = false; this.first(); const s = this.scene, old = this.env; this.env = this.pm.fromScene(s, 0, 1, 3600, { size: 256, position: V(pos.x, Math.max(58, pos.y + 24), pos.z) }); s.environment = this.env.texture; s.environmentIntensity = this.T.env; old?.dispose(); }
  update(dt, focus, cam) {
    const T = this.T, u = this.u; u.time.value += dt; this.dome.position.copy(cam.position); if (T.rain) { this.rain.material.uniforms.t.value = u.time.value % 300; this.rain.material.uniforms.cam.value.copy(cam.position); if ((this.nextFlash -= dt) < 0) { this.nextFlash = 7 + Math.random() * 14; this.flash = .34; this.onFlash?.(); } this.flash = Math.max(0, this.flash - dt); this.hemi.intensity = T.h[2] * (1 + (this.flash > 0 ? (Math.sin(this.flash * 60) > 0 ? 2.4 : .4) : 0)); }
    const q = this.R / 24, t = this.sun.target.position; t.set(Math.round(focus.x / q) * q, Math.round(Math.max(0, focus.y - 24) / q) * q, Math.round(focus.z / q) * q); this.sun.position.copy(t).addScaledVector(u.sun.value, 460);
  }
  compose(cam) {
    if (this.q === 0) return; const s = this.r.getDrawingBufferSize(new THREE.Vector2()), rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType) }), C = this.comp = new EffectComposer(this.r, rt); C.addPass(new RenderPass(this.scene, cam)); this.shade = new Shade(cam, s.x, s.y, this.q > 1 ? 14 : 9); C.addPass(this.shade); this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), .3, .55, .92); C.addPass(this.bloom); C.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, sp: { value: 0 }, hurt: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D tDiffuse; uniform float sp,hurt; varying vec2 v; void main(){ vec2 d=v-.5; float r=dot(d,d); vec3 c=texture2D(tDiffuse,v).rgb; if(sp>.01){ vec3 s=c; for(int i=1;i<6;i++) s+=texture2D(tDiffuse,v-d*r*sp*float(i)*.034).rgb; c=mix(c,s/6.,smoothstep(.09,.34,r)); }
      float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l)*vec3(1.+hurt*.10,1.-hurt*.10,1.-hurt*.14),c,1.10-hurt*.90); c=mix(c,c*c*(3.-2.*c),.10); c*=1.-r*(.34+hurt*.9); gl_FragColor=vec4(c,1.); }` }); C.addPass(this.grade);
  }
  size(w, h) { if (this.comp) { this.comp.setPixelRatio(this.r.getPixelRatio()); this.comp.setSize(w, h); } }
  draw(cam, speed = 0, gone = 0) { if (this.dirty) this.capture(cam.position); const S = this.r.shadowMap; S.autoUpdate = false; S.needsUpdate = (this.tick = (this.tick || 0) + 1) % 2 === 0;      // shadows every other frame
    if (this.comp) { this.grade.uniforms.sp.value = speed; this.grade.uniforms.hurt.value = gone; this.comp.render(); } else this.r.render(this.scene, cam); }
}
// Glass and other see-through things are drawn once; the library's two passes would re-check the shader every time.
Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', { get: () => true, set() {}, configurable: true });
export function makeRenderer(canvas, quality) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: quality === 0, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio, [1, 1.25, 1.5][quality])); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.debug.checkShaderErrors = !!window.DEV; return r;
}
