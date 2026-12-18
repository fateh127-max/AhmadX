// First-person weapon models with PBR materials (polymer, blued steel, wood).
import * as THREE from 'three';

const M = {
  poly: new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: .62, metalness: .05 }),
  polyTan: new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: .7, metalness: .02 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: .3, metalness: .92 }),
  bright: new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: .18, metalness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: .55, metalness: 0 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x4a5236, roughness: .7, metalness: .1 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x223344, roughness: .05, metalness: .6, emissive: 0x0a1a28 }),
  glove: new THREE.MeshStandardMaterial({ color: 0x2c2a26, roughness: .85 }),
};

function P(g, geo, mat, pos, rot = [0, 0, 0]) { const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.castShadow = false; g.add(m); return m; }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, l, s = 16) => new THREE.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2);

function hands(g, y, z, back = true) {
  // simple gloved hands so the gun is held, not floating
  P(g, new THREE.CapsuleGeometry(.055, .12, 4, 8), M.glove, [.30, y - .12, z + .14], [.35, 0, 0]);
  P(g, new THREE.CapsuleGeometry(.07, .38, 4, 8), M.olive, [.36, y - .2, z + .42], [1.1, 0, -.12]);
  if (back) { P(g, new THREE.CapsuleGeometry(.05, .12, 4, 8), M.glove, [.30, y - .1, z - .3], [1.3, 0, 0]); P(g, new THREE.CapsuleGeometry(.065, .4, 4, 8), M.olive, [.12, y - .22, z - .12], [1.25, 0, .9]); }
}

export function buildWeapon(name) {
  const g = new THREE.Group(); const muzzle = new THREE.Object3D(); g.add(muzzle);
  if (name === 'Combat Knife') {
    P(g, box(.07, .08, .3), M.poly, [.34, -.3, -.66], [.08, 0, -.2]);
    P(g, box(.13, .03, .03), M.steel, [.34, -.27, -.82], [.08, 0, -.2]);
    const blade = P(g, box(.012, .07, .42), M.bright, [.34, -.25, -1.03], [.06, 0, -.2]); blade.scale.set(1, 1, 1);
    P(g, new THREE.CapsuleGeometry(.055, .12, 4, 8), M.glove, [.34, -.33, -.66], [Math.PI / 2, 0, -.2]);
    muzzle.position.set(.34, -.25, -1.2);
  } else if (name === 'Glock 17') {
    P(g, box(.11, .1, .52), M.steel, [.30, -.19, -.86]);
    P(g, box(.1, .07, .46), M.poly, [.30, -.26, -.84]);
    P(g, box(.1, .3, .16), M.poly, [.30, -.39, -.66], [.2, 0, 0]);
    P(g, box(.015, .025, .02), M.steel, [.30, -.13, -1.08]); P(g, box(.05, .025, .02), M.steel, [.30, -.13, -.64]);
    P(g, cyl(.018, .03), M.steel, [.30, -.19, -1.12]);
    P(g, new THREE.CapsuleGeometry(.065, .12, 4, 8), M.glove, [.30, -.44, -.66], [.2, 0, 0]);
    P(g, new THREE.CapsuleGeometry(.075, .36, 4, 8), M.olive, [.31, -.52, -.36], [1.25, 0, 0]);
    muzzle.position.set(.30, -.19, -1.15);
  } else if (name === 'MX-4 Rifle') {
    P(g, box(.13, .15, .62), M.poly, [.30, -.22, -.92]);           // receiver
    P(g, box(.11, .12, .46), M.poly, [.30, -.24, -1.42]);          // handguard
    P(g, box(.04, .02, 1.0), M.steel, [.30, -.135, -1.15]);        // top rail
    P(g, cyl(.02, .5), M.steel, [.30, -.22, -1.86]);              // barrel
    P(g, cyl(.032, .1), M.steel, [.30, -.22, -2.12]);             // flash hider
    P(g, box(.08, .26, .12), M.poly, [.30, -.4, -1.08], [.25, 0, 0]); // magazine
    P(g, box(.08, .18, .1), M.poly, [.30, -.36, -.74], [-.3, 0, 0]);  // grip
    P(g, box(.1, .14, .36), M.polyTan, [.30, -.24, -.48]);          // stock
    P(g, box(.06, .07, .14), M.steel, [.30, -.09, -.98]); P(g, cyl(.028, .05), M.glass, [.30, -.09, -1.06]); // red-dot
    hands(g, -.22, -.74);
    muzzle.position.set(.30, -.22, -2.18);
  } else if (name === 'Pump Shotgun') {
    P(g, box(.12, .14, .5), M.steel, [.30, -.22, -.92]);
    P(g, cyl(.03, 1.0), M.steel, [.30, -.19, -1.6]);
    P(g, cyl(.026, .8), M.steel, [.30, -.25, -1.5]);
    P(g, box(.13, .11, .32), M.wood, [.30, -.27, -1.38]);          // pump
    P(g, box(.1, .17, .44), M.wood, [.30, -.27, -.5], [-.12, 0, 0]); // stock
    hands(g, -.22, -.78);
    muzzle.position.set(.30, -.19, -2.12);
  } else if (name === 'SR-1 Sniper') {
    P(g, box(.12, .14, .7), M.olive, [.30, -.23, -.95]);
    P(g, cyl(.022, 1.0), M.steel, [.30, -.21, -1.75]);
    P(g, cyl(.035, .14), M.steel, [.30, -.21, -2.28]);
    P(g, cyl(.045, .5), M.steel, [.30, -.09, -.96]);              // scope tube
    P(g, cyl(.06, .1), M.steel, [.30, -.09, -1.24]); P(g, cyl(.055, .02), M.glass, [.30, -.09, -1.3]);
    P(g, box(.1, .16, .46), M.olive, [.30, -.27, -.42], [-.08, 0, 0]);
    P(g, box(.05, .08, .07), M.steel, [.36, -.18, -.72]);          // bolt
    hands(g, -.23, -.8);
    muzzle.position.set(.30, -.21, -2.36);
  } else {
    P(g, cyl(.13, 1.25, 24), M.olive, [.30, -.2, -1.02]);
    P(g, cyl(.15, .12, 24), M.steel, [.30, -.2, -1.66]);
    P(g, cyl(.15, .1, 24), M.steel, [.30, -.2, -.42]);
    P(g, box(.07, .2, .1), M.poly, [.30, -.37, -.86], [.15, 0, 0]);
    P(g, box(.06, .12, .16), M.steel, [.22, -.06, -1.0]);
    hands(g, -.2, -.86, false);
    muzzle.position.set(.30, -.2, -1.72);
  }
  g.userData.muzzle = muzzle;
  return g;
}
