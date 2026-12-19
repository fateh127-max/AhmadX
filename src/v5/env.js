// Sky, clouds, sun, sea and image-based lighting for the coastal map.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import * as T from './textures.js';

export function setupEnvironment(scene, renderer, { lowSpec, theme = 'coast' }) {
  const desert = theme === 'desert';
  // coast: late-morning sun from the south-west, over the sea. desert: low golden sun before sunset.
  const elevation = desert ? 17 : 38, azimuth = desert ? 238 : 215;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));

  // Gradient sky with sun glow (deep blue zenith, bright hazy horizon)
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sunDir }, zenith: { value: new THREE.Color(desert ? 0x2c5fa8 : 0x1f6fd1) }, mid: { value: new THREE.Color(desert ? 0x8aa9cc : 0x5fa6e6) }, horizon: { value: new THREE.Color(desert ? 0xf2c993 : 0xd4e8f4) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 sunDir, zenith, mid, horizon; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.0);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h)); col = mix(col, zenith, smoothstep(0.22, 0.85, h));
        if (d.y < 0.0) col = mix(horizon, ${desert ? 'vec3(0.80,0.66,0.48)' : 'vec3(0.62,0.72,0.78)'}, smoothstep(0.0, -0.3, d.y));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += ${desert ? 'vec3(1.0,0.78,0.5)' : 'vec3(1.0,0.92,0.75)'} * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.08);
        gl_FragColor = vec4(col * 1.6, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat); sky.renderOrder = -2; sky.frustumCulled = false;

  // Cloud dome
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(380, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: T.cloudTexture(lowSpec ? 512 : 1024), transparent: true, depthWrite: false, side: THREE.BackSide, fog: false }));
  clouds.renderOrder = -1;

  // Image-based lighting from the sky itself, so reflections and ambient match the visible sky
  const envScene = new THREE.Scene(); const skyEnv = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat); envScene.add(skyEnv);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(envScene, 0.02).texture; pm.dispose();
  scene.environment = env; scene.environmentIntensity = desert ? .5 : .6;
  scene.add(sky, clouds);
  scene.background = null;
  scene.fog = new THREE.FogExp2(desert ? 0xe2c49a : 0xbfd3e3, desert ? .0036 : .0042);

  // Sun
  const sun = new THREE.DirectionalLight(desert ? 0xffc890 : 0xfff1dd, desert ? 5.6 : 6.2);
  sun.position.copy(sunDir).multiplyScalar(90); sun.castShadow = true;
  const size = lowSpec ? 1024 : 4096;
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 220 });
  sun.shadow.bias = -.00025; sun.shadow.normalBias = .035;
  sun.shadow.camera.layers.enable(1);
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(desert ? 0xffe1c0 : 0xffeedd, desert ? 0xc08e5c : 0xb08a64, desert ? .6 : .55); scene.add(hemi);

  // Sea to the west and around the harbour
  const waterN = T.waterNormal(256); waterN.repeat.set(30, 30);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: 0x1b6f8a, roughness: .06, metalness: .05, normalMap: waterN, normalScale: new THREE.Vector2(.6, .6) }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(-800 - 45, -1.4, 0); sea.receiveShadow = true;
  if (!desert) scene.add(sea);

  return {
    sun, sunDir,
    update(dt, t, camera) { waterN.offset.x = t * .00001; waterN.offset.y = t * .000006; clouds.rotation.y += dt * .002; clouds.position.set(camera.position.x, -20, camera.position.z); sky.position.copy(camera.position); },
  };
}
