// Quality presets and post-processing: MSAA, ambient occlusion, bloom, colour grading.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const PRESETS = {
  // shadowEvery: re-render the sun's shadow map every N frames (static sun; only bots move)
  Low: { ratio: 1, composer: false, ao: false, bloom: false, shadow: 1024, shadowEvery: 3, msaa: 0, decals: 40, soldierShadowDist: 22 },
  Medium: { ratio: 1.25, composer: true, ao: false, bloom: true, shadow: 2048, shadowEvery: 2, msaa: 2, decals: 60, soldierShadowDist: 32 },
  High: { ratio: 1.5, composer: true, ao: true, bloom: true, shadow: 2048, shadowEvery: 1, msaa: 4, decals: 80, soldierShadowDist: 45 },
  Ultra: { ratio: 2, composer: true, ao: true, bloom: true, shadow: 4096, shadowEvery: 1, msaa: 4, decals: 120, soldierShadowDist: 70 },
};
export const ORDER = ['Low', 'Medium', 'High', 'Ultra'];

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, saturation: { value: 1.12 }, contrast: { value: 1.05 }, vignette: { value: .28 }, warmth: { value: .025 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float saturation, contrast, vignette, warmth; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb;
      float l = dot(col, vec3(.2126,.7152,.0722)); col = mix(vec3(l), col, saturation);
      col = (col - .5) * contrast + .5;
      col += vec3(warmth, warmth*.4, -warmth*.6) * (1.0 - l);
      float d = distance(vUv, vec2(.5)); col *= 1.0 - vignette * smoothstep(.35, .85, d);
      gl_FragColor = vec4(clamp(col,0.,1.), c.a); }`,
};

export class Post {
  constructor(renderer, scene, camera, sun) { this.r = renderer; this.scene = scene; this.camera = camera; this.sun = sun; this.composer = null; this.level = 'High'; this.scale = 1; this.frame = 0; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; }
  get preset() { return PRESETS[this.level]; }
  // adaptive resolution: scale the pixel ratio between 0.6 and 1 of the preset
  setScale(k) { k = Math.max(.6, Math.min(1, k)); if (Math.abs(k - this.scale) < .01) return; this.scale = k; const pr = Math.min(devicePixelRatio, this.preset.ratio) * k; this.r.setPixelRatio(pr); this.r.setSize(innerWidth, innerHeight); this.composer?.setPixelRatio(pr); }
  apply(level) {
    this.level = level; const p = PRESETS[level];
    this.r.setPixelRatio(Math.min(devicePixelRatio, p.ratio) * this.scale); this.r.shadowMap.needsUpdate = true;
    this.r.setSize(innerWidth, innerHeight);
    if (this.sun.shadow.mapSize.x !== p.shadow) { this.sun.shadow.mapSize.set(p.shadow, p.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    if (this.composer) { this.composer.dispose?.(); this.composer = null; }
    if (!p.composer) return;
    try {
      const w = innerWidth, h = innerHeight, pr = this.r.getPixelRatio();
      const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: p.msaa });
      const c = new EffectComposer(this.r, rt); c.setPixelRatio(pr);
      c.addPass(new RenderPass(this.scene, this.camera));
      if (p.ao) { const ao = new GTAOPass(this.scene, this.camera, w, h); ao.updateGtaoMaterial({ radius: .7, distanceExponent: 1.6, thickness: 1.4, scale: 1 }); ao.blendIntensity = .8; c.addPass(ao); }
      if (p.bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), .28, .55, .92));
      c.addPass(new OutputPass());
      c.addPass(new ShaderPass(GradeShader));
      this.composer = c;
    } catch (err) { console.warn('post-processing unavailable', err); this.composer = null; }
  }
  resize() { this.r.setSize(innerWidth, innerHeight); this.composer?.setSize(innerWidth, innerHeight); }
  // overlay: first-person weapon scene drawn on top (no AO halo, never clips into walls)
  render(dt, overlay, overlayCam) {
    if (++this.frame % this.preset.shadowEvery === 0) this.r.shadowMap.needsUpdate = true;
    if (this.composer) this.composer.render(dt); else this.r.render(this.scene, this.camera);
    if (overlay) { this.r.autoClear = false; this.r.clearDepth(); this.r.render(overlay, overlayCam || this.camera); this.r.autoClear = true; }
  }
}
