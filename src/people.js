// Real-looking people: every person has one sheet of textures; skin, cloth, eyes and hair react to light in their own way.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ShaderChunk as K } from 'three';

const gl = new GLTFLoader(), ONE = () => new THREE.Color(1, 1, 1), C = c => new THREE.Color(c);
export const LOOK = { size: 1, near: 13 };                       // size: 1 = full textures, .5 = half

async function sheet(url, srgb, aniso = 4) {
  const b = await (await fetch(url)).blob(); let im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  if (LOOK.size < 1) { const w = im.width * LOOK.size | 0; const s = await createImageBitmap(im, { resizeWidth: w, resizeHeight: im.height * LOOK.size | 0, resizeQuality: 'high' }); im.close(); im = s; }
  const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; im.close(); }; return t;
}

// ---- light on skin turns red where it fades, cloth has a soft edge, hair has a moving band of light
const VERT = ['#include <common>', '#include <common>\nvarying mat3 vBone; varying vec3 vRest;', '#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvRest = position;\n#ifdef USE_SKINNING\nvBone = mat3( skinMatrix );\n#else\nvBone = mat3( 1. );\n#endif'];
const vert = s => { s.vertexShader = s.vertexShader.replace(VERT[0], VERT[1]).replace(VERT[2], VERT[3]); };
const LIT = K.lights_physical_pars_fragment;
const SKIN = LIT.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = directLight.color * mix( vec3( dotNL ), pow( vec3( dotNL ), vec3( .62, .90, 1. ) ), gSkin );');
const HAIR = LIT.replace('vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `vec3 hh = normalize( directLight.direction + geometryViewDir ); float t1 = dot( normalize( gT + geometryNormal * ( gS - .12 ) ), hh ), t2 = dot( normalize( gT + geometryNormal * ( gS + .16 ) ), hh );
  vec3 specularBRDF = vec3( .16 ) * pow( max( 0., 1. - t1 * t1 ), 55. ) + material.diffuseContribution * 1.5 * pow( max( 0., 1. - t2 * t2 ), 11. );`).replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) * .72 + .28 ); dotNL *= dotNL;');

export function bodyMat(T, tint = {}) {
  const m = new THREE.MeshStandardMaterial({ map: T.c, normalMap: T.n, normalMapType: THREE.ObjectSpaceNormalMap, roughnessMap: T.o, metalnessMap: T.o, aoMap: T.o, vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  const u = m.userData.u = { uTop: { value: tint.top || ONE() }, uBot: { value: tint.bot || ONE() }, uTone: { value: tint.tone || ONE() }, uGlow: { value: tint.glow ?? 3 }, uFlash: { value: new THREE.Color(0, 0, 0) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); vert(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying mat3 vBone; varying vec3 vRest; uniform vec3 uTop, uBot, uTone, uFlash; uniform float uGlow; float gSkin = 0., gCloth = 0.;')
      .replace('#include <lights_physical_pars_fragment>', SKIN)
      .replace('#include <color_fragment>', 'gSkin = smoothstep( .7, .95, vColor.b ); gCloth = vColor.a * ( 1. - gSkin ); diffuseColor.rgb *= mix( vec3( 1. ), uTop, vColor.r ) * mix( vec3( 1. ), uBot, vColor.g ) * mix( vec3( 1. ), uTone, gSkin );')
      .replace('#include <normal_fragment_maps>', `vec3 rn = texture2D( normalMap, vNormalMapUv ).xyz * 2. - 1.; float fine = smoothstep( .0011, .0003, length( fwidth( vRest ) ) );
  if ( fine > 0. ) { vec3 q = vRest * 2600.; vec3 wv = vec3( sin( q.x + q.z ) * cos( q.y ), sin( q.y ) * .8, cos( q.x - q.z ) * cos( q.y ) ); rn += wv * fine * .16 * gCloth; }
  normal = normalize( normalMatrix * ( vBone * rn ) ) * faceDirection;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow * smoothstep( .15, .22, vColor.b ) * smoothstep( .40, .32, vColor.b ) + uFlash;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat fz = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 3. ) * gCloth; reflectedLight.directDiffuse *= 1. + .9 * fz; reflectedLight.indirectDiffuse *= 1. + 1.2 * fz; reflectedLight.indirectDiffuse *= mix( vec3( 1. ), vec3( 1.10, .98, .94 ), gSkin );');
  };
  return m;
}
export function hairMat(T, tint = {}) {
  const m = new THREE.MeshStandardMaterial({ map: T.h, alphaTest: .42, alphaToCoverage: true, roughness: .62, side: THREE.DoubleSide, envMapIntensity: .55 }), u = m.userData.u = { uHair: { value: tint.hair || ONE() }, uCrown: { value: T.crown } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); vert(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying mat3 vBone; varying vec3 vRest; uniform vec3 uHair, uCrown; uniform mat3 normalMatrix; vec3 gT; float gS;')
      .replace('#include <lights_physical_pars_fragment>', HAIR)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat hl = dot( diffuseColor.rgb, vec3( .33 ) ); diffuseColor.rgb *= uHair;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 rd = vRest - uCrown; gT = normalize( normalMatrix * ( vBone * normalize( rd + vec3( 0., -.05, 0. ) ) ) ); gT = normalize( gT - normal * dot( gT, normal ) ); gS = clamp( hl * 3. - .3, -.35, .35 );');
  };
  return m;
}

/** Loads a person: model with clips and its textures. */
export async function loadPerson(id, dir = './assets/people/') {
  const [g, c, n, o] = await Promise.all([gl.loadAsync(`${dir}${id}.glb`), sheet(`${dir}${id}_c.webp`, 1), sheet(`${dir}${id}_n.webp`), sheet(`${dir}${id}_o.webp`)]), h = g.scene.getObjectByName('Hair') ? await sheet(`${dir}${id}_h.webp`, 1) : null;
  g.scene.updateMatrixWorld(true); const hd = g.scene.getObjectByName('head'), p = new THREE.Vector3(); if (hd) hd.getWorldPosition(p); const T = { c, n, o, h, crown: p.add(new THREE.Vector3(0, .165, -.02)) }; g.person = { id, T }; dress(g.scene, T); return g;
}
/** Puts the pictures into the memory of the graphics card before the game starts. */
export function warm(renderer, g) { for (const T of [g.person?.T, g.hero?.suit, g.hero?.face]) for (const k in T || {}) if (T[k]?.isTexture) renderer.initTexture(T[k]); }
/** Gives a model (or its copy) its own materials, so that clothes and hair can have other colours. */
export function dress(model, T, tint) {
  const b = bodyMat(T, tint), h = T.h && hairMat(T, tint);
  model.traverse(o => { if (o.isMesh) { o.material = o.name.startsWith('Hair') ? h : b; if (o.name.endsWith('1')) o.visible = false; } });
}

// ---------------------------------------------------------------- the hero: a suit with its own sheet, a removable helmet, a face under it
const HUE = `vec3 turn( vec3 c, float a ) { const vec3 k = vec3( .57735 ); float co = cos( a ); return max( c * co + cross( k, c ) * sin( a ) + k * dot( k, c ) * ( 1. - co ), 0. ); }`;
export function suitMat(T, hue = 0, glow = 2.6) {
  const m = new THREE.MeshStandardMaterial({ map: T.c, normalMap: T.n, normalMapType: THREE.ObjectSpaceNormalMap, roughnessMap: T.o, metalnessMap: T.o, aoMap: T.o, vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  const u = m.userData.u = { uHue: { value: hue }, uGlow: { value: glow } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); vert(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying mat3 vBone; varying vec3 vRest; uniform float uHue, uGlow; float gCloth = 0.;\n' + HUE)
      .replace('#include <color_fragment>', 'gCloth = vColor.a; if ( uHue != 0. ) diffuseColor.rgb = mix( diffuseColor.rgb, turn( diffuseColor.rgb, uHue ), smoothstep( 0., .05, min( diffuseColor.g, diffuseColor.b ) - diffuseColor.r * 1.6 ) );')
      .replace('#include <normal_fragment_maps>', `vec3 rn = texture2D( normalMap, vNormalMapUv ).xyz * 2. - 1.; float fine = smoothstep( .0011, .0003, length( fwidth( vRest ) ) );
  if ( fine > 0. ) { vec3 q = vRest * 2400.; vec3 wv = vec3( sin( q.x + q.z ) * cos( q.y ), sin( q.y ) * .8, cos( q.x - q.z ) * cos( q.y ) ); rn += wv * fine * .13 * gCloth; }
  normal = normalize( normalMatrix * ( vBone * rn ) ) * faceDirection;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow * vColor.g;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat fz = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 3. ) * gCloth; reflectedLight.directDiffuse *= 1. + .7 * fz; reflectedLight.indirectDiffuse *= 1. + .9 * fz;');
  };
  return m;
}
export async function loadHero(dir = './assets/people/') {
  const f = (k, c, a) => sheet(`${dir}${k}.webp`, c, a), more = gl.loadAsync(dir + 'moves.glb'), [g, c, n, o, fc, fn, fo, fh] = await Promise.all([gl.loadAsync(dir + 'strizh.glb').then(async g => { g.animations.push(...(await more).animations); return g; }), f('strizh_c', 1, 8), f('strizh_n', 0, 8), f('strizh_o', 0), f('strizhface_c', 1), f('strizhface_n'), f('strizhface_o'), f('strizhface_h', 1)]);
  g.scene.updateMatrixWorld(true); const p = new THREE.Vector3(); g.scene.getObjectByName('head').getWorldPosition(p); g.hero = { suit: { c, n, o }, face: { c: fc, n: fn, o: fo, h: fh, crown: p.add(new THREE.Vector3(0, .165, -.02)) } }; dressHero(g.scene, g.hero); return g;
}
/** Own materials for the hero or a friend; hue turns everything teal into another colour. */
export function dressHero(model, H, hue = 0) {
  const s = suitMat(H.suit, hue), b = bodyMat(H.face), h = hairMat(H.face); model.traverse(o => { if (o.isMesh) { const k = o.name.replace(/1$/, ''); o.material = k === 'Suit' || k === 'Helmet' ? s : k === 'Hair' ? h : b; o.visible = !/1$/.test(o.name) && !/^(Body|Hair)/.test(o.name); } }); return s;
}

/** The green lady out at sea: the figure, and a coarse copy to stand on. */
export const loadStatue = () => gl.loadAsync('./assets/liberty.glb').then(g => g.scene, () => null);
