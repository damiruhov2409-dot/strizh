// The people behind the windows of cars: a sitting pose of a real person turned into one small mesh.
import * as THREE from 'three';
import { Actor } from './actor.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

async function pixels(url, n = 512) { const b = await (await fetch(url)).blob(), im = await createImageBitmap(b, { resizeWidth: n, resizeHeight: n, resizeQuality: 'medium', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); im.close(); return { d: g.getImageData(0, 0, n, n).data, n }; }
/** pics: how the name of a mesh leads to its picture. */
export async function bakeDriver(gltf, pics, pose = null) {
  const A = new Actor(gltf, new THREE.Scene()), P = await Promise.all(pics.map(async ([re, url]) => [re, await pixels(url)])); A.play(pose && pose !== 'bars' ? pose : pose ? 'idle' : 'sit', 0); A.mixer.update(pose ? .7 : .02); A.detail(1); if (!A.act.sit && !pose) { const X = V(1, 0, 0); for (const s of ['L', 'R']) { A.turn('thigh' + s, X, -1.35); A.turn('shin' + s, X, 1.25); } } A.root.updateMatrixWorld(true); const hip = A.bones.hips.getWorldPosition(V());
  if (!pose || pose === 'bars') for (const [s, x] of [['L', .17], ['R', -.17]]) A.reach(s, hip.clone().add(pose ? V(x * 1.5, .34, .34) : V(x, .40, .46)), 1); A.root.updateMatrixWorld(true);
  const pos = [], col = [], top = [], idx = [], v = V(), C = new THREE.Color(); for (const m of A.far) { if (!m.visible) continue;
    const T = P.find(([re]) => re.test(m.name))?.[1], g = m.geometry, uv = g.attributes.uv, k = g.attributes.color, o = pos.length / 3, S = k && !k.normalized ? 1 : 1; m.skeleton?.update(); for (let i = 0; i < g.attributes.position.count; i++) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(hip); if (v.y > 0 && !pose) { v.z -= v.y * .22; v.y *= .97; } pos.push(v.x, v.y, v.z); if (T) { const x = Math.min(T.n - 1, Math.max(0, (uv.getX(i) % 1 + 1) % 1 * T.n | 0)), y = Math.min(T.n - 1, Math.max(0, (uv.getY(i) % 1 + 1) % 1 * T.n | 0)), q = (y * T.n + x) * 4; C.setRGB(T.d[q] / 255, T.d[q + 1] / 255, T.d[q + 2] / 255, THREE.SRGBColorSpace); } else C.setRGB(.12, .1, .09); col.push(C.r, C.g, C.b); top.push(k && !/Hair|Helmet/.test(m.name) ? k.getX(i) * S : 0);
    } const I = g.index; for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + o);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1)); g.setIndex(idx); g.computeVertexNormals(); g.userData.hip = hip.y; return g;
}
/** All drivers of one kind. */
export class Riders {
  constructor(scene, geo, cap = 16) {
    const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); this.t = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.setAttribute('iTint', this.t); this.cap = cap; this.n = 0;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iTint; attribute float aTop;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.), iTint, aTop);'); }; m.customProgramCacheKey = () => 'rider'; this.mesh = new THREE.InstancedMesh(g, m, cap); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.count = 0; this.mesh.receiveShadow = false; scene.add(this.mesh);
  }
  push(M, c) { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, M); this.t.array.set(c, this.n * 3); this.n++; }
  done() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.t.needsUpdate = true; } this.n = 0; }
}
