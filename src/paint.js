// Shaders of our own. With the lowest quality there are no passes after the picture, so each of them has to end
// with the tone curve and the sRGB step itself (when there are passes, both lines do nothing).
import * as THREE from 'three';
export const inkOf = o => new THREE.ShaderMaterial({ ...o, fragmentShader: o.fragmentShader.replace(/\}\s*$/, '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}') });
