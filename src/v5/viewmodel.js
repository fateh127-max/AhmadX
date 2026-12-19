// First-person weapons: original procedural models, gloved hands and animation (sway, bob,
// sprint, recoil, reload with magazine removal, inspect, switch, shell casings).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from './textures.js';

// ---------- materials ----------
const MAT = {};
function mats() {
  if (MAT.poly) return MAT;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  MAT.poly = std({ color: 0x1d1f22, roughness: .55, metalness: .08 });
  MAT.polyTan = std({ color: 0xa08a64, roughness: .6, metalness: .05 });
  MAT.polyOlive = std({ color: 0x4f5a3c, roughness: .62, metalness: .06 });
  MAT.polyGrey = std({ color: 0x55595f, roughness: .5, metalness: .15 });
  MAT.steel = std({ color: 0x2a2d31, roughness: .32, metalness: .92 });
  MAT.steelLight = std({ color: 0x6a7077, roughness: .3, metalness: 1 });
  MAT.chrome = std({ color: 0xd8dde2, roughness: .12, metalness: 1 });
  MAT.brass = std({ color: 0xc9a14a, roughness: .25, metalness: 1 });
  MAT.wood = T.pbr(T.woodPlanks(256, 141, [122, 74, 42], 1), { roughness: .6 });
  MAT.rubber = std({ color: 0x141414, roughness: .9 });
  MAT.lens = std({ color: 0x1a3a55, roughness: .02, metalness: .9, emissive: 0x06121c });
  MAT.dot = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
  MAT.accent = std({ color: 0x2fb6c9, roughness: .4, metalness: .3, emissive: 0x0a3a40, emissiveIntensity: .6 });
  MAT.glove = T.pbr(T.fabric([46, 44, 40], 128, 151), { roughness: .9 });
  MAT.gloveLeather = std({ color: 0x3a2e25, roughness: .7 });
  MAT.sleeve = T.pbr(T.fabric([86, 92, 70], 128, 153), { roughness: .95 });
  MAT.dark = std({ color: 0x0b0c0d, roughness: .7 });
  return MAT;
}

// ---------- geometry helpers (profiles drawn as side views: [z, y], z back = +) ----------
function ext(points, width, mat, { bevel = .004, x = 0, holes = [] } = {}) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))));
  const depth = Math.max(.001, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: 6 });
  g.rotateY(-Math.PI / 2); g.translate(depth / 2 + x, 0, 0);
  const m = new THREE.Mesh(g, mat); return m;
}
const cyl = (r, len, mat, z, y = 0, x = 0, seg = 18, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, len, seg); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); return m; };
const rbox = (w, h, d, mat, x, y, z, r = .003) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat); m.position.set(x, y, z); return m; };
const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };

function rail(g, z0, z1, y, M) {
  g.add(box(.022, .008, z1 - z0, M.steel, 0, y, (z0 + z1) / 2));
  const tooth = new THREE.BoxGeometry(.026, .006, .005), n = Math.floor((z1 - z0) / .01);
  const im = new THREE.InstancedMesh(tooth, M.steel, n); const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { o.position.set(0, y + .006, z0 + .005 + i * .01); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
  g.add(im);
}
function triggerGroup(g, z, y, M) {
  g.add(box(.008, .005, .075, M.steel, 0, y - .036, z - .01));                   // guard bottom
  g.add(box(.008, .036, .005, M.steel, 0, y - .018, z - .048));                  // guard front
  const t = box(.006, .022, .006, M.steelLight, 0, y - .018, z - .005); t.rotation.x = .3; g.add(t);
}
function redDot(g, z, y, M, big = false) {
  const s = big ? 1.25 : 1;
  g.add(rbox(.03 * s, .012, .05 * s, M.poly, 0, y + .006, z));
  const hood = ext([[.02 * s, 0], [-.02 * s, 0], [-.02 * s, .035 * s], [.02 * s, .035 * s]], .034 * s, M.poly, { bevel: .002, holes: [[[.016 * s, .004], [-.016 * s, .004], [-.016 * s, .03 * s], [.016 * s, .03 * s]]] }); hood.position.set(0, y + .012, z - .008); g.add(hood);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(.028 * s, .026 * s), new THREE.MeshStandardMaterial({ color: 0x88aacc, transparent: true, opacity: .18, roughness: 0, metalness: .5 })); lens.position.set(0, y + .03 * s, z - .008); g.add(lens);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(.0012, 10), M.dot); dot.position.set(0, y + .03 * s, z - .0075); g.add(dot);
}
function casingMesh(M) { const g = new THREE.CylinderGeometry(.0045, .0045, .022, 8); g.rotateZ(Math.PI / 2); return new THREE.Mesh(g, M.brass); }

// ---------- hands ----------
// A gloved hand wrapped around a cylinder (grip) whose axis is the hand's local Y. Palm on -X side.
function makeHand(M, { r = .021, fingers = 4, side = 1, sleeveDir = [.25, -.6, .75] } = {}) {
  const h = new THREE.Group();
  const palm = rbox(.026, .095, .085, M.glove, -(r + .012) * side, -.005, .01, .012); h.add(palm);
  for (let i = 0; i < fingers; i++) { // curled fingers as torus arcs around the grip
    const t = new THREE.Mesh(new THREE.TorusGeometry(r + .009, .0095, 6, 14, Math.PI * 1.15), M.glove);
    t.rotation.set(Math.PI / 2, 0, side > 0 ? Math.PI * .95 : -Math.PI * .1); t.position.set(0, .03 - i * .021, 0); h.add(t);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(.0105, .05, 4, 8), M.glove); thumb.position.set(-.004 * side, .046, -.02); thumb.rotation.set(1.1, 0, -.4 * side); h.add(thumb);
  const knuck = rbox(.03, .085, .03, M.gloveLeather, (r * .2) * side, -.004, -r - .006, .01); h.add(knuck);
  // wrist cuff and sleeve running out of view
  const dir = new THREE.Vector3(...sleeveDir).normalize();
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.034, .036, .06, 12), M.rubber);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.046, .05, .5, 12), M.sleeve);
  const base = new THREE.Vector3(-(r + .012) * side, -.06, .035);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  cuff.quaternion.copy(q); cuff.position.copy(base).addScaledVector(dir, .02); h.add(cuff);
  sleeve.quaternion.copy(q); sleeve.position.copy(base).addScaledVector(dir, .3); h.add(sleeve);
  h.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return h;
}

// ---------- weapon builders ----------
// Each returns { group, muzzle:Object3D, eject:Object3D|null, mag:Object3D|null, parts:{}, rightHand, leftHand, hip:Vector3 }
function buildTalon(M, silenced = false) {
  const g = new THREE.Group(), parts = {};
  const body = silenced ? M.polyTan : M.poly;
  g.add(ext([[.12, .03], [.12, .072], [-.2, .072], [-.2, .03]], .056, silenced ? M.polyGrey : M.steel, { bevel: .005 }));     // upper
  g.add(ext([[.1, .032], [.1, -.012], [.07, -.026], [-.02, -.026], [-.06, -.016], [-.078, .004], [-.078, .032]], .05, body, { bevel: .005 })); // lower
  g.add(box(.004, .014, .045, M.dark, .029, .053, -.02));                                                     // ejection port
  if (silenced) {
    g.add(cyl(.028, .32, M.polyGrey, -.36, .05, 0, 20));                                                     // round shroud
    for (let i = 0; i < 5; i++) g.add(box(.058, .006, .03, M.dark, 0, .05, -.27 - i * .05));
    g.add(cyl(.024, .26, M.steel, -.65, .05, 0, 20)); for (let i = 0; i < 6; i++) g.add(cyl(.026, .006, M.steelLight, -.54 - i * .04, .05, 0, 20));
  } else {
    g.add(ext([[-.2, .07], [-.2, .01], [-.5, .01], [-.5, .07]], .058, M.poly, { bevel: .006 }));            // handguard
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.add(box(.002, .012, .045, M.dark, s * .03, .038, -.25 - i * .065));
    g.add(cyl(.011, .16, M.steel, -.58, .05)); g.add(cyl(.016, .06, M.steel, -.68, .05));
    for (let i = 0; i < 3; i++) g.add(box(.034, .004, .008, M.dark, 0, .05, -.665 - i * .014));
    g.add(cyl(.013, .09, M.poly, -.38, -.03, 0, 12)); g.children[g.children.length - 1].rotation.set(0, 0, 0); // foregrip
    const fg = g.children[g.children.length - 1]; fg.rotation.x = Math.PI / 2; fg.position.set(0, -.035, -.38);
  }
  rail(g, -.48, .11, .076, M);
  redDot(g, -.02, .084, M, silenced);
  g.add(box(.03, .01, .012, M.steel, 0, .066, .125)); // charging handle
  g.add(ext([[.045, -.02], [.085, -.02], [.125, -.122], [.09, -.132], [.06, -.03]], .034, body, { bevel: .006 })); // grip
  triggerGroup(g, .0, .0, M);
  const mag = new THREE.Group();
  mag.add(ext([[-.02, .0], [-.07, .0], [-.082, -.08], [-.102, -.17], [-.055, -.18], [-.038, -.09]], .03, silenced ? M.polyTan : M.polyGrey, { bevel: .004 }));
  for (let i = 0; i < 3; i++) mag.add(box(.032, .004, .03, M.dark, 0, -.04 - i * .035, -.06 - i * .008));
  mag.position.set(0, -.025, 0); g.add(mag);
  g.add(cyl(.016, .18, M.poly, .21, .05)); // buffer tube
  g.add(ext([[.18, .068], [.33, .062], [.335, -.055], [.3, -.062], [.21, -.002], [.18, .03]], .046, body, { bevel: .007, holes: [[[.235, .045], [.3, .045], [.3, .0], [.25, .02]]] }));
  g.add(box(.05, .13, .016, M.rubber, 0, .002, .34));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .05, silenced ? -.79 : -.72); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.03, .055, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.07, .088); rightHand.rotation.x = .35; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: silenced ? .03 : .016, sleeveDir: [-.6, -.55, .55] });
  if (silenced) { leftHand.position.set(0, .05, -.34); leftHand.rotation.set(Math.PI / 2, 0, -Math.PI / 2); }
  else { leftHand.position.set(0, -.035, -.38); leftHand.rotation.set(.05, 0, 0); }
  g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.164, -0.168, -0.605), aim: new THREE.Vector3(0, silenced ? -.1215 : -.114, -0.480) };
}

function buildLongshot(M) {
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.12, .025], [.12, .07], [-.28, .07], [-.28, .025]], .06, M.polyOlive, { bevel: .006 }));   // chassis upper
  g.add(cyl(.026, .38, M.steel, -.06, .058, 0, 20));                                                    // action
  g.add(cyl(.018, .7, M.steel, -.62, .058, 0, 16));                                                     // barrel
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const f = box(.004, .005, .5, M.dark, Math.cos(a) * .0175, .058 + Math.sin(a) * .0175, -.6); f.rotation.z = a; g.add(f); }
  g.add(rbox(.07, .05, .12, M.steel, 0, .058, -1.0, .01));                                              // muzzle brake
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) g.add(box(.004, .03, .018, M.dark, s * .036, .058, -.97 - i * .028));
  const bolt = new THREE.Group(); bolt.add(cyl(.006, .06, M.steelLight, 0, 0, .03, 8)); bolt.children[0].rotation.set(0, Math.PI / 2, 0);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.013, 12, 10), M.poly); knob.position.set(.06, 0, 0); bolt.add(knob);
  bolt.position.set(.0, .058, .06); g.add(bolt); parts.bolt = bolt;
  // scope
  g.add(cyl(.02, .36, M.poly, -.08, .135, 0, 20)); g.add(cyl(.036, .1, M.poly, -.3, .135, 0, 20, .022)); g.add(cyl(.03, .07, M.poly, .12, .135, 0, 20));
  g.add(cyl(.032, .004, M.lens, -.352, .135, 0, 20)); g.add(cyl(.026, .004, M.lens, .156, .135, 0, 20));
  for (const z of [-.12, .0]) { g.add(rbox(.034, .04, .022, M.steel, 0, .1, z, .004)); }
  const tur = new THREE.CylinderGeometry(.013, .013, .03, 14); { const t = new THREE.Mesh(tur, M.poly); t.position.set(0, .162, -.06); g.add(t); const t2 = new THREE.Mesh(tur, M.poly); t2.rotation.z = Math.PI / 2; t2.position.set(.03, .135, -.06); g.add(t2); }
  // stock with thumbhole, grip, magazine, folded bipod
  g.add(ext([[.12, .07], [.42, .06], [.43, -.08], [.37, -.085], [.2, -.03], [.12, .0]], .05, M.polyOlive, { bevel: .008, holes: [[[.17, .045], [.26, .045], [.25, .005], [.18, .01]]] }));
  g.add(box(.052, .15, .018, M.rubber, 0, -.01, .44)); g.add(box(.03, .02, .1, M.polyOlive, 0, .085, .32));
  g.add(ext([[.05, .025], [.09, .025], [.125, -.1], [.09, -.11], [.065, -.0]], .034, M.poly, { bevel: .006 }));
  triggerGroup(g, .02, .025, M);
  const mag = new THREE.Group(); mag.add(rbox(.04, .09, .1, M.poly, 0, -.03, -.08, .005)); mag.position.y = 0; g.add(mag);
  for (const s of [-1, 1]) { const leg = cyl(.006, .22, M.steel, -.45, .02, s * .018, 8); g.add(leg); }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .058, -1.07); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.03, .07, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.045, .09); rightHand.rotation.x = .3; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .03, sleeveDir: [-.6, -.5, .6] }); leftHand.position.set(0, .03, -.32); leftHand.rotation.set(Math.PI / 2, 0, -Math.PI / 2); g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.164, -0.199, -0.648), aim: new THREE.Vector3(0, -.135, -0.320) };
}

function buildViper(M) {
  const g = new THREE.Group(), parts = {};
  const slide = new THREE.Group();
  slide.add(ext([[.07, .034], [.07, .074], [-.118, .074], [-.126, .062], [-.124, .034]], .03, M.steel, { bevel: .003 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) slide.add(box(.002, .03, .003, M.dark, s * .0155, .055, .035 + i * .006));
  slide.add(box(.004, .012, .03, M.dark, .0155, .062, -.02));                       // ejection port
  slide.add(box(.004, .008, .006, M.steelLight, 0, .081, -.11)); slide.add(box(.018, .008, .008, M.steel, 0, .081, .06)); // sights
  g.add(slide); parts.slide = slide;
  g.add(cyl(.0075, .01, M.dark, -.13, .052, 0, 12));
  g.add(ext([[.055, .036], [-.12, .036], [-.12, .022], [-.04, .016], [.0, .0], [.05, .01]], .028, M.poly, { bevel: .003 })); // frame
  g.add(ext([[.012, .018], [.062, .026], [.086, -.088], [.042, -.098], [.018, -.03]], .03, M.poly, { bevel: .005 }));      // grip
  for (let i = 0; i < 5; i++) g.add(box(.031, .003, .002, M.dark, 0, -.01 - i * .015, .06 + i * .004));
  triggerGroup(g, -.01, .018, M);
  const mag = new THREE.Group(); mag.add(box(.024, .01, .045, M.poly, 0, -.1, .066)); g.add(mag); // baseplate (mag sits in the grip)
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .052, -.135); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.02, .062, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.3, -.5, .8] }); rightHand.position.set(.002, -.035, .045); rightHand.rotation.x = .3; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .024, sleeveDir: [-.55, -.5, .65] }); leftHand.position.set(-.012, -.045, .04); leftHand.rotation.set(.3, .25, 0); g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.137, -0.152, -0.563), aim: new THREE.Vector3(0, -.085, -0.576) };
}

function buildBrute(M) {
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.05, .02], [.05, .075], [-.05, .075], [-.06, .062], [-.06, .02], [-.02, .012], [.02, .012]], .03, M.steelLight, { bevel: .003, holes: [[[.032, .03], [.032, .066], [-.032, .066], [-.032, .03]]] }));
  g.add(cyl(.012, .2, M.steelLight, -.16, .056, 0, 16)); g.add(box(.012, .012, .2, M.steelLight, 0, .071, -.16)); // barrel + rib
  g.add(rbox(.02, .022, .17, M.steelLight, 0, .036, -.145, .004));                                                 // under-lug
  g.add(box(.004, .012, .006, M.steel, 0, .082, -.255));
  const cylG = new THREE.Group(); cylG.add(cyl(.028, .056, M.steelLight, 0, 0, 0, 24));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const f = box(.006, .006, .05, M.dark, Math.cos(a) * .027, Math.sin(a) * .027, 0); f.rotation.z = a; cylG.add(f); }
  cylG.position.set(0, .048, 0); g.add(cylG); parts.cylinder = cylG;
  const hammer = box(.008, .022, .012, M.steel, 0, .078, .052); hammer.rotation.x = -.4; g.add(hammer); parts.hammer = hammer;
  g.add(ext([[.03, .03], [.075, .024], [.105, -.078], [.068, -.1], [.04, -.03]], .034, M.wood, { bevel: .007 }));
  const tg = new THREE.Mesh(new THREE.TorusGeometry(.02, .003, 6, 16, Math.PI), M.steelLight); tg.rotation.set(0, Math.PI / 2, Math.PI); tg.position.set(0, .012, .01); g.add(tg);
  const trig = box(.005, .02, .005, M.steel, 0, .0, .01); trig.rotation.x = .3; g.add(trig);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .056, -.262); g.add(muzzle);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.3, -.5, .8] }); rightHand.position.set(.002, -.035, .062); rightHand.rotation.x = .38; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .025, sleeveDir: [-.55, -.5, .65] }); leftHand.position.set(-.014, -.04, .055); leftHand.rotation.set(.35, .25, 0); g.add(leftHand);
  return { group: g, muzzle, eject: null, mag: cylG, parts, rightHand, leftHand, hip: new THREE.Vector3(0.137, -0.152, -0.563), aim: new THREE.Vector3(0, -.083, -0.544) };
}

function buildHornet(M) {
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.12, .072], [-.18, .072], [-.24, .05], [-.24, .012], [-.05, .0], [.12, .006]], .052, M.polyGrey, { bevel: .008 }));
  g.add(box(.054, .006, .2, M.accent, 0, .045, -.06));
  g.add(cyl(.012, .07, M.steel, -.27, .035)); g.add(cyl(.018, .05, M.steel, -.32, .035));
  g.add(box(.004, .012, .04, M.dark, .027, .055, -.02));
  rail(g, -.16, .1, .076, M); redDot(g, -.03, .084, M);
  g.add(ext([[.035, .005], [.075, .005], [.11, -.11], [.075, -.12], [.05, -.02]], .032, M.poly, { bevel: .006 }));
  triggerGroup(g, -.01, .004, M);
  const fg = box(.022, .07, .025, M.poly, 0, -.03, -.19); fg.rotation.x = -.35; g.add(fg);
  const mag = new THREE.Group(); mag.add(ext([[-.06, .0], [-.098, .0], [-.105, -.19], [-.068, -.19]], .026, M.poly, { bevel: .004 })); g.add(mag);
  for (const s of [-1, 1]) { const st = cyl(.005, .22, M.steel, .23, .03, s * .02, 6); g.add(st); }
  g.add(box(.05, .08, .012, M.rubber, 0, .02, .34));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .035, -.35); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.028, .055, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.05, .075); rightHand.rotation.x = .35; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .014, sleeveDir: [-.6, -.55, .55] }); leftHand.position.set(0, -.04, -.195); leftHand.rotation.x = -.35; g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.151, -0.168, -0.563), aim: new THREE.Vector3(0, -.114, -0.480) };
}

function buildBreaker(M) {
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.1, .028], [.1, .072], [-.16, .072], [-.16, .028]], .054, M.steel, { bevel: .005 }));
  g.add(box(.004, .02, .05, M.dark, .027, .05, -.04));
  g.add(cyl(.015, .54, M.steel, -.43, .058, 0, 16)); g.add(cyl(.013, .46, M.steel, -.39, .028, 0, 14));
  { const bead = new THREE.Mesh(new THREE.SphereGeometry(.004, 8, 6), M.chrome); bead.position.set(0, .075, -.69); g.add(bead); }
  const pump = new THREE.Group(); pump.add(ext([[-.0, .05], [-.16, .05], [-.16, .006], [-.0, .006]], .05, M.polyOlive, { bevel: .009 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) pump.add(box(.003, .03, .006, M.dark, s * .026, .028, -.02 - i * .024));
  pump.position.z = -.26; g.add(pump); parts.pump = pump;
  g.add(ext([[.1, .065], [.4, .035], [.405, -.085], [.35, -.092], [.17, -.02], [.13, -.06], [.1, -.06], [.1, .0]], .044, M.wood, { bevel: .008 }));
  g.add(box(.046, .13, .016, M.rubber, 0, -.025, .41));
  triggerGroup(g, .03, .028, M);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .058, -.71); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.03, .05, -.04); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.035, .135); rightHand.rotation.x = .55; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .028, sleeveDir: [-.6, -.5, .6] }); leftHand.position.set(0, .028, -.08); leftHand.rotation.set(Math.PI / 2, 0, -Math.PI / 2); pump.add(leftHand);
  return { group: g, muzzle, eject, mag: null, parts, rightHand, leftHand, hip: new THREE.Vector3(0.164, -0.160, -0.662), aim: new THREE.Vector3(0, -.075, -0.480) };
}

function buildBastion(M) {
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.14, .03], [.14, .1], [-.22, .1], [-.24, .07], [-.24, .03]], .07, M.steel, { bevel: .006 }));
  const cover = new THREE.Group(); cover.add(rbox(.072, .02, .2, M.polyOlive, 0, .108, -.03, .006)); cover.add(box(.008, .01, .1, M.steel, 0, .122, -.03)); g.add(cover); parts.cover = cover;
  g.add(ext([[-.24, .095], [-.24, .02], [-.5, .02], [-.5, .095]], .066, M.polyOlive, { bevel: .008 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.add(box(.002, .018, .03, M.dark, s * .034, .06, -.27 - i * .038));
  g.add(cyl(.016, .26, M.steel, -.63, .062, 0, 16)); g.add(cyl(.022, .08, M.steel, -.78, .062, 0, 16));
  const handle = new THREE.Group(); handle.add(box(.012, .05, .012, M.steel, 0, .125, -.36)); handle.add(box(.012, .05, .012, M.steel, 0, .125, -.46)); handle.add(rbox(.02, .016, .14, M.poly, 0, .155, -.41, .006)); g.add(handle);
  for (const s of [-1, 1]) { const leg = cyl(.007, .26, M.steel, -.62, .03, s * .022, 8); g.add(leg); }
  g.add(ext([[.045, .03], [.085, .03], [.12, -.09], [.085, -.1], [.06, .0]], .034, M.poly, { bevel: .006 }));
  triggerGroup(g, .0, .03, M);
  const mag = new THREE.Group(); mag.add(rbox(.09, .12, .12, M.polyOlive, -.06, -.03, -.08, .012)); mag.add(box(.002, .08, .09, M.dark, -.106, -.03, -.08)); g.add(mag);
  g.add(ext([[.14, .095], [.42, .085], [.425, -.05], [.38, -.06], [.2, .01], [.14, .03]], .052, M.poly, { bevel: .008 }));
  g.add(box(.054, .14, .018, M.rubber, 0, .015, .43));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .062, -.83); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.036, .06, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.04, .09); rightHand.rotation.x = .35; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .034, sleeveDir: [-.6, -.5, .6] }); leftHand.position.set(0, .058, -.38); leftHand.rotation.set(Math.PI / 2, 0, -Math.PI / 2); g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.178, -0.213, -0.634), aim: new THREE.Vector3(0, -.125, -0.512) };
}

function buildTanto(M) {
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.0, .0], [-.15, .0], [-.185, .014], [-.175, .03], [.0, .032]], .006, M.chrome, { bevel: .002 }));
  g.add(box(.0065, .003, .15, M.steel, 0, .029, -.075));
  g.add(rbox(.04, .045, .012, M.steel, 0, .016, .006, .003));
  g.add(ext([[.01, .03], [.12, .027], [.125, .0], [.01, .002]], .026, M.poly, { bevel: .006 }));
  for (let i = 0; i < 5; i++) g.add(box(.028, .03, .004, M.rubber, 0, .016, .03 + i * .018));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .016, -.19); g.add(muzzle);
  const rightHand = makeHand(M, { side: 1, r: .016, sleeveDir: [.3, -.55, .75] }); rightHand.position.set(0, .016, .065); rightHand.rotation.set(-Math.PI / 2, 0, 0); g.add(rightHand);
  return { group: g, muzzle, eject: null, mag: null, parts, rightHand, leftHand: null, hip: new THREE.Vector3(0.178, -0.183, -0.563), aim: null };
}

function buildCharge(M) {
  const g = new THREE.Group(), parts = {};
  g.add(rbox(.16, .07, .2, M.poly, 0, 0, -.08, .012));
  g.add(rbox(.1, .012, .08, M.dark, 0, .04, -.11, .004));
  const screen = box(.07, .002, .05, new THREE.MeshBasicMaterial({ color: 0xff5a3a }), 0, .047, -.12); g.add(screen); parts.screen = screen;
  for (let i = 0; i < 6; i++) g.add(rbox(.018, .008, .016, M.polyGrey, -.03 + (i % 3) * .03, .042, -.06 + Math.floor(i / 3) * .022, .003));
  g.add(cyl(.006, .1, M.steel, -.14, .03, .06)); g.add(box(.17, .02, .02, M.polyTan, 0, -.03, -.08));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .05, -.2); g.add(muzzle);
  const rightHand = makeHand(M, { side: 1, r: .03, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.075, -.01, -.06); rightHand.rotation.set(-Math.PI / 2, 0, Math.PI / 2); g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .03, sleeveDir: [-.45, -.55, .7] }); leftHand.position.set(-.075, -.01, -.1); leftHand.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); g.add(leftHand);
  return { group: g, muzzle, eject: null, mag: null, parts, rightHand, leftHand, hip: new THREE.Vector3(0.05, -0.2, -0.5), aim: null };
}


function buildSparrow(M) { // burst rifle: compact, monolithic upper with an integrated optic
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.13, .028], [.13, .076], [-.3, .076], [-.33, .06], [-.33, .028]], .058, M.polyGrey, { bevel: .007 }));       // upper and handguard in one piece
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.add(box(.002, .016, .028, M.dark, s * .03, .05, -.14 - i * .038)); // vents
  g.add(box(.06, .006, .3, M.accent, 0, .03, -.12));
  g.add(ext([[.1, .03], [.1, -.012], [.06, -.028], [-.03, -.028], [-.07, -.012], [-.07, .03]], .052, M.poly, { bevel: .005 }));
  g.add(cyl(.012, .12, M.steel, -.39, .052)); g.add(rbox(.03, .03, .07, M.steel, 0, .052, -.47, .006));
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) g.add(box(.004, .014, .012, M.dark, s * .015, .052, -.455 - i * .016));
  g.add(box(.004, .012, .04, M.dark, .03, .056, -.02));
  rail(g, -.28, .12, .08, M); redDot(g, -.04, .088, M, true);
  g.add(ext([[.045, -.02], [.085, -.02], [.12, -.12], [.085, -.13], [.06, -.03]], .034, M.poly, { bevel: .006 }));
  triggerGroup(g, .0, .0, M);
  const vg = box(.02, .065, .024, M.poly, 0, -.035, -.24); vg.rotation.x = -.2; g.add(vg);
  const mag = new THREE.Group(); mag.add(ext([[-.02, .0], [-.072, .0], [-.08, -.075], [-.094, -.16], [-.05, -.168], [-.036, -.085]], .03, M.poly, { bevel: .004 }));
  for (let i = 0; i < 3; i++) mag.add(box(.032, .004, .03, M.accent, 0, -.04 - i * .035, -.058 - i * .008)); mag.position.set(0, -.026, 0); g.add(mag);
  g.add(ext([[.13, .072], [.32, .066], [.33, -.05], [.29, -.058], [.2, .0], [.13, .03]], .048, M.polyGrey, { bevel: .008, holes: [[[.2, .05], [.28, .05], [.28, .005], [.23, .02]]] }));
  g.add(box(.05, .12, .016, M.rubber, 0, .005, .335));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .052, -.51); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.03, .056, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.07, .088); rightHand.rotation.x = .35; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .014, sleeveDir: [-.6, -.55, .55] }); leftHand.position.set(0, -.04, -.245); leftHand.rotation.x = -.2; g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.162, -0.17, -0.6), aim: new THREE.Vector3(0, -.1255, -0.47) };
}

function buildFalcon(M) { // marksman rifle: long free-floated barrel, wooden furniture, low-power scope
  const g = new THREE.Group(), parts = {};
  g.add(ext([[.12, .028], [.12, .072], [-.22, .072], [-.22, .028]], .056, M.steel, { bevel: .005 }));
  g.add(ext([[-.22, .07], [-.22, .012], [-.56, .012], [-.56, .07]], .056, M.wood, { bevel: .008 }));
  g.add(cyl(.013, .3, M.steel, -.7, .05)); g.add(rbox(.036, .036, .08, M.steel, 0, .05, -.87, .008));
  for (let i = 0; i < 2; i++) for (const s of [-1, 1]) g.add(box(.004, .02, .014, M.dark, s * .018, .05, -.855 - i * .024));
  g.add(ext([[.1, .03], [.1, -.012], [.07, -.026], [-.02, -.026], [-.06, -.016], [-.078, .004], [-.078, .03]], .05, M.steel, { bevel: .005 }));
  g.add(box(.004, .012, .045, M.dark, .029, .053, -.02));
  // 2.5x scope
  g.add(cyl(.017, .24, M.poly, -.04, .128, 0, 18)); g.add(cyl(.028, .07, M.poly, -.19, .128, 0, 18, .018)); g.add(cyl(.024, .05, M.poly, .1, .128, 0, 18));
  g.add(cyl(.024, .004, M.lens, -.226, .128, 0, 18)); g.add(cyl(.02, .004, M.lens, .127, .128, 0, 18));
  for (const z of [-.1, .03]) g.add(rbox(.03, .05, .02, M.steel, 0, .1, z, .004));
  { const t = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .022, 12), M.poly); t.position.set(0, .15, -.04); g.add(t); }
  g.add(ext([[.045, -.02], [.085, -.02], [.12, -.12], [.085, -.13], [.06, -.03]], .034, M.wood, { bevel: .006 }));
  triggerGroup(g, .0, .0, M);
  const mag = new THREE.Group(); mag.add(rbox(.032, .085, .07, M.poly, 0, -.07, -.06, .005)); g.add(mag);
  g.add(ext([[.12, .07], [.4, .056], [.41, -.07], [.36, -.08], [.2, -.02], [.12, .01]], .046, M.wood, { bevel: .008 }));
  g.add(box(.048, .13, .016, M.rubber, 0, -.005, .415)); g.add(box(.03, .018, .12, M.wood, 0, .08, .3));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .05, -.92); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.03, .055, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.07, .088); rightHand.rotation.x = .35; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .03, sleeveDir: [-.6, -.5, .6] }); leftHand.position.set(0, .04, -.36); leftHand.rotation.set(Math.PI / 2, 0, -Math.PI / 2); g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.166, -0.19, -0.64), aim: new THREE.Vector3(0, -.128, -0.36) };
}

function buildJackal(M) { // machine pistol: extended magazine, compensator, folding front grip
  const g = new THREE.Group(), parts = {};
  const slide = new THREE.Group();
  slide.add(ext([[.07, .034], [.07, .074], [-.12, .074], [-.128, .062], [-.126, .034]], .031, M.polyGrey, { bevel: .003 }));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) slide.add(box(.002, .028, .003, M.dark, s * .016, .055, .04 + i * .007));
  slide.add(box(.004, .012, .03, M.dark, .016, .062, -.02));
  slide.add(box(.004, .008, .006, M.accent, 0, .081, -.11)); slide.add(box(.018, .008, .008, M.steel, 0, .081, .06));
  g.add(slide); parts.slide = slide;
  g.add(rbox(.032, .03, .05, M.steel, 0, .056, -.15, .005)); for (const s of [-1, 1]) g.add(box(.004, .008, .02, M.dark, s * .016, .066, -.15));
  g.add(ext([[.055, .036], [-.12, .036], [-.12, .02], [-.04, .016], [.0, .0], [.05, .01]], .029, M.poly, { bevel: .003 }));
  g.add(ext([[.012, .018], [.062, .026], [.086, -.088], [.042, -.098], [.018, -.03]], .03, M.poly, { bevel: .005 }));
  triggerGroup(g, -.01, .018, M);
  const fg = box(.016, .055, .02, M.poly, 0, -.005, -.09); fg.rotation.x = -.25; g.add(fg);
  const mag = new THREE.Group(); mag.add(ext([[.04, -.09], [.076, -.084], [.094, -.2], [.058, -.206]], .024, M.poly, { bevel: .003 })); mag.add(box(.026, .01, .044, M.accent, 0, -.205, .076)); g.add(mag);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .056, -.18); g.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(.02, .062, -.02); g.add(eject);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.3, -.5, .8] }); rightHand.position.set(.002, -.035, .045); rightHand.rotation.x = .3; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .012, sleeveDir: [-.55, -.5, .65] }); leftHand.position.set(0, -.02, -.092); leftHand.rotation.x = -.25; g.add(leftHand);
  return { group: g, muzzle, eject, mag, parts, rightHand, leftHand, hip: new THREE.Vector3(0.14, -0.155, -0.56), aim: new THREE.Vector3(0, -.085, -0.55) };
}

function buildThunder(M) { // shoulder rocket launcher: one reloadable rocket, side-mounted reflex sight
  const g = new THREE.Group(), parts = {};
  g.add(cyl(.056, 1.05, M.polyOlive, -.2, .06, 0, 24));
  g.add(cyl(.064, .09, M.poly, -.72, .06, 0, 24)); g.add(cyl(.07, .1, M.poly, .33, .06, 0, 24, .058));
  for (const z of [-.45, -.05, .18]) g.add(cyl(.06, .025, M.steel, z, .06, 0, 24));
  g.add(box(.006, .04, .3, M.dark, .056, .06, -.2)); g.add(box(.08, .012, .5, M.poly, 0, .118, -.2));
  { const sg = new THREE.Group(); sg.add(rbox(.036, .05, .06, M.poly, 0, 0, 0, .006)); const lens = new THREE.Mesh(new THREE.PlaneGeometry(.026, .03), new THREE.MeshStandardMaterial({ color: 0x88aacc, transparent: true, opacity: .2, roughness: 0, metalness: .5 })); lens.position.set(0, .01, -.031); sg.add(lens); const dot = new THREE.Mesh(new THREE.CircleGeometry(.0016, 10), M.dot); dot.position.set(0, .01, -.03); sg.add(dot); sg.position.set(-.085, .115, -.06); g.add(sg); }
  g.add(box(.03, .012, .07, M.steel, -.058, .1, -.06));
  g.add(ext([[.045, .0], [.085, .0], [.12, -.11], [.085, -.12], [.06, -.01]], .034, M.poly, { bevel: .006 })); triggerGroup(g, .01, .01, M);
  g.add(box(.03, .02, .1, M.poly, 0, .0, .04));
  const fgrip = box(.024, .085, .03, M.poly, 0, -.03, -.3); g.add(fgrip);
  const warhead = new THREE.Group(); { const cone = new THREE.Mesh(new THREE.ConeGeometry(.045, .14, 18), M.polyOlive); cone.rotation.x = -Math.PI / 2; cone.position.z = -.84; warhead.add(cone); warhead.add(cyl(.04, .05, M.steel, -.76, 0, 0, 18)); }
  warhead.position.y = .06; g.add(warhead); parts.warhead = warhead;
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .06, -.8); g.add(muzzle);
  const rightHand = makeHand(M, { side: 1, sleeveDir: [.35, -.55, .75] }); rightHand.position.set(.001, -.05, .088); rightHand.rotation.x = .35; g.add(rightHand);
  const leftHand = makeHand(M, { side: -1, r: .016, sleeveDir: [-.6, -.55, .55] }); leftHand.position.set(0, -.045, -.3); g.add(leftHand);
  return { group: g, muzzle, eject: null, mag: null, parts, rightHand, leftHand, hip: new THREE.Vector3(0.235, -0.2, -0.66), aim: new THREE.Vector3(.085, -.125, -0.5) };
}

const BUILDERS = { sparrow: buildSparrow, falcon: buildFalcon, jackal: buildJackal, thunder: buildThunder, charge: buildCharge, talon: M => buildTalon(M, false), whisper: M => buildTalon(M, true), longshot: buildLongshot, viper: buildViper, brute: buildBrute, hornet: buildHornet, breaker: buildBreaker, bastion: buildBastion, tanto: buildTanto };

// ---------- animator ----------
export class ViewModel {
  constructor(parent, sfx) {
    this.M = mats(); this.sfx = sfx;
    this.root = new THREE.Group(); parent.add(this.root);
    this.cache = {}; this.cur = null; this.def = null;
    this.t = 0; this.equipT = 1; this.kick = 0; this.kickRot = 0; this.kickYaw = 0; this.slideT = 0; this.boltT = 0; this.pumpT = 0;
    this.reload = null; this.inspectT = 0; this.sprintW = 0; this.knifeT = 0;
    this.casings = []; this.mags = []; this.casingGeo = null;
  }
  get busy() { return !!this.reload || this.equipT < .7; }
  equip(def) {
    if (this.cur) this.root.remove(this.cur.group);
    if (!this.cache[def.id]) {
      const m = BUILDERS[def.id](this.M); m.group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
      // the rear of the stock sits behind the camera in first person; hide it so it doesn't fill the screen
      const handParts = new Set(); for (const h of [m.rightHand, m.leftHand]) h?.traverse(o => handParts.add(o));
      const bb = new THREE.Box3(), c = new THREE.Vector3(); m.group.updateMatrixWorld(true);
      for (const o of [...m.group.children]) if (o.isMesh && !handParts.has(o)) { bb.setFromObject(o); if (bb.min.z > .11) o.visible = false; } m.magHome = m.mag ? m.mag.position.clone() : null; m.magParent = m.mag ? m.mag.parent : null; this.cache[def.id] = m; }
    this.cur = this.cache[def.id]; this.def = def; this.root.add(this.cur.group);
    this.equipT = 0; this.reload = null; this.inspectT = 0; this.slideT = 0; this.boltT = 0; this.pumpT = 0;
    if (this.cur.mag) { this.cur.magParent.add(this.cur.mag); this.cur.mag.position.copy(this.cur.magHome); this.cur.mag.rotation.set(0, 0, 0); this.cur.mag.visible = true; }
    this.sfx?.playSwitch?.();
  }
  fire() {
    const d = this.def, p = this.cur.parts; this.inspectT = 0;
    if (d.melee) { this.knifeT = 1; return; }
    this.kick = Math.min(1.4, this.kick + d.kick * 18); this.kickRot = Math.min(.5, this.kickRot + d.kick * 4); this.kickYaw = (Math.random() - .5) * d.kick * 3;
    if (p.slide) this.slideT = 1;
    if (p.cylinder) { p.cylinder.rotation.z += Math.PI / 3; this.hammerT = 1; }
    if (d.bolt) this.boltT = 1.0001; // bolt cycle after the shot
    if (d.pump) this.pumpT = 1.0001;
    if (this.cur.eject && !d.pump && !d.bolt) this.spawnCasing();
  }
  startReload(onFill, onShell) {
    if (this.reload || !this.def || this.def.melee) return false;
    this.reload = { t: 0, dur: this.def.reload / 1000, onFill, onShell, dropped: false, played: {} }; this.inspectT = 0; return true;
  }
  cancelReload() { if (this.reload && this.def.perShell) { this.reload = null; } }
  inspect() { if (!this.reload && this.equipT >= 1) this.inspectT = 2.4; }
  muzzleWorld(out) { return this.cur.muzzle.getWorldPosition(out); }
  spawnCasing(big = false) {
    if (!this.casingGeo) this.casingGeo = casingMesh(this.M);
    const c = this.casingGeo.clone(); if (big) c.scale.setScalar(1.6);
    const p = new THREE.Vector3(); this.cur.eject.getWorldPosition(p); this.root.parent.worldToLocal(p);
    c.position.copy(p); this.root.parent.add(c);
    this.casings.push({ m: c, v: new THREE.Vector3(.9 + Math.random() * .5, 1.1 + Math.random() * .5, .3 + Math.random() * .3), spin: new THREE.Vector3(Math.random() * 20, Math.random() * 20, 0), life: .7 });
  }
  dropMag() {
    const mag = this.cur.mag; if (!mag) return;
    const clone = mag.clone(); const wp = new THREE.Vector3(), wq = new THREE.Quaternion(); mag.getWorldPosition(wp); mag.getWorldQuaternion(wq);
    this.root.parent.worldToLocal(wp); clone.position.copy(wp); clone.quaternion.copy(this.root.parent.quaternion.clone().invert().multiply(wq));
    this.root.parent.add(clone); this.mags.push({ m: clone, v: new THREE.Vector3(0, -.4, 0), life: .8 });
    mag.visible = false;
  }
  // ctx: { dt, speed, sprint, grounded, swayX, swayY, bob:{x,y}, landDip, roll, ads }
  update(ctx) {
    if (!this.cur) return;
    const { dt } = ctx, d = this.def, cur = this.cur, p = cur.parts; this.t += dt;
    this.equipT = Math.min(1, this.equipT + dt / .45);
    const e = 1 - Math.pow(1 - this.equipT, 3);
    this.sprintW = THREE.MathUtils.damp(this.sprintW, ctx.sprint && ctx.speed > 4 && !this.reload ? 1 : 0, 8, dt);
    this.kick = THREE.MathUtils.damp(this.kick, 0, 14, dt); this.kickRot = THREE.MathUtils.damp(this.kickRot, 0, 11, dt); this.kickYaw = THREE.MathUtils.damp(this.kickYaw, 0, 12, dt);
    const ads = ctx.ads || 0;
    // base pose blends hip -> aim-down-sights
    const pos = cur.hip.clone(); if (cur.aim && ads > 0) pos.lerp(cur.aim, ads);
    const rot = new THREE.Euler(.075 * (1 - ads), .085 * (1 - ads), -.03 * (1 - ads)); // nose up-left toward the crosshair, stock down-right // barrel converges slightly toward the crosshair
    // idle breathing, walk bob, sway
    const breathe = Math.sin(this.t * 1.6) * .0025 * (1 - ads * .8);
    pos.x += -ctx.swayX * .6 * (1 - ads * .7) + ctx.bob.x * .35 * (1 - ads * .85);
    pos.y += breathe + ctx.swayY * .5 * (1 - ads * .7) + ctx.bob.y * .45 * (1 - ads * .85) - ctx.landDip * .25;
    rot.y += -ctx.swayX * 1.6 * (1 - ads * .7); rot.x += ctx.swayY * 1.2; rot.z += ctx.roll * .8 + ctx.bob.x * .5;
    // sprint pose
    pos.x += this.sprintW * .04; pos.y -= this.sprintW * .05; pos.z += this.sprintW * .03; rot.y += this.sprintW * .7; rot.x -= this.sprintW * .35; rot.z += this.sprintW * .25;
    // recoil
    pos.z += this.kick * .045; pos.y += this.kick * .006; rot.x += this.kickRot; rot.y += this.kickYaw;
    // equip / switch
    pos.y -= (1 - e) * .25; rot.x -= (1 - e) * .9;
    // inspect: turn the weapon to show its side, then back
    if (this.inspectT > 0) { this.inspectT -= dt; const k = Math.sin(Math.min(1, (2.4 - this.inspectT) / 2.4) * Math.PI); rot.y += k * 1.0; rot.z += k * .55; pos.x -= k * .05; pos.y += k * .02; }
    // knife slash
    if (this.knifeT > 0) { this.knifeT = Math.max(0, this.knifeT - dt / .35); const k = Math.sin((1 - this.knifeT) * Math.PI); rot.z += k * 1.2; rot.y += k * .8; pos.x -= k * .1; pos.z -= k * .08; }
    // slide / hammer / bolt / pump actions
    if (p.slide) { this.slideT = Math.max(0, this.slideT - dt / .09); p.slide.position.z = this.slideT * .03; }
    if (p.hammer) { this.hammerT = Math.max(0, (this.hammerT || 0) - dt / .2); p.hammer.rotation.x = -.4 + (1 - this.hammerT) * 0; }
    if (p.bolt && this.boltT > 0) {
      this.boltT = Math.max(0, this.boltT - dt / .75); const k = 1 - this.boltT;
      const up = Math.min(1, k / .2), back = Math.min(1, Math.max(0, (k - .2) / .3)) - Math.min(1, Math.max(0, (k - .55) / .3)), down = Math.min(1, Math.max(0, (k - .85) / .15));
      p.bolt.rotation.z = (up - down) * 1.1; p.bolt.position.z = .06 + back * .09; rot.z -= (up - down) * .12;
      if (k > .45 && !this._ejected) { this._ejected = true; this.spawnCasing(true); this.sfx?.playClick?.(900); } if (this.boltT === 0) this._ejected = false;
    }
    if (p.pump && this.pumpT > 0) {
      this.pumpT = Math.max(0, this.pumpT - dt / .55); const k = 1 - this.pumpT, back = Math.sin(Math.min(1, Math.max(0, (k - .15) / .7)) * Math.PI);
      p.pump.position.z = -.26 + back * .09; pos.z += back * .01;
      if (k > .45 && !this._ejected) { this._ejected = true; this.spawnCasing(true); this.sfx?.playClick?.(700); } if (this.pumpT === 0) this._ejected = false;
    }
    // reload choreography
    const R = this.reload;
    if (R) {
      R.t += dt;
      if (d.perShell) { // shotgun: tilt, insert shells one by one
        const per = R.dur; const k = Math.min(1, R.t / .25); rot.z += k * .35; rot.x += k * .15; pos.y -= k * .02;
        if (cur.leftHand) cur.leftHand.position.y = .028 - Math.abs(Math.sin(R.t / per * Math.PI)) * .06;
        if (R.t > .25 + per * ((R.shells || 0) + 1)) { R.shells = (R.shells || 0) + 1; this.sfx?.playClick?.(1500); if (!R.onShell()) { this.reload = null; this.pumpT = 1.0001; if (cur.leftHand) cur.leftHand.position.y = .028; } }
      } else {
        const k = R.t / R.dur;
        const tilt = Math.sin(Math.min(1, k / .2) * Math.PI / 2) * (1 - Math.max(0, (k - .8) / .2));
        rot.z += tilt * .55; rot.x += tilt * .25; pos.y -= tilt * .03; pos.x -= tilt * .02;
        const mag = cur.mag, lh = cur.leftHand;
        if (p.cylinder) { // revolver: swing cylinder out, eject, load, close
          const out = Math.min(1, Math.max(0, (k - .1) / .12)) * (1 - Math.min(1, Math.max(0, (k - .78) / .1)));
          p.cylinder.position.x = -.035 * out; rot.z += out * .3;
          if (k > .25 && !R.dropped) { R.dropped = true; for (let i = 0; i < 6; i++) { const c = (this.casingGeo || (this.casingGeo = casingMesh(this.M))).clone(); const wp = new THREE.Vector3(); p.cylinder.getWorldPosition(wp); this.root.parent.worldToLocal(wp); c.position.copy(wp); c.rotation.y = Math.PI / 2; this.root.parent.add(c); this.casings.push({ m: c, v: new THREE.Vector3((Math.random() - .5) * .3, -.6, .2), spin: new THREE.Vector3(Math.random() * 6, 0, Math.random() * 6), life: .7 }); } this.sfx?.playClick?.(1200); }
          if (k > .6 && !R.played.load) { R.played.load = true; this.sfx?.playClick?.(1600); }
          if (k > .82 && !R.played.close) { R.played.close = true; this.sfx?.playClick?.(800); }
        } else if (mag) {
          if (k > .18 && !R.dropped) { R.dropped = true; this.dropMag(); this.sfx?.playClick?.(1800); }
          if (lh) { const down = Math.min(1, Math.max(0, (k - .2) / .15)) * (1 - Math.min(1, Math.max(0, (k - .45) / .15))); lh.visible = down < .6; }
          if (k > .45 && k < .7) { // new magazine rises into the well
            mag.visible = true; const u = (k - .45) / .25; mag.position.copy(cur.magHome); mag.position.y -= (1 - u) * .18; mag.rotation.x = (1 - u) * .3;
          } else if (k >= .7) { mag.position.copy(cur.magHome); mag.rotation.x = 0; if (!R.played.in) { R.played.in = true; this.sfx?.playClick?.(1100); } }
          if (k > .78 && !R.played.rack) { R.played.rack = true; pos.z += .02; if (p.slide) this.slideT = 1; if (p.bolt) this.boltT = .6; this.sfx?.playClick?.(700); }
        }
        if (k >= 1) { if (lh) lh.visible = true; this.reload = null; R.onFill(); }
      }
    }
    this.root.position.copy(pos); this.root.rotation.copy(rot);
    // physics for ejected casings and dropped magazines (camera space)
    for (let i = this.casings.length - 1; i >= 0; i--) { const c = this.casings[i]; c.life -= dt; c.v.y -= 4 * dt; c.m.position.addScaledVector(c.v, dt * .35); c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt; if (c.life <= 0) { c.m.parent.remove(c.m); this.casings.splice(i, 1); } }
    for (let i = this.mags.length - 1; i >= 0; i--) { const c = this.mags[i]; c.life -= dt; c.v.y -= 3 * dt; c.m.position.addScaledVector(c.v, dt * .5); c.m.rotation.x += dt * 2; if (c.life <= 0) { c.m.parent.remove(c.m); this.mags.splice(i, 1); } }
  }
}

// Weapon model without hands, for icons and weapons lying in the world.
export function buildWeaponModel(id) {
  const m = BUILDERS[id](mats());
  for (const h of [m.rightHand, m.leftHand]) if (h) h.parent?.remove(h);
  return m.group;
}

// Renders each weapon side-on as a white silhouette (PNG data URL) so the HUD and buy menu use the real models.
export function weaponIcons(renderer, ids, w = 256, h = 96) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 10);
  scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), buf = new Uint8Array(w * h * 4);
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const ctx = canvas.getContext('2d');
  const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  const prevTone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const out = {};
  for (const id of ids) {
    const g = buildWeaponModel(id); // viewed from +X, the barrel (-Z) points to screen right
    const holder = new THREE.Group(); holder.add(g); scene.add(holder);
    holder.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(holder), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
    const half = Math.max(s.z / 2 * h / w, s.y / 2) * 1.08;
    cam.left = -half * w / h; cam.right = half * w / h; cam.top = half; cam.bottom = -half; cam.position.set(c.x + 3, c.y, c.z); cam.lookAt(c); cam.updateProjectionMatrix();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); // flip
    ctx.clearRect(0, 0, w, h); ctx.putImageData(img, 0, 0); out[id] = canvas.toDataURL('image/png');
    scene.remove(holder);
  }
  renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevClear, prevAlpha); renderer.toneMapping = prevTone; rt.dispose();
  return out;
}
