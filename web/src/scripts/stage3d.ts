/**
 * The simulated live view in 3D: the sample office (src/lib/sim/) drawn as a lit room with real
 * 3D people in it, under the 2D stage (liveStage.ts), which keeps the labels, the moment chips and
 * the lock-on brackets on top.
 *
 * Honest by construction: every person is posed, frame by frame, from the very 17 body points the
 * monitor's rules were run on (simulatedBodies, the same clock as simulatedScene): the hips are put
 * on the points' hips, and each bone of the rig is turned so that it points where the points point
 * (upper arm shoulder to elbow, forearm elbow to wrist, thigh, shin, spine, neck, head). Nothing is
 * animated on its own. The camera is the simulated camera (camera.ts) with the stage's crop, so a
 * label the 2D stage places over a head lands over the same head here.
 *
 * Real monitor data stays with the 2D stage: the monitor sends 2D points only, and a 3D body made
 * up from them would show more than it knows.
 *
 * The people are low-poly models by Quaternius, CC0 (public/models/people/LICENSE.txt), their baked
 * animations removed. Each rig's bind pose is restored first (the files' resting node pose is not
 * the pose the mesh was bound in), and the feet, which the rig hangs off its root for IK, are put
 * under the shins.
 *
 * Cost: one WebGL draw per frame of five skinned meshes, a room and two desks; posing is a few
 * dozen quaternions per person. Loaded only when the live view comes near (about 140 KB of script
 * gzipped, 1.3 MB of models), and only where WebGL works; otherwise the 2D figures stay.
 */
import {
  AdditiveBlending, Box3, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Fog,
  Group, HemisphereLight, Line, LineDashedMaterial, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, QuadraticBezierCurve3,
  Quaternion, RepeatWrapping, RingGeometry, Scene, type SkinnedMesh, SRGBColorSpace, ACESFilmicToneMapping,
  type Bone, BufferGeometry, Vector3, WebGLRenderer, type Material,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { FURNITURE, simulatedBodies } from '../lib/sim/scene.ts';
import { CAM_HEIGHT, CAM_TILT, CAM_VFOV } from '../lib/sim/camera.ts';
import type { LiveSource } from '../lib/live';
import { url } from '../lib/url';

/** The 2D stage's mapping, frame fractions to canvas px: x = ox + u * sx, y = oy + v * sy. */
export interface StageMap { ox: number; oy: number; sx: number; sy: number; width: number; height: number; dpr: number }

/** who is who: the five people of the sample (scene.ts) and their models */
const PEOPLE: Record<number, string> = { 1: 'woman-jacket', 2: 'man-green-top', 4: 'woman-casual', 5: 'man-suit', 7: 'man-blond' };
const POSTURE: Record<string, string> = { sitting: '#2a78d6', standing: '#1baf7a', walking: '#eb6834' };
const NEUTRAL = '#b8c2ce';
const AMBER = '#eda100';
const TALK = '#a9c8e8';
const INK = new Color('#0a1622');
/** someone else in focus is sunk this far towards the room, as the 2D stage does */
const DIM = 0.45;
const LIT_MS = 160;
const PULSE_MS = 1200;
const Y = new Vector3(0, 1, 0);

/** sim world (x right, y up, z away from the camera) to three's (z towards the camera) */
const W3 = (x: number, y: number, z: number, out = new Vector3()) => out.set(x, y, -z);

export class Room3D {
  private scene = new Scene();
  private camera = new PerspectiveCamera(CAM_VFOV, 16 / 9, 0.1, 60);
  private people = new Map<number, Person>();
  private moments = new Map<number, string>();
  private pulses: { mesh: Mesh; at: number }[] = [];
  private arc: Line;
  private size = '';
  private v = Array.from({ length: 17 }, () => new Vector3());

  private constructor(private renderer: WebGLRenderer, private rigs: Map<number, Object3D>) {
    const { scene, camera } = this;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    scene.background = INK.clone();
    scene.fog = new Fog(INK.clone(), 9, 17);
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    camera.position.set(0, CAM_HEIGHT, 0);
    camera.rotation.x = -CAM_TILT;

    // light: a warm key from the upper left (soft shadows), a cool rim from behind, a sky fill
    scene.add(new HemisphereLight('#cfe0f5', '#0b1520', 0.35));
    const key = new DirectionalLight('#fff4e6', 2.4);
    key.position.set(-4, 7, 1);
    key.target.position.set(0, 0, -5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 });
    key.shadow.radius = 5;
    key.shadow.bias = -0.0004;
    scene.add(key, key.target);
    const rim = new DirectionalLight('#7fb3ff', 1.1);
    rim.position.set(3, 4, -14);
    scene.add(rim);

    // the floor: dark, a faint 0.75 m grid fading into the fog
    const floor = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ map: gridTexture(), roughness: 1, metalness: 0, envMapIntensity: 0.25 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -10);
    floor.receiveShadow = true;
    scene.add(floor);
    for (const s of FURNITURE.seats) scene.add(desk(s.x, s.z, s.heading, FURNITURE.desk));

    // the conversation arc between two people talking
    this.arc = new Line(new BufferGeometry(), new LineDashedMaterial({ color: TALK, dashSize: 0.07, gapSize: 0.07, transparent: true, opacity: 0.85 }));
    this.arc.visible = false;
    scene.add(this.arc);
  }

  /** WebGL and the five models, or null (then the 2D figures stay). */
  static async load(canvas: HTMLCanvasElement): Promise<Room3D | null> {
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    } catch {
      return null;
    }
    // a software renderer (no GPU: SwiftShader, llvmpipe) would draw every frame on the CPU and
    // stall the page; the 2D figures, made for exactly that, stay instead
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) {
      renderer.dispose();
      return null;
    }
    try {
      const loader = new GLTFLoader();
      const rigs = new Map<number, Object3D>();
      await Promise.all(Object.entries(PEOPLE).map(async ([id, file]) => {
        rigs.set(Number(id), (await loader.loadAsync(url(`models/people/${file}.glb`))).scene);
      }));
      const room = new Room3D(renderer, rigs);
      await room.warm();
      return room;
    } catch {
      renderer.dispose();
      return null;
    }
  }

  /** Everyone made and every shader compiled (in parallel where the browser can) and every texture
   *  uploaded before the room is first shown, so its first frames never stall the page. */
  private async warm() {
    for (const [id, rig] of this.rigs) {
      const p = new Person(rig);
      this.scene.add(p.root, p.ring, p.glow, p.phone);
      this.people.set(id, p);
    }
    await this.renderer.compileAsync(this.scene, this.camera);
    this.scene.traverse((o) => {
      const m = (o as Mesh).material as (Material & { map?: import('three').Texture | null }) | undefined;
      if (m && !Array.isArray(m) && m.map) this.renderer.initTexture(m.map);
    });
    for (const p of this.people.values()) p.hide();
  }

  /**
   * Draw the sample at `seconds` (the story's clock; `motion` for the ambient sway, as
   * simulatedScene takes them), with `src`'s labels (posture colours, confirmed, moments, pairs)
   * through the 2D stage's mapping. `focus` lights one person and sinks the rest.
   */
  render(seconds: number, motion: number, src: LiveSource, map: StageMap, focus: number | null, now: number, reduce: boolean) {
    const { renderer, camera, scene } = this;
    const key = `${map.width}x${map.height}@${map.dpr}`;
    if (key !== this.size) {
      this.size = key;
      renderer.setPixelRatio(Math.min(1.5, map.dpr));
      renderer.setSize(map.width, map.height, false);
    }
    camera.aspect = map.sx / map.sy;
    camera.setViewOffset(map.sx, map.sy, -map.ox, -map.oy, map.width, map.height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const labels = new Map(src.people.map((p) => [p.id, p]));
    const inFocus = focus !== null && labels.has(focus) ? focus : null;
    const bodies = simulatedBodies(seconds, motion);
    const seen = new Set<number>();
    const bases = new Map<number, Vector3>();
    for (const b of bodies) {
      const lab = labels.get(b.id);
      if (!lab) continue;
      let p = this.people.get(b.id);
      if (!p) {
        const rig = this.rigs.get(b.id) ?? this.rigs.get(7)!;
        p = new Person(rig);
        scene.add(p.root, p.ring, p.glow, p.phone);
        this.people.set(b.id, p);
      }
      seen.add(b.id);
      for (let i = 0; i < 17; i++) W3(b.world[i * 3], b.world[i * 3 + 1], b.world[i * 3 + 2], this.v[i]);
      const phone = b.phone ? W3(b.phone[0], b.phone[1], b.phone[2]) : null;
      const hips = p.pose(this.v, b.heading, b.height, phone);
      const base = lab.posture === 'sitting' ? hips : this.v[15].clone().add(this.v[16]).multiplyScalar(0.5);
      base.y = 0;
      bases.set(b.id, base);
      const target = (inFocus === null || inFocus === b.id ? 1 : DIM) * (lab.confirmed ? 1 : 0.5);
      p.lit = reduce || Number.isNaN(p.lit) ? target : p.lit + (target - p.lit) * (1 - Math.exp(-Math.max(0, now - p.at) / LIT_MS));
      p.at = now;
      p.show(base, lab.posture ? POSTURE[lab.posture] ?? NEUTRAL : NEUTRAL, phone);
      // a sit down or stand up, first seen now: an amber pulse across the floor
      const m = lab.moment ?? '';
      if (m && this.moments.get(b.id) !== m && !reduce) this.pulse(base, now);
      this.moments.set(b.id, m);
    }
    for (const [id, p] of this.people) if (!seen.has(id)) { p.hide(); this.moments.delete(id); }

    // the pair in conversation: a dotted arc on the floor between them
    const pair = src.groups.find((g) => g.length === 2 && bases.has(g[0]) && bases.has(g[1]));
    this.arc.visible = !!pair;
    if (pair) {
      const a = bases.get(pair[0])!, c = bases.get(pair[1])!;
      const mid = a.clone().add(c).multiplyScalar(0.5);
      mid.y = 0.02;
      mid.add(new Vector3(0, 0, 0.35));
      const curve = new QuadraticBezierCurve3(a.clone().setY(0.012), mid, c.clone().setY(0.012));
      this.arc.geometry.dispose();
      this.arc.geometry = new BufferGeometry().setFromPoints(curve.getPoints(32));
      this.arc.computeLineDistances();
    }
    for (const q of [...this.pulses]) {
      const k = (now - q.at) / PULSE_MS;
      if (k >= 1 || reduce) { scene.remove(q.mesh); q.mesh.geometry.dispose(); this.pulses.splice(this.pulses.indexOf(q), 1); continue; }
      q.mesh.scale.setScalar(1 + 2.2 * k);
      (q.mesh.material as MeshBasicMaterial).opacity = 0.8 * (1 - k) * (1 - k);
    }
    renderer.render(scene, camera);
  }

  private pulse(at: Vector3, now: number) {
    const mesh = new Mesh(new RingGeometry(0.33, 0.37, 64), new MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.8, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(at.x, 0.006, at.z);
    this.scene.add(mesh);
    this.pulses.push({ mesh, at: now });
  }
}

/* ------------------------------------------------------------------ a person */

const q1 = new Quaternion(), q2 = new Quaternion(), m1 = new Matrix4(), m2 = new Matrix4();
const ax = new Vector3(), ay = new Vector3(), az = new Vector3();
function basis(across: Vector3, up: Vector3, out: Matrix4) {
  ay.copy(up).normalize();
  ax.copy(across).addScaledVector(ay, -across.dot(ay)).normalize();
  az.crossVectors(ax, ay).normalize();
  return out.makeBasis(ax, ay, az);
}

class Person {
  root: Object3D;
  ring = new Mesh(new RingGeometry(0.3, 0.335, 64), new MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0.9, depthWrite: false }));
  glow = new Mesh(new CircleGeometry(0.5, 48), new MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false, blending: AdditiveBlending, map: radial() }));
  phone = new Mesh(new BoxGeometry(0.075, 0.15, 0.014), new MeshStandardMaterial({ color: '#0d131b', emissive: '#7fb3ff', emissiveIntensity: 1.1, roughness: 0.3 }));
  lit = Number.NaN;
  at = 0;
  private b: Record<string, Bone> = {};
  private restLocal = new Map<Bone, Quaternion>();
  private restQ = new Map<string, Quaternion>();
  private restP = new Map<string, Vector3>();
  private h0 = 1;
  private paint: { m: MeshStandardMaterial; base: Color }[] = [];

  constructor(rig: Object3D) {
    this.root = cloneRig(rig);
    this.root.traverse((o) => {
      if ((o as Bone).isBone) this.b[o.name] = o as Bone;
      const mesh = o as SkinnedMesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        // own materials, so one person can be dimmed without the others
        const own = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m: Material) => m.clone());
        mesh.material = own.length === 1 ? own[0] : own;
        for (const m of own) if ((m as MeshStandardMaterial).color) this.paint.push({ m: m as MeshStandardMaterial, base: (m as MeshStandardMaterial).color.clone() });
      }
    });
    // the bind pose, then the feet under the shins (the loader drops the dots: "LowerLeg.L" is "LowerLegL")
    this.root.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) (o as SkinnedMesh).skeleton.pose(); });
    for (const s of ['L', 'R']) this.b[`LowerLeg${s}`].attach(this.b[`Foot${s}`]);
    this.root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(this.root);
    this.h0 = box.max.y - box.min.y;
    for (const [n, o] of Object.entries(this.b)) {
      this.restLocal.set(o, o.quaternion.clone());
      this.restQ.set(n, o.getWorldQuaternion(new Quaternion()));
      this.restP.set(n, o.getWorldPosition(new Vector3()));
    }
    this.ring.rotation.x = -Math.PI / 2;
    this.glow.rotation.x = -Math.PI / 2;
    this.phone.castShadow = true;
  }

  private rp(n: string) { return this.restP.get(n)!; }
  private setWorld(n: string, qw: Quaternion) {
    const o = this.b[n];
    o.parent!.getWorldQuaternion(q2);
    o.quaternion.copy(q2.invert().multiply(qw));
    o.updateWorldMatrix(false, false);
  }
  /** turn a bone from its rest so that its line to `child` points along `dir` */
  private aim(n: string, child: string, dir: Vector3) {
    const rest = this.rp(child).clone().sub(this.rp(n)).normalize();
    q1.setFromUnitVectors(rest, dir.clone().normalize()).multiply(this.restQ.get(n)!);
    this.setWorld(n, q1);
  }
  /** turn a bone from its rest so that a rest frame (across, up) matches a target frame */
  private frame(n: string, restAcross: Vector3, restUp: Vector3, across: Vector3, up: Vector3) {
    basis(restAcross, restUp, m1);
    basis(across, up, m2);
    q1.setFromRotationMatrix(m2.multiply(m1.transpose())).multiply(this.restQ.get(n)!);
    this.setWorld(n, q1);
  }

  /** Pose the rig on the 17 points (three's coordinates); returns the hips' midpoint. */
  pose(v: Vector3[], heading: number, height: number, phone: Vector3 | null): Vector3 {
    for (const [o, q] of this.restLocal) o.quaternion.copy(q);
    this.root.position.set(0, 0, 0);
    this.root.scale.setScalar(height / this.h0);
    this.root.updateWorldMatrix(false, false);
    const [nose, , , lear, rear, lsh, rsh, lel, rel, lwr, rwr, lhip, rhip, lkn, rkn, lan, ran] = v;
    const hipMid = lhip.clone().add(rhip).multiplyScalar(0.5), shMid = lsh.clone().add(rsh).multiplyScalar(0.5);
    const spine = shMid.clone().sub(hipMid);
    const headC = lear.clone().add(rear).multiplyScalar(0.5).lerp(nose, 0.25);
    const legs = this.rp('UpperLegL').clone().sub(this.rp('UpperLegR'));
    const arms = this.rp('UpperArmL').clone().sub(this.rp('UpperArmR'));
    this.frame('Body', legs, Y, lhip.clone().sub(rhip), spine);
    this.aim('Hips', 'Abdomen', spine);
    this.aim('Abdomen', 'Torso', spine);
    this.frame('Torso', arms, this.rp('Neck').clone().sub(this.rp('Torso')), lsh.clone().sub(rsh), spine);
    this.aim('Neck', 'Head', headC.clone().sub(shMid));
    this.frame('Head', arms, Y, lear.clone().sub(rear), headC.clone().sub(shMid));
    for (const [s, sh, el, wr] of [['L', lsh, lel, lwr], ['R', rsh, rel, rwr]] as const) {
      this.aim(`UpperArm${s}`, `LowerArm${s}`, el.clone().sub(sh));
      this.aim(`LowerArm${s}`, `Palm${s}`, wr.clone().sub(el));
    }
    // the hand holding the phone points at it (on a call: up to the ear, not on past the head)
    if (phone) {
      const s = lwr.distanceTo(phone) < rwr.distanceTo(phone) ? 'L' : 'R';
      const wr = s === 'L' ? lwr : rwr;
      if (wr.distanceTo(phone) < 0.25) this.aim(`Palm${s}`, `MiddleHand${s}`, phone.clone().sub(wr));
    }
    const fwd = new Vector3(Math.sin(heading), 0, -Math.cos(heading));
    const side = new Vector3().crossVectors(Y, fwd).negate();
    for (const [s, hp, kn, an] of [['L', lhip, lkn, lan], ['R', rhip, rkn, ran]] as const) {
      this.aim(`UpperLeg${s}`, `LowerLeg${s}`, kn.clone().sub(hp));
      this.aim(`LowerLeg${s}`, `Foot${s}`, an.clone().sub(kn));
      this.frame(`Foot${s}`, legs, Y, side, Y);
    }
    // the pelvis on the points' hips
    this.root.position.add(hipMid.clone().sub(this.b['Body'].getWorldPosition(new Vector3())));
    return hipMid;
  }

  show(base: Vector3, colour: string, phone: Vector3 | null) {
    const k = this.lit;
    this.root.visible = this.ring.visible = this.glow.visible = true;
    for (const { m, base: c } of this.paint) m.color.copy(c).lerp(INK, 1 - k);
    this.ring.position.set(base.x, 0.005, base.z);
    (this.ring.material as MeshBasicMaterial).color.set(colour);
    (this.ring.material as MeshBasicMaterial).opacity = 0.9 * k;
    this.glow.position.set(base.x, 0.004, base.z);
    (this.glow.material as MeshBasicMaterial).color.set(colour);
    (this.glow.material as MeshBasicMaterial).opacity = 0.32 * k;
    this.phone.visible = !!phone;
    if (phone) {
      this.phone.position.copy(phone);
      this.phone.lookAt(this.b['Head'].getWorldPosition(new Vector3()));
    }
  }

  hide() { this.root.visible = this.ring.visible = this.glow.visible = this.phone.visible = false; }
}

/* ------------------------------------------------------------------ the room */

function gridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b1420';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(140,178,214,0.13)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(40 / 0.75, 40 / 0.75);
  t.anisotropy = 8;
  t.colorSpace = SRGBColorSpace;
  return t;
}

function radial() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

const WOOD = new MeshStandardMaterial({ color: '#c9a77c', roughness: 0.55 });
const FRAME = new MeshStandardMaterial({ color: '#2b3a4c', roughness: 0.6, metalness: 0.3 });
const FABRIC = new MeshStandardMaterial({ color: '#33465c', roughness: 0.85 });
const ALU = new MeshStandardMaterial({ color: '#c8d0d8', roughness: 0.3, metalness: 0.8 });
const SCREEN = new MeshStandardMaterial({ color: '#0b1520', emissive: '#5d8fc4', emissiveIntensity: 0.55, roughness: 0.3 });

function block(w: number, h: number, d: number, m: Material, x: number, y: number, z: number) {
  const b = new Mesh(new BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true;
  return b;
}

/** a desk with a laptop, and an office chair, in a seat's own frame (forward is -z here) */
function desk(x: number, z: number, heading: number, D: number) {
  const g = new Group();
  W3(x, 0, z, g.position);
  g.rotation.y = heading + Math.PI;
  g.add(block(1.3, 0.04, 0.66, WOOD, 0, D - 0.02, -0.6));
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.33, -0.87]) g.add(block(0.035, D - 0.04, 0.035, FRAME, sx, (D - 0.04) / 2, sz));
  g.add(block(0.32, 0.012, 0.22, ALU, 0, D + 0.006, -0.56));
  const lid = block(0.32, 0.21, 0.012, ALU, 0, D + 0.11, -0.69);
  lid.rotation.x = 0.18;
  g.add(lid);
  const glass = new Mesh(new PlaneGeometry(0.29, 0.18), SCREEN);
  glass.position.set(0, D + 0.11, -0.682);
  glass.rotation.set(0.18, Math.PI, 0);
  g.add(glass);
  g.add(block(0.46, 0.06, 0.46, FABRIC, 0, 0.46, 0.04));
  const back = block(0.44, 0.5, 0.05, FABRIC, 0, 0.78, 0.27);
  back.rotation.x = -0.12;
  g.add(back);
  const pole = new Mesh(new CylinderGeometry(0.025, 0.025, 0.4, 12), FRAME);
  pole.position.set(0, 0.23, 0.04);
  pole.castShadow = true;
  g.add(pole);
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5;
    const spoke = block(0.3, 0.025, 0.035, FRAME, Math.cos(a) * 0.15, 0.04, 0.04 + Math.sin(a) * 0.15);
    spoke.rotation.y = -a;
    g.add(spoke);
  }
  return g;
}
