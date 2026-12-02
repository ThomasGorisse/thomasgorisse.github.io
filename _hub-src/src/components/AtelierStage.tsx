import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Line, OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ACCENT_HEX, PAPER, PAPER_HEX, PRODUCTS, asset, type CameraAngle, type Preset, type ProductId } from '../data/products';

export type LightMood = 'soft' | 'rim' | 'warm';

export interface StageExtras {
  /** SceneView: show the triangles of the whole scene. */
  wireframe: boolean;
  /** 3D AR Viewer: studio lighting on the owl. */
  light: LightMood;
  /** Will It Fit: units of the dimension labels. */
  units: 'cm' | 'in';
  /** Shopify: glaze colour of the pot. */
  tint: string;
}

interface Bounds {
  center: THREE.Vector3;
  size: THREE.Vector3;
  radius: number;
  /** A few thousand surface points in world space, for tight framing. */
  points: THREE.Vector3[];
  /** Extra points to keep in frame (dimension lines, the surface an object rests on). */
  pad?: THREE.Vector3[];
}

const DEG = Math.PI / 180;
const FOV = 30;

/**
 * One scene for the whole house. The sideboard is what Will It Fit measures, the carved owl on it
 * was made in 3D AR Viewer from one sentence, the pot is what a Shopify store sells, and SceneView
 * renders the lot. Switching product moves the camera; it never changes the world.
 */
const SET = {
  board: asset('models/sideboard.glb'),
  owl: asset('models/carved-owl.glb'),
  plant: asset('models/potted-succulent.glb'),
};
const OWL_AT: [number, number] = [-0.6, 0.03];
/** The owl turns a little towards the 3D AR Viewer view, radians. */
const OWL_YAW = 0;
const PLANT_AT: [number, number] = [0.72, -0.03];

/** Where the camera looks from for each product, and its two alternative views (degrees). */
const VIEWS: Record<ProductId, { az: number; el: number; detail: Preset; profile: Preset }> = {
  sceneview: { az: 22, el: 15, detail: { daz: -26, el: 28, k: 0.82 }, profile: { daz: 52, el: 10, k: 1 } },
  armv: { az: -26, el: 5, detail: { daz: 14, el: 6, k: 0.72 }, profile: { daz: 40, el: 52, k: 1 } },
  willitfit: { az: 12, el: 20, detail: { daz: 0, el: 66, k: 1 }, profile: { daz: 64, el: 14, k: 1 } },
  shopify: { az: 16, el: 4, detail: { daz: -8, el: 30, k: 0.72 }, profile: { daz: 62, el: 6, k: 1 } },
};

class CanvasErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/** Real-scale clone, resting at `lift`, centred on `at` (x, z). */
function place(
  src: THREE.Object3D,
  { yaw = 0, at = [0, 0], lift = 0, drop, receive = false, metalRoughness = 1 }: {
    yaw?: number;
    at?: [number, number];
    lift?: number;
    drop?: string;
    receive?: boolean;
    metalRoughness?: number;
  },
) {
  const root = src.clone(true);
  if (drop) {
    const gone: THREE.Object3D[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      const name = (m.material as THREE.Material | undefined)?.name ?? '';
      if (m.isMesh && (name.includes(drop) || m.name.includes(drop))) gone.push(m);
    });
    gone.forEach((o) => o.removeFromParent());
  }
  root.rotation.y = yaw;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.set(at[0] - c.x, lift - box.min.y, at[1] - c.z);
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = receive;
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    m.material = mat;
    mat.userData.baseColor = mat.color.clone();
    if (metalRoughness !== 1 && (mat.metalness ?? 0) > 0.3) {
      mat.roughness = Math.min(1, Math.max(mat.roughness, 0.35) * metalRoughness);
    }
    for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) {
      const t = mat?.[key] as THREE.Texture | null | undefined;
      if (t) t.anisotropy = 8;
    }
  });
  return root;
}

function sample(root: THREE.Object3D): Bounds {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const points: THREE.Vector3[] = [];
  let total = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) total += m.geometry.attributes.position.count;
  });
  const step = Math.max(1, Math.floor(total / 3000));
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += step) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
  });
  const size = box.getSize(new THREE.Vector3());
  return { center: box.getCenter(new THREE.Vector3()), size, radius: size.length() / 2, points };
}

function union(list: Bounds[]): Bounds {
  const box = new THREE.Box3();
  const points = list.flatMap((b) => b.points);
  points.forEach((p) => box.expandByPoint(p));
  const size = box.getSize(new THREE.Vector3());
  return { center: box.getCenter(new THREE.Vector3()), size, radius: size.length() / 2, points };
}

/** The patch of sideboard top around a small object: it rests on something real. */
function patch(b: Bounds, top: number, hx: number, hz: number) {
  return [
    [-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz],
  ].map(([x, z]) => new THREE.Vector3(b.center.x + x, top, b.center.z + z));
}

/**
 * Soft contact shadow drawn from the footprint: a tight dark core plus a wide penumbra.
 * Deterministic and cheap, and it reads on paper as well as on wood.
 */
function FootprintShadow({ bounds, opacity, round, base = 0, core: coreStrength = 1, penumbra = 0.3 }: {
  bounds: Bounds;
  opacity: number;
  round: number;
  base?: number;
  core?: number;
  penumbra?: number;
}) {
  const span = 1.9;
  const texture = useMemo(() => {
    const W = 512;
    const c = document.createElement('canvas');
    c.width = c.height = W;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, W);
    const extent = Math.max(bounds.size.x, bounds.size.z) * span;
    const toPx = (v: number, c0: number) => ((v - c0) / extent + 0.5) * W;
    const fx = bounds.size.x / extent;
    const fz = bounds.size.z / extent;
    ctx.filter = `blur(${W * 0.06}px)`;
    ctx.fillStyle = `rgba(255,255,255,${penumbra})`;
    ctx.beginPath();
    ctx.roundRect((W - W * fx) / 2, (W - W * fz) / 2, W * fx, W * fz, Math.min(fx, fz) * W * round);
    ctx.fill();
    const core = document.createElement('canvas');
    core.width = core.height = W;
    const cc = core.getContext('2d')!;
    const h = Math.max(bounds.size.y, 1e-3);
    const dot = Math.max(2, W * 0.012);
    for (const p of bounds.points) {
      const k = 1 - (p.y - base) / (h * 0.45);
      if (k <= 0) continue;
      cc.fillStyle = `rgba(255,255,255,${Math.min(1, k * k * 0.35 * coreStrength).toFixed(3)})`;
      cc.beginPath();
      cc.arc(toPx(p.x, bounds.center.x), toPx(p.z, bounds.center.z), dot * (1.6 - k * 0.6), 0, Math.PI * 2);
      cc.fill();
    }
    ctx.filter = `blur(${W * 0.012}px)`;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(core, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }, [bounds, round, coreStrength, base, penumbra]);
  useEffect(() => () => texture.dispose(), [texture]);
  const size = Math.max(bounds.size.x, bounds.size.z) * span;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[bounds.center.x, base + 0.0008, bounds.center.z]} renderOrder={1}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial color="#1b140c" alphaMap={texture} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Will It Fit: real dimensions drawn on the floor and up the side, like a technical drawing. */
function Dimensions({ size, units }: { size: THREE.Vector3; units: 'cm' | 'in' }) {
  const narrow = useThree((st) => st.size.width) < 520;
  const color = ACCENT_HEX.willitfit;
  const paper = useDark() ? PAPER_HEX.dark.bg : PAPER_HEX.light.bg;
  const hw = size.x / 2;
  const hd = size.z / 2;
  const gap = Math.max(0.06, size.y * 0.12);
  const tick = gap * 0.35;
  const y = 0.004;
  const fmt = (m: number) => (units === 'in' ? `${Math.round((m * 100) / 2.54)} in` : `${Math.round(m * 100)} cm`);
  const seg = (a: [number, number, number], b: [number, number, number], k: string) => (
    <group key={k}>
      <Line points={[a, b]} color={paper} lineWidth={5} transparent opacity={0.9} depthWrite={false} renderOrder={2} />
      <Line points={[a, b]} color={color} lineWidth={1.75} transparent opacity={1} depthWrite={false} renderOrder={3} />
    </group>
  );
  const label = (pos: [number, number, number], text: string, shift: string) => (
    <Html position={pos} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <span className="dim-pill" style={{ display: 'block', transform: shift }}>
        {text}
      </span>
    </Html>
  );
  return (
    <group>
      {seg([-hw, y, hd + gap], [hw, y, hd + gap], 'w')}
      {seg([-hw, y, hd + gap - tick], [-hw, y, hd + gap + tick], 'w1')}
      {seg([hw, y, hd + gap - tick], [hw, y, hd + gap + tick], 'w2')}
      {seg([hw + gap, y, -hd], [hw + gap, y, hd], 'd')}
      {seg([hw + gap - tick, y, -hd], [hw + gap + tick, y, -hd], 'd1')}
      {seg([hw + gap - tick, y, hd], [hw + gap + tick, y, hd], 'd2')}
      {seg([-hw - gap, 0, hd], [-hw - gap, size.y, hd], 'h')}
      {seg([-hw - gap - tick, size.y, hd], [-hw - gap + tick, size.y, hd], 'h1')}
      {seg([-hw - gap - tick, 0, hd], [-hw - gap + tick, 0, hd], 'h2')}
      {label([0, y, hd + gap], fmt(size.x), 'translate(-50%, 8px)')}
      {label([hw + gap, y, hd], fmt(size.z), 'translate(-30%, 12px)')}
      {narrow
        ? label([-hw - gap, size.y, hd], fmt(size.y), 'translate(-50%, calc(-100% - 10px))')
        : label([-hw - gap, size.y / 2, hd], fmt(size.y), 'translate(calc(-100% - 10px), -50%)')}
    </group>
  );
}

/** On the SceneView view, each object carries the name of the product it belongs to: the scene is the menu. */
function Tag({ position, id, onSelect }: { position: THREE.Vector3; id: ProductId; onSelect: (id: ProductId) => void }) {
  const p = PRODUCTS[id];
  return (
    <Html position={position} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
      <button type="button" className="scene-tag" style={{ pointerEvents: 'auto' }} onClick={() => onSelect(id)}>
        <span className="scene-tag-dot" style={{ backgroundColor: p.theme.accent }} />
        <span className="scene-tag-verb">{p.verb}</span>
        <span>{p.name}</span>
      </button>
    </Html>
  );
}

/** Follows the system light / dark setting, live. */
export function useDark() {
  const query = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setDark(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return dark;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Frames the focused object in the safe area, travels between products, sways gently at rest. */
function CameraRig({ bounds, focus, angle, sway, interactive, instant }: {
  bounds: Bounds;
  focus: ProductId;
  angle: CameraAngle;
  sway: boolean;
  interactive: boolean;
  instant: boolean;
}) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();
  const anim = useRef<{ t: number; dur: number; from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3 } | null>(null);
  const rest = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; since: number } | null>(null);
  const touched = useRef(false);
  const first = useRef(true);
  const last = useRef<string>('');
  const [limits, setLimits] = useState({ min: 0.3, max: 8 });

  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    persp.aspect = size.width / Math.max(size.height, 1);
    persp.fov = FOV;
    const v = VIEWS[focus];
    const custom = angle === 'detail' ? v.detail : angle === 'profile' ? v.profile : undefined;
    const preset = custom ? { az: v.az + custom.daz, el: custom.el, k: custom.k } : { az: v.az, el: v.el, k: 1 };
    const dirFor = (az: number, el: number) =>
      new THREE.Vector3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG));
    const corners = bounds.pad ? [...bounds.points, ...bounds.pad] : bounds.points;
    // The dock covers ~76 px at the bottom; a wide screen leaves room on the sides.
    const safe = { x: size.width > 720 ? 0.78 : 0.86, yMin: -1 + (2 * 80) / Math.max(size.height, 200) + 0.04, yMax: 0.78 };
    let target = bounds.center.clone();
    let dist = Math.max(bounds.radius, ...corners.map((c) => c.distanceTo(bounds.center))) * 3;
    const dir = dirFor(preset.az, preset.el);
    const p = new THREE.Vector3();
    const probe = persp.clone();
    for (let i = 0; i < 7; i++) {
      probe.position.copy(target).addScaledVector(dir, dist);
      probe.lookAt(target);
      probe.updateMatrixWorld(true);
      probe.updateProjectionMatrix();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const c of corners) {
        p.copy(c).project(probe);
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      const sx = Math.max(Math.abs(minX), Math.abs(maxX)) / safe.x;
      const sy = (maxY - minY) / (safe.yMax - safe.yMin);
      dist *= Math.max(sx, sy);
      const want = (safe.yMax + safe.yMin) / 2;
      const now = (maxY + minY) / 2;
      const visibleH = 2 * Math.tan((FOV * DEG) / 2) * dist;
      target = target.clone().add(new THREE.Vector3(0, ((now - want) / 2) * visibleH * Math.cos(preset.el * DEG), 0));
    }
    const d = dist * preset.k;
    const to = target.clone().addScaledVector(dir, d);
    const lim = { min: Math.max(bounds.radius * 0.7, d * 0.45), max: Math.max(d * 1.6, 3.5) };
    setLimits(lim);
    persp.near = 0.01;
    persp.far = 60;
    persp.updateProjectionMatrix();
    const c = controls.current;
    if (c) {
      c.minDistance = 0.01;
      c.maxDistance = 100;
    }
    touched.current = false;
    const key = `${focus}:${angle}`;
    const travel = last.current.split(':')[0] !== focus;
    last.current = key;
    if (instant || prefersReducedMotion()) {
      camera.position.copy(to);
      c?.target.copy(target);
      anim.current = null;
    } else if (first.current) {
      // Entry: distance x1.06 -> 1.00, azimuth -12° -> 0.
      const from = target.clone().addScaledVector(dirFor(preset.az - 12, preset.el), d * 1.06);
      camera.position.copy(from);
      c?.target.copy(target);
      anim.current = { t: 0, dur: 0.9, from, to, tFrom: target.clone(), tTo: target };
    } else {
      anim.current = {
        t: 0,
        dur: travel ? 1.15 : 0.6,
        from: camera.position.clone(),
        to,
        tFrom: c ? c.target.clone() : target.clone(),
        tTo: target,
      };
    }
    first.current = false;
    rest.current = { pos: to, target, since: -1 };
    c?.update();
  }, [bounds, focus, angle, size.width, size.height, camera, instant]);

  useFrame((state, delta) => {
    const c = controls.current;
    if (!c) return;
    const a = anim.current;
    if (a) {
      a.t = Math.min(1, a.t + delta / a.dur);
      const e = easeInOut(a.t);
      camera.position.lerpVectors(a.from, a.to, e);
      c.target.lerpVectors(a.tFrom, a.tTo, e);
      if (a.t >= 1) {
        anim.current = null;
        c.minDistance = limits.min;
        c.maxDistance = limits.max;
      }
    } else if (sway && !touched.current && rest.current && !instant && !prefersReducedMotion()) {
      // A slow sway around the resting view, like a turntable that never quite turns.
      const r = rest.current;
      if (r.since < 0) r.since = state.clock.elapsedTime;
      const t = state.clock.elapsedTime - r.since;
      const ramp = Math.min(1, t / 2);
      const ang = Math.sin(t * 0.32) * 9 * DEG * ramp;
      const off = r.pos.clone().sub(r.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      camera.position.copy(r.target).add(off);
      c.target.copy(r.target);
    }
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={interactive}
      enablePan={false}
      enableZoom={interactive}
      minPolarAngle={0.3}
      maxPolarAngle={Math.PI / 2 - 0.05}
      enableDamping
      dampingFactor={0.08}
      onStart={() => {
        anim.current = null;
        touched.current = true;
        const c = controls.current;
        if (c) {
          c.minDistance = limits.min;
          c.maxDistance = limits.max;
        }
      }}
    />
  );
}

function Lights({ mood, focusArmv }: { mood: LightMood; focusArmv: boolean }) {
  const m = focusArmv ? mood : 'soft';
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.3, 0);
    return o;
  }, []);
  const key =
    m === 'rim'
      ? { pos: [-1.6, 3.2, -3.4] as const, i: 2.8, color: '#ffffff' }
      : m === 'warm'
        ? { pos: [3.6, 2.2, 1.8] as const, i: 2.2, color: '#ffc58a' }
        : { pos: [-2.4, 4.4, 3.2] as const, i: 1.5, color: '#fff7ec' };
  return (
    <>
      <primitive object={target} />
      <directionalLight
        key={m}
        target={target}
        position={key.pos as unknown as [number, number, number]}
        intensity={key.i}
        color={key.color}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={12}
        shadow-blurSamples={16}
        shadow-bias={-0.0004}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-camera-near={1}
        shadow-camera-far={14}
      />
      <directionalLight position={[3, 1.5, 2.5]} intensity={0.35} color="#f2f4ff" />
    </>
  );
}

function Scene({ focus, angle, sway, qa, extras, interactive, onSelect, onMeasured, onReady }: {
  focus: ProductId;
  angle: CameraAngle;
  sway: boolean;
  qa: boolean;
  extras: StageExtras;
  interactive: boolean;
  onSelect: (id: ProductId) => void;
  onMeasured?: (sizes: Record<ProductId, THREE.Vector3>) => void;
  onReady?: () => void;
}) {
  const [boardG, owlG, plantG] = useGLTF([SET.board, SET.owl, SET.plant], false, true);
  const set = useMemo(() => {
    const board = place(boardG.scene, { receive: true });
    const top = new THREE.Box3().setFromObject(board).max.y;
    const owl = place(owlG.scene, { yaw: OWL_YAW, at: OWL_AT, lift: top });
    const pot = place(plantG.scene, { at: PLANT_AT, lift: top });
    const b = { board: sample(board), owl: sample(owl), pot: sample(pot) };
    // The owl stands at an angle: its real size comes from its own axes, not from the world box.
    const owlSize = new THREE.Box3().setFromObject(place(owlG.scene, {})).getSize(new THREE.Vector3());
    return { board, owl, pot, top, b, owlSize, all: union([b.board, b.owl, b.pot]) };
  }, [boardG.scene, owlG.scene, plantG.scene]);

  // The set is built and in the scene: the tags and the camera's entry start from here, on every load.
  useEffect(() => onReady?.(), [onReady]);

  useEffect(() => {
    onMeasured?.({ sceneview: set.all.size, armv: set.owlSize, willitfit: set.b.board.size, shopify: set.b.pot.size });
  }, [set, onMeasured]);

  // Glaze on the pot only, triangles everywhere.
  useEffect(() => {
    set.pot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      const base = mat.userData.baseColor as THREE.Color | undefined;
      if (base) mat.color.copy(base).multiply(new THREE.Color(m.name.includes('_pot') ? extras.tint : '#ffffff'));
    });
  }, [set, extras.tint]);
  useEffect(() => {
    for (const root of [set.board, set.owl, set.pot]) {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) (m.material as THREE.MeshStandardMaterial).wireframe = extras.wireframe;
      });
    }
  }, [set, extras.wireframe]);

  const bounds = useMemo<Bounds>(() => {
    const { b, top } = set;
    if (focus === 'armv') return { ...b.owl, pad: patch(b.owl, top, 0.1, 0.05) };
    if (focus === 'shopify') return { ...b.pot, pad: patch(b.pot, top, 0.12, 0.05) };
    if (focus === 'willitfit') {
      const s = b.board.size;
      const gap = Math.max(0.06, s.y * 0.12) + 0.08;
      const hw = s.x / 2 + gap;
      const hd = s.z / 2 + gap;
      const pad = [
        [-hw, 0, -hd], [hw, 0, -hd], [-hw, 0, hd], [hw, 0, hd], [-hw, s.y, s.z / 2],
        [0, 0, hd + 0.3], [hw, 0, s.z / 2 + 0.35], [-hw - 0.3, s.y + 0.3, s.z / 2],
      ].map(([x, y, z]) => new THREE.Vector3(b.board.center.x + x, y, b.board.center.z + z));
      return { ...union([b.board, b.owl, b.pot]), pad };
    }
    return set.all;
  }, [set, focus]);

  const tagAt = (bb: Bounds, dy: number) => new THREE.Vector3(bb.center.x, bb.center.y + bb.size.y / 2 + dy, bb.center.z);

  return (
    <>
      <Environment files={asset('hdri/brown_photostudio_02_1k.hdr')} background={false} environmentIntensity={0.9} environmentRotation={[0, 2.2, 0]} />
      <Lights mood={extras.light} focusArmv={focus === 'armv'} />
      <primitive object={set.board} />
      <primitive object={set.owl} />
      <primitive object={set.pot} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0004, 0]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <shadowMaterial transparent opacity={0.16} color="#2a1e12" depthWrite={false} />
      </mesh>
      <FootprintShadow bounds={set.b.board} opacity={0.75} round={0.15} core={2} penumbra={0.22} />
      <FootprintShadow bounds={set.b.owl} base={set.top} opacity={0.8} round={0.8} core={1.4} />
      <FootprintShadow bounds={set.b.pot} base={set.top} opacity={0.75} round={1} core={1.2} />
      {focus === 'willitfit' && <Dimensions size={set.b.board.size} units={extras.units} />}
      {focus === 'sceneview' && !qa && (
        <>
          <Tag id="armv" position={tagAt(set.b.owl, 0.06)} onSelect={onSelect} />
          <Tag id="shopify" position={tagAt(set.b.pot, 0.06)} onSelect={onSelect} />
          <Tag id="willitfit" position={new THREE.Vector3(0, set.top * 0.42, set.b.board.center.z + set.b.board.size.z / 2 + 0.02)} onSelect={onSelect} />
        </>
      )}
      <CameraRig bounds={bounds} focus={focus} angle={angle} sway={sway} interactive={interactive} instant={qa} />
    </>
  );
}

function LoadingVeil() {
  const { active, progress } = useProgress();
  const [shown, setShown] = useState(true);
  useEffect(() => {
    if (!active && progress >= 100) {
      const t = setTimeout(() => setShown(false), 200);
      return () => clearTimeout(t);
    }
    setShown(true);
  }, [active, progress]);
  if (!shown) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      <span className="font-mono-tech text-[12px]" style={{ color: PAPER.textMuted }}>
        Setting up the scene · {Math.round(progress)} %
      </span>
    </div>
  );
}

export interface AtelierStageProps {
  focus: ProductId;
  angle: CameraAngle;
  sway: boolean;
  qa: boolean;
  extras: StageExtras;
  onSelect: (id: ProductId) => void;
  onMeasured?: (sizes: Record<ProductId, THREE.Vector3>) => void;
}

export function AtelierStage(props: AtelierStageProps) {
  const [interactive, setInteractive] = useState(true);
  const [ready, setReady] = useState(false);
  const onReady = useMemo(() => () => setReady(true), []);
  useEffect(() => {
    // On touch screens a large canvas would trap page scrolling: it stays a living picture there.
    setInteractive(!window.matchMedia?.('(pointer: coarse)').matches);
  }, []);
  const fallback = (
    <div className="flex h-full w-full items-center justify-center p-8 text-center" style={{ color: PAPER.textMuted }}>
      <p className="text-sm">3D is not available in this browser.</p>
    </div>
  );
  return (
    <div className="relative h-full w-full select-none" data-ready={ready ? 'true' : undefined}>
      <CanvasErrorBoundary fallback={fallback}>
        <Canvas
          dpr={[1, 2]}
          shadows="variance"
          camera={{ position: [2, 1.2, 3], fov: FOV, near: 0.01, far: 60 }}
          gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05, preserveDrawingBuffer: props.qa }}
          style={{ touchAction: interactive ? 'none' : 'pan-y' }}
        >
          <Suspense fallback={null}>
            <Scene {...props} interactive={interactive} onReady={onReady} />
          </Suspense>
        </Canvas>
      </CanvasErrorBoundary>
      <LoadingVeil />
    </div>
  );
}
