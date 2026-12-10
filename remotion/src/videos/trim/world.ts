// Trim the Cat (1799-1804): ship decks, rope climb, Australia circumnavigation,
// Porpoise reef wreck, Mauritius prison, tribute, compass, library statue.
// Warm/respectful, no captions.
// Bridge look values unchanged (day az75/el48, golden az6/el7).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, Kit, kitClone } from "./build";
import { beam, ctex, planksHD, grassHD, cloudHD, roofHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import { FPS, D0, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 128 - 128, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {}; // locked look: day az75/el48, golden az6/el7 from lights.ts
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const bx = (mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  mesh(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
const sph = (mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) =>
  mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const cableBetween = (mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = 0.045) => {
  const d = b.clone().sub(a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private deck = new THREE.Group(); private hull = new THREE.Group();
  private aus = new THREE.Group(); private reef = new THREE.Group();
  private prison = new THREE.Group(); private study = new THREE.Group();
  private library = new THREE.Group(); private compassG = new THREE.Group();
  private gate = new THREE.Group(); private needle = new THREE.Group();
  private flagG = new THREE.Group(); private books = new THREE.Group();
  private chartG = new THREE.Group(); private timeG = new THREE.Group();
  private leakG = new THREE.Group(); private routeShip = new THREE.Group();
  private crateG = new THREE.Group(); private clockHands = new THREE.Group();
  private pages: THREE.Mesh[] = []; private birds: THREE.Mesh[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph2 = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    const M = (key: string, color: string) => lam(key, () => ({ color }));
    const cream = M("cream", "#f0d9a8"), white = M("white", "#f7f2e4"), stone = M("stone", "#b8ab94");
    const wood = lam("woodBeam", () => ({ map: beam() })), planks = lam("planksHD", () => ({ map: planksHD() }));
    const glass = M("glass", "#7fb6c9"), red = M("red", "#c0353a"), terra = M("terra", "#b85c38");
    const grass = M("grass", "#6f9a48"), sand = M("sand", "#d9bd8a");
    const seaM = M("sea", "#2f7fb8"), seaD = M("seaD", "#256a9e"), hillM = M("hill", "#5d8a4a");
    const dark = M("dark", "#3a2f28"), navy = M("navy", "#1f3a6e"), gold = M("gold", "#e8b93a");
    const coral = M("coral", "#e87a8a"), coral2 = M("coral2", "#e89a4a"), bronzeM = M("bronze", "#7a5a34");
    const sailM = M("sail", "#f4ecd8"), ropeM = M("rope", "#a07a4c");
    const ocean = (G: THREE.Group, y = -1.1) => {
      G.add(bx(seaM, -70, y - 0.1, -70, 70, y, 24));
      for (let i = 0; i < 22; i++) { const w = sph(white, 1, -34 + (i * 37) % 68, y + 0.05, -14 - (i * 13) % 26, 1.9, 0.12, 0.55); w.castShadow = false; G.add(w); }
      for (let i = 0; i < 5; i++) { const h = sph(hillM, 10, -44 + i * 22, y, -46 - (i % 2) * 8, 1.5, 0.4, 0.8); h.castShadow = false; G.add(h); }
    };
    const shipRig = (G: THREE.Group, mx: number, mz: number, hgt: number) => {
      G.add(cyl(wood, 0.16, 0.22, hgt, mx, hgt / 2, mz, 10));
      for (const [sy, sw] of [[0.72, 3.6], [0.5, 4.4]] as const) {
        const sail = bx(sailM, mx - sw / 2, hgt * sy - 1.15, mz - 0.09, mx + sw / 2, hgt * sy + 1.15, mz + 0.09);
        G.add(sail); G.add(cyl(wood, 0.07, 0.07, sw + 0.7, mx, hgt * sy + 1.2, mz, 8)).children;
        const yard = G.children[G.children.length - 1] as THREE.Mesh; yard.rotation.z = Math.PI / 2;
      }
      G.add(cableBetween(ropeM, V(mx, hgt - 0.2, mz), V(mx - 3.4, 0.4, mz + 3.4), 0.035));
      G.add(cableBetween(ropeM, V(mx, hgt - 0.2, mz), V(mx + 3.4, 0.4, mz + 3.4), 0.035));
    };
    const barrel = (G: THREE.Group, x: number, z: number, s = 1) => {
      G.add(cyl(wood, 0.52 * s, 0.46 * s, 1.05 * s, x, 0.52 * s, z, 14));
      G.add(mesh(new THREE.TorusGeometry(0.52 * s, 0.05 * s, 8, 20), dark, x, 0.82 * s, z)).children;
      (G.children[G.children.length - 1] as THREE.Mesh).rotation.x = Math.PI / 2;
    };

    // ---------- ship deck (Reliance / Investigator / schooner) ----------
    {
      const G = this.deck; ocean(G);
      G.add(bx(planks, -11, -0.12, -7.5, 11, 0, 9));
      G.add(bx(wood, -11, 0, -7.5, 11, 1.05, -7.1));            // stern bulwark
      G.add(bx(navy, -11, 0.72, -7.12, 11, 1.05, -7.05));
      for (const sx of [-1, 1]) { G.add(bx(wood, sx * 10.6 - 0.2, 0, -7.5, sx * 10.6 + 0.2, 1.0, 9)); }
      for (let i = 0; i < 9; i++) G.add(bx(wood, -9.6 + i * 2.4, 0, -6.9, -9.35 + i * 2.4, 1.35, -6.7));
      shipRig(G, -4.6, -4.6, 11.5); shipRig(G, 4.6, -4.6, 10.5);
      // ship wheel + cabin block
      G.add(bx(wood, -2.2, 0, -6.6, 2.2, 2.0, -5.2));
      G.add(bx(glass, -1.7, 1.15, -5.18, 1.7, 1.8, -5.1));
      const wheelG = new THREE.Group(); wheelG.position.set(0, 2.9, -5.0);
      wheelG.add(mesh(new THREE.TorusGeometry(0.85, 0.09, 8, 24), wood, 0, 0, 0));
      for (let i = 0; i < 4; i++) { const sp = bx(wood, -0.05, -0.95, -0.05, 0.05, 0.95, 0.05); sp.rotation.z = i * Math.PI / 4; wheelG.add(sp); }
      G.add(wheelG);
      barrel(G, -6.4, 1.8); barrel(G, 6.5, 2.0); barrel(G, 7.3, 0.9, 0.85); barrel(G, -7.2, 0.7, 0.85);
      // crate stack under Trim (height scaled per shot)
      const C = this.crateG; C.position.set(0, 0, 2.5);
      C.add(bx(wood, -0.95, 0, -0.8, 0.95, 1.0, 0.8));
      C.add(bx(terra, -0.98, 0.44, -0.83, 0.98, 0.56, 0.83));
      C.add(bx(red, -0.8, 1.0, -0.65, 0.8, 1.12, 0.65));       // cushion
      G.add(C);
      // ensign flag (red ensign-ish, no text)
      const F = this.flagG; F.position.set(0, 0, -6.4);
      F.add(cyl(wood, 0.06, 0.08, 7.6, 0, 3.8, 0, 8));
      F.add(bx(red, 0.08, 6.35, -0.04, 2.7, 7.55, 0.04));
      F.add(bx(navy, 0.08, 6.95, -0.06, 1.35, 7.55, 0.06));
      F.add(bx(white, 0.08, 7.18, -0.07, 1.35, 7.32, 0.07));
      G.add(F);
      // chart table (shot 5): parchment with coastline squiggle, dividers
      const CH = this.chartG; CH.position.set(-0.4, 0, 0.9);
      CH.add(bx(wood, -2.4, 0.78, -0.9, 2.4, 0.92, 0.9));
      for (const sx of [-1, 1]) CH.add(bx(dark, sx * 2.1 - 0.1, 0, -0.7, sx * 2.1 + 0.1, 0.8, 0.7));
      CH.add(bx(cream, -2.1, 0.93, -0.7, 2.1, 0.98, 0.7));
      for (let i = 0; i < 7; i++) CH.add(sph(seaD, 0.3, -1.7 + i * 0.55, 1.0, Math.sin(i * 1.3) * 0.35, 1.2, 0.18, 0.7));
      CH.add(cyl(gold, 0.3, 0.34, 0.16, 1.55, 1.06, 0.35, 16));
      G.add(CH);
      // astronomer's timepiece (shot 6): brass clock on stand
      const TG = this.timeG; TG.position.set(2.6, 0, 1.1);
      TG.add(bx(wood, -0.55, 0, -0.4, 0.55, 1.15, 0.4));
      const face = cyl(cream, 0.72, 0.72, 0.16, 0, 1.95, 0, 24); face.rotation.x = Math.PI / 2; TG.add(face);
      TG.add(mesh(new THREE.TorusGeometry(0.72, 0.09, 8, 28), gold, 0, 1.95, 0.09));
      this.clockHands.position.set(0, 1.95, 0.12);
      this.clockHands.add(bx(dark, -0.045, 0, -0.03, 0.045, 0.55, 0.03));
      const minH = bx(red, -0.035, 0, -0.03, 0.035, 0.64, 0.03); minH.rotation.z = 2.0; this.clockHands.add(minH);
      TG.add(this.clockHands); G.add(TG);
      // leak jets + buckets (shot 9)
      const LK = this.leakG;
      for (let i = 0; i < 3; i++) {
        const jet = cyl(glass, 0.09, 0.2, 2.4, -6.5 + i * 1.1, 0.9, -3.4, 10);
        jet.rotation.z = 0.9; jet.rotation.x = 0.4; LK.add(jet);
        LK.add(sph(white, 0.55, -5.6 + i * 1.1, 0.16, -2.5, 1.5, 0.35, 1));
      }
      barrel(LK, 5.6, 3.4, 0.8); barrel(LK, -5.8, 3.6, 0.8);
      G.add(LK);
      const b = new Batch();
      for (const [x, z, h] of [[-13, -13, 7], [13.5, -14, 8]] as const) prop(b, kit, "tree_oak", x, -0.4, z, h);
      b.build(G, false);
      R.add(G);
    }
    // ---------- hull + rope (kitten overboard) ----------
    {
      const G = this.hull; ocean(G, 0);
      G.add(bx(planks, -11, 1.03, -8, 11, 1.15, 1.3));           // deck platform
      G.add(bx(wood, -11, 0, 1.15, 11, 1.15, 1.45));            // hull side facing camera
      G.add(bx(navy, -11, 0.78, 1.42, 11, 1.15, 1.5));
      for (let i = 0; i < 7; i++) { const ph = cyl(gold, 0.3, 0.3, 0.1, -8.4 + i * 2.8, 0.45, 1.48, 16); ph.rotation.x = Math.PI / 2; G.add(ph); }
      shipRig(G, -5.2, -4.8, 11); shipRig(G, 5.2, -4.8, 10);
      G.add(cableBetween(ropeM, V(0, 4.9, 2.6), V(0, 0.1, 2.6), 0.055)); // climbing rope
      G.add(cyl(wood, 0.09, 0.11, 3.4, 0, 4.35, 1.9, 8)).children;
      (G.children[G.children.length - 1] as THREE.Mesh).rotation.x = Math.PI / 2.6;
      barrel(G, -6.6, -0.6); barrel(G, 6.8, -0.8);
      R.add(G);
    }
    // ---------- Australia circumnavigation ----------
    {
      const G = this.aus; ocean(G, -0.55);
      G.add(bx(planks, -11, -0.12, 2.2, 11, 0, 9));              // foreground deck strip
      const land = new THREE.Group(); land.position.set(0, 0.25, -7.6); land.scale.set(1.12, 1.7, 1.12);
      const blobAt = (x: number, z: number, sx: number, sz: number, m: THREE.Material) => { const s = sph(m, 1, x, 0.1, z, sx, 0.55, sz); land.add(s); };
      blobAt(-4.5, -1, 5.2, 3.4, sand); blobAt(0, -2.2, 6.4, 3.8, M("ausTan", "#d9a45e"));
      blobAt(4.8, -1.2, 4.6, 3.2, sand); blobAt(5.6, 1.6, 2.6, 2.0, hillM);
      blobAt(-3.4, 1.8, 3.4, 2.2, hillM); blobAt(0.6, 1.4, 4.2, 2.4, M("ausRed", "#c47a4a"));
      blobAt(7.6, -4.6, 1.5, 2.6, hillM);                       // cape york-ish
      blobAt(6.4, 4.6, 1.3, 0.9, hillM);                        // tasmania-ish
      G.add(land);
      const ring = mesh(new THREE.TorusGeometry(10.6, 0.14, 8, 64), gold, 0, 0.35, -9);
      ring.rotation.x = Math.PI / 2; ring.scale.set(1.18, 0.62, 1); G.add(ring);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; G.add(sph(white, 0.3, Math.cos(a) * 12.5, 0.42, -9 + Math.sin(a) * 6.6, 1, 0.6, 1)); }
      const RS = this.routeShip;
      RS.add(bx(wood, -1.15, 0, -0.42, 1.15, 0.55, 0.42));
      RS.add(cyl(wood, 0.06, 0.08, 2.5, 0, 1.5, 0, 8));
      RS.add(bx(sailM, -0.75, 1.35, -0.06, 0.75, 2.55, 0.06));
      RS.add(bx(red, 0.05, 2.62, -0.03, 0.85, 2.95, 0.03));
      G.add(RS);
      barrel(G, -6.8, 3.4); barrel(G, 6.9, 3.4);
      const C2 = new THREE.Group(); C2.position.set(-1.85, 0, 3.0);
      C2.add(bx(wood, -0.9, 0, -0.75, 0.9, 0.8, 0.75)); C2.add(bx(red, -0.75, 0.8, -0.6, 0.75, 0.92, 0.6));
      G.add(C2);
      R.add(G);
    }
    // ---------- Porpoise reef wreck ----------
    {
      const G = this.reef; ocean(G, -0.35);
      G.add(bx(sand, -12, -0.1, -2, 12, 0, 9));                  // reef sand spit
      for (let i = 0; i < 14; i++) {
        const x = -10 + (i * 53) % 20, z = -1.6 - (i * 29) % 4;
        G.add(mesh(new THREE.ConeGeometry(0.55, 1.5 + (i % 3) * 0.5, 7), i % 2 ? coral : coral2, x, 0.55, z));
        G.add(sph(i % 2 ? coral2 : coral, 0.5, x + 0.7, 0.15, z + 0.5, 1.2, 0.55, 1));
      }
      const wreck = new THREE.Group(); wreck.position.set(-0.8, 0.1, -9.5); wreck.rotation.z = 0.15;
      wreck.add(bx(wood, -5.4, 0, -1.1, 5.4, 1.7, 1.1));
      wreck.add(bx(navy, -5.4, 1.25, 1.08, 5.4, 1.7, 1.18));
      wreck.add(cyl(wood, 0.14, 0.2, 8.6, -2.4, 5.4, 0, 10));
      const torn = bx(sailM, -4.6, 5.2, -0.08, -0.2, 8.2, 0.08); torn.rotation.z = -0.16; wreck.add(torn);
      const mast2 = cyl(wood, 0.11, 0.15, 6.4, 2.8, 3.6, 0, 10); mast2.rotation.z = 0.72; wreck.add(mast2);
      G.add(wreck);
      // distant England: green hills + tiny houses, far right
      for (let i = 0; i < 3; i++) G.add(sph(hillM, 6, 26 + i * 9, -0.3, -34 - i * 4, 1.4, 0.5, 0.8));
      for (let i = 0; i < 4; i++) { G.add(bx(cream, 27 + i * 3.2, 1.2, -33, 29 + i * 3.2, 3.0, -31.4)); G.add(mesh(new THREE.ConeGeometry(1.6, 1.3, 4), terra, 28 + i * 3.2, 3.65, -32.2)); }
      const C3 = new THREE.Group(); C3.position.set(0, 0, 2.7);
      C3.add(bx(wood, -0.9, 0, -0.75, 0.9, 0.8, 0.75)); C3.add(bx(red, -0.75, 0.8, -0.6, 0.75, 0.92, 0.6));
      G.add(C3);
      barrel(G, -6.2, 2.2, 0.9); barrel(G, 6.4, 1.8, 0.9);
      R.add(G);
    }
    // ---------- Mauritius prison yard ----------
    {
      const G = this.prison;
      G.add(bx(grass, -45, -0.08, -16, 45, 0, 22));
      G.add(bx(sand, -13, 0, -3.4, 13, 0.05, 8));
      const B = new THREE.Group(); B.position.set(0, 0, -8.6);
      B.add(bx(stone, -8.6, 0, -2, 8.6, 6.4, 2));
      const roof = mesh(new THREE.ConeGeometry(8.4, 2.8, 4), lam("prisonRoof", () => ({ map: roofHD("#8a5a4a", false) })), 0, 7.8, 0);
      roof.rotation.y = Math.PI / 4; roof.scale.set(1.32, 1, 0.5); B.add(roof);
      for (let i = 0; i < 5; i++) {
        const x = -6.4 + i * 3.2;
        B.add(bx(dark, x - 0.75, 2.7, 2.0, x + 0.75, 5.1, 2.14));
        for (let k = 0; k < 4; k++) B.add(bx(steel2(), x - 0.55 + k * 0.37, 2.7, 2.16, x - 0.42 + k * 0.37, 5.1, 2.24));
      }
      B.add(bx(wood, -1.0, 0, 2.0, 1.0, 3.2, 2.18));
      G.add(B);
      // yard fence + gate (opens shot 11)
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) G.add(bx(wood, sx * (3.4 + i * 1.55) - 0.09, 0, -3.2, sx * (3.4 + i * 1.55) + 0.09, 1.7, -3.04));
      const gate = this.gate; gate.position.set(3.3, 0, -3.1);
      for (let i = 0; i < 4; i++) gate.add(bx(terra, -0.2 - i * 0.78, 0.12, -0.08, -0.42 - i * 0.78, 1.72, 0.08));
      gate.add(bx(terra, -3.3, 1.28, -0.1, 0, 1.46, 0.1)); gate.add(bx(terra, -3.3, 0.4, -0.1, 0, 0.58, 0.1));
      G.add(gate);
      // cushion (empty after vanish) + water bowl
      G.add(bx(red, -1.55, 0, 2.55, -0.55, 0.26, 3.45));
      G.add(sph(glass, 0.42, 0.4, 0.14, 3.2, 1, 0.45, 1));
      const b = new Batch();
      for (const [x, z, h] of [[-11.5, -5, 8], [11.5, -5, 9], [-9, 4.5, 6.5], [10, 5, 7]] as const) prop(b, kit, "tree_oak", x, 0, z, h);
      for (let i = 0; i < 8; i++) prop(b, kit, i % 2 ? "flower_redA" : "flower_yellowA", (i < 4 ? -8.5 + i * 1.4 : 4.5 + (i - 4) * 1.4), 0, 4.6, 0.55);
      b.build(G, false);
      R.add(G);
      function steel2() { return M("steel", "#8d949c"); }
    }
    // ---------- study: tribute writing ----------
    {
      const G = this.study;
      G.add(bx(planks, -16, -0.08, -9, 16, 0, 16));
      G.add(bx(cream, -16, 0, -8.6, 16, 9.5, -8.2));
      G.add(bx(dark, -6.4, 3.4, -8.15, -3.2, 7.0, -7.98));      // barred window
      G.add(bx(glass, -6.2, 3.6, -8.1, -3.4, 6.8, -8.02));
      for (let k = 0; k < 4; k++) G.add(bx(dark, -5.9 + k * 0.75, 3.5, -7.96, -5.76 + k * 0.75, 6.9, -7.9));
      G.add(bx(wood, 3.4, 2.6, -8.1, 7.2, 6.4, -7.95));         // chart on wall
      G.add(bx(sand, 3.65, 2.85, -7.94, 6.95, 6.15, -7.9));
      G.add(sph(hillM, 1, 5.3, 4.5, -7.86, 1.5, 0.95, 0.16));
      // desk + papers + candle
      G.add(bx(wood, -3.6, 0.95, 1.2, 1.6, 1.12, 3.1));
      for (const sx of [-1, 1]) G.add(bx(dark, -1 + sx * 2.3 - 0.12, 0, 1.5, -1 + sx * 2.3 + 0.12, 0.95, 2.8));
      const BK = this.books;
      for (let i = 0; i < 9; i++) BK.add(bx(i % 3 ? white : cream, -2.6 + (i % 2) * 0.16, 1.12 + i * 0.07, 1.75, -0.9 + (i % 2) * 0.16, 1.19 + i * 0.07, 2.85));
      for (let i = 0; i < 5; i++) BK.add(bx([red, navy, hillM, gold, terra][i], 0.35, 1.12 + i * 0.24, 1.8, 1.35, 1.34 + i * 0.24, 2.7));
      G.add(BK);
      G.add(cyl(white, 0.13, 0.16, 0.72, 1.15, 1.48, 2.9, 10));
      G.add(sph(gold, 0.17, 1.15, 1.98, 2.9, 0.75, 1.5, 0.75));
      // chair + empty cushion beside desk
      G.add(bx(wood, -2.15, 0.5, 3.3, -0.85, 0.66, 4.3));
      G.add(bx(wood, -2.15, 0.66, 4.12, -0.85, 1.15, 4.3));
      G.add(bx(red, 2.2, 0, 2.6, 3.7, 0.34, 4.0));
      G.add(sph(glass, 0.42, 4.3, 0.14, 3.4, 1, 0.45, 1));
      R.add(G);
    }
    // ---------- giant compass (analogy, on deck) ----------
    {
      const CP = this.compassG; CP.position.set(-1.6, 0, -2.6);
      CP.add(bx(wood, -0.5, 0, -0.4, 0.5, 1.5, 0.4));
      const face = cyl(cream, 1.95, 1.95, 0.24, 0, 3.7, 0, 36); face.rotation.x = Math.PI / 2; CP.add(face);
      CP.add(mesh(new THREE.TorusGeometry(1.95, 0.17, 10, 44), bronzeM, 0, 3.7, 0.13));
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, big = i % 2 === 0;
        const tick = bx(big ? red : navy, -0.09, 0, 0.14, 0.09, big ? 0.62 : 0.4, 0.24);
        tick.position.set(Math.sin(a) * 1.42, 3.7 + Math.cos(a) * 1.42, 0); tick.rotation.z = -a; CP.add(tick);
      }
      this.needle.position.set(0, 3.7, 0.22);
      this.needle.add(bx(red, -0.13, 0, -0.04, 0.13, 1.62, 0.04));
      this.needle.add(bx(navy, -0.13, -1.35, -0.04, 0.13, 0, 0.04));
      CP.add(this.needle);
      CP.add(sph(gold, 0.3, 0, 3.7, 0.26));
      R.add(CP);
    }
    // ---------- Mitchell Library statue (golden) ----------
    {
      const G = this.library;
      G.add(bx(grass, -45, -0.08, -16, 45, 0, 24));
      G.add(bx(sand, -14, 0, 0.5, 14, 0.05, 12));
      const B = new THREE.Group(); B.position.set(0, 0, -8.8);
      B.add(bx(stone, -10.5, 0, -2.2, 10.5, 8.6, 2.2));
      B.add(bx(cream, -11, 8.6, -2.5, 11, 9.5, 2.5));
      const ped = mesh(new THREE.ConeGeometry(7.6, 2.6, 4), stone, 0, 10.6, 0);
      ped.rotation.y = Math.PI / 4; ped.scale.set(1.45, 1, 0.42); B.add(ped);
      for (let i = 0; i < 6; i++) {
        const x = -8.4 + i * 3.36;
        B.add(cyl(cream, 0.52, 0.58, 7.6, x, 4.3, 2.75, 14));
        B.add(bx(cream, x - 0.72, 7.95, 2.1, x + 0.72, 8.45, 3.35));
      }
      for (let i = 0; i < 5; i++) {
        const x = -6.7 + i * 3.36;
        B.add(bx(dark, x - 0.95, 2.2, 2.18, x + 0.95, 6.9, 2.34));
        B.add(bx(glass, x - 0.78, 2.45, 2.34, x + 0.78, 6.65, 2.42));
        B.add(bx(cream, x - 1.15, 1.95, 2.3, x + 1.15, 2.25, 2.95)); // window ledges
      }
      G.add(B);
      // Flinders plinth (statue stands on it, cast y=1.15) + Trim ledge behind
      G.add(bx(stone, -2.15, 0, 0.35, -0.05, 1.15, 2.15));
      G.add(bx(cream, -2.35, 1.0, 0.2, 0.15, 1.18, 2.3));
      G.add(bx(stone, 0.95, 0, -0.55, 2.6, 2.57, 1.25));
      G.add(bx(cream, 0.8, 2.42, -0.7, 2.75, 2.6, 1.4));
      const b = new Batch();
      for (const [x, z, h] of [[-12, -4, 8.5], [12, -4, 9], [-10.5, 4.5, 7], [10.5, 4.5, 7.5]] as const) prop(b, kit, "tree_oak", x, 0, z, h);
      for (let i = 0; i < 10; i++) prop(b, kit, i % 3 ? "flower_redA" : "flower_yellowA", (i < 5 ? -9.5 + i * 1.5 : 4.2 + (i - 5) * 1.5), 0, 4.8 + (i % 2) * 0.7, 0.55);
      b.build(G, false);
      R.add(G);
    }
    // ---------- pages + birds ----------
    {
      for (let i = 0; i < 12; i++) {
        const pg = mesh(new THREE.PlaneGeometry(0.55, 0.75), new THREE.MeshBasicMaterial({ color: i % 3 ? "#f7f2e4" : "#e8d9b8", side: THREE.DoubleSide }));
        pg.castShadow = false; pg.layers.set(NOINK); this.pages.push(pg); R.add(pg);
      }
      for (let i = 0; i < 5; i++) {
        const bd = mesh(new THREE.ConeGeometry(0.22, 0.85, 6), dark, 0, 0, 0);
        bd.castShadow = false; this.birds.push(bd); R.add(bd);
      }
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      m.visible = id !== 12;
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- sets per shot ----
    this.deck.visible = [1, 2, 4, 5, 6, 9, 13].includes(id);
    this.hull.visible = id === 3;
    this.aus.visible = id === 7;
    this.reef.visible = id === 8;
    this.prison.visible = id === 10 || id === 11;
    this.study.visible = id === 12;
    this.library.visible = id === 14;
    this.compassG.visible = id === 13;
    this.chartG.visible = id === 5;
    this.timeG.visible = id === 6;
    this.leakG.visible = id === 9;
    this.flagG.visible = [1, 2, 5, 9].includes(id);
    this.crateG.visible = [1, 2, 4].includes(id);
    this.crateG.scale.y = id === 1 ? 0.88 : 0.68;
    this.crateG.position.z = id === 1 ? 2.4 : 2.6;
    // prison gate swings as Trim slips out (shot 11), shut otherwise
    this.gate.rotation.y = id === 11 ? -0.85 * smooth((tau - 52.07) / 1.2) : 0;
    // compass needle: settles north, then swings toward Flinders
    this.needle.rotation.z = id === 13 ? -1.15 * smooth((tau - 62.46) / 1.6) + Math.sin(t * 7) * 0.05 * (1 - smooth((tau - 60.1) / 2)) : 0;
    // timepiece hands spin when batted (shot 6)
    this.clockHands.rotation.z = id === 6 ? -Math.max(0, tau - 27.545) * 5.5 : 0;
    this.flagG.rotation.y = Math.sin(t * 1.6) * 0.06;
    // route ship sails around Australia (shot 7)
    if (id === 7) {
      const a = -2.4 + smooth((tau - 29.416) / 4.9) * Math.PI * 2;
      this.routeShip.position.set(Math.cos(a) * 12.5, 0.35 + Math.sin(t * 3) * 0.09, -9 + Math.sin(a) * 6.6);
      this.routeShip.rotation.y = -a - Math.PI / 2;
      this.routeShip.rotation.z = Math.sin(t * 2.4) * 0.06;
    }
    this.pages.forEach((pg, i) => {
      pg.visible = id === 12;
      if (!pg.visible) return;
      const cyc = ((t * 0.2) + i / 12) % 1;
      pg.position.set(-3.4 + ((i * 53) % 70) / 10, 5.6 - cyc * 4.4, 0.6 + ((i * 37) % 40) / 10);
      pg.rotation.set(t * (1.5 + i % 3), t * 2 + i, i * 0.7);
    });
    this.birds.forEach((bd, i) => {
      bd.visible = id === 7 || id === 14;
      if (!bd.visible) return;
      const cyc = ((t * 0.07) + i / 5) % 1;
      bd.position.set(-14 + cyc * 28, 7.6 + Math.sin(t * 2 + i * 2) * 0.35 + (i % 3) * 0.6, -13 - i * 1.4);
      bd.rotation.set(0, 0, -Math.PI / 2 + Math.sin(t * 7 + i) * 0.25);
    });

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, 0);
    splashFx(tau, st); sparkFx(tau, st, 0);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
